import { Injectable } from "@nestjs/common";
import { lookup } from "node:dns/promises";
import { request as httpsRequest } from "node:https";
import { Socket } from "node:net";
import { Client as PostgresClient } from "pg";
import {
  isBlockedNetworkAddress,
  sanitizeConnectorError,
  type ConnectionTestResult,
  type PhysicalDataType,
  type PhysicalFieldDescriptor,
} from "@nuweraa/shared";
import { unsealDataSourceCredential } from "./data-source-credential.store";

const DEFAULT_CONNECTOR_TIMEOUT_MS = 5_000;
const MIN_CONNECTOR_TIMEOUT_MS = 250;
const MAX_CONNECTOR_TIMEOUT_MS = 30_000;
const MAX_REST_RESPONSE_BYTES = 256 * 1024;
const MAX_DISCOVERED_FIELDS = 500;

type ConnectorErrorCode =
  | "CONFIGURATION_ERROR"
  | "UNSUPPORTED_CONNECTOR"
  | "NETWORK_BLOCKED"
  | "DNS_FAILED"
  | "AUTH_FAILED"
  | "TIMEOUT"
  | "TLS_FAILED"
  | "CONNECTION_FAILED"
  | "HTTP_ERROR"
  | "REDIRECT_BLOCKED"
  | "RESPONSE_TOO_LARGE";

class ConnectorTestError extends Error {
  constructor(
    public readonly code: ConnectorErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ConnectorTestError";
  }
}

interface ResolvedTarget {
  readonly address: string;
  readonly family: 4 | 6;
}

export interface ExecuteConnectionTestParams {
  readonly dataSourceId: string;
  readonly organizationId: string;
  readonly connectorType: string;
  readonly connectionConfig: Record<string, unknown>;
  readonly credentialSecretRef: string | null;
}

function parsePositiveInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return fallback;
  const value = Math.floor(parsed);
  if (value < min || value > max) return fallback;
  return value;
}

function connectorTimeoutMs(): number {
  return parsePositiveInt(
    process.env.NUWERAA_CONNECTOR_TEST_TIMEOUT_MS,
    DEFAULT_CONNECTOR_TIMEOUT_MS,
    MIN_CONNECTOR_TIMEOUT_MS,
    MAX_CONNECTOR_TIMEOUT_MS,
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorCodeOf(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return undefined;
}

/**
 * Resolves a hostname and fails closed if any resolved address is loopback,
 * private, link-local, reserved or otherwise blocked by the shared network guard.
 */
async function resolveAllowedTarget(host: string): Promise<ResolvedTarget> {
  const trimmed = host.trim().replace(/^\[|\]$/g, "");
  if (!trimmed) {
    throw new ConnectorTestError("CONFIGURATION_ERROR", "A target host is required.");
  }
  if (isBlockedNetworkAddress(trimmed)) {
    throw new ConnectorTestError("NETWORK_BLOCKED", "Target resolves to a blocked network address.");
  }

  let resolved: Array<{ address: string; family: number }>;
  try {
    resolved = await lookup(trimmed, { all: true, verbatim: true });
  } catch {
    throw new ConnectorTestError("DNS_FAILED", "Target host could not be resolved.");
  }
  if (resolved.length === 0) {
    throw new ConnectorTestError("DNS_FAILED", "Target host did not resolve to an address.");
  }
  for (const entry of resolved) {
    if (isBlockedNetworkAddress(entry.address)) {
      throw new ConnectorTestError("NETWORK_BLOCKED", "Target resolves to a blocked network address.");
    }
  }
  const preferred = resolved.find((entry) => entry.family === 4) ?? resolved[0]!;
  return {
    address: preferred.address,
    family: preferred.family === 6 ? 6 : 4,
  };
}

function mapPostgresTypeToPhysical(dataType: string): PhysicalDataType {
  const normalized = dataType.toLowerCase();
  if (
    normalized.includes("int") ||
    normalized.includes("numeric") ||
    normalized.includes("decimal") ||
    normalized.includes("real") ||
    normalized.includes("double") ||
    normalized === "money"
  ) {
    return "NUMBER";
  }
  if (normalized === "boolean" || normalized === "bool") return "BOOLEAN";
  if (normalized === "date") return "DATE";
  if (normalized.includes("timestamp") || normalized.includes("time zone") || normalized === "time") {
    return "TIMESTAMP";
  }
  if (normalized === "json" || normalized === "jsonb") return "JSON";
  return "STRING";
}

function inferPhysicalType(value: unknown): PhysicalDataType {
  if (typeof value === "number") return "NUMBER";
  if (typeof value === "boolean") return "BOOLEAN";
  if (value === null || value === undefined) return "UNKNOWN";
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return "DATE";
    if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed) && Number.isFinite(Date.parse(trimmed))) return "TIMESTAMP";
    if (trimmed !== "" && Number.isFinite(Number(trimmed))) return "NUMBER";
    return "STRING";
  }
  if (typeof value === "object") return "JSON";
  return "STRING";
}

