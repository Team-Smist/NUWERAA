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

function makePrisma(batch) {
  return {
    importBatch: {
      create: async ({ data }) => data,
      findFirst: async ({ where }) => (where.id === batch.id && where.organizationId === batch.organizationId ? batch : null),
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
  const service = new ImportBatchesService(makePrisma(null));
  await assert.rejects(
    () => service.createImportBatch(memberActor, {
      sourceId: "ds-1",
      descriptor: { fileName: "data.csv", size: 10, mimeType: "text/csv" },
      content: "id\n1\n",
      qualityContract: { requiredColumns: ["id"] },
    }),
    /Source management requires a resolved Admin or Super Admin permission/,
  );
});

test("ImportBatchesService.createImportBatch rejects invalid descriptors and malformed content", async () => {
  const service = new ImportBatchesService(makePrisma(null));
  await assert.rejects(
    () => service.createImportBatch(adminActor, {
      sourceId: "ds-1",
      descriptor: { fileName: "data.csv", size: 1, mimeType: "text/plain" },
      content: "id\n1\n",
      qualityContract: { requiredColumns: ["id"] },
    }),
    /Unsupported upload MIME type/,
  );
  await assert.rejects(
    () => service.createImportBatch(adminActor, {
      sourceId: "ds-1",
      descriptor: { fileName: "data.csv", size: 10, mimeType: "text/csv" },
      content: 'id,value\n1,"unclosed',
      qualityContract: { requiredColumns: ["id"] },
    }),
    /CsvParseError|Unclosed|Expected/,
  );
});

test("ImportBatchesService.createImportBatch accepts a clean CSV upload and stores the batch", async () => {
  const service = new ImportBatchesService(makePrisma(null));
  const response = await service.createImportBatch(adminActor, {
    sourceId: "ds-1",
    descriptor: { fileName: "data.csv", size: 20, mimeType: "text/csv" },
    content: "id,value\n1,10\n2,20\n",
    qualityContract: { requiredColumns: ["id"] },
  });
  assert.equal(response.status, "ACCEPTED");
  assert.equal(response.quality.totalRows, 2);
  assert.equal(response.quality.acceptedRows, 2);
  assert.equal(response.quality.rejectedRows, 0);
});

test("ImportBatchesService.createImportBatch rejects a batch with quality issues", async () => {
  const service = new ImportBatchesService(makePrisma(null));
  const response = await service.createImportBatch(adminActor, {
    sourceId: "ds-1",
    descriptor: { fileName: "data.csv", size: 20, mimeType: "text/csv" },
    content: "id,value\n,10\n",
    qualityContract: { requiredColumns: ["id"] },
  });
  assert.equal(response.status, "REJECTED");
  assert.equal(response.quality.rejectedRows, 1);
});

test("ImportBatchesService.getImportBatch is tenant scoped", async () => {
  const batch = {
    id: "import-batch-1",
    organizationId: "org-1",
    sourceId: "actor-1",
    fileName: "data.csv",
    fileSize: 20,
    mimeType: "text/csv",
    status: "ACCEPTED",
    createdAt: "2026-12-24T00:00:00.000Z",
    quality: {
      totalRows: 2,
      acceptedRows: 2,
      rejectedRows: 0,
      duplicateKeys: 0,
      issues: [],
    },
  };
  const service = new ImportBatchesService(makePrisma(batch));
  const crossTenant = { ...adminActor, organizationId: "org-2" };
  await assert.rejects(() => service.getImportBatch(crossTenant, "import-batch-1"), /Import batch not found/);
  const own = await service.getImportBatch(adminActor, "import-batch-1");
  assert.equal(own.id, "import-batch-1");
  const quality = await service.getImportBatchQuality(adminActor, "import-batch-1");
  assert.equal(quality.totalRows, 2);
  assert.equal(quality.issues.length, 0);
});
