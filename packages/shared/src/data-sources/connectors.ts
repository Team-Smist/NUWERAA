import type { PhysicalFieldDescriptor } from "./mapping";
import { DATA_SOURCE_CONNECTOR_TYPES, type DataSourceConnectorType } from "./types";

export interface CsvConnectorConfig {
  readonly delimiter: string;
  readonly quoteChar: string;
  readonly hasHeader: boolean;
  readonly encoding: "utf-8" | "ascii" | "latin1";
  readonly skipRows: number;
  readonly dateFormat?: string;
}

export const DEFAULT_CSV_CONFIG: CsvConnectorConfig = {
  delimiter: ",",
  quoteChar: '"',
  hasHeader: true,
  encoding: "utf-8",
  skipRows: 0,
};

export interface ExcelConnectorConfig {
  readonly sheetName?: string;
  readonly sheetIndex: number;
  readonly hasHeader: boolean;
  readonly skipRows: number;
  readonly dateFormat?: string;
}

export const DEFAULT_EXCEL_CONFIG: ExcelConnectorConfig = {
  sheetIndex: 0,
  hasHeader: true,
  skipRows: 0,
};

export interface DatabaseConnectorConfig {
  readonly host: string;
  readonly port: number;
  readonly database: string;
  readonly username: string;
  readonly ssl: boolean;
  readonly query?: string;
  readonly schema?: string;
  readonly table?: string;
}

export interface RestConnectorConfig {
  readonly endpointUrl: string;
  readonly method: "GET" | "POST";
  readonly headers?: Readonly<Record<string, string>>;
  readonly rootJsonPath?: string;
}

/** Discriminated to prevent invalid connector/configuration combinations. */
export type ConnectionTestRequest =
  | { readonly connectorType: "CSV"; readonly config: CsvConnectorConfig; readonly sampleDataPayload?: string }
  | { readonly connectorType: "EXCEL"; readonly config: ExcelConnectorConfig; readonly sampleDataPayload?: string }
  | { readonly connectorType: "POSTGRESQL" | "MYSQL" | "MSSQL"; readonly config: DatabaseConnectorConfig }
  | { readonly connectorType: "REST" | "GOOGLE_SHEETS"; readonly config: RestConnectorConfig };

export interface ConnectionTestResult {
  readonly success: boolean;
  readonly testedAt: string;
  readonly latencyMs: number;
  readonly message: string;
  readonly schemaDiscovered?: readonly PhysicalFieldDescriptor[];
  readonly errorCode?: string;
  readonly sanitizedError?: string;
}

/* -------------------------------------------------------------------------- */
/* Deterministic Connector Configuration Validation (DEMO 06)                 */
/* -------------------------------------------------------------------------- */

export const MAX_CONNECTION_CONFIG_BYTES = 16_384;
export const MAX_CONNECTION_CONFIG_DEPTH = 4;

export interface ConnectorConfigurationValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
}

const SECRET_LIKE_KEY_RX =
  /pass(?:word|wd|phrase)?|secret|token|api[-_]?key|credential|authorization|cookie|private[-_]?key|access[-_]?key/i;

const SENSITIVE_HEADER_RX =
  /authorization|authentication|cookie|token|secret|password|passwd|credential|signature|session|api[-_]?key|access[-_]?key|subscription[-_]?key|private[-_]?key|security[-_]?token|x[-_]auth|(?:^|[-_])key$/i;

const CSV_ALLOWED_KEYS = new Set(["delimiter", "quoteChar", "hasHeader", "encoding", "skipRows", "dateFormat"]);
const EXCEL_ALLOWED_KEYS = new Set(["sheetName", "sheetIndex", "hasHeader", "skipRows", "dateFormat"]);
const DB_ALLOWED_KEYS = new Set(["host", "port", "database", "username", "ssl", "query", "schema", "table"]);
const REST_ALLOWED_KEYS = new Set(["endpointUrl", "method", "headers", "rootJsonPath"]);
const SENSITIVE_HEADER_NAMES = new Set(["authorization", "authentication", "cookie", "token", "secret", "password", "passwd", "credential", "signature", "session", "x-auth"]);
const CSV_ENCODINGS = new Set(["utf-8", "ascii", "latin1"]);

function isPlainConfigObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function hasControlCharacters(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function hasUnsafeDepth(value: unknown, depth: number, maxDepth: number): boolean {
  if (depth > maxDepth) return true;
  if (Array.isArray(value)) return value.some((item) => hasUnsafeDepth(item, depth + 1, maxDepth));
  if (isPlainConfigObject(value)) {
    return Object.keys(value).some((key) => hasUnsafeDepth(value[key], depth + 1, maxDepth));
  }
  return false;
}

function isBlockedIPv4(ip: string): boolean {
  const parts = ip.split(".");
  if (parts.length !== 4) return true;
  const octets = parts.map((part) => Number(part));
  if (octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) return true;
  const [a, b, c] = octets as [number, number, number, number];
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113)
  );
}

function parseIPv6Groups(address: string): number[] | null {
  const [rawHead, rawTail, extra] = address.split("::");
  if (extra !== undefined) return null;
  const head = rawHead ? rawHead.split(":") : [];
  const tail = rawTail !== undefined ? (rawTail ? rawTail.split(":") : []) : [];
  if (rawTail === undefined && head.length !== 8) return null;
  if (head.length + tail.length > 8) return null;
  const missing = rawTail === undefined ? 0 : 8 - head.length - tail.length;
  if (rawTail !== undefined && missing < 1) return null;
  const groups = [...head, ...Array.from({ length: missing }, () => "0"), ...tail];
  if (groups.length !== 8) return null;
  const parsed: number[] = [];
  for (const group of groups) {
    if (group.includes(".")) {
      const ipv4 = group.split(".").map((part) => Number(part));
      if (ipv4.length !== 4 || ipv4.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return null;
      parsed.push((ipv4[0]! << 8) | ipv4[1]!, (ipv4[2]! << 8) | ipv4[3]!);
    } else {
      if (!/^[0-9a-f]{1,4}$/i.test(group)) return null;
      parsed.push(parseInt(group, 16));
    }
  }
  return parsed.length === 8 ? parsed : null;
}

/** Shared pure network guard used by config checks and runtime DNS resolution. */
export function isBlockedNetworkAddress(address: string): boolean {
  const normalized = address.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!normalized || normalized.includes("%")) return true;
  if (!normalized.includes(":")) return isBlockedIPv4(normalized);
  const groups = parseIPv6Groups(normalized);
  if (!groups) return true;
  const [first, second] = groups as [number, number, ...number[]];
  // IPv4-mapped / IPv4-compatible addresses (::ffff:a.b.c.d or ::a.b.c.d).
  if (groups.slice(0, 5).every((group) => group === 0) && (groups[5] === 0xffff || groups[5] === 0)) {
    const mapped = `${groups[6]! >> 8}.${groups[6]! & 0xff}.${groups[7]! >> 8}.${groups[7]! & 0xff}`;
    return isBlockedIPv4(mapped);
  }
  // Allow only global unicast; block loopback, unspecified, ULA, link-local, multicast, and special ranges.
  if ((first & 0xe000) !== 0x2000) return true;
  if (first === 0x2001 && second === 0x0db8) return true;
  if (first === 0x2001 && second === 0x0000) return true;
  if (first === 0x2002) return true;
  return false;
}

function isBlockedHostname(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase().replace(/\.+$/, "");
  if (!normalized) return true;
  if (
    normalized === "localhost" ||
    normalized.endsWith(".localhost") ||
    normalized === "metadata.google.internal" ||
    normalized.endsWith(".internal") ||
    normalized.endsWith(".local") ||
    normalized === "ip6-localhost" ||
    normalized === "ip6-loopback"
  ) {
    return true;
  }
  // IPv6 literals are not permitted for connector targets in the MVP boundary.
  if (normalized.includes(":")) return true;
  if (/^\d+(?:\.\d+){3}$/.test(normalized)) return isBlockedIPv4(normalized);
  // Reject single-label hosts (search-domain resolution can bypass allowlists).
  if (!normalized.includes(".")) return true;
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(normalized)) {
    return true;
  }
  return false;
}

function validateHostField(value: unknown, field: string, errors: string[]): void {
  if (typeof value !== "string" || !value.trim()) {
    errors.push(`${field} is required and must be a non-empty string.`);
    return;
  }
  const host = value.trim();
  if (
    host.length > 253 ||
    hasControlCharacters(host) ||
    host.includes("://") ||
    host.includes("/") ||
    host.includes("@") ||
    /\s/.test(host)
  ) {
    errors.push(`${field} must be a plain hostname or public IP address.`);
    return;
  }
  if (isBlockedHostname(host)) {
    errors.push(`${field} targets a loopback, private, link-local, or disallowed host.`);
  }
}

