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

  it('keeps the API process alive when the initial database connection fails', async () => {
    const service = new PrismaService();
    const client = {
      $connect: jest.fn().mockRejectedValue(new Error('Connection refused')),
    };
    (service as any).client = client;
    (service as any).isTestFallback = false;

    await expect(service.onModuleInit()).resolves.toBeUndefined();
    expect(client.$connect).toHaveBeenCalledTimes(1);
  });

  it('reports database readiness only after a successful real query', async () => {
    const service = new PrismaService();
    const query = jest.fn().mockResolvedValue([{ '?column?': 1 }]);
    (service as any).client = { $queryRawUnsafe: query };
    (service as any).isTestFallback = false;

    await expect(service.isDatabaseReady()).resolves.toBe(true);
    expect(query).toHaveBeenCalledWith('SELECT 1');

    query.mockRejectedValueOnce(new Error('Connection refused'));
    await expect(service.isDatabaseReady()).resolves.toBe(false);
  });

  it('never reports the unit-test fallback as database ready', async () => {
    const service = new PrismaService();
    await expect(service.isDatabaseReady()).resolves.toBe(false);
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
