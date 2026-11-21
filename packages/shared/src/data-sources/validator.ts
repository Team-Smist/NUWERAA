import type {
  CompletenessRuleConfig,
  ValidityRuleConfig,
  DuplicateRuleConfig,
  FreshnessRuleConfig,
  RangeRuleConfig,
  DataQualityRuleDefinition,
  DataQualityDimensionResult,
  SourceValidationRunSummary,
} from "./quality";
import type { PhysicalFieldDescriptor, PhysicalDataType } from "./mapping";

export type TabularRow = Record<string, unknown>;

export function parseSimpleCsv(
  csvContent: string,
  delimiter: string = ",",
  hasHeader: boolean = true
): { headers: string[]; rows: TabularRow[] } {
  const lines = csvContent
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { headers: [], rows: [] };
  }

  const parseLine = (line: string): string[] => {
    const result: string[] = [];
    let current = "";
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === delimiter && !inQuotes) {
        result.push(current.trim());
        current = "";
      } else {
        current += char;
      }
    }
    result.push(current.trim());
    return result;
  };

  const rawHeaders = hasHeader ? parseLine(lines[0]) : lines[0].split(delimiter).map((_, i) => `col_${i}`);
  const dataLines = hasHeader ? lines.slice(1) : lines;

  const rows: TabularRow[] = dataLines.map((line) => {
    const values = parseLine(line);
    const row: TabularRow = {};
    rawHeaders.forEach((h, idx) => {
      row[h] = values[idx] !== undefined ? values[idx] : null;
    });
    return row;
  });

  return { headers: rawHeaders, rows };
}

export function evaluateCompleteness(
  rows: TabularRow[],
  config: CompletenessRuleConfig,
  ruleId: string,
  ruleName: string
): DataQualityDimensionResult {
  const totalChecks = rows.length * config.requiredFields.length;
  if (totalChecks === 0) {
    return {
      ruleId,
      ruleType: "COMPLETENESS",
      ruleName,
      passed: true,
      checkedCount: 0,
      passedCount: 0,
      failedCount: 0,
      failureRate: 0,
    };
  }

  let failedCount = 0;
  const sampleFailures: unknown[] = [];

  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    const row = rows[rowIndex];
    for (const field of config.requiredFields) {
      const val = row[field];
      if (val === null || val === undefined || val === "" || String(val).trim() === "") {
        failedCount++;
        if (sampleFailures.length < 5) {
          sampleFailures.push({ rowIndex, field, reason: "Missing required value" });
        }
      }
    }
  }

  const passedCount = totalChecks - failedCount;
  const failureRate = (failedCount / totalChecks) * 100;
  const passed = failureRate <= config.maxNullPercentage;

  return {
    ruleId,
    ruleType: "COMPLETENESS",
    ruleName,
    passed,
    checkedCount: totalChecks,
    passedCount,
    failedCount,
    failureRate,
    sampleFailures,
  };
}

export function evaluateValidity(
  rows: TabularRow[],
  config: ValidityRuleConfig,
  ruleId: string,
  ruleName: string
): DataQualityDimensionResult {
  const totalChecks = rows.length;
  if (totalChecks === 0) {
    return {
      ruleId,
      ruleType: "VALIDITY",
      ruleName,
      passed: true,
      checkedCount: 0,
      passedCount: 0,
      failedCount: 0,
      failureRate: 0,
    };
  }

  let failedCount = 0;
  const sampleFailures: unknown[] = [];
  const regex = config.regexPattern ? new RegExp(config.regexPattern) : null;

  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    const row = rows[rowIndex];
    const val = row[config.fieldName];

    if (val === null || val === undefined || val === "") {
      // null checks are handled by completeness; skip or flag based on type
      continue;
    }

    let isValid = true;
    if (config.expectedType === "NUMBER") {
      const num = Number(val);
      if (isNaN(num)) isValid = false;
    } else if (config.expectedType === "DATE" || config.expectedType === "TIMESTAMP") {
      const date = new Date(String(val));
      if (isNaN(date.getTime())) isValid = false;
    }

    if (isValid && regex && !regex.test(String(val))) {
      isValid = false;
    }

    if (isValid && config.allowedValues && !config.allowedValues.includes(val as any)) {
      isValid = false;
    }

    if (!isValid) {
      failedCount++;
      if (sampleFailures.length < 5) {
        sampleFailures.push({ rowIndex, field: config.fieldName, value: val });
      }
    }
  }

  const passedCount = totalChecks - failedCount;
  const failureRate = (failedCount / totalChecks) * 100;
  const passed = failedCount === 0;

  return {
    ruleId,
    ruleType: "VALIDITY",
    ruleName,
    passed,
    checkedCount: totalChecks,
    passedCount,
    failedCount,
    failureRate,
    sampleFailures,
  };
}

export function evaluateDuplicates(
  rows: TabularRow[],
  config: DuplicateRuleConfig,
  ruleId: string,
  ruleName: string
): DataQualityDimensionResult {
  const totalChecks = rows.length;
  if (totalChecks <= 1) {
    return {
      ruleId,
      ruleType: "DUPLICATE",
      ruleName,
      passed: true,
      checkedCount: totalChecks,
      passedCount: totalChecks,
      failedCount: 0,
      failureRate: 0,
    };
  }

  const seenKeys = new Set<string>();
  let duplicateCount = 0;
  const sampleFailures: unknown[] = [];

  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    const row = rows[rowIndex];
    const key = config.keyFields.map((f) => String(row[f] ?? "")).join("::");

    if (seenKeys.has(key)) {
      duplicateCount++;
      if (sampleFailures.length < 5) {
        sampleFailures.push({ rowIndex, key });
      }
    } else {
      seenKeys.add(key);
    }
  }

  const failureRate = (duplicateCount / totalChecks) * 100;
  const maxAllowed = config.maxDuplicatePercentage ?? 0;
  const passed = config.allowDuplicates || failureRate <= maxAllowed;

  return {
    ruleId,
    ruleType: "DUPLICATE",
    ruleName,
    passed,
    checkedCount: totalChecks,
    passedCount: totalChecks - duplicateCount,
    failedCount: duplicateCount,
    failureRate,
    sampleFailures,
  };
}

