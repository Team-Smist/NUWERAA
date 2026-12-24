import {
  AlertEscalationService,
  ESCALATION_THRESHOLDS_MINUTES,
  MAX_NOTIFICATION_RETRIES,
} from "./alert-escalation.service";

describe("AlertEscalationService", () => {
  it("computes UTC escalation levels at 0m, 60m (Admin), and +4h/300m (Super Admin)", () => {
    const service = new AlertEscalationService({} as any, { record: jest.fn() } as any);
    const createdAt = new Date("2026-12-10T00:00:00.000Z");

    expect(
      service.computeTargetEscalationLevel(
        createdAt,
        new Date("2026-12-10T00:59:59.000Z"),
      ),
    ).toBe(0);
    expect(
      service.computeTargetEscalationLevel(
        createdAt,
        new Date(createdAt.getTime() + ESCALATION_THRESHOLDS_MINUTES.LEVEL_1_ADMIN * 60_000),
      ),
    ).toBe(1);
    expect(
      service.computeTargetEscalationLevel(
        createdAt,
        new Date(
          createdAt.getTime() + ESCALATION_THRESHOLDS_MINUTES.LEVEL_2_SUPER_ADMIN * 60_000,
        ),
      ),
    ).toBe(2);
  });

  it("escalates OPEN alerts idempotently without creating duplicate escalations", async () => {
    const createdAt = new Date("2026-12-10T00:00:00.000Z");
    const now = new Date("2026-12-10T05:30:00.000Z"); // 330m -> level 2

    const alertRow: any = {
      id: "66666666-6666-4666-8666-666666666666",
      lifecycleState: "OPEN",
      createdAt,
      escalationLevel: 0,
      kpiAssignmentByAssignmentId: {
        organizationId: "33333333-3333-4333-8333-333333333333",
        targetTeamId: "55555555-5555-4555-8555-555555555555",
        targetOrganizationUnitId: "44444444-4444-4444-8444-444444444444",
        targetMemberUserId: null,
        organizationByOrganizationId: {
          tenantId: "22222222-2222-4222-8222-222222222222",
        },
      },
    };

    const escalations: any[] = [];
    const notifications: any[] = [];
    const auditRecord = jest.fn(async () => undefined);

    const tx = {
      alertEscalation: {
        findFirst: jest.fn(async ({ where }: any) =>
          escalations.find(
            (e) =>
              e.alertId === where.alertId &&
              e.escalationLevel === where.escalationLevel,
          ) ?? null,
        ),
        create: jest.fn(async ({ data }: any) => {
          escalations.push(data);
          return data;
        }),
      },
      alert: {
        updateMany: jest.fn(async ({ data }: any) => {
          alertRow.escalationLevel = data.escalationLevel;
          return { count: 1 };
        }),
      },
      notification: {
        create: jest.fn(async ({ data }: any) => {
          notifications.push(data);
          return data;
        }),
      },
      notificationDeliveryAttempt: {
        create: jest.fn(async ({ data }: any) => data),
      },
      adminScopeAssignment: {
        findFirst: jest.fn(async () => ({
          userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        })),
      },
      user: {
        findFirst: jest.fn(async () => ({
          id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        })),
      },
    };

    const prisma: any = {
      alert: {
        findMany: jest.fn(async () => [alertRow]),
      },
      $transaction: jest.fn(async (fn: any) => fn(tx)),
    };

    const service = new AlertEscalationService(prisma, { record: auditRecord } as any);

    const firstRun = await service.evaluatePendingEscalations(now);
    expect(firstRun).toEqual({ processedAlerts: 1, escalationsCreated: 2 });
    expect(escalations).toHaveLength(2);
    expect(escalations.map((e) => e.escalationLevel)).toEqual([1, 2]);
    expect(alertRow.escalationLevel).toBe(2);
    expect(notifications).toHaveLength(2);
    expect(auditRecord).toHaveBeenCalledTimes(2);

    // Second run at same timestamp must be a no-op
    const secondRun = await service.evaluatePendingEscalations(now);
    expect(secondRun).toEqual({ processedAlerts: 1, escalationsCreated: 0 });
    expect(escalations).toHaveLength(2);
  });

  it("caps email delivery attempts at initial attempt plus 3 retries", async () => {
    const attempts: any[] = [];
    const db = {
      notificationDeliveryAttempt: {
        create: jest.fn(async ({ data }: any) => {
          attempts.push(data);
          return data;
        }),
      },
    };
    const service = new AlertEscalationService({} as any, { record: jest.fn() } as any);

    const res = await service.deliverEmailWithRetry(
      db,
      "notif-1",
      "user-1",
      "Escalated",
      "Summary",
      {
        sendEmail: jest.fn(async () => ({ ok: false as const, failureCode: "SMTP_TIMEOUT" })),
      },
      new Date("2026-12-10T01:00:00.000Z"),
    );

    expect(res).toEqual({
      delivered: false,
      attempts: 1 + MAX_NOTIFICATION_RETRIES,
    });
    expect(attempts).toHaveLength(4);
    expect(attempts.map((a) => a.attemptNo)).toEqual([1, 2, 3, 4]);
    expect(attempts[0].status).toBe("RETRY_SCHEDULED");
    expect(attempts[3].status).toBe("FAILED");
    expect(attempts[3].retryAfterAt).toBeNull();
  });

  it("registers and unregisters the UTC escalation job on WorkerRuntimeService", () => {
    const workerRuntime: any = {
      registerJob: jest.fn(),
      unregisterJob: jest.fn(),
    };
    const service = new AlertEscalationService(
      {} as any,
      { record: jest.fn() } as any,
      workerRuntime,
    );
    service.onModuleInit();
    expect(workerRuntime.registerJob).toHaveBeenCalledWith(
      expect.objectContaining({
        id: AlertEscalationService.ESCALATION_JOB_ID,
        intervalMs: 60_000,
      }),
    );
    service.onModuleDestroy();
    expect(workerRuntime.unregisterJob).toHaveBeenCalledWith(
      AlertEscalationService.ESCALATION_JOB_ID,
    );
  });
});
