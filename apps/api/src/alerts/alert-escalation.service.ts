import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { AuthAuditService } from "../auth/auth-audit.service";
import { PrismaService } from "../prisma/prisma.service";
import { WorkerRuntimeService } from "../worker/worker-runtime.service";

export const ESCALATION_THRESHOLDS_MINUTES = {
  LEVEL_1_ADMIN: 60,
  LEVEL_2_SUPER_ADMIN: 60 + 4 * 60, // 300 minutes (60m + 4h)
} as const;

export const MAX_NOTIFICATION_RETRIES = 3;

export interface NotificationChannelSender {
  sendEmail(input: {
    readonly recipientUserId: string;
    readonly title: string;
    readonly bodySummary: string;
  }): Promise<{ ok: true } | { ok: false; failureCode: string }>;
}

@Injectable()
export class AlertEscalationService implements OnModuleInit, OnModuleDestroy {
  public static readonly ESCALATION_JOB_ID = "member-04-alert-escalation" as const;
  private readonly logger = new Logger(AlertEscalationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuthAuditService,
    @Optional() private readonly workerRuntime?: WorkerRuntimeService,
  ) {}

  public onModuleInit(): void {
    if (!this.workerRuntime) return;
    this.workerRuntime.registerJob({
      id: AlertEscalationService.ESCALATION_JOB_ID,
      name: "Alert UTC Escalation Sweep",
      intervalMs: 60_000,
      handler: async () => {
        await this.evaluatePendingEscalations(new Date());
      },
    });
  }

  public onModuleDestroy(): void {
    this.workerRuntime?.unregisterJob(AlertEscalationService.ESCALATION_JOB_ID);
  }

  /**
   * Computes the target escalation level from UTC elapsed minutes since alert creation.
   * Level 0: immediate (Team Leader)
   * Level 1: >= 60 minutes unacknowledged (Admin)
   * Level 2: >= 300 minutes (60m + 4h) unacknowledged (Super Admin)
   */
  public computeTargetEscalationLevel(createdAt: Date, now: Date): number {
    const elapsedMinutes = Math.max(0, (now.getTime() - createdAt.getTime()) / 60_000);
    if (elapsedMinutes >= ESCALATION_THRESHOLDS_MINUTES.LEVEL_2_SUPER_ADMIN) {
      return 2;
    }
    if (elapsedMinutes >= ESCALATION_THRESHOLDS_MINUTES.LEVEL_1_ADMIN) {
      return 1;
    }
    return 0;
  }

  /**
   * Idempotently records initial Level 0 Team Leader notification when an Alert is created.
   */
  public async notifyInitialTeamLeader(
    params: {
      readonly alertId: string;
      readonly organizationId: string;
      readonly targetTeamId?: string | null;
      readonly targetMemberUserId?: string | null;
      readonly breachType: string;
      readonly createdAt: Date;
    },
    tx?: any,
  ): Promise<{ escalationCreated: boolean; notificationId: string | null }> {
    const db = tx ?? this.prisma;
    const existing = await db.alertEscalation.findFirst({
      where: { alertId: params.alertId, escalationLevel: 0 },
    });
    if (existing) {
      return { escalationCreated: false, notificationId: null };
    }

    const recipientUserId = await this.resolveRecipientUserId(
      db,
      params.organizationId,
      0,
      params.targetTeamId ?? null,
      null,
      params.targetMemberUserId ?? null,
    );

    if (!recipientUserId) {
      return { escalationCreated: false, notificationId: null };
    }

    await db.alertEscalation.create({
      data: {
        id: randomUUID(),
        alertId: params.alertId,
        recipientUserId,
        escalationLevel: 0,
        escalatedAt: params.createdAt,
        reason: `Initial ${params.breachType} KPI breach alert notification`,
      },
    });

    const notificationId = await this.createNotificationWithInitialDelivery(
      db,
      {
        recipientUserId,
        notificationType: "ALERT_OPENED",
        title: `New ${params.breachType} KPI Alert`,
        bodySummary: `Alert ${params.alertId} requires Team Leader acknowledgement.`,
        createdAt: params.createdAt,
      },
    );

    return { escalationCreated: true, notificationId };
  }

