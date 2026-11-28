import { PrismaService } from './prisma.service';

describe('PrismaService (F-01: Strict Real Client & Fail-Fast Startup)', () => {
  it('should instantiate cleanly with real PrismaClient and bind all model delegates', () => {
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

  it('should throw explicit fatal error immediately if real PrismaClient cannot be loaded', () => {
    const spy = jest
      .spyOn(PrismaService.prototype as any, 'loadPrismaClientClass')
      .mockReturnValueOnce(null);

    try {
      expect(() => new PrismaService()).toThrow(
        /Fatal: Real PrismaClient could not be loaded/
      );
    } finally {
      spy.mockRestore();
    }
  });

  it('should throw explicit fatal error immediately if PrismaClient constructor fails', () => {
    const FailingClient = function () {
      throw new Error('Missing native query engine');
    };
    const spy = jest
      .spyOn(PrismaService.prototype as any, 'loadPrismaClientClass')
      .mockReturnValueOnce(FailingClient);

    try {
      expect(() => new PrismaService()).toThrow(
        /Fatal: Real PrismaClient failed to instantiate/
      );
    } finally {
      spy.mockRestore();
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

  it('delegates should throw fatal error if client instance is missing', async () => {
    const service = new PrismaService();
    (service as any).client = null;
    await expect(service.organization.findUnique({ where: { id: 'test' } })).rejects.toThrow(
      /Fatal: Database delegate for model "organization" is unavailable/
    );
  });
});
