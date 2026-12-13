import { CustomerAuthService } from "./customer-auth.service";
import { PlatformAuthService } from "./platform-auth.service";
import { AuthHttpException } from "./auth.exception";

describe("production bootstrap secret fail-closed boundary", () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalCustomerSecret = process.env.NUWERAA_CUSTOMER_BOOTSTRAP_SECRET;
  const originalPlatformSecret = process.env.NUWERAA_PLATFORM_BOOTSTRAP_SECRET;

  const audit = { record: jest.fn().mockResolvedValue(undefined) };

  beforeEach(() => {
    process.env.NODE_ENV = "production";
    delete process.env.NUWERAA_CUSTOMER_BOOTSTRAP_SECRET;
    delete process.env.NUWERAA_PLATFORM_BOOTSTRAP_SECRET;
    audit.record.mockClear();
  });

  afterAll(() => {
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;

    if (originalCustomerSecret === undefined) delete process.env.NUWERAA_CUSTOMER_BOOTSTRAP_SECRET;
    else process.env.NUWERAA_CUSTOMER_BOOTSTRAP_SECRET = originalCustomerSecret;

    if (originalPlatformSecret === undefined) delete process.env.NUWERAA_PLATFORM_BOOTSTRAP_SECRET;
    else process.env.NUWERAA_PLATFORM_BOOTSTRAP_SECRET = originalPlatformSecret;
  });

  it("rejects the development customer bootstrap fallback in production before database access", async () => {
    const prisma = {
      tenant: { findUnique: jest.fn() },
    };
    const service = new CustomerAuthService(
      prisma as never,
      {} as never,
      audit as never,
      {} as never,
    );

    await expect(
      service.bootstrap({
        bootstrapSecret: "nuweraa-dev-customer-bootstrap-secret-v1.7",
        tenantCode: "TEST-TENANT",
        email: "admin@example.test",
        fullName: "Test Admin",
        password: "StrongPassw0rd!2026",
      }),
    ).rejects.toMatchObject({
      errorCode: "BOOTSTRAP_TOKEN_INVALID",
    } satisfies Partial<AuthHttpException>);

    expect(prisma.tenant.findUnique).not.toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "auth.customer.bootstrap.denied",
        outcome: "DENIED",
        reason: "BOOTSTRAP_TOKEN_INVALID_OR_EXPIRED",
      }),
    );
  });

  it("rejects the development platform bootstrap fallback in production before database access", async () => {
    const prisma = {
      platformOperator: { findUnique: jest.fn() },
    };
    const service = new PlatformAuthService(
      prisma as never,
      audit as never,
      {} as never,
    );

    await expect(
      service.bootstrap({
        bootstrapSecret: "nuweraa-dev-platform-bootstrap-secret-v1.7",
        email: "operator@example.test",
        fullName: "Test Operator",
        password: "StrongPassw0rd!2026",
      }),
    ).rejects.toMatchObject({
      errorCode: "BOOTSTRAP_TOKEN_INVALID",
    } satisfies Partial<AuthHttpException>);

    expect(prisma.platformOperator.findUnique).not.toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "auth.platform.bootstrap.denied",
        outcome: "DENIED",
        reason: "BOOTSTRAP_TOKEN_INVALID_OR_EXPIRED",
      }),
    );
  });
});
