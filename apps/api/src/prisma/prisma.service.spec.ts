import { PrismaService } from './prisma.service';

describe('PrismaService (F-01: CI Test Resilience & Strict Runtime Fail-Fast)', () => {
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

  it('should instantiate safely in Jest test context even when physical Prisma binaries are missing on disk', () => {
    const spy = jest
      .spyOn(PrismaService.prototype as any, 'loadPrismaClientClass')
      .mockReturnValueOnce(null);

    try {
      const service = new PrismaService();
      expect((service as any).isTestFallback).toBe(true);
      expect(service.organization).toBeDefined();
    } finally {
      spy.mockRestore();
    }
  });

  it('should throw explicit fatal error immediately outside test environment if real PrismaClient cannot be loaded', () => {
    const loadSpy = jest
      .spyOn(PrismaService.prototype as any, 'loadPrismaClientClass')
      .mockReturnValueOnce(null);
    const envSpy = jest
      .spyOn(PrismaService.prototype as any, 'isTestEnvironment')
      .mockReturnValueOnce(false);

    try {
      expect(() => new PrismaService()).toThrow(
        /Fatal: Real PrismaClient could not be loaded/
      );
    } finally {
      loadSpy.mockRestore();
      envSpy.mockRestore();
    }
  });

  it('should throw explicit fatal error immediately outside test environment if PrismaClient constructor fails', () => {
    const FailingClient = function () {
      throw new Error('Missing native query engine');
    };
    const loadSpy = jest
      .spyOn(PrismaService.prototype as any, 'loadPrismaClientClass')
      .mockReturnValueOnce(FailingClient);
    const envSpy = jest
      .spyOn(PrismaService.prototype as any, 'isTestEnvironment')
      .mockReturnValueOnce(false);

    try {
      expect(() => new PrismaService()).toThrow(
        /Fatal: Real PrismaClient failed to instantiate/
      );
    } finally {
      loadSpy.mockRestore();
      envSpy.mockRestore();
    }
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