function normalizeError(error: unknown, connectorLabel: string): ConnectorTestError {
  if (error instanceof ConnectorTestError) return error;
  const code = errorCodeOf(error);
  if (code === "ETIMEDOUT" || code === "ECONNABORTED" || code === "ABORT_ERR") {
    return new ConnectorTestError("TIMEOUT", `${connectorLabel} connection test timed out.`);
  }
  if (code === "28P01" || code === "28000" || code === "42501") {
    return new ConnectorTestError("AUTH_FAILED", `${connectorLabel} authentication failed.`);
  }
  if (
    code === "DEPTH_ZERO_SELF_SIGNED_CERT" ||
    code === "SELF_SIGNED_CERT_IN_CHAIN" ||
    code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE" ||
    code === "ERR_TLS_CERT_ALTNAME_INVALID" ||
    code === "CERT_HAS_EXPIRED"
  ) {
    return new ConnectorTestError("TLS_FAILED", `${connectorLabel} TLS verification failed.`);
  }
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") {
    return new ConnectorTestError("DNS_FAILED", `${connectorLabel} host could not be resolved.`);
  }
  if (code === "ECONNREFUSED" || code === "EHOSTUNREACH" || code === "ENETUNREACH" || code === "ECONNRESET") {
    return new ConnectorTestError("CONNECTION_FAILED", `${connectorLabel} could not be reached.`);
  }
  return new ConnectorTestError("CONNECTION_FAILED", `${connectorLabel} connection failed.`);
}

function baseResult(startedAt: number, testedAt: Date): Pick<ConnectionTestResult, "testedAt" | "latencyMs"> {
  return {
    testedAt: testedAt.toISOString(),
    latencyMs: Math.max(0, Date.now() - startedAt),
  };
}

function failureResult(
  startedAt: number,
  error: ConnectorTestError,
  rawError?: unknown,
): ConnectionTestResult {
  const testedAt = new Date();
  return {
    success: false,
    ...baseResult(startedAt, testedAt),
    message: error.message,
    errorCode: error.code,
    sanitizedError: rawError !== undefined ? sanitizeConnectorError(rawError) : error.message,
  };
}

function successResult(
  startedAt: number,
  message: string,
  schemaDiscovered?: readonly PhysicalFieldDescriptor[],
): ConnectionTestResult {
  const testedAt = new Date();
  return {
    success: true,
    ...baseResult(startedAt, testedAt),
    message,
    ...(schemaDiscovered && schemaDiscovered.length > 0 ? { schemaDiscovered } : {}),
  };
}

function inferRestSchema(payload: unknown, rootJsonPath: string | undefined): PhysicalFieldDescriptor[] {
  let current: unknown = payload;
  if (rootJsonPath) {
    const segments = rootJsonPath
      .trim()
      .replace(/^\$\.?/, "")
      .split(".")
      .map((segment) => segment.trim())
      .filter(Boolean);
    for (const segment of segments) {
      if (Array.isArray(current)) {
        current = current[0];
      }
      if (!isRecord(current)) {
        return [];
      }
      current = current[segment];
    }
  }
  if (Array.isArray(current)) {
    current = current.find((entry) => entry !== null && entry !== undefined) ?? current[0];
  }
  if (!isRecord(current)) return [];
  return Object.entries(current)
    .slice(0, MAX_DISCOVERED_FIELDS)
    .map(([fieldName, value]) => ({
      fieldName: fieldName.slice(0, 160),
      physicalDataType: inferPhysicalType(value),
      nullable: value === null || value === undefined,
    }));
}

function restHeadersWithCredentials(
  config: Record<string, unknown>,
  credentials: Record<string, string>,
): Record<string, string> {
  const headers: Record<string, string> = {};
  if (isRecord(config.headers)) {
    for (const [name, value] of Object.entries(config.headers)) {
      if (typeof value === "string") headers[name] = value;
    }
  }
  if (typeof credentials.authorization === "string" && credentials.authorization.trim()) {
    headers.Authorization = credentials.authorization.trim();
  } else if (typeof credentials.token === "string" && credentials.token.trim()) {
    headers.Authorization = `Bearer ${credentials.token.trim()}`;
  } else if (typeof credentials.apiKey === "string" && credentials.apiKey.trim()) {
    headers["X-API-Key"] = credentials.apiKey.trim();
  } else if (typeof credentials.username === "string" && typeof credentials.password === "string") {
    headers.Authorization = `Basic ${Buffer.from(
      `${credentials.username}:${credentials.password}`,
      "utf8",
    ).toString("base64")}`;
  }
  return headers;
}

