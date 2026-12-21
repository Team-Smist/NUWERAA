import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import type { ResolvedPlatformActorContext } from "@nuweraa/shared";
import type { PrismaService } from "../prisma/prisma.service";
import { BillingController } from "./billing.controller";
import { BillingService, formatPlanPrice20_6 } from "./billing.service";

const PLATFORM_ADMIN_ACTOR: ResolvedPlatformActorContext = {
  domain: "PLATFORM",
  actorId: "operator-1",
  role: "PLATFORM_SUPER_ADMIN",
  scopeType: "PLATFORM",
  tenantScopeIds: [],
  permissionCodes: ["VIEW", "ADMINISTER"],
  sessionId: "sess-1",
  mfaVerified: true,
};

const TENANT_SCOPED_OPERATOR: ResolvedPlatformActorContext = {
  domain: "PLATFORM",
  actorId: "operator-2",
  role: "SUPPORT_AGENT",
  scopeType: "TENANT",
  tenantScopeIds: ["tenant-allowed"],
  permissionCodes: ["VIEW"],
  sessionId: "sess-2",
  mfaVerified: true,
};

function makePlanVersionRow(overrides: {
  id: string;
  planId: string;
  code: string;
  displayName: string;
  billingFrequency: "MONTHLY" | "ANNUAL";
  priceAmount: string | number | null;
  trialDays?: number;
  versionNo?: number;
  featureLimits?: Record<string, unknown>;
  usageLimits?: Record<string, unknown>;
}) {
  return {
    id: overrides.id,
    planId: overrides.planId,
    versionNo: overrides.versionNo ?? 1,
    billingFrequency: overrides.billingFrequency,
    currency: "USD",
    priceAmount: overrides.priceAmount,
    trialDays: overrides.trialDays ?? 7,
    featureLimits: overrides.featureLimits ?? { advisoryAi: true },
    usageLimits: overrides.usageLimits ?? { maxUsers: 50 },
    effectiveFrom: new Date("2026-12-01T00:00:00.000Z"),
    effectiveTo: null,
    status: "ACTIVE",
    planByPlanId: {
      id: overrides.planId,
      code: overrides.code,
      displayName: overrides.displayName,
      status: "ACTIVE",
    },
  };
}

function createMockPrisma() {
  return {
    planVersion: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    tenant: {
      findUnique: jest.fn().mockResolvedValue(null),
      update: jest.fn(),
    },
    subscription: {
      findFirst: jest.fn().mockResolvedValue(null),
    },
  };
}

