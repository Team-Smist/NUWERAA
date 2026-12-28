import { request as httpsRequest } from "node:https";
import { redactSensitiveString } from "@nuweraa/shared";
import type { DataQualityDimensionResult, OpenMetadataProfilingAdapter } from "@nuweraa/shared";
import {
  NetworkTargetError,
  resolveAllowedNetworkTarget,
  type LookupAll,
  type ResolvedNetworkTarget,
} from "./network-target";

export type OpenMetadataOperationalErrorCode =
  | "NOT_CONFIGURED"
  | "CONFIGURATION_ERROR"
  | "NETWORK_BLOCKED"
  | "DNS_FAILED"
  | "TLS_FAILED"
  | "TIMEOUT"
  | "UNREACHABLE"
  | "UNAUTHORIZED"
  | "NOT_FOUND"
  | "REDIRECT_BLOCKED"
  | "HTTP_ERROR"
  | "INVALID_RESPONSE"
  | "RESPONSE_TOO_LARGE";

export class OpenMetadataOperationalError extends Error {
  constructor(
    public readonly code: OpenMetadataOperationalErrorCode,
    message: string,
    public readonly httpStatus?: number,
  ) {
    super(message);
    this.name = "OpenMetadataOperationalError";
  }
}

export type OpenMetadataFetchLike = (
  input: string,
  init?: RequestInit,
) => Promise<{
  readonly ok: boolean;
  readonly status: number;
  readonly headers?: Pick<Headers, "get">;
  readonly body?: ReadableStream<Uint8Array> | null;
  text(): Promise<string>;
}>;

export interface OpenMetadataAdapterConfig {
  readonly baseUrl?: string;
  readonly apiToken?: string;
  readonly sourceFqnMap?: Readonly<Record<string, string>>;
  readonly timeoutMs?: number;
  readonly fetchImpl?: OpenMetadataFetchLike;
  readonly lookupImpl?: LookupAll;
}

export interface OpenMetadataProfileRequest {
  readonly dataSourceId: string;
  readonly connectorType: string;
}

export const MAX_OPENMETADATA_RESPONSE_BYTES = 512 * 1024;
const DEFAULT_OPENMETADATA_TIMEOUT_MS = 8_000;
const MIN_TIMEOUT_MS = 250;
const MAX_TIMEOUT_MS = 30_000;
const MAX_TABLE_FQN_LENGTH = 512;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return undefined;
}

function positiveInteger(value: number): number {
  return Math.max(0, Math.round(value));
}

function resultCounts(passed: boolean, checked: number, failed: number): {
  checkedCount: number;
  passedCount: number;
  failedCount: number;
  failureRate: number;
} {
  const checkedCount = Math.max(1, positiveInteger(checked));
  const failedCount = Math.min(checkedCount, Math.max(0, positiveInteger(failed)));
  const passedCount = checkedCount - failedCount;
  return {
    checkedCount,
    passedCount,
    failedCount,
    failureRate: (failedCount / checkedCount) * 100,
  };
}

function resolveTimeoutMs(config?: OpenMetadataAdapterConfig): number {
  const raw = config?.timeoutMs ?? Number(process.env.OPENMETADATA_TIMEOUT_MS);
  if (!Number.isFinite(raw)) return DEFAULT_OPENMETADATA_TIMEOUT_MS;
  const value = Math.floor(raw);
  if (value < MIN_TIMEOUT_MS || value > MAX_TIMEOUT_MS) return DEFAULT_OPENMETADATA_TIMEOUT_MS;
  return value;
}

