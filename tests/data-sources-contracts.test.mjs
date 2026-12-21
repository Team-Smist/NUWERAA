import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  redactConnectionDetails,
  sanitizeConnectorError,
  validateDataQualityRuleDefinition,
  validateFieldMappings,
  evaluateDataSourceActivationGate,
} from "../packages/shared/dist/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));

test("rule configuration validation rejects synthetic invalid fixtures", () => {
  const rules = JSON.parse(fs.readFileSync(path.join(here, "fixtures/data-sources/invalid-rule-configurations.json"), "utf8"));
  for (const rule of rules) assert.equal(validateDataQualityRuleDefinition(rule).valid, false);
  assert.equal(validateDataQualityRuleDefinition({ ruleId: "range", ruleType: "RANGE", ruleName: "Amount", severity: "ERROR", config: { numericField: "amount", minValue: 0, maxValue: 10 } }).valid, true);
});

test("nested connector settings and connector errors redact secrets", () => {
  const redacted = redactConnectionDetails({ headers: { Authorization: "Bearer abc" }, database: { password: "p@ss" }, apiKey: "key" });
  assert.deepEqual(redacted, { headers: { Authorization: "[REDACTED]" }, database: { password: "[REDACTED]" }, apiKey: "[REDACTED]" });
  assert.equal(sanitizeConnectorError("Connection failed: password=p@ss token:abc"), "Connection failed: password=[REDACTED] token=[REDACTED]");
});

test("mapping contract rejects incompatible field types and missing required semantic variables", () => {
  const result = validateFieldMappings([{ fieldName: "recorded_date", physicalDataType: "DATE", nullable: false }], [{ code: "TASKS_COMPLETED", name: "Tasks", dataType: "INTEGER" }], [{ physicalFieldName: "recorded_date", semanticVariableCode: "TASKS_COMPLETED" }], ["TASKS_COMPLETED", "RECORDED_AT"]);
  assert.equal(result.valid, false);
  assert.match(result.errors.join(" "), /Incompatible mapping/);
  assert.match(result.errors.join(" "), /RECORDED_AT/);
});

test("activation matrix allows only a trusted Super Admin with a passing run", () => {
  const base = { dataSourceId: "ds", currentState: "TESTING", connectionSuccessful: true, hasDiscoveredSchema: true, mappedRequiredVariablesCount: 2, missingRequiredVariablesCount: 0, validationConfigurationValid: true, requestedByAuthorizedAdmin: true, validationSummary: { dataSourceId: "ds", startedAt: new Date(Date.now() - 1000).toISOString(), completedAt: new Date().toISOString(), overallStatus: "PASSED", totalRulesChecked: 1, passedRulesCount: 1, failedRulesCount: 0, results: [{ ruleId: "r", ruleType: "RANGE", ruleName: "range", passed: true, checkedCount: 1, passedCount: 1, failedCount: 0, failureRate: 0 }], policy: { requiredDimensions: ["RANGE"], warningBlocksActivation: true } } };
  assert.equal(evaluateDataSourceActivationGate({ ...base, finalApproval: { resolvedByTrustedBackend: true, actorRole: "SUPER_ADMIN", actorId: "sa" } }).canActivate, true);
  assert.equal(evaluateDataSourceActivationGate({ ...base, finalApproval: { resolvedByTrustedBackend: true, actorRole: "ADMIN", actorId: "admin" } }).canActivate, false);
  assert.equal(evaluateDataSourceActivationGate({ ...base, validationSummary: { ...base.validationSummary, overallStatus: "FAILED" }, finalApproval: { resolvedByTrustedBackend: true, actorRole: "SUPER_ADMIN", actorId: "sa" } }).canActivate, false);
  assert.equal(evaluateDataSourceActivationGate({ ...base, validationSummary: { ...base.validationSummary, dataSourceId: "other" }, finalApproval: { resolvedByTrustedBackend: true, actorRole: "SUPER_ADMIN", actorId: "sa" } }).canActivate, false);
  assert.equal(evaluateDataSourceActivationGate({ ...base, validationSummary: { ...base.validationSummary, policy: { requiredDimensions: ["RANGE", "VALIDITY"], warningBlocksActivation: true } }, finalApproval: { resolvedByTrustedBackend: true, actorRole: "SUPER_ADMIN", actorId: "sa" } }).canActivate, false);
});

test("redaction covers passwd keys and URL credentials in connector errors", () => {
  assert.deepEqual(redactConnectionDetails({ nested: { passwd: "example", region: "lk" } }), {
    nested: { passwd: "[REDACTED]", region: "lk" },
  });
  const sanitized = sanitizeConnectorError(new Error("connect postgres://user:supersecret@db:5432/app failed; token=abc"));
  assert.equal(sanitized, "connect postgres://[REDACTED]@db:5432/app failed; token=[REDACTED]");
  assert.doesNotMatch(sanitized, /supersecret|user:|token=abc/);
});
