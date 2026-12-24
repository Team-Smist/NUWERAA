import { BadRequestException, NotFoundException } from "@nestjs/common";
import type { ResolvedCustomerActorContext } from "@nuweraa/shared";
import { DataSourcesService } from "./data-sources.service";

describe("DataSourcesService Quality Rules & Validation Runs (Demo 15)", () => {
  const actor: ResolvedCustomerActorContext = {
    actorDomain: "CUSTOMER",
    actorId: "user-1",
    tenantId: "tenant-1",
    organizationId: "org-1",
    role: "SUPER_ADMIN",
    permissionCodes: ["VIEW", "CREATE", "UPDATE", "ADMINISTER"],
    organizationUnitScopeIds: [],
    teamScopeIds: [],
    tenantLifecycleState: "ACTIVE",
    sessionId: "sess-1",
    sessionExpiresAt: "2026-12-31T00:00:00.000Z",
    mfaVerifiedAt: "2026-12-24T00:00:00.000Z",
  };

  function makeHarness() {
    const rules: any[] = [];
    const runs: any[] = [];
    const results: any[] = [];
    const audits: any[] = [];

    const prisma: any = {
      dataSource: {
        findFirst: jest.fn(async ({ where }: any) =>
          where.id === "ds-1" && where.organizationId === "org-1"
            ? {
                id: "ds-1",
                organizationId: "org-1",
                name: "POS CSV",
                connectorType: "CSV",
                lifecycleState: "TESTING",
                createdAt: new Date("2026-12-24T00:00:00.000Z"),
                activatedAt: null,
                disabledAt: null,
              }
            : null,
        ),
      },
      dataSourceAccessGrant: { findMany: jest.fn(async () => []) },
      dataQualityRule: {
        findMany: jest.fn(async ({ where }: any) =>
          rules.filter(
            (r) =>
              r.dataSourceId === where.dataSourceId &&
              (where.ruleType ? r.ruleType === where.ruleType : true) &&
              (where.status ? r.status === where.status : true),
          ),
        ),
        create: jest.fn(async ({ data }: any) => {
          const row = { id: `rule-${rules.length + 1}`, ...data };
          rules.push(row);
          return row;
        }),
      },
      sourceValidationRun: {
        create: jest.fn(async ({ data }: any) => {
          const row = { id: `run-${runs.length + 1}`, ...data };
          runs.push(row);
          return row;
        }),
      },
      sourceValidationResult: {
        create: jest.fn(async ({ data }: any) => {
          const row = { id: `res-${results.length + 1}`, ...data };
          results.push(row);
          return row;
        }),
      },
      $transaction: jest.fn(async (fn: any) => fn(prisma)),
    };

    const audit = {
      record: jest.fn(async (evt: any) => {
        audits.push(evt);
      }),
    };

    return { service: new DataSourcesService(prisma, audit as any), rules, runs, results, audits };
  }

  it("rejects invalid quality rule definitions and enforces tenant scoping", async () => {
    const { service } = makeHarness();
    await expect(
      service.createQualityRule(actor, "ds-1", {
        ruleType: "COMPLETENESS",
        config: { requiredFields: [], maxNullPercentage: 200 } as any,
      }),
    ).rejects.toThrow(BadRequestException);

    const otherOrgActor = { ...actor, organizationId: "org-2" };
    await expect(service.listQualityRules(otherOrgActor, "ds-1")).rejects.toThrow(NotFoundException);
  });

  it("creates all 5 required quality rules and executes a passing SourceValidationRun", async () => {
    const { service, rules, runs, results, audits } = makeHarness();
    const nowIso = new Date().toISOString();
    await service.createQualityRule(actor, "ds-1", {
      ruleType: "COMPLETENESS",
      config: { requiredFields: ["recorded_date", "gross_sales_lkr"], maxNullPercentage: 0 },
    });
    await service.createQualityRule(actor, "ds-1", {
      ruleType: "VALIDITY",
      config: { fieldName: "gross_sales_lkr", expectedType: "NUMBER" },
    });
    await service.createQualityRule(actor, "ds-1", {
      ruleType: "DUPLICATE",
      config: { keyFields: ["recorded_date", "team_code"], allowDuplicates: false },
    });
    await service.createQualityRule(actor, "ds-1", {
      ruleType: "FRESHNESS",
      config: { timestampField: "recorded_date", maxAgeHours: 24 * 365 * 5 },
    });
    await service.createQualityRule(actor, "ds-1", {
      ruleType: "RANGE",
      config: { numericField: "gross_sales_lkr", minValue: 0 },
    });
    expect(rules).toHaveLength(5);

    const csv = `recorded_date,team_code,gross_sales_lkr\n${nowIso},POS,150000\n`;
    const runOut = await service.runQualityValidation(actor, "ds-1", { content: csv });
    expect(runOut.validationRunId).toBe("run-1");
    expect(runOut.summary.overallStatus).toBe("PASSED");
    expect(runs).toHaveLength(1);
    expect(results).toHaveLength(5);
    expect(audits.some((a) => a.action === "DATA_SOURCE_QUALITY_VALIDATION_RUN")).toBe(true);
  });
});