export function evaluateFreshness(
  rows: TabularRow[],
  config: FreshnessRuleConfig,
  ruleId: string,
  ruleName: string
): DataQualityDimensionResult {
  const totalChecks = rows.length;
  if (totalChecks === 0) {
    return {
      ruleId,
      ruleType: "FRESHNESS",
      ruleName,
      passed: true,
      checkedCount: 0,
      passedCount: 0,
      failedCount: 0,
      failureRate: 0,
    };
  }

  const refTime = config.referenceTimestamp ? new Date(config.referenceTimestamp).getTime() : Date.now();
  const maxAgeMs = config.maxAgeHours * 60 * 60 * 1000;

  let staleCount = 0;
  const sampleFailures: unknown[] = [];

  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    const row = rows[rowIndex];
    const val = row[config.timestampField];
    const itemDate = new Date(String(val));

    if (isNaN(itemDate.getTime()) || refTime - itemDate.getTime() > maxAgeMs) {
      staleCount++;
      if (sampleFailures.length < 5) {
        sampleFailures.push({ rowIndex, field: config.timestampField, value: val, ageHours: (refTime - itemDate.getTime()) / 3600000 });
      }
    }
  }

  const passedCount = totalChecks - staleCount;
  const failureRate = (staleCount / totalChecks) * 100;
  const passed = staleCount === 0;

  return {
    ruleId,
    ruleType: "FRESHNESS",
    ruleName,
    passed,
    checkedCount: totalChecks,
    passedCount,
    failedCount: staleCount,
    failureRate,
    sampleFailures,
  };
}

export function evaluateRange(
  rows: TabularRow[],
  config: RangeRuleConfig,
  ruleId: string,
  ruleName: string
): DataQualityDimensionResult {
  const totalChecks = rows.length;
  if (totalChecks === 0) {
    return {
      ruleId,
      ruleType: "RANGE",
      ruleName,
      passed: true,
      checkedCount: 0,
      passedCount: 0,
      failedCount: 0,
      failureRate: 0,
    };
  }

  let outOfRangeCount = 0;
  const sampleFailures: unknown[] = [];
  const inclusive = config.inclusive ?? true;

  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    const row = rows[rowIndex];
    const val = Number(row[config.numericField]);

    if (isNaN(val)) continue;

    let violates = false;
    if (config.minValue !== undefined) {
      if (inclusive ? val < config.minValue : val <= config.minValue) violates = true;
    }
    if (config.maxValue !== undefined) {
      if (inclusive ? val > config.maxValue : val >= config.maxValue) violates = true;
    }

    if (violates) {
      outOfRangeCount++;
      if (sampleFailures.length < 5) {
        sampleFailures.push({ rowIndex, field: config.numericField, value: val, min: config.minValue, max: config.maxValue });
      }
    }
  }

  const passedCount = totalChecks - outOfRangeCount;
  const failureRate = (outOfRangeCount / totalChecks) * 100;
  const passed = outOfRangeCount === 0;

  return {
    ruleId,
    ruleType: "RANGE",
    ruleName,
    passed,
    checkedCount: totalChecks,
    passedCount,
    failedCount: outOfRangeCount,
    failureRate,
    sampleFailures,
  };
}

export function executeValidationSuite(
  dataSourceId: string,
  rows: TabularRow[],
  rules: readonly DataQualityRuleDefinition[]
): SourceValidationRunSummary {
  const startedAt = new Date().toISOString();
  const results: DataQualityDimensionResult[] = [];

  for (const rule of rules) {
    let result: DataQualityDimensionResult;
    switch (rule.ruleType) {
      case "COMPLETENESS":
        result = evaluateCompleteness(rows, rule.config as CompletenessRuleConfig, rule.ruleId, rule.ruleName);
        break;
      case "VALIDITY":
        result = evaluateValidity(rows, rule.config as ValidityRuleConfig, rule.ruleId, rule.ruleName);
        break;
      case "DUPLICATE":
        result = evaluateDuplicates(rows, rule.config as DuplicateRuleConfig, rule.ruleId, rule.ruleName);
        break;
      case "FRESHNESS":
        result = evaluateFreshness(rows, rule.config as FreshnessRuleConfig, rule.ruleId, rule.ruleName);
        break;
      case "RANGE":
        result = evaluateRange(rows, rule.config as RangeRuleConfig, rule.ruleId, rule.ruleName);
        break;
    }
    results.push(result);
  }

  const completedAt = new Date().toISOString();
  const failedRulesCount = results.filter((r) => !r.passed).length;
  const passedRulesCount = results.filter((r) => r.passed).length;
  const overallStatus = failedRulesCount > 0 ? "FAILED" : "PASSED";

  return {
    dataSourceId,
    startedAt,
    completedAt,
    overallStatus,
    totalRulesChecked: rules.length,
    passedRulesCount,
    failedRulesCount,
    results,
  };
}