  /**
   * Evaluates all OPEN alerts in ACTIVE tenants and idempotently advances escalations
   * at 60-minute (Admin) and +4-hour (Super Admin) UTC thresholds.
   */
  public async evaluatePendingEscalations(
    now: Date = new Date(),
    emailSender?: NotificationChannelSender,
  ): Promise<{ processedAlerts: number; escalationsCreated: number }> {
    const openAlerts = await this.prisma.alert.findMany({
      where: {
        lifecycleState: "OPEN",
        kpiAssignmentByAssignmentId: {
          is: {
            organizationByOrganizationId: {
              is: {
                tenantByTenantId: {
                  is: { lifecycleState: "ACTIVE" },
                },
              },
            },
          },
        },
      },
      include: {
        kpiAssignmentByAssignmentId: {
          include: {
            organizationByOrganizationId: true,
          },
        },
      },
      take: 500,
    });

    let escalationsCreated = 0;

    for (const alert of openAlerts) {
      const targetLevel = this.computeTargetEscalationLevel(
        new Date(alert.createdAt),
        now,
      );
      if (targetLevel <= alert.escalationLevel) {
        continue;
      }

      const assignment = alert.kpiAssignmentByAssignmentId;
      const organization = assignment?.organizationByOrganizationId;
      if (!assignment || !organization) {
        continue;
      }

      for (let level = alert.escalationLevel + 1; level <= targetLevel; level++) {
        const created = await this.prisma.$transaction(async (tx: any) => {
          const existing = await tx.alertEscalation.findFirst({
            where: { alertId: alert.id, escalationLevel: level },
          });
          if (existing) {
            return false;
          }

          const recipientUserId = await this.resolveRecipientUserId(
            tx,
            assignment.organizationId,
            level,
            assignment.targetTeamId ?? null,
            assignment.targetOrganizationUnitId ?? null,
            assignment.targetMemberUserId ?? null,
          );
          if (!recipientUserId) {
            return false;
          }

          const roleLabel = level === 1 ? "Admin" : "Super Admin";
          const reason =
            level === 1
              ? "Alert unacknowledged after 60 minutes (UTC)"
              : "Alert unacknowledged after 5 hours (60m + 4h UTC)";

          await tx.alertEscalation.create({
            data: {
              id: randomUUID(),
              alertId: alert.id,
              recipientUserId,
              escalationLevel: level,
              escalatedAt: now,
              reason,
            },
          });

          await tx.alert.updateMany({
            where: {
              id: alert.id,
              lifecycleState: "OPEN",
              escalationLevel: { lt: level },
            },
            data: { escalationLevel: level },
          });

          if (recipientUserId) {
            const notificationId = await this.createNotificationWithInitialDelivery(
              tx,
              {
                recipientUserId,
                notificationType: `ALERT_ESCALATED_L${level}`,
                title: `Escalated KPI Alert (Level ${level} · ${roleLabel})`,
                bodySummary: `${reason}. Alert ID: ${alert.id}.`,
                createdAt: now,
              },
            );

            if (emailSender && notificationId) {
              await this.deliverEmailWithRetry(
                tx,
                notificationId,
                recipientUserId,
                `Escalated KPI Alert (Level ${level})`,
                reason,
                emailSender,
                now,
              );
            }
          }

          await this.audit.record(
            {
              actorDomain: "SYSTEM",
              systemActorKey: "alert-escalation-scheduler",
              tenantId: organization.tenantId,
              organizationId: assignment.organizationId,
              action: "ALERT_ESCALATED",
              resourceType: "Alert",
              resourceId: alert.id,
              outcome: "SUCCESS",
              metadata: {
                escalationLevel: level,
                recipientUserId,
                reason,
              },
            },
            tx,
          );

          return true;
        });

        if (created) {
          escalationsCreated += 1;
        }
      }
    }

    return { processedAlerts: openAlerts.length, escalationsCreated };
  }

