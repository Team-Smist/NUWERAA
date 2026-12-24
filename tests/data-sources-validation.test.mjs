import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  DATA_SOURCE_CONNECTOR_TYPES,
  DATA_SOURCE_LIFECYCLE_STATES,
  DATA_QUALITY_RULE_TYPES,
  DEFAULT_DATA_QUALITY_POLICY,
  DEFAULT_CSV_CONFIG,
  DEFAULT_EXCEL_CONFIG,
  parseSimpleCsv,
  executeValidationSuite,
  evaluateCompleteness,
  evaluateValidity,
  evaluateDuplicates,
  evaluateFreshness,
  evaluateRange,
  evaluateDataSourceActivationGate,
  isSourceEligibleForKpiProcessing,
  validateFieldMappings,
  applyFieldMapping,
} from "../packages/shared/dist/index.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const fixturesDir = path.join(__dirname, "fixtures", "data-sources");

const readFixture = (name) => fs.readFileSync(path.join(fixturesDir, name), "utf-8");

test("data connector enum vocabularies match canonical prisma specification", () => {
  assert.deepEqual(DATA_SOURCE_CONNECTOR_TYPES, [
    "CSV",
    "EXCEL",
    "POSTGRESQL",
    "MYSQL",
    "MSSQL",
    "REST",
    "GOOGLE_SHEETS",
  ]);

  assert.deepEqual(DATA_SOURCE_LIFECYCLE_STATES, [
    "DRAFT",
    "TESTING",
    "ACTIVE",
    "FAILED",
    "DISABLED",
  ]);

  assert.deepEqual(DATA_QUALITY_RULE_TYPES, [
    "COMPLETENESS",
    "VALIDITY",
    "DUPLICATE",
    "FRESHNESS",
    "RANGE",
  ]);
});

test("default connector configurations provide safe standard values", () => {
  assert.equal(DEFAULT_CSV_CONFIG.delimiter, ",");
  assert.equal(DEFAULT_CSV_CONFIG.hasHeader, true);
  assert.equal(DEFAULT_CSV_CONFIG.encoding, "utf-8");

  assert.equal(DEFAULT_EXCEL_CONFIG.sheetIndex, 0);
  assert.equal(DEFAULT_EXCEL_CONFIG.hasHeader, true);
});

test("clean baseline fixture passes all 5 quality dimensions", () => {
  const csv = readFixture("clean-baseline.csv");
  const { rows } = parseSimpleCsv(csv);
  assert.equal(rows.length, 5);

  const rules = [
    {
      ruleId: "r-comp-1",
      ruleType: "COMPLETENESS",
      ruleName: "Mandatory fields present",
      severity: "ERROR",
      config: {
        requiredFields: ["record_id", "team_id", "recorded_date", "tasks_completed"],
        maxNullPercentage: 0,
      },
    },
    {
      ruleId: "r-val-1",
      ruleType: "VALIDITY",
      ruleName: "Tasks completed is a valid number",
      severity: "ERROR",
      config: {
        fieldName: "tasks_completed",
        expectedType: "NUMBER",
      },
    },
    {
      ruleId: "r-val-2",
      ruleType: "VALIDITY",
      ruleName: "Status in allowed enum values",
      severity: "ERROR",
      config: {
        fieldName: "status",
        expectedType: "STRING",
        allowedValues: ["FINAL", "PROVISIONAL"],
      },
    },
    {
      ruleId: "r-dup-1",
      ruleType: "DUPLICATE",
      ruleName: "Record ID is unique",
      severity: "ERROR",
      config: {
        keyFields: ["record_id"],
        allowDuplicates: false,
      },
    },
    {
      ruleId: "r-range-1",
      ruleType: "RANGE",
      ruleName: "Satisfaction score is between 0 and 5",
      severity: "ERROR",
      config: {
        numericField: "customer_satisfaction_score",
        minValue: 0,
        maxValue: 5,
        inclusive: true,
      },
    },
    { ruleId: "r-fresh-1", ruleType: "FRESHNESS", ruleName: "Recent", severity: "ERROR", config: { timestampField: "recorded_date", maxAgeHours: 100000, referenceTimestamp: "2026-11-21T12:00:00Z" } },
  ];

  const summary = executeValidationSuite("ds-baseline-01", rows, rules);
  assert.equal(summary.overallStatus, "PASSED");
  assert.equal(summary.totalRulesChecked, 6);
  assert.equal(summary.failedRulesCount, 0);
  assert.equal(summary.passedRulesCount, 6);
});

