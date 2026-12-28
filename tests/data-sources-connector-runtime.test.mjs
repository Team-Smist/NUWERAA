import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const { ConnectorExecutorService } = require("../apps/api/dist/data-sources/connector-executor.service.js");
const { sealDataSourceCredential } = require("../apps/api/dist/data-sources/data-source-credential.store.js");
const {
  OpenMetadataOperationalError,
  OpenMetadataProfilingAdapterService,
  normalizeOpenMetadataProfile,
} = require("../apps/api/dist/data-sources/openmetadata-profiling.adapter.js");

function withEnv(vars, fn) {
  return async () => {
    const previous = {};
    for (const [key, value] of Object.entries(vars)) {
      previous[key] = process.env[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    try {
      await fn();
    } finally {
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  };
}

const publicLookup = async () => [{ address: "93.184.216.34", family: 4 }];

function adapterResponse(status, body, headers = []) {
  const headerMap = new Map(headers.map(([key, value]) => [key.toLowerCase(), value]));
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name) => headerMap.get(String(name).toLowerCase()) ?? null },
    body: null,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  };
}

test("connection executor rejects unsupported connectors with a sanitized typed failure", async () => {
  const executor = new ConnectorExecutorService();
  const result = await executor.testConnection({
    dataSourceId: "ds-1",
    organizationId: "org-1",
    connectorType: "MYSQL",
    connectionConfig: {},
    credentialSecretRef: null,
  });
  assert.equal(result.success, false);
  assert.equal(result.errorCode, "UNSUPPORTED_CONNECTOR");
  assert.match(result.message, /not enabled in this increment/i);
  assert.ok(result.latencyMs >= 0);
  assert.ok(Number.isFinite(Date.parse(result.testedAt)));
});

test("REST connection execution rejects non-HTTPS and blocked hosts before network access", async () => {
  const executor = new ConnectorExecutorService();
  const insecure = await executor.testConnection({
    dataSourceId: "ds-1",
    organizationId: "org-1",
    connectorType: "REST",
    connectionConfig: { endpointUrl: "http://example.com/api", method: "GET" },
    credentialSecretRef: null,
  });
  assert.equal(insecure.success, false);
  assert.equal(insecure.errorCode, "CONFIGURATION_ERROR");

  const blocked = await executor.testConnection({
    dataSourceId: "ds-1",
    organizationId: "org-1",
    connectorType: "REST",
    connectionConfig: { endpointUrl: "https://127.0.0.1/private", method: "GET" },
    credentialSecretRef: null,
  });
  assert.equal(blocked.success, false);
  assert.equal(blocked.errorCode, "NETWORK_BLOCKED");
  assert.doesNotMatch(blocked.sanitizedError ?? "", /password|secret=|token=/i);
});

test("REST connection execution resolves valid public hostnames instead of rejecting them before DNS", async () => {
  const executor = new ConnectorExecutorService();
  const result = await executor.testConnection({
    dataSourceId: "ds-1",
    organizationId: "org-1",
    connectorType: "REST",
    connectionConfig: { endpointUrl: "https://nonexistent.invalid/api", method: "GET" },
    credentialSecretRef: null,
  });
  assert.equal(result.success, false);
  assert.equal(result.errorCode, "DNS_FAILED");
  assert.notEqual(result.errorCode, "NETWORK_BLOCKED");
});

