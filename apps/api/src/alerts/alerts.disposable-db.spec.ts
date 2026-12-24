import { randomUUID } from "node:crypto";
import { Test } from "@nestjs/testing";
import type { ResolvedCustomerActorContext } from "@nuweraa/shared";
import { AuthAuditService } from "../auth/auth-audit.service";
import { KpiBreachService } from "../kpi/kpi-breach.service";
import { KpiDslParser } from "../kpi/kpi-dsl.parser";
import { KpiEngineService } from "../kpi/kpi-engine.service";
import { KpiEvaluationLifecycleService } from "../kpi/kpi-evaluation-lifecycle.service";
import { KpiPeriodType } from "../kpi/kpi.types";
import { PrismaService } from "../prisma/prisma.service";
import { AlertEscalationService } from "./alert-escalation.service";
import { AlertsService } from "./alerts.service";

const DISPOSABLE_URL = process.env.NUWERAA_TEST_DATABASE_URL;
const describeDisposable = DISPOSABLE_URL ? describe : describe.skip;

describeDisposable(
  "Member 04 Disposable PostgreSQL Integration (KPIBreach->Alert, Lifecycle, Follow-Up, Escalation, Audit, Export)",
  () => {
    jest.setTimeout(60_000);

    let prisma: PrismaService;
    let alertsService: AlertsService;
    let escalationService: AlertEscalationService;
    let kpiLifecycle: KpiEvaluationLifecycleService;
    let auditService: AuthAuditService;

    let tenantAId: string;
    let orgAId: string;
    let ouAId: string;
    let teamAId: string;
    let superAdminAId: string;
    let adminAId: string;
    let teamLeaderAId: string;
    let memberAId: string;

    let tenantBId: string;
    let orgBId: string;
    let userBId: string;

    let actorTeamLeaderA: ResolvedCustomerActorContext;
    let actorMemberA: ResolvedCustomerActorContext;
    let actorSuperAdminA: ResolvedCustomerActorContext;
    let actorTenantB: ResolvedCustomerActorContext;

    beforeAll(async () => {
      process.env.DATABASE_URL = DISPOSABLE_URL;

      const moduleRef = await Test.createTestingModule({
        providers: [
          PrismaService,
          AuthAuditService,
          AlertEscalationService,
          AlertsService,
          KpiDslParser,
          KpiEngineService,
          KpiBreachService,
          KpiEvaluationLifecycleService,
        ],
      }).compile();

      prisma = moduleRef.get(PrismaService);
      await prisma.onModuleInit();
      alertsService = moduleRef.get(AlertsService);
      escalationService = moduleRef.get(AlertEscalationService);
      kpiLifecycle = moduleRef.get(KpiEvaluationLifecycleService);
      auditService = moduleRef.get(AuthAuditService);

      const now = new Date();

      // Seed Tenant A
      tenantAId = randomUUID();
      orgAId = randomUUID();
      ouAId = randomUUID();
      teamAId = randomUUID();
      superAdminAId = randomUUID();
      adminAId = randomUUID();
      teamLeaderAId = randomUUID();
      memberAId = randomUUID();

      await prisma.tenant.create({
        data: {
          id: tenantAId,
          tenantCode: `M04-A-${tenantAId.slice(0, 8)}`,
          contactEmail: "lead-a@nuweraa.test",
          lifecycleState: "ACTIVE",
          createdAt: now,
          activatedAt: now,
        },
      });
      await prisma.organization.create({
        data: {
          id: orgAId,
          tenantId: tenantAId,
          name: "Tenant A Org",
          timezone: "UTC",
          status: "ACTIVE",
          createdAt: now,
        },
      });
      await prisma.organizationUnit.create({
        data: {
          id: ouAId,
          organizationId: orgAId,
          name: "Store A1",
          unitType: "STORE",
          status: "ACTIVE",
          createdAt: now,
        },
      });
      await prisma.team.create({
        data: {
          id: teamAId,
          organizationId: orgAId,
          organizationUnitId: ouAId,
          name: "Team A1",
          status: "ACTIVE",
          createdAt: now,
        },
      });

      for (const [id, email, name, role] of [
        [superAdminAId, `sa-a-${tenantAId.slice(0, 6)}@test.local`, "Super Admin A", "SUPER_ADMIN"],
        [adminAId, `adm-a-${tenantAId.slice(0, 6)}@test.local`, "Admin A", "ADMIN"],
        [teamLeaderAId, `tl-a-${tenantAId.slice(0, 6)}@test.local`, "Team Leader A", "TEAM_LEADER"],
        [memberAId, `mem-a-${tenantAId.slice(0, 6)}@test.local`, "Member A", "MEMBER"],
      ] as const) {
        await prisma.user.create({
          data: {
            id,
            organizationId: orgAId,
            displayName: name,
            email,
            passwordHash: "not-used-in-service-test",
            accountStatus: "ACTIVE",
            mfaStatus: "VERIFIED",
            createdAt: now,
          },
        });
        await prisma.roleAssignment.create({
          data: {
            id: randomUUID(),
            userId: id,
            role,
            status: "ACTIVE",
            effectiveFrom: now,
          },
        });
      }

      await prisma.teamLeaderAssignment.create({
        data: {
          id: randomUUID(),
          teamId: teamAId,
          teamLeaderUserId: teamLeaderAId,
          assignedByUserId: superAdminAId,
          startAt: now,
          status: "ACTIVE",
        },
      });

      // Seed Tenant B
      tenantBId = randomUUID();
      orgBId = randomUUID();
      userBId = randomUUID();

      await prisma.tenant.create({
        data: {
          id: tenantBId,
          tenantCode: `M04-B-${tenantBId.slice(0, 8)}`,
          contactEmail: "lead-b@nuweraa.test",
          lifecycleState: "ACTIVE",
          createdAt: now,
          activatedAt: now,
        },
      });
      await prisma.organization.create({
        data: {
          id: orgBId,
          tenantId: tenantBId,
          name: "Tenant B Org",
          timezone: "UTC",
          status: "ACTIVE",
          createdAt: now,
        },
      });
      await prisma.user.create({
        data: {
          id: userBId,
          organizationId: orgBId,
          displayName: "Super Admin B",
          email: `sa-b-${tenantBId.slice(0, 6)}@test.local`,
          passwordHash: "not-used-in-service-test",
          accountStatus: "ACTIVE",
          mfaStatus: "VERIFIED",
          createdAt: now,
        },
      });

      actorTeamLeaderA = {
        domain: "CUSTOMER",
        actorId: teamLeaderAId,
        tenantId: tenantAId,
        organizationId: orgAId,
        role: "TEAM_LEADER",
        permissionCodes: ["VIEW", "UPDATE", "EXPORT"],
        organizationUnitScopeIds: [ouAId],
        teamScopeIds: [teamAId],
        tenantLifecycleState: "ACTIVE",
      };
      actorMemberA = {
        domain: "CUSTOMER",
        actorId: memberAId,
        tenantId: tenantAId,
        organizationId: orgAId,
        role: "MEMBER",
        permissionCodes: ["VIEW", "UPDATE"],
        organizationUnitScopeIds: [ouAId],
        teamScopeIds: [teamAId],
        tenantLifecycleState: "ACTIVE",
      };
      actorSuperAdminA = {
        domain: "CUSTOMER",
        actorId: superAdminAId,
        tenantId: tenantAId,
        organizationId: orgAId,
        role: "SUPER_ADMIN",
        permissionCodes: ["VIEW", "UPDATE", "EXPORT", "ADMINISTER"],
        organizationUnitScopeIds: [ouAId],
        teamScopeIds: [teamAId],
        tenantLifecycleState: "ACTIVE",
      };
      actorTenantB = {
        domain: "CUSTOMER",
        actorId: userBId,
        tenantId: tenantBId,
        organizationId: orgBId,
        role: "SUPER_ADMIN",
        permissionCodes: ["VIEW", "UPDATE", "EXPORT", "ADMINISTER"],
        organizationUnitScopeIds: [],
        teamScopeIds: [],
        tenantLifecycleState: "ACTIVE",
      };
    });

    afterAll(async () => {
      if (prisma) {
        await prisma.onModuleDestroy();
      }
    });

    it("executes KPIBreach->Alert creation, lifecycle, follow-up gate, concurrency, escalation, tenant isolation, audit rollback, and export on PostgreSQL", async () => {
      const now = new Date();

      // 1. Seed KPI Definition, Version, Assignment, Target
      const kpiDefId = randomUUID();
      const kpiVerId = randomUUID();
      const assignId = randomUUID();
      const targetId = randomUUID();

      await prisma.kPIDefinition.create({
        data: {
          id: kpiDefId,
          organizationId: orgAId,
          createdByUserId: superAdminAId,
          code: `STOCKOUT_${kpiDefId.slice(0, 6)}`,
          name: "Stockout Rate",
          businessDefinition: "Out of stock %",
          unit: "%",
          status: "ACTIVE",
          createdAt: now,
        },
      });
      await prisma.kPIDefinitionVersion.create({
        data: {
          id: kpiVerId,
          kpiDefinitionId: kpiDefId,
          versionNo: 1,
          formulaDsl: "SUM(stockouts)",
          aggregation: "SUM",
          effectiveFrom: new Date(now.getTime() - 86_400_000),
          status: "ACTIVE",
        },
      });
      await prisma.kPIAssignment.create({
        data: {
          id: assignId,
          organizationId: orgAId,
          kpiDefinitionId: kpiDefId,
          targetType: "TEAM",
          targetTeamId: teamAId,
          createdByUserId: superAdminAId,
          status: "ACTIVE",
          effectiveFrom: new Date(now.getTime() - 86_400_000),
        },
      });
      await prisma.kPITarget.create({
        data: {
          id: targetId,
          assignmentId: assignId,
          versionNo: 1,
          targetValue: 2.0,
          thresholdMode: "ABSOLUTE",
          comparisonOperator: "<=",
          direction: "LOWER_IS_BETTER",
          warningThreshold: 3.0,
          criticalThreshold: 5.0,
          inclusive: true,
          thresholdUnit: "%",
          effectiveFrom: new Date(now.getTime() - 86_400_000),
        },
      });

      // 2. Evaluate KPI -> creates KPIBreach + canonical Alert in single transaction
      const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      const dayEnd = new Date(dayStart.getTime() + 86_400_000);
      const evalResult = await kpiLifecycle.evaluateAssignment({
        assignmentId: assignId,
        periodStart: dayStart,
        periodEnd: dayEnd,
        periodType: KpiPeriodType.DAILY,
        observations: [
          { variableAlias: "stockouts", value: 10, recordedAt: new Date(dayStart.getTime() + 3_600_000) },
        ],
        context: {
          isSystemJob: true,
          systemActorKey: "kpi-engine-evaluation-lifecycle",
          tenantId: tenantAId,
        },
      });

      expect({
        outcome: evalResult.outcome,
        statusCode: evalResult.statusCode,
        calculatedValue: evalResult.calculatedValue,
        breachAction: evalResult.breachResult.action,
      }).toEqual({
        outcome: "SUCCESS",
        statusCode: "CRITICAL",
        calculatedValue: 10,
        breachAction: "CREATED",
      });
      const breachId = evalResult.breachResult.breach!.id;

      // Verify Alert was persisted & idempotent re-run does not duplicate
      const listPage = await alertsService.listPaginatedForActor(actorTeamLeaderA, {
        state: "OPEN",
        breachType: "CRITICAL",
      });
      const createdAlert = listPage.items.find((a: any) => a.breach?.id === breachId);
      expect(createdAlert).toBeDefined();
      const alertId = createdAlert!.id;

      const dupCheck = await alertsService.createAlertFromBreach({
        tenantId: tenantAId,
        organizationId: orgAId,
        assignmentId: assignId,
        observationId: evalResult.observation!.id,
        breach: evalResult.breachResult.breach!,
      });
      expect(dupCheck).toEqual({ created: false, alertId });

      // 3. Cross-tenant isolation: Tenant B cannot see or mutate Tenant A's alert
      const listB = await alertsService.listPaginatedForActor(actorTenantB);
      expect(listB.items.find((a: any) => a.id === alertId)).toBeUndefined();
      await expect(alertsService.getForActor(alertId, actorTenantB)).rejects.toMatchObject({
        errorCode: "ALERT_NOT_FOUND",
      });
      await expect(
        alertsService.acknowledge(alertId, actorTenantB),
      ).rejects.toMatchObject({ errorCode: "ALERT_NOT_FOUND" });

      // 4. UTC Escalation test (+65m -> Level 1 Admin, idempotent re-run, +305m -> Level 2 Super Admin)
      const tPlus65m = new Date(createdAlert!.createdAt.getTime() + 65 * 60_000);
      const esc1 = await escalationService.evaluatePendingEscalations(tPlus65m);
      expect(esc1.escalationsCreated).toBeGreaterThanOrEqual(1);
      const esc1Repeat = await escalationService.evaluatePendingEscalations(tPlus65m);
      expect(esc1Repeat.escalationsCreated).toBe(0);

      const tPlus305m = new Date(createdAlert!.createdAt.getTime() + 305 * 60_000);
      const esc2 = await escalationService.evaluatePendingEscalations(tPlus305m);
      expect(esc2.escalationsCreated).toBeGreaterThanOrEqual(1);

      // 5. Concurrent acknowledgement: two callers race -> one succeeds, one fails
      const [ack1, ack2] = await Promise.allSettled([
        alertsService.acknowledge(alertId, actorTeamLeaderA),
        alertsService.acknowledge(alertId, actorSuperAdminA),
      ]);
      const fulfilledCount = [ack1, ack2].filter((r) => r.status === "fulfilled").length;
      const rejectedCount = [ack1, ack2].filter((r) => r.status === "rejected").length;
      expect(fulfilledCount).toBe(1);
      expect(rejectedCount).toBe(1);

      // 6. Mandatory follow-up gate + Member resolve denial
      await expect(
        alertsService.resolve(alertId, "Attempt without follow-up", actorTeamLeaderA),
      ).rejects.toMatchObject({ errorCode: "FOLLOW_UP_INCOMPLETE" });

      await alertsService.upsertFollowUp(
        alertId,
        { status: "IN_PROGRESS", summary: "Checking store inventory" },
        actorTeamLeaderA,
      );
      await expect(
        alertsService.resolve(alertId, "Attempt with IN_PROGRESS", actorTeamLeaderA),
      ).rejects.toMatchObject({ errorCode: "FOLLOW_UP_INCOMPLETE" });

      await alertsService.upsertFollowUp(
        alertId,
        { status: "COMPLETED", summary: "Replenished all out-of-stock SKUs" },
        actorTeamLeaderA,
      );
      await alertsService.upsertRootCause(
        alertId,
        { categoryName: "Process delay", note: "Supplier truck delayed" },
        actorTeamLeaderA,
      );

      // 6b. Comment & Evidence persistence on PostgreSQL (storageKey must not leak)
      const commented = await alertsService.addComment(
        alertId,
        { body: "Restock confirmed with store supervisor" },
        actorTeamLeaderA,
      );
      expect(commented.comments).toHaveLength(1);

      const evidenced = await alertsService.addEvidence(
        alertId,
        { fileName: "replenishment.pdf", mediaType: "application/pdf", summary: "Signed log" },
        actorTeamLeaderA,
      );
      expect(evidenced.evidence).toHaveLength(1);
      expect((evidenced.evidence[0] as any).storageKey).toBeUndefined();

      // Member cannot see or resolve a TEAM-level alert (outside Member personal assignment scope)
      await expect(
        alertsService.resolve(alertId, "Member trying to resolve", actorMemberA),
      ).rejects.toMatchObject({ errorCode: "ALERT_NOT_FOUND" });

      // Team Leader resolves cleanly
      const resolved = await alertsService.resolve(
        alertId,
        "Stock replenished and verified",
        actorTeamLeaderA,
      );
      expect(resolved.lifecycleState).toBe("RESOLVED");

      // 7. Audit trail check
      const auditEvents = await alertsService.listAuditEventsForAlert(
        alertId,
        actorTeamLeaderA,
      );
      const actions = auditEvents.map((e: any) => e.action);
      expect(actions).toContain("ALERT_CREATED");
      expect(actions).toContain("ALERT_ACKNOWLEDGED");
      expect(actions).toContain("ALERT_FOLLOW_UP_UPDATED");
      expect(actions).toContain("ALERT_ROOT_CAUSE_UPDATED");
      expect(actions).toContain("ALERT_RESOLVED");

      // 8. Export CSV, Download Expiry (410) & D-033 Suspended Tenant denial
      const exported = await alertsService.exportAlertsCsv(actorTeamLeaderA);
      expect(exported.mode).toBe("SYNC");
      expect(exported.rowCount).toBeGreaterThanOrEqual(1);
      expect(exported.csvContent).toContain(alertId);

      const dlOk = await alertsService.downloadExport(
        exported.jobId,
        actorTeamLeaderA,
      );
      expect(dlOk.jobId).toBe(exported.jobId);
      expect(Buffer.isBuffer(dlOk.content)).toBe(true);
      expect(dlOk.content.toString("utf8")).toContain(alertId);

      // 8a. Async QUEUED ExportJob -> 409 EXPORT_NOT_READY -> concurrent worker processing -> COMPLETED byte delivery & cross-tenant 404
      const asyncJobId = randomUUID();
      const asyncNow = new Date();
      await prisma.exportJob.create({
        data: {
          id: asyncJobId,
          organizationId: orgAId,
          requestedByUserId: teamLeaderAId,
          format: "CSV",
          status: "QUEUED",
          requestedRowLimit: 10_000,
          actualRowCount: BigInt(10_001),
          scopeSnapshot: {
            role: actorTeamLeaderA.role,
            organizationUnitScopeIds: actorTeamLeaderA.organizationUnitScopeIds,
            teamScopeIds: actorTeamLeaderA.teamScopeIds,
          },
          createdAt: asyncNow,
          expiresAt: new Date(asyncNow.getTime() + 15 * 60_000),
        },
      });

      await expect(
        alertsService.downloadExport(asyncJobId, actorTeamLeaderA),
      ).rejects.toMatchObject({ errorCode: "EXPORT_NOT_READY" });

      // Cross-tenant download must never expose Tenant A's export
      await expect(
        alertsService.downloadExport(asyncJobId, {
          ...actorTenantB,
          permissionCodes: ["VIEW", "EXPORT"],
        }),
      ).rejects.toMatchObject({ errorCode: "EXPORT_NOT_FOUND" });

      const [workerA, workerB] = await Promise.all([
        alertsService.processPendingExportJobs(asyncNow),
        alertsService.processPendingExportJobs(asyncNow),
      ]);
      expect(workerA.completed + workerB.completed).toBe(1);

      const asyncDl = await alertsService.downloadExport(
        asyncJobId,
        actorTeamLeaderA,
      );
      expect(asyncDl.status).toBe("COMPLETED");
      expect(asyncDl.content.toString("utf8")).toContain(alertId);

      // 8a-ii. ExportJob polling & Scoped Audit Explorer isolation on PostgreSQL
      const listedJobs = await alertsService.listExportJobsForActor(actorTeamLeaderA);
      expect(listedJobs.some((j) => j.jobId === asyncJobId && j.status === "COMPLETED")).toBe(true);
      const polledJob = await alertsService.getExportJobForActor(asyncJobId, actorTeamLeaderA);
      expect(polledJob.status).toBe("COMPLETED");

      const tenantAAuditPage = await alertsService.listScopedAuditEvents(actorTeamLeaderA, {
        outcome: "SUCCESS",
        page: 1,
        pageSize: 20,
      });
      expect(tenantAAuditPage.items.some((ev) => ev.action === "ALERT_EXPORT_GENERATED")).toBe(true);
      const tenantBAuditPage = await alertsService.listScopedAuditEvents(actorTenantB, {
        page: 1,
        pageSize: 20,
      });
      expect(
        tenantBAuditPage.items.some(
          (ev) => ev.outcome === "SUCCESS" && ev.resourceId === alertId,
        ),
      ).toBe(false);

      await expect(
        alertsService.downloadExport(
          exported.jobId,
          actorTeamLeaderA,
          undefined,
          new Date(Date.now() + 16 * 60_000),
        ),
      ).rejects.toMatchObject({ errorCode: "EXPORT_LINK_EXPIRED" });

      // 8b. Admin inherited OU scope (including TEAM assignments with targetOrganizationUnitId=null & empty teamScopeIds) vs unrelated OU Admin denial
      const adminInheritedActor: ResolvedCustomerActorContext = {
        domain: "CUSTOMER",
        actorId: adminAId,
        tenantId: tenantAId,
        organizationId: orgAId,
        role: "ADMIN",
        permissionCodes: ["VIEW", "UPDATE"],
        organizationUnitScopeIds: [randomUUID(), ouAId],
        teamScopeIds: [],
        tenantLifecycleState: "ACTIVE",
      };
      const adminUnrelatedActor: ResolvedCustomerActorContext = {
        ...adminInheritedActor,
        organizationUnitScopeIds: [randomUUID()],
        teamScopeIds: [],
      };
      const adminVisible = await alertsService.getForActor(alertId, adminInheritedActor);
      expect(adminVisible.id).toBe(alertId);
      await expect(
        alertsService.getForActor(alertId, adminUnrelatedActor),
      ).rejects.toMatchObject({ errorCode: "ALERT_NOT_FOUND" });

      await expect(
        alertsService.exportAlertsCsv({
          ...actorTeamLeaderA,
          tenantLifecycleState: "SUSPENDED",
        }),
      ).rejects.toMatchObject({ errorCode: "TENANT_SUSPENDED" });

      // 9. Transaction rollback if AuditEvent write fails
      const failingAudit = {
        record: async () => {
          throw new Error("Simulated AuditEvent failure");
        },
      } as unknown as AuthAuditService;
      const alertsWithBrokenAudit = new AlertsService(prisma, failingAudit);
      await expect(
        alertsWithBrokenAudit.upsertRootCause(
          alertId,
          { categoryName: "Process delay", note: "Should roll back" },
          actorTeamLeaderA,
        ),
      ).rejects.toThrow("Simulated AuditEvent failure");

      const reloaded = await alertsService.getForActor(alertId, actorTeamLeaderA);
      expect(reloaded.rootCause?.note).toBe("Supplier truck delayed");

      // 10. Platform Audit Oversight (Demo 13): SUPPORT_AGENT denied; OPERATIONS_AGENT sees masked metadata only
      const platformOpsActor = {
        domain: "PLATFORM" as const,
        actorId: randomUUID(),
        role: "OPERATIONS_AGENT" as const,
        scopeType: "PLATFORM" as const,
        tenantScopeIds: [] as string[],
        permissionCodes: ["VIEW" as const],
      };
      await expect(
        alertsService.listPlatformAuditEvents({
          ...platformOpsActor,
          role: "SUPPORT_AGENT",
        }),
      ).rejects.toMatchObject({ errorCode: "SCOPE_DENIED" });

      const platformAudit = await alertsService.listPlatformAuditEvents(
        platformOpsActor,
        { tenantId: tenantAId, actorDomain: "CUSTOMER", resourceType: "Alert" },
      );
      expect(platformAudit.total).toBeGreaterThanOrEqual(1);
      for (const item of platformAudit.items) {
        expect(item.tenantId).toBe(tenantAId);
        expect(item.actorDomain).toBe("CUSTOMER");
        const meta = (item.metadata ?? {}) as Record<string, unknown>;
        if ("note" in meta) expect(meta.note).toBe("[MASKED]");
        if ("resolutionReason" in meta) expect(meta.resolutionReason).toBe("[MASKED]");
        if ("storageKey" in meta) expect(meta.storageKey).toBe("[MASKED]");
      }
    });
  },
);
