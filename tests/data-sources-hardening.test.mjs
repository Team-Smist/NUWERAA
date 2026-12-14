import assert from "node:assert/strict";
import test from "node:test";
import { parseSimpleCsv, CsvParseError, executeValidationSuite, DEFAULT_DATA_QUALITY_POLICY, validateFieldMappings, applyFieldMapping, redactSensitiveValue, REDACTED_VALUE } from "../packages/shared/dist/index.js";

test("CSV rejects characters after a closing quote and preserves quoted whitespace", () => {
  assert.throws(() => parseSimpleCsv('id,note\n1,"valid"x'), CsvParseError);
  assert.equal(parseSimpleCsv('id,note\n1,"  keep  "').rows[0].note, "  keep  ");
});
test("empty CSV data cannot be reported as a successful validation", () => {
  const result = executeValidationSuite("ds-empty", [], [], DEFAULT_DATA_QUALITY_POLICY);
  assert.equal(result.overallStatus, "CONFIGURATION_ERROR");
  assert.ok(result.configurationErrors?.some((error) => error.includes("no data rows")));
});
test("mapping rejects duplicate physical targets and unsupported date formatting", () => {
  const fields = [{ fieldName: "amount", physicalDataType: "NUMBER", nullable: false }];
  const variables = [{ code: "A", name: "A", dataType: "DECIMAL" }];
  const duplicate = validateFieldMappings(fields, variables, [
    { physicalFieldName: "amount", semanticVariableCode: "A" },
    { physicalFieldName: "amount", semanticVariableCode: "A" },
  ]);
  assert.equal(duplicate.valid, false);
  assert.ok(duplicate.errors.some((error) => error.includes("mapped more than once")));
  assert.equal(validateFieldMappings(fields, variables, [
    { physicalFieldName: "amount", semanticVariableCode: "A", transformation: { dateFormat: "YYYY-MM-DD" } },
  ]).valid, false);
  assert.throws(() => applyFieldMapping("2026-01-01", { dateFormat: "YYYY-MM-DD" }));
});
test("secret redaction preserves shared references and safely handles Map, Set and Error", () => {
  const shared = { label: "safe" };
  const input = { first: shared, second: shared, map: new Map([["apiKey", "secret"]]), set: new Set(["safe"]), error: new Error("token=leak") };
  const result = redactSensitiveValue(input);
  assert.deepEqual(result.first, result.second);
  assert.equal(result.map[0][1], REDACTED_VALUE);
  assert.deepEqual(result.set, ["safe"]);
  assert.equal(result.error.message, "[ERROR_MESSAGE_REDACTED]");
});
test("empty and invalid policy dimensions are configuration errors", () => {
  const result = executeValidationSuite("ds", [{ value: "x" }], [], { ...DEFAULT_DATA_QUALITY_POLICY, requiredDimensions: ["NOT_A_DIMENSION"] });
  assert.equal(result.overallStatus, "CONFIGURATION_ERROR");
});


test("malformed persisted quality-rule definitions fail closed without throwing", () => {
  const validRules = [
    { ruleId: "c", ruleType: "COMPLETENESS", ruleName: "c", severity: "ERROR", config: { requiredFields: ["id"], maxNullPercentage: 0 } },
    { ruleId: "v", ruleType: "VALIDITY", ruleName: "v", severity: "ERROR", config: { fieldName: "id", expectedType: "STRING" } },
    { ruleId: "d", ruleType: "DUPLICATE", ruleName: "d", severity: "ERROR", config: { keyFields: ["id"], allowDuplicates: false } },
    { ruleId: "f", ruleType: "FRESHNESS", ruleName: "f", severity: "ERROR", config: { timestampField: "ts", maxAgeHours: 24 } },
    { ruleId: "r", ruleType: "RANGE", ruleName: "r", severity: "ERROR", config: { numericField: "amount", minValue: 0 } },
  ];
  const rows = [{ id: "1", ts: new Date().toISOString(), amount: 1 }];
  const control = executeValidationSuite("ds-valid-control", rows, validRules);
  assert.notEqual(control.overallStatus, "CONFIGURATION_ERROR");
  assert.deepEqual(control.configurationErrors, []);

  const cases = [
    { rule: { ...validRules[1], config: null }, diagnostic: "config must be an object" },
    { rule: { ...validRules[1], config: [] }, diagnostic: "config must be an object" },
    { rule: { ...validRules[1], config: { fieldName: 42, expectedType: "STRING" } }, diagnostic: "requires a non-empty fieldName" },
    { rule: { ...validRules[1], ruleType: "UNRECOGNIZED" }, diagnostic: "unsupported ruleType" },
    { rule: null, diagnostic: "Rule entry must be an object" },
  ];
  for (const { rule, diagnostic } of cases) {
    const candidate = rule === null
      ? [...validRules, null]
      : validRules.map((item) => item.ruleId === "v" ? rule : item);
    const result = executeValidationSuite("ds-malformed", rows, candidate);
    assert.equal(result.overallStatus, "CONFIGURATION_ERROR");
    assert.deepEqual(result.results, []);
    assert.ok(result.configurationErrors.some((error) => error.includes(diagnostic)), diagnostic);
  }
});
