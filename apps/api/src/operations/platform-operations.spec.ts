import "reflect-metadata";
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import type { ResolvedPlatformActorContext } from "@nuweraa/shared";
import { AiAdvisoryService } from "../ai/ai-advisory.service";
import type { AuthAuditService } from "../auth/auth-audit.service";
import { HealthService } from "../health/health.service";
import type { PrismaService } from "../prisma/prisma.service";
import { WorkerRuntimeService } from "../worker/worker-runtime.service";
import { PlatformIncidentsService } from "./platform-incidents.service";
import { PlatformOperationsService } from "./platform-operations.service";

describe("PlatformOperationsService (D-09, D-034, DEMO_14 Phase A)", () => {
  const opsActor: ResolvedPlatformActorContext = {
    domain: "PLATFORM",
    actorId: "op-ops-1",
    role: "OPERATIONS_AGENT",
    scopeType: "PLATFORM",
    tenantScopeIds: [],
    permissionCodes: ["VIEW", "UPDATE"],
    mfaVerified: true,
    sessionId: "sess-ops-1",
  };

  const supportActor: ResolvedPlatformActorContext = {
    domain: "PLATFORM",
    actorId: "op-sup-1",
    role: "SUPPORT_AGENT",
    scopeType: "PLATFORM",
    tenantScopeIds: [],
    permissionCodes: ["VIEW", "CREATE", "UPDATE", "ASSIGN"],
    mfaVerified: true,
    sessionId: "sess-sup-1",
  };

  it("aggregates truthful runtime, scheduled job contracts, and non-secret AI status", async () => {
    const mockPrisma = {
      isDatabaseReady: jest.fn().mockResolvedValue(true),
    } as unknown as PrismaService;
    const workerRuntime = new WorkerRuntimeService({ autoStartOnInit: false });
    workerRuntime.startRuntime();

    try {
      const healthService = new HealthService(mockPrisma, workerRuntime);
      const aiService = new AiAdvisoryService({
        apiKey: "test-ephemeral-ai-key-never-leak",
        timeoutMs: 6000,
      });
      const service = new PlatformOperationsService(
        healthService,
        workerRuntime,
        aiService,
      );
      service.onModuleInit();

      const overview = await service.getRuntimeOverview();
      expect(overview.readiness.status).toBe("ready");
      expect(overview.workerRuntime.workerState).toBe("up");
      expect(overview.workerRuntime.schedulerState).toBe("up");
      expect(overview.scheduledJobs.map((j) => j.id)).toEqual([
        "kpi-evaluation-coordinator",
        "alert-escalation-coordinator",
      ]);
      expect(overview.aiAdvisory.advisoryOnly).toBe(true);
      expect(overview.aiAdvisory.configured).toBe(true);
      expect(JSON.stringify(overview)).not.toContain(
        "test-ephemeral-ai-key-never-leak",
      );
    } finally {
      workerRuntime.stopRuntime();
    }
  });

  it("enforces allowlisted actions, mandatory reasons, SUPPORT_AGENT denial, and AuditEvent logging", async () => {
    const mockPrisma = {
      isDatabaseReady: jest.fn().mockResolvedValue(true),
    } as unknown as PrismaService;
    const workerRuntime = new WorkerRuntimeService({ autoStartOnInit: false });
    workerRuntime.startRuntime();

    const recordedAudits: Array<Record<string, unknown>> = [];
    const mockAudit = {
      record: jest.fn(async (entry: Record<string, unknown>) => {
        recordedAudits.push(entry);
      }),
    } as unknown as AuthAuditService;

    try {
      const healthService = new HealthService(mockPrisma, workerRuntime);
      const aiService = new AiAdvisoryService();
      const service = new PlatformOperationsService(
        healthService,
        workerRuntime,
        aiService,
        mockAudit,
      );
      service.onModuleInit();

      // 1. Unknown/arbitrary action rejected (400)
      await expect(
        service.executeAllowlistedAction(opsActor, {
          action: "EXECUTE_ARBITRARY_SQL" as never,
          reason: "Test",
        }),
      ).rejects.toThrow(BadRequestException);

      // 2. Missing/too-short reason rejected (400)
      await expect(
        service.executeAllowlistedAction(opsActor, {
          action: "TRIGGER_SCHEDULER_TICK",
          reason: "x",
        }),
      ).rejects.toThrow(BadRequestException);

      // 3. SUPPORT_AGENT denied (403)
      await expect(
        service.executeAllowlistedAction(supportActor, {
          action: "RESTART_WORKER",
          reason: "Support attempting worker restart",
        }),
      ).rejects.toThrow(ForbiddenException);

      // 4. OPERATIONS_AGENT executes allowlisted action and emits masked AuditEvent
      const beforeTicks = workerRuntime.getSnapshot().schedulerTickCount;
      const result = await service.executeAllowlistedAction(opsActor, {
        action: "TRIGGER_SCHEDULER_TICK",
        reason: "Routine health verification tick",
      });

      expect(result.executed).toBe(true);
      expect(result.action).toBe("TRIGGER_SCHEDULER_TICK");
      expect(result.auditRecorded).toBe(true);
      expect(result.workerRuntime.schedulerTickCount).toBe(beforeTicks + 1);

      expect(recordedAudits.some((a) => a.outcome === "DENIED")).toBe(true);
      expect(
        recordedAudits.some(
          (a) =>
            a.outcome === "SUCCESS" &&
            a.action === "platform.operations.trigger_scheduler_tick" &&
            a.actorDomain === "PLATFORM" &&
            a.actorPlatformOperatorId === opsActor.actorId,
        ),
      ).toBe(true);
    } finally {
      workerRuntime.stopRuntime();
    }
  });
});