test("missing-completeness fixture fails COMPLETENESS check", () => {
  const csv = readFixture("missing-completeness.csv");
  const { rows } = parseSimpleCsv(csv);

  const result = evaluateCompleteness(
    rows,
    {
      requiredFields: ["team_id", "recorded_date", "tasks_completed"],
      maxNullPercentage: 0,
    },
    "r-comp-test",
    "Completeness check"
  );

  assert.equal(result.passed, false);
  assert.ok(result.failedCount > 0);
  assert.ok(result.failureRate > 0);
  assert.ok(result.sampleFailures.length > 0);
});

test("invalid-validity fixture fails VALIDITY check for non-numeric and bad enum", () => {
  const csv = readFixture("invalid-validity.csv");
  const { rows } = parseSimpleCsv(csv);

  const numResult = evaluateValidity(
    rows,
    { fieldName: "tasks_completed", expectedType: "NUMBER" },
    "r-val-num",
    "Numeric tasks_completed"
  );
  assert.equal(numResult.passed, false);
  assert.ok(numResult.failedCount > 0);

  const enumResult = evaluateValidity(
    rows,
    { fieldName: "status", expectedType: "STRING", allowedValues: ["FINAL", "PROVISIONAL"] },
    "r-val-enum",
    "Enum status"
  );
  assert.equal(enumResult.passed, false);
  assert.ok(enumResult.failedCount > 0);
});

test("duplicate-records fixture fails DUPLICATE check", () => {
  const csv = readFixture("duplicate-records.csv");
  const { rows } = parseSimpleCsv(csv);

  const result = evaluateDuplicates(
    rows,
    { keyFields: ["record_id"], allowDuplicates: false },
    "r-dup-test",
    "Unique record_id"
  );

  assert.equal(result.passed, false);
  assert.equal(result.failedCount, 2);
  assert.ok(result.sampleFailures.length > 0);
});

test("stale-freshness fixture fails FRESHNESS check when data is older than threshold", () => {
  const csv = readFixture("stale-freshness.csv");
  const { rows } = parseSimpleCsv(csv);

  const result = evaluateFreshness(
    rows,
    {
      timestampField: "recorded_date",
      maxAgeHours: 24,
      referenceTimestamp: "2026-11-21T12:00:00Z",
    },
    "r-fresh-test",
    "24h freshness"
  );

  assert.equal(result.passed, false);
  assert.equal(result.failedCount, 5);
});

test("out-of-range fixture fails RANGE check on negative and out-of-bound values", () => {
  const csv = readFixture("out-of-range.csv");
  const { rows } = parseSimpleCsv(csv);

  const csatResult = evaluateRange(
    rows,
    { numericField: "customer_satisfaction_score", minValue: 0, maxValue: 5, inclusive: true },
    "r-range-csat",
    "CSAT score 0-5"
  );
  assert.equal(csatResult.passed, false);
  assert.ok(csatResult.failedCount > 0);

  const tasksResult = evaluateRange(
    rows,
    { numericField: "tasks_completed", minValue: 0, inclusive: true },
    "r-range-tasks",
    "Tasks completed >= 0"
  );
  assert.equal(tasksResult.passed, false);
  assert.ok(tasksResult.failedCount > 0);
});