function isSafeDateFormat(value: string): boolean {
  if (!value || value.length > 64) return false;
  return /^(?:YYYY|YY|MM|DD|HH|mm|ss|[-/:.\sT])+$/.test(value) && /(?:YYYY|YY|MM|DD)/.test(value);
}

function validateDateFormatField(value: unknown, errors: string[]): void {
  if (value === undefined) return;
  if (typeof value !== "string" || !isSafeDateFormat(value)) {
    errors.push("dateFormat must be a supported deterministic date format token string (YYYY, YY, MM, DD, HH, mm, ss).");
  }
}

function checkAllowedKeys(
  config: Record<string, unknown>,
  allowed: ReadonlySet<string>,
  connectorType: string,
  errors: string[],
): void {
  for (const key of Object.keys(config)) {
    if (allowed.has(key)) continue;
    if (SECRET_LIKE_KEY_RX.test(key)) {
      errors.push(`Secret-like connectionConfig field "${key}" must be supplied through the credentials endpoint.`);
    } else {
      errors.push(`Unsupported connectionConfig field "${key}" for ${connectorType}.`);
    }
  }
}

function validateCsvConfiguration(config: Record<string, unknown>, errors: string[]): void {
  checkAllowedKeys(config, CSV_ALLOWED_KEYS, "CSV", errors);
  let delimiter = ",";
  let quoteChar = '"';
  if (config.delimiter !== undefined) {
    if (
      typeof config.delimiter !== "string" ||
      config.delimiter.length !== 1 ||
      config.delimiter === "\n" ||
      config.delimiter === "\r"
    ) {
      errors.push("delimiter must be a single non-newline character.");
    } else {
      delimiter = config.delimiter;
    }
  }
  if (config.quoteChar !== undefined) {
    if (
      typeof config.quoteChar !== "string" ||
      config.quoteChar.length !== 1 ||
      config.quoteChar === "\n" ||
      config.quoteChar === "\r"
    ) {
      errors.push("quoteChar must be a single non-newline character.");
    } else {
      quoteChar = config.quoteChar;
    }
  }
  if (delimiter === quoteChar) {
    errors.push("delimiter and quoteChar must differ.");
  }
  if (config.hasHeader !== undefined && typeof config.hasHeader !== "boolean") {
    errors.push("hasHeader must be a boolean.");
  }
  if (config.encoding !== undefined && (typeof config.encoding !== "string" || !CSV_ENCODINGS.has(config.encoding))) {
    errors.push("encoding must be one of utf-8, ascii, or latin1.");
  }
  if (
    config.skipRows !== undefined &&
    (typeof config.skipRows !== "number" ||
      !Number.isInteger(config.skipRows) ||
      config.skipRows < 0 ||
      config.skipRows > 100_000)
  ) {
    errors.push("skipRows must be an integer between 0 and 100000.");
  }
  validateDateFormatField(config.dateFormat, errors);
}

function validateExcelConfiguration(config: Record<string, unknown>, errors: string[]): void {
  checkAllowedKeys(config, EXCEL_ALLOWED_KEYS, "EXCEL", errors);
  if (
    config.sheetName !== undefined &&
    (typeof config.sheetName !== "string" ||
      !config.sheetName.trim() ||
      config.sheetName.length > 128 ||
      hasControlCharacters(config.sheetName))
  ) {
    errors.push("sheetName must be a non-empty string of at most 128 characters without control characters.");
  }
  if (
    config.sheetIndex !== undefined &&
    (typeof config.sheetIndex !== "number" ||
      !Number.isInteger(config.sheetIndex) ||
      config.sheetIndex < 0 ||
      config.sheetIndex > 1_000)
  ) {
    errors.push("sheetIndex must be an integer between 0 and 1000.");
  }
  if (config.hasHeader !== undefined && typeof config.hasHeader !== "boolean") {
    errors.push("hasHeader must be a boolean.");
  }
  if (
    config.skipRows !== undefined &&
    (typeof config.skipRows !== "number" ||
      !Number.isInteger(config.skipRows) ||
      config.skipRows < 0 ||
      config.skipRows > 100_000)
  ) {
    errors.push("skipRows must be an integer between 0 and 100000.");
  }
  validateDateFormatField(config.dateFormat, errors);
}

