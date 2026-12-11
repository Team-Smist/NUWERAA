import { Injectable } from "@nestjs/common";
import {
  AlertLifecycleError,
  transitionAlert,
  type AlertAction,
  type AlertLifecycleRecord,
  type ResolvedCustomerActorContext,
} from "@nuweraa/shared";
import { AuthAuditService } from "../auth/auth-audit.service";
import { AuthHttpException, isValidUuid } from "../auth/auth.exception";
import { PrismaService } from "../prisma/prisma.service";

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
} as const;

@Injectable()
export class AlertsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuthAuditService,
  ) {}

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
    };
  }
}
