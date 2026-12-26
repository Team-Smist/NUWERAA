import {
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from "@nestjs/common";
import { randomUUID, createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {
  AlertLifecycleError,
  FOLLOW_UP_STATUSES,
  SEEDED_ROOT_CAUSE_CATEGORIES,
  transitionAlert,
  type AlertAction,
  type AlertLifecycleRecord,
  type CustomerRole,
  type FollowUpStatus,
  type ResolvedCustomerActorContext,
  type ResolvedPlatformActorContext,
} from "@nuweraa/shared";
import { AuthAuditService } from "../auth/auth-audit.service";
import { AuthHttpException, isValidUuid } from "../auth/auth.exception";
import { PrismaService } from "../prisma/prisma.service";
import { WorkerRuntimeService } from "../worker/worker-runtime.service";
import { AlertEscalationService } from "./alert-escalation.service";

const EXPORT_ARTIFACT_DIR = path.join(os.tmpdir(), "nuweraa-exports");
const SENSITIVE_AUDIT_KEYS = new Set([
  "storagekey",
  "downloadtokenhash",
  "password",
  "passwordhash",
  "secret",
  "totpsecret",
  "token",
  "email",
  "ipaddress",
  "rawpayload",
]);

const PLATFORM_OVERSIGHT_REDACTED_KEYS = new Set([
  ...SENSITIVE_AUDIT_KEYS,
  "note",
  "summary",
  "resolutionreason",
  "comment",
  "body",
  "filename",
]);

const VALID_CUSTOMER_ROLES = new Set<CustomerRole>([
  "SUPER_ADMIN",
  "ADMIN",
  "TEAM_LEADER",
  "MEMBER",
]);

const ALLOWED_EVIDENCE_MEDIA_TYPES = new Set([
  "application/pdf",
  "text/csv",
  "text/plain",
  "image/png",
  "image/jpeg",
]);

const ALERT_INCLUDE = {
  kpiAssignmentByAssignmentId: {
    include: {
      organizationByOrganizationId: {
        include: { tenantByTenantId: true },
      },
      organizationUnitByTargetOrganizationUnitId: true,
      teamByTargetTeamId: true,
    },
  },
  kpiBreachByKpiBreachId: true,
  followUpRecordByAlertId: true,
  rootCauseRecordByAlertId: {
    include: { rootCauseCategoryByCategoryId: true },
  },
  alertEscalationByAlertId: {
    orderBy: { escalationLevel: "asc" },
  },
  commentByAlertId: {
    include: {
      userByAuthorUserId: { select: { id: true, displayName: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  },
  evidenceByAlertId: {
    include: {
      userByUploadedByUserId: { select: { id: true, displayName: true } },
      evidenceVersionByEvidenceId: {
        orderBy: { versionNo: "desc" },
        take: 1,
      },
    },
    orderBy: { createdAt: "desc" },
    take: 25,
  },
} as const;

@Injectable()
export class AlertsService implements OnModuleInit, OnModuleDestroy {
  public static readonly EXPORT_JOB_ID = "member-04-alert-exports" as const;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuthAuditService,
    @Optional() private readonly escalation?: AlertEscalationService,
    @Optional() private readonly workerRuntime?: WorkerRuntimeService,
  ) {}

  public onModuleInit(): void {
    if (!this.workerRuntime) return;
    this.workerRuntime.registerJob({
      id: AlertsService.EXPORT_JOB_ID,
      name: "Alert Async Export Processor",
      intervalMs: 15_000,
      handler: async () => {
        await this.processPendingExportJobs(new Date());
      },
    });
  }

  public onModuleDestroy(): void {
    this.workerRuntime?.unregisterJob(AlertsService.EXPORT_JOB_ID);
  }

  private assignmentScopeWhere(actor: ResolvedCustomerActorContext): Record<string, unknown> | null {
    switch (actor.role) {
      case "SUPER_ADMIN":
        return {};
      case "ADMIN": {
        const scopes = actor.organizationUnitScopeIds ?? [];
        const teams = actor.teamScopeIds ?? [];
        const alternatives: Record<string, unknown>[] = [];
        if (scopes.length > 0) {
          alternatives.push({ targetOrganizationUnitId: { in: [...scopes] } });
          alternatives.push({
            teamByTargetTeamId: {
              is: {
                organizationId: actor.organizationId,
                organizationUnitId: { in: [...scopes] },
              },
            },
          });
        }
        if (teams.length > 0) {
          alternatives.push({ targetTeamId: { in: [...teams] } });
        }
        return alternatives.length > 0 ? { OR: alternatives } : null;
      }
      case "TEAM_LEADER":
        return actor.teamScopeIds.length > 0
          ? { targetTeamId: { in: [...actor.teamScopeIds] } }
          : null;
      case "MEMBER":
        return { targetMemberUserId: actor.actorId };
      default:
        return null;
    }
  }

  private scopedAlertWhere(
    alertId: string | undefined,
    actor: ResolvedCustomerActorContext,
  ): Record<string, unknown> | null {
    if (
      actor.domain !== "CUSTOMER" ||
      !actor.actorId ||
      !actor.tenantId ||
      !actor.organizationId
    ) {
      return null;
    }

    const scope = this.assignmentScopeWhere(actor);
    if (scope === null) return null;

    const assignmentFilter = {
      organizationId: actor.organizationId,
      organizationByOrganizationId: {
        is: { tenantId: actor.tenantId },
      },
      ...scope,
    };

    return {
      ...(alertId ? { id: alertId } : {}),
      kpiAssignmentByAssignmentId: { is: assignmentFilter },
    };
  }

  private includeForRead() {
    return ALERT_INCLUDE;
  }

  public async getSummaryForActor(actor: ResolvedCustomerActorContext) {
    const baseWhere = this.scopedAlertWhere(undefined, actor);
    if (!baseWhere) {
      return {
        total: 0,
        open: 0,
        acknowledged: 0,
        resolved: 0,
        escalated: 0,
        unreadNotifications: 0,
      };
    }

    const [total, open, acknowledged, resolved, escalated, unreadNotifications] =
      await Promise.all([
        this.prisma.alert.count({ where: baseWhere }),
        this.prisma.alert.count({ where: { ...baseWhere, lifecycleState: "OPEN" } }),
        this.prisma.alert.count({
          where: { ...baseWhere, lifecycleState: "ACKNOWLEDGED" },
        }),
        this.prisma.alert.count({
          where: { ...baseWhere, lifecycleState: "RESOLVED" },
        }),
        this.prisma.alert.count({
          where: { ...baseWhere, escalationLevel: { gt: 0 } },
        }),
        actor.actorId
          ? this.prisma.notification.count({
              where: { recipientUserId: actor.actorId, readAt: null },
            })
          : Promise.resolve(0),
      ]);

    return {
      total,
      open,
      acknowledged,
      resolved,
      escalated,
      unreadNotifications,
    };
  }

  public async listForActor(actor: ResolvedCustomerActorContext) {
    const where = this.scopedAlertWhere(undefined, actor);
    if (!where) return [];

    const rows = await this.prisma.alert.findMany({
      where,
      include: this.includeForRead(),
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return rows.map((row: any) => this.toAlertResponse(row));
  }

  public async listPaginatedForActor(
    actor: ResolvedCustomerActorContext,
    query: {
      readonly state?: string;
      readonly breachType?: string;
      readonly page?: number | string;
      readonly pageSize?: number | string;
    } = {},
  ) {
    const pageNum = Math.max(1, Number.parseInt(String(query.page ?? "1"), 10) || 1);
    const pageSizeNum = Math.min(
      100,
      Math.max(1, Number.parseInt(String(query.pageSize ?? "20"), 10) || 20),
    );

    const baseWhere = this.scopedAlertWhere(undefined, actor);
    if (!baseWhere) {
      return { items: [], total: 0, page: pageNum, pageSize: pageSizeNum };
    }

    const where: Record<string, unknown> = { ...baseWhere };
    if (
      query.state === "OPEN" ||
      query.state === "ACKNOWLEDGED" ||
      query.state === "RESOLVED"
    ) {
      where.lifecycleState = query.state;
    }
    if (query.breachType === "WARNING" || query.breachType === "CRITICAL") {
      where.kpiBreachByKpiBreachId = {
        is: { breachType: query.breachType },
      };
    }

    const [total, rows] = await Promise.all([
      this.prisma.alert.count({ where }),
      this.prisma.alert.findMany({
        where,
        include: this.includeForRead(),
        orderBy: { createdAt: "desc" },
        skip: (pageNum - 1) * pageSizeNum,
        take: pageSizeNum,
      }),
    ]);

    return {
      items: rows.map((row: any) => this.toAlertResponse(row)),
      total,
      page: pageNum,
      pageSize: pageSizeNum,
    };
  }

  public async getForActor(alertId: string, actor: ResolvedCustomerActorContext) {
    if (!isValidUuid(alertId)) {
      throw new AuthHttpException("ALERT_NOT_FOUND", "Alert was not found.", {
        status: 404,
      });
    }
    const where = this.scopedAlertWhere(alertId, actor);
    if (!where) {
      throw new AuthHttpException("ALERT_NOT_FOUND", "Alert was not found.", {
        status: 404,
      });
    }
    const row = await this.prisma.alert.findFirst({
      where,
      include: this.includeForRead(),
    });
    if (!row) {
      throw new AuthHttpException("ALERT_NOT_FOUND", "Alert was not found.", {
        status: 404,
      });
    }
    return this.toAlertResponse(row);
  }

  public acknowledge(
    alertId: string,
    actor: ResolvedCustomerActorContext,
    correlationId?: string,
  ) {
    return this.transition(alertId, "ACKNOWLEDGE", actor, {}, correlationId);
  }

  public resolve(
    alertId: string,
    resolutionReason: string | undefined,
    actor: ResolvedCustomerActorContext,
    correlationId?: string,
  ) {
    return this.transition(
      alertId,
      "RESOLVE",
      actor,
      { resolutionReason },
      correlationId,
    );
  }

  /**
   * Idempotently creates a canonical Alert from a persisted KPIBreach inside the caller's
   * transaction, preserving KPIBreach as detection (M03) and Alert as operational lifecycle (M04).
   */
  public async createAlertFromBreach(params: {
    readonly tenantId: string;
    readonly organizationId: string;
    readonly assignmentId: string;
    readonly observationId: string;
    readonly breach: {
      readonly id: string;
      readonly breachType: string;
      readonly detectedAt: Date;
      readonly configVersion: string;
    };
    readonly targetTeamId?: string | null;
    readonly targetMemberUserId?: string | null;
    readonly correlationId?: string;
    readonly tx?: any;
  }): Promise<{ created: boolean; alertId: string }> {
    const db = params.tx ?? this.prisma;
    const existing = await db.alert.findUnique({
      where: { kpiBreachId: params.breach.id },
      select: { id: true },
    });
    if (existing) {
      return { created: false, alertId: existing.id };
    }

    const alertId = randomUUID();
    const createdAt = params.breach.detectedAt ?? new Date();

    await db.alert.create({
      data: {
        id: alertId,
        assignmentId: params.assignmentId,
        observationId: params.observationId,
        kpiBreachId: params.breach.id,
        lifecycleState: "OPEN",
        createdAt,
        escalationLevel: 0,
        followUpRequired: true,
      },
    });

    await this.audit.record(
      {
        actorDomain: "SYSTEM",
        systemActorKey: "alert-breach-ingestion",
        tenantId: params.tenantId,
        organizationId: params.organizationId,
        action: "ALERT_CREATED",
        resourceType: "Alert",
        resourceId: alertId,
        outcome: "SUCCESS",
        correlationId: params.correlationId,
        metadata: {
          kpiBreachId: params.breach.id,
          breachType: params.breach.breachType,
          assignmentId: params.assignmentId,
          observationId: params.observationId,
        },
      },
      db,
    );

    if (this.escalation) {
      await this.escalation.notifyInitialTeamLeader(
        {
          alertId,
          organizationId: params.organizationId,
          targetTeamId: params.targetTeamId,
          targetMemberUserId: params.targetMemberUserId,
          breachType: params.breach.breachType,
          createdAt,
        },
        db,
      );
    }

    return { created: true, alertId };
  }

  public async listRootCauseCategories(actor: ResolvedCustomerActorContext) {
    if (actor.domain !== "CUSTOMER" || !actor.organizationId) {
      throw new AuthHttpException("SCOPE_DENIED", "Customer actor context is required.", {
        status: 403,
      });
    }
    const rows = await this.prisma.rootCauseCategory.findMany({
      where: {
        organizationId: actor.organizationId,
        status: "ACTIVE",
      },
      orderBy: { name: "asc" },
    });
    if (rows.length > 0) {
      return rows.map((row: any) => ({
        id: row.id,
        name: row.name,
        isDefault: row.isDefault,
      }));
    }
    return SEEDED_ROOT_CAUSE_CATEGORIES.map((name) => ({
      id: null,
      name,
      isDefault: true,
    }));
  }

  public async upsertFollowUp(
    alertId: string,
    input: {
      readonly status: FollowUpStatus;
      readonly summary?: string;
      readonly requiredForResolution?: boolean;
    },
    actor: ResolvedCustomerActorContext,
    correlationId?: string,
  ) {
    if (!isValidUuid(alertId)) {
      throw new AuthHttpException("ALERT_NOT_FOUND", "Alert was not found.", {
        status: 404,
      });
    }
    if (!FOLLOW_UP_STATUSES.includes(input?.status)) {
      throw new AuthHttpException(
        "INVALID_FOLLOW_UP_STATUS",
        "Follow-up status must be NOT_STARTED, IN_PROGRESS, BLOCKED, or COMPLETED.",
        { status: 422 },
      );
    }
    const where = this.scopedAlertWhere(alertId, actor);
    if (!where) {
      throw new AuthHttpException("ALERT_NOT_FOUND", "Alert was not found.", {
        status: 404,
      });
    }

    return await this.prisma.$transaction(async (tx: any) => {
      const alert = await tx.alert.findFirst({
        where,
        include: this.includeForRead(),
      });
      if (!alert) {
        throw new AuthHttpException("ALERT_NOT_FOUND", "Alert was not found.", {
          status: 404,
        });
      }

      this.assertActiveTenantForMutation(alert, actor);

      if (alert.lifecycleState === "RESOLVED") {
        throw new AuthHttpException(
          "INVALID_TRANSITION",
          "Cannot modify follow-up for a RESOLVED alert.",
          { status: 409 },
        );
      }

      const now = new Date();
      const summary =
        typeof input.summary === "string" && input.summary.trim().length > 0
          ? input.summary.trim()
          : null;
      const requiredForResolution =
        typeof input.requiredForResolution === "boolean"
          ? input.requiredForResolution
          : Boolean(alert.followUpRequired);

      await tx.followUpRecord.upsert({
        where: { alertId: alert.id },
        create: {
          id: randomUUID(),
          alertId: alert.id,
          updatedByUserId: actor.actorId,
          status: input.status,
          summary,
          requiredForResolution,
          updatedAt: now,
        },
        update: {
          updatedByUserId: actor.actorId,
          status: input.status,
          summary,
          requiredForResolution,
          updatedAt: now,
        },
      });

      await this.audit.record(
        {
          actorDomain: "CUSTOMER",
          actorUserId: actor.actorId,
          tenantId: actor.tenantId,
          organizationId: actor.organizationId,
          action: "ALERT_FOLLOW_UP_UPDATED",
          resourceType: "Alert",
          resourceId: alert.id,
          outcome: "SUCCESS",
          correlationId,
          metadata: {
            followUpStatus: input.status,
            requiredForResolution,
          },
        },
        tx,
      );

      const updated = await tx.alert.findFirst({
        where: { id: alert.id },
        include: this.includeForRead(),
      });
      if (!updated) {
        throw new Error("Updated Alert could not be reloaded inside its transaction.");
      }
      return this.toAlertResponse(updated);
    });
  }

  public async upsertRootCause(
    alertId: string,
    input: {
      readonly categoryId?: string | null;
      readonly categoryName?: string | null;
      readonly note: string;
    },
    actor: ResolvedCustomerActorContext,
    correlationId?: string,
  ) {
    if (!isValidUuid(alertId)) {
      throw new AuthHttpException("ALERT_NOT_FOUND", "Alert was not found.", {
        status: 404,
      });
    }
    const note = typeof input?.note === "string" ? input.note.trim() : "";
    if (!note) {
      throw new AuthHttpException(
        "ROOT_CAUSE_NOTE_REQUIRED",
        "A non-empty root cause note is required.",
        { status: 422 },
      );
    }
    const where = this.scopedAlertWhere(alertId, actor);
    if (!where) {
      throw new AuthHttpException("ALERT_NOT_FOUND", "Alert was not found.", {
        status: 404,
      });
    }

    return await this.prisma.$transaction(async (tx: any) => {
      const alert = await tx.alert.findFirst({
        where,
        include: this.includeForRead(),
      });
      if (!alert) {
        throw new AuthHttpException("ALERT_NOT_FOUND", "Alert was not found.", {
          status: 404,
        });
      }

      this.assertActiveTenantForMutation(alert, actor);

      const categoryId = await this.resolveRootCauseCategoryId(
        tx,
        actor.organizationId,
        actor.actorId,
        input.categoryId,
        input.categoryName,
      );

      const now = new Date();
      await tx.rootCauseRecord.upsert({
        where: { alertId: alert.id },
        create: {
          id: randomUUID(),
          alertId: alert.id,
          categoryId,
          createdByUserId: actor.actorId,
          updatedByUserId: actor.actorId,
          note,
          createdAt: now,
          updatedAt: now,
        },
        update: {
          categoryId,
          updatedByUserId: actor.actorId,
          note,
          updatedAt: now,
        },
      });

      await this.audit.record(
        {
          actorDomain: "CUSTOMER",
          actorUserId: actor.actorId,
          tenantId: actor.tenantId,
          organizationId: actor.organizationId,
          action: "ALERT_ROOT_CAUSE_UPDATED",
          resourceType: "Alert",
          resourceId: alert.id,
          outcome: "SUCCESS",
          correlationId,
          metadata: {
            categoryId,
          },
        },
        tx,
      );

      const updated = await tx.alert.findFirst({
        where: { id: alert.id },
        include: this.includeForRead(),
      });
      if (!updated) {
        throw new Error("Updated Alert could not be reloaded inside its transaction.");
      }
      return this.toAlertResponse(updated);
    });
  }

  public async listAuditEventsForAlert(
    alertId: string,
    actor: ResolvedCustomerActorContext,
  ) {
    // Verify the alert is within the actor's scope before exposing its audit trail.
    await this.getForActor(alertId, actor);

    const events = await this.prisma.auditEvent.findMany({
      where: {
        tenantId: actor.tenantId,
        organizationId: actor.organizationId,
        resourceType: "Alert",
        resourceId: alertId,
      },
      orderBy: { occurredAt: "desc" },
      take: 100,
    });

    return events.map((ev: any) => this.toMaskedAuditEvent(ev, actor));
  }

  public async listScopedAuditEvents(
    actor: ResolvedCustomerActorContext,
    query: {
      readonly action?: string;
      readonly resourceType?: string;
      readonly outcome?: string;
      readonly from?: string;
      readonly to?: string;
      readonly page?: number | string;
      readonly pageSize?: number | string;
    } = {},
  ) {
    if (
      actor.domain !== "CUSTOMER" ||
      !actor.actorId ||
      !actor.tenantId ||
      !actor.organizationId
    ) {
      throw new AuthHttpException("SCOPE_DENIED", "Customer actor context is required.", {
        status: 403,
      });
    }

    const pageNum = Math.max(1, Number.parseInt(String(query.page ?? "1"), 10) || 1);
    const pageSizeNum = Math.min(
      100,
      Math.max(1, Number.parseInt(String(query.pageSize ?? "20"), 10) || 20),
    );

    const where: Record<string, unknown> = {
      tenantId: actor.tenantId,
      organizationId: actor.organizationId,
    };

    if (actor.role !== "SUPER_ADMIN") {
      const alertWhere = this.scopedAlertWhere(undefined, actor);
      const scopedAlerts = alertWhere
        ? await this.prisma.alert.findMany({
            where: alertWhere,
            select: { id: true },
            take: 500,
          })
        : [];
      const scopedAlertIds = scopedAlerts.map((a: any) => a.id);
      const orClauses: Record<string, unknown>[] = [{ actorUserId: actor.actorId }];
      if (scopedAlertIds.length > 0) {
        orClauses.push({
          resourceType: "Alert",
          resourceId: { in: scopedAlertIds },
        });
      }
      where.OR = orClauses;
    }

    if (typeof query.action === "string" && query.action.trim().length > 0) {
      where.action = query.action.trim().slice(0, 120);
    }
    if (typeof query.resourceType === "string" && query.resourceType.trim().length > 0) {
      where.resourceType = query.resourceType.trim().slice(0, 80);
    }
    if (
      query.outcome === "SUCCESS" ||
      query.outcome === "DENIED" ||
      query.outcome === "FAILED"
    ) {
      where.outcome = query.outcome;
    } else if (typeof query.outcome === "string" && query.outcome.trim().length > 0) {
      throw new AuthHttpException(
        "INVALID_AUDIT_FILTER",
        "Audit outcome filter must be SUCCESS, DENIED, or FAILED.",
        { status: 422 },
      );
    }

    const occurredAtFilter: Record<string, Date> = {};
    if (typeof query.from === "string" && query.from.trim().length > 0) {
      const fromDate = new Date(query.from);
      if (Number.isNaN(fromDate.getTime())) {
        throw new AuthHttpException(
          "INVALID_AUDIT_FILTER",
          "Invalid 'from' timestamp filter.",
          { status: 422 },
        );
      }
      occurredAtFilter.gte = fromDate;
    }
    if (typeof query.to === "string" && query.to.trim().length > 0) {
      const toDate = new Date(query.to);
      if (Number.isNaN(toDate.getTime())) {
        throw new AuthHttpException(
          "INVALID_AUDIT_FILTER",
          "Invalid 'to' timestamp filter.",
          { status: 422 },
        );
      }
      occurredAtFilter.lte = toDate;
    }
    if (Object.keys(occurredAtFilter).length > 0) {
      where.occurredAt = occurredAtFilter;
    }

    const [total, events] = await Promise.all([
      this.prisma.auditEvent.count({ where }),
      this.prisma.auditEvent.findMany({
        where,
        orderBy: { occurredAt: "desc" },
        skip: (pageNum - 1) * pageSizeNum,
        take: pageSizeNum,
      }),
    ]);

    return {
      items: events.map((ev: any) => this.toMaskedAuditEvent(ev, actor)),
      total,
      page: pageNum,
      pageSize: pageSizeNum,
    };
  }

  private maskAuditMetadata(
    value: unknown,
    redactedKeys: ReadonlySet<string> = SENSITIVE_AUDIT_KEYS,
  ): unknown {
    if (value === null || value === undefined) return value;
    if (Array.isArray(value)) {
      return value.map((item) => this.maskAuditMetadata(item, redactedKeys));
    }
    if (typeof value === "object") {
      const masked: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
        if (redactedKeys.has(key.toLowerCase())) {
          masked[key] = "[MASKED]";
        } else {
          masked[key] = this.maskAuditMetadata(val, redactedKeys);
        }
      }
      return masked;
    }
    return value;
  }

  public async listPlatformAuditEvents(
    actor: ResolvedPlatformActorContext,
    query: {
      readonly tenantId?: string;
      readonly actorDomain?: string;
      readonly action?: string;
      readonly resourceType?: string;
      readonly outcome?: string;
      readonly from?: string;
      readonly to?: string;
      readonly page?: number | string;
      readonly pageSize?: number | string;
    } = {},
  ) {
    if (
      actor.domain !== "PLATFORM" ||
      !actor.actorId ||
      (actor.role !== "PLATFORM_SUPER_ADMIN" &&
        actor.role !== "OPERATIONS_AGENT")
    ) {
      throw new AuthHttpException(
        "SCOPE_DENIED",
        "Platform audit oversight requires PLATFORM_SUPER_ADMIN or OPERATIONS_AGENT.",
        { status: 403 },
      );
    }

    const pageNum = Math.max(
      1,
      Number.parseInt(String(query.page ?? "1"), 10) || 1,
    );
    const pageSizeNum = Math.min(
      100,
      Math.max(1, Number.parseInt(String(query.pageSize ?? "20"), 10) || 20),
    );

    const where: Record<string, unknown> = {};

    if (typeof query.tenantId === "string" && query.tenantId.trim().length > 0) {
      const tid = query.tenantId.trim();
      if (!isValidUuid(tid)) {
        throw new AuthHttpException(
          "INVALID_AUDIT_FILTER",
          "Invalid tenantId UUID filter.",
          { status: 422 },
        );
      }
      if (
        actor.scopeType === "TENANT" &&
        !actor.tenantScopeIds.includes(tid)
      ) {
        throw new AuthHttpException(
          "SCOPE_DENIED",
          "Requested tenantId is outside platform operator tenant scope.",
          { status: 403 },
        );
      }
      where.tenantId = tid;
    } else if (actor.scopeType === "TENANT") {
      where.tenantId = { in: [...actor.tenantScopeIds] };
    }

    if (
      query.actorDomain === "CUSTOMER" ||
      query.actorDomain === "PLATFORM" ||
      query.actorDomain === "SYSTEM"
    ) {
      where.actorDomain = query.actorDomain;
    } else if (
      typeof query.actorDomain === "string" &&
      query.actorDomain.trim().length > 0
    ) {
      throw new AuthHttpException(
        "INVALID_AUDIT_FILTER",
        "actorDomain filter must be CUSTOMER, PLATFORM, or SYSTEM.",
        { status: 422 },
      );
    }

    if (typeof query.action === "string" && query.action.trim().length > 0) {
      where.action = query.action.trim().slice(0, 120);
    }
    if (
      typeof query.resourceType === "string" &&
      query.resourceType.trim().length > 0
    ) {
      where.resourceType = query.resourceType.trim().slice(0, 80);
    }
    if (
      query.outcome === "SUCCESS" ||
      query.outcome === "DENIED" ||
      query.outcome === "FAILED"
    ) {
      where.outcome = query.outcome;
    } else if (
      typeof query.outcome === "string" &&
      query.outcome.trim().length > 0
    ) {
      throw new AuthHttpException(
        "INVALID_AUDIT_FILTER",
        "Audit outcome filter must be SUCCESS, DENIED, or FAILED.",
        { status: 422 },
      );
    }

    const occurredAtFilter: Record<string, Date> = {};
    if (typeof query.from === "string" && query.from.trim().length > 0) {
      const fromDate = new Date(query.from);
      if (Number.isNaN(fromDate.getTime())) {
        throw new AuthHttpException(
          "INVALID_AUDIT_FILTER",
          "Invalid 'from' timestamp filter.",
          { status: 422 },
        );
      }
      occurredAtFilter.gte = fromDate;
    }
    if (typeof query.to === "string" && query.to.trim().length > 0) {
      const toDate = new Date(query.to);
      if (Number.isNaN(toDate.getTime())) {
        throw new AuthHttpException(
          "INVALID_AUDIT_FILTER",
          "Invalid 'to' timestamp filter.",
          { status: 422 },
        );
      }
      occurredAtFilter.lte = toDate;
    }
    if (Object.keys(occurredAtFilter).length > 0) {
      where.occurredAt = occurredAtFilter;
    }

    const [total, events] = await Promise.all([
      this.prisma.auditEvent.count({ where }),
      this.prisma.auditEvent.findMany({
        where,
        orderBy: { occurredAt: "desc" },
        skip: (pageNum - 1) * pageSizeNum,
        take: pageSizeNum,
      }),
    ]);

    return {
      items: events.map((ev: any) => this.toPlatformOversightAuditEvent(ev)),
      total,
      page: pageNum,
      pageSize: pageSizeNum,
    };
  }

  private toPlatformOversightAuditEvent(ev: any) {
    return {
      id: ev.id,
      tenantId: ev.tenantId,
      organizationId: ev.organizationId,
      actorDomain: ev.actorDomain,
      actorUserId: ev.actorUserId,
      actorPlatformOperatorId: ev.actorPlatformOperatorId,
      systemActorKey: ev.systemActorKey,
      action: ev.action,
      resourceType: ev.resourceType,
      resourceId: ev.resourceId,
      outcome: ev.outcome,
      reason: ev.reason,
      correlationId: ev.correlationId,
      metadata: this.maskAuditMetadata(
        ev.metadata,
        PLATFORM_OVERSIGHT_REDACTED_KEYS,
      ),
      occurredAt: ev.occurredAt,
    };
  }

  private toMaskedAuditEvent(ev: any, actor: ResolvedCustomerActorContext) {
    const isMemberViewingOther =
      actor.role === "MEMBER" &&
      ev.actorUserId &&
      ev.actorUserId !== actor.actorId;
    return {
      id: ev.id,
      actorDomain: ev.actorDomain,
      actorUserId: isMemberViewingOther ? "REDACTED" : ev.actorUserId,
      systemActorKey: ev.systemActorKey,
      action: ev.action,
      resourceType: ev.resourceType,
      resourceId: ev.resourceId,
      outcome: ev.outcome,
      reason: ev.reason,
      correlationId: ev.correlationId,
      metadata: this.maskAuditMetadata(ev.metadata),
      occurredAt: ev.occurredAt,
    };
  }

  public async listNotificationsForActor(actor: ResolvedCustomerActorContext) {
    if (actor.domain !== "CUSTOMER" || !actor.actorId) {
      return [];
    }
    const rows = await this.prisma.notification.findMany({
      where: { recipientUserId: actor.actorId },
      include: {
        notificationDeliveryAttemptByNotificationId: {
          orderBy: { attemptNo: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return rows.map((row: any) => ({
      id: row.id,
      notificationType: row.notificationType,
      title: row.title,
      bodySummary: row.bodySummary,
      createdAt: row.createdAt,
      readAt: row.readAt,
      deliveryAttempts: (row.notificationDeliveryAttemptByNotificationId ?? []).map(
        (att: any) => ({
          channel: att.channel,
          attemptNo: att.attemptNo,
          status: att.status,
          attemptedAt: att.attemptedAt,
        }),
      ),
    }));
  }

  public async markNotificationRead(
    notificationId: string,
    actor: ResolvedCustomerActorContext,
  ) {
    if (!isValidUuid(notificationId) || actor.domain !== "CUSTOMER" || !actor.actorId) {
      throw new AuthHttpException("NOTIFICATION_NOT_FOUND", "Notification was not found.", {
        status: 404,
      });
    }
    const existing = await this.prisma.notification.findFirst({
      where: { id: notificationId, recipientUserId: actor.actorId },
    });
    if (!existing) {
      throw new AuthHttpException("NOTIFICATION_NOT_FOUND", "Notification was not found.", {
        status: 404,
      });
    }
    const updated = await this.prisma.notification.update({
      where: { id: existing.id },
      data: { readAt: existing.readAt ?? new Date() },
    });
    return {
      id: updated.id,
      readAt: updated.readAt,
    };
  }

  public async exportAlertsCsv(
    actor: ResolvedCustomerActorContext,
    correlationId?: string,
    format: "CSV" | "PDF" = "CSV",
  ) {
    if (
      actor.domain !== "CUSTOMER" ||
      !actor.actorId ||
      !actor.tenantId ||
      !actor.organizationId
    ) {
      throw new AuthHttpException("SCOPE_DENIED", "Customer actor context is required.", {
        status: 403,
      });
    }
    if (actor.tenantLifecycleState === "SUSPENDED") {
      throw new AuthHttpException(
        "TENANT_SUSPENDED",
        "Alert exports are blocked while the tenant is SUSPENDED (D-033).",
        { status: 403 },
      );
    }
    if (actor.tenantLifecycleState === "DEACTIVATED") {
      throw new AuthHttpException(
        "TENANT_DEACTIVATED",
        "Alert exports are blocked because the tenant is DEACTIVATED (D-042).",
        { status: 403 },
      );
    }

    const exportFormat = format === "PDF" ? "PDF" : "CSV";
    const where = this.scopedAlertWhere(undefined, actor);
    const totalCount = where ? await this.prisma.alert.count({ where }) : 0;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 15 * 60_000);
    const jobId = randomUUID();
    const downloadTokenHash = createHash("sha256")
      .update(`${jobId}:${actor.actorId}:${now.toISOString()}`)
      .digest("hex");

    const SYNC_LIMIT = 10_000;
    if (totalCount > SYNC_LIMIT) {
      await this.prisma.exportJob.create({
        data: {
          id: jobId,
          organizationId: actor.organizationId,
          requestedByUserId: actor.actorId,
          format: exportFormat,
          status: "QUEUED",
          requestedRowLimit: SYNC_LIMIT,
          actualRowCount: BigInt(totalCount),
          scopeSnapshot: {
            role: actor.role,
            organizationUnitScopeIds: actor.organizationUnitScopeIds,
            teamScopeIds: actor.teamScopeIds,
          },
          downloadTokenHash,
          createdAt: now,
          expiresAt,
        },
      });
      await this.audit.record({
        actorDomain: "CUSTOMER",
        actorUserId: actor.actorId,
        tenantId: actor.tenantId,
        organizationId: actor.organizationId,
        action: "ALERT_EXPORT_QUEUED",
        resourceType: "ExportJob",
        resourceId: jobId,
        outcome: "SUCCESS",
        correlationId,
        metadata: { rowCount: totalCount, mode: "ASYNC", format: exportFormat },
      });
      if (this.workerRuntime) {
        this.workerRuntime.enqueueTask(
          `Process Alert Export ${jobId.slice(0, 8)}`,
          async () => {
            await this.processPendingExportJobs(new Date());
          },
        );
      }
      return {
        jobId,
        format: exportFormat,
        mode: "ASYNC" as const,
        status: "QUEUED",
        rowCount: totalCount,
        expiresAt: expiresAt.toISOString(),
      };
    }

    const rows = where
      ? await this.prisma.alert.findMany({
          where,
          include: this.includeForRead(),
          orderBy: { createdAt: "desc" },
          take: SYNC_LIMIT,
        })
      : [];

    const artifact = this.buildExportArtifact(exportFormat, rows, actor.role, now, expiresAt);
    const storageKey = this.writeExportArtifactFile(jobId, exportFormat, artifact.content);

    await this.prisma.exportJob.create({
      data: {
        id: jobId,
        organizationId: actor.organizationId,
        requestedByUserId: actor.actorId,
        format: exportFormat,
        status: "COMPLETED",
        requestedRowLimit: SYNC_LIMIT,
        actualRowCount: BigInt(rows.length),
        scopeSnapshot: {
          role: actor.role,
          organizationUnitScopeIds: actor.organizationUnitScopeIds,
          teamScopeIds: actor.teamScopeIds,
        },
        storageKey,
        downloadTokenHash,
        createdAt: now,
        completedAt: now,
        expiresAt,
      },
    });

    await this.audit.record({
      actorDomain: "CUSTOMER",
      actorUserId: actor.actorId,
      tenantId: actor.tenantId,
      organizationId: actor.organizationId,
      action: "ALERT_EXPORT_GENERATED",
      resourceType: "ExportJob",
      resourceId: jobId,
      outcome: "SUCCESS",
      correlationId,
      metadata: { rowCount: rows.length, mode: "SYNC", format: exportFormat },
    });

    if (exportFormat === "PDF") {
      return {
        jobId,
        format: "PDF" as const,
        mode: "SYNC" as const,
        status: "COMPLETED",
        rowCount: rows.length,
        expiresAt: expiresAt.toISOString(),
        filename: `nuweraa-alerts-${now.toISOString().slice(0, 10)}.pdf`,
        contentType: "application/pdf",
        pdfBase64: artifact.pdfBase64,
      };
    }

    return {
      jobId,
      format: "CSV" as const,
      mode: "SYNC" as const,
      status: "COMPLETED",
      rowCount: rows.length,
      expiresAt: expiresAt.toISOString(),
      filename: `nuweraa-alerts-${now.toISOString().slice(0, 10)}.csv`,
      contentType: "text/csv",
      csvContent: artifact.csvContent,
    };
  }

  /**
   * Idempotently processes QUEUED async ExportJobs via WorkerRuntimeService (`Demo 13`).
   */
  public async processPendingExportJobs(
    now: Date = new Date(),
  ): Promise<{ processed: number; completed: number; failed: number }> {
    const queuedJobs = await this.prisma.exportJob.findMany({
      where: { status: "QUEUED" },
      orderBy: { createdAt: "asc" },
      take: 20,
    });

    let processed = 0;
    let completed = 0;
    let failed = 0;

    for (const job of queuedJobs) {
      if (job.expiresAt && new Date(job.expiresAt).getTime() <= now.getTime()) {
        const expiredClaim = await (this.prisma.exportJob as any).updateMany({
          where: { id: job.id, status: "QUEUED" },
          data: { status: "FAILED" },
        });
        if (expiredClaim.count === 1) {
          processed++;
          failed++;
        }
        continue;
      }

      const claimed = await (this.prisma.exportJob as any).updateMany({
        where: { id: job.id, status: "QUEUED" },
        data: { status: "PROCESSING" },
      });
      if (claimed.count !== 1) {
        continue;
      }
      processed++;

      let orgTenantId: string | null = null;
      try {
        const org = await this.prisma.organization.findFirst({
          where: { id: job.organizationId },
          include: { tenantByTenantId: true },
        });
        orgTenantId = org?.tenantId ?? null;
        const tenantState = org?.tenantByTenantId?.lifecycleState ?? null;

        if (!org || !orgTenantId || tenantState !== "ACTIVE") {
          await (this.prisma.exportJob as any).updateMany({
            where: { id: job.id, status: "PROCESSING" },
            data: { status: "FAILED" },
          });
          failed++;
          if (orgTenantId) {
            await this.audit.record({
              actorDomain: "CUSTOMER",
              actorUserId: job.requestedByUserId,
              tenantId: orgTenantId,
              organizationId: job.organizationId,
              action: "ALERT_EXPORT_FAILED",
              resourceType: "ExportJob",
              resourceId: job.id,
              outcome: "FAILED",
              reason: tenantState ? `TENANT_${tenantState}` : "ORGANIZATION_NOT_FOUND",
              metadata: { mode: "ASYNC", format: job.format },
            });
          }
          continue;
        }

        const snapshotActor = this.buildActorFromExportSnapshot(
          job,
          orgTenantId,
          "ACTIVE",
        );
        const where = snapshotActor
          ? this.scopedAlertWhere(undefined, snapshotActor)
          : null;
        if (!snapshotActor || !where) {
          await (this.prisma.exportJob as any).updateMany({
            where: { id: job.id, status: "PROCESSING" },
            data: { status: "FAILED" },
          });
          failed++;
          await this.audit.record({
            actorDomain: "CUSTOMER",
            actorUserId: job.requestedByUserId,
            tenantId: orgTenantId,
            organizationId: job.organizationId,
            action: "ALERT_EXPORT_FAILED",
            resourceType: "ExportJob",
            resourceId: job.id,
            outcome: "FAILED",
            reason: "INVALID_SCOPE_SNAPSHOT",
            metadata: { mode: "ASYNC", format: job.format },
          });
          continue;
        }

        const rows = await this.prisma.alert.findMany({
          where,
          include: this.includeForRead(),
          orderBy: { createdAt: "desc" },
          take: 50_000,
        });

        const exportFormat: "CSV" | "PDF" = job.format === "PDF" ? "PDF" : "CSV";
        const expiresAt = job.expiresAt
          ? new Date(job.expiresAt)
          : new Date(now.getTime() + 15 * 60_000);
        const artifact = this.buildExportArtifact(
          exportFormat,
          rows,
          snapshotActor.role,
          now,
          expiresAt,
        );
        const storageKey = this.writeExportArtifactFile(
          job.id,
          exportFormat,
          artifact.content,
        );

        await (this.prisma.exportJob as any).updateMany({
          where: { id: job.id, status: "PROCESSING" },
          data: {
            status: "COMPLETED",
            completedAt: now,
            actualRowCount: BigInt(rows.length),
            storageKey,
          },
        });
        completed++;

        await this.audit.record({
          actorDomain: "CUSTOMER",
          actorUserId: job.requestedByUserId,
          tenantId: orgTenantId,
          organizationId: job.organizationId,
          action: "ALERT_EXPORT_GENERATED",
          resourceType: "ExportJob",
          resourceId: job.id,
          outcome: "SUCCESS",
          metadata: { rowCount: rows.length, mode: "ASYNC", format: exportFormat },
        });
      } catch (err: unknown) {
        await (this.prisma.exportJob as any).updateMany({
          where: { id: job.id, status: "PROCESSING" },
          data: { status: "FAILED" },
        });
        failed++;
        if (orgTenantId) {
          await this.audit.record({
            actorDomain: "CUSTOMER",
            actorUserId: job.requestedByUserId,
            tenantId: orgTenantId,
            organizationId: job.organizationId,
            action: "ALERT_EXPORT_FAILED",
            resourceType: "ExportJob",
            resourceId: job.id,
            outcome: "FAILED",
            reason: err instanceof Error ? err.message.slice(0, 120) : "EXPORT_FAILED",
            metadata: { mode: "ASYNC", format: job.format },
          });
        }
      }
    }

    return { processed, completed, failed };
  }

  public async listExportJobsForActor(actor: ResolvedCustomerActorContext) {
    if (
      actor.domain !== "CUSTOMER" ||
      !actor.actorId ||
      !actor.tenantId ||
      !actor.organizationId
    ) {
      throw new AuthHttpException("SCOPE_DENIED", "Customer actor context is required.", {
        status: 403,
      });
    }
    const where: Record<string, unknown> = {
      organizationId: actor.organizationId,
    };
    if (actor.role !== "SUPER_ADMIN") {
      where.requestedByUserId = actor.actorId;
    }
    const jobs = await this.prisma.exportJob.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 20,
    });
    return jobs.map((job: any) => ({
      jobId: job.id,
      format: job.format,
      status: job.status,
      rowCount: Number(job.actualRowCount ?? 0),
      createdAt: new Date(job.createdAt).toISOString(),
      completedAt: job.completedAt ? new Date(job.completedAt).toISOString() : null,
      expiresAt: job.expiresAt ? new Date(job.expiresAt).toISOString() : null,
    }));
  }

  public async getExportJobForActor(
    jobId: string,
    actor: ResolvedCustomerActorContext,
  ) {
    if (
      actor.domain !== "CUSTOMER" ||
      !actor.actorId ||
      !actor.tenantId ||
      !actor.organizationId
    ) {
      throw new AuthHttpException("SCOPE_DENIED", "Customer actor context is required.", {
        status: 403,
      });
    }
    if (!isValidUuid(jobId)) {
      throw new AuthHttpException("EXPORT_NOT_FOUND", "Export job was not found.", {
        status: 404,
      });
    }
    const job = await this.prisma.exportJob.findFirst({
      where: {
        id: jobId,
        organizationId: actor.organizationId,
      },
    });
    if (!job) {
      throw new AuthHttpException("EXPORT_NOT_FOUND", "Export job was not found.", {
        status: 404,
      });
    }
    if (job.requestedByUserId !== actor.actorId && actor.role !== "SUPER_ADMIN") {
      throw new AuthHttpException(
        "SCOPE_DENIED",
        "You are not authorized to view another user's export job.",
        { status: 403 },
      );
    }
    return {
      jobId: job.id,
      format: job.format,
      status: job.status,
      rowCount: Number(job.actualRowCount ?? 0),
      createdAt: new Date(job.createdAt).toISOString(),
      completedAt: job.completedAt ? new Date(job.completedAt).toISOString() : null,
      expiresAt: job.expiresAt ? new Date(job.expiresAt).toISOString() : null,
    };
  }

  /**
   * Enforces tenant lifecycle (D-033/D-042), organization/actor authorization, and
   * 15-minute link expiry at download time (`Demo 13`).
   */
  public async downloadExport(
    jobId: string,
    actor: ResolvedCustomerActorContext,
    correlationId?: string,
    now: Date = new Date(),
  ) {
    if (
      actor.domain !== "CUSTOMER" ||
      !actor.actorId ||
      !actor.tenantId ||
      !actor.organizationId
    ) {
      throw new AuthHttpException("SCOPE_DENIED", "Customer actor context is required.", {
        status: 403,
      });
    }
    if (actor.tenantLifecycleState === "SUSPENDED") {
      throw new AuthHttpException(
        "TENANT_SUSPENDED",
        "Export downloads are blocked while the tenant is SUSPENDED (D-033).",
        { status: 403 },
      );
    }
    if (actor.tenantLifecycleState === "DEACTIVATED") {
      throw new AuthHttpException(
        "TENANT_DEACTIVATED",
        "Export downloads are blocked because the tenant is DEACTIVATED (D-042).",
        { status: 403 },
      );
    }
    if (!isValidUuid(jobId)) {
      throw new AuthHttpException("EXPORT_NOT_FOUND", "Export job was not found.", {
        status: 404,
      });
    }

    const job = await this.prisma.exportJob.findFirst({
      where: {
        id: jobId,
        organizationId: actor.organizationId,
      },
    });
    if (!job) {
      throw new AuthHttpException("EXPORT_NOT_FOUND", "Export job was not found.", {
        status: 404,
      });
    }

    if (job.requestedByUserId !== actor.actorId && actor.role !== "SUPER_ADMIN") {
      await this.audit.record({
        actorDomain: "CUSTOMER",
        actorUserId: actor.actorId,
        tenantId: actor.tenantId,
        organizationId: actor.organizationId,
        action: "ALERT_EXPORT_DOWNLOAD_DENIED",
        resourceType: "ExportJob",
        resourceId: job.id,
        outcome: "DENIED",
        reason: "SCOPE_DENIED",
        correlationId,
        metadata: { requestedByUserId: job.requestedByUserId },
      });
      throw new AuthHttpException(
        "SCOPE_DENIED",
        "You are not authorized to download another user's export job.",
        { status: 403 },
      );
    }

    if (job.status === "FAILED") {
      throw new AuthHttpException(
        "EXPORT_FAILED",
        "This export job failed and cannot be downloaded.",
        { status: 409 },
      );
    }
    if (job.status !== "COMPLETED") {
      throw new AuthHttpException(
        "EXPORT_NOT_READY",
        "This export job is still processing and is not ready for download.",
        { status: 409 },
      );
    }

    if (!job.expiresAt || new Date(job.expiresAt).getTime() <= now.getTime()) {
      await this.audit.record({
        actorDomain: "CUSTOMER",
        actorUserId: actor.actorId,
        tenantId: actor.tenantId,
        organizationId: actor.organizationId,
        action: "ALERT_EXPORT_DOWNLOAD_DENIED",
        resourceType: "ExportJob",
        resourceId: job.id,
        outcome: "DENIED",
        reason: "EXPORT_LINK_EXPIRED",
        correlationId,
        metadata: { expiresAt: job.expiresAt },
      });
      throw new AuthHttpException(
        "EXPORT_LINK_EXPIRED",
        "This export download link has expired (15-minute limit).",
        { status: 410 },
      );
    }

    const exportFormat: "CSV" | "PDF" = job.format === "PDF" ? "PDF" : "CSV";
    const ext = exportFormat === "PDF" ? "pdf" : "csv";
    const contentType =
      exportFormat === "PDF" ? "application/pdf" : "text/csv; charset=utf-8";
    const dateStamp = new Date(job.createdAt ?? now).toISOString().slice(0, 10);
    const filename = `nuweraa-alerts-${dateStamp}-${job.id.slice(0, 8)}.${ext}`;

    let content = this.readExportArtifactFile(job.id, exportFormat);
    if (!content) {
      const where = this.scopedAlertWhere(undefined, actor);
      const rows =
        where && typeof this.prisma.alert?.findMany === "function"
          ? await this.prisma.alert.findMany({
              where,
              include: this.includeForRead(),
              orderBy: { createdAt: "desc" },
              take: 50_000,
            })
          : [];
      content = this.buildExportArtifact(
        exportFormat,
        rows,
        actor.role,
        new Date(job.completedAt ?? job.createdAt ?? now),
        new Date(job.expiresAt),
      ).content;
    }

    await this.audit.record({
      actorDomain: "CUSTOMER",
      actorUserId: actor.actorId,
      tenantId: actor.tenantId,
      organizationId: actor.organizationId,
      action: "ALERT_EXPORT_DOWNLOADED",
      resourceType: "ExportJob",
      resourceId: job.id,
      outcome: "SUCCESS",
      correlationId,
      metadata: { format: exportFormat },
    });

    return {
      jobId: job.id,
      format: exportFormat,
      status: job.status,
      rowCount: Number(job.actualRowCount ?? 0),
      expiresAt: new Date(job.expiresAt).toISOString(),
      filename,
      contentType,
      content,
      csvContent: exportFormat === "CSV" ? content.toString("utf8") : undefined,
      pdfBase64: exportFormat === "PDF" ? content.toString("base64") : undefined,
    };
  }

  private buildActorFromExportSnapshot(
    job: any,
    tenantId: string,
    tenantLifecycleState: "ACTIVE" | "SUSPENDED" | "DEACTIVATED",
  ): ResolvedCustomerActorContext | null {
    const snapshot =
      job?.scopeSnapshot && typeof job.scopeSnapshot === "object"
        ? (job.scopeSnapshot as Record<string, unknown>)
        : null;
    const role =
      typeof snapshot?.role === "string" &&
      VALID_CUSTOMER_ROLES.has(snapshot.role as CustomerRole)
        ? (snapshot.role as CustomerRole)
        : null;
    if (!role || !job?.requestedByUserId || !job?.organizationId) {
      return null;
    }
    const ouIds = Array.isArray(snapshot?.organizationUnitScopeIds)
      ? snapshot.organizationUnitScopeIds.filter(
          (id): id is string => typeof id === "string",
        )
      : [];
    const teamIds = Array.isArray(snapshot?.teamScopeIds)
      ? snapshot.teamScopeIds.filter((id): id is string => typeof id === "string")
      : [];

    return {
      domain: "CUSTOMER",
      actorId: job.requestedByUserId,
      tenantId,
      organizationId: job.organizationId,
      role,
      permissionCodes: ["VIEW", "EXPORT"],
      organizationUnitScopeIds: ouIds,
      teamScopeIds: teamIds,
      tenantLifecycleState,
    };
  }

  private buildExportArtifact(
    format: "CSV" | "PDF",
    rows: readonly any[],
    role: string,
    generatedAt: Date,
    expiresAt: Date,
  ): {
    readonly content: Buffer;
    readonly csvContent?: string;
    readonly pdfBase64?: string;
  } {
    if (format === "PDF") {
      const pdfLines = [
        `NUWERAA Scoped Alert Report (${generatedAt.toISOString()})`,
        `Role: ${role} | Rows: ${rows.length} | Expires: ${expiresAt.toISOString()}`,
        "------------------------------------------------------------------------",
        ...rows.map(
          (row: any, idx: number) =>
            `${idx + 1}. ${row.id.slice(0, 8)} | ${row.lifecycleState} | ${row.kpiBreachByKpiBreachId?.breachType ?? "BREACH"} | L${row.escalationLevel ?? 0} | FollowUp: ${row.followUpRecordByAlertId?.status ?? "NOT_STARTED"}`,
        ),
      ];
      const pdfBase64 = this.buildSimplePdfBase64(pdfLines);
      return {
        content: Buffer.from(pdfBase64, "base64"),
        pdfBase64,
      };
    }

    const header = [
      "Alert ID",
      "Lifecycle State",
      "Breach Type",
      "Escalation Level",
      "Follow-Up Status",
      "Root Cause Category",
      "Created At (UTC)",
      "Acknowledged At (UTC)",
      "Resolved At (UTC)",
      "Resolution Reason",
    ].join(",");

    const lines = rows.map((row: any) =>
      [
        row.id,
        row.lifecycleState,
        row.kpiBreachByKpiBreachId?.breachType ?? "",
        String(row.escalationLevel ?? 0),
        row.followUpRecordByAlertId?.status ?? "NOT_STARTED",
        row.rootCauseRecordByAlertId?.rootCauseCategoryByCategoryId?.name ?? "",
        new Date(row.createdAt).toISOString(),
        row.acknowledgedAt ? new Date(row.acknowledgedAt).toISOString() : "",
        row.resolvedAt ? new Date(row.resolvedAt).toISOString() : "",
        row.resolutionReason ?? "",
      ]
        .map((cell) => this.escapeCsvCell(String(cell)))
        .join(","),
    );

    const csvContent = [header, ...lines].join("\r\n");
    return {
      content: Buffer.from(csvContent, "utf8"),
      csvContent,
    };
  }

  private getExportArtifactPath(jobId: string, format: "CSV" | "PDF"): string | null {
    if (!isValidUuid(jobId)) return null;
    const ext = format === "PDF" ? "pdf" : "csv";
    return path.join(EXPORT_ARTIFACT_DIR, `${jobId}.${ext}`);
  }

  private writeExportArtifactFile(
    jobId: string,
    format: "CSV" | "PDF",
    content: Buffer,
  ): string | null {
    const filePath = this.getExportArtifactPath(jobId, format);
    if (!filePath) return null;
    fs.mkdirSync(EXPORT_ARTIFACT_DIR, { recursive: true });
    fs.writeFileSync(filePath, content);
    const ext = format === "PDF" ? "pdf" : "csv";
    return `local-export://${jobId}.${ext}`;
  }

  private readExportArtifactFile(
    jobId: string,
    format: "CSV" | "PDF",
  ): Buffer | null {
    const filePath = this.getExportArtifactPath(jobId, format);
    if (!filePath || !fs.existsSync(filePath)) return null;
    return fs.readFileSync(filePath);
  }

  public async addComment(
    alertId: string,
    input: { readonly body: string; readonly commentType?: "COMMENT" | "MEMBER_CONTEXT" },
    actor: ResolvedCustomerActorContext,
    correlationId?: string,
  ) {
    if (!isValidUuid(alertId)) {
      throw new AuthHttpException("ALERT_NOT_FOUND", "Alert was not found.", {
        status: 404,
      });
    }
    const body = typeof input?.body === "string" ? input.body.trim() : "";
    if (!body) {
      throw new AuthHttpException(
        "COMMENT_BODY_REQUIRED",
        "A non-empty comment body is required.",
        { status: 422 },
      );
    }
    const commentType =
      input?.commentType === "MEMBER_CONTEXT" || actor.role === "MEMBER"
        ? "MEMBER_CONTEXT"
        : "COMMENT";

    const where = this.scopedAlertWhere(alertId, actor);
    if (!where) {
      throw new AuthHttpException("ALERT_NOT_FOUND", "Alert was not found.", {
        status: 404,
      });
    }

    return await this.prisma.$transaction(async (tx: any) => {
      const alert = await tx.alert.findFirst({
        where,
        include: this.includeForRead(),
      });
      if (!alert) {
        throw new AuthHttpException("ALERT_NOT_FOUND", "Alert was not found.", {
          status: 404,
        });
      }

      this.assertActiveTenantForMutation(alert, actor);

      const commentId = randomUUID();
      await tx.comment.create({
        data: {
          id: commentId,
          authorUserId: actor.actorId,
          alertId: alert.id,
          commentType,
          body: body.slice(0, 2000),
          createdAt: new Date(),
        },
      });

      await this.audit.record(
        {
          actorDomain: "CUSTOMER",
          actorUserId: actor.actorId,
          tenantId: actor.tenantId,
          organizationId: actor.organizationId,
          action: "ALERT_COMMENT_ADDED",
          resourceType: "Alert",
          resourceId: alert.id,
          outcome: "SUCCESS",
          correlationId,
          metadata: { commentId, commentType },
        },
        tx,
      );

      const updated = await tx.alert.findFirst({
        where: { id: alert.id },
        include: this.includeForRead(),
      });
      if (!updated) {
        throw new Error("Updated Alert could not be reloaded inside its transaction.");
      }
      return this.toAlertResponse(updated);
    });
  }

  public async addEvidence(
    alertId: string,
    input: {
      readonly fileName: string;
      readonly mediaType: string;
      readonly summary?: string;
    },
    actor: ResolvedCustomerActorContext,
    correlationId?: string,
  ) {
    if (!isValidUuid(alertId)) {
      throw new AuthHttpException("ALERT_NOT_FOUND", "Alert was not found.", {
        status: 404,
      });
    }
    const rawName = typeof input?.fileName === "string" ? input.fileName.trim() : "";
    const safeName = rawName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 200);
    if (!safeName) {
      throw new AuthHttpException(
        "EVIDENCE_FILENAME_REQUIRED",
        "A valid evidence file name is required.",
        { status: 422 },
      );
    }
    const mediaType = typeof input?.mediaType === "string" ? input.mediaType.trim() : "";
    if (!ALLOWED_EVIDENCE_MEDIA_TYPES.has(mediaType)) {
      throw new AuthHttpException(
        "EVIDENCE_MEDIA_TYPE_UNSUPPORTED",
        "Unsupported evidence media type. Allowed: application/pdf, text/csv, text/plain, image/png, image/jpeg.",
        { status: 422 },
      );
    }

    const where = this.scopedAlertWhere(alertId, actor);
    if (!where) {
      throw new AuthHttpException("ALERT_NOT_FOUND", "Alert was not found.", {
        status: 404,
      });
    }

    return await this.prisma.$transaction(async (tx: any) => {
      const alert = await tx.alert.findFirst({
        where,
        include: this.includeForRead(),
      });
      if (!alert) {
        throw new AuthHttpException("ALERT_NOT_FOUND", "Alert was not found.", {
          status: 404,
        });
      }

      this.assertActiveTenantForMutation(alert, actor);

      const now = new Date();
      const evidenceId = randomUUID();
      const contentPayload = `${safeName}:${input?.summary ?? ""}:${now.toISOString()}`;
      const sha256 = createHash("sha256").update(contentPayload).digest("hex");
      const sizeBytes = BigInt(Buffer.byteLength(contentPayload, "utf8"));

      await tx.evidence.create({
        data: {
          id: evidenceId,
          uploadedByUserId: actor.actorId,
          alertId: alert.id,
          createdAt: now,
        },
      });

      await tx.evidenceVersion.create({
        data: {
          id: randomUUID(),
          evidenceId,
          versionNo: 1,
          storageKey: `private/orgs/${actor.organizationId}/alerts/${alert.id}/${evidenceId}/v1`,
          fileName: safeName,
          mediaType,
          sizeBytes,
          sha256,
          scanStatus: "PENDING",
          uploadedAt: now,
        },
      });

      await this.audit.record(
        {
          actorDomain: "CUSTOMER",
          actorUserId: actor.actorId,
          tenantId: actor.tenantId,
          organizationId: actor.organizationId,
          action: "ALERT_EVIDENCE_ADDED",
          resourceType: "Alert",
          resourceId: alert.id,
          outcome: "SUCCESS",
          correlationId,
          metadata: { evidenceId, fileName: safeName, mediaType },
        },
        tx,
      );

      const updated = await tx.alert.findFirst({
        where: { id: alert.id },
        include: this.includeForRead(),
      });
      if (!updated) {
        throw new Error("Updated Alert could not be reloaded inside its transaction.");
      }
      return this.toAlertResponse(updated);
    });
  }

  private buildSimplePdfBase64(lines: readonly string[]): string {
    const escaped = lines.slice(0, 45).map((line) =>
      line.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)"),
    );
    const streamCommands = [
      "BT",
      "/F1 10 Tf",
      "40 760 Td",
      ...escaped.flatMap((line, i) => (i === 0 ? [`(${line}) Tj`] : ["0 -15 Td", `(${line}) Tj`])),
      "ET",
    ].join("\n");

    const objects = [
      "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
      "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
      "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n",
      `4 0 obj << /Length ${Buffer.byteLength(streamCommands, "utf8")} >> stream\n${streamCommands}\nendstream endobj\n`,
      "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
    ];

    let body = "%PDF-1.4\n";
    const offsets: number[] = [0];
    for (const obj of objects) {
      offsets.push(Buffer.byteLength(body, "utf8"));
      body += obj;
    }
    const xrefOffset = Buffer.byteLength(body, "utf8");
    body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i < offsets.length; i++) {
      body += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    }
    body += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
    return Buffer.from(body, "utf8").toString("base64");
  }

  private assertActiveTenantForMutation(
    alert: any,
    actor: ResolvedCustomerActorContext,
  ): void {
    const tenantState =
      alert?.kpiAssignmentByAssignmentId?.organizationByOrganizationId
        ?.tenantByTenantId?.lifecycleState ?? actor.tenantLifecycleState ?? "ACTIVE";
    if (tenantState === "SUSPENDED") {
      throw new AuthHttpException(
        "TENANT_SUSPENDED",
        "Alert mutations are blocked while the tenant is SUSPENDED (D-033).",
        { status: 403 },
      );
    }
    if (tenantState === "DEACTIVATED") {
      throw new AuthHttpException(
        "TENANT_DEACTIVATED",
        "Alert mutations are blocked because the tenant is DEACTIVATED (D-042).",
        { status: 403 },
      );
    }
  }

  private async resolveRootCauseCategoryId(
    tx: any,
    organizationId: string,
    actorId: string,
    categoryId?: string | null,
    categoryName?: string | null,
  ): Promise<string> {
    if (categoryId && isValidUuid(categoryId)) {
      const found = await tx.rootCauseCategory.findFirst({
        where: { id: categoryId, organizationId, status: "ACTIVE" },
        select: { id: true },
      });
      if (found) return found.id;
    }

    const normalizedName =
      typeof categoryName === "string" && categoryName.trim().length > 0
        ? categoryName.trim()
        : null;

    if (normalizedName) {
      const byName = await tx.rootCauseCategory.findFirst({
        where: { organizationId, name: normalizedName, status: "ACTIVE" },
        select: { id: true },
      });
      if (byName) return byName.id;

      if (
        (SEEDED_ROOT_CAUSE_CATEGORIES as readonly string[]).includes(normalizedName)
      ) {
        const created = await tx.rootCauseCategory.create({
          data: {
            id: randomUUID(),
            organizationId,
            createdByUserId: actorId,
            name: normalizedName,
            isDefault: true,
            status: "ACTIVE",
            createdAt: new Date(),
          },
          select: { id: true },
        });
        return created.id;
      }
    }

    throw new AuthHttpException(
      "ROOT_CAUSE_CATEGORY_NOT_FOUND",
      "A valid active root cause category is required.",
      { status: 422 },
    );
  }

  private escapeCsvCell(value: string): string {
    const neutralized = /^[=+\-@]/.test(value) ? `'${value}` : value;
    if (/[",\r\n]/.test(neutralized)) {
      return `"${neutralized.replace(/"/g, '""')}"`;
    }
    return neutralized;
  }

  private async transition(
    alertId: string,
    action: AlertAction,
    actor: ResolvedCustomerActorContext,
    details: { resolutionReason?: string },
    correlationId?: string,
  ) {
    const actionName =
      action === "ACKNOWLEDGE" ? "ALERT_ACKNOWLEDGED" : "ALERT_RESOLVED";

    try {
      if (!isValidUuid(alertId)) {
        throw new AuthHttpException("ALERT_NOT_FOUND", "Alert was not found.", {
          status: 404,
        });
      }
      const where = this.scopedAlertWhere(alertId, actor);
      if (!where) {
        throw new AuthHttpException("ALERT_NOT_FOUND", "Alert was not found.", {
          status: 404,
        });
      }

      return await this.prisma.$transaction(async (tx: any) => {
        const alert = await tx.alert.findFirst({
          where,
          include: this.includeForRead(),
        });
        if (!alert) {
          throw new AuthHttpException("ALERT_NOT_FOUND", "Alert was not found.", {
            status: 404,
          });
        }

        const lifecycleRecord = this.toLifecycleRecord(alert);
        const result = transitionAlert(
          lifecycleRecord,
          action,
          actor,
          {
            ...details,
            followUpRecord: lifecycleRecord.followUpRecord,
            tenantLifecycleState: lifecycleRecord.tenantLifecycleState,
          },
          new Date(),
        );

        const data =
          action === "ACKNOWLEDGE"
            ? {
                lifecycleState: result.state,
                acknowledgedByUserId: result.acknowledgedByUserId,
                acknowledgedAt: result.acknowledgedAt,
              }
            : {
                lifecycleState: result.state,
                resolvedByUserId: result.resolvedByUserId,
                resolvedAt: result.resolvedAt,
                resolutionReason: result.resolutionReason,
              };

        const changed = await tx.alert.updateMany({
          where: {
            id: alert.id,
            lifecycleState: alert.lifecycleState,
          },
          data,
        });
        if (changed.count !== 1) {
          throw new AuthHttpException(
            "ALERT_CONCURRENT_MODIFICATION",
            "The alert changed during this operation. Reload it and try again.",
            { status: 409 },
          );
        }

        await this.audit.record(
          {
            actorDomain: "CUSTOMER",
            actorUserId: actor.actorId,
            tenantId: actor.tenantId,
            organizationId: actor.organizationId,
            action: actionName,
            resourceType: "Alert",
            resourceId: alert.id,
            outcome: "SUCCESS",
            correlationId,
            metadata: {
              previousState: alert.lifecycleState,
              nextState: result.state,
            },
          },
          tx,
        );

        const updated = await tx.alert.findFirst({
          where: { id: alert.id },
          include: this.includeForRead(),
        });
        if (!updated) {
          throw new Error("Updated Alert could not be reloaded inside its transaction.");
        }
        return this.toAlertResponse(updated);
      });
    } catch (error) {
      if (!(error instanceof AuthHttpException) && !(error instanceof AlertLifecycleError)) {
        throw error;
      }

      const code =
        error instanceof AlertLifecycleError ? error.code : error.errorCode;
      const message = error.message;
      // Never manufacture an AuditEvent with missing trusted customer ownership.
      // The global auth guard normally guarantees these fields; this service also
      // fails closed when called directly with an incomplete context.
      if (actor.actorId && actor.tenantId && actor.organizationId) {
        await this.audit.record({
          actorDomain: "CUSTOMER",
          actorUserId: actor.actorId,
          tenantId: actor.tenantId,
          organizationId: actor.organizationId,
          action: action === "ACKNOWLEDGE"
            ? "ALERT_ACKNOWLEDGEMENT_DENIED"
            : "ALERT_RESOLUTION_DENIED",
          resourceType: "Alert",
          resourceId: isValidUuid(alertId) ? alertId : undefined,
          outcome: code === "ALERT_CONCURRENT_MODIFICATION" ? "FAILED" : "DENIED",
          reason: code,
          correlationId,
          metadata: { attemptedAction: action },
        });
      }

      if (error instanceof AuthHttpException) throw error;
      const status = error.code === "FORBIDDEN"
        ? 403
        : error.code === "INVALID_TRANSITION"
          ? 409
          : 422;
      const mappedCode = error.code === "FORBIDDEN" ? "SCOPE_DENIED" : error.code;
      throw new AuthHttpException(mappedCode, message, { status });
    }
  }

  private toLifecycleRecord(alert: any): AlertLifecycleRecord {
    const assignment = alert.kpiAssignmentByAssignmentId;
    const organization = assignment.organizationByOrganizationId;
    const team = assignment.teamByTargetTeamId;
    const followUp = alert.followUpRecordByAlertId;

    return {
      id: alert.id,
      tenantId: organization.tenantId,
      organizationId: assignment.organizationId,
      organizationUnitId:
        assignment.targetOrganizationUnitId ?? team?.organizationUnitId ?? "",
      teamId: assignment.targetTeamId ?? "",
      assignedMemberUserId: assignment.targetMemberUserId ?? null,
      lifecycleState: alert.lifecycleState,
      followUpRequired: alert.followUpRequired,
      followUpRecord: followUp
        ? {
            id: followUp.id,
            alertId: followUp.alertId,
            status: followUp.status,
            updatedByUserId: followUp.updatedByUserId,
            completedAt:
              followUp.status === "COMPLETED" ? followUp.updatedAt : null,
          }
        : null,
      followUpStatus: followUp?.status ?? null,
      tenantLifecycleState: organization.tenantByTenantId.lifecycleState,
    };
  }

  private toAlertResponse(alert: any) {
    const assignment = alert.kpiAssignmentByAssignmentId;
    const breach = alert.kpiBreachByKpiBreachId;
    const followUp = alert.followUpRecordByAlertId;
    const rootCause = alert.rootCauseRecordByAlertId;

    return {
      id: alert.id,
      lifecycleState: alert.lifecycleState,
      createdAt: alert.createdAt,
      acknowledgedAt: alert.acknowledgedAt,
      resolvedAt: alert.resolvedAt,
      resolutionReason: alert.resolutionReason,
      escalationLevel: alert.escalationLevel,
      followUpRequired: alert.followUpRequired,
      breach: breach
        ? {
            id: breach.id,
            type: breach.breachType,
            detectedAt: breach.detectedAt,
            configVersion: breach.configVersion,
          }
        : null,
      assignment: {
        id: assignment.id,
        targetType: assignment.targetType,
        organizationUnitId: assignment.targetOrganizationUnitId,
        teamId: assignment.targetTeamId,
        memberUserId: assignment.targetMemberUserId,
      },
      followUp: followUp
        ? {
            id: followUp.id,
            status: followUp.status,
            summary: followUp.summary,
            requiredForResolution: followUp.requiredForResolution,
            updatedAt: followUp.updatedAt,
          }
        : null,
      rootCause: rootCause
        ? {
            id: rootCause.id,
            category: rootCause.rootCauseCategoryByCategoryId?.name ?? null,
            note: rootCause.note,
            updatedAt: rootCause.updatedAt,
          }
        : null,
      escalations: (alert.alertEscalationByAlertId ?? []).map((esc: any) => ({
        id: esc.id,
        escalationLevel: esc.escalationLevel,
        escalatedAt: esc.escalatedAt,
        reason: esc.reason,
      })),
      comments: (alert.commentByAlertId ?? []).map((c: any) => ({
        id: c.id,
        commentType: c.commentType,
        body: c.body,
        authorUserId: c.authorUserId,
        authorName: c.userByAuthorUserId?.displayName ?? null,
        createdAt: c.createdAt,
      })),
      evidence: (alert.evidenceByAlertId ?? []).map((ev: any) => {
        const latest = ev.evidenceVersionByEvidenceId?.[0];
        return {
          id: ev.id,
          uploadedByName: ev.userByUploadedByUserId?.displayName ?? null,
          createdAt: ev.createdAt,
          fileName: latest?.fileName ?? null,
          mediaType: latest?.mediaType ?? null,
          sizeBytes: latest ? Number(latest.sizeBytes) : 0,
          scanStatus: latest?.scanStatus ?? "PENDING",
        };
      }),
    };
  }
}
