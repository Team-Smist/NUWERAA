import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import type { ResolvedCustomerActorContext } from "@nuweraa/shared";
import { ImportBatchesService } from "./import-batches.service";

const adminActor: ResolvedCustomerActorContext = {
  actorId: "00000000-0000-4000-8000-000000000301",
  domain: "CUSTOMER",
  tenantId: "00000000-0000-4000-8000-000000000010",
  organizationId: "00000000-0000-4000-8000-000000000020",
  role: "ADMIN",
  permissionCodes: ["VIEW", "CREATE", "UPDATE", "ADMINISTER"],
  organizationUnitScopeIds: ["ou-1"],
  teamScopeIds: [],
  mfaVerified: true,
  tenantLifecycleState: "ACTIVE",
};

const memberActor: ResolvedCustomerActorContext = {
  ...adminActor,
  actorId: "00000000-0000-4000-8000-000000000302",
  role: "MEMBER",
  permissionCodes: ["VIEW"],
};

function makePrisma(options?: { readonly sourceExists?: boolean; readonly grantExists?: boolean }) {
  const sourceExists = options?.sourceExists ?? true;
  const grantExists = options?.grantExists ?? true;
  const storedRuns: any[] = [];
  const validationRuns: any[] = [];

  const tx = {
    ingestionRun: {
      create: jest.fn(async ({ data }: { data: any }) => {
        const record = { id: `run-${storedRuns.length + 1}`, ...data };
        storedRuns.push(record);
        return record;
      }),
    },
    sourceValidationRun: {
      create: jest.fn(async ({ data }: { data: any }) => {
        const record = { id: `val-${validationRuns.length + 1}`, ...data };
        validationRuns.push(record);
        return record;
      }),
    },
  };

  return {
    storedRuns,
    validationRuns,
    dataSource: {
      findFirst: jest.fn(async ({ where }: { where: any }) =>
        sourceExists && where.id === "ds-1" && where.organizationId === adminActor.organizationId
          ? { id: "ds-1" }
          : null,
      ),
    },
    dataSourceAccessGrant: {
      findFirst: jest.fn(async () => (grantExists ? { id: "grant-1" } : null)),
    },
    ingestionRun: {
      findMany: jest.fn(async ({ where }: { where: any }) =>
        storedRuns.filter(
          (r) =>
            r.dataSourceId === where.dataSourceId &&
            where.dataSourceByDataSourceId?.organizationId === adminActor.organizationId,
        ),
      ),
      findFirst: jest.fn(async ({ where }: { where: any }) =>
        storedRuns.find(
          (r) =>
            r.id === where.id &&
            r.dataSourceId === where.dataSourceId &&
            where.dataSourceByDataSourceId?.organizationId === adminActor.organizationId,
        ) ?? null,
      ),
    },
    $transaction: jest.fn(async (fn: (client: any) => Promise<any>) => fn(tx)),
  };
}

describe("ImportBatchesService (Demo 07)", () => {
  it("persists IngestionRun, SourceValidationRun, and non-PII AuditEvent on valid CSV upload", async () => {
    const prisma = makePrisma();
    const audit = { record: jest.fn(async () => undefined) };
    const service = new ImportBatchesService(prisma as any, audit as any);

    const result = await service.createImportBatch(adminActor, "ds-1", {
      descriptor: { fileName: "sales.csv", size: 28, mimeType: "text/csv" },
      content: "id,revenue\n1,100.50\n2,200.00\n",
      qualityContract: { requiredColumns: ["id", "revenue"], duplicateKeyColumn: "id" },
    });

    expect(result.status).toBe("ACCEPTED");
    expect(result.quality.totalRows).toBe(2);
    expect(result.quality.acceptedRows).toBe(2);
    expect(result.quality.rejectedRows).toBe(0);
    expect(prisma.storedRuns).toHaveLength(1);
    expect(prisma.storedRuns[0].runMode).toBe("MANUAL");
    expect(prisma.storedRuns[0].status).toBe("SUCCEEDED");
    expect(prisma.validationRuns).toHaveLength(1);
    expect(prisma.validationRuns[0].overallStatus).toBe("PASSED");
    expect(prisma.validationRuns[0].qualityPolicyVersion).toBe("d-051-v1");
    expect(audit.record).toHaveBeenCalledTimes(1);
    const auditPayload = (audit.record.mock.calls[0] as any)[0];
    expect(auditPayload.action).toBe("DATA_SOURCE_UPLOAD_ACCEPTED");
    expect(JSON.stringify(auditPayload)).not.toContain("100.50");
  });

  it("marks IngestionRun FAILED and SourceValidationRun FAILED on quality violations", async () => {
    const prisma = makePrisma();
    const audit = { record: jest.fn(async () => undefined) };
    const service = new ImportBatchesService(prisma as any, audit as any);

    const result = await service.createImportBatch(adminActor, "ds-1", {
      descriptor: { fileName: "bad.csv", size: 24, mimeType: "text/csv" },
      content: "id,revenue\n1,100\n1,200\n",
      qualityContract: { requiredColumns: ["id", "revenue"], duplicateKeyColumn: "id" },
    });

    expect(result.status).toBe("REJECTED");
    expect(result.quality.duplicateKeys).toBe(1);
    expect(prisma.storedRuns[0].status).toBe("FAILED");
    expect(prisma.storedRuns[0].failureCode).toBe("QUALITY_VALIDATION_FAILED");
    expect(prisma.validationRuns[0].overallStatus).toBe("FAILED");
  });

  it("rejects unauthorized actors, missing grants, and invalid descriptors", async () => {
    const prisma = makePrisma();
    const service = new ImportBatchesService(prisma as any);

    await expect(
      service.createImportBatch(memberActor, "ds-1", {
        descriptor: { fileName: "a.csv", size: 10, mimeType: "text/csv" },
        content: "id\n1\n",
      }),
    ).rejects.toThrow(ForbiddenException);

    const noGrantService = new ImportBatchesService(makePrisma({ grantExists: false }) as any);
    await expect(
      noGrantService.createImportBatch(adminActor, "ds-1", {
        descriptor: { fileName: "a.csv", size: 10, mimeType: "text/csv" },
        content: "id\n1\n",
      }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.createImportBatch(adminActor, "ds-1", {
        descriptor: { fileName: "../evil.csv", size: 10, mimeType: "text/csv" },
        content: "id\n1\n",
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it("enforces organizationId scoping and returns 404 for cross-tenant or missing batches", async () => {
    const prisma = makePrisma();
    const service = new ImportBatchesService(prisma as any);
    const created = await service.createImportBatch(adminActor, "ds-1", {
      descriptor: { fileName: "a.csv", size: 10, mimeType: "text/csv" },
      content: "id\n1\n",
    });

    const otherOrgActor: ResolvedCustomerActorContext = {
      ...adminActor,
      organizationId: "00000000-0000-4000-8000-000000000099",
    };
    await expect(service.listImportBatches(otherOrgActor, "ds-1")).rejects.toThrow(NotFoundException);
    await expect(service.getImportBatch(otherOrgActor, "ds-1", created.id)).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.getImportBatch(adminActor, "ds-1", "missing-id")).rejects.toThrow(
      NotFoundException,
    );

    const list = await service.listImportBatches(adminActor, "ds-1");
    expect(list).toHaveLength(1);
    expect(list[0]?.id).toBe(created.id);
  });
});
