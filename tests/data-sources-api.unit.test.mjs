import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { toDataSourceResponse } = require("../apps/api/dist/data-sources/data-source-response.js");

test("data-source API DTO never exposes connection settings or a secret reference", () => {
  const response = toDataSourceResponse({
    id: "source-1", name: "November Task Report", connectorType: "CSV", lifecycleState: "DRAFT",
    createdAt: new Date("2026-12-01T00:00:00Z"), activatedAt: null, disabledAt: null,
    connectionConfig: { authorization: "Bearer secret", password: "not-for-output" },
    credentialSecretRef: "vault://member02/november-report",
  });

  assert.deepEqual(Object.keys(response).sort(), ["activatedAt", "connectorType", "createdAt", "disabledAt", "id", "lifecycleState", "name"]);
  assert.equal("connectionConfig" in response, false);
  assert.equal("credentialSecretRef" in response, false);
  assert.doesNotMatch(JSON.stringify(response), /secret|vault|password/i);
});

const { DataSourcesService } = require("../apps/api/dist/data-sources/data-sources.service.js");

const actor = {
  organizationId: "org-1",
  actorId: "actor-1",
  role: "SUPER_ADMIN",
  permissionCodes: ["ADMINISTER", "VIEW", "UPDATE"],
  organizationUnitScopeIds: ["ou-1"],
  teamScopeIds: [],
};
const sourceRecord = {
  id: "ds-1", organizationId: "org-1", name: "Source", connectorType: "CSV",
  lifecycleState: "TESTING", createdAt: new Date("2026-12-01T00:00:00Z"),
  activatedAt: null, disabledAt: null,
};

test("data-source API rejects scalar configurations and non-string input fields", async () => {
  const service = new DataSourcesService({
    dataSource: { findFirst: async () => sourceRecord },
  });
  await assert.rejects(
    () => service.create(actor, { name: "Source", connectorType: "CSV", connectionConfig: true }),
    /connectionConfig must be an object/,
  );
  await assert.rejects(
    () => service.create(actor, { name: 123, connectorType: "CSV", connectionConfig: {} }),
    /source name/,
  );
  await assert.rejects(
    () => service.update(actor, "ds-1", { name: 123 }),
    /Invalid source name/,
  );
  await assert.rejects(
    () => service.update(actor, "ds-1", { connectionConfig: true }),
    /connectionConfig must be an object/,
  );
  await assert.rejects(
    () => service.requestActivation(actor, "ds-1", { requestNote: 42 }),
    /requestNote must be a string/,
  );
  await assert.rejects(
    () => service.reviewActivationRequest(actor, "ds-1", "req-1", { decision: "APPROVED", reviewNote: 42 }),
    /reviewNote must be a string/,
  );
});

test("activation request validates the selected run belongs to the source and passed", async () => {
  let lookup;
  const service = new DataSourcesService({
    dataSource: { findFirst: async () => sourceRecord },
    sourceValidationRun: {
      findFirst: async (args) => {
        lookup = args;
        return { overallStatus: "PASSED" };
      },
    },
    dataSourceActivationRequest: { create: async () => ({ id: "req-1" }) },
  });
  await service.requestActivation(actor, "ds-1", { validationRunId: " run-1 ", requestNote: " ready " });
  assert.deepEqual(lookup.where, { id: "run-1", dataSourceId: "ds-1", runKind: "QUALITY" });

  const failing = new DataSourcesService({
    dataSource: { findFirst: async () => sourceRecord },
    sourceValidationRun: { findFirst: async () => ({ overallStatus: "FAILED" }) },
  });
  await assert.rejects(
    () => failing.requestActivation(actor, "ds-1", { validationRunId: "run-1" }),
    /must belong to this data source, be a QUALITY run, and have PASSED status/,
  );
});

