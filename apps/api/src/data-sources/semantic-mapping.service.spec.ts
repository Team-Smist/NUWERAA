import * as fs from "node:fs";
import * as path from "node:path";
import { NotFoundException } from "@nestjs/common";
import type { ResolvedCustomerActorContext, SemanticVariableValueBatch } from "@nuweraa/shared";
import { resolveM02SemanticBatchesToKpiInputs } from "../kpi/kpi-contracts.adapter";
import { DataSourcesService } from "./data-sources.service";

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

function makeInMemoryPrisma() {
  const sources = [
    {
      id: "ds-retail-1",
      organizationId: adminActor.organizationId,
      name: "D-051 POS CSV",
      connectorType: "CSV",
      lifecycleState: "ACTIVE",
      connectionConfig: {},
      createdAt: new Date("2026-12-01T00:00:00.000Z"),
      activatedAt: new Date("2026-12-01T00:00:00.000Z"),
      disabledAt: null,
    },
  ];
  const physicalFields: any[] = [];
  const semanticVariables: any[] = [];
  const fieldMappings: any[] = [];
  const qualityRules: any[] = [];
  const ingestionRuns: any[] = [];
  const validationRuns: any[] = [];
  const validationResults: any[] = [];

  const hydrateMapping = (m: any) => ({
    ...m,
    physicalFieldByPhysicalFieldId: physicalFields.find((f) => f.id === m.physicalFieldId),
    semanticVariableBySemanticVariableId: semanticVariables.find((v) => v.id === m.semanticVariableId),
  });

  const client: any = {
    physicalFields,
    semanticVariables,
    fieldMappings,
    ingestionRuns,
    validationRuns,
    validationResults,
    dataSource: {
      findFirst: jest.fn(async ({ where }: any) =>
        sources.find((s) => s.id === where.id && s.organizationId === where.organizationId) ?? null,
      ),
    },
    dataSourceAccessGrant: {
      findFirst: jest.fn(async () => ({ id: "grant-1" })),
    },
    physicalField: {
      findFirst: jest.fn(async ({ where }: any) => {
        const matches = physicalFields
          .filter((f) => f.dataSourceId === where.dataSourceId && (!where.fieldName || f.fieldName === where.fieldName))
          .sort((a, b) => b.schemaVersion - a.schemaVersion);
        return matches[0] ?? null;
      }),
      findMany: jest.fn(async ({ where }: any) =>
        physicalFields.filter((f) => f.dataSourceId === where.dataSourceId),
      ),
      create: jest.fn(async ({ data }: any) => {
        const row = { id: `pf-${physicalFields.length + 1}`, ...data };
        physicalFields.push(row);
        return row;
      }),
    },
    semanticVariable: {
      findFirst: jest.fn(async ({ where }: any) =>
        semanticVariables.find((v) => v.organizationId === where.organizationId && v.code === where.code) ?? null,
      ),
      findMany: jest.fn(async ({ where }: any) =>
        semanticVariables.filter((v) => v.organizationId === where.organizationId),
      ),
      create: jest.fn(async ({ data }: any) => {
        const row = { id: `sv-${semanticVariables.length + 1}`, ...data };
        semanticVariables.push(row);
        return row;
      }),
    },
    fieldMapping: {
      findFirst: jest.fn(async ({ where }: any) => {
        let matches = fieldMappings.map(hydrateMapping);
        if (where.id) matches = matches.filter((m) => m.id === where.id);
        if (where.physicalFieldByPhysicalFieldId?.dataSourceId) {
          matches = matches.filter(
            (m) => m.physicalFieldByPhysicalFieldId?.dataSourceId === where.physicalFieldByPhysicalFieldId.dataSourceId,
          );
        }
        matches.sort((a, b) => b.version - a.version);
        return matches[0] ?? null;
      }),
      findMany: jest.fn(async ({ where }: any) => {
        let matches = fieldMappings.map(hydrateMapping);
        if (where.id?.not) matches = matches.filter((m) => m.id !== where.id.not);
        if (where.mappingStatus) matches = matches.filter((m) => m.mappingStatus === where.mappingStatus);
        if (where.physicalFieldByPhysicalFieldId?.dataSourceId) {
          matches = matches.filter(
            (m) => m.physicalFieldByPhysicalFieldId?.dataSourceId === where.physicalFieldByPhysicalFieldId.dataSourceId,
          );
        }
        if (where.physicalFieldId?.not) matches = matches.filter((m) => m.physicalFieldId !== where.physicalFieldId.not);
        if (where.semanticVariableId?.not) {
          matches = matches.filter((m) => m.semanticVariableId !== where.semanticVariableId.not);
        }
        return matches;
      }),
      create: jest.fn(async ({ data }: any) => {
        const row = { id: `fm-${fieldMappings.length + 1}`, effectiveTo: null, ...data };
        fieldMappings.push(row);
        return hydrateMapping(row);
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const m of fieldMappings) {
          const hm = hydrateMapping(m);
          if (where.id?.not && m.id === where.id.not) continue;
          if (where.mappingStatus && m.mappingStatus !== where.mappingStatus) continue;
          if (
            where.physicalFieldByPhysicalFieldId?.dataSourceId &&
            hm.physicalFieldByPhysicalFieldId?.dataSourceId !== where.physicalFieldByPhysicalFieldId.dataSourceId
          ) {
            continue;
          }
          if (
            where.OR &&
            !where.OR.some(
              (cond: any) =>
                (cond.physicalFieldId && m.physicalFieldId === cond.physicalFieldId) ||
                (cond.semanticVariableId && m.semanticVariableId === cond.semanticVariableId),
            )
          ) {
            continue;
          }
          Object.assign(m, data);
          count += 1;
        }
        return { count };
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const m = fieldMappings.find((row) => row.id === where.id);
        Object.assign(m, data);
        return hydrateMapping(m);
      }),
    },
    dataQualityRule: {
      findFirst: jest.fn(async ({ where }: any) =>
        qualityRules.find((r) => r.dataSourceId === where.dataSourceId && r.status === where.status) ?? null,
      ),
      create: jest.fn(async ({ data }: any) => {
        const row = { id: `dqr-${qualityRules.length + 1}`, ...data };
        qualityRules.push(row);
        return row;
      }),
    },
    ingestionRun: {
      create: jest.fn(async ({ data }: any) => {
        const row = { id: `ing-${ingestionRuns.length + 1}`, ...data };
        ingestionRuns.push(row);
        return row;
      }),
    },
    sourceValidationRun: {
      create: jest.fn(async ({ data }: any) => {
        const row = { id: `svr-${validationRuns.length + 1}`, ...data };
        validationRuns.push(row);
        return row;
      }),
    },
    sourceValidationResult: {
      create: jest.fn(async ({ data }: any) => {
        const row = { id: `svres-${validationResults.length + 1}`, ...data };
        validationResults.push(row);
        return row;
      }),
    },
    $transaction: jest.fn(async (fn: (tx: any) => Promise<any>) => fn(client)),
  };

  return client;
}

