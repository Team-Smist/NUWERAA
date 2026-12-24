import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

import {
  DEFAULT_CSV_CONFIG,
  assertConnectionConfigBoundary,
  validateConnectorConfiguration,
} from "../packages/shared/dist/index.js";

const require = createRequire(import.meta.url);
const { DataSourcesService } = require("../apps/api/dist/data-sources/data-sources.service.js");
const {
  sealDataSourceCredential,
  unsealDataSourceCredential,
  validateCredentialPayload,
} = require("../apps/api/dist/data-sources/data-source-credential.store.js");

const actor = {
  organizationId: "org-1",
  tenantId: "tenant-1",
  actorId: "actor-1",
  role: "SUPER_ADMIN",
  permissionCodes: ["ADMINISTER", "VIEW", "UPDATE", "CREATE"],
  organizationUnitScopeIds: ["ou-1"],
  teamScopeIds: [],
};

function makeSource(overrides = {}) {
  return {
    id: "ds-1",
    organizationId: "org-1",
    name: "Source",
    connectorType: "CSV",
    lifecycleState: "DRAFT",
    connectionConfig: { ...DEFAULT_CSV_CONFIG },
    credentialSecretRef: null,
    createdAt: new Date("2026-12-23T00:00:00.000Z"),
    activatedAt: null,
    disabledAt: null,
    ...overrides,
  };
}

test("connector configuration validation accepts defaults and rejects unsafe or secret-bearing configs", () => {
  assert.deepEqual(validateConnectorConfiguration("CSV", { ...DEFAULT_CSV_CONFIG }), {
    valid: true,
    errors: [],
  });

  assert.equal(validateConnectorConfiguration("UNSUPPORTED", {}).valid, false);
  assert.equal(validateConnectorConfiguration("CSV", { delimiter: ",", quoteChar: ",", hasHeader: true }).valid, false);

  const csvSecret = validateConnectorConfiguration("CSV", { ...DEFAULT_CSV_CONFIG, password: "leak" });
  assert.equal(csvSecret.valid, false);
  assert.match(csvSecret.errors.join(" "), /credentials endpoint/i);
  assert.doesNotMatch(csvSecret.errors.join(" "), /leak/);

  const unknownCsv = validateConnectorConfiguration("CSV", { ...DEFAULT_CSV_CONFIG, filePath: "/tmp/a.csv" });
  assert.equal(unknownCsv.valid, false);
  assert.match(unknownCsv.errors.join(" "), /Unsupported connectionConfig field/);

  for (const endpointUrl of [
    "http://api.example.com/data",
    "https://localhost/data",
    "https://127.0.0.1/data",
    "https://10.1.2.3/data",
    "https://169.254.169.254/latest/meta-data",
    "https://192.168.1.10/data",
    "https://metadata.google.internal/computeMetadata/v1",
    "https://user:pass@api.example.com/data",
    "https://api.example.com/data?apiKey=abc",
    "https://api.example.com/data#token=abc",
  ]) {
    const result = validateConnectorConfiguration("REST", { endpointUrl, method: "GET" });
    assert.equal(result.valid, false, `expected ${endpointUrl} to be rejected`);
  }

  assert.equal(
    validateConnectorConfiguration("REST", {
      endpointUrl: "https://api.example.com/metrics",
      method: "GET",
      rootJsonPath: "data.records",
    }).valid,
    true,
  );

  const restHeaderSecret = validateConnectorConfiguration("REST", {
    endpointUrl: "https://api.example.com/metrics",
    method: "GET",
    headers: { Authorization: "Bearer token" },
  });
  assert.equal(restHeaderSecret.valid, false);
  assert.match(restHeaderSecret.errors.join(" "), /Sensitive header/i);

  const restHeaderCustomKey = validateConnectorConfiguration("REST", {
    endpointUrl: "https://api.example.com/metrics",
    method: "GET",
    headers: { "x-custom-key": "abc" },
  });
  assert.equal(restHeaderCustomKey.valid, false);
  assert.match(restHeaderCustomKey.errors.join(" "), /Sensitive header/);

  const dbLoopback = validateConnectorConfiguration("POSTGRESQL", {
    host: "127.0.0.1",
    port: 5432,
    database: "retail",
    username: "app",
    ssl: true,
  });
  assert.equal(dbLoopback.valid, false);
  assert.match(dbLoopback.errors.join(" "), /loopback/i);

  assert.equal(
    validateConnectorConfiguration("MYSQL", {
      host: "db.example.com",
      port: 3306,
      database: "retail",
      username: "app",
      ssl: true,
    }).valid,
    true,
  );
});

