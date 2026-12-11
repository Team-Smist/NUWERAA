import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import {
  canTransitionOperationalIncident,
  CreateOperationalIncidentRequestDto,
  ExecuteOperationalIncidentActionRequestDto,
  IncidentUpdateViewDto,
  isAllowlistedIncidentAction,
  isAllowlistedIncidentService,
  isPlatformIncidentMutationAllowed,
  isValidIncidentSeverity,
  OperationalIncidentAdvisoryResponseDto,
  OperationalIncidentListResponseDto,
  OperationalIncidentService,
  OperationalIncidentSeverity,
  OperationalIncidentStatus,
  OperationalIncidentUpdateType,
  OperationalIncidentViewDto,
  redactSensitiveString,
  redactSensitiveValue,
  ResolvedPlatformActorContext,
} from "@nuweraa/shared";
import { AiAdvisoryService } from "../ai/ai-advisory.service";
import { AuthAuditService } from "../auth/auth-audit.service";
import { resolveCorrelationUuid } from "../auth/auth.exception";
import { PrismaService } from "../prisma/prisma.service";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertValidUuid(value: string, fieldName: string): string {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!UUID_REGEX.test(trimmed)) {
    throw new BadRequestException(`${fieldName} must be a valid UUID.`);
  }
  return trimmed;
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return new Date(value).toISOString();
  return new Date().toISOString();
}

function mapIncidentRecord(row: any): OperationalIncidentViewDto {
  const updates: IncidentUpdateViewDto[] = Array.isArray(
    row.incidentUpdateByIncidentId,
  )
    ? row.incidentUpdateByIncidentId.map((upd: any) => ({
        id: String(upd.id),
        incidentId: String(upd.incidentId),
        authorOperatorId: String(upd.authorOperatorId),
        authorLabel:
          typeof upd.platformOperatorByAuthorOperatorId?.displayName === "string" &&
          upd.platformOperatorByAuthorOperatorId.displayName.trim().length > 0
            ? upd.platformOperatorByAuthorOperatorId.displayName.trim()
            : `Operator ${String(upd.authorOperatorId).slice(0, 8)}`,
        updateType: upd.updateType as OperationalIncidentUpdateType,
        note: redactSensitiveString(String(upd.note ?? "")),
        createdAt: toIso(upd.createdAt),
      }))
    : [];

  return {
    id: String(row.id),
    serviceName: row.serviceName as OperationalIncidentService,
    severity: row.severity as OperationalIncidentSeverity,
    status: row.status as OperationalIncidentStatus,
    title: redactSensitiveString(String(row.title ?? "")),
    openedAt: toIso(row.openedAt),
    resolvedAt: row.resolvedAt ? toIso(row.resolvedAt) : null,
    acknowledgedByOperatorId: row.acknowledgedByOperatorId ?? null,
    resolvedByOperatorId: row.resolvedByOperatorId ?? null,
    updates,
  };
}

/**
 * Member 05 Persisted Operational Incident Management (`DEMO_14`, `D-034`, `D-049`):
 * - Uses canonical M01-owned `OperationalIncident` and `IncidentUpdate` models via `PrismaService`.
 * - Enforces server-derived `PlatformOperator` roles/permissions (`PLATFORM_SUPER_ADMIN`,
 *   `OPERATIONS_AGENT` mutate; `SUPPORT_AGENT` read-only).
 * - Validates allowlisted services, severities, and lifecycle transitions (`OPEN -> ACKNOWLEDGED -> RESOLVED`).
 * - Emits append-only `AuditEvent` records for all incident creations, actions, denials, and advisories.
 */