describe("PlatformIncidentsService (DEMO_14, D-034, D-049)", () => {
  const opsActor: ResolvedPlatformActorContext = {
    domain: "PLATFORM",
    actorId: "00000000-0000-4000-8000-000000000101",
    role: "OPERATIONS_AGENT",
    scopeType: "PLATFORM",
    tenantScopeIds: [],
    permissionCodes: ["VIEW", "UPDATE"],
    mfaVerified: true,
    sessionId: "sess-ops-1",
  };

  const supportActor: ResolvedPlatformActorContext = {
    domain: "PLATFORM",
    actorId: "00000000-0000-4000-8000-000000000102",
    role: "SUPPORT_AGENT",
    scopeType: "TENANT",
    tenantScopeIds: ["00000000-0000-4000-8000-000000000999"],
    permissionCodes: ["VIEW", "CREATE", "UPDATE", "ASSIGN"],
    mfaVerified: true,
    sessionId: "sess-sup-1",
  };

  function createInMemoryIncidentPrisma(): PrismaService {
    const incidents: Array<Record<string, any>> = [];
    const updates: Array<Record<string, any>> = [];

    const txClient = {
      operationalIncident: {
        create: jest.fn(async ({ data }: any) => {
          const row = { ...data, acknowledgedByOperatorId: null, resolvedByOperatorId: null, resolvedAt: null };
          incidents.push(row);
          return row;
        }),
        findMany: jest.fn(async () =>
          incidents.map((inc) => ({
            ...inc,
            incidentUpdateByIncidentId: updates
              .filter((u) => u.incidentId === inc.id)
              .map((u) => ({
                ...u,
                platformOperatorByAuthorOperatorId: {
                  id: u.authorOperatorId,
                  displayName: "Demo Operations Operator",
                },
              })),
          })),
        ),
        findUnique: jest.fn(async ({ where }: any) => {
          const inc = incidents.find((item) => item.id === where.id);
          if (!inc) return null;
          return {
            ...inc,
            incidentUpdateByIncidentId: updates
              .filter((u) => u.incidentId === inc.id)
              .map((u) => ({
                ...u,
                platformOperatorByAuthorOperatorId: {
                  id: u.authorOperatorId,
                  displayName: "Demo Operations Operator",
                },
              })),
          };
        }),
        update: jest.fn(async ({ where, data }: any) => {
          const inc = incidents.find((item) => item.id === where.id);
          if (!inc) throw new Error("Incident missing");
          Object.assign(inc, data);
          return inc;
        }),
      },
      incidentUpdate: {
        create: jest.fn(async ({ data }: any) => {
          updates.push({ ...data });
          return data;
        }),
      },
    };

    return {
      ...txClient,
      $transaction: jest.fn(async (cb: (tx: any) => Promise<unknown>) => cb(txClient)),
    } as unknown as PrismaService;
  }

  it("creates incidents, enforces OPEN -> ACKNOWLEDGED -> RESOLVED lifecycle, blocks SUPPORT_AGENT writes, and generates D-049 advisory triage", async () => {
    const mockPrisma = createInMemoryIncidentPrisma();
    const recordedAudits: Array<Record<string, unknown>> = [];
    const mockAudit = {
      record: jest.fn(async (entry: Record<string, unknown>) => {
        recordedAudits.push(entry);
      }),
    } as unknown as AuthAuditService;

    const service = new PlatformIncidentsService(
      mockPrisma,
      new AiAdvisoryService(),
      mockAudit,
    );

    // 1. SUPPORT_AGENT cannot open an incident (403)
    await expect(
      service.createIncident(supportActor, {
        serviceName: "worker",
        severity: "HIGH",
        title: "Queue stall",
        note: "Support tried opening incident",
      }),
    ).rejects.toThrow(ForbiddenException);

    // 2. Invalid service / malformed UUID / missing incident rejected
    await expect(
      service.createIncident(opsActor, {
        serviceName: "arbitrary-shell" as never,
        severity: "HIGH",
        title: "Bad service",
        note: "Should fail allowlist",
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.executeIncidentAction(opsActor, "not-a-uuid", {
        action: "ACKNOWLEDGE",
        note: "Invalid UUID",
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.executeIncidentAction(
        opsActor,
        "00000000-0000-4000-8000-000000000404",
        { action: "ACKNOWLEDGE", note: "Missing row" },
      ),
    ).rejects.toThrow(NotFoundException);

    // 3. OPERATIONS_AGENT opens incident -> OPEN + OPENED update
    const created = await service.createIncident(opsActor, {
      serviceName: "scheduler",
      severity: "HIGH",
      title: "Scheduler tick latency elevated",
      note: "Observed tick gap > 20s; postgresql://postgres:secret@localhost:54330/db",
    });
    expect(created.status).toBe("OPEN");
    expect(created.updates).toHaveLength(1);
    expect(created.updates[0].updateType).toBe("OPENED");
    // Secrets redacted on read
    expect(JSON.stringify(created)).not.toContain("secret@localhost");

    // 4. SUPPORT_AGENT can view list & advisory triage, cannot mutate
    const list = await service.listIncidents();
    expect(list.items).toHaveLength(1);
    await expect(
      service.executeIncidentAction(supportActor, created.id, {
        action: "ACKNOWLEDGE",
        note: "Support trying acknowledge",
      }),
    ).rejects.toThrow(ForbiddenException);

    const advisory = await service.generateAdvisorySummary(
      supportActor,
      created.id,
    );
    expect(advisory.advisoryOnly).toBe(true);
    expect(advisory.isFallback).toBe(true);
    expect(advisory.recommendedNextChecks.length).toBeGreaterThan(0);

    // 5. OPERATIONS_AGENT ACKNOWLEDGE -> RESOLVE -> reject duplicate ACKNOWLEDGE/RESOLVE
    const acked = await service.executeIncidentAction(opsActor, created.id, {
      action: "ACKNOWLEDGE",
      note: "Investigating scheduler coordinator backlog.",
    });
    expect(acked.status).toBe("ACKNOWLEDGED");
    expect(acked.acknowledgedByOperatorId).toBe(opsActor.actorId);

    const resolved = await service.executeIncidentAction(opsActor, created.id, {
      action: "RESOLVE",
      note: "Verified tick restored and queue drained.",
    });
    expect(resolved.status).toBe("RESOLVED");
    expect(resolved.resolvedByOperatorId).toBe(opsActor.actorId);
    expect(resolved.updates).toHaveLength(3);

    await expect(
      service.executeIncidentAction(opsActor, created.id, {
        action: "RESOLVE",
        note: "Already resolved",
      }),
    ).rejects.toThrow(BadRequestException);

    expect(
      recordedAudits.some(
        (a) =>
          a.resourceType === "OperationalIncident" &&
          a.action === "platform.incidents.resolve" &&
          a.outcome === "SUCCESS",
      ),
    ).toBe(true);
  });
});