test("connection configuration boundary rejects prototype keys, secret-like fields, oversized and deep payloads", () => {
  assert.equal(assertConnectionConfigBoundary("CSV", { apiKey: "value" }).valid, false);
  assert.equal(assertConnectionConfigBoundary("CSV", { constructor: "value" }).valid, false);
  assert.equal(assertConnectionConfigBoundary("CSV", { delimiter: "x".repeat(17_000) }).valid, false);
  assert.equal(assertConnectionConfigBoundary("CSV", { a: { b: { c: { d: { e: { f: 1 } } } } } }).valid, false);
  assert.equal(assertConnectionConfigBoundary("INVALID", {}).valid, false);
});

test("credential payload validation rejects invalid names/values without echoing secrets", () => {
  assert.deepEqual(validateCredentialPayload({ password: "secret-value" }), { password: "secret-value" });
  for (const payload of [null, [], {}, { "bad name": "value" }, { ["__proto__"]: "value" }, { apiKey: "" }, { apiKey: "   " }, { apiKey: 42 }]) {
    assert.throws(() => validateCredentialPayload(payload), /credential|credentials/i);
  }
  try {
    validateCredentialPayload({ password: 42, token: "do-not-echo-token-value" });
    assert.fail("expected validation failure");
  } catch (err) {
    assert.doesNotMatch(String(err.message), /do-not-echo-token-value/);
  }
});

test("registration validation rejects secret-like fields and SSRF hosts before persistence", async () => {
  let prismaCalls = 0;
  const service = new DataSourcesService({
    dataSource: {
      create: async () => { prismaCalls += 1; return makeSource(); },
      findFirst: async () => makeSource(),
    },
  });

  await assert.rejects(
    () => service.create(actor, {
      name: "Unsafe Source",
      connectorType: "CSV",
      connectionConfig: { ...DEFAULT_CSV_CONFIG, password: "must-not-be-stored" },
    }),
    /credentials endpoint|Secret-like/i,
  );
  await assert.rejects(
    () => service.create(actor, {
      name: "SSRF Source",
      connectorType: "REST",
      connectionConfig: { endpointUrl: "http://127.0.0.1:8080/internal", method: "GET" },
    }),
    /https|loopback/i,
  );
  await assert.rejects(
    () => service.create(actor, {
      name: "Bad Connector",
      connectorType: "ORACLE",
      connectionConfig: {},
    }),
    /connectorType must be a supported/i,
  );
  assert.equal(prismaCalls, 0);
});

test("validateSource transitions valid config to TESTING and unsafe config to FAILED with audit-safe errors", async () => {
  let source = makeSource();
  let updateArgs = null;
  const service = new DataSourcesService({
    dataSource: {
      findFirst: async () => source,
      updateMany: async (args) => {
        updateArgs = args;
        source = { ...source, ...args.data };
        return { count: 1 };
      },
    },
  });

  const passed = await service.validateSource(actor, "ds-1");
  assert.equal(passed.validation.scope, "CONNECTOR_CONFIGURATION");
  assert.equal(passed.validation.outcome, "PASSED");
  assert.equal(passed.validation.errors.length, 0);
  assert.equal(passed.dataSource.lifecycleState, "TESTING");
  assert.deepEqual(updateArgs.where.lifecycleState, { in: ["DRAFT", "TESTING", "FAILED"] });

  source = makeSource({
    connectorType: "REST",
    lifecycleState: "DRAFT",
    connectionConfig: { endpointUrl: "http://127.0.0.1:9000/secret", method: "GET" },
  });
  const failed = await service.validateSource(actor, "ds-1");
  assert.equal(failed.validation.outcome, "FAILED");
  assert.equal(failed.validation.errors.length > 0, true);
  assert.equal(failed.dataSource.lifecycleState, "FAILED");

  source = makeSource({ lifecycleState: "ACTIVE" });
  await assert.rejects(() => service.validateSource(actor, "ds-1"), /Only DRAFT, TESTING, or FAILED/);
  source = makeSource({ lifecycleState: "DISABLED" });
  await assert.rejects(() => service.validateSource(actor, "ds-1"), /Only DRAFT, TESTING, or FAILED/);
});