function validateDatabaseConfiguration(
  connectorType: string,
  config: Record<string, unknown>,
  errors: string[],
): void {
  checkAllowedKeys(config, DB_ALLOWED_KEYS, connectorType, errors);
  validateHostField(config.host, "host", errors);
  if (
    typeof config.port !== "number" ||
    !Number.isInteger(config.port) ||
    config.port < 1 ||
    config.port > 65_535
  ) {
    errors.push("port is required and must be an integer between 1 and 65535.");
  }
  if (
    typeof config.database !== "string" ||
    !config.database.trim() ||
    config.database.length > 128 ||
    hasControlCharacters(config.database)
  ) {
    errors.push("database is required and must be a non-empty string without control characters.");
  }
  if (
    typeof config.username !== "string" ||
    !config.username.trim() ||
    config.username.length > 128 ||
    hasControlCharacters(config.username)
  ) {
    errors.push("username is required and must be a non-empty string without control characters.");
  }
  if (typeof config.ssl !== "boolean") {
    errors.push("ssl is required and must be a boolean.");
  }
  for (const [field, maxLength] of [
    ["query", 2_000],
    ["schema", 128],
    ["table", 128],
  ] as const) {
    const value = config[field];
    if (
      value !== undefined &&
      (typeof value !== "string" || !value.trim() || value.length > maxLength || hasControlCharacters(value))
    ) {
      errors.push(`${field} must be a non-empty string of at most ${maxLength} characters without control characters.`);
    }
  }
}

function validateRestHeaders(value: unknown, errors: string[]): void {
  if (!isPlainConfigObject(value)) {
    errors.push("headers must be a plain object of header name/value strings.");
    return;
  }
  const entries = Object.entries(value);
  if (entries.length > 20) {
    errors.push("headers may contain at most 20 entries.");
    return;
  }
  for (const [name, rawValue] of entries) {
    if (!/^[A-Za-z0-9-]+$/.test(name) || name.length > 100) {
      errors.push("headers contains an invalid header name.");
      continue;
    }
    if (SENSITIVE_HEADER_RX.test(name)) {
      errors.push(`Sensitive header "${name}" must be supplied through the credentials endpoint.`);
      continue;
    }
    if (typeof rawValue !== "string" || rawValue.length > 1_024 || hasControlCharacters(rawValue)) {
      errors.push(`headers.${name} must be a string of at most 1024 characters without control characters.`);
    }
  }
}

const SENSITIVE_QUERY_PARAM_RX = /token|secret|key|pass(?:word|wd|phrase)?|pwd|auth|credential|signature|sig|session|cookie/i;

function validateRestConfiguration(config: Record<string, unknown>, errors: string[]): void {
  checkAllowedKeys(config, REST_ALLOWED_KEYS, "REST", errors);
  if (typeof config.endpointUrl !== "string" || !config.endpointUrl.trim()) {
    errors.push("endpointUrl is required and must be a non-empty string.");
  } else {
    let parsed: URL | null = null;
    try {
      parsed = new URL(config.endpointUrl.trim());
    } catch {
      errors.push("endpointUrl must be a valid absolute URL.");
    }
    if (parsed) {
      if (parsed.protocol !== "https:") {
        errors.push("endpointUrl must use https://.");
      }
      if (parsed.username || parsed.password) {
        errors.push("endpointUrl must not embed credentials.");
      }
      if (isBlockedHostname(parsed.hostname)) {
        errors.push("endpointUrl targets a loopback, private, link-local, or disallowed host.");
      }
      for (const paramName of parsed.searchParams.keys()) {
        if (SENSITIVE_QUERY_PARAM_RX.test(paramName)) {
          errors.push("endpointUrl must not embed credentials or tokens in query parameters.");
          break;
        }
      }
      if (parsed.hash) {
        errors.push("endpointUrl must not include URL fragments that could hide credentials.");
      }
    }
  }
  if (config.method !== undefined && config.method !== "GET" && config.method !== "POST") {
    errors.push("method must be GET or POST.");
  }
  if (config.headers !== undefined) validateRestHeaders(config.headers, errors);
  if (
    config.rootJsonPath !== undefined &&
    (typeof config.rootJsonPath !== "string" ||
      !config.rootJsonPath.trim() ||
      config.rootJsonPath.length > 256 ||
      hasControlCharacters(config.rootJsonPath))
  ) {
    errors.push("rootJsonPath must be a non-empty string of at most 256 characters without control characters.");
  }
}

