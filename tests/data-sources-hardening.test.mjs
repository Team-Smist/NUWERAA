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
  const base = {
    ruleId: "validity-1",
    ruleType: "VALIDITY",
    ruleName: "Valid ID",
    severity: "ERROR",
    config: { fieldName: "id", expectedType: "STRING" },
  };
  const malformed = [
    { ...base, config: null },
    { ...base, config: [] },
    { ...base, config: { fieldName: 42, expectedType: "STRING" } },
    { ...base, ruleType: "UNRECOGNIZED" },
    null,
  ];
  for (const rule of malformed) {
    const result = executeValidationSuite("ds-malformed", [{ id: "1" }], [rule]);
    assert.equal(result.overallStatus, "CONFIGURATION_ERROR");
    assert.deepEqual(result.results, []);
    assert.ok(result.configurationErrors.length > 0);
  }
});
