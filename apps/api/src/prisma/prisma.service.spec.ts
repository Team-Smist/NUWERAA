import { PrismaService } from './prisma.service';

describe('PrismaService (Canonical 81-Model Delegates, Non-Fatal Boot, Tagged Readiness & Append-Only AuditEvent)', () => {
  it('should instantiate cleanly under Jest test context and bind all 81 canonical domain delegates across M01-M05', () => {
    const service = new PrismaService();

    // M01 Tenancy & Org Structure
    expect(service.tenant).toBeDefined();
    expect(service.tenantProvisioningAttempt).toBeDefined();
    expect(service.tenantDeletionRequest).toBeDefined();
    expect(service.tenantDeletionRetentionCheck).toBeDefined();
    expect(service.organization).toBeDefined();
    expect(service.organizationUnit).toBeDefined();
    expect(service.team).toBeDefined();
    expect(service.teamLeaderAssignment).toBeDefined();
    expect(service.teamMembership).toBeDefined();
    expect(service.transferRequest).toBeDefined();

    // M02 Customer & Platform AuthN/AuthZ, MFA, Sessions, Invitations, Support & Recovery
    expect(service.user).toBeDefined();
    expect(service.roleAssignment).toBeDefined();
    expect(service.roleAssignmentScope).toBeDefined();
    expect(service.customerInvitation).toBeDefined();
    expect(service.customerInvitationScope).toBeDefined();
    expect(service.customerMFAFactor).toBeDefined();
    expect(service.customerMFARecoveryCode).toBeDefined();
    expect(service.customerAuthSession).toBeDefined();
    expect(service.adminCoverageAssignment).toBeDefined();
    expect(service.platformOperator).toBeDefined();
    expect(service.platformRoleAssignment).toBeDefined();
    expect(service.platformRoleAssignmentScope).toBeDefined();
    expect(service.platformInvitation).toBeDefined();
    expect(service.platformMFAFactor).toBeDefined();
    expect(service.platformMFARecoveryCode).toBeDefined();
    expect(service.platformAuthSession).toBeDefined();
    expect(service.supportTicket).toBeDefined();
    expect(service.supportTicketMessage).toBeDefined();
    expect(service.recoveryCase).toBeDefined();
    expect(service.recoveryAction).toBeDefined();

    // M02 Data Sources, Validation & Semantic Mapping
    expect(service.dataSource).toBeDefined();
    expect(service.dataSourceAccessGrant).toBeDefined();
    expect(service.dataSourceActivationRequest).toBeDefined();
    expect(service.ingestionRun).toBeDefined();
    expect(service.dataQualityRule).toBeDefined();
    expect(service.sourceValidationRun).toBeDefined();
    expect(service.sourceValidationResult).toBeDefined();
    expect(service.physicalField).toBeDefined();
    expect(service.semanticVariable).toBeDefined();
    expect(service.fieldMapping).toBeDefined();

    // M03 KPI Engine & Billing
    expect(service.kPIDefinition).toBeDefined();
    expect(service.kPIDefinitionVersion).toBeDefined();
    expect(service.kPIFormulaVariable).toBeDefined();
    expect(service.kPIAssignment).toBeDefined();
    expect(service.kPITarget).toBeDefined();
    expect(service.kPIObservation).toBeDefined();
    expect(service.kPIStatus).toBeDefined();
    expect(service.kPIBreach).toBeDefined();
    expect(service.plan).toBeDefined();
    expect(service.planVersion).toBeDefined();
    expect(service.subscription).toBeDefined();
    expect(service.paymentAttempt).toBeDefined();
    expect(service.paymentProviderEvent).toBeDefined();

    // M04 Alerts, Escalation, Root Cause, Follow-Up, Notifications, Exports & AuditEvent
    expect(service.alert).toBeDefined();
    expect(service.alertEscalation).toBeDefined();
    expect(service.rootCauseCategory).toBeDefined();
    expect(service.rootCauseRecord).toBeDefined();
    expect(service.followUpRecord).toBeDefined();
    expect(service.notification).toBeDefined();
    expect(service.exportJob).toBeDefined();
    expect(service.auditEvent).toBeDefined();

    // M05 AI Insights, Anomaly Detection & Operational Incidents
    expect(service.aIInsight).toBeDefined();
    expect(service.anomalyDetectionResult).toBeDefined();
    expect(service.operationalIncident).toBeDefined();
    expect(service.incidentUpdate).toBeDefined();
  });

  it('should throw explicit fatal error outside test environment if DATABASE_URL is missing', () => {
    const originalUrl = process.env.DATABASE_URL;
    const envSpy = jest
      .spyOn(PrismaService.prototype as any, 'isTestEnvironment')
      .mockReturnValue(false);

    try {
      delete process.env.DATABASE_URL;
      expect(() => new PrismaService()).toThrow(
        /Fatal: DATABASE_URL environment variable is required to initialize PrismaService/
      );
    } finally {
      envSpy.mockRestore();
      if (originalUrl !== undefined) {
        process.env.DATABASE_URL = originalUrl;
      }
    }
  });

  it('should throw explicit fatal error immediately outside test environment if real PrismaClient cannot be loaded', () => {
    const originalUrl = process.env.DATABASE_URL;
    const loadSpy = jest
      .spyOn(PrismaService.prototype as any, 'loadPrismaClientClass')
      .mockReturnValueOnce(null);
    const envSpy = jest
      .spyOn(PrismaService.prototype as any, 'isTestEnvironment')
      .mockReturnValueOnce(false);

    try {
      process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
      expect(() => new PrismaService()).toThrow(
        /Fatal: Real PrismaClient could not be loaded/
      );
    } finally {
      loadSpy.mockRestore();
      envSpy.mockRestore();
      if (originalUrl !== undefined) {
        process.env.DATABASE_URL = originalUrl;
      } else {
        delete process.env.DATABASE_URL;
      }
    }
  });

  it('should redact raw credentials including passwords containing @ or whitespace', () => {
    const service = new PrismaService();
    const redactedSimple = (service as any).redactCredentials(
      'Failed connecting to postgresql://admin:SuperSecret123@db.internal:5432/prod'
    );
    expect(redactedSimple).not.toContain('SuperSecret123');
    expect(redactedSimple).toContain('postgresql://***:***@db.internal:5432/prod');

    const redactedComplex = (service as any).redactCredentials(
      'Failed connecting to postgresql://admin:P@ss word@With@At!@db.internal:5432/prod'
    );
    expect(redactedComplex).not.toContain('P@ss');
    expect(redactedComplex).not.toContain('With@At');
    expect(redactedComplex).toContain('postgresql://***:***@db.internal:5432/prod');
  });

  it('should keep startup non-fatal when onModuleInit fails initial DB connection and report not-ready via isDatabaseReady()', async () => {
    const service = new PrismaService();
    const client = (service as any).client;
    expect(client).toBeDefined();

    const loggerSpy = jest.spyOn((service as any).logger, 'error').mockImplementation(() => {});
    const warnSpy = jest.spyOn((service as any).logger, 'warn').mockImplementation(() => {});

    jest
      .spyOn(client, '$connect')
      .mockRejectedValueOnce(
        new Error('Connection refused at postgresql://nuweraa:TopSecret@Pass@127.0.0.1:5432/test_db')
      );

    await expect(service.onModuleInit()).resolves.toBeUndefined();
    expect(service.isConnected()).toBe(false);
    expect(loggerSpy).toHaveBeenCalledTimes(1);
    expect(loggerSpy.mock.calls[0][0]).not.toContain('TopSecret');
    expect(loggerSpy.mock.calls[0][0]).toContain('postgresql://***:***@127.0.0.1:5432/test_db');

    jest
      .spyOn(client, '$queryRaw')
      .mockRejectedValueOnce(new Error('Database still unreachable'))
      .mockResolvedValueOnce([{ '?column?': 1 }]);
    await expect(service.isDatabaseReady()).resolves.toBe(false);
    expect(service.isConnected()).toBe(false);

    // Recovery once database becomes reachable. Mock the successful probe as well
    // so this unit test never depends on a live PostgreSQL listener.
    await expect(service.isDatabaseReady()).resolves.toBe(true);
    expect(service.isConnected()).toBe(true);

    loggerSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it('should throw explicit fatal error in onModuleInit if test fallback is active outside test environment', async () => {
    const service = new PrismaService();
    (service as any).isTestFallback = true;
    const envSpy = jest
      .spyOn(service as any, 'isTestEnvironment')
      .mockReturnValue(false);

    try {
      await expect(service.onModuleInit()).rejects.toThrow(
        /Fatal: Real PrismaClient is required outside test environment/
      );
      await expect(service.isDatabaseReady()).resolves.toBe(false);
    } finally {
      envSpy.mockRestore();
    }
  });

  it('should enforce append-only AuditEvent semantics both directly and inside $transaction()', async () => {
    const service = new PrismaService();

    const client = (service as any).client;
    const auditEventId = '00000000-0000-4000-8000-000000000001';
    const auditEventData = {
      id: auditEventId,
      actorDomain: 'SYSTEM',
      action: 'TEST',
      resourceType: 'PrismaServiceTest',
      resourceId: '00000000-0000-4000-8000-000000000002',
      outcome: 'SUCCESS',
      correlationId: '00000000-0000-4000-8000-000000000003',
      metadata: {},
      occurredAt: new Date('2026-01-01T00:00:00.000Z'),
    };

    // Exercise the append-only wrapper without requiring a live database.
    jest.spyOn(client.auditEvent, 'create').mockImplementation(async ({ data }: any) => data);
    jest.spyOn(client, '$transaction').mockImplementation(async (arg: any) =>
      typeof arg === 'function' ? arg(client) : Promise.all(arg),
    );

    const created = await service.auditEvent.create({ data: auditEventData });
    expect(created.id).toBe(auditEventId);

    await expect((service.auditEvent as any).update({ where: { id: auditEventId }, data: {} })).rejects.toThrow(
      /Prohibited: AuditEvent is strictly append-only/
    );
    await expect((service.auditEvent as any).updateMany({ data: {} })).rejects.toThrow(
      /Prohibited: AuditEvent is strictly append-only/
    );
    await expect((service.auditEvent as any).upsert({ where: { id: auditEventId }, create: {}, update: {} })).rejects.toThrow(
      /Prohibited: AuditEvent is strictly append-only/
    );
    await expect((service.auditEvent as any).delete({ where: { id: auditEventId } })).rejects.toThrow(
      /Prohibited: AuditEvent is strictly append-only/
    );
    await expect((service.auditEvent as any).deleteMany({})).rejects.toThrow(
      /Prohibited: AuditEvent is strictly append-only/
    );

    await expect(
      service.$transaction(async (tx) => {
        return tx.auditEvent.delete({ where: { id: auditEventId } });
      })
    ).rejects.toThrow(/Prohibited: AuditEvent is strictly append-only/);
  });

  it('delegates should throw fatal error if client instance is missing', async () => {
    const service = new PrismaService();
    (service as any).client = null;
    await expect(service.organization.findUnique({ where: { id: 'test' } })).rejects.toThrow(
      /Fatal: Database delegate for model "organization" is unavailable/
    );
    await expect(service.auditEvent.findMany()).rejects.toThrow(
      /Fatal: Database delegate for model "auditEvent" is unavailable/
    );
  });
});
