import {
  BadRequestException,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import type { PrismaService } from "../prisma/prisma.service";
import {
  BillingService,
  derivePayHereProviderEventId,
  generatePayHereWebhookChecksum,
  type PayHereWebhookPayload,
} from "./billing.service";
import { PayHereWebhookController } from "./payhere-webhook.controller";

const TEST_MERCHANT_ID = "sandbox-merchant-123";
const TEST_MERCHANT_SECRET = "sandbox-secret-not-real-abc";
const SUBSCRIPTION_ID = "11111111-1111-4111-8111-111111111111";

function buildSignedPayload(
  overrides: Partial<PayHereWebhookPayload> = {},
): PayHereWebhookPayload {
  const base = {
    merchant_id: overrides.merchant_id ?? TEST_MERCHANT_ID,
    order_id: overrides.order_id ?? "ORD-2026-0001",
    payment_id: overrides.payment_id ?? "PH-PAY-90001",
    payhere_amount: overrides.payhere_amount ?? "29.00",
    payhere_currency: overrides.payhere_currency ?? "USD",
    status_code: overrides.status_code ?? 2,
    custom_2: overrides.custom_2 ?? SUBSCRIPTION_ID,
  };

  const md5sig =
    overrides.md5sig ??
    generatePayHereWebhookChecksum(
      String(base.merchant_id),
      String(base.order_id),
      Number(base.payhere_amount),
      String(base.payhere_currency),
      base.status_code,
      TEST_MERCHANT_SECRET,
    );

  return {
    ...base,
    ...overrides,
    md5sig,
  };
}

function createTransactionalMockPrisma(options?: {
  subscription?: Record<string, unknown> | null;
  existingEvent?: Record<string, unknown> | null;
  existingGrace?: Record<string, unknown> | null;
  latestAttempt?: { attemptNo: number } | null;
}) {
  const tx = {
    paymentProviderEvent: {
      findUnique: jest.fn().mockResolvedValue(options?.existingEvent ?? null),
      create: jest.fn().mockImplementation(async ({ data }) => data),
    },
    subscription: {
      findUnique: jest.fn().mockResolvedValue(
        options?.subscription !== undefined
          ? options.subscription
          : {
              id: SUBSCRIPTION_ID,
              status: "PAST_DUE",
              periodEndsAt: new Date("2026-12-20T00:00:00.000Z"),
              planVersionByPlanVersionId: { billingFrequency: "MONTHLY" },
            },
      ),
      update: jest.fn().mockImplementation(async ({ data }) => data),
    },
    paymentAttempt: {
      findFirst: jest.fn().mockResolvedValue(options?.latestAttempt ?? null),
      create: jest.fn().mockImplementation(async ({ data }) => data),
    },
    paymentGracePeriod: {
      findFirst: jest.fn().mockResolvedValue(options?.existingGrace ?? null),
      create: jest.fn().mockImplementation(async ({ data }) => data),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    tenant: {
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  };

  const prisma = {
    $transaction: jest
      .fn()
      .mockImplementation(async (fn: (client: typeof tx) => unknown) => fn(tx)),
    tenant: {
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  };

  return { prisma, tx };
}

describe("PayHereWebhookController & BillingService.processPayHereWebhook", () => {
  const originalMerchantId = process.env.PAYHERE_MERCHANT_ID;
  const originalMerchantSecret = process.env.PAYHERE_MERCHANT_SECRET;
  const asOf = new Date("2026-12-22T12:00:00.000Z");

  beforeEach(() => {
    process.env.PAYHERE_MERCHANT_ID = TEST_MERCHANT_ID;
    process.env.PAYHERE_MERCHANT_SECRET = TEST_MERCHANT_SECRET;
  });

  afterAll(() => {
    if (originalMerchantId !== undefined) {
      process.env.PAYHERE_MERCHANT_ID = originalMerchantId;
    } else {
      delete process.env.PAYHERE_MERCHANT_ID;
    }
    if (originalMerchantSecret !== undefined) {
      process.env.PAYHERE_MERCHANT_SECRET = originalMerchantSecret;
    } else {
      delete process.env.PAYHERE_MERCHANT_SECRET;
    }
  });

  it("fails closed with 503 ServiceUnavailableException when PAYHERE_* env vars are missing (D-057)", async () => {
    delete process.env.PAYHERE_MERCHANT_ID;
    delete process.env.PAYHERE_MERCHANT_SECRET;

    const { prisma } = createTransactionalMockPrisma();
    const service = new BillingService(prisma as unknown as PrismaService);

    await expect(
      service.processPayHereWebhook(buildSignedPayload(), asOf),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("rejects missing required fields with 400 BadRequestException", async () => {
    const { prisma } = createTransactionalMockPrisma();
    const service = new BillingService(prisma as unknown as PrismaService);

    await expect(
      service.processPayHereWebhook({ merchant_id: TEST_MERCHANT_ID }, asOf),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("rejects tampered md5sig with 401 without persisting signatureVerified=true or mutating subscription/tenant", async () => {
    const { prisma, tx } = createTransactionalMockPrisma();
    const service = new BillingService(prisma as unknown as PrismaService);

    await expect(
      service.processPayHereWebhook(
        buildSignedPayload({ md5sig: "00000000000000000000000000000000" }),
        asOf,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(tx.paymentProviderEvent.create).not.toHaveBeenCalled();
    expect(tx.subscription.update).not.toHaveBeenCalled();
    expect(tx.tenant.update).not.toHaveBeenCalled();
  });

  it("activates subscription, closes open grace period, and records verified event on status_code=2", async () => {
    const { prisma, tx } = createTransactionalMockPrisma({
      latestAttempt: { attemptNo: 2 },
    });
    const service = new BillingService(prisma as unknown as PrismaService);

    const payload = buildSignedPayload({ status_code: 2 });
    const result = await service.processPayHereWebhook(payload, asOf);

    expect(result).toMatchObject({
      processed: true,
      duplicate: false,
      providerEventId: derivePayHereProviderEventId("PH-PAY-90001", 2),
      subscriptionId: SUBSCRIPTION_ID,
      statusCode: 2,
      processingStatus: "PROCESSED",
    });

    expect(tx.paymentAttempt.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          subscriptionId: SUBSCRIPTION_ID,
          attemptNo: 3,
          amount: "29.000000",
          currency: "USD",
          providerPaymentRef: "PH-PAY-90001",
          status: "SUCCEEDED",
          failureCode: null,
        }),
      }),
    );

    expect(tx.subscription.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: SUBSCRIPTION_ID },
        data: expect.objectContaining({
          status: "ACTIVE",
          periodStartsAt: asOf,
        }),
      }),
    );

    expect(tx.paymentGracePeriod.updateMany).toHaveBeenCalledWith({
      where: { subscriptionId: SUBSCRIPTION_ID, status: "ACTIVE" },
      data: { status: "RESOLVED", closedAt: asOf },
    });

    expect(tx.paymentProviderEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          providerCode: "PAYHERE",
          eventType: "PAYHERE_PAYMENT_SUCCEEDED",
          signatureVerified: true,
          processingStatus: "PROCESSED",
        }),
      }),
    );

    // D-10 invariant: never mutate Tenant.lifecycleState
    expect(tx.tenant.update).not.toHaveBeenCalled();
    expect(prisma.tenant.update).not.toHaveBeenCalled();
  });

  it("deduplicates duplicate retry webhooks without mutating subscription or creating extra attempts", async () => {
    const eventId = derivePayHereProviderEventId("PH-PAY-90001", 2);
    const { prisma, tx } = createTransactionalMockPrisma({
      existingEvent: {
        id: "evt-existing",
        providerEventId: eventId,
        subscriptionId: SUBSCRIPTION_ID,
        paymentAttemptId: "attempt-existing",
      },
    });
    const service = new BillingService(prisma as unknown as PrismaService);

    const result = await service.processPayHereWebhook(
      buildSignedPayload({ status_code: 2 }),
      asOf,
    );

    expect(result).toEqual({
      processed: false,
      duplicate: true,
      providerEventId: eventId,
      subscriptionId: SUBSCRIPTION_ID,
      paymentAttemptId: "attempt-existing",
      statusCode: 2,
      processingStatus: "DUPLICATE",
    });

    expect(tx.paymentAttempt.create).not.toHaveBeenCalled();
    expect(tx.subscription.update).not.toHaveBeenCalled();
    expect(tx.paymentProviderEvent.create).not.toHaveBeenCalled();
    expect(tx.tenant.update).not.toHaveBeenCalled();
  });

  it("sets PAST_DUE and opens a 7-day PaymentGracePeriod on failed payment (status_code=-2)", async () => {
    const { prisma, tx } = createTransactionalMockPrisma({
      subscription: {
        id: SUBSCRIPTION_ID,
        status: "ACTIVE",
        periodEndsAt: new Date("2026-12-22T00:00:00.000Z"),
        planVersionByPlanVersionId: { billingFrequency: "MONTHLY" },
      },
      existingGrace: null,
    });
    const service = new BillingService(prisma as unknown as PrismaService);

    const result = await service.processPayHereWebhook(
      buildSignedPayload({ status_code: -2, payment_id: "PH-PAY-FAIL-1" }),
      asOf,
    );

    expect(result.processed).toBe(true);
    expect(result.statusCode).toBe(-2);

    expect(tx.paymentAttempt.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "FAILED",
          failureCode: "PAYHERE_FAILED",
        }),
      }),
    );

    expect(tx.subscription.update).toHaveBeenCalledWith({
      where: { id: SUBSCRIPTION_ID },
      data: { status: "PAST_DUE" },
    });

    const expectedGraceEnd = new Date(asOf.getTime() + 7 * 86_400_000);
    expect(tx.paymentGracePeriod.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          subscriptionId: SUBSCRIPTION_ID,
          startsAt: asOf,
          endsAt: expectedGraceEnd,
          status: "ACTIVE",
          closedAt: null,
        }),
      }),
    );

    expect(tx.tenant.update).not.toHaveBeenCalled();
  });

  it("retains existing active grace period when another failed attempt arrives (status_code=-2)", async () => {
    const { prisma, tx } = createTransactionalMockPrisma({
      existingGrace: { id: "grace-already-open" },
    });
    const service = new BillingService(prisma as unknown as PrismaService);

    await service.processPayHereWebhook(
      buildSignedPayload({ status_code: -2, payment_id: "PH-PAY-FAIL-2" }),
      asOf,
    );

    expect(tx.paymentGracePeriod.create).not.toHaveBeenCalled();
    expect(tx.subscription.update).toHaveBeenCalledWith({
      where: { id: SUBSCRIPTION_ID },
      data: { status: "PAST_DUE" },
    });
  });

  it("delegates PayHereWebhookController.handleWebhook to BillingService", async () => {
    const mockService = {
      processPayHereWebhook: jest.fn().mockResolvedValue({
        processed: true,
        duplicate: false,
        providerEventId: "evt-1",
        subscriptionId: SUBSCRIPTION_ID,
        paymentAttemptId: "att-1",
        statusCode: 2,
        processingStatus: "PROCESSED",
      }),
    };

    const controller = new PayHereWebhookController(
      mockService as unknown as BillingService,
    );
    const payload = buildSignedPayload();
    const res = await controller.handleWebhook(payload);

    expect(mockService.processPayHereWebhook).toHaveBeenCalledWith(payload);
    expect(res.processingStatus).toBe("PROCESSED");
  });
});
