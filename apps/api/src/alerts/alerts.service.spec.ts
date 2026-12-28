import { AlertLifecycleError } from "@nuweraa/shared";
import { AlertsService } from "./alerts.service";
import { AuthHttpException } from "../auth/auth.exception";

describe("AlertsService", () => {
  const actor = {
    domain: "CUSTOMER" as const,
    actorId: "11111111-1111-4111-8111-111111111111",
    tenantId: "22222222-2222-4222-8222-222222222222",
    organizationId: "33333333-3333-4333-8333-333333333333",
    role: "TEAM_LEADER" as const,
    permissionCodes: ["VIEW", "UPDATE"] as const,
    organizationUnitScopeIds: ["44444444-4444-4444-8444-444444444444"],
    teamScopeIds: ["55555555-5555-4555-8555-555555555555"],
  };

  const alertFixture = () => ({
    id: "66666666-6666-4666-8666-666666666666",
    lifecycleState: "OPEN",
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
    acknowledgedAt: null,
    resolvedAt: null,
    resolutionReason: null,
    escalationLevel: 0,
    followUpRequired: true,
    kpiAssignmentByAssignmentId: {
      id: "77777777-7777-4777-8777-777777777777",
      organizationId: actor.organizationId,
      targetType: "TEAM",
      targetOrganizationUnitId: actor.organizationUnitScopeIds[0],
      targetTeamId: actor.teamScopeIds[0],
      targetMemberUserId: null,
      organizationByOrganizationId: {
        tenantId: actor.tenantId,
        tenantByTenantId: { lifecycleState: "ACTIVE" },
      },
      teamByTargetTeamId: { organizationUnitId: actor.organizationUnitScopeIds[0] },
    },
    kpiBreachByKpiBreachId: {
      id: "88888888-8888-4888-8888-888888888888",
      breachType: "CRITICAL",
      detectedAt: new Date("2026-12-01T00:00:00.000Z"),
      configVersion: "v1.0.0",
    },
    followUpRecordByAlertId: null,
    rootCauseRecordByAlertId: null,
  });

  const createHarness = (overrides: {
    row?: any;
    updateCount?: number;
  } = {}) => {
    let row: any = overrides.row ?? alertFixture();
    const tx = {
      alert: {
        findFirst: jest.fn(async (_query: any) => row),
        updateMany: jest.fn(async ({ data }: any) => {
          if (overrides.updateCount === 0) return { count: 0 };
          row = { ...row, ...data };
          return { count: 1 };
        }),
      },
    };
    const prisma = {
      alert: {
        findMany: jest.fn(async (_query: any) => [row]),
        findFirst: jest.fn(async (_query: any) => row),
      },
      $transaction: jest.fn(async (callback: (client: any) => Promise<unknown>) =>
        callback(tx),
      ),
    };
    const audit = { record: jest.fn(async (_event: any, _tx?: any) => undefined) };
    return {
      service: new AlertsService(prisma as any, audit as any),
      prisma,
      tx,
      audit,
      getRow: () => row,
    };
  };

  it("scopes Team Leader inbox queries to the resolved team and organization", async () => {
    const h = createHarness();
    await h.service.listForActor(actor);
    const query = h.prisma.alert.findMany.mock.calls[0]?.[0] as any;
    expect(query.where.kpiAssignmentByAssignmentId.is.organizationId).toBe(
      actor.organizationId,
    );
    expect(
      query.where.kpiAssignmentByAssignmentId.is.targetTeamId.in,
    ).toEqual([actor.teamScopeIds[0]]);
    expect(query.take).toBe(100);
  });

  it("acknowledges an OPEN alert and writes the audit event in the same transaction", async () => {
    const h = createHarness();
    const result = await h.service.acknowledge(
      alertFixture().id,
      actor,
      "99999999-9999-4999-8999-999999999999",
    );
    expect(result.lifecycleState).toBe("ACKNOWLEDGED");
    expect(h.tx.alert.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: alertFixture().id, lifecycleState: "OPEN" },
        data: expect.objectContaining({
          lifecycleState: "ACKNOWLEDGED",
          acknowledgedByUserId: actor.actorId,
        }),
      }),
    );
    expect(h.audit.record).toHaveBeenCalledTimes(1);
    expect(h.audit.record.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        action: "ALERT_ACKNOWLEDGED",
        outcome: "SUCCESS",
        actorUserId: actor.actorId,
        tenantId: actor.tenantId,
        organizationId: actor.organizationId,
      }),
    );
    expect(h.audit.record.mock.calls[0][1]).toBe(h.tx);
  });

  it("rejects resolution until the persisted mandatory follow-up is COMPLETED", async () => {
    const row: any = alertFixture();
    row.lifecycleState = "ACKNOWLEDGED";
    const h = createHarness({ row });
    await expect(
      h.service.resolve(alertFixture().id, "Investigated", actor),
    ).rejects.toBeInstanceOf(AuthHttpException);
    expect(h.tx.alert.updateMany).not.toHaveBeenCalled();
    expect(h.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ALERT_RESOLUTION_DENIED",
        outcome: "DENIED",
        reason: "FOLLOW_UP_INCOMPLETE",
      }),
    );
  });

  it("resolves an ACKNOWLEDGED alert only after a persisted completed follow-up", async () => {
    const row: any = alertFixture();
    row.lifecycleState = "ACKNOWLEDGED";
    row.followUpRecordByAlertId = {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      alertId: row.id,
      updatedByUserId: actor.actorId,
      status: "COMPLETED",
      summary: "Corrective action completed",
      requiredForResolution: true,
      updatedAt: new Date("2026-12-02T00:00:00.000Z"),
    };
    const h = createHarness({ row });
    const result = await h.service.resolve(row.id, "Verified corrective action", actor);
    expect(result.lifecycleState).toBe("RESOLVED");
    expect(result.resolutionReason).toBe("Verified corrective action");
    expect(h.audit.record.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        action: "ALERT_RESOLVED",
        outcome: "SUCCESS",
      }),
    );
  });

  it("uses optimistic state matching to reject concurrent acknowledgement attempts", async () => {
    const h = createHarness({ updateCount: 0 });
    await expect(
      h.service.acknowledge(alertFixture().id, actor),
    ).rejects.toMatchObject({ errorCode: "ALERT_CONCURRENT_MODIFICATION" });
    expect(h.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        outcome: "FAILED",
        reason: "ALERT_CONCURRENT_MODIFICATION",
      }),
    );
  });

  it("does not expose alerts outside the resolved Member assignment", async () => {
    const member = {
      ...actor,
      role: "MEMBER" as const,
      teamScopeIds: [],
    };
    const h = createHarness();
    await h.service.getForActor(alertFixture().id, member);
    expect(h.prisma.alert.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          kpiAssignmentByAssignmentId: {
            is: expect.objectContaining({
              organizationId: member.organizationId,
              targetMemberUserId: member.actorId,
            }),
          },
        }),
      }),
    );
  });

  it("denies a Member resolution even when the alert is otherwise in scope", async () => {
    const member = {
      ...actor,
      role: "MEMBER" as const,
      permissionCodes: ["VIEW", "UPDATE"] as const,
    };
    const row: any = alertFixture();
    row.lifecycleState = "ACKNOWLEDGED";
    row.followUpRecordByAlertId = {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      alertId: row.id,
      updatedByUserId: actor.actorId,
      status: "COMPLETED",
      summary: "Done",
      requiredForResolution: true,
      updatedAt: new Date(),
    };
    row.kpiAssignmentByAssignmentId.targetMemberUserId = member.actorId;
    const h = createHarness({ row });
    await expect(
      h.service.resolve(row.id, "No longer breached", member),
    ).rejects.toMatchObject({ errorCode: "SCOPE_DENIED" });
    expect(h.tx.alert.updateMany).not.toHaveBeenCalled();
  });

  it("fails closed when a customer actor context is incomplete", async () => {
    const incomplete = { ...actor, tenantId: "", organizationId: "" };
    const h = createHarness();
    expect(await h.service.listForActor(incomplete)).toEqual([]);
    await expect(
      h.service.acknowledge(alertFixture().id, incomplete),
    ).rejects.toMatchObject({ errorCode: "ALERT_NOT_FOUND" });
  });

  it("idempotently creates an Alert from a KPIBreach and records SYSTEM AuditEvent", async () => {
    const alerts: any[] = [];
    const auditRecord = jest.fn(async () => undefined);
    const db: any = {
      alert: {
        findUnique: jest.fn(async ({ where }: any) =>
          alerts.find((a) => a.kpiBreachId === where.kpiBreachId) ?? null,
        ),
        create: jest.fn(async ({ data }: any) => {
          alerts.push(data);
          return data;
        }),
      },
    };
    const service = new AlertsService({} as any, { record: auditRecord } as any);

    const breach = {
      id: "88888888-8888-4888-8888-888888888888",
      breachType: "CRITICAL",
      detectedAt: new Date("2026-12-10T00:00:00.000Z"),
      configVersion: "v1.0.0",
    };

    const first = await service.createAlertFromBreach({
      tenantId: actor.tenantId,
      organizationId: actor.organizationId,
      assignmentId: "77777777-7777-4777-8777-777777777777",
      observationId: "99999999-9999-4999-8999-999999999999",
      breach,
      tx: db,
    });
    expect(first.created).toBe(true);
    expect(alerts).toHaveLength(1);
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        actorDomain: "SYSTEM",
        action: "ALERT_CREATED",
        resourceType: "Alert",
        resourceId: first.alertId,
      }),
      db,
    );

    const second = await service.createAlertFromBreach({
      tenantId: actor.tenantId,
      organizationId: actor.organizationId,
      assignmentId: "77777777-7777-4777-8777-777777777777",
      observationId: "99999999-9999-4999-8999-999999999999",
      breach,
      tx: db,
    });
    expect(second).toEqual({ created: false, alertId: first.alertId });
    expect(alerts).toHaveLength(1);
  });

  it("upserts follow-up and root cause transactionally and rejects blank root cause note", async () => {
    const row: any = alertFixture();
    row.lifecycleState = "ACKNOWLEDGED";
    const auditRecord = jest.fn(async () => undefined);
    const tx: any = {
      alert: {
        findFirst: jest.fn(async () => row),
      },
      followUpRecord: {
        upsert: jest.fn(async ({ create }: any) => {
          row.followUpRecordByAlertId = { ...create };
          return row.followUpRecordByAlertId;
        }),
      },
      rootCauseCategory: {
        findFirst: jest.fn(async () => null),
        create: jest.fn(async ({ data }: any) => {
          return { id: data.id };
        }),
      },
      rootCauseRecord: {
        upsert: jest.fn(async ({ create }: any) => {
          row.rootCauseRecordByAlertId = {
            ...create,
            rootCauseCategoryByCategoryId: { name: "Process delay" },
          };
          return row.rootCauseRecordByAlertId;
        }),
      },
    };
    const prisma: any = {
      $transaction: jest.fn(async (fn: any) => fn(tx)),
    };
    const service = new AlertsService(prisma, { record: auditRecord } as any);

    const withFollowUp = await service.upsertFollowUp(
      row.id,
      { status: "COMPLETED", summary: "Restocked shelves" },
      actor,
    );
    expect(withFollowUp.followUp?.status).toBe("COMPLETED");
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({ action: "ALERT_FOLLOW_UP_UPDATED" }),
      tx,
    );

    await expect(
      service.upsertRootCause(row.id, { categoryName: "Process delay", note: "   " }, actor),
    ).rejects.toMatchObject({ errorCode: "ROOT_CAUSE_NOTE_REQUIRED" });

    const withRootCause = await service.upsertRootCause(
      row.id,
      { categoryName: "Process delay", note: "Morning delivery delayed by 90m" },
      actor,
    );
    expect(withRootCause.rootCause?.category).toBe("Process delay");
    expect(withRootCause.rootCause?.note).toBe("Morning delivery delayed by 90m");
  });

  it("blocks CSV export when tenant is SUSPENDED (D-033) and exports masked CSV within 10,000 rows", async () => {
    const suspendedActor = {
      ...actor,
      permissionCodes: ["VIEW", "EXPORT"] as const,
      tenantLifecycleState: "SUSPENDED" as const,
    };
    const serviceSuspended = new AlertsService({} as any, { record: jest.fn() } as any);
    await expect(
      serviceSuspended.exportAlertsCsv(suspendedActor),
    ).rejects.toMatchObject({ errorCode: "TENANT_SUSPENDED" });

    const exportActor = {
      ...actor,
      permissionCodes: ["VIEW", "EXPORT"] as const,
      tenantLifecycleState: "ACTIVE" as const,
    };
    const row = alertFixture();
    (row as any).resolutionReason = "=CMD|'/C calc'!A0";
    const auditRecord = jest.fn(async () => undefined);
    const prisma: any = {
      alert: {
        count: jest.fn(async () => 1),
        findMany: jest.fn(async () => [row]),
      },
      exportJob: {
        create: jest.fn(async ({ data }: any) => data),
      },
    };
    const service = new AlertsService(prisma, { record: auditRecord } as any);
    const exported = await service.exportAlertsCsv(exportActor);

    expect(exported.mode).toBe("SYNC");
    expect(exported.rowCount).toBe(1);
    expect(exported.csvContent).toContain("'=CMD|'/C calc'!A0");
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({ action: "ALERT_EXPORT_GENERATED" }),
    );

    const exportedPdf = await service.exportAlertsCsv(exportActor, undefined, "PDF");
    expect(exportedPdf.format).toBe("PDF");
    expect(exportedPdf.mode).toBe("SYNC");
    expect(exportedPdf.pdfBase64).toBeDefined();
    expect(Buffer.from(exportedPdf.pdfBase64!, "base64").toString("utf8")).toContain("%PDF-1.4");
  });

  it("returns real scoped alert statistics from getSummaryForActor", async () => {
    const prisma: any = {
      alert: {
        count: jest
          .fn()
          .mockResolvedValueOnce(5)
          .mockResolvedValueOnce(2)
          .mockResolvedValueOnce(1)
          .mockResolvedValueOnce(2)
          .mockResolvedValueOnce(1),
      },
      notification: {
        count: jest.fn(async () => 3),
      },
    };
    const service = new AlertsService(prisma, { record: jest.fn() } as any);
    const summary = await service.getSummaryForActor(actor);
    expect(summary).toEqual({
      total: 5,
      open: 2,
      acknowledged: 1,
      resolved: 2,
      escalated: 1,
      unreadNotifications: 3,
    });
  });

  it("enforces 15-minute export expiry, cross-user denial, and ASYNC >10,000-row boundary", async () => {
    const jobId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const now = new Date("2026-12-15T12:00:00.000Z");
    const validExpires = new Date("2026-12-15T12:15:00.000Z");
    const expiredAt = new Date("2026-12-15T12:16:00.000Z");

    const auditRecord = jest.fn(async () => undefined);
    const prisma: any = {
      alert: { count: jest.fn(async () => 10_001) },
      exportJob: {
        create: jest.fn(async ({ data }: any) => data),
        findFirst: jest.fn(async () => ({
          id: jobId,
          organizationId: actor.organizationId,
          requestedByUserId: actor.actorId,
          format: "CSV",
          status: "COMPLETED",
          actualRowCount: BigInt(1),
          expiresAt: validExpires,
        })),
      },
    };

    const service = new AlertsService(prisma, { record: auditRecord } as any);
    const exportActor = {
      ...actor,
      permissionCodes: ["VIEW", "EXPORT"] as const,
      tenantLifecycleState: "ACTIVE" as const,
    };

    // ASYNC >10,000 rows
    const queued = await service.exportAlertsCsv(exportActor);
    expect(queued.mode).toBe("ASYNC");
    expect(queued.status).toBe("QUEUED");

    // Valid download within 15m
    const dl = await service.downloadExport(jobId, exportActor, undefined, now);
    expect(dl.jobId).toBe(jobId);

    // Expired download after 15m -> 410 EXPORT_LINK_EXPIRED
    await expect(
      service.downloadExport(jobId, exportActor, undefined, expiredAt),
    ).rejects.toMatchObject({ errorCode: "EXPORT_LINK_EXPIRED" });

    // Other non-SUPER_ADMIN user -> 403 SCOPE_DENIED
    await expect(
      service.downloadExport(
        jobId,
        { ...exportActor, actorId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd" },
        undefined,
        now,
      ),
    ).rejects.toMatchObject({ errorCode: "SCOPE_DENIED" });
  });

  it("adds comments and evidence metadata without exposing internal storageKey", async () => {
    const row: any = alertFixture();
    row.commentByAlertId = [];
    row.evidenceByAlertId = [];
    const auditRecord = jest.fn(async () => undefined);
    const tx: any = {
      alert: {
        findFirst: jest.fn(async () => row),
      },
      comment: {
        create: jest.fn(async ({ data }: any) => {
          row.commentByAlertId.push({
            ...data,
            userByAuthorUserId: { id: actor.actorId, displayName: "Team Leader" },
          });
          return data;
        }),
      },
      evidence: {
        create: jest.fn(async ({ data }: any) => {
          row.evidenceByAlertId.push({
            ...data,
            userByUploadedByUserId: { id: actor.actorId, displayName: "Team Leader" },
            evidenceVersionByEvidenceId: [],
          });
          return data;
        }),
      },
      evidenceVersion: {
        create: jest.fn(async ({ data }: any) => {
          row.evidenceByAlertId[0].evidenceVersionByEvidenceId.push(data);
          return data;
        }),
      },
    };
    const prisma: any = { $transaction: jest.fn(async (fn: any) => fn(tx)) };
    const service = new AlertsService(prisma, { record: auditRecord } as any);

    await expect(
      service.addComment(row.id, { body: "   " }, actor),
    ).rejects.toMatchObject({ errorCode: "COMMENT_BODY_REQUIRED" });

    const withComment = await service.addComment(
      row.id,
      { body: "Verified shelf count" },
      actor,
    );
    expect(withComment.comments).toHaveLength(1);
    expect(withComment.comments[0].body).toBe("Verified shelf count");

    await expect(
      service.addEvidence(
        row.id,
        { fileName: "bad.exe", mediaType: "application/x-msdownload" },
        actor,
      ),
    ).rejects.toMatchObject({ errorCode: "EVIDENCE_MEDIA_TYPE_UNSUPPORTED" });

    const withEvidence = await service.addEvidence(
      row.id,
      { fileName: "stock-audit.pdf", mediaType: "application/pdf", summary: "Shelf count" },
      actor,
    );
    expect(withEvidence.evidence).toHaveLength(1);
    expect(withEvidence.evidence[0].fileName).toBe("stock-audit.pdf");
    expect((withEvidence.evidence[0] as any).storageKey).toBeUndefined();
    expect(auditRecord).toHaveBeenCalledTimes(2);
  });

  it("registers export worker job, processes QUEUED jobs idempotently, handles failures, and enforces 409/410/bytes on download", async () => {
    const queuedJobId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    const suspendedJobId = "ffffffff-ffff-4fff-8fff-ffffffffffff";
    const now = new Date("2026-12-23T10:00:00.000Z");
    const expiresAt = new Date("2026-12-23T10:15:00.000Z");

    const jobs = new Map<string, any>([
      [
        queuedJobId,
        {
          id: queuedJobId,
          organizationId: actor.organizationId,
          requestedByUserId: actor.actorId,
          format: "CSV",
          status: "QUEUED",
          requestedRowLimit: 10_000,
          actualRowCount: BigInt(10_001),
          scopeSnapshot: {
            role: actor.role,
            organizationUnitScopeIds: actor.organizationUnitScopeIds,
            teamScopeIds: actor.teamScopeIds,
          },
          storageKey: null,
          createdAt: now,
          completedAt: null,
          expiresAt,
        },
      ],
      [
        suspendedJobId,
        {
          id: suspendedJobId,
          organizationId: "99999999-9999-4999-8999-999999999999",
          requestedByUserId: actor.actorId,
          format: "PDF",
          status: "QUEUED",
          requestedRowLimit: 10_000,
          actualRowCount: BigInt(10_005),
          scopeSnapshot: {
            role: actor.role,
            organizationUnitScopeIds: actor.organizationUnitScopeIds,
            teamScopeIds: actor.teamScopeIds,
          },
          storageKey: null,
          createdAt: now,
          completedAt: null,
          expiresAt,
        },
      ],
    ]);

    const row = alertFixture();
    const auditRecord = jest.fn(async () => undefined);
    const registerJob = jest.fn();
    const unregisterJob = jest.fn();
    const workerRuntime: any = { registerJob, unregisterJob, enqueueTask: jest.fn() };

    const prisma: any = {
      exportJob: {
        findMany: jest.fn(async () =>
          Array.from(jobs.values()).filter((j) => j.status === "QUEUED"),
        ),
        findFirst: jest.fn(async ({ where }: any) => {
          const j = jobs.get(where.id);
          return j && j.organizationId === where.organizationId ? j : null;
        }),
        updateMany: jest.fn(async ({ where, data }: any) => {
          const j = jobs.get(where.id);
          if (!j || j.status !== where.status) return { count: 0 };
          jobs.set(where.id, { ...j, ...data });
          return { count: 1 };
        }),
      },
      organization: {
        findFirst: jest.fn(async ({ where }: any) => {
          if (where.id === actor.organizationId) {
            return {
              id: actor.organizationId,
              tenantId: actor.tenantId,
              tenantByTenantId: { lifecycleState: "ACTIVE" },
            };
          }
          return {
            id: where.id,
            tenantId: "99999999-9999-4999-8999-999999999998",
            tenantByTenantId: { lifecycleState: "SUSPENDED" },
          };
        }),
      },
      alert: {
        findMany: jest.fn(async () => [row]),
      },
    };

    const service = new AlertsService(
      prisma,
      { record: auditRecord } as any,
      undefined,
      workerRuntime,
    );

    service.onModuleInit();
    expect(registerJob).toHaveBeenCalledWith(
      expect.objectContaining({ id: AlertsService.EXPORT_JOB_ID }),
    );
    service.onModuleDestroy();
    expect(unregisterJob).toHaveBeenCalledWith(AlertsService.EXPORT_JOB_ID);

    // 409 EXPORT_NOT_READY while QUEUED
    await expect(
      service.downloadExport(
        queuedJobId,
        { ...actor, permissionCodes: ["VIEW", "EXPORT"], tenantLifecycleState: "ACTIVE" },
        undefined,
        now,
      ),
    ).rejects.toMatchObject({ errorCode: "EXPORT_NOT_READY" });

    // Process pending jobs
    const run1 = await service.processPendingExportJobs(now);
    expect(run1).toEqual({ processed: 2, completed: 1, failed: 1 });
    expect(jobs.get(queuedJobId).status).toBe("COMPLETED");
    expect(jobs.get(suspendedJobId).status).toBe("FAILED");

    // Idempotent second run processes 0 jobs
    const run2 = await service.processPendingExportJobs(now);
    expect(run2).toEqual({ processed: 0, completed: 0, failed: 0 });

    // Completed download returns actual CSV bytes
    const dl = await service.downloadExport(
      queuedJobId,
      { ...actor, permissionCodes: ["VIEW", "EXPORT"], tenantLifecycleState: "ACTIVE" },
      undefined,
      now,
    );
    expect(Buffer.isBuffer(dl.content)).toBe(true);
    expect(dl.content.toString("utf8")).toContain(row.id);
    expect(dl.csvContent).toContain(row.id);

    // Failed job returns 409 EXPORT_FAILED
    await expect(
      service.downloadExport(
        suspendedJobId,
        {
          ...actor,
          organizationId: "99999999-9999-4999-8999-999999999999",
          permissionCodes: ["VIEW", "EXPORT"],
          tenantLifecycleState: "ACTIVE",
        },
        undefined,
        now,
      ),
    ).rejects.toMatchObject({ errorCode: "EXPORT_FAILED" });
  });

  it("lists scoped audit events with sensitive metadata masking, member redaction, filter validation, and export job status polling", async () => {
    const otherUserId = "12121212-1212-4121-8121-121212121212";
    const jobId = "13131313-1313-4131-8131-131313131313";
    const now = new Date("2026-12-23T12:00:00.000Z");

    const prisma: any = {
      alert: {
        findMany: jest.fn(async () => [{ id: "66666666-6666-4666-8666-666666666666" }]),
      },
      auditEvent: {
        count: jest.fn(async () => 1),
        findMany: jest.fn(async () => [
          {
            id: "14141414-1414-4141-8141-141414141414",
            actorDomain: "CUSTOMER",
            actorUserId: otherUserId,
            systemActorKey: null,
            action: "ALERT_EXPORT_GENERATED",
            resourceType: "ExportJob",
            resourceId: jobId,
            outcome: "SUCCESS",
            reason: null,
            correlationId: "15151515-1515-4151-8151-151515151515",
            metadata: {
              storageKey: "local-export://secret.csv",
              email: "user@example.com",
              nested: { totpSecret: "SECRET123", safeField: "ok" },
            },
            occurredAt: now,
          },
        ]),
      },
      exportJob: {
        findMany: jest.fn(async () => [
          {
            id: jobId,
            organizationId: actor.organizationId,
            requestedByUserId: actor.actorId,
            format: "CSV",
            status: "COMPLETED",
            actualRowCount: BigInt(42),
            createdAt: now,
            completedAt: now,
            expiresAt: new Date(now.getTime() + 15 * 60_000),
          },
        ]),
        findFirst: jest.fn(async () => ({
          id: jobId,
          organizationId: actor.organizationId,
          requestedByUserId: otherUserId,
          format: "CSV",
          status: "COMPLETED",
          actualRowCount: BigInt(42),
          createdAt: now,
          completedAt: now,
          expiresAt: new Date(now.getTime() + 15 * 60_000),
        })),
      },
    };

    const service = new AlertsService(prisma, { record: jest.fn() } as any);

    // Invalid outcome filter -> 422 INVALID_AUDIT_FILTER
    await expect(
      service.listScopedAuditEvents(actor, { outcome: "BOGUS" }),
    ).rejects.toMatchObject({ errorCode: "INVALID_AUDIT_FILTER" });

    // Invalid date filter -> 422 INVALID_AUDIT_FILTER
    await expect(
      service.listScopedAuditEvents(actor, { from: "not-a-date" }),
    ).rejects.toMatchObject({ errorCode: "INVALID_AUDIT_FILTER" });

    // MEMBER sees masked metadata + other actorUserId REDACTED
    const memberAudit = await service.listScopedAuditEvents(
      { ...actor, role: "MEMBER" },
      { outcome: "SUCCESS", resourceType: "ExportJob", page: 1, pageSize: 10 },
    );
    expect(memberAudit.total).toBe(1);
    expect(memberAudit.items[0].actorUserId).toBe("REDACTED");
    expect((memberAudit.items[0].metadata as any).storageKey).toBe("[MASKED]");
    expect((memberAudit.items[0].metadata as any).email).toBe("[MASKED]");
    expect((memberAudit.items[0].metadata as any).nested.totpSecret).toBe("[MASKED]");
    expect((memberAudit.items[0].metadata as any).nested.safeField).toBe("ok");

    // Export job list & cross-user polling denial
    const jobs = await service.listExportJobsForActor(actor);
    expect(jobs).toHaveLength(1);
    expect(jobs[0].jobId).toBe(jobId);
    await expect(
      service.getExportJobForActor(jobId, actor),
    ).rejects.toMatchObject({ errorCode: "SCOPE_DENIED" });
  });

  it("includes teamByTargetTeamId.organizationUnitId in ADMIN assignmentScopeWhere when teamScopeIds is empty", async () => {
    const findMany = jest.fn(async () => []);
    const count = jest.fn(async () => 0);
    const prisma: any = { alert: { findMany, count } };
    const service = new AlertsService(prisma, { record: jest.fn() } as any);

    await service.listPaginatedForActor({
      ...actor,
      role: "ADMIN",
      organizationUnitScopeIds: ["44444444-4444-4444-8444-444444444444"],
      teamScopeIds: [],
    });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          kpiAssignmentByAssignmentId: {
            is: expect.objectContaining({
              organizationId: actor.organizationId,
              OR: expect.arrayContaining([
                {
                  teamByTargetTeamId: {
                    is: {
                      organizationId: actor.organizationId,
                      organizationUnitId: {
                        in: ["44444444-4444-4444-8444-444444444444"],
                      },
                    },
                  },
                },
              ]),
            }),
          },
        }),
      }),
    );
  });

  it("enforces platform audit oversight roles, filters, and customer-payload masking", async () => {
    const now = new Date("2026-12-24T12:00:00.000Z");
    const prisma: any = {
      auditEvent: {
        count: jest.fn(async () => 1),
        findMany: jest.fn(async () => [
          {
            id: "77777777-7777-4777-8777-777777777777",
            tenantId: actor.tenantId,
            organizationId: actor.organizationId,
            actorDomain: "CUSTOMER",
            actorUserId: actor.actorId,
            actorPlatformOperatorId: null,
            systemActorKey: null,
            action: "ALERT_RESOLVED",
            resourceType: "Alert",
            resourceId: "88888888-8888-4888-8888-888888888888",
            outcome: "SUCCESS",
            reason: "Authorized resolution",
            correlationId: "corr-plat-1",
            metadata: {
              resolutionReason: "Customer private resolution text",
              note: "Private root cause note",
              email: "private@retail-lk.test",
              storageKey: "secret/key.pdf",
              format: "CSV",
            },
            occurredAt: now,
          },
        ]),
      },
    };
    const service = new AlertsService(prisma, { record: jest.fn() } as any);

    const platformOpsActor: any = {
      domain: "PLATFORM",
      actorId: "99999999-9999-4999-8999-999999999999",
      role: "OPERATIONS_AGENT",
      scopeType: "PLATFORM",
      tenantScopeIds: [],
      permissionCodes: ["VIEW"],
    };

    // SUPPORT_AGENT & CUSTOMER actors are denied
    await expect(
      service.listPlatformAuditEvents({
        ...platformOpsActor,
        role: "SUPPORT_AGENT",
      }),
    ).rejects.toMatchObject({ errorCode: "SCOPE_DENIED" });
    await expect(
      service.listPlatformAuditEvents(actor as any),
    ).rejects.toMatchObject({ errorCode: "SCOPE_DENIED" });

    // TENANT-scoped platform operator cannot query outside tenantScopeIds
    await expect(
      service.listPlatformAuditEvents(
        {
          ...platformOpsActor,
          scopeType: "TENANT",
          tenantScopeIds: ["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"],
        },
        { tenantId: actor.tenantId },
      ),
    ).rejects.toMatchObject({ errorCode: "SCOPE_DENIED" });

    // Invalid tenantId / actorDomain filters -> 422 INVALID_AUDIT_FILTER
    await expect(
      service.listPlatformAuditEvents(platformOpsActor, {
        tenantId: "not-a-uuid",
      }),
    ).rejects.toMatchObject({ errorCode: "INVALID_AUDIT_FILTER" });
    await expect(
      service.listPlatformAuditEvents(platformOpsActor, {
        actorDomain: "INVALID_DOMAIN",
      }),
    ).rejects.toMatchObject({ errorCode: "INVALID_AUDIT_FILTER" });

    // Valid OPERATIONS_AGENT query masks customer-private payloads & secrets
    const res = await service.listPlatformAuditEvents(platformOpsActor, {
      tenantId: actor.tenantId,
      actorDomain: "CUSTOMER",
      outcome: "SUCCESS",
    });
    expect(res.total).toBe(1);
    expect((res.items[0].metadata as any).resolutionReason).toBe("[MASKED]");
    expect((res.items[0].metadata as any).note).toBe("[MASKED]");
    expect((res.items[0].metadata as any).email).toBe("[MASKED]");
    expect((res.items[0].metadata as any).storageKey).toBe("[MASKED]");
    expect((res.items[0].metadata as any).format).toBe("CSV");
  });
});