/**
 * Validates a stored connector `connectionConfig` deterministically before any
 * connection attempt. Enforces connector allowlisting, secret separation, bounded
 * shape/depth, and SSRF-safe host/URL rules. Pure and browser-safe.
 */
export function validateConnectorConfiguration(
  connectorType: string,
  config: unknown,
): ConnectorConfigurationValidationResult {
  const errors: string[] = [];
  if (!(DATA_SOURCE_CONNECTOR_TYPES as readonly string[]).includes(connectorType)) {
    return { valid: false, errors: ["Unsupported connectorType."] };
  }
  if (!isPlainConfigObject(config)) {
    return { valid: false, errors: ["connectionConfig must be a plain object."] };
  }
  let serialized: string;
  try {
    serialized = JSON.stringify(config);
  } catch {
    return { valid: false, errors: ["connectionConfig must be JSON-serializable."] };
  }
  if (serialized.length > MAX_CONNECTION_CONFIG_BYTES) {
    return {
      valid: false,
      errors: [`connectionConfig exceeds the maximum size of ${MAX_CONNECTION_CONFIG_BYTES} bytes.`],
    };
  }
  if (hasUnsafeDepth(config, 0, MAX_CONNECTION_CONFIG_DEPTH)) {
    return {
      valid: false,
      errors: [`connectionConfig exceeds the maximum nesting depth of ${MAX_CONNECTION_CONFIG_DEPTH}.`],
    };
  }
  for (const key of Object.keys(config)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") {
      errors.push(`connectionConfig field "${key}" is prohibited.`);
    }
  }

  switch (connectorType as DataSourceConnectorType) {
    case "CSV":
      validateCsvConfiguration(config, errors);
      break;
    case "EXCEL":
      validateExcelConfiguration(config, errors);
      break;
    case "POSTGRESQL":
    case "MYSQL":
    case "MSSQL":
      validateDatabaseConfiguration(connectorType, config, errors);
      break;
    case "REST":
    case "GOOGLE_SHEETS":
      validateRestConfiguration(config, errors);
      break;
  }

  const uniqueErrors = Array.from(new Set(errors));
  return { valid: uniqueErrors.length === 0, errors: uniqueErrors };
}

/**
 * Fast rejection for persisted/config payloads. Used by create/update to block
 * prototype-pollution keys, embedded secrets, oversized/deep objects and
 * invalid connector types before persistence. Does not require a complete config.
 */
export function assertConnectionConfigBoundary(
  connectorType: string,
  config: unknown,
): ConnectorConfigurationValidationResult {
  const errors: string[] = [];
  if (!(DATA_SOURCE_CONNECTOR_TYPES as readonly string[]).includes(connectorType)) {
    return { valid: false, errors: ["Unsupported connectorType."] };
  }
  if (!isPlainConfigObject(config)) {
    return { valid: false, errors: ["connectionConfig must be a plain object."] };
  }
  let serialized: string;
  try {
    serialized = JSON.stringify(config);
  } catch {
    return { valid: false, errors: ["connectionConfig must be JSON-serializable."] };
  }
  if (serialized.length > MAX_CONNECTION_CONFIG_BYTES) {
    errors.push(`connectionConfig exceeds the maximum size of ${MAX_CONNECTION_CONFIG_BYTES} bytes.`);
  }
  if (hasUnsafeDepth(config, 0, MAX_CONNECTION_CONFIG_DEPTH)) {
    errors.push(`connectionConfig exceeds the maximum nesting depth of ${MAX_CONNECTION_CONFIG_DEPTH}.`);
  }
  for (const key of Object.keys(config)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") {
      errors.push(`connectionConfig field "${key}" is prohibited.`);
    } else if (SECRET_LIKE_KEY_RX.test(key)) {
      errors.push(`Secret-like connectionConfig field "${key}" must be supplied through the credentials endpoint.`);
    }
  }
  if (isPlainConfigObject(config.headers)) {
    for (const name of Object.keys(config.headers)) {
      if (SENSITIVE_HEADER_NAMES.has(name.toLowerCase())) {
        errors.push(`Sensitive header "${name}" must be supplied through the credentials endpoint.`);
      }
    }
  }
  return { valid: errors.length === 0, errors };
}