test("activation gate blocks non-compliant data sources and allows compliant ones", () => {
  const summary = (status = "PASSED") => ({
    dataSourceId: "ds",
    startedAt: new Date().toISOString(),
    completedAt: new Date().toISOString(),
    overallStatus: status,
    totalRulesChecked: 5,
    passedRulesCount: status === "PASSED" ? 5 : 4,
    failedRulesCount: status === "PASSED" ? 0 : 1,
    results: [
      { ruleId: "c", ruleType: "COMPLETENESS", ruleName: "c", passed: true, checkedCount: 1, passedCount: 1, failedCount: 0, failureRate: 0 },
      { ruleId: "v", ruleType: "VALIDITY", ruleName: "v", passed: status === "PASSED", checkedCount: 1, passedCount: status === "PASSED" ? 1 : 0, failedCount: status === "PASSED" ? 0 : 1, failureRate: status === "PASSED" ? 0 : 1 },
      { ruleId: "d", ruleType: "DUPLICATE", ruleName: "d", passed: true, checkedCount: 1, passedCount: 1, failedCount: 0, failureRate: 0 },
      { ruleId: "f", ruleType: "FRESHNESS", ruleName: "f", passed: true, checkedCount: 1, passedCount: 1, failedCount: 0, failureRate: 0 },
      { ruleId: "r", ruleType: "RANGE", ruleName: "r", passed: true, checkedCount: 1, passedCount: 1, failedCount: 0, failureRate: 0 },
    ],
    policy: { warningBlocksActivation: true },
  });
  const workflow = { dataSourceId: "ds", validationConfigurationValid: true, requestedByAuthorizedAdmin: true, finalApproval: { resolvedByTrustedBackend: true, actorRole: "SUPER_ADMIN", actorId: "super-admin" } };
  // Case 1: Connection failed
  const blockedConnection = evaluateDataSourceActivationGate({
    currentState: "TESTING",
    connectionSuccessful: false,
    hasDiscoveredSchema: true,
    mappedRequiredVariablesCount: 5,
    missingRequiredVariablesCount: 0,
    ...workflow, validationSummary: summary(),
  });
  assert.equal(blockedConnection.canActivate, false);
  assert.ok(blockedConnection.blockingReasons.some((r) => r.includes("Connection")));

  // Case 2: Incomplete semantic mappings
  const blockedMapping = evaluateDataSourceActivationGate({
    currentState: "TESTING",
    connectionSuccessful: true,
    hasDiscoveredSchema: true,
    mappedRequiredVariablesCount: 2,
    missingRequiredVariablesCount: 3,
    ...workflow, validationSummary: summary(),
  });
  assert.equal(blockedMapping.canActivate, false);
  assert.ok(blockedMapping.blockingReasons.some((r) => r.includes("mappings incomplete")));

  // Case 3: Failed quality validation
  const blockedQuality = evaluateDataSourceActivationGate({
    currentState: "TESTING",
    connectionSuccessful: true,
    hasDiscoveredSchema: true,
    mappedRequiredVariablesCount: 5,
    missingRequiredVariablesCount: 0,
    ...workflow, validationSummary: summary("FAILED"),
  });
  assert.equal(blockedQuality.canActivate, false);
  assert.ok(blockedQuality.blockingReasons.some((r) => r.includes("failed quality thresholds")));

  // Case 4: Fully compliant source passes activation
  const allowed = evaluateDataSourceActivationGate({
    currentState: "TESTING",
    connectionSuccessful: true,
    hasDiscoveredSchema: true,
    mappedRequiredVariablesCount: 5,
    missingRequiredVariablesCount: 0,
    ...workflow, validationSummary: summary(),
  });
  assert.equal(allowed.canActivate, true);
  assert.equal(allowed.targetState, "ACTIVE");
  assert.equal(allowed.blockingReasons.length, 0);

  const mismatched = evaluateDataSourceActivationGate({ currentState: "TESTING", connectionSuccessful: true, hasDiscoveredSchema: true, mappedRequiredVariablesCount: 5, missingRequiredVariablesCount: 0, ...workflow, validationSummary: { ...summary(), dataSourceId: "other-source" } });
  assert.ok(mismatched.blockingReasons.some((reason) => reason.includes("different data source")));

  const stale = evaluateDataSourceActivationGate({ currentState: "TESTING", connectionSuccessful: true, hasDiscoveredSchema: true, mappedRequiredVariablesCount: 5, missingRequiredVariablesCount: 0, ...workflow, validationSummary: { ...summary(), startedAt: "2026-11-01T10:00:00.000Z", completedAt: "2026-11-01T10:05:00.000Z" } });
  assert.ok(stale.blockingReasons.some((reason) => reason.includes("stale")));

  const inconsistent = evaluateDataSourceActivationGate({ currentState: "TESTING", connectionSuccessful: true, hasDiscoveredSchema: true, mappedRequiredVariablesCount: 5, missingRequiredVariablesCount: 0, ...workflow, validationSummary: { ...summary(), passedRulesCount: 0 } });
  assert.ok(inconsistent.blockingReasons.some((reason) => reason.includes("counts") || reason.includes("inconsistent")));
});

