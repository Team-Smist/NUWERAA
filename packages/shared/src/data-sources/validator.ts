import type { CsvConnectorConfig } from "./connectors";
import {
  DEFAULT_DATA_QUALITY_POLICY,
  type CompletenessRuleConfig,
  type ValidityRuleConfig,
  type DuplicateRuleConfig,
  type FreshnessRuleConfig,
  type RangeRuleConfig,
  type DataQualityRuleDefinition,
  type DataQualityDimensionResult,
  type SourceValidationRunSummary,
  type DataQualityPolicy,
} from "./quality";
import type { PhysicalDataType } from "./mapping";
import { DATA_QUALITY_RULE_TYPES, type DataQualityRuleType } from "./types";

export type TabularRow = Record<string, unknown>;

export const MAX_SAFE_REGEX_LENGTH = 256 as const;
export const DEFAULT_CSV_MAX_BYTES = 10 * 1024 * 1024; // 10 MiB
export const DEFAULT_CSV_MAX_ROWS = 50_000 as const;
export const DEFAULT_CSV_MAX_COLUMNS = 256 as const;
export const PROHIBITED_CSV_HEADERS = ["__proto__", "constructor", "prototype"] as const;

export interface CsvParseBounds {
  readonly maxBytes?: number;
  readonly maxRows?: number;
  readonly maxColumns?: number;
}

export interface SafeRegexValidationResult {
  readonly safe: boolean;
  readonly reason?: string;
}

export class CsvParseError extends Error {
  constructor(
    message: string,
    readonly row: number,
  ) {
    super(message);
    this.name = "CsvParseError";
  }
}

interface ParsedQuantifier {
  readonly found: boolean;
  readonly isRepeating: boolean;
  readonly isUnbounded: boolean;
  readonly nextIndex: number;
  readonly invalidReason?: string;
}

function parseQuantifierAt(pattern: string, index: number): ParsedQuantifier {
  if (index >= pattern.length) {
    return { found: false, isRepeating: false, isUnbounded: false, nextIndex: index };
  }
  const ch = pattern[index];
  if (ch === "+" || ch === "*") {
    const next = pattern[index + 1] === "?" ? index + 2 : index + 1;
    return { found: true, isRepeating: true, isUnbounded: true, nextIndex: next };
  }
  if (ch === "?") {
    const next = pattern[index + 1] === "?" ? index + 2 : index + 1;
    return { found: true, isRepeating: false, isUnbounded: false, nextIndex: next };
  }
  if (ch === "{") {
    const closeBrace = pattern.indexOf("}", index + 1);
    if (closeBrace !== -1) {
      const inner = pattern.slice(index + 1, closeBrace);
      const exactMatch = /^(\d+)$/.exec(inner);
      if (exactMatch) {
        const count = Number(exactMatch[1]);
        if (!Number.isInteger(count) || count > 1000) {
          return {
            found: true,
            isRepeating: true,
            isUnbounded: false,
            nextIndex: closeBrace + 1,
            invalidReason: "Regex repetition bound exceeds maximum allowed limit (1000).",
          };
        }
        const next = pattern[closeBrace + 1] === "?" ? closeBrace + 2 : closeBrace + 1;
        return { found: true, isRepeating: count > 1, isUnbounded: false, nextIndex: next };
      }
      const rangeMatch = /^(\d+),(\d*)$/.exec(inner);
      if (rangeMatch) {
        const min = Number(rangeMatch[1]);
        const maxRaw = rangeMatch[2];
        const isUnbounded = maxRaw === "";
        const max = isUnbounded ? Infinity : Number(maxRaw);
        if (
          !Number.isInteger(min) ||
          min > 1000 ||
          (!isUnbounded && (!Number.isInteger(max) || max < min || max > 1000))
        ) {
          return {
            found: true,
            isRepeating: true,
            isUnbounded,
            nextIndex: closeBrace + 1,
            invalidReason: "Regex range quantifier bound is invalid or exceeds limit (1000).",
          };
        }
        const next = pattern[closeBrace + 1] === "?" ? closeBrace + 2 : closeBrace + 1;
        return {
          found: true,
          isRepeating: isUnbounded || max > 1,
          isUnbounded,
          nextIndex: next,
        };
      }
    }
  }
  return { found: false, isRepeating: false, isUnbounded: false, nextIndex: index };
}

interface RegexGroupFrame {
  hasRepeatingQuantifier: boolean;
  hasAlternation: boolean;
  branches: string[];
  currentBranch: string;
  branchHasUnboundedWildcard: boolean;
}

