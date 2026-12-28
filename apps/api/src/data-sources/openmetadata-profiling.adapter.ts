import { redactSensitiveString } from "@nuweraa/shared";
import type {
  DataQualityDimensionResult,
  OpenMetadataProfilingAdapter,
} from "@nuweraa/shared";

export type OpenMetadataOperationalErrorCode =
  | "NOT_CONFIGURED"
  | "CONFIGURATION_ERROR"
  | "TIMEOUT"
  | "UNREACHABLE"
  | "UNAUTHORIZED"
  | "NOT_FOUND"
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
  readonly serviceName?: string;
  readonly timeoutMs?: number;
  readonly fetchImpl?: OpenMetadataFetchLike;
}

export interface OpenMetadataProfileRequest {
  readonly dataSourceId: string;
  readonly connectorType: string;
  readonly tableFqn?: string;
  readonly database?: string;
  readonly schemaName?: string;
  readonly table?: string;
}

export const MAX_OPENMETADATA_RESPONSE_BYTES = 512 * 1024;
const DEFAULT_OPENMETADATA_TIMEOUT_MS = 8_000;
const MIN_TIMEOUT_MS = 250;
const MAX_TIMEOUT_MS = 30_000;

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
    (parsed.protocol !== "https:" && parsed.protocol !== "http:") ||
    parsed.username ||
    parsed.password ||
    parsed.hash ||
    parsed.search
  ) {
    throw new OpenMetadataOperationalError(
      "CONFIGURATION_ERROR",
      "OpenMetadata base URL must be a credential-free HTTP(S) origin/path.",
    );
  }
  return parsed.toString().replace(/\/+$/, "");
}

function resolveApiToken(config?: OpenMetadataAdapterConfig): string {
  return (config?.apiToken ?? process.env.OPENMETADATA_API_TOKEN ?? "").trim();
}

function resolveTableFqn(request: OpenMetadataProfileRequest, config?: OpenMetadataAdapterConfig): string {
  const explicit = (request.tableFqn ?? process.env.OPENMETADATA_TABLE_FQN ?? "").trim();
  if (explicit) return explicit;
  const serviceName = (config?.serviceName ?? process.env.OPENMETADATA_SERVICE_NAME ?? "").trim();
  const table = (request.table ?? "").trim();
  if (serviceName && table) {
    return [serviceName, request.database?.trim(), request.schemaName?.trim(), table]
      .filter((part): part is string => Boolean(part))
      .join(".");
  }
  throw new OpenMetadataOperationalError(
    "CONFIGURATION_ERROR",
    "OpenMetadata table FQN cannot be resolved for this data source (set OPENMETADATA_SERVICE_NAME or OPENMETADATA_TABLE_FQN).",
  );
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

/**
 * Normalizes OpenMetadata table/column profile metrics into the D-046 result
 * contract. Only dimensions with real reported metric evidence are emitted;
 * absent evidence is never fabricated as a passing quality result.
 */
export function normalizeOpenMetadataProfile(
  payload: unknown,
): DataQualityDimensionResult[] {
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
  const columns = Array.isArray(payload.columns)
    ? payload.columns.filter(isRecord)
    : [];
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

  // COMPLETENESS from null counts when profile data exists.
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

  // VALIDITY only when the profiler reports invalid value counts.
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

  // DUPLICATE when the profiler reports duplicate counts.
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

  // FRESHNESS when OpenMetadata exposes a freshness lag metric.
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

  // RANGE when the profiler reports explicit range violations.
  const rangeViolations = finiteNumber(
    profile.rangeViolationCount ?? profile.rangeViolations,
  );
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
    const fqn = resolveTableFqn(request, this.config);
    const fetchFn: OpenMetadataFetchLike | undefined =
      this.config?.fetchImpl ?? (globalThis.fetch as OpenMetadataFetchLike | undefined);
    if (typeof fetchFn !== "function") {
      throw new OpenMetadataOperationalError(
        "UNREACHABLE",
        "HTTP fetch runtime is unavailable for OpenMetadata profiling.",
      );
    }
    const timeoutMs = resolveTimeoutMs(this.config);
    const endpoint = `${baseUrl}/api/v1/tables/name/${encodeURIComponent(fqn)}?fields=profile,tableProfile,columns`;
    const token = resolveApiToken(this.config);
    const controller = new AbortController();
    const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);
    timeoutHandle.unref?.();

    try {
      const response = await fetchFn(endpoint, {
        method: "GET",
        redirect: "error",
        headers: {
          Accept: "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        signal: controller.signal,
      });
      if (response.status === 401 || response.status === 403) {
        throw new OpenMetadataOperationalError(
          "UNAUTHORIZED",
          "OpenMetadata rejected the configured API token.",
          response.status,
        );
      }
      if (response.status === 404) {
        throw new OpenMetadataOperationalError(
          "NOT_FOUND",
          "OpenMetadata table profile was not found for the resolved table FQN.",
          response.status,
        );
      }
      if (!response.ok) {
        throw new OpenMetadataOperationalError(
          "HTTP_ERROR",
          `OpenMetadata returned HTTP ${response.status}.`,
          response.status,
        );
      }
      const text = await readBoundedText(response);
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
    } catch (error: unknown) {
      if (error instanceof OpenMetadataOperationalError) throw error;
      const aborted =
        (error instanceof Error && error.name === "AbortError") || controller.signal.aborted;
      if (aborted) {
        throw new OpenMetadataOperationalError(
          "TIMEOUT",
          `OpenMetadata request timed out after ${timeoutMs}ms.`,
        );
      }
      throw new OpenMetadataOperationalError(
        "UNREACHABLE",
        `OpenMetadata request failed: ${sanitizeOperationalMessage(error)}`,
      );
    } finally {
      clearTimeout(timeoutHandle);
    }
  }
}