function resolveBaseUrl(config?: OpenMetadataAdapterConfig): string {
  const raw = (config?.baseUrl ?? process.env.OPENMETADATA_BASE_URL ?? "").trim();
  if (!raw) {
    throw new OpenMetadataOperationalError(
      "NOT_CONFIGURED",
      "OpenMetadata profiling is not configured (OPENMETADATA_BASE_URL is unset).",
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new OpenMetadataOperationalError(
      "CONFIGURATION_ERROR",
      "OpenMetadata base URL is invalid.",
    );
  }
  if (
    parsed.protocol !== "https:" ||
    parsed.username ||
    parsed.password ||
    parsed.hash ||
    parsed.search
  ) {
    throw new OpenMetadataOperationalError(
      "CONFIGURATION_ERROR",
      "OpenMetadata base URL must be a credential-free HTTPS origin/path.",
    );
  }
  return parsed.toString().replace(/\/+$/, "");
}

function resolveApiToken(config?: OpenMetadataAdapterConfig): string {
  return (config?.apiToken ?? process.env.OPENMETADATA_API_TOKEN ?? "").trim();
}

function parseSourceFqnMap(raw: unknown): Record<string, string> {
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new OpenMetadataOperationalError(
        "CONFIGURATION_ERROR",
        "OPENMETADATA_DATASOURCE_FQN_MAP must be valid JSON.",
      );
    }
  }
  if (!isRecord(parsed)) {
    throw new OpenMetadataOperationalError(
      "CONFIGURATION_ERROR",
      "OpenMetadata data-source FQN map must be a JSON object keyed by data source ID.",
    );
  }
  const normalized: Record<string, string> = {};
  for (const [sourceId, fqn] of Object.entries(parsed)) {
    if (typeof fqn !== "string" || !fqn.trim() || fqn.length > MAX_TABLE_FQN_LENGTH) {
      throw new OpenMetadataOperationalError(
        "CONFIGURATION_ERROR",
        "OpenMetadata data-source FQN map contains an invalid table FQN.",
      );
    }
    normalized[sourceId] = fqn.trim();
  }
  return normalized;
}

function resolveTableFqn(dataSourceId: string, config?: OpenMetadataAdapterConfig): string {
  const configured = config?.sourceFqnMap ?? process.env.OPENMETADATA_DATASOURCE_FQN_MAP;
  if (configured === undefined || configured === "") {
    throw new OpenMetadataOperationalError(
      "NOT_CONFIGURED",
      "OpenMetadata profiling is not configured (OPENMETADATA_DATASOURCE_FQN_MAP is unset).",
    );
  }
  const map = parseSourceFqnMap(configured);
  const fqn = map[dataSourceId]?.trim();
  if (!fqn) {
    throw new OpenMetadataOperationalError(
      "CONFIGURATION_ERROR",
      "No server-owned OpenMetadata table FQN is configured for this data source.",
    );
  }
  if (/[\u0000-\u001f\u007f]/.test(fqn)) {
    throw new OpenMetadataOperationalError(
      "CONFIGURATION_ERROR",
      "Configured OpenMetadata table FQN contains invalid control characters.",
    );
  }
  return fqn;
}

function sanitizeOperationalMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? "OpenMetadata request failed");
  return redactSensitiveString(raw).slice(0, 300);
}