function hasAmbiguousAlternationBranches(branches: readonly string[]): boolean {
  if (branches.length <= 1) return false;
  const seen = new Set<string>();
  const firstChars = new Set<string>();
  const lastChars = new Set<string>();
  for (const raw of branches) {
    const b = raw.trim();
    if (b.length === 0) return true;
    if (seen.has(b)) return true;
    seen.add(b);
    // Wildcards, character classes, or shorthand classes inside quantified alternation can overlap
    if (b.startsWith(".") || b.startsWith("[") || /^\\[dDwWsS]/.test(b)) {
      return true;
    }
    if (b.endsWith(".") || b.endsWith("]")) {
      return true;
    }
    const first = b[0];
    const last = b[b.length - 1];
    if (firstChars.has(first) || lastChars.has(last)) {
      return true;
    }
    firstChars.add(first);
    lastChars.add(last);
  }
  return false;
}

/**
 * Linear O(n) safe regular-expression validator executed strictly BEFORE `new RegExp(...)`:
 * - Caps pattern length <= 256 (`MAX_SAFE_REGEX_LENGTH`).
 * - Rejects backreferences (`\1`..`\9`, `\k<name>`).
 * - Rejects nested repeating quantifiers (`(a+)+`, `(a*)*`, `([a-z]+)*`, `(.*a){10}`, etc.).
 * - Rejects ambiguous/overlapping quantified alternations (`(a|a)+`, `(a|ab)+`, `(a|)+`).
 * - Rejects adjacent unbounded wildcards in the same branch (`.*.*`, `.+.+`).
 */
export function validateSafeRegexPattern(pattern: string): SafeRegexValidationResult {
  if (typeof pattern !== "string" || pattern.length === 0) {
    return { safe: false, reason: "Regex pattern must be a non-empty string." };
  }
  if (pattern.length > MAX_SAFE_REGEX_LENGTH) {
    return {
      safe: false,
      reason: `Regex pattern length (${pattern.length}) exceeds maximum safe limit of ${MAX_SAFE_REGEX_LENGTH}.`,
    };
  }

  const stack: RegexGroupFrame[] = [
    {
      hasRepeatingQuantifier: false,
      hasAlternation: false,
      branches: [],
      currentBranch: "",
      branchHasUnboundedWildcard: false,
    },
  ];

  let inCharClass = false;
  let i = 0;

  while (i < pattern.length) {
    const ch = pattern[i];
    const top = stack[stack.length - 1];

    if (ch === "\\") {
      if (i + 1 >= pattern.length) {
        return { safe: false, reason: "Trailing escape backslash in regex pattern." };
      }
      const nextChar = pattern[i + 1];
      if (!inCharClass) {
        if (nextChar >= "1" && nextChar <= "9") {
          return { safe: false, reason: "Backreferences are prohibited in safe regex patterns." };
        }
        if (nextChar === "k" && pattern[i + 2] === "<") {
          return { safe: false, reason: "Named backreferences are prohibited in safe regex patterns." };
        }
      }
      const token = pattern.slice(i, i + 2);
      i += 2;
      if (!inCharClass) {
        top.currentBranch += token;
        const q = parseQuantifierAt(pattern, i);
        if (q.invalidReason) return { safe: false, reason: q.invalidReason };
        if (q.found) {
          if (q.isRepeating) top.hasRepeatingQuantifier = true;
          i = q.nextIndex;
        }
      }
      continue;
    }

    if (inCharClass) {
      if (ch === "]") {
        inCharClass = false;
        i += 1;
        const q = parseQuantifierAt(pattern, i);
        if (q.invalidReason) return { safe: false, reason: q.invalidReason };
        if (q.found) {
          if (q.isRepeating) top.hasRepeatingQuantifier = true;
          i = q.nextIndex;
        }
      } else {
        i += 1;
      }
      continue;
    }

    if (ch === "[") {
      inCharClass = true;
      top.currentBranch += "[";
      i += 1;
      continue;
    }

    if (ch === "(") {
      // Check lookbehind / lookaround syntax header `(?...)`
      let groupStart = i + 1;
      if (pattern[groupStart] === "?") {
        if (pattern.slice(groupStart, groupStart + 3) === "?<=" || pattern.slice(groupStart, groupStart + 3) === "?<!") {
          return { safe: false, reason: "Lookbehind assertions are prohibited in safe regex patterns." };
        }
        if (pattern[groupStart + 1] === ":" || pattern[groupStart + 1] === "=" || pattern[groupStart + 1] === "!") {
          groupStart += 2;
        }
      }
      stack.push({
        hasRepeatingQuantifier: false,
        hasAlternation: false,
        branches: [],
        currentBranch: "",
        branchHasUnboundedWildcard: false,
      });
      i = groupStart;
      continue;
    }

    if (ch === ")") {
      if (stack.length <= 1) {
        return { safe: false, reason: "Unmatched closing parenthesis in regex pattern." };
      }
      const closed = stack.pop()!;
      closed.branches.push(closed.currentBranch);
      const parent = stack[stack.length - 1];
      i += 1;

      const q = parseQuantifierAt(pattern, i);
      if (q.invalidReason) return { safe: false, reason: q.invalidReason };
      if (q.found) {
        if (q.isRepeating) {
          if (closed.hasRepeatingQuantifier) {
            return {
              safe: false,
              reason: "Nested repeating quantifiers are prohibited (ReDoS risk).",
            };
          }
          if (closed.hasAlternation && hasAmbiguousAlternationBranches(closed.branches)) {
            return {
              safe: false,
              reason: "Ambiguous quantified alternation is prohibited (ReDoS risk).",
            };
          }
          parent.hasRepeatingQuantifier = true;
        }
        i = q.nextIndex;
      }
      if (closed.hasRepeatingQuantifier) {
        parent.hasRepeatingQuantifier = true;
      }
      parent.currentBranch += "()";
      continue;
    }

    if (ch === "|") {
      top.hasAlternation = true;
      top.branches.push(top.currentBranch);
      top.currentBranch = "";
      top.branchHasUnboundedWildcard = false;
      i += 1;
      continue;
    }

    // Ordinary atom (including `.`)
    top.currentBranch += ch;
    i += 1;
    const q = parseQuantifierAt(pattern, i);
    if (q.invalidReason) return { safe: false, reason: q.invalidReason };
    if (q.found) {
      if (q.isRepeating) {
        top.hasRepeatingQuantifier = true;
        if (ch === "." && q.isUnbounded) {
          if (top.branchHasUnboundedWildcard) {
            return {
              safe: false,
              reason: "Adjacent or repeated unbounded wildcard quantifiers are prohibited (ReDoS risk).",
            };
          }
          top.branchHasUnboundedWildcard = true;
        }
      }
      i = q.nextIndex;
    }
  }

  if (inCharClass) {
    return { safe: false, reason: "Unclosed character class in regex pattern." };
  }
  if (stack.length !== 1) {
    return { safe: false, reason: "Unclosed group parenthesis in regex pattern." };
  }

  try {
    new RegExp(pattern);
  } catch {
    return { safe: false, reason: "Malformed regular expression syntax." };
  }

  return { safe: true };
}

