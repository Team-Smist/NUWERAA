import { PrismaService } from './prisma.service';

describe('PrismaService (F-01 & Issue #1: No Hardcoded DB Fallbacks & Fail-Fast Startup)', () => {
  it('should instantiate cleanly under Jest test context and bind all model delegates', () => {
    const service = new PrismaService();
    expect(service.organization).toBeDefined();
    expect(service.kPIDefinition).toBeDefined();
    expect(service.kPIDefinitionVersion).toBeDefined();
    expect(service.kPIFormulaVariable).toBeDefined();
    expect(service.kPIAssignment).toBeDefined();
    expect(service.kPITarget).toBeDefined();
    expect(service.kPIObservation).toBeDefined();
    expect(service.kPIStatus).toBeDefined();
    expect(service.kPIBreach).toBeDefined();
    expect(service.alert).toBeDefined();
    expect(service.followUpRecord).toBeDefined();
    expect(service.auditEvent).toBeDefined();
    expect(service.user).toBeDefined();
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

  it('should redact raw credentials in error messages', () => {
    const service = new PrismaService();
    const redacted = (service as any).redactCredentials(
      'Failed connecting to postgresql://admin:SuperSecret123@db.internal:5432/prod'
    );
    expect(redacted).not.toContain('SuperSecret123');
    expect(redacted).toContain('postgresql://***:***@db.internal:5432/prod');
  });

  it('should throw explicit fatal error if onModuleInit fails database connection', async () => {
    const service = new PrismaService();
    const client = (service as any).client;
    expect(client).toBeDefined();

    jest.spyOn(client, '$connect').mockRejectedValueOnce(new Error('Connection refused'));
    await expect(service.onModuleInit()).rejects.toThrow(
      /Fatal: Prisma database connection failed during onModuleInit/
    );
  });

  it('should throw explicit fatal error in onModuleInit if fallback is active outside test environment', async () => {
    const originalEnv = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'production';
      const service = new PrismaService();
      (service as any).isTestFallback = true;
      await expect(service.onModuleInit()).rejects.toThrow(
        /Fatal: Real PrismaClient is required outside test environment/
      );
    } finally {
      process.env.NODE_ENV = originalEnv;
    }
  });

  it('delegates should throw fatal error if client instance is missing', async () => {
    const service = new PrismaService();
    (service as any).client = null;
    await expect(service.organization.findUnique({ where: { id: 'test' } })).rejects.toThrow(
      /Fatal: Database delegate for model "organization" is unavailable/
    );
  });
});
