import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const shared = require("../packages/shared/dist/index.js");
const { ImportBatchesService } = require("../apps/api/dist/data-sources/import-batches.service.js");

const {
  validateUploadDescriptor,
  parseUploadContent,
  validateImportQuality,
} = shared;

const adminActor = {
  organizationId: "org-1",
  tenantId: "tenant-1",
  actorId: "actor-1",
  role: "SUPER_ADMIN",
  permissionCodes: ["ADMINISTER", "VIEW", "UPDATE", "CREATE"],
  organizationUnitScopeIds: ["ou-1"],
  teamScopeIds: [],
};

const memberActor = {
  organizationId: "org-1",
  tenantId: "tenant-1",
  actorId: "actor-2",
  role: "MEMBER",
  permissionCodes: [],
  organizationUnitScopeIds: ["ou-1"],
  teamScopeIds: [],
};

function makePrisma(runs = []) {
  const sources = [{ id: "ds-1", organizationId: "org-1" }];
  const storedRuns = [...runs];
  const validationRuns = [];

  const txClient = {
    ingestionRun: {
      create: async ({ data }) => {
        const record = {
          id: `run-${storedRuns.length + 1}`,
          ...data,
        };
        storedRuns.push(record);
        return record;
      },
    },
    sourceValidationRun: {
      create: async ({ data }) => {
        const record = {
          id: `val-${validationRuns.length + 1}`,
          ...data,
        };
        validationRuns.push(record);
        return record;
      },
    },
  };

  return {
    _storedRuns: storedRuns,
    _validationRuns: validationRuns,
    dataSource: {
      findFirst: async ({ where }) =>
        sources.find((s) => s.id === where.id && s.organizationId === where.organizationId) ?? null,
    },
    dataSourceAccessGrant: {
      findFirst: async () => ({ id: "grant-1" }),
    },
    ingestionRun: {
      findMany: async ({ where }) =>
        storedRuns.filter(
          (r) =>
            r.dataSourceId === where.dataSourceId &&
            sources.some((s) => s.id === r.dataSourceId && s.organizationId === where.dataSourceByDataSourceId?.organizationId),
        ),
      findFirst: async ({ where }) =>
        storedRuns.find(
          (r) =>
            r.id === where.id &&
            r.dataSourceId === where.dataSourceId &&
            sources.some((s) => s.id === r.dataSourceId && s.organizationId === where.dataSourceByDataSourceId?.organizationId),
        ) ?? null,
    },
    $transaction: async (fn) => fn(txClient),
  };
}

function makeAudit() {
  const events = [];
  return {
    events,
    record: async (event) => {
      events.push(event);
    },
  };
}

test("validateUploadDescriptor rejects oversized files, unsupported MIME types and path traversal", () => {
  assert.equal(validateUploadDescriptor({ fileName: "data.csv", size: 1, mimeType: "text/csv" }).valid, true);
  assert.equal(validateUploadDescriptor({ fileName: "data.csv", size: 11 * 1024 * 1024, mimeType: "text/csv" }).valid, false);
  assert.equal(validateUploadDescriptor({ fileName: "data.csv", size: 1, mimeType: "text/plain" }).valid, false);
  assert.equal(validateUploadDescriptor({ fileName: "../evil.csv", size: 1, mimeType: "text/csv" }).valid, false);
  assert.equal(validateUploadDescriptor({ fileName: "a/b.csv", size: 1, mimeType: "text/csv" }).valid, false);
});

test("parseUploadContent parses valid CSV and rejects malformed CSV", () => {
  const ok = parseUploadContent("id,value\n1,10\n2,20");
  assert.equal(ok.ok, true);
  assert.equal(ok.rows.length, 2);
  const bad = parseUploadContent('id,value\n1,"unclosed');
  assert.equal(bad.ok, false);
  assert.ok(bad.error.length > 0);
});

test("validateImportQuality flags missing required columns and duplicate keys", () => {
  const rows = [
    { id: "1", value: 10 },
    { id: "1", value: 20 },
    { value: 30 },
  ];
  const result = validateImportQuality(rows, { requiredColumns: ["id"], duplicateKeyColumn: "id" });
  assert.equal(result.totalRows, 3);
  assert.equal(result.acceptedRows, 1);
  assert.equal(result.rejectedRows, 2);
  assert.equal(result.duplicateKeys, 1);
  assert.equal(result.issues.length, 2);
});

test("ImportBatchesService.createImportBatch rejects unauthorized actors", async () => {
  const service = new ImportBatchesService(makePrisma(), makeAudit());
  await assert.rejects(
    () => service.createImportBatch(memberActor, "ds-1", {
      descriptor: { fileName: "data.csv", size: 10, mimeType: "text/csv" },
      content: "id\n1\n",
      qualityContract: { requiredColumns: ["id"] },
    }),
    /Source management requires a resolved Admin or Super Admin permission/,
  );
});