  /**
   * Executes email notification delivery with initial attempt (1) plus up to
   * MAX_NOTIFICATION_RETRIES (3) retries, persisting each NotificationDeliveryAttempt.
   */
  public async deliverEmailWithRetry(
    db: any,
    notificationId: string,
    recipientUserId: string,
    title: string,
    bodySummary: string,
    sender: NotificationChannelSender,
    now: Date = new Date(),
  ): Promise<{ delivered: boolean; attempts: number }> {
    const maxAttempts = 1 + MAX_NOTIFICATION_RETRIES; // initial + 3 retries = 4

    for (let attemptNo = 1; attemptNo <= maxAttempts; attemptNo++) {
      let result: { ok: true } | { ok: false; failureCode: string };
      try {
        result = await sender.sendEmail({
          recipientUserId,
          title,
          bodySummary,
        });
      } catch (err) {
        this.logger.warn(
          `Email delivery attempt ${attemptNo} threw for notification ${notificationId}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
        result = { ok: false, failureCode: "EMAIL_PROVIDER_EXCEPTION" };
      }

      const attemptTime = new Date(now.getTime() + (attemptNo - 1) * 1000);
      if (result.ok) {
        await db.notificationDeliveryAttempt.create({
          data: {
            id: randomUUID(),
            notificationId,
            channel: "EMAIL",
            attemptNo,
            status: "SENT",
            attemptedAt: attemptTime,
            retryAfterAt: null,
            failureCode: null,
          },
        });
        return { delivered: true, attempts: attemptNo };
      }

      const hasMoreRetries = attemptNo < maxAttempts;
      await db.notificationDeliveryAttempt.create({
        data: {
          id: randomUUID(),
          notificationId,
          channel: "EMAIL",
          attemptNo,
          status: hasMoreRetries ? "RETRY_SCHEDULED" : "FAILED",
          attemptedAt: attemptTime,
          retryAfterAt: hasMoreRetries
            ? new Date(attemptTime.getTime() + attemptNo * 60_000)
            : null,
          failureCode: result.failureCode,
        },
      });
    }

    return { delivered: false, attempts: maxAttempts };
  }

  private async createNotificationWithInitialDelivery(
    db: any,
    params: {
      readonly recipientUserId: string;
      readonly notificationType: string;
      readonly title: string;
      readonly bodySummary: string;
      readonly createdAt: Date;
    },
  ): Promise<string> {
    const notificationId = randomUUID();
    await db.notification.create({
      data: {
        id: notificationId,
        recipientUserId: params.recipientUserId,
        notificationType: params.notificationType,
        title: params.title,
        bodySummary: params.bodySummary,
        createdAt: params.createdAt,
      },
    });

    await db.notificationDeliveryAttempt.create({
      data: {
        id: randomUUID(),
        notificationId,
        channel: "IN_APP",
        attemptNo: 1,
        status: "SENT",
        attemptedAt: params.createdAt,
      },
    });

    return notificationId;
  }

  private async resolveRecipientUserId(
    db: any,
    organizationId: string,
    escalationLevel: number,
    targetTeamId: string | null,
    targetOrganizationUnitId: string | null,
    fallbackUserId: string | null,
  ): Promise<string | null> {
    if (
      escalationLevel === 0 &&
      targetTeamId &&
      db.teamLeaderAssignment?.findFirst
    ) {
      const tl = await db.teamLeaderAssignment.findFirst({
        where: {
          teamId: targetTeamId,
          status: "ACTIVE",
          userByTeamLeaderUserId: {
            is: {
              organizationId,
              accountStatus: "ACTIVE",
            },
          },
        },
        select: { teamLeaderUserId: true },
      });
      if (tl?.teamLeaderUserId) return tl.teamLeaderUserId;
    }

    if (
      escalationLevel === 1 &&
      targetOrganizationUnitId &&
      db.roleAssignmentScope?.findFirst
    ) {
      const adminScope = await db.roleAssignmentScope.findFirst({
        where: {
          organizationUnitId: targetOrganizationUnitId,
          roleAssignmentByRoleAssignmentId: {
            is: {
              role: "ADMIN",
              status: "ACTIVE",
              userByUserId: {
                is: {
                  organizationId,
                  accountStatus: "ACTIVE",
                },
              },
            },
          },
        },
        include: {
          roleAssignmentByRoleAssignmentId: {
            select: { userId: true },
          },
        },
      });
      if (adminScope?.roleAssignmentByRoleAssignmentId?.userId) {
        return adminScope.roleAssignmentByRoleAssignmentId.userId;
      }
    }

    const targetRole =
      escalationLevel === 0
        ? "TEAM_LEADER"
        : escalationLevel === 1
          ? "ADMIN"
          : "SUPER_ADMIN";

    if (db.user?.findFirst) {
      const roleUser = await db.user.findFirst({
        where: {
          organizationId,
          accountStatus: "ACTIVE",
          roleAssignmentByUserId: {
            some: {
              role: targetRole,
              status: "ACTIVE",
            },
          },
        },
        select: { id: true },
      });
      if (roleUser?.id) return roleUser.id;
    }

    return fallbackUserId;
  }
}