@Injectable()
export class ConnectorExecutorService {
  private async executePostgres(
    config: Record<string, unknown>,
    credentials: Record<string, string>,
    timeoutMs: number,
  ): Promise<{ message: string; schemaDiscovered?: PhysicalFieldDescriptor[] }> {
    const host = typeof config.host === "string" ? config.host.trim() : "";
    const port = typeof config.port === "number" ? config.port : Number(config.port);
    const database = typeof config.database === "string" ? config.database.trim() : "";
    const user = typeof config.username === "string" ? config.username.trim() : "";
    const password = credentials.password;
    if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || !database || !user) {
      throw new ConnectorTestError("CONFIGURATION_ERROR", "PostgreSQL connection configuration is incomplete.");
    }
    if (typeof password !== "string" || password.length === 0) {
      throw new ConnectorTestError("CONFIGURATION_ERROR", "A PostgreSQL password credential is required.");
    }

    const target = await resolveAllowedTarget(host);
    const ssl = config.ssl === true;
    const client = new PostgresClient({
      host,
      port,
      database,
      user,
      password,
      ssl: ssl ? { rejectUnauthorized: true } : false,
      connectionTimeoutMillis: timeoutMs,
      query_timeout: timeoutMs,
      statement_timeout: timeoutMs,
      application_name: "nuweraa-connector-test",
      // Pin the TCP connection to the already-validated address while preserving
      // the original hostname for TLS SNI/certificate verification.
      stream: () => {
        const socket = new Socket();
        const originalConnect = Socket.prototype.connect;
        (socket as unknown as { connect: (...args: unknown[]) => unknown }).connect = (
          portArg?: number,
          _hostArg?: string,
          callbackArg?: () => void,
        ) => {
          const options = {
            host: target.address,
            port: portArg,
            family: target.family,
          };
          if (typeof callbackArg === "function") {
            return (originalConnect as (...args: unknown[]) => unknown).call(socket, options, callbackArg);
          }
          return (originalConnect as (...args: unknown[]) => unknown).call(socket, options);
        };
        return socket;
      },
    } as never);

    const connectWithTimeout = async (): Promise<void> => {
      let timeoutHandle: NodeJS.Timeout | undefined;
      try {
        await Promise.race([
          client.connect(),
          new Promise<never>((_, reject) => {
            timeoutHandle = setTimeout(
              () => reject(new ConnectorTestError("TIMEOUT", "PostgreSQL connection test timed out.")),
              timeoutMs + 250,
            );
            timeoutHandle.unref?.();
          }),
        ]);
      } finally {
        if (timeoutHandle) clearTimeout(timeoutHandle);
      }
    };