async function readBoundedText(response: {
  readonly headers?: Pick<Headers, "get">;
  readonly body?: ReadableStream<Uint8Array> | null;
  text(): Promise<string>;
}): Promise<string> {
  const declaredLength = Number(response.headers?.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_OPENMETADATA_RESPONSE_BYTES) {
    throw new OpenMetadataOperationalError(
      "RESPONSE_TOO_LARGE",
      "OpenMetadata response exceeded the configured size limit.",
    );
  }
  if (!response.body) {
    const text = await response.text();
    if (new TextEncoder().encode(text).byteLength > MAX_OPENMETADATA_RESPONSE_BYTES) {
      throw new OpenMetadataOperationalError(
        "RESPONSE_TOO_LARGE",
        "OpenMetadata response exceeded the configured size limit.",
      );
    }
    return text;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_OPENMETADATA_RESPONSE_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new OpenMetadataOperationalError(
          "RESPONSE_TOO_LARGE",
          "OpenMetadata response exceeded the configured size limit.",
        );
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

function pinnedLookup(
  target: ResolvedNetworkTarget,
  expectedHostname: string,
): (hostname: string, options: unknown, callback: (...args: unknown[]) => void) => void {
  return (hostname, options, callback) => {
    if (hostname.toLowerCase() !== expectedHostname.toLowerCase()) {
      callback(new OpenMetadataOperationalError("NETWORK_BLOCKED", "Unexpected OpenMetadata target hostname."));
      return;
    }
    if (isRecord(options) && options.all === true) {
      callback(null, [{ address: target.address, family: target.family }]);
    } else {
      callback(null, target.address, target.family);
    }
  };
}

async function requestWithHttps(
  endpoint: URL,
  target: ResolvedNetworkTarget,
  token: string,
  timeoutMs: number,
): Promise<{ status: number; contentType: string; text: string }> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let overallTimeout: NodeJS.Timeout | undefined;
    let request: ReturnType<typeof httpsRequest> | undefined;
    const finish = (callback: () => void): void => {
      if (settled) return;
      settled = true;
      if (overallTimeout) clearTimeout(overallTimeout);
      callback();
    };

    request = httpsRequest(
      endpoint,
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        lookup: pinnedLookup(target, endpoint.hostname) as never,
      },
      (incoming) => {
        const status = incoming.statusCode ?? 0;
        const contentType = String(incoming.headers["content-type"] ?? "");
        if (status >= 300 && status < 400) {
          incoming.resume();
          finish(() => {
            reject(new OpenMetadataOperationalError(
              "REDIRECT_BLOCKED",
              "OpenMetadata returned a redirect; redirects are not followed.",
              status,
            ));
          });
          return;
        }
        const chunks: Buffer[] = [];
        let totalBytes = 0;
        incoming.on("data", (chunk: Buffer | string) => {
          const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          totalBytes += buffer.byteLength;
          if (totalBytes > MAX_OPENMETADATA_RESPONSE_BYTES) {
            incoming.destroy();
            finish(() => {
              reject(new OpenMetadataOperationalError(
                "RESPONSE_TOO_LARGE",
                "OpenMetadata response exceeded the configured size limit.",
              ));
            });
            return;
          }
          chunks.push(buffer);
        });
        incoming.on("end", () => {
          finish(() => resolve({ status, contentType, text: Buffer.concat(chunks).toString("utf8") }));
        });
        incoming.on("error", (error) => {
          finish(() => reject(error));
        });
      },
    );
    overallTimeout = setTimeout(() => {
      request?.destroy(Object.assign(new Error("Request timed out"), { code: "ETIMEDOUT" }));
    }, timeoutMs);
    overallTimeout.unref?.();
    request.on("error", (error) => {
      finish(() => reject(error));
    });
    request.end();
  });
}

function normalizeTransportError(error: unknown, timeoutMs: number, timedOut: boolean): OpenMetadataOperationalError {
  if (error instanceof OpenMetadataOperationalError) return error;
  if (error instanceof NetworkTargetError) {
    return new OpenMetadataOperationalError(error.code, error.message);
  }
  const code = isRecord(error) && typeof error.code === "string"
    ? error.code
    : undefined;
  if (
    timedOut ||
    code === "ETIMEDOUT" ||
    code === "ECONNABORTED" ||
    code === "ABORT_ERR"
  ) {
    return new OpenMetadataOperationalError(
      "TIMEOUT",
      `OpenMetadata request timed out after ${timeoutMs}ms.`,
    );
  }
  if (
    code === "DEPTH_ZERO_SELF_SIGNED_CERT" ||
    code === "SELF_SIGNED_CERT_IN_CHAIN" ||
    code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE" ||
    code === "ERR_TLS_CERT_ALTNAME_INVALID" ||
    code === "CERT_HAS_EXPIRED"
  ) {
    return new OpenMetadataOperationalError(
      "TLS_FAILED",
      "OpenMetadata TLS certificate verification failed.",
    );
  }
  return new OpenMetadataOperationalError(
    "UNREACHABLE",
    `OpenMetadata request failed: ${sanitizeOperationalMessage(error)}`,
  );
}

/**
 * Normalizes OpenMetadata table/column profile metrics into the D-046 result
 * contract. Only dimensions with real reported metric evidence are emitted;
 * absent evidence is never fabricated as a passing quality result.
 */
