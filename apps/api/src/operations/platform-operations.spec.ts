import "reflect-metadata";
import { BadRequestException, ForbiddenException } from "@nestjs/common";
import type { ResolvedPlatformActorContext } from "@nuweraa/shared";
import { AiAdvisoryService } from "../ai/ai-advisory.service";
import type { AuthAuditService } from "../auth/auth-audit.service";
import { HealthService } from "../health/health.service";
import type { PrismaService } from "../prisma/prisma.service";
import { WorkerRuntimeService } from "../worker/worker-runtime.service";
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