test("CSV parser handles escaped quotes, delimiters, multiline fields and malformed rows", () => {
  const parsed = parseSimpleCsv('id,note\n1,"hello, ""world""\nand more"\n');
  assert.equal(parsed.rows[0].note, 'hello, "world"\nand more');
  assert.throws(() => parseSimpleCsv("a,b\n1\n"), /Expected 2 columns/);
  assert.throws(() => parseSimpleCsv('a,b\n"unclosed'), /Unclosed/);
  const semi = parseSimpleCsv("skip\na;b\n1;2", { delimiter: ";", quoteChar: '"', hasHeader: true, encoding: "utf-8", skipRows: 1 });
  assert.equal(semi.rows[0].b, "2");
});

test("validity, range, freshness and duplicates reject unsafe values", () => {
  const values = [{ v: "true", j: '{"a":1}', n: "0", ts: "2026-01-01T00:00:00Z", a: "x::y", b: "z" }, { v: "maybe", j: "{", n: "Infinity", ts: "2026-01-03T00:00:00Z", a: "x", b: "y::z" }];
  assert.equal(evaluateValidity(values, { fieldName: "v", expectedType: "BOOLEAN" }, "b", "b").failedCount, 1);
  assert.equal(evaluateValidity(values, { fieldName: "j", expectedType: "JSON" }, "j", "j").failedCount, 1);
  assert.equal(evaluateRange(values, { numericField: "n", minValue: 0, maxValue: 1 }, "n", "n").failedCount, 1);
  assert.equal(evaluateFreshness(values, { timestampField: "ts", maxAgeHours: 24, referenceTimestamp: "2026-01-02T00:00:00Z" }, "f", "f").failedCount, 1);
  assert.equal(evaluateDuplicates(values, { keyFields: ["a", "b"], allowDuplicates: false }, "d", "d").failedCount, 0);
});

test("mapping validation rejects missing, incompatible mappings and invalid transformations", () => {
  const fields = [{ fieldName: "amount", physicalDataType: "NUMBER", nullable: false }];
  const vars = [{ code: "amount", name: "Amount", dataType: "DECIMAL" }];
  assert.equal(validateFieldMappings(fields, vars, [{ physicalFieldName: "amount", semanticVariableCode: "amount" }], ["amount"]).valid, true);
  assert.equal(validateFieldMappings(fields, vars, [{ physicalFieldName: "missing", semanticVariableCode: "amount" }]).valid, false);
  assert.equal(applyFieldMapping(" hi ", { trim: true, uppercase: true }), "HI");
  assert.throws(() => applyFieldMapping("bad", { multiplier: 2 }), /finite/);
});