    try {
      await connectWithTimeout();
      await client.query("SELECT 1");

      let schemaDiscovered: PhysicalFieldDescriptor[] | undefined;
      const table = typeof config.table === "string" ? config.table.trim() : "";
      const schema = typeof config.schema === "string" ? config.schema.trim() : "public";
      if (table) {
        const result = await client.query(
          `SELECT column_name, data_type, is_nullable
             FROM information_schema.columns
            WHERE table_schema = $1 AND table_name = $2
            ORDER BY ordinal_position
            LIMIT $3`,
          [schema, table, MAX_DISCOVERED_FIELDS],
        );
        schemaDiscovered = result.rows.map((row: Record<string, unknown>) => ({
          fieldName: String(row.column_name).slice(0, 160),
          physicalDataType: mapPostgresTypeToPhysical(String(row.data_type ?? "")),
          nullable: String(row.is_nullable).toUpperCase() === "YES",
          namespaceName: schema.slice(0, 160),
          tableName: table.slice(0, 160),
        }));
      }
      return { message: "PostgreSQL connection succeeded.", schemaDiscovered };
    } finally {
      await client.end().catch(() => undefined);
    }
  }

  private async executeRest(
    config: Record<string, unknown>,
    credentials: Record<string, string>,
    timeoutMs: number,
  ): Promise<{ message: string; schemaDiscovered?: PhysicalFieldDescriptor[] }> {
    const endpointRaw = typeof config.endpointUrl === "string" ? config.endpointUrl.trim() : "";
    let endpoint: URL;
    try {
      endpoint = new URL(endpointRaw);
    } catch {
      throw new ConnectorTestError("CONFIGURATION_ERROR", "REST endpointUrl is not a valid URL.");
    }
    if (endpoint.protocol !== "https:") {
      throw new ConnectorTestError("CONFIGURATION_ERROR", "REST endpointUrl must use https://.");
    }
    if (endpoint.username || endpoint.password || endpoint.hash) {
      throw new ConnectorTestError("CONFIGURATION_ERROR", "REST endpointUrl must not embed credentials or fragments.");
    }
    const method = config.method === "POST" ? "POST" : "GET";
    const headers = restHeadersWithCredentials(config, credentials);
    headers.Accept = headers.Accept ?? "application/json";

    const resolved = await resolveAllowedTarget(endpoint.hostname);

    const response = await new Promise<{
      status: number;
      contentType: string;
      body: Buffer;
    }>((resolve, reject) => {
      let settled = false;
      const finish = (callback: () => void): void => {
        if (settled) return;
        settled = true;
        callback();
      };
      const request = httpsRequest(
        endpoint,
        {
          method,
          headers,
          // Pin DNS resolution to the validated address to reduce DNS-rebinding risk.
          lookup: ((hostname: string, options: unknown, callback: (...args: unknown[]) => void) => {
            if (hostname.toLowerCase() !== endpoint.hostname.toLowerCase()) {
              callback(new ConnectorTestError("NETWORK_BLOCKED", "Unexpected target hostname."));
              return;
            }
            const maybeAll = isRecord(options) && options.all === true;
            if (maybeAll) {
              callback(null, [{ address: resolved.address, family: resolved.family }]);
            } else {
              callback(null, resolved.address, resolved.family);
            }
          }) as never,
        },
        (incoming) => {
          const status = incoming.statusCode ?? 0;
          const contentType = String(incoming.headers["content-type"] ?? "");
          const chunks: Buffer[] = [];
          let totalBytes = 0;
          incoming.on("data", (chunk: Buffer | string) => {
            const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            totalBytes += buffer.byteLength;
            if (totalBytes > MAX_REST_RESPONSE_BYTES) {
              incoming.destroy();
              finish(() =>
                reject(new ConnectorTestError("RESPONSE_TOO_LARGE", "REST response exceeded the size limit.")),
              );
              return;
            }
            chunks.push(buffer);
          });
          incoming.on("end", () => {
            finish(() => resolve({ status, contentType, body: Buffer.concat(chunks) }));
          });
          incoming.on("error", (error) => {
            finish(() => reject(error));
          });
        },
      );
      request.setTimeout(timeoutMs, () => {
        request.destroy(Object.assign(new Error("Request timed out"), { code: "ETIMEDOUT" }));
      });
      request.on("error", (error) => {
        finish(() => reject(error));
      });
      request.end();
    });

    if (response.status >= 300 && response.status < 400) {
      throw new ConnectorTestError("REDIRECT_BLOCKED", "REST endpoint returned a redirect; redirects are not followed.");
    }
    if (response.status === 401 || response.status === 403) {
      throw new ConnectorTestError("AUTH_FAILED", `REST endpoint rejected credentials (HTTP ${response.status}).`);
    }
    if (response.status < 200 || response.status >= 300) {
      throw new ConnectorTestError("HTTP_ERROR", `REST endpoint returned HTTP ${response.status}.`);
    }

    let schemaDiscovered: PhysicalFieldDescriptor[] | undefined;
    const bodyText = response.body.toString("utf8").trim();
    if (bodyText && (response.contentType.toLowerCase().includes("json") || /^[\[{]/.test(bodyText))) {
      try {
        const payload: unknown = JSON.parse(bodyText);
        schemaDiscovered = inferRestSchema(
          payload,
          typeof config.rootJsonPath === "string" ? config.rootJsonPath : undefined,
        );
      } catch {
        schemaDiscovered = undefined;
      }
    }
    return { message: "REST connection succeeded.", schemaDiscovered };
  }

  async testConnection(params: ExecuteConnectionTestParams): Promise<ConnectionTestResult> {
    const startedAt = Date.now();
    const timeoutMs = connectorTimeoutMs();
    try {
      if (params.connectorType !== "POSTGRESQL" && params.connectorType !== "REST") {
        throw new ConnectorTestError(
          "UNSUPPORTED_CONNECTOR",
          `${params.connectorType} runtime connection tests are not enabled in this increment.`,
        );
      }

      let credentials: Record<string, string> = {};
      if (params.credentialSecretRef) {
        try {
          credentials = await unsealDataSourceCredential(params.credentialSecretRef, {
            sourceId: params.dataSourceId,
            organizationId: params.organizationId,
          });
        } catch {
          throw new ConnectorTestError(
            "CONFIGURATION_ERROR",
            "Stored credentials could not be read for this data source.",
          );
        }
      }

      const result =
        params.connectorType === "POSTGRESQL"
          ? await this.executePostgres(params.connectionConfig, credentials, timeoutMs)
          : await this.executeRest(params.connectionConfig, credentials, timeoutMs);

      return successResult(startedAt, result.message, result.schemaDiscovered);
    } catch (error: unknown) {
      const normalized = normalizeError(error, params.connectorType);
      return failureResult(startedAt, normalized, error);
    }
  }
}