const fail = (
  ruleId: string,
  ruleType: DataQualityRuleType,
  ruleName: string,
  message: string,
): DataQualityDimensionResult => ({
  ruleId,
  ruleType,
  ruleName,
  passed: false,
  checkedCount: 0,
  passedCount: 0,
  failedCount: 0,
  failureRate: 100,
  details: { configurationError: message },
});

const nonEmpty = (v: unknown) => v !== null && v !== undefined && String(v).trim() !== "";

function isProhibitedHeaderName(header: string): boolean {
  const trimmed = header.trim();
  const lower = trimmed.toLowerCase();
  return (
    (PROHIBITED_CSV_HEADERS as readonly string[]).includes(trimmed) ||
    (PROHIBITED_CSV_HEADERS as readonly string[]).includes(lower)
  );
}

/**
 * RFC-4180 parser with streaming byte, row, and column bounds and prototype-pollution header rejection.
 * Preserves quoted whitespace and embedded CRLF/newlines.
 */
export function parseSimpleCsv(
  csvContent: string,
  config: Pick<CsvConnectorConfig, "delimiter" | "quoteChar" | "hasHeader" | "skipRows" | "encoding"> = {
    delimiter: ",",
    quoteChar: '"',
    hasHeader: true,
    skipRows: 0,
    encoding: "utf-8",
  },
  bounds: CsvParseBounds = {},
): { headers: string[]; rows: TabularRow[] } {
  if (
    !config.delimiter ||
    config.delimiter.length !== 1 ||
    !config.quoteChar ||
    config.quoteChar.length !== 1 ||
    config.delimiter === config.quoteChar ||
    !Number.isInteger(config.skipRows) ||
    config.skipRows < 0 ||
    !["utf-8", "ascii", "latin1"].includes(config.encoding)
  ) {
    throw new CsvParseError("Invalid CSV connector configuration.", 0);
  }

  const maxBytes = bounds.maxBytes ?? DEFAULT_CSV_MAX_BYTES;
  const maxRows = bounds.maxRows ?? DEFAULT_CSV_MAX_ROWS;
  const maxColumns = bounds.maxColumns ?? DEFAULT_CSV_MAX_COLUMNS;

  if (
    !Number.isInteger(maxBytes) ||
    maxBytes <= 0 ||
    !Number.isInteger(maxRows) ||
    maxRows <= 0 ||
    !Number.isInteger(maxColumns) ||
    maxColumns <= 0
  ) {
    throw new CsvParseError("Invalid CSV parse bounds configuration.", 0);
  }

  const payloadBytes = new TextEncoder().encode(csvContent).byteLength;
  if (payloadBytes > maxBytes) {
    throw new CsvParseError(
      `CSV payload size (${payloadBytes} bytes) exceeds maximum limit of ${maxBytes} bytes.`,
      0,
    );
  }

  const maxPhysicalRecords = config.skipRows + (config.hasHeader ? 1 : 0) + maxRows;
  const records: string[][] = [];
  let record: string[] = [];
  let field = "";
  let inQuotes = false;
  let quoteClosed = false;
  let atFieldStart = true;
  let physicalRow = 1;

  const pushField = () => {
    if (record.length + 1 > maxColumns) {
      throw new CsvParseError(
        `CSV row exceeds maximum column limit of ${maxColumns}.`,
        physicalRow,
      );
    }
    record.push(field);
    field = "";
    atFieldStart = true;
    quoteClosed = false;
  };
  const pushRecord = () => {
    pushField();
    if (records.length + 1 > maxPhysicalRecords) {
      throw new CsvParseError(
        `CSV exceeds maximum data row limit of ${maxRows}.`,
        physicalRow,
      );
    }
    records.push(record);
    record = [];
  };

  for (let i = 0; i < csvContent.length; i += 1) {
    const char = csvContent[i];
    if (inQuotes) {
      if (char === config.quoteChar) {
        if (csvContent[i + 1] === config.quoteChar) {
          field += config.quoteChar;
          i += 1;
        } else {
          inQuotes = false;
          quoteClosed = true;
        }
      } else {
        field += char;
        if (char === "\n") physicalRow += 1;
        else if (char === "\r" && csvContent[i + 1] !== "\n") physicalRow += 1;
      }
      continue;
    }

    if (quoteClosed && char !== config.delimiter && char !== "\n" && char !== "\r") {
      throw new CsvParseError("Unexpected character after a closing quote.", physicalRow);
    }
    if (char === config.quoteChar) {
      if (!atFieldStart) throw new CsvParseError("Quote is only valid at the start of a field.", physicalRow);
      inQuotes = true;
      atFieldStart = false;
    } else if (char === config.delimiter) {
      pushField();
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && csvContent[i + 1] === "\n") i += 1;
      pushRecord();
      physicalRow += 1;
    } else {
      field += char;
      atFieldStart = false;
    }
  }

  if (inQuotes) throw new CsvParseError("Unclosed quoted field.", physicalRow);
  if (field.length > 0 || record.length > 0 || quoteClosed) pushRecord();

  const usable = records.slice(config.skipRows);
  if (usable.length === 0) return { headers: [], rows: [] };
  const headers = config.hasHeader ? usable[0] : usable[0].map((_, index) => `col_${index}`);
  if (
    headers.length === 0 ||
    headers.some((header) => header.trim() === "") ||
    new Set(headers).size !== headers.length
  ) {
    throw new CsvParseError("CSV headers must be unique and non-empty.", config.skipRows + 1);
  }
  const prohibitedHeader = headers.find((header) => isProhibitedHeaderName(header));
  if (prohibitedHeader !== undefined) {
    throw new CsvParseError(
      `CSV header "${prohibitedHeader}" is prohibited for prototype-pollution safety.`,
      config.skipRows + 1,
    );
  }

  const data = config.hasHeader ? usable.slice(1) : usable;
  const firstDataRow = config.skipRows + (config.hasHeader ? 2 : 1);
  const rows = data.map((values, index) => {
    if (values.length !== headers.length) {
      throw new CsvParseError(
        `Expected ${headers.length} columns but found ${values.length}.`,
        firstDataRow + index,
      );
    }
    const rowObj: TabularRow = {};
    for (let column = 0; column < headers.length; column += 1) {
      Object.defineProperty(rowObj, headers[column], {
        value: values[column],
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
    return rowObj;
  });
  return { headers, rows };
}

function fieldsExist(rows: TabularRow[], fields: readonly string[]) {
  return rows.length > 0 && fields.every((field) => Object.prototype.hasOwnProperty.call(rows[0], field));
}

export function evaluateCompleteness(
  rows: TabularRow[],
  config: CompletenessRuleConfig,
  ruleId: string,
  ruleName: string,
): DataQualityDimensionResult {
  if (
    rows.length === 0 ||
    !config.requiredFields.length ||
    config.maxNullPercentage < 0 ||
    config.maxNullPercentage > 100 ||
    !fieldsExist(rows, config.requiredFields)
  ) {
    return fail(ruleId, "COMPLETENESS", ruleName, "Invalid completeness configuration.");
  }
  const total = rows.length * config.requiredFields.length;
  let bad = 0;
  const samples: unknown[] = [];
  rows.forEach((r, rowIndex) =>
    config.requiredFields.forEach((field) => {
      if (!nonEmpty(r[field])) {
        bad += 1;
        if (samples.length < 5) samples.push({ rowIndex, field, reason: "Missing required value" });
      }
    }),
  );
  const rate = total ? (bad / total) * 100 : 0;
  return {
    ruleId,
    ruleType: "COMPLETENESS",
    ruleName,
    passed: rate <= config.maxNullPercentage,
    checkedCount: total,
    passedCount: total - bad,
    failedCount: bad,
    failureRate: rate,
    sampleFailures: samples,
  };
}

function validType(value: unknown, type: PhysicalDataType): boolean {
  const text = String(value).trim();
  if (type === "STRING") return true;
  if (type === "NUMBER") return text !== "" && Number.isFinite(Number(text));
  if (type === "BOOLEAN") return ["true", "false", "1", "0"].includes(text.toLowerCase());
  if (type === "DATE" || type === "TIMESTAMP") return !Number.isNaN(Date.parse(text));
  if (type === "JSON") {
    try {
      JSON.parse(text);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function evaluateValidity(
  rows: TabularRow[],
  config: ValidityRuleConfig,
  ruleId: string,
  ruleName: string,
): DataQualityDimensionResult {
  if (
    rows.length === 0 ||
    !config.fieldName ||
    !fieldsExist(rows, [config.fieldName]) ||
    config.expectedType === "UNKNOWN"
  ) {
    return fail(ruleId, "VALIDITY", ruleName, "Missing field or unsupported UNKNOWN type.");
  }
  let regex: RegExp | undefined;
  if (config.regexPattern !== undefined) {
    const safeCheck = validateSafeRegexPattern(config.regexPattern);
    if (!safeCheck.safe) {
      return fail(ruleId, "VALIDITY", ruleName, safeCheck.reason ?? "Unsafe regular expression.");
    }
    regex = new RegExp(config.regexPattern);
  }
  let bad = 0;
  const samples: unknown[] = [];
  rows.forEach((r, rowIndex) => {
    const value = r[config.fieldName];
    const ok =
      !nonEmpty(value) ||
      (validType(value, config.expectedType) &&
        (!regex || ((regex.lastIndex = 0), regex.test(String(value)))) &&
        (!config.allowedValues ||
          config.allowedValues.some((allowed) => String(allowed) === String(value).trim())));
    if (!ok) {
      bad += 1;
      if (samples.length < 5) samples.push({ rowIndex, field: config.fieldName, value });
    }
  });
  const total = rows.length;
  return {
    ruleId,
    ruleType: "VALIDITY",
    ruleName,
    passed: bad === 0,
    checkedCount: total,
    passedCount: total - bad,
    failedCount: bad,
    failureRate: total ? (bad / total) * 100 : 0,
    sampleFailures: samples,
  };
}

export function evaluateDuplicates(
  rows: TabularRow[],
  config: DuplicateRuleConfig,
  ruleId: string,
  ruleName: string,
): DataQualityDimensionResult {
  if (
    rows.length === 0 ||
    !config.keyFields.length ||
    !fieldsExist(rows, config.keyFields) ||
    (config.maxDuplicatePercentage !== undefined &&
      (config.maxDuplicatePercentage < 0 || config.maxDuplicatePercentage > 100))
  ) {
    return fail(ruleId, "DUPLICATE", ruleName, "Invalid duplicate configuration.");
  }
  const seen = new Set<string>();
  let bad = 0;
  const samples: unknown[] = [];
  rows.forEach((r, rowIndex) => {
    const parts = config.keyFields.map((field) => r[field]);
    const missing = parts.some((value) => value === null || value === undefined || String(value).trim() === "");
    const key = JSON.stringify(parts);
    if (missing) {
      bad += 1;
      if (samples.length < 5) samples.push({ rowIndex, key, reason: "Missing key component" });
    } else if (seen.has(key)) {
      if (!config.allowDuplicates) {
        bad += 1;
        if (samples.length < 5) samples.push({ rowIndex, key, reason: "Duplicate composite key" });
      }
    } else {
      seen.add(key);
    }
  });
  const total = rows.length;
  const rate = total ? (bad / total) * 100 : 0;
  return {
    ruleId,
    ruleType: "DUPLICATE",
    ruleName,
    passed: config.allowDuplicates ? bad === 0 : rate <= (config.maxDuplicatePercentage ?? 0),
    checkedCount: total,
    passedCount: total - bad,
    failedCount: bad,
    failureRate: rate,
    sampleFailures: samples,
  };
}

export function evaluateFreshness(
  rows: TabularRow[],
  config: FreshnessRuleConfig,
  ruleId: string,
  ruleName: string,
): DataQualityDimensionResult {
  const ref = config.referenceTimestamp ? Date.parse(config.referenceTimestamp) : Date.now();
  if (
    rows.length === 0 ||
    !config.timestampField ||
    !fieldsExist(rows, [config.timestampField]) ||
    !Number.isFinite(config.maxAgeHours) ||
    config.maxAgeHours < 0 ||
    !Number.isFinite(ref)
  ) {
    return fail(ruleId, "FRESHNESS", ruleName, "Invalid freshness configuration.");
  }
  let bad = 0;
  const samples: unknown[] = [];
  rows.forEach((r, rowIndex) => {
    const value = r[config.timestampField];
    const time = Date.parse(String(value));
    const age = ref - time;
    if (!Number.isFinite(time) || age < 0 || age > config.maxAgeHours * 3_600_000) {
      bad += 1;
      if (samples.length < 5) {
        samples.push({
          rowIndex,
          field: config.timestampField,
          value,
          reason: age < 0 ? "Future timestamp" : "Invalid or stale timestamp",
        });
      }
    }
  });
  const total = rows.length;
  return {
    ruleId,
    ruleType: "FRESHNESS",
    ruleName,
    passed: bad === 0,
    checkedCount: total,
    passedCount: total - bad,
    failedCount: bad,
    failureRate: total ? (bad / total) * 100 : 0,
    sampleFailures: samples,
  };
}

export function evaluateRange(
  rows: TabularRow[],
  config: RangeRuleConfig,
  ruleId: string,
  ruleName: string,
): DataQualityDimensionResult {
  if (
    rows.length === 0 ||
    !config.numericField ||
    !fieldsExist(rows, [config.numericField]) ||
    (config.minValue !== undefined && !Number.isFinite(config.minValue)) ||
    (config.maxValue !== undefined && !Number.isFinite(config.maxValue)) ||
    (config.minValue !== undefined && config.maxValue !== undefined && config.minValue > config.maxValue)
  ) {
    return fail(ruleId, "RANGE", ruleName, "Invalid range configuration.");
  }
  let bad = 0;
  const samples: unknown[] = [];
  rows.forEach((r, rowIndex) => {
    const raw = r[config.numericField];
    const num = raw === null || raw === undefined || (typeof raw === "string" && raw.trim() === "") ? NaN : Number(raw);
    const inclusive = config.inclusive ?? true;
    const violates =
      !Number.isFinite(num) ||
      (config.minValue !== undefined && (inclusive ? num < config.minValue : num <= config.minValue)) ||
      (config.maxValue !== undefined && (inclusive ? num > config.maxValue : num >= config.maxValue));
    if (violates) {
      bad += 1;
      if (samples.length < 5) {
        samples.push({
          rowIndex,
          field: config.numericField,
          value: raw,
          reason: Number.isFinite(num) ? "Out of range" : "Missing or invalid finite number",
        });
      }
    }
  });
  const total = rows.length;
  return {
    ruleId,
    ruleType: "RANGE",
    ruleName,
    passed: bad === 0,
    checkedCount: total,
    passedCount: total - bad,
    failedCount: bad,
    failureRate: total ? (bad / total) * 100 : 0,
    sampleFailures: samples,
  };
}

function validateRuleConfig(rule: DataQualityRuleDefinition): string[] {
  const errors: string[] = [];
  if (!rule || typeof rule !== "object" || Array.isArray(rule)) {
    return ["Rule must be an object."];
  }
  if (typeof rule.ruleId !== "string" || !rule.ruleId.trim() ||
      typeof rule.ruleName !== "string" || !rule.ruleName.trim()) {
    errors.push("Rule must have non-empty string ruleId and ruleName.");
  }
  if (rule.severity !== "ERROR" && rule.severity !== "WARNING") {
    errors.push(`Rule ${typeof rule.ruleId === "string" && rule.ruleId ? rule.ruleId : "<unknown>"} has invalid severity.`);
  }
  if (!rule.config || typeof rule.config !== "object" || Array.isArray(rule.config)) {
    errors.push(`Rule ${typeof rule.ruleId === "string" && rule.ruleId ? rule.ruleId : "<unknown>"} config must be an object.`);
    return errors;
  }
  switch (rule.ruleType) {
    case "COMPLETENESS": {
      const cfg = rule.config as CompletenessRuleConfig;
      if (!Array.isArray(cfg.requiredFields) || cfg.requiredFields.length === 0 || cfg.requiredFields.some((f) => typeof f !== "string" || !f.trim())) {
        errors.push(`Completeness rule ${rule.ruleId} requires non-empty requiredFields.`);
      }
      if (!Number.isFinite(cfg.maxNullPercentage) || cfg.maxNullPercentage < 0 || cfg.maxNullPercentage > 100) {
        errors.push(`Completeness rule ${rule.ruleId} has invalid maxNullPercentage.`);
      }
      break;
    }
    case "VALIDITY": {
      const cfg = rule.config as ValidityRuleConfig;
      if (typeof cfg.fieldName !== "string" || !cfg.fieldName.trim()) {
        errors.push(`Validity rule ${rule.ruleId} requires a non-empty fieldName.`);
      }
      if (!(["STRING", "NUMBER", "BOOLEAN", "DATE", "TIMESTAMP", "JSON"] as readonly unknown[]).includes(cfg.expectedType)) {
        errors.push(`Validity rule ${rule.ruleId} has an unsupported expectedType.`);
      }
      if (cfg.regexPattern !== undefined) {
        if (typeof cfg.regexPattern !== "string") {
          errors.push(`Validity rule ${rule.ruleId} has a non-string regexPattern.`);
        } else {
          const safeCheck = validateSafeRegexPattern(cfg.regexPattern);
          if (!safeCheck.safe) {
            errors.push(`Validity rule ${rule.ruleId} has unsafe or malformed regexPattern: ${safeCheck.reason}`);
          }
        }
      }
      if (cfg.allowedValues !== undefined && (!Array.isArray(cfg.allowedValues) ||
          cfg.allowedValues.some((value) => !["string", "number", "boolean"].includes(typeof value)))) {
        errors.push(`Validity rule ${rule.ruleId} has invalid allowedValues.`);
      }
      break;
    }
    case "DUPLICATE": {
      const cfg = rule.config as DuplicateRuleConfig;
      if (!Array.isArray(cfg.keyFields) || cfg.keyFields.length === 0 || cfg.keyFields.some((f) => typeof f !== "string" || !f.trim())) {
        errors.push(`Duplicate rule ${rule.ruleId} requires non-empty keyFields.`);
      }
      if (typeof cfg.allowDuplicates !== "boolean") {
        errors.push(`Duplicate rule ${rule.ruleId} requires boolean allowDuplicates.`);
      }
      if (cfg.maxDuplicatePercentage !== undefined && (!Number.isFinite(cfg.maxDuplicatePercentage) || cfg.maxDuplicatePercentage < 0 || cfg.maxDuplicatePercentage > 100)) {
        errors.push(`Duplicate rule ${rule.ruleId} has invalid maxDuplicatePercentage.`);
      }
      break;
    }
    case "FRESHNESS": {
      const cfg = rule.config as FreshnessRuleConfig;
      if (typeof cfg.timestampField !== "string" || !cfg.timestampField.trim()) {
        errors.push(`Freshness rule ${rule.ruleId} requires a non-empty timestampField.`);
      }
      if (!Number.isFinite(cfg.maxAgeHours) || cfg.maxAgeHours <= 0) {
        errors.push(`Freshness rule ${rule.ruleId} requires a finite positive maxAgeHours.`);
      }
      if (cfg.referenceTimestamp !== undefined && (typeof cfg.referenceTimestamp !== "string" || !Number.isFinite(Date.parse(cfg.referenceTimestamp)))) {
        errors.push(`Freshness rule ${rule.ruleId} has invalid referenceTimestamp.`);
      }
      break;
    }
    case "RANGE": {
      const cfg = rule.config as RangeRuleConfig;
      if (typeof cfg.numericField !== "string" || !cfg.numericField.trim()) {
        errors.push(`Range rule ${rule.ruleId} requires a non-empty numericField.`);
      }
      if (cfg.minValue === undefined && cfg.maxValue === undefined) {
        errors.push(`Range rule ${rule.ruleId} requires minValue or maxValue.`);
      }
      if (cfg.minValue !== undefined && !Number.isFinite(cfg.minValue)) {
        errors.push(`Range rule ${rule.ruleId} has non-finite minValue.`);
      }
      if (cfg.maxValue !== undefined && !Number.isFinite(cfg.maxValue)) {
        errors.push(`Range rule ${rule.ruleId} has non-finite maxValue.`);
      }
      if (cfg.minValue !== undefined && cfg.maxValue !== undefined && cfg.minValue > cfg.maxValue) {
        errors.push(`Range rule ${rule.ruleId} has minValue > maxValue.`);
      }
      if (cfg.inclusive !== undefined && typeof cfg.inclusive !== "boolean") {
        errors.push(`Range rule ${rule.ruleId} has invalid inclusive flag.`);
      }
      break;
    }
    default:
      errors.push(`Rule ${typeof rule.ruleId === "string" ? rule.ruleId : "<unknown>"} has an unsupported ruleType.`);
  }
  return errors;
}

function configurationErrors(rules: readonly DataQualityRuleDefinition[], policy: DataQualityPolicy) {
  const errors: string[] = [];
  if (
    !Number.isFinite(policy.minimumCompletenessPercentage) ||
    policy.minimumCompletenessPercentage < 0 ||
    policy.minimumCompletenessPercentage > 100 ||
    !Number.isFinite(policy.minimumValidityPercentage) ||
    policy.minimumValidityPercentage < 0 ||
    policy.minimumValidityPercentage > 100
  ) {
    errors.push("Invalid D-046 policy threshold.");
  }
  if (typeof policy.warningBlocksActivation !== "boolean") errors.push("warningBlocksActivation must be boolean.");
  if (!Array.isArray(policy.requiredDimensions) || policy.requiredDimensions.length === 0) {
    errors.push("Policy must specify requiredDimensions.");
  } else {
    if (new Set(policy.requiredDimensions).size !== policy.requiredDimensions.length) errors.push("Policy contains duplicate required dimensions.");
    for (const d of policy.requiredDimensions) {
      if (!(DATA_QUALITY_RULE_TYPES as readonly string[]).includes(d)) errors.push(`Unknown required quality dimension ${d}.`);
      if (!rules.some((r) => r && typeof r === "object" && r.ruleType === d)) {
        errors.push(`Required quality dimension ${d} is not configured.`);
      }
    }
  }
  const seenIds = new Set<string>();
  for (const r of rules) {
    if (!r || typeof r !== "object" || Array.isArray(r)) {
      errors.push("Rule entry must be an object.");
      continue;
    }
    if (typeof r.ruleId === "string" && r.ruleId.trim()) {
      if (seenIds.has(r.ruleId)) errors.push(`Duplicate ruleId ${r.ruleId}.`);
      seenIds.add(r.ruleId);
    }
    errors.push(...validateRuleConfig(r));
  }
  return errors;
}

export function executeValidationSuite(dataSourceId:string,rows:TabularRow[],rules:readonly DataQualityRuleDefinition[],policy:DataQualityPolicy=DEFAULT_DATA_QUALITY_POLICY):SourceValidationRunSummary {
  const startedAt = new Date().toISOString();
  const errors = configurationErrors(rules, policy);
  if (!Array.isArray(rows) || rows.length === 0) errors.push("Dataset contains no data rows.");
  if (errors.length > 0) {
    return {
      dataSourceId,
      startedAt,
      completedAt: new Date().toISOString(),
      overallStatus: "CONFIGURATION_ERROR",
      totalRulesChecked: Array.isArray(rules) ? rules.length : 0,
      passedRulesCount: 0,
      failedRulesCount: 0,
      results: [],
      configurationErrors: errors,
      policy: {
        ...policy,
        requiredDimensions: Array.isArray(policy.requiredDimensions) ? [...policy.requiredDimensions] : [],
      },
    };
  }
  const evaluationConfigurationErrors: string[] = [];
  const results: DataQualityDimensionResult[] = rules.map((r) => {
    let result: DataQualityDimensionResult;
    switch (r.ruleType) {
      case "COMPLETENESS": result = evaluateCompleteness(rows, r.config as CompletenessRuleConfig, r.ruleId, r.ruleName); break;
      case "VALIDITY": result = evaluateValidity(rows, r.config as ValidityRuleConfig, r.ruleId, r.ruleName); break;
      case "DUPLICATE": result = evaluateDuplicates(rows, r.config as DuplicateRuleConfig, r.ruleId, r.ruleName); break;
      case "FRESHNESS": result = evaluateFreshness(rows, r.config as FreshnessRuleConfig, r.ruleId, r.ruleName); break;
      case "RANGE": result = evaluateRange(rows, r.config as RangeRuleConfig, r.ruleId, r.ruleName); break;
      default: throw new Error("Validated data-quality rule type became unsupported.");
    }
    if (result.details?.configurationError !== undefined) {
      evaluationConfigurationErrors.push(String(result.details.configurationError));
    }
    const minimum = r.ruleType === "COMPLETENESS" ? policy.minimumCompletenessPercentage
      : r.ruleType === "VALIDITY" ? policy.minimumValidityPercentage : undefined;
    const withSeverity = { ...result, severity: r.severity };
    if (minimum === undefined) return withSeverity;
    const meetsMinimum = result.checkedCount > 0 &&
      result.passedCount / result.checkedCount * 100 >= minimum;
    const passed = r.ruleType === "COMPLETENESS" ? result.passed && meetsMinimum : meetsMinimum;
    return {
      ...withSeverity,
      passed,
      details: {
        ...result.details,
        policyMinimumPercentage: minimum,
        policyMinimumPassed: meetsMinimum,
      },
    };
  });
  const failed = results.filter((r) => !r.passed);
  const errorFailed = failed.filter((r) => rules.find((rule) => rule.ruleId === r.ruleId)?.severity === "ERROR");
  const overall = evaluationConfigurationErrors.length > 0
    ? "CONFIGURATION_ERROR"
    : errorFailed.length ? "FAILED" : failed.length ? "WARNING" : "PASSED";
  return {
    dataSourceId,
    startedAt,
    completedAt: new Date().toISOString(),
    overallStatus: overall,
    totalRulesChecked: rules.length,
    passedRulesCount: results.length - failed.length,
    failedRulesCount: failed.length,
    results,
    configurationErrors: evaluationConfigurationErrors,
    policy,
  };
}

/** Public per-rule configuration validator (transport/contract boundary). */
export function validateDataQualityRuleDefinition(rule: DataQualityRuleDefinition): { valid: boolean; errors: string[] } {
  const errors = validateRuleConfig(rule);
  return { valid: errors.length === 0, errors };
}