export function normalizeOpenMetadataProfile(payload: unknown): DataQualityDimensionResult[] {
  if (!isRecord(payload)) {
    throw new OpenMetadataOperationalError(
      "INVALID_RESPONSE",
      "OpenMetadata returned a non-object table profile payload.",
    );
  }
  const profile = isRecord(payload.profile)
    ? payload.profile
    : isRecord(payload.tableProfile)
      ? payload.tableProfile
      : {};
  const columns = Array.isArray(payload.columns) ? payload.columns.filter(isRecord) : [];
  const results: DataQualityDimensionResult[] = [];

  const rowCount = finiteNumber(profile.rowCount);
  const columnProfiles = columns
    .map((column) => {
      const colProfile = isRecord(column.profile)
        ? column.profile
        : isRecord(column.columnProfile)
          ? column.columnProfile
          : null;
      return colProfile ? { column, profile: colProfile } : null;
    })
    .filter((entry): entry is { column: Record<string, unknown>; profile: Record<string, unknown> } =>
      Boolean(entry),
    );

  let completenessChecked = 0;
  let completenessFailed = 0;
  let completenessReported = false;
  for (const entry of columnProfiles) {
    const nullCount = finiteNumber(entry.profile.nullCount);
    if (nullCount === undefined) continue;
    const valuesCount = finiteNumber(entry.profile.valuesCount);
    const checked = rowCount ?? (valuesCount !== undefined ? valuesCount + nullCount : undefined);
    if (checked === undefined) continue;
    completenessReported = true;
    completenessChecked += checked;
    completenessFailed += Math.min(checked, Math.max(0, nullCount));
  }
  if (completenessReported) {
    const completeness = completenessChecked > 0
      ? ((completenessChecked - completenessFailed) / completenessChecked) * 100
      : 0;
    results.push({
      ruleId: "openmetadata-completeness",
      ruleType: "COMPLETENESS",
      ruleName: "OpenMetadata completeness profile",
      severity: "ERROR",
      passed: completeness >= 95,
      ...resultCounts(completeness >= 95, completenessChecked, completenessFailed),
      details: {
        source: "OPENMETADATA",
        completenessPercentage: Number(completeness.toFixed(4)),
        policyMinimumPercentage: 95,
      },
    });
  }

  let validityChecked = 0;
  let validityFailed = 0;
  let validityReported = false;
  for (const entry of columnProfiles) {
    const invalid = finiteNumber(entry.profile.invalidCount ?? entry.profile.invalidValues);
    if (invalid === undefined) continue;
    const checked =
      finiteNumber(entry.profile.valuesCount) ??
      rowCount ??
      finiteNumber(profile.rowCount);
    if (checked === undefined) continue;
    validityReported = true;
    validityChecked += checked;
    validityFailed += Math.min(checked, Math.max(0, invalid));
  }
  if (validityReported) {
    const validity = validityChecked > 0
      ? ((validityChecked - validityFailed) / validityChecked) * 100
      : 0;
    results.push({
      ruleId: "openmetadata-validity",
      ruleType: "VALIDITY",
      ruleName: "OpenMetadata validity profile",
      severity: "ERROR",
      passed: validity >= 98,
      ...resultCounts(validity >= 98, validityChecked, validityFailed),
      details: {
        source: "OPENMETADATA",
        validityPercentage: Number(validity.toFixed(4)),
        policyMinimumPercentage: 98,
      },
    });
  }

  const duplicateCount = finiteNumber(profile.duplicateCount);
  const duplicateChecked = rowCount ?? finiteNumber(profile.valuesCount);
  if (duplicateCount !== undefined && duplicateChecked !== undefined && duplicateChecked > 0) {
    results.push({
      ruleId: "openmetadata-duplicate",
      ruleType: "DUPLICATE",
      ruleName: "OpenMetadata duplicate profile",
      severity: "ERROR",
      passed: duplicateCount === 0,
      ...resultCounts(duplicateCount === 0, duplicateChecked, duplicateCount),
      details: {
        source: "OPENMETADATA",
        duplicateCount,
      },
    });
  }

  const freshnessHours = finiteNumber(
    profile.freshnessLagHours ?? profile.freshnessHours ?? profile.freshnessLag,
  );
  if (freshnessHours !== undefined) {
    const maxAgeHours = finiteNumber(profile.freshnessMaxAgeHours) ?? 24;
    const passed = freshnessHours <= maxAgeHours;
    results.push({
      ruleId: "openmetadata-freshness",
      ruleType: "FRESHNESS",
      ruleName: "OpenMetadata freshness profile",
      severity: "ERROR",
      passed,
      ...resultCounts(passed, 1, passed ? 0 : 1),
      details: {
        source: "OPENMETADATA",
        freshnessLagHours: freshnessHours,
        maxAgeHours,
      },
    });
  }

  const rangeViolations = finiteNumber(profile.rangeViolationCount ?? profile.rangeViolations);
  const rangeChecked = finiteNumber(profile.rangeCheckedCount) ?? rowCount;
  if (rangeViolations !== undefined && rangeChecked !== undefined && rangeChecked > 0) {
    results.push({
      ruleId: "openmetadata-range",
      ruleType: "RANGE",
      ruleName: "OpenMetadata range profile",
      severity: "ERROR",
      passed: rangeViolations === 0,
      ...resultCounts(rangeViolations === 0, rangeChecked, rangeViolations),
      details: {
        source: "OPENMETADATA",
        rangeViolationCount: rangeViolations,
      },
    });
  }

  if (results.length === 0) {
    throw new OpenMetadataOperationalError(
      "INVALID_RESPONSE",
      "OpenMetadata response did not contain supported D-046 profile metrics.",
    );
  }
  return results;
}