test("severity and D-046 policy thresholds produce warning, failure and configuration error", () => {
  const rows = [{ x: "", value: "ok", id: "one", ts: "2026-12-01T11:00:00.000Z", amount: "5" }];
  const rules = [
    { ruleId: "c", ruleType: "COMPLETENESS", ruleName: "Required x", severity: "WARNING", config: { requiredFields: ["x"], maxNullPercentage: 0 } },
    { ruleId: "v", ruleType: "VALIDITY", ruleName: "String value", severity: "ERROR", config: { fieldName: "value", expectedType: "STRING" } },
    { ruleId: "d", ruleType: "DUPLICATE", ruleName: "Unique ID", severity: "ERROR", config: { keyFields: ["id"], allowDuplicates: false } },
    { ruleId: "f", ruleType: "FRESHNESS", ruleName: "Recent timestamp", severity: "ERROR", config: { timestampField: "ts", maxAgeHours: 24, referenceTimestamp: "2026-12-01T12:00:00.000Z" } },
    { ruleId: "r", ruleType: "RANGE", ruleName: "Amount range", severity: "ERROR", config: { numericField: "amount", minValue: 0, maxValue: 10 } },
  ];
  const warning = executeValidationSuite("ds", rows, rules);
  assert.equal(warning.overallStatus, "WARNING");
  assert.equal(warning.failedRulesCount, 1);
  assert.equal(warning.results[0].severity, "WARNING");

  const invalidRules = rules.map((rule) => rule.ruleId === "v"
    ? { ...rule, config: { ...rule.config, regexPattern: "[" } }
    : rule);
  const invalid = executeValidationSuite("ds", rows.map((row) => ({ ...row, x: "present" })), invalidRules);
  assert.equal(invalid.overallStatus, "CONFIGURATION_ERROR");
  assert.ok(invalid.configurationErrors?.some((message) => message.includes("malformed regexPattern")));
});

test("range validation treats null and undefined as missing but accepts zero", () => {
  const result = evaluateRange(
    [{ value: null }, { value: undefined }, { value: 0 }, { value: "0" }],
    { numericField: "value", minValue: 0, maxValue: 10 },
    "range-missing",
    "Range missing values",
  );
  assert.equal(result.checkedCount, 4);
  assert.equal(result.failedCount, 2);
  assert.equal(result.passedCount, 2);
});
 
test("D-046 thresholds allow tolerated observations while activation preserves policy minima", () => {
  const rows = Array.from({ length: 100 }, (_, index) => ({
    required: index < 4 ? null : "present",
    valid: index === 0 ? "invalid" : "valid",
    id: String(index),
    ts: new Date().toISOString(),
    amount: "5",
  }));
  const rules = [
    { ruleId: "c", ruleType: "COMPLETENESS", ruleName: "Completeness", severity: "ERROR", config: { requiredFields: ["required"], maxNullPercentage: 5 } },
    { ruleId: "v", ruleType: "VALIDITY", ruleName: "Validity", severity: "ERROR", config: { fieldName: "valid", expectedType: "STRING", allowedValues: ["valid"] } },
    { ruleId: "d", ruleType: "DUPLICATE", ruleName: "Unique IDs", severity: "ERROR", config: { keyFields: ["id"], allowDuplicates: false } },
    { ruleId: "f", ruleType: "FRESHNESS", ruleName: "Freshness", severity: "ERROR", config: { timestampField: "ts", maxAgeHours: 24 } },
    { ruleId: "r", ruleType: "RANGE", ruleName: "Range", severity: "ERROR", config: { numericField: "amount", minValue: 0, maxValue: 10 } },
  ];
  const summary = executeValidationSuite("ds-threshold", rows, rules, {
    ...DEFAULT_DATA_QUALITY_POLICY,
    minimumCompletenessPercentage: 95,
    minimumValidityPercentage: 98,
  });
  assert.equal(summary.results.find((result) => result.ruleType === "COMPLETENESS").passed, true);
  assert.equal(summary.results.find((result) => result.ruleType === "COMPLETENESS").failedCount, 4);
  assert.equal(summary.results.find((result) => result.ruleType === "VALIDITY").passed, true);
  assert.equal(summary.results.find((result) => result.ruleType === "VALIDITY").failedCount, 1);
  assert.equal(summary.overallStatus, "PASSED");
  const allowed = evaluateDataSourceActivationGate({
    dataSourceId: "ds-threshold", currentState: "TESTING", connectionSuccessful: true,
    hasDiscoveredSchema: true, mappedRequiredVariablesCount: 5, missingRequiredVariablesCount: 0,
    validationConfigurationValid: true, requestedByAuthorizedAdmin: true,
    finalApproval: { resolvedByTrustedBackend: true, actorRole: "SUPER_ADMIN", actorId: "sa-1" },
    validationSummary: summary,
  });
  assert.equal(allowed.canActivate, true);
  assert.equal(allowed.targetState, "ACTIVE");
});
 