test("ImportBatchesService.createImportBatch rejects invalid descriptors and malformed content", async () => {
  const service = new ImportBatchesService(makePrisma(), makeAudit());
  await assert.rejects(
    () => service.createImportBatch(adminActor, "ds-1", {
      descriptor: { fileName: "data.csv", size: 1, mimeType: "text/plain" },
      content: "id\n1\n",
      qualityContract: { requiredColumns: ["id"] },
    }),
    /Unsupported upload MIME type/,
  );
  await assert.rejects(
    () => service.createImportBatch(adminActor, "ds-1", {
      descriptor: { fileName: "data.csv", size: 10, mimeType: "text/csv" },
      content: 'id,value\n1,"unclosed',
      qualityContract: { requiredColumns: ["id"] },
    }),
    /CsvParseError|Unclosed|Expected/,
  );
});

test("ImportBatchesService.createImportBatch accepts a clean CSV upload and persists IngestionRun + SourceValidationRun + AuditEvent", async () => {
  const prisma = makePrisma();
  const audit = makeAudit();
  const service = new ImportBatchesService(prisma, audit);
  const response = await service.createImportBatch(adminActor, "ds-1", {
    descriptor: { fileName: "data.csv", size: 20, mimeType: "text/csv" },
    content: "id,value\n1,secret-row-10\n2,secret-row-20\n",
    qualityContract: { requiredColumns: ["id"] },
  });
  assert.equal(response.status, "ACCEPTED");
  assert.equal(response.quality.totalRows, 2);
  assert.equal(response.quality.acceptedRows, 2);
  assert.equal(response.quality.rejectedRows, 0);
  assert.equal(prisma._storedRuns.length, 1);
  assert.equal(prisma._storedRuns[0].runMode, "MANUAL");
  assert.equal(prisma._storedRuns[0].status, "SUCCEEDED");
  assert.equal(prisma._validationRuns.length, 1);
  assert.equal(prisma._validationRuns[0].overallStatus, "PASSED");
  assert.equal(prisma._validationRuns[0].qualityPolicyVersion, "d-051-v1");
  assert.equal(audit.events.length, 1);
  assert.equal(audit.events[0].action, "DATA_SOURCE_UPLOAD_ACCEPTED");
  assert.equal(JSON.stringify(audit.events[0]).includes("secret-row-10"), false);
});

test("ImportBatchesService.createImportBatch rejects a batch with quality issues", async () => {
  const prisma = makePrisma();
  const audit = makeAudit();
  const service = new ImportBatchesService(prisma, audit);
  const response = await service.createImportBatch(adminActor, "ds-1", {
    descriptor: { fileName: "data.csv", size: 20, mimeType: "text/csv" },
    content: "id,value\n,10\n",
    qualityContract: { requiredColumns: ["id"] },
  });
  assert.equal(response.status, "REJECTED");
  assert.equal(response.quality.rejectedRows, 1);
  assert.equal(prisma._storedRuns[0].status, "FAILED");
  assert.equal(prisma._storedRuns[0].failureCode, "QUALITY_VALIDATION_FAILED");
  assert.equal(prisma._validationRuns[0].overallStatus, "FAILED");
  assert.equal(audit.events[0].action, "DATA_SOURCE_UPLOAD_REJECTED");
});

test("ImportBatchesService.listImportBatches and getImportBatch are tenant scoped", async () => {
  const batch = {
    id: "import-batch-1",
    dataSourceId: "ds-1",
    status: "SUCCEEDED",
    recordsRead: BigInt(2),
    recordsAccepted: BigInt(2),
    recordsRejected: BigInt(0),
    failureCode: null,
    startedAt: new Date("2026-12-24T00:00:00.000Z"),
  };
  const service = new ImportBatchesService(makePrisma([batch]), makeAudit());
  const crossTenant = { ...adminActor, organizationId: "org-2" };
  await assert.rejects(() => service.listImportBatches(crossTenant, "ds-1"), /Data source not found/);
  await assert.rejects(() => service.getImportBatch(crossTenant, "ds-1", "import-batch-1"), /Data source not found/);

  const list = await service.listImportBatches(adminActor, "ds-1");
  assert.equal(list.length, 1);
  assert.equal(list[0].id, "import-batch-1");

  const own = await service.getImportBatch(adminActor, "ds-1", "import-batch-1");
  assert.equal(own.id, "import-batch-1");
  const quality = await service.getImportBatchQuality(adminActor, "ds-1", "import-batch-1");
  assert.equal(quality.totalRows, 2);
  assert.equal(quality.issues.length, 0);
});