test("setCredentials encrypts at rest, never returns the secret or reference, and getCredentialStatus is truthful", async () => {
  const previousDir = process.env.NUWERAA_DATA_SOURCE_SECRET_DIR;
  const previousKey = process.env.NUWERAA_DATA_SOURCE_CREDENTIAL_KEY;
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "nuweraa-dscred-"));
  process.env.NUWERAA_DATA_SOURCE_SECRET_DIR = tempDir;
  process.env.NUWERAA_DATA_SOURCE_CREDENTIAL_KEY = "unit-test-credential-key-material-0123456789";
  try {
    let source = makeSource();
    let updateData = null;
    const service = new DataSourcesService({
      dataSource: {
        findFirst: async () => source,
        update: async (args) => {
          updateData = args.data;
          source = { ...source, ...args.data };
          return source;
        },
      },
    });
    const secret = "CredentialSecret#2026";
    const response = await service.setCredentials(actor, "ds-1", {
      credentials: { password: secret },
    });
    assert.deepEqual(response, { dataSourceId: "ds-1", credentialStatus: "CONFIGURED" });
    assert.doesNotMatch(JSON.stringify(response), /CredentialSecret|dscred:/);
    assert.match(updateData.credentialSecretRef, /^dscred:v1:[0-9a-f-]{36}$/);
    assert.doesNotMatch(JSON.stringify(updateData), /CredentialSecret/);

    const files = fs.readdirSync(tempDir);
    assert.equal(files.length, 1);
    const storedEnvelope = fs.readFileSync(path.join(tempDir, files[0]), "utf8");
    assert.doesNotMatch(storedEnvelope, /CredentialSecret/);
    assert.equal(
      (fs.statSync(path.join(tempDir, files[0])).mode & 0o777).toString(8),
      "600",
    );

    const unsealed = await unsealDataSourceCredential(updateData.credentialSecretRef, {
      sourceId: "ds-1",
      organizationId: "org-1",
    });
    assert.deepEqual(unsealed, { password: secret });
    await assert.rejects(
      () => unsealDataSourceCredential(updateData.credentialSecretRef, {
        sourceId: "ds-1",
        organizationId: "org-2",
      }),
    );

    const statusResponse = await service.getCredentialStatus(actor, "ds-1");
    assert.deepEqual(statusResponse, { dataSourceId: "ds-1", credentialStatus: "CONFIGURED" });
    assert.doesNotMatch(JSON.stringify(statusResponse), /dscred:/);

    source = makeSource({ credentialSecretRef: null });
    const notConfigured = await service.getCredentialStatus(actor, "ds-1");
    assert.deepEqual(notConfigured, { dataSourceId: "ds-1", credentialStatus: "NOT_CONFIGURED" });

    await assert.rejects(
      () => service.setCredentials(actor, "ds-1", { credentials: { password: "x" }, extra: true }),
      /only the credentials field/,
    );
    await assert.rejects(
      () => service.setCredentials(actor, "ds-1", { credentials: { password: "x" }, credentialSecretRef: "ref" }),
      /credentialSecretRef cannot be supplied/,
    );
    await assert.rejects(
      () => service.setCredentials(actor, "ds-1", { credentials: { "bad name": "x" } }),
      /invalid credential name/,
    );
    source = makeSource({ lifecycleState: "DISABLED" });
    await assert.rejects(
      () => service.setCredentials(actor, "ds-1", { credentials: { password: "x" } }),
      /cannot be updated for a DISABLED/,
    );
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
    if (previousDir === undefined) delete process.env.NUWERAA_DATA_SOURCE_SECRET_DIR;
    else process.env.NUWERAA_DATA_SOURCE_SECRET_DIR = previousDir;
    if (previousKey === undefined) delete process.env.NUWERAA_DATA_SOURCE_CREDENTIAL_KEY;
    else process.env.NUWERAA_DATA_SOURCE_CREDENTIAL_KEY = previousKey;
  }
});

test("direct credential store seals with an opaque reference and rejects invalid references", async () => {
  const previousDir = process.env.NUWERAA_DATA_SOURCE_SECRET_DIR;
  const previousKey = process.env.NUWERAA_DATA_SOURCE_CREDENTIAL_KEY;
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "nuweraa-dscred-direct-"));
  process.env.NUWERAA_DATA_SOURCE_SECRET_DIR = tempDir;
  process.env.NUWERAA_DATA_SOURCE_CREDENTIAL_KEY = "unit-test-credential-key-material-0123456789";
  try {
    const ref = await sealDataSourceCredential({
      sourceId: "ds-1",
      organizationId: "org-1",
      credentials: { token: "value-123" },
    });
    assert.match(ref, /^dscred:v1:/);
    const unsealed = await unsealDataSourceCredential(ref, { sourceId: "ds-1", organizationId: "org-1" });
    assert.deepEqual(unsealed, { token: "value-123" });
    await assert.rejects(() => unsealDataSourceCredential("not-a-ref", { sourceId: "ds-1", organizationId: "org-1" }));
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
    if (previousDir === undefined) delete process.env.NUWERAA_DATA_SOURCE_SECRET_DIR;
    else process.env.NUWERAA_DATA_SOURCE_SECRET_DIR = previousDir;
    if (previousKey === undefined) delete process.env.NUWERAA_DATA_SOURCE_CREDENTIAL_KEY;
    else process.env.NUWERAA_DATA_SOURCE_CREDENTIAL_KEY = previousKey;
  }
});