test("isSourceEligibleForKpiProcessing strictly permits only ACTIVE sources", () => {
  assert.equal(isSourceEligibleForKpiProcessing("ACTIVE"), true);
  assert.equal(isSourceEligibleForKpiProcessing("DRAFT"), false);
  assert.equal(isSourceEligibleForKpiProcessing("TESTING"), false);
  assert.equal(isSourceEligibleForKpiProcessing("FAILED"), false);
  assert.equal(isSourceEligibleForKpiProcessing("DISABLED"), false);
});

test("activation gate rejects missing dimensions, mismatched sourceId, and inconsistent counts", () => {
  const base = {
    dataSourceId: "ds-1",
    currentState: "TESTING",
    connectionSuccessful: true,
    hasDiscoveredSchema: true,
    mappedRequiredVariablesCount: 5,
    missingRequiredVariablesCount: 0,
    validationConfigurationValid: true,
    requestedByAuthorizedAdmin: true,
    finalApproval: { resolvedByTrustedBackend: true, actorRole: "SUPER_ADMIN", actorId: "sa-1" },
  };
  const missingDims = evaluateDataSourceActivationGate({
    ...base,
    validationSummary: {
      dataSourceId: "ds-1",
      startedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
      overallStatus: "PASSED",
      totalRulesChecked: 1,
      passedRulesCount: 1,
      failedRulesCount: 0,
      results: [{ ruleId: "v", ruleType: "VALIDITY", ruleName: "v", passed: true, checkedCount: 1, passedCount: 1, failedCount: 0, failureRate: 0 }],
    },
  });
  assert.equal(missingDims.canActivate, false);
  assert.ok(missingDims.blockingReasons.some((r) => r.includes("missing required quality dimensions")));

  const wrongSource = evaluateDataSourceActivationGate({
    ...base,
    validationSummary: {
      dataSourceId: "ds-other",
      startedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
      overallStatus: "PASSED",
      totalRulesChecked: 1,
      passedRulesCount: 1,
      failedRulesCount: 0,
      results: [{ ruleId: "v", ruleType: "VALIDITY", ruleName: "v", passed: true, checkedCount: 1, passedCount: 1, failedCount: 0, failureRate: 0 }],
    },
  });
  assert.equal(wrongSource.canActivate, false);
  assert.ok(wrongSource.blockingReasons.some((r) => r.includes("different data source")));
});

test("D-046 configuration validation rejects NaN thresholds, malformed regex, and invalid range", () => {
  const res = executeValidationSuite(
    "ds-1",
    [{ id: "1", val: "10", ts: new Date().toISOString() }],
    [
      { ruleId: "c1", ruleType: "COMPLETENESS", ruleName: "c", severity: "ERROR", config: { requiredFields: ["id"], maxNullPercentage: 0 } },
      { ruleId: "v1", ruleType: "VALIDITY", ruleName: "v", severity: "ERROR", config: { fieldName: "id", expectedType: "STRING", regexPattern: "[unclosed" } },
      { ruleId: "d1", ruleType: "DUPLICATE", ruleName: "d", severity: "ERROR", config: { keyFields: ["id"], allowDuplicates: false } },
      { ruleId: "f1", ruleType: "FRESHNESS", ruleName: "f", severity: "ERROR", config: { timestampField: "ts", maxAgeHours: 24 } },
      { ruleId: "r1", ruleType: "RANGE", ruleName: "r", severity: "ERROR", config: { numericField: "val", minValue: 100, maxValue: 10 } },
    ],
    { requiredDimensions: ["COMPLETENESS", "VALIDITY", "DUPLICATE", "FRESHNESS", "RANGE"], minimumCompletenessPercentage: Number.NaN, minimumValidityPercentage: 98, warningBlocksActivation: true }
  );
  assert.equal(res.overallStatus, "CONFIGURATION_ERROR");
  assert.ok(res.configurationErrors.some((e) => e.includes("Invalid D-046 policy threshold")));
  assert.ok(res.configurationErrors.some((e) => e.includes("malformed regexPattern")));
  assert.ok(res.configurationErrors.some((e) => e.includes("minValue > maxValue")));
});