test("PostgreSQL connection execution rejects blocked resolved targets before dialing", withEnv(
  { NODE_ENV: "test", NUWERAA_DATA_SOURCE_SECRET_DIR: undefined, NUWERAA_DATA_SOURCE_CREDENTIAL_KEY: "test-key-material-at-least-16" },
  async () => {
    const directory = await mkdtemp(join(tmpdir(), "nuweraa-connector-test-"));
    process.env.NUWERAA_DATA_SOURCE_SECRET_DIR = directory;
    const ref = await sealDataSourceCredential({
      sourceId: "ds-1",
      organizationId: "org-1",
      credentials: { password: "super-secret-password" },
    });
    try {
      const executor = new ConnectorExecutorService();
      const result = await executor.testConnection({
        dataSourceId: "ds-1",
        organizationId: "org-1",
        connectorType: "POSTGRESQL",
        connectionConfig: { host: "127.0.0.1", port: 5432, database: "db", username: "user", ssl: false },
        credentialSecretRef: ref,
      });
      assert.equal(result.success, false);
      assert.equal(result.errorCode, "NETWORK_BLOCKED");
      assert.doesNotMatch(JSON.stringify(result), /super-secret-password/);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  },
));

test("OpenMetadata adapter maps all supported profiler dimensions and sends bearer auth", async () => {
  let captured;
  const adapter = new OpenMetadataProfilingAdapterService({
    baseUrl: "https://openmetadata.example.test/",
    apiToken: "test-token",
    sourceFqnMap: { "ds-1": "nuweraa-postgres.analytics.public.orders" },
    lookupImpl: publicLookup,
    fetchImpl: async (url, init) => {
      captured = { url, init };
      return adapterResponse(200, {
        profile: {
          rowCount: 1000,
          duplicateCount: 0,
          freshnessLagHours: 2,
          rangeViolationCount: 0,
          rangeCheckedCount: 1000,
        },
        columns: [
          { name: "amount", profile: { nullCount: 10, valuesCount: 990, invalidCount: 0 } },
        ],
      });
    },
  });
  const result = await adapter.profile({
    dataSourceId: "ds-1",
    connectorType: "POSTGRESQL",
  });
  assert.match(captured.url, /\/api\/v1\/tables\/name\/nuweraa-postgres\.analytics\.public\.orders\?fields=profile,tableProfile,columns$/);
  assert.equal(captured.init.headers.Authorization, "Bearer test-token");
  assert.equal(captured.init.redirect, "error");
  assert.deepEqual(
    result.results.map((entry) => entry.ruleType),
    ["COMPLETENESS", "VALIDITY", "DUPLICATE", "FRESHNESS", "RANGE"],
  );
  const completeness = result.results.find((entry) => entry.ruleType === "COMPLETENESS");
  assert.equal(completeness.checkedCount, 1000);
  assert.equal(completeness.failedCount, 10);
  assert.equal(completeness.passed, true);
});

test("OpenMetadata response normalization never fabricates absent quality dimensions", () => {
  const results = normalizeOpenMetadataProfile({
    profile: { rowCount: 20 },
    columns: [{ profile: { nullCount: 0, valuesCount: 20 } }],
  });
  assert.deepEqual(results.map((entry) => entry.ruleType), ["COMPLETENESS"]);
  assert.equal(results[0].passed, true);
});

test("OpenMetadata adapter surfaces operational failures distinctly from quality failures", async () => {
  const baseConfig = {
    baseUrl: "https://openmetadata.example.test",
    sourceFqnMap: { "ds-1": "svc.db.schema.table" },
    lookupImpl: publicLookup,
  };
  const unauthorized = new OpenMetadataProfilingAdapterService({
    ...baseConfig,
    fetchImpl: async () => adapterResponse(401, { message: "bad token" }),
  });
  await assert.rejects(
    () => unauthorized.profile({ dataSourceId: "ds-1", connectorType: "POSTGRESQL" }),
    (error) => error instanceof OpenMetadataOperationalError && error.code === "UNAUTHORIZED" && error.httpStatus === 401,
  );

  const missing = new OpenMetadataProfilingAdapterService({
    ...baseConfig,
    fetchImpl: async () => adapterResponse(404, {}),
  });
  await assert.rejects(
    () => missing.profile({ dataSourceId: "ds-1", connectorType: "POSTGRESQL" }),
    (error) => error instanceof OpenMetadataOperationalError && error.code === "NOT_FOUND",
  );

  const invalidJson = new OpenMetadataProfilingAdapterService({
    ...baseConfig,
    fetchImpl: async () => adapterResponse(200, "not-json"),
  });
  await assert.rejects(
    () => invalidJson.profile({ dataSourceId: "ds-1", connectorType: "POSTGRESQL" }),
    (error) => error instanceof OpenMetadataOperationalError && error.code === "INVALID_RESPONSE",
  );

  const empty = new OpenMetadataProfilingAdapterService({
    ...baseConfig,
    fetchImpl: async () => adapterResponse(200, { columns: [] }),
  });
  await assert.rejects(
    () => empty.profile({ dataSourceId: "ds-1", connectorType: "POSTGRESQL" }),
    (error) => error instanceof OpenMetadataOperationalError && error.code === "INVALID_RESPONSE",
  );
});

test("OpenMetadata adapter enforces HTTPS, network guards, and server-owned per-source FQN binding", async () => {
  let fetchCalls = 0;
  const common = {
    apiToken: "test-token",
    sourceFqnMap: { "ds-1": "svc.db.schema.table" },
    lookupImpl: publicLookup,
    fetchImpl: async () => {
      fetchCalls += 1;
      return adapterResponse(200, {});
    },
  };

  const insecure = new OpenMetadataProfilingAdapterService({
    ...common,
    baseUrl: "http://openmetadata.example.test",
  });
  await assert.rejects(
    () => insecure.profile({ dataSourceId: "ds-1", connectorType: "POSTGRESQL" }),
    (error) => error instanceof OpenMetadataOperationalError && error.code === "CONFIGURATION_ERROR",
  );

  const privateTarget = new OpenMetadataProfilingAdapterService({
    ...common,
    baseUrl: "https://openmetadata.example.test",
    lookupImpl: async () => [{ address: "10.0.0.8", family: 4 }],
  });
  await assert.rejects(
    () => privateTarget.profile({ dataSourceId: "ds-1", connectorType: "POSTGRESQL" }),
    (error) => error instanceof OpenMetadataOperationalError && error.code === "NETWORK_BLOCKED",
  );

  const unmappedSource = new OpenMetadataProfilingAdapterService({
    ...common,
    baseUrl: "https://openmetadata.example.test",
    sourceFqnMap: { "ds-other": "svc.db.schema.other_table" },
  });
  await assert.rejects(
    () => unmappedSource.profile({ dataSourceId: "ds-1", connectorType: "POSTGRESQL" }),
    (error) => error instanceof OpenMetadataOperationalError && error.code === "CONFIGURATION_ERROR",
  );
  assert.equal(fetchCalls, 0);
});

test("OpenMetadata adapter reports missing configuration without attempting network access", async () => {
  const previousBase = process.env.OPENMETADATA_BASE_URL;
  const previousToken = process.env.OPENMETADATA_API_TOKEN;
  const previousMap = process.env.OPENMETADATA_DATASOURCE_FQN_MAP;
  delete process.env.OPENMETADATA_BASE_URL;
  delete process.env.OPENMETADATA_API_TOKEN;
  delete process.env.OPENMETADATA_DATASOURCE_FQN_MAP;
  try {
    const adapter = new OpenMetadataProfilingAdapterService();
    await assert.rejects(
      () => adapter.profile({ dataSourceId: "ds-1", connectorType: "POSTGRESQL" }),
      (error) => error instanceof OpenMetadataOperationalError && error.code === "NOT_CONFIGURED",
    );
  } finally {
    if (previousBase === undefined) delete process.env.OPENMETADATA_BASE_URL;
    else process.env.OPENMETADATA_BASE_URL = previousBase;
    if (previousToken === undefined) delete process.env.OPENMETADATA_API_TOKEN;
    else process.env.OPENMETADATA_API_TOKEN = previousToken;
    if (previousMap === undefined) delete process.env.OPENMETADATA_DATASOURCE_FQN_MAP;
    else process.env.OPENMETADATA_DATASOURCE_FQN_MAP = previousMap;
  }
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

test("connection-test endpoint persists lifecycle transition and success audit without leaking credentials", async () => {
  let state = "DRAFT";
  let auditCall;
  let updateArgs;
  const source = {
    id: "ds-1",
    organizationId: "org-1",
    name: "Source",
    connectorType: "POSTGRESQL",
    lifecycleState: state,
    createdAt: new Date("2026-12-01T00:00:00Z"),
    activatedAt: null,
    disabledAt: null,
    connectionConfig: { host: "db.example.com", port: 5432, database: "db", username: "user", ssl: true },
    credentialSecretRef: "dscred:v1:00000000-0000-4000-8000-000000000001",
  };
  const service = new DataSourcesService(
    {
      dataSource: {
        findFirst: async () => ({ ...source, lifecycleState: state }),
        updateMany: async (args) => {
          updateArgs = args;
          state = args.data.lifecycleState;
          return { count: 1 };
        },
      },
    },
    { record: async (entry) => { auditCall = entry; } },
    {
      testConnection: async (params) => {
        assert.equal(params.connectorType, "POSTGRESQL");
        assert.equal(params.connectionConfig.host, "db.example.com");
        return {
          success: true,
          testedAt: new Date().toISOString(),
          latencyMs: 12,
          message: "PostgreSQL connection succeeded.",
          schemaDiscovered: [{ fieldName: "amount", physicalDataType: "NUMBER", nullable: false }],
        };
      },
    },
  );
  const result = await service.testConnection(actor, "ds-1");
  assert.equal(result.connectionTest.success, true);
  assert.equal(result.dataSource.lifecycleState, "TESTING");
  assert.equal(updateArgs.where.lifecycleState.in.includes("DRAFT"), true);
  assert.equal(auditCall.action, "DATA_SOURCE_CONNECTION_TESTED");
  assert.equal(auditCall.outcome, "SUCCESS");
  assert.equal(auditCall.metadata.schemaDiscoveredCount, 1);
  assert.doesNotMatch(JSON.stringify(auditCall), /dscred|super-secret/);
});

test("OpenMetadata operational failure is audited as infrastructure failure and no quality run is persisted", async () => {
  let auditCall;
  let transactionCalled = false;
  const source = {
    id: "ds-1",
    organizationId: "org-1",
    name: "Source",
    connectorType: "POSTGRESQL",
    lifecycleState: "TESTING",
    createdAt: new Date("2026-12-01T00:00:00Z"),
    activatedAt: null,
    disabledAt: null,
    connectionConfig: { host: "db.example.com", port: 5432, database: "analytics", username: "user", ssl: true, table: "orders", schema: "public" },
    credentialSecretRef: null,
  };
  const service = new DataSourcesService(
    {
      dataSource: { findFirst: async () => source },
      dataQualityRule: {
        findMany: async () => [{ id: "rule-1", ruleType: "COMPLETENESS", version: 1, configuration: {} }],
      },
      $transaction: async () => {
        transactionCalled = true;
        throw new Error("should not persist a quality run on operational failure");
      },
    },
    { record: async (entry) => { auditCall = entry; } },
    undefined,
    {
      profile: async () => {
        throw new OpenMetadataOperationalError("UNAUTHORIZED", "OpenMetadata rejected the configured API token.", 401);
      },
    },
  );
  await assert.rejects(
    () => service.runOpenMetadataQualityValidation(actor, "ds-1"),
    /OpenMetadata profiling is unavailable \(UNAUTHORIZED\)/,
  );
  assert.equal(transactionCalled, false);
  assert.equal(auditCall.action, "DATA_SOURCE_PROFILING_FAILED");
  assert.equal(auditCall.outcome, "FAILED");
  assert.equal(auditCall.metadata.operationalFailure, true);
  assert.equal(auditCall.metadata.errorCode, "UNAUTHORIZED");
});

test("OpenMetadata quality validation persists a PASSED run only when all required dimensions are reported", async () => {
  const audits = [];
  const persistedResults = [];
  let createdRunData;
  const source = {
    id: "ds-1",
    organizationId: "org-1",
    name: "Source",
    connectorType: "POSTGRESQL",
    lifecycleState: "TESTING",
    createdAt: new Date("2026-12-01T00:00:00Z"),
    activatedAt: null,
    disabledAt: null,
    connectionConfig: { host: "db.example.com", port: 5432, database: "analytics", username: "user", ssl: true, table: "orders", schema: "public" },
    credentialSecretRef: null,
  };
  const service = new DataSourcesService(
    {
      dataSource: { findFirst: async () => source },
      dataQualityRule: {
        findMany: async () => ["COMPLETENESS", "VALIDITY", "DUPLICATE", "FRESHNESS", "RANGE"].map(
          (ruleType, index) => ({ id: `rule-${index + 1}`, ruleType, version: 1, configuration: {} }),
        ),
      },
      $transaction: async (callback) => callback({
        sourceValidationRun: {
          create: async (args) => {
            createdRunData = args.data;
            return { id: "run-1" };
          },
        },
        sourceValidationResult: {
          create: async (args) => {
            persistedResults.push(args.data);
            return { id: `result-${persistedResults.length}` };
          },
        },
      }),
    },
    { record: async (entry) => { audits.push(entry); } },
    undefined,
    {
      profile: async (request) => {
        assert.equal(request.dataSourceId, "ds-1");
        return {
          results: ["COMPLETENESS", "VALIDITY", "DUPLICATE", "FRESHNESS", "RANGE"].map((ruleType, index) => ({
            ruleId: "adapter",
            ruleType,
            ruleName: ruleType,
            severity: "ERROR",
            passed: true,
            checkedCount: 10,
            passedCount: 10,
            failedCount: 0,
            failureRate: 0,
            details: { source: "OPENMETADATA", marker: index },
          })),
        };
      },
    },
  );
  const result = await service.runOpenMetadataQualityValidation(actor, "ds-1");
  assert.equal(result.validationRunId, "run-1");
  assert.equal(result.summary.overallStatus, "PASSED");
  assert.equal(createdRunData.overallStatus, "PASSED");
  assert.equal(persistedResults.length, 5);
  assert.ok(persistedResults.every((entry) => entry.outcome === "PASSED"));
  assert.equal(audits[0].action, "DATA_SOURCE_QUALITY_VALIDATION_RUN");
  assert.equal(audits[0].metadata.overallStatus, "PASSED");
});

test("OpenMetadata quality validation persists FAILED when reported dimensions are a required subset", async () => {
  let createdRunData;
  const persistedResults = [];
  const source = {
    id: "ds-1",
    organizationId: "org-1",
    name: "Source",
    connectorType: "POSTGRESQL",
    lifecycleState: "TESTING",
    createdAt: new Date("2026-12-01T00:00:00Z"),
    activatedAt: null,
    disabledAt: null,
    connectionConfig: {},
    credentialSecretRef: null,
  };
  const service = new DataSourcesService(
    {
      dataSource: { findFirst: async () => source },
      dataQualityRule: {
        findMany: async () => ["COMPLETENESS", "VALIDITY"].map(
          (ruleType, index) => ({ id: `rule-${index + 1}`, ruleType, version: 1, configuration: {} }),
        ),
      },
      $transaction: async (callback) => callback({
        sourceValidationRun: {
          create: async (args) => {
            createdRunData = args.data;
            return { id: "run-2" };
          },
        },
        sourceValidationResult: {
          create: async (args) => {
            persistedResults.push(args.data);
            return { id: `result-${persistedResults.length}` };
          },
        },
      }),
    },
    { record: async () => undefined },
    undefined,
    {
      profile: async () => ({
        results: ["COMPLETENESS", "VALIDITY"].map((ruleType) => ({
          ruleId: "adapter",
          ruleType,
          ruleName: ruleType,
          severity: "ERROR",
          passed: true,
          checkedCount: 10,
          passedCount: 10,
          failedCount: 0,
          failureRate: 0,
          details: { source: "OPENMETADATA" },
        })),
      }),
    },
  );
  const result = await service.runOpenMetadataQualityValidation(actor, "ds-1");
  assert.equal(result.summary.overallStatus, "FAILED");
  assert.equal(createdRunData.overallStatus, "FAILED");
  assert.equal(persistedResults.length, 2);
});

test("DB-CR-04: testConnection persists SourceValidationRun(runKind=CONNECTION) with sanitized metadata", async () => {
  let persistedRun;
  const source = {
    id: "ds-1",
    organizationId: "org-1",
    name: "Source",
    connectorType: "POSTGRESQL",
    lifecycleState: "DRAFT",
    createdAt: new Date("2026-12-01T00:00:00Z"),
    activatedAt: null,
    disabledAt: null,
    connectionConfig: { host: "db.example.com", port: 5432, database: "analytics", username: "user", ssl: true },
    credentialSecretRef: "vault://secret/not-leaked",
  };
  const service = new DataSourcesService(
    {
      dataSource: {
        findFirst: async () => source,
        updateMany: async () => ({ count: 1 }),
      },
      sourceValidationRun: {
        create: async (args) => {
          persistedRun = args.data;
          return { id: "conn-run-1", ...args.data };
        },
      },
    },
    { record: async () => undefined },
    {
      testConnection: async () => ({
        success: true,
        testedAt: "2026-12-28T12:00:00.000Z",
        latencyMs: 14,
        message: "PostgreSQL connection succeeded.",
        schemaDiscovered: [{ fieldName: "id", physicalDataType: "INTEGER", nullable: false }],
      }),
    },
  );
  const res = await service.testConnection(actor, "ds-1");
  assert.equal(res.connectionTest.success, true);
  assert.equal(persistedRun.runKind, "CONNECTION");
  assert.equal(persistedRun.overallStatus, "PASSED");
  assert.equal(persistedRun.qualityPolicyVersion, "connection-test-v1");
  assert.equal(persistedRun.metadata.latencyMs, 14);
  assert.equal(persistedRun.metadata.schemaDiscoveredCount, 1);
  assert.equal(JSON.stringify(persistedRun).includes("vault://secret"), false);
});

test("DB-CR-04: requestActivation blocks POSTGRESQL/REST without a PASSED CONNECTION run", async () => {
  const source = {
    id: "ds-1",
    organizationId: "org-1",
    name: "Source",
    connectorType: "POSTGRESQL",
    lifecycleState: "TESTING",
    createdAt: new Date("2026-12-01T00:00:00Z"),
    activatedAt: null,
    disabledAt: null,
    connectionConfig: { host: "db.example.com", port: 5432, database: "analytics", username: "user", ssl: true },
    credentialSecretRef: null,
  };
  const service = new DataSourcesService(
    {
      dataSource: { findFirst: async () => source },
      sourceValidationRun: {
        findFirst: async () => ({ overallStatus: "FAILED" }),
      },
    },
    { record: async () => undefined },
  );
  await assert.rejects(
    () => service.requestActivation(actor, "ds-1", {}),
    /PASSED connection test run is required/,
  );
});
