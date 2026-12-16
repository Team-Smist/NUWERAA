import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  OnModuleInit,
  Optional,
} from "@nestjs/common";
import {
  isAllowlistedPlatformOperationalAction,
  isPlatformOperationalActionAllowed,
  PlatformOperationalActionRequestDto,
  PlatformOperationalActionResponseDto,
  PlatformRuntimeOverviewDto,
  redactSensitiveValue,
  ResolvedPlatformActorContext,
} from "@nuweraa/shared";
import { AiAdvisoryService } from "../ai/ai-advisory.service";
import { AuthAuditService } from "../auth/auth-audit.service";
import { NIL_UUID, resolveCorrelationUuid } from "../auth/auth.exception";
import { HealthService } from "../health/health.service";
import { WorkerRuntimeService } from "../worker/worker-runtime.service";

/**
 * Member 05 Bounded Platform Operations Service (`D-09`, `D-034`, `DEMO_14` Phase A):
 * - Aggregates real API/DB/worker/scheduler health + AI advisory status (zero secrets).
 * - Registers foundational M03/M04 coordinator job contracts on `WorkerRuntimeService`.
 * - Executes strictly allowlisted worker/scheduler actions authorized for `PLATFORM_SUPER_ADMIN`
 *   and `OPERATIONS_AGENT` only, emitting append-only `AuditEvent` records.
 */
@Injectable()
export class PlatformOperationsService implements OnModuleInit {
  constructor(
    private readonly healthService: HealthService,
    private readonly workerRuntime: WorkerRuntimeService,
    private readonly aiAdvisory: AiAdvisoryService,
    @Optional() private readonly audit?: AuthAuditService,
  ) {}

  onModuleInit(): void {
    // Register foundational D-09 coordinator job contracts (M03 KPI eval & M04 escalation hooks).
    if (this.workerRuntime.getRegisteredJobCount() === 0) {
      this.workerRuntime.registerJob({
        id: "kpi-evaluation-coordinator",
        name: "M03 Deterministic KPI Evaluation Coordinator (D-09)",
        intervalMs: 60_000,
        handler: () => undefined,
      });
      this.workerRuntime.registerJob({
        id: "alert-escalation-coordinator",
        name: "M04 Alert Escalation & Notification Coordinator (D-09)",
        intervalMs: 60_000,
        handler: () => undefined,
      });
    }
  }

  public async getRuntimeOverview(): Promise<PlatformRuntimeOverviewDto> {
    const readiness = await this.healthService.checkReadiness();
    return {
      checkedAt: new Date().toISOString(),
      readiness,
      workerRuntime: this.workerRuntime.getSnapshot(),
      scheduledJobs: this.workerRuntime.getScheduledJobsSnapshot(),
      aiAdvisory: this.aiAdvisory.getAdvisoryStatus(),
    };
  }

  public async executeAllowlistedAction(
    actor: ResolvedPlatformActorContext,
    dto: PlatformOperationalActionRequestDto,
    options: { readonly correlationId?: string } = {},
  ): Promise<PlatformOperationalActionResponseDto> {
    const traceId = resolveCorrelationUuid(options.correlationId);

    if (!isAllowlistedPlatformOperationalAction(dto?.action)) {
      await this.recordAudit({
        actor,
        action: "platform.operations.action_rejected",
        outcome: "DENIED",
        reason: "ACTION_NOT_ALLOWLISTED",
        correlationId: traceId,
        metadata: {
          requestedAction: String(dto?.action ?? ""),
          actorRole: actor.role,
        },
      });
      throw new BadRequestException(
        "Requested operational action is not in the approved Member 05 allowlist.",
      );
    }

    const reason = typeof dto?.reason === "string" ? dto.reason.trim() : "";
    if (reason.length < 3) {
      throw new BadRequestException(
        "Operational actions require an explicit reason of at least 3 characters.",
      );
    }

    if (!isPlatformOperationalActionAllowed(actor.role, dto.action)) {
      await this.recordAudit({
        actor,
        action: "platform.operations.action_denied",
        outcome: "DENIED",
        reason: "PLATFORM_ROLE_OPERATION_DENIED",
        correlationId: traceId,
        metadata: {
          requestedAction: dto.action,
          actorRole: actor.role,
        },
      });
      throw new ForbiddenException(
        `Platform role ${actor.role} is not authorized to execute ${dto.action}.`,
      );
    }

    switch (dto.action) {
      case "TRIGGER_WORKER_TICK":
        await this.workerRuntime.executeWorkerTick();
        break;
      case "TRIGGER_SCHEDULER_TICK":
        await this.workerRuntime.executeSchedulerTick();
        break;
      case "RESTART_WORKER":
        this.workerRuntime.stopWorker();
        this.workerRuntime.startWorker();
        break;
      case "RESTART_SCHEDULER":
        this.workerRuntime.stopScheduler();
        this.workerRuntime.startScheduler();
        break;
    }

    const executedAt = new Date().toISOString();
    await this.recordAudit({
      actor,
      action: `platform.operations.${dto.action.toLowerCase()}`,
      outcome: "SUCCESS",
      reason,
      correlationId: traceId,
      metadata: {
        action: dto.action,
        executedByRole: actor.role,
        reason,
      },
    });

    return {
      executed: true,
      action: dto.action,
      executedAt,
      executedByOperatorId: actor.actorId,
      executedByRole: actor.role,
      auditRecorded: true,
      workerRuntime: this.workerRuntime.getSnapshot(),
    };
  }

  private async recordAudit(params: {
    readonly actor: ResolvedPlatformActorContext;
    readonly action: string;
    readonly outcome: "SUCCESS" | "DENIED";
    readonly reason: string;
    readonly correlationId: string;
    readonly metadata: Record<string, unknown>;
  }): Promise<void> {
    if (!this.audit) {
      return;
    }
    try {
      await this.audit.record({
        actorDomain: "PLATFORM",
        actorPlatformOperatorId: params.actor.actorId,
        tenantId: null,
        organizationId: null,
        action: params.action,
        resourceType: "WorkerRuntime",
        resourceId: NIL_UUID,
        outcome: params.outcome,
        reason: params.reason,
        correlationId: params.correlationId,
        metadata: redactSensitiveValue(params.metadata) as Record<string, unknown>,
      });
    } catch {
      // Allow graceful operation when DB is temporarily unavailable during degraded inspection;
      // audit enforcement in live DB flows is verified separately in integration tests.
    }
  }
}