test("mapping validation rejects duplicate semantic variables and non-finite multiplier overflow", () => {
  const fields = [
    { fieldName: "a", physicalDataType: "NUMBER", nullable: false },
    { fieldName: "b", physicalDataType: "NUMBER", nullable: false },
  ];
  const vars = [{ code: "REV", name: "Revenue", dataType: "DECIMAL" }];
  const dup = validateFieldMappings(fields, vars, [
    { physicalFieldName: "a", semanticVariableCode: "REV" },
    { physicalFieldName: "b", semanticVariableCode: "REV" },
  ]);
  assert.equal(dup.valid, false);
  assert.ok(dup.errors.some((e) => e.includes("Duplicate mapping")));
  assert.throws(() => applyFieldMapping(1e308, { multiplier: 10 }), /non-finite/);
});

test("activation gate requires an authoritative source ID and rejects zero-observation rule results", () => {
  const now = new Date().toISOString();
  const results = [
    { ruleId: "c", ruleType: "COMPLETENESS", ruleName: "c", passed: true, checkedCount: 1, passedCount: 1, failedCount: 0, failureRate: 0 },
    { ruleId: "v", ruleType: "VALIDITY", ruleName: "v", passed: true, checkedCount: 1, passedCount: 1, failedCount: 0, failureRate: 0 },
    { ruleId: "d", ruleType: "DUPLICATE", ruleName: "d", passed: true, checkedCount: 1, passedCount: 1, failedCount: 0, failureRate: 0 },
    { ruleId: "f", ruleType: "FRESHNESS", ruleName: "f", passed: true, checkedCount: 1, passedCount: 1, failedCount: 0, failureRate: 0 },
    { ruleId: "r", ruleType: "RANGE", ruleName: "r", passed: true, checkedCount: 1, passedCount: 1, failedCount: 0, failureRate: 0 },
  ];
  const summary = {
    dataSourceId: "ds-1",
    startedAt: now,
    completedAt: now,
    overallStatus: "PASSED",
    totalRulesChecked: 5,
    passedRulesCount: 5,
    failedRulesCount: 0,
    results,
  };
  const base = {
    currentState: "TESTING",
    connectionSuccessful: true,
    hasDiscoveredSchema: true,
    mappedRequiredVariablesCount: 5,
    missingRequiredVariablesCount: 0,
    validationConfigurationValid: true,
    requestedByAuthorizedAdmin: true,
    finalApproval: { resolvedByTrustedBackend: true, actorRole: "SUPER_ADMIN", actorId: "sa-1" },
    validationSummary: summary,
  };
  const missingId = evaluateDataSourceActivationGate(base);
  assert.equal(missingId.canActivate, false);
  assert.ok(missingId.blockingReasons.some((reason) => reason.includes("authoritative data source ID")));

  const zeroObs = evaluateDataSourceActivationGate({
    ...base,
    dataSourceId: "ds-1",
    validationSummary: {
      ...summary,
      overallStatus: "WARNING",
      passedRulesCount: 4,
      failedRulesCount: 1,
      policy: { warningBlocksActivation: false },
      results: results.map((result) => result.ruleId === "r"
        ? { ...result, passed: false, checkedCount: 0, passedCount: 0, failedCount: 0, details: { configurationError: "Invalid range configuration." } }
        : result),
    },
  });
  assert.equal(zeroObs.canActivate, false);
  assert.ok(zeroObs.blockingReasons.some((reason) => reason.includes("internally inconsistent")));
});

