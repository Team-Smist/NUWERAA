import { PrismaService } from './prisma.service';

describe('PrismaService (F-01)', () => {
  it('F-01: should instantiate without silent fallback and bind all models', () => {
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

  it('F-01: should throw explicit fatal error if onModuleInit fails to connect', async () => {
    const service = new PrismaService();
    // Force connection failure
    const client = (service as any).client;
    if (client) {
      jest.spyOn(client, '$connect').mockRejectedValueOnce(new Error('Connection refused'));
      await expect(service.onModuleInit()).rejects.toThrow(
        /Fatal: Prisma database connection failed during onModuleInit/
      );
    }
  });

  it('F-01: delegates should not return silent mock fallbacks if client is unavailable', async () => {
    const service = new PrismaService();
    (service as any).client = null;
    await expect(service.organization.findUnique({ where: { id: 'test' } })).rejects.toThrow(
      /Fatal: Database delegate for model "organization" is unavailable/
    );
  });
});