describe("BillingService & BillingController (Demo 04, D-10, D-040, D-057)", () => {
  const originalMerchantId = process.env.PAYHERE_MERCHANT_ID;
  const originalMerchantSecret = process.env.PAYHERE_MERCHANT_SECRET;

  beforeEach(() => {
    delete process.env.PAYHERE_MERCHANT_ID;
    delete process.env.PAYHERE_MERCHANT_SECRET;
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

  describe("formatPlanPrice20_6", () => {
    it("formats numeric, string, and Decimal-like values as NUMERIC(20,6) strings", () => {
      expect(formatPlanPrice20_6(29)).toBe("29.000000");
      expect(formatPlanPrice20_6("79.00")).toBe("79.000000");
      expect(formatPlanPrice20_6({ toString: () => "1990" })).toBe("1990.000000");
      expect(formatPlanPrice20_6(null)).toBeNull();
      expect(formatPlanPrice20_6(undefined)).toBeNull();
    });
  });

  describe("listActivePlans", () => {
    it("returns DB-configured USD placeholder plans with NUMERIC(20,6) strings", async () => {
      const mockPrisma = createMockPrisma();
      mockPrisma.planVersion.findMany.mockResolvedValue([
        makePlanVersionRow({
          id: "pv-starter-m",
          planId: "p-starter",
          code: "STARTER",
          displayName: "Starter",
          billingFrequency: "MONTHLY",
          priceAmount: "29.00",
        }),
        makePlanVersionRow({
          id: "pv-starter-a",
          planId: "p-starter",
          code: "STARTER",
          displayName: "Starter",
          billingFrequency: "ANNUAL",
          priceAmount: "290.00",
        }),
        makePlanVersionRow({
          id: "pv-growth-m",
          planId: "p-growth",
          code: "GROWTH",
          displayName: "Growth",
          billingFrequency: "MONTHLY",
          priceAmount: "79.00",
        }),
        makePlanVersionRow({
          id: "pv-growth-a",
          planId: "p-growth",
          code: "GROWTH",
          displayName: "Growth",
          billingFrequency: "ANNUAL",
          priceAmount: "790.00",
        }),
        makePlanVersionRow({
          id: "pv-enterprise-m",
          planId: "p-enterprise",
          code: "ENTERPRISE",
          displayName: "Enterprise",
          billingFrequency: "MONTHLY",
          priceAmount: "199.00",
        }),
        makePlanVersionRow({
          id: "pv-enterprise-a",
          planId: "p-enterprise",
          code: "ENTERPRISE",
          displayName: "Enterprise",
          billingFrequency: "ANNUAL",
          priceAmount: "1990.00",
        }),
      ]);

      const service = new BillingService(mockPrisma as unknown as PrismaService);
      const plans = await service.listActivePlans();

      expect(plans).toHaveLength(6);
      expect(plans[0]).toMatchObject({
        planCode: "STARTER",
        displayName: "Starter",
        billingFrequency: "MONTHLY",
        currency: "USD",
        priceAmount: "29.000000",
        trialDays: 7,
      });
      expect(plans[5]).toMatchObject({
        planCode: "ENTERPRISE",
        billingFrequency: "ANNUAL",
        priceAmount: "1990.000000",
      });
    });

    it("returns an empty list when no DB plans exist (no hard-coded fallback pricing)", async () => {
      const mockPrisma = createMockPrisma();
      const service = new BillingService(mockPrisma as unknown as PrismaService);
      const plans = await service.listActivePlans();
      expect(plans).toEqual([]);
    });
  });

  describe("getTenantSubscriptionEligibility", () => {
    const asOf = new Date("2026-12-21T12:00:00.000Z");

    it("reports providerConfigured: false when PayHere env credentials are absent (D-057)", async () => {
      const mockPrisma = createMockPrisma();
      mockPrisma.tenant.findUnique.mockResolvedValue({
        id: "tenant-1",
        organizationByTenantId: { id: "org-1" },
      });
      mockPrisma.subscription.findFirst.mockResolvedValue({
        id: "sub-1",
        tenantId: "tenant-1",
        planVersionId: "pv-starter-m",
        status: "TRIALING",
        startedAt: new Date("2026-12-18T12:00:00.000Z"),
        trialStartedAt: new Date("2026-12-18T12:00:00.000Z"),
        trialEndsAt: new Date("2026-12-25T12:00:00.000Z"),
        periodStartsAt: new Date("2026-12-18T12:00:00.000Z"),
        periodEndsAt: new Date("2026-12-25T12:00:00.000Z"),
        cancelAtPeriodEnd: false,
        cancelledAt: null,
        endedAt: null,
        planVersionByPlanVersionId: makePlanVersionRow({
          id: "pv-starter-m",
          planId: "p-starter",
          code: "STARTER",
          displayName: "Starter",
          billingFrequency: "MONTHLY",
          priceAmount: "29.00",
        }),
        paymentConsentBySubscriptionId: [
          { id: "consent-1", recurringChargeAuthorized: true },
        ],
        paymentAttemptBySubscriptionId: [],
        paymentGracePeriodBySubscriptionId: [],
        paymentProviderEventBySubscriptionId: [],
      });

      const service = new BillingService(mockPrisma as unknown as PrismaService);
      const result = await service.getTenantSubscriptionEligibility(
        "tenant-1",
        PLATFORM_ADMIN_ACTOR,
        asOf,
      );

      expect(result.providerConfigured).toBe(false);
      expect(result.paymentConsentRecorded).toBe(true);
      expect(result.accessMode).toBe("FULL_ACCESS");
      expect(result.eligibility.billingState).toBe("TRIAL_ACTIVE");
      expect(result.eligibility.currencyCode).toBe("USD");
      expect(result.eligibility.organizationId).toBe("org-1");
      expect(result.planVersion?.priceAmount).toBe("29.000000");
      // D-10 invariant: never mutates Tenant lifecycle state
      expect(mockPrisma.tenant.update).not.toHaveBeenCalled();
    });

    it("reports providerConfigured: true when both PayHere env credentials are set", async () => {
      process.env.PAYHERE_MERCHANT_ID = "sandbox-merchant-id";
      process.env.PAYHERE_MERCHANT_SECRET = "sandbox-secret-placeholder";

      const mockPrisma = createMockPrisma();
      mockPrisma.tenant.findUnique.mockResolvedValue({
        id: "tenant-1",
        organizationByTenantId: { id: "org-1" },
      });
      mockPrisma.subscription.findFirst.mockResolvedValue({
        id: "sub-paid",
        tenantId: "tenant-1",
        planVersionId: "pv-growth-m",
        status: "ACTIVE",
        startedAt: new Date("2026-12-01T00:00:00.000Z"),
        trialStartedAt: null,
        trialEndsAt: null,
        periodStartsAt: new Date("2026-12-01T00:00:00.000Z"),
        periodEndsAt: new Date("2027-01-01T00:00:00.000Z"),
        cancelAtPeriodEnd: false,
        cancelledAt: null,
        endedAt: null,
        planVersionByPlanVersionId: makePlanVersionRow({
          id: "pv-growth-m",
          planId: "p-growth",
          code: "GROWTH",
          displayName: "Growth",
          billingFrequency: "MONTHLY",
          priceAmount: "79.00",
        }),
        paymentConsentBySubscriptionId: [
          { id: "consent-2", recurringChargeAuthorized: true },
        ],
        paymentAttemptBySubscriptionId: [
          { id: "pa-1", attemptNo: 1, status: "SUCCEEDED" },
        ],
        paymentGracePeriodBySubscriptionId: [],
        paymentProviderEventBySubscriptionId: [
          {
            id: "evt-1",
            signatureVerified: true,
            receivedAt: new Date("2026-12-01T00:05:00.000Z"),
          },
        ],
      });

      const service = new BillingService(mockPrisma as unknown as PrismaService);
      const result = await service.getTenantSubscriptionEligibility(
        "tenant-1",
        PLATFORM_ADMIN_ACTOR,
        asOf,
      );

      expect(result.providerConfigured).toBe(true);
      expect(result.accessMode).toBe("FULL_ACCESS");
      expect(result.eligibility.billingState).toBe("ACTIVE_PAID");
      expect(result.eligibility.canReversePaymentSuspension).toBe(true);
      expect(result.eligibility.lastVerifiedWebhookEventId).toBe("evt-1");
      expect(mockPrisma.tenant.update).not.toHaveBeenCalled();
    });

    it("evaluates PAST_DUE within 7-day grace as READ_ONLY_GRACE (D-039)", async () => {
      const mockPrisma = createMockPrisma();
      mockPrisma.tenant.findUnique.mockResolvedValue({
        id: "tenant-grace",
        organizationByTenantId: { id: "org-grace" },
      });
      mockPrisma.subscription.findFirst.mockResolvedValue({
        id: "sub-grace",
        tenantId: "tenant-grace",
        planVersionId: "pv-growth-a",
        status: "PAST_DUE",
        startedAt: new Date("2025-12-20T00:00:00.000Z"),
        trialStartedAt: null,
        trialEndsAt: null,
        periodStartsAt: new Date("2025-12-20T00:00:00.000Z"),
        periodEndsAt: new Date("2026-12-20T00:00:00.000Z"),
        cancelAtPeriodEnd: false,
        cancelledAt: null,
        endedAt: null,
        planVersionByPlanVersionId: makePlanVersionRow({
          id: "pv-growth-a",
          planId: "p-growth",
          code: "GROWTH",
          displayName: "Growth",
          billingFrequency: "ANNUAL",
          priceAmount: "790.00",
        }),
        paymentConsentBySubscriptionId: [],
        paymentAttemptBySubscriptionId: [
          { id: "pa-fail", attemptNo: 2, status: "FAILED" },
        ],
        paymentGracePeriodBySubscriptionId: [
          {
            id: "grace-1",
            startsAt: new Date("2026-12-20T00:00:00.000Z"),
            endsAt: new Date("2026-12-27T00:00:00.000Z"),
            status: "ACTIVE",
          },
        ],
        paymentProviderEventBySubscriptionId: [],
      });

      const service = new BillingService(mockPrisma as unknown as PrismaService);
      const result = await service.getTenantSubscriptionEligibility(
        "tenant-grace",
        PLATFORM_ADMIN_ACTOR,
        asOf,
      );

      expect(result.accessMode).toBe("READ_ONLY_GRACE");
      expect(result.eligibility.billingState).toBe("PAST_DUE_GRACE");
      expect(result.eligibility.isReadOnlyGracePeriod).toBe(true);
      expect(result.eligibility.recommendsPaymentSuspension).toBe(false);
      expect(mockPrisma.tenant.update).not.toHaveBeenCalled();
    });

    it("fails closed with SUSPENSION_RECOMMENDED when tenant has no subscription yet", async () => {
      const mockPrisma = createMockPrisma();
      mockPrisma.tenant.findUnique.mockResolvedValue({
        id: "tenant-empty",
        organizationByTenantId: { id: "org-empty" },
      });
      mockPrisma.subscription.findFirst.mockResolvedValue(null);

      const service = new BillingService(mockPrisma as unknown as PrismaService);
      const result = await service.getTenantSubscriptionEligibility(
        "tenant-empty",
        PLATFORM_ADMIN_ACTOR,
        asOf,
      );

      expect(result.accessMode).toBe("SUSPENSION_RECOMMENDED");
      expect(result.eligibility.recommendsPaymentSuspension).toBe(true);
      expect(result.planVersion).toBeNull();
      expect(result.paymentConsentRecorded).toBe(false);
      expect(result.providerConfigured).toBe(false);
    });

    it("throws ForbiddenException for TENANT-scoped operator accessing out-of-scope tenant", async () => {
      const mockPrisma = createMockPrisma();
      const service = new BillingService(mockPrisma as unknown as PrismaService);

      await expect(
        service.getTenantSubscriptionEligibility(
          "tenant-other",
          TENANT_SCOPED_OPERATOR,
          asOf,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(mockPrisma.tenant.findUnique).not.toHaveBeenCalled();
    });

    it("throws BadRequestException on blank tenantId and NotFoundException when missing", async () => {
      const mockPrisma = createMockPrisma();
      const service = new BillingService(mockPrisma as unknown as PrismaService);

      await expect(
        service.getTenantSubscriptionEligibility("   ", PLATFORM_ADMIN_ACTOR, asOf),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        service.getTenantSubscriptionEligibility(
          "missing-tenant",
          PLATFORM_ADMIN_ACTOR,
          asOf,
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe("BillingController delegation", () => {
    it("delegates listPlans and getTenantSubscriptionEligibility to BillingService", async () => {
      const mockService = {
        listActivePlans: jest.fn().mockResolvedValue([]),
        getTenantSubscriptionEligibility: jest.fn().mockResolvedValue({
          providerConfigured: false,
          accessMode: "FULL_ACCESS",
        }),
      };

      const controller = new BillingController(
        mockService as unknown as BillingService,
      );

      await expect(controller.listPlans()).resolves.toEqual([]);
      await expect(
        controller.getTenantSubscriptionEligibility(
          PLATFORM_ADMIN_ACTOR,
          "tenant-1",
        ),
      ).resolves.toEqual({
        providerConfigured: false,
        accessMode: "FULL_ACCESS",
      });

      expect(mockService.listActivePlans).toHaveBeenCalledTimes(1);
      expect(mockService.getTenantSubscriptionEligibility).toHaveBeenCalledWith(
        "tenant-1",
        PLATFORM_ADMIN_ACTOR,
      );
    });
  });
});