test("update blocks connectionConfig changes for ACTIVE and DISABLED sources", async () => {
  for (const lifecycleState of ["ACTIVE", "DISABLED"]) {
    let updateCalled = false;
    const service = new DataSourcesService({
      dataSource: {
        findFirst: async () => makeSource({ lifecycleState }),
        update: async () => { updateCalled = true; return makeSource({ lifecycleState }); },
      },
    });
    await assert.rejects(
      () => service.update(actor, "ds-1", { connectionConfig: { ...DEFAULT_CSV_CONFIG } }),
      /cannot be changed while a source is ACTIVE or DISABLED/,
    );
    assert.equal(updateCalled, false);
  }
});

test("listActivationRequests returns safe summary fields only", async () => {
  const service = new DataSourcesService({
    dataSource: { findFirst: async () => makeSource({ lifecycleState: "TESTING" }) },
    dataSourceActivationRequest: {
      findMany: async () => [
        {
          id: "req-1",
          dataSourceId: "ds-1",
          requestedByUserId: "actor-1",
          validationRunId: null,
          status: "PENDING",
          requestedAt: new Date("2026-12-23T10:00:00.000Z"),
          reviewedAt: null,
          requestNote: "Please review",
          reviewNote: null,
        },
      ],
    },
  });
  const result = await service.listActivationRequests(actor, "ds-1");
  assert.deepEqual(result, [
    {
      id: "req-1",
      dataSourceId: "ds-1",
      validationRunId: null,
      status: "PENDING",
      requestedAt: "2026-12-23T10:00:00.000Z",
      reviewedAt: null,
      requestNote: "Please review",
      reviewNote: null,
    },
  ]);
  assert.equal("requestedByUserId" in result[0], false);
});

test("credential store requires NUWERAA_DATA_SOURCE_CREDENTIAL_KEY in production", async () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousKey = process.env.NUWERAA_DATA_SOURCE_CREDENTIAL_KEY;
  const previousSecretDir = process.env.NUWERAA_DATA_SOURCE_SECRET_DIR;
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "nuweraa-dscred-"));
  process.env.NODE_ENV = "production";
  process.env.NUWERAA_DATA_SOURCE_SECRET_DIR = tempDir;
  delete process.env.NUWERAA_DATA_SOURCE_CREDENTIAL_KEY;
  try {
    await assert.rejects(
      () => sealDataSourceCredential({
        sourceId: "ds-1",
        organizationId: "org-1",
        credentials: { password: "x" },
      }),
      /Fatal: NUWERAA_DATA_SOURCE_CREDENTIAL_KEY is required in production./,
    );
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previousNodeEnv;
    if (previousKey === undefined) delete process.env.NUWERAA_DATA_SOURCE_CREDENTIAL_KEY; else process.env.NUWERAA_DATA_SOURCE_CREDENTIAL_KEY = previousKey;
    if (previousSecretDir === undefined) delete process.env.NUWERAA_DATA_SOURCE_SECRET_DIR; else process.env.NUWERAA_DATA_SOURCE_SECRET_DIR = previousSecretDir;
  }
});

test("out-of-scope actor cannot read, create, or update data sources", async () => {
  const service = new DataSourcesService({
    dataSource: {
      findFirst: async () => makeSource(),
      create: async (args) => ({ ...makeSource(), ...args.data }),
      update: async (args) => ({ ...makeSource(), ...args.data }),
    },
  });
  const unauthorized = {
    organizationId: "org-1",
    tenantId: "tenant-1",
    actorId: "actor-2",
    role: "MEMBER",
    permissionCodes: [],
    organizationUnitScopeIds: ["ou-1"],
    teamScopeIds: [],
  };
  await assert.rejects(() => service.get(unauthorized, "ds-1"), /Missing required permission: VIEW/);
  await assert.rejects(
    () => service.create(unauthorized, { name: "New", connectorType: "CSV", connectionConfig: { ...DEFAULT_CSV_CONFIG } }),
    /Source management requires a resolved Admin or Super Admin permission/,
  );
  await assert.rejects(() => service.update(unauthorized, "ds-1", { name: "New" }), /Source management requires/);
});