test("beginTesting and activation approval use conditional lifecycle writes", async () => {
  let beginArgs;
  const begin = new DataSourcesService({
    dataSource: {
      findFirst: async () => sourceRecord,
      updateMany: async (args) => { beginArgs = args; return { count: 0 }; },
    },
  });
  await assert.rejects(() => begin.beginTesting(actor, "ds-1"), /Only DRAFT or FAILED sources/);
  assert.deepEqual(beginArgs.where.lifecycleState, { in: ["DRAFT", "FAILED"] });

  let consumeArgs;
  const service = new DataSourcesService({
    dataSource: { findFirst: async () => sourceRecord },
    dataSourceActivationRequest: { findFirst: async () => ({ id: "req-1", dataSourceId: "ds-1", status: "PENDING", validationRunId: "run-1" }) },
    $transaction: async (callback) => callback({
      dataSourceActivationRequest: {
        updateMany: async (args) => { consumeArgs = args; return { count: 0 }; },
        findFirst: async () => null,
      },
      dataSource: { findFirst: async () => sourceRecord, updateMany: async () => ({ count: 1 }) },
    }),
  });
  await assert.rejects(
    () => service.reviewActivationRequest(actor, "ds-1", "req-1", { decision: "APPROVED" }),
    /Only PENDING activation requests/,
  );
  assert.deepEqual(consumeArgs.where, { id: "req-1", dataSourceId: "ds-1", status: "PENDING" });
});

test("activation approval enforces the full shared gate before activating", async () => {
  let state = "TESTING";
  const source = { ...sourceRecord };
  const request = { id: "req-1", dataSourceId: "ds-1", status: "PENDING", validationRunId: "run-1" };
  const transaction = {
    dataSourceActivationRequest: {
      updateMany: async () => ({ count: 1 }),
      findFirst: async () => ({ ...request, status: "APPROVED" }),
    },
    dataSource: {
      findFirst: async () => ({ ...source, lifecycleState: state, activatedAt: state === "ACTIVE" ? new Date() : null }),
      updateMany: async (args) => {
        if (args.where.lifecycleState !== state) return { count: 0 };
        state = "ACTIVE";
        return { count: 1 };
      },
    },
  };
  const blocked = new DataSourcesService({
    dataSource: { findFirst: async () => source },
    dataSourceActivationRequest: { findFirst: async () => request },
    $transaction: async (callback) => callback({
      ...transaction,
      physicalField: { findMany: async () => [] },
      dataQualityRule: { findMany: async () => [] },
      fieldMapping: { findMany: async () => [] },
      sourceValidationRun: { findFirst: async () => null },
    }),
  });
  await assert.rejects(
    () => blocked.reviewActivationRequest(actor, "ds-1", "req-1", { decision: "APPROVED" }),
    /Activation gate rejected the request/,
  );
  assert.equal(state, "TESTING");

  const ruleTypes = ["COMPLETENESS", "VALIDITY", "DUPLICATE", "FRESHNESS", "RANGE"];
  const configs = [
    { requiredFields: ["amount"], maxNullPercentage: 5 },
    { fieldName: "amount", expectedType: "NUMBER" },
    { keyFields: ["id"], allowDuplicates: false },
    { timestampField: "ts", maxAgeHours: 24 },
    { numericField: "amount", minValue: 0 },
  ];
  const rules = ruleTypes.map((ruleType, index) => ({ id: `rule-${index}`, ruleType, configuration: configs[index] }));
  const mappings = [{
    physicalFieldByPhysicalFieldId: { fieldName: "amount" },
    semanticVariableBySemanticVariableId: { id: "var-1", code: "AMOUNT", name: "Amount", dataType: "DECIMAL" },
  }];
  const results = rules.map((rule) => ({
    dataQualityRuleId: rule.id,
    outcome: "PASSED",
    checkedCount: 1n,
    passedCount: 1n,
    failedCount: 0n,
    details: null,
    dataQualityRuleByDataQualityRuleId: rule,
  }));
  const validationRun = {
    dataSourceId: "ds-1",
    startedAt: new Date(Date.now() - 1000),
    completedAt: new Date(),
    overallStatus: "PASSED",
    sourceValidationResultByValidationRunId: results,
  };
  const allowed = new DataSourcesService({
    dataSource: { findFirst: async () => source },
    dataSourceActivationRequest: { findFirst: async () => request },
    $transaction: async (callback) => callback({
      ...transaction,
      physicalField: { findMany: async () => [{ fieldName: "amount", physicalDataType: "NUMBER" }] },
      dataQualityRule: { findMany: async () => rules },
      fieldMapping: { findMany: async () => mappings },
      sourceValidationRun: { findFirst: async () => validationRun },
    }),
  });
  const decision = await allowed.reviewActivationRequest(actor, "ds-1", "req-1", { decision: "APPROVED" });
  assert.equal(state, "ACTIVE");
  assert.equal(decision.dataSource.lifecycleState, "ACTIVE");
  assert.equal(decision.request.status, "APPROVED");
});