@Injectable()
export class PlatformIncidentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly aiAdvisory: AiAdvisoryService,
    @Optional() private readonly audit?: AuthAuditService,
  ) {}

  public async listIncidents(): Promise<OperationalIncidentListResponseDto> {
    const rows = await this.prisma.operationalIncident.findMany({
      orderBy: { openedAt: "desc" },
      take: 50,
      include: {
        incidentUpdateByIncidentId: {
          orderBy: { createdAt: "asc" },
          include: {
            platformOperatorByAuthorOperatorId: {
              select: { id: true, displayName: true },
            },
          },
        },
      },
    });

    return {
      checkedAt: new Date().toISOString(),
      items: rows.map(mapIncidentRecord),
    };
  }

  public async createIncident(
    actor: ResolvedPlatformActorContext,
    dto: CreateOperationalIncidentRequestDto,
    options: { readonly correlationId?: string } = {},
  ): Promise<OperationalIncidentViewDto> {
    const traceId = resolveCorrelationUuid(options.correlationId);

    if (!isPlatformIncidentMutationAllowed(actor.role)) {
      await this.recordAudit({
        actor,
        action: "platform.incidents.create_denied",
        resourceId: traceId,
        outcome: "DENIED",
        reason: "PLATFORM_ROLE_INCIDENT_DENIED",
        correlationId: traceId,
        metadata: { actorRole: actor.role },
      });
      throw new ForbiddenException(
        `Platform role ${actor.role} is not authorized to open operational incidents.`,
      );
    }

    if (!isAllowlistedIncidentService(dto?.serviceName)) {
      throw new BadRequestException(
        "Incident serviceName must be one of: api, database, worker, scheduler, ai-adapter.",
      );
    }
    if (!isValidIncidentSeverity(dto?.severity)) {
      throw new BadRequestException(
        "Incident severity must be one of: LOW, MEDIUM, HIGH, CRITICAL.",
      );
    }
    const title = typeof dto?.title === "string" ? dto.title.trim() : "";
    if (title.length < 3 || title.length > 200) {
      throw new BadRequestException(
        "Incident title must be between 3 and 200 characters.",
      );
    }
    const note = typeof dto?.note === "string" ? dto.note.trim() : "";
    if (note.length < 3) {
      throw new BadRequestException(
        "Opening an incident requires an initial diagnostic note of at least 3 characters.",
      );
    }

    const now = new Date();
    const incidentId = randomUUID();
    const updateId = randomUUID();

    await this.prisma.$transaction(async (tx: any) => {
      await tx.operationalIncident.create({
        data: {
          id: incidentId,
          serviceName: dto.serviceName,
          severity: dto.severity,
          status: "OPEN",
          title,
          openedAt: now,
        },
      });
      await tx.incidentUpdate.create({
        data: {
          id: updateId,
          incidentId,
          authorOperatorId: actor.actorId,
          updateType: "OPENED",
          note,
          createdAt: now,
        },
      });
    });

    await this.recordAudit({
      actor,
      action: "platform.incidents.create",
      resourceId: incidentId,
      outcome: "SUCCESS",
      reason: `Opened ${dto.severity} incident for ${dto.serviceName}`,
      correlationId: traceId,
      metadata: {
        serviceName: dto.serviceName,
        severity: dto.severity,
        title,
      },
    });

    return this.getIncidentById(incidentId);
  }

  public async executeIncidentAction(
    actor: ResolvedPlatformActorContext,
    rawIncidentId: string,
    dto: ExecuteOperationalIncidentActionRequestDto,
    options: { readonly correlationId?: string } = {},
  ): Promise<OperationalIncidentViewDto> {
    const traceId = resolveCorrelationUuid(options.correlationId);
    const incidentId = assertValidUuid(rawIncidentId, "incidentId");

    if (!isPlatformIncidentMutationAllowed(actor.role)) {
      await this.recordAudit({
        actor,
        action: "platform.incidents.action_denied",
        resourceId: incidentId,
        outcome: "DENIED",
        reason: "PLATFORM_ROLE_INCIDENT_DENIED",
        correlationId: traceId,
        metadata: {
          actorRole: actor.role,
          requestedAction: String(dto?.action ?? ""),
        },
      });
      throw new ForbiddenException(
        `Platform role ${actor.role} has read-only incident visibility.`,
      );
    }

    if (!isAllowlistedIncidentAction(dto?.action)) {
      throw new BadRequestException(
        "Requested incident action is not allowlisted (ACKNOWLEDGE, ADD_NOTE, RESOLVE).",
      );
    }

    const note = typeof dto?.note === "string" ? dto.note.trim() : "";
    if (note.length < 3) {
      throw new BadRequestException(
        "Incident actions require an explicit note or reason of at least 3 characters.",
      );
    }

    const existing = await this.prisma.operationalIncident.findUnique({
      where: { id: incidentId },
    });
    if (!existing) {
      throw new NotFoundException(`Operational incident ${incidentId} not found.`);
    }

    const currentStatus = existing.status as OperationalIncidentStatus;
    if (!canTransitionOperationalIncident(currentStatus, dto.action)) {
      throw new BadRequestException(
        `Action ${dto.action} is not valid while incident status is ${currentStatus}.`,
      );
    }

    const now = new Date();
    const updateId = randomUUID();
    const nextStatus: OperationalIncidentStatus =
      dto.action === "ACKNOWLEDGE"
        ? "ACKNOWLEDGED"
        : dto.action === "RESOLVE"
          ? "RESOLVED"
          : currentStatus;
    const updateType: OperationalIncidentUpdateType =
      dto.action === "ACKNOWLEDGE"
        ? "ACKNOWLEDGED"
        : dto.action === "RESOLVE"
          ? "RESOLVED"
          : "NOTE";

    await this.prisma.$transaction(async (tx: any) => {
      await tx.operationalIncident.update({
        where: { id: incidentId },
        data: {
          status: nextStatus,
          ...(dto.action === "ACKNOWLEDGE"
            ? { acknowledgedByOperatorId: actor.actorId }
            : {}),
          ...(dto.action === "RESOLVE"
            ? { resolvedByOperatorId: actor.actorId, resolvedAt: now }
            : {}),
        },
      });
      await tx.incidentUpdate.create({
        data: {
          id: updateId,
          incidentId,
          authorOperatorId: actor.actorId,
          updateType,
          note,
          createdAt: now,
        },
      });
    });

    await this.recordAudit({
      actor,
      action: `platform.incidents.${dto.action.toLowerCase()}`,
      resourceId: incidentId,
      outcome: "SUCCESS",
      reason: note,
      correlationId: traceId,
      metadata: {
        action: dto.action,
        previousStatus: currentStatus,
        nextStatus,
        serviceName: existing.serviceName,
      },
    });

    return this.getIncidentById(incidentId);
  }

  public async generateAdvisorySummary(
    actor: ResolvedPlatformActorContext,
    rawIncidentId: string,
    options: { readonly correlationId?: string } = {},
  ): Promise<OperationalIncidentAdvisoryResponseDto> {
    const traceId = resolveCorrelationUuid(options.correlationId);
    const incidentId = assertValidUuid(rawIncidentId, "incidentId");

    const row = await this.prisma.operationalIncident.findUnique({
      where: { id: incidentId },
      include: {
        incidentUpdateByIncidentId: {
          orderBy: { createdAt: "asc" },
        },
      },
    });
    if (!row) {
      throw new NotFoundException(`Operational incident ${incidentId} not found.`);
    }

    const recentNotes = Array.isArray(row.incidentUpdateByIncidentId)
      ? row.incidentUpdateByIncidentId.map((upd: any) => String(upd.note ?? ""))
      : [];

    const advisory = await this.aiAdvisory.generatePlatformIncidentAdvisory(
      actor,
      {
        incidentId,
        serviceName: row.serviceName as OperationalIncidentService,
        severity: row.severity as OperationalIncidentSeverity,
        status: row.status as OperationalIncidentStatus,
        title: String(row.title ?? ""),
        recentNotes,
        correlationId: traceId,
      },
    );

    await this.recordAudit({
      actor,
      action: "platform.incidents.advisory_summary",
      resourceId: incidentId,
      outcome: "SUCCESS",
      reason: "Generated strictly advisory D-049 incident triage summary",
      correlationId: traceId,
      metadata: {
        isFallback: advisory.isFallback,
        providerModel: advisory.providerModel,
      },
    });

    return advisory;
  }

  private async getIncidentById(
    incidentId: string,
  ): Promise<OperationalIncidentViewDto> {
    const row = await this.prisma.operationalIncident.findUnique({
      where: { id: incidentId },
      include: {
        incidentUpdateByIncidentId: {
          orderBy: { createdAt: "asc" },
          include: {
            platformOperatorByAuthorOperatorId: {
              select: { id: true, displayName: true },
            },
          },
        },
      },
    });
    if (!row) {
      throw new NotFoundException(`Operational incident ${incidentId} not found.`);
    }
    return mapIncidentRecord(row);
  }

  private async recordAudit(params: {
    readonly actor: ResolvedPlatformActorContext;
    readonly action: string;
    readonly resourceId: string;
    readonly outcome: "SUCCESS" | "DENIED";
    readonly reason: string;
    readonly correlationId: string;
    readonly metadata: Record<string, unknown>;
  }): Promise<void> {
    if (!this.audit) {
      return;
    }
    await this.audit.record({
      actorDomain: "PLATFORM",
      actorPlatformOperatorId: params.actor.actorId,
      tenantId: null,
      organizationId: null,
      action: params.action,
      resourceType: "OperationalIncident",
      resourceId: params.resourceId,
      outcome: params.outcome,
      reason: params.reason,
      correlationId: params.correlationId,
      metadata: redactSensitiveValue(params.metadata) as Record<string, unknown>,
    });
  }
}
