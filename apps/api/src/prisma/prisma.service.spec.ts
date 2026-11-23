import { PrismaService } from './prisma.service';

describe('PrismaService (CI Robustness & F-01)', () => {
  it('should instantiate cleanly without error and bind all model delegates', () => {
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

  it('should construct safe stub client when physical Prisma binaries are absent on disk', () => {
    const service = new PrismaService();
    const StubClass = service.createPrismaClientStubClass();
    const stub = new StubClass();
    expect(stub.isStub).toBe(true);
    expect(stub.organization).toBeDefined();
    expect(stub.user).toBeDefined();
    expect(typeof stub.$connect).toBe('function');
    expect(typeof stub.$transaction).toBe('function');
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

  it('should throw explicit fatal error in onModuleInit if running in production with stub client', async () => {
    const originalEnv = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'production';
      const service = new PrismaService();
      service.isStub = true;
      await expect(service.onModuleInit()).rejects.toThrow(
        /Fatal: Real PrismaClient is required in production runtime/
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