describe("Demo 08 Semantic Field Mapping & D-05 KPI Integration", () => {
  it("discovers D-051 fields, creates semantic variables, drafts/approves/supersedes mappings, and ingests KPI-compatible SemanticVariableValueBatch", async () => {
    const prisma = makeInMemoryPrisma();
    const audit = { record: jest.fn(async () => undefined) };
    const service = new DataSourcesService(prisma, audit as any);

    const csvPath = path.resolve(__dirname, "../../../../tests/fixtures/data-sources/retail-d051-pos-sales.csv");
    const csvContent = fs.readFileSync(csvPath, "utf8");

    const discovered = await service.discoverPhysicalFields(adminActor, "ds-retail-1", { csvContent });
    expect(discovered).toHaveLength(5);
    expect(discovered.find((f) => f.fieldName === "gross_sales_lkr")?.physicalDataType).toBe("NUMBER");

    const semSales = await service.createSemanticVariable(adminActor, {
      code: "GROSS_SALES_LKR",
      name: "Gross Sales (LKR)",
      dataType: "DECIMAL",
    });
    const semTx = await service.createSemanticVariable(adminActor, {
      code: "TRANSACTION_COUNT",
      name: "Transaction Count",
      dataType: "INTEGER",
    });

    const draftV1 = await service.createFieldMapping(adminActor, "ds-retail-1", {
      physicalFieldName: "gross_sales_lkr",
      semanticVariableCode: semSales.code,
    });
    expect(draftV1.mappingStatus).toBe("DRAFT");
    const activeV1 = await service.approveFieldMapping(adminActor, "ds-retail-1", draftV1.id);
    expect(activeV1.mappingStatus).toBe("ACTIVE");

    const draftV2 = await service.createFieldMapping(adminActor, "ds-retail-1", {
      physicalFieldName: "gross_sales_lkr",
      semanticVariableCode: semSales.code,
      transformation: { multiplier: 1 },
    });
    const activeV2 = await service.approveFieldMapping(adminActor, "ds-retail-1", draftV2.id);
    expect(activeV2.mappingStatus).toBe("ACTIVE");

    const allMappings = await service.listFieldMappings(adminActor, "ds-retail-1");
    expect(allMappings.find((m) => m.id === draftV1.id)?.mappingStatus).toBe("SUPERSEDED");

    const draftTx = await service.createFieldMapping(adminActor, "ds-retail-1", {
      physicalFieldName: "transaction_count",
      semanticVariableCode: semTx.code,
    });
    await service.approveFieldMapping(adminActor, "ds-retail-1", draftTx.id);

    const ingested = await service.ingestCsvBatch(adminActor, "ds-retail-1", {
      fileName: "retail-d051-pos-sales.csv",
      content: csvContent,
    });
    expect(ingested.overallStatus).toBe("PASSED");
    expect(ingested.rowsRead).toBe(3);
    expect(ingested.valuesEmitted).toBe(6);

    const persistedBatch = prisma.validationResults[0].details.semanticBatches[0] as SemanticVariableValueBatch;
    const kpiInputs = resolveM02SemanticBatchesToKpiInputs({
      tenantId: adminActor.tenantId,
      organizationId: adminActor.organizationId,
      formulaVariables: [
        {
          id: "fv-1",
          definitionVersionId: "kdv-1",
          semanticVariableId: semSales.id,
          variableAlias: "gross_sales",
          isRequired: true,
        },
        {
          id: "fv-2",
          definitionVersionId: "kdv-1",
          semanticVariableId: semTx.id,
          variableAlias: "transactions",
          isRequired: true,
        },
      ],
      batches: [persistedBatch],
    });
    expect(kpiInputs.eligibleForEvaluation).toBe(true);
    expect(kpiInputs.observations).toHaveLength(6);

    const otherOrg: ResolvedCustomerActorContext = {
      ...adminActor,
      organizationId: "00000000-0000-4000-8000-000000000099",
    };
    await expect(service.listPhysicalFields(otherOrg, "ds-retail-1")).rejects.toThrow(NotFoundException);
    await expect(service.listFieldMappings(otherOrg, "ds-retail-1")).rejects.toThrow(NotFoundException);
  });
});