test("stricter completeness threshold is not overridden by the D-046 policy minimum", () => {
  const rows = Array.from({ length: 100 }, (_, index) => ({
    required: index === 0 ? null : "present",
    valid: "valid",
    id: String(index),
    ts: new Date().toISOString(),
    amount: "5",
  }));
  const rules = [
    { ruleId: "c", ruleType: "COMPLETENESS", ruleName: "Completeness", severity: "ERROR", config: { requiredFields: ["required"], maxNullPercentage: 0 } },
    { ruleId: "v", ruleType: "VALIDITY", ruleName: "Validity", severity: "ERROR", config: { fieldName: "valid", expectedType: "STRING" } },
    { ruleId: "d", ruleType: "DUPLICATE", ruleName: "Unique IDs", severity: "ERROR", config: { keyFields: ["id"], allowDuplicates: false } },
    { ruleId: "f", ruleType: "FRESHNESS", ruleName: "Freshness", severity: "ERROR", config: { timestampField: "ts", maxAgeHours: 24 } },
    { ruleId: "r", ruleType: "RANGE", ruleName: "Range", severity: "ERROR", config: { numericField: "amount", minValue: 0, maxValue: 10 } },
  ];
  const summary = executeValidationSuite("ds-strict", rows, rules, {
    ...DEFAULT_DATA_QUALITY_POLICY,
    minimumCompletenessPercentage: 95,
    minimumValidityPercentage: 98,
  });
  const completeness = summary.results.find((result) => result.ruleType === "COMPLETENESS");
  assert.equal(completeness.passed, false);
  assert.equal(completeness.details?.policyMinimumPassed, true);
  assert.equal(summary.overallStatus, "FAILED");
});

test("malformed policy requiredDimensions fails closed as CONFIGURATION_ERROR", () => {
  const result = executeValidationSuite("ds-null-dims", [{ id: "1" }], [], {
    ...DEFAULT_DATA_QUALITY_POLICY,
    requiredDimensions: null,
  });
  assert.equal(result.overallStatus, "CONFIGURATION_ERROR");
  assert.deepEqual(result.results, []);
  assert.ok(result.configurationErrors.some((error) => error.includes("requiredDimensions")));
  assert.deepEqual(result.policy.requiredDimensions, []);
});

test("evaluator configuration errors override rule severity and are preserved in the summary", () => {
  const rules = [
    { ruleId: "range", ruleType: "RANGE", ruleName: "Range", severity: "WARNING", config: { numericField: "absent", minValue: 0 } },
  ];
  const policy = { ...DEFAULT_DATA_QUALITY_POLICY, requiredDimensions: ["RANGE"], warningBlocksActivation: false };
  const summary = executeValidationSuite("ds-range-config-error", [{ present: 1 }], rules, policy);
  assert.equal(summary.overallStatus, "CONFIGURATION_ERROR");
  assert.deepEqual(summary.configurationErrors, ["Invalid range configuration."]);
  assert.equal(summary.results[0].passed, false);
  assert.equal(summary.results[0].details.configurationError, "Invalid range configuration.");
  const gate = evaluateDataSourceActivationGate({
    dataSourceId: "ds-range-config-error", currentState: "TESTING", connectionSuccessful: true,
    hasDiscoveredSchema: true, mappedRequiredVariablesCount: 1, missingRequiredVariablesCount: 0,
    validationSummary: summary, validationConfigurationValid: true, requestedByAuthorizedAdmin: true,
    finalApproval: { resolvedByTrustedBackend: true, actorRole: "SUPER_ADMIN", actorId: "sa" },
  });
  assert.equal(gate.canActivate, false);
  assert.ok(gate.blockingReasons.some((reason) => reason.includes("failed quality thresholds or configuration checks")));
});