export class OpenMetadataProfilingAdapterService implements OpenMetadataProfilingAdapter {
  constructor(private readonly config?: OpenMetadataAdapterConfig) {}

  async profile(request: OpenMetadataProfileRequest): Promise<{ results: readonly DataQualityDimensionResult[] }> {
    const baseUrl = resolveBaseUrl(this.config);
    const fqn = resolveTableFqn(request.dataSourceId, this.config);
    const endpoint = new URL(`${baseUrl}/api/v1/tables/name/${encodeURIComponent(fqn)}?fields=profile,tableProfile,columns`);
    let target: ResolvedNetworkTarget;
    try {
      target = await resolveAllowedNetworkTarget(endpoint.hostname, this.config?.lookupImpl);
    } catch (error: unknown) {
      if (error instanceof NetworkTargetError) {
        throw new OpenMetadataOperationalError(error.code, error.message);
      }
      throw new OpenMetadataOperationalError("UNREACHABLE", "OpenMetadata target resolution failed.");
    }

    const timeoutMs = resolveTimeoutMs(this.config);
    const token = resolveApiToken(this.config);
    let status = 0;
    let contentType = "";
    let text = "";

    if (this.config?.fetchImpl) {
      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);
      timeoutHandle.unref?.();
      let timedOut = false;
      try {
        const response = await this.config.fetchImpl(endpoint.toString(), {
          method: "GET",
          redirect: "error",
          headers: {
            Accept: "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          signal: controller.signal,
        });
        status = response.status;
        contentType = String(response.headers?.get("content-type") ?? "");
        text = await readBoundedText(response);
      } catch (error: unknown) {
        if (controller.signal.aborted) timedOut = true;
        throw normalizeTransportError(error, timeoutMs, timedOut);
      } finally {
        clearTimeout(timeoutHandle);
      }
    } else {
      let timedOut = false;
      try {
        const response = await requestWithHttps(endpoint, target, token, timeoutMs);
        status = response.status;
        contentType = response.contentType;
        text = response.text;
      } catch (error: unknown) {
        if (isRecord(error) && (error as { code?: unknown }).code === "ETIMEDOUT") timedOut = true;
        throw normalizeTransportError(error, timeoutMs, timedOut);
      }
    }

    if (status >= 300 && status < 400) {
      throw new OpenMetadataOperationalError(
        "REDIRECT_BLOCKED",
        "OpenMetadata returned a redirect; redirects are not followed.",
        status,
      );
    }
    if (status === 401 || status === 403) {
      throw new OpenMetadataOperationalError(
        "UNAUTHORIZED",
        "OpenMetadata rejected the configured API token.",
        status,
      );
    }
    if (status === 404) {
      throw new OpenMetadataOperationalError(
        "NOT_FOUND",
        "OpenMetadata table profile was not found for the resolved table FQN.",
        status,
      );
    }
    if (status < 200 || status >= 300) {
      throw new OpenMetadataOperationalError(
        "HTTP_ERROR",
        `OpenMetadata returned HTTP ${status}.`,
        status,
      );
    }
    if (contentType && !contentType.toLowerCase().includes("json")) {
      throw new OpenMetadataOperationalError(
        "INVALID_RESPONSE",
        "OpenMetadata returned a non-JSON response.",
      );
    }
    let payload: unknown;
    try {
      payload = JSON.parse(text);
    } catch {
      throw new OpenMetadataOperationalError(
        "INVALID_RESPONSE",
        "OpenMetadata returned a non-JSON response.",
      );
    }
    return { results: normalizeOpenMetadataProfile(payload) };
  }
}
