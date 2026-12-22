import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  BILLING_CURRENCY_CODE,
  PAYMENT_GRACE_PERIOD_DAYS,
  TRIAL_DURATION_DAYS,
  evaluateSubscriptionAccessMode,
  type BillingFrequencyCode,
  type PlanVersionSummaryDto,
  type ResolvedPlatformActorContext,
  type SubscriptionBillingState,
  type SubscriptionEligibilityFactDto,
  type TenantSubscriptionEligibilityResponseDto,
} from "@nuweraa/shared";
import { PrismaService } from "../prisma/prisma.service";

interface RawPlanRecord {
  id: string;
  code: string;
  displayName: string;
  status: string;
}

interface RawPlanVersionRecord {
  id: string;
  planId: string;
  versionNo: number;
  billingFrequency: string;
  currency: string;
  priceAmount: unknown;
  trialDays: number;
  featureLimits: unknown;
  usageLimits: unknown;
  effectiveFrom: Date | string;
  effectiveTo: Date | string | null;
  status: string;
  planByPlanId: RawPlanRecord;
}

interface RawPaymentConsentRecord {
  id: string;
  recurringChargeAuthorized: boolean;
}

interface RawPaymentAttemptRecord {
  id: string;
  attemptNo: number;
  status: string;
}

interface RawPaymentGracePeriodRecord {
  id: string;
  startsAt: Date | string;
  endsAt: Date | string;
  status: string;
}

interface RawPaymentProviderEventRecord {
  id: string;
  signatureVerified: boolean;
  receivedAt: Date | string;
}

interface RawSubscriptionRecord {
  id: string;
  tenantId: string;
  planVersionId: string;
  status: string;
  startedAt: Date | string;
  trialStartedAt: Date | string | null;
  trialEndsAt: Date | string | null;
  periodStartsAt: Date | string | null;
  periodEndsAt: Date | string | null;
  cancelAtPeriodEnd: boolean;
  cancelledAt: Date | string | null;
  endedAt: Date | string | null;
  planVersionByPlanVersionId: RawPlanVersionRecord;
  paymentConsentBySubscriptionId?: RawPaymentConsentRecord[];
  paymentAttemptBySubscriptionId?: RawPaymentAttemptRecord[];
  paymentGracePeriodBySubscriptionId?: RawPaymentGracePeriodRecord[];
  paymentProviderEventBySubscriptionId?: RawPaymentProviderEventRecord[];
}

const MS_PER_DAY = 86_400_000;

function toDate(value: Date | string | null | undefined): Date | null {
  if (!value) {
    return null;
  }
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function toIsoString(value: Date | string): string {
  const parsed = toDate(value);
  return (parsed ?? new Date(0)).toISOString();
}

function toRecordObject(value: unknown): Readonly<Record<string, unknown>> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Readonly<Record<string, unknown>>;
  }
  return {};
}

function toConfiguredEntitlements(
  featureLimits: Readonly<Record<string, unknown>>,
  usageLimits: Readonly<Record<string, unknown>>,
): Readonly<Record<string, number | boolean | string>> | undefined {
  const merged: Record<string, number | boolean | string> = {};
  for (const source of [featureLimits, usageLimits]) {
    for (const [key, val] of Object.entries(source)) {
      if (
        typeof val === "number" ||
        typeof val === "boolean" ||
        typeof val === "string"
      ) {
        merged[key] = val;
      }
    }
  }
  return Object.keys(merged).length > 0 ? merged : undefined;
}

/**
 * Formats a Prisma Decimal / number / numeric string into canonical `NUMERIC(20,6)` string.
 * Returns `null` when the DB value is unset (`D-040`).
 */
export function formatPlanPrice20_6(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === "object" && value !== null && "toString" in value) {
    const num = Number((value as { toString: () => string }).toString());
    if (Number.isFinite(num)) {
      return num.toFixed(6);
    }
    return null;
  }
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) {
    return null;
  }
  return num.toFixed(6);
}

/**
 * Demo 04 Billing & Subscription Eligibility Service (`D-10`, `D-038`–`D-041`, `D-057`).
 *
 * Invariants:
 * - Reads all commercial plan/version data strictly from PostgreSQL (`Plan` / `PlanVersion`).
 * - Never hard-codes plan prices, names, or limits in business logic.
 * - Never mutates `Tenant.lifecycleState` (`D-10`).
 * - Exposes `providerConfigured: false` when PayHere credentials are absent and runs safely
 *   without failing startup or requiring live credentials (`D-057`).
 */
@Injectable()
export class BillingService {
  constructor(private readonly prisma: PrismaService) {}

  public isPayHereConfigured(): boolean {
    const merchantId = process.env.PAYHERE_MERCHANT_ID?.trim();
    const merchantSecret = process.env.PAYHERE_MERCHANT_SECRET?.trim();
    return Boolean(merchantId && merchantSecret);
  }

  public async listActivePlans(): Promise<PlanVersionSummaryDto[]> {
    const rows = (await this.prisma.planVersion.findMany({
      where: {
        status: "ACTIVE",
        planByPlanId: { status: "ACTIVE" },
      },
      include: {
        planByPlanId: true,
      },
      orderBy: [
        { planByPlanId: { code: "asc" } },
        { billingFrequency: "asc" },
        { versionNo: "desc" },
      ],
    })) as RawPlanVersionRecord[];

    return rows.map((row) => this.mapPlanVersionToDto(row));
  }

  public async getTenantSubscriptionEligibility(
    tenantId: string,
    actor?: ResolvedPlatformActorContext,
    asOf: Date = new Date(),
  ): Promise<TenantSubscriptionEligibilityResponseDto> {
    const normalizedTenantId = tenantId?.trim();
    if (!normalizedTenantId) {
      throw new BadRequestException("tenantId must be a non-empty string.");
    }

    if (
      actor &&
      actor.scopeType === "TENANT" &&
      !actor.tenantScopeIds.includes(normalizedTenantId)
    ) {
      throw new ForbiddenException(
        "The operator does not have scope to view this tenant's billing eligibility.",
      );
    }

    const tenant = (await this.prisma.tenant.findUnique({
      where: { id: normalizedTenantId },
      include: {
        organizationByTenantId: {
          select: { id: true },
        },
      },
    })) as {
      id: string;
      organizationByTenantId?: { id: string } | null;
    } | null;

    if (!tenant) {
      throw new NotFoundException(`Tenant "${normalizedTenantId}" not found.`);
    }

    const providerConfigured = this.isPayHereConfigured();
    const evaluatedAtIso = asOf.toISOString();

    const subscription = (await this.prisma.subscription.findFirst({
      where: { tenantId: normalizedTenantId },
      include: {
        planVersionByPlanVersionId: {
          include: {
            planByPlanId: true,
          },
        },
        paymentConsentBySubscriptionId: {
          orderBy: { consentedAt: "desc" },
          take: 1,
        },
        paymentAttemptBySubscriptionId: {
          orderBy: { attemptNo: "desc" },
          take: 1,
        },
        paymentGracePeriodBySubscriptionId: {
          orderBy: { startsAt: "desc" },
          take: 1,
        },
        paymentProviderEventBySubscriptionId: {
          where: { signatureVerified: true },
          orderBy: { receivedAt: "desc" },
          take: 1,
        },
      },
      orderBy: { startedAt: "desc" },
    })) as RawSubscriptionRecord | null;

    if (!subscription) {
      const missingEligibility: SubscriptionEligibilityFactDto = {
        subscriptionId: "",
        tenantId: normalizedTenantId,
        organizationId: tenant.organizationByTenantId?.id ?? "",
        planCode: "",
        planVersionId: "",
        billingState: "GRACE_EXPIRED_UNPAID",
        currencyCode: BILLING_CURRENCY_CODE,
        isEligibleForFullAccess: false,
        isReadOnlyGracePeriod: false,
        recommendsPaymentSuspension: true,
        canReversePaymentSuspension: false,
        trialEndsAt: null,
        currentPeriodEndsAt: evaluatedAtIso,
        graceEndsAt: null,
        lastVerifiedWebhookEventId: null,
        evaluatedAt: evaluatedAtIso,
      };

      return {
        eligibility: missingEligibility,
        accessMode: evaluateSubscriptionAccessMode(missingEligibility),
        planVersion: null,
        paymentConsentRecorded: false,
        providerConfigured,
      };
    }

    const planVersionDto = this.mapPlanVersionToDto(
      subscription.planVersionByPlanVersionId,
    );

    const latestConsent = subscription.paymentConsentBySubscriptionId?.[0];
    const paymentConsentRecorded = Boolean(
      latestConsent?.recurringChargeAuthorized,
    );

    const latestAttempt = subscription.paymentAttemptBySubscriptionId?.[0];
    const latestGrace = subscription.paymentGracePeriodBySubscriptionId?.[0];
    const latestVerifiedEvent =
      subscription.paymentProviderEventBySubscriptionId?.[0];

    const startedAt = toDate(subscription.startedAt) ?? asOf;
    const trialEndsAt =
      toDate(subscription.trialEndsAt) ??
      (subscription.status.toUpperCase() === "TRIALING"
        ? new Date(
            startedAt.getTime() +
              (planVersionDto.trialDays || TRIAL_DURATION_DAYS) * MS_PER_DAY,
          )
        : null);
    const periodEndsAt =
      toDate(subscription.periodEndsAt) ??
      toDate(subscription.endedAt) ??
      trialEndsAt ??
      startedAt;
    const graceEndsAt =
      toDate(latestGrace?.endsAt) ??
      (subscription.status.toUpperCase() === "PAST_DUE"
        ? new Date(
            periodEndsAt.getTime() + PAYMENT_GRACE_PERIOD_DAYS * MS_PER_DAY,
          )
        : null);

    const billingState = this.resolveBillingState(
      subscription,
      trialEndsAt,
      periodEndsAt,
      graceEndsAt,
      asOf,
    );

    const isEligibleForFullAccess =
      billingState === "TRIAL_ACTIVE" ||
      billingState === "ACTIVE_PAID" ||
      billingState === "CANCEL_AT_PERIOD_END";
    const isReadOnlyGracePeriod = billingState === "PAST_DUE_GRACE";
    const recommendsPaymentSuspension =
      billingState === "GRACE_EXPIRED_UNPAID" ||
      billingState === "CANCELLED_EXPIRED";

    const latestPaymentSucceeded = Boolean(
      latestAttempt?.status &&
        ["SUCCEEDED", "PAID", "COMPLETED"].includes(
          latestAttempt.status.toUpperCase(),
        ),
    );
    const canReversePaymentSuspension =
      billingState === "ACTIVE_PAID" && latestPaymentSucceeded;

    const configuredEntitlements = toConfiguredEntitlements(
      planVersionDto.featureLimits,
      planVersionDto.usageLimits,
    );

    const eligibility: SubscriptionEligibilityFactDto = {
      subscriptionId: subscription.id,
      tenantId: subscription.tenantId,
      organizationId: tenant.organizationByTenantId?.id ?? "",
      planCode: planVersionDto.planCode,
      planVersionId: planVersionDto.planVersionId,
      billingState,
      currencyCode: BILLING_CURRENCY_CODE,
      isEligibleForFullAccess,
      isReadOnlyGracePeriod,
      recommendsPaymentSuspension,
      canReversePaymentSuspension,
      trialEndsAt: trialEndsAt ? trialEndsAt.toISOString() : null,
      currentPeriodEndsAt: periodEndsAt.toISOString(),
      graceEndsAt: graceEndsAt ? graceEndsAt.toISOString() : null,
      lastVerifiedWebhookEventId: latestVerifiedEvent?.id ?? null,
      evaluatedAt: evaluatedAtIso,
      ...(configuredEntitlements ? { configuredEntitlements } : {}),
    };

    return {
      eligibility,
      accessMode: evaluateSubscriptionAccessMode(eligibility),
      planVersion: planVersionDto,
      paymentConsentRecorded,
      providerConfigured,
    };
  }

  private resolveBillingState(
    subscription: RawSubscriptionRecord,
    trialEndsAt: Date | null,
    periodEndsAt: Date,
    graceEndsAt: Date | null,
    asOf: Date,
  ): SubscriptionBillingState {
    const status = subscription.status.toUpperCase();
    const endedAt = toDate(subscription.endedAt);

    if (status === "CANCELED" || status === "CANCELLED" || status === "ENDED") {
      return "CANCELLED_EXPIRED";
    }

    if (endedAt && endedAt.getTime() <= asOf.getTime()) {
      return "CANCELLED_EXPIRED";
    }

    if (subscription.cancelAtPeriodEnd) {
      if (periodEndsAt.getTime() > asOf.getTime()) {
        return "CANCEL_AT_PERIOD_END";
      }
      return "CANCELLED_EXPIRED";
    }

    if (status === "TRIALING" || status === "TRIAL_ACTIVE") {
      if (trialEndsAt && asOf.getTime() <= trialEndsAt.getTime()) {
        return "TRIAL_ACTIVE";
      }
      return "GRACE_EXPIRED_UNPAID";
    }

    if (status === "PAST_DUE" || status === "PAST_DUE_GRACE") {
      if (graceEndsAt && asOf.getTime() <= graceEndsAt.getTime()) {
        return "PAST_DUE_GRACE";
      }
      return "GRACE_EXPIRED_UNPAID";
    }

    if (status === "SUSPENDED" || status === "GRACE_EXPIRED_UNPAID") {
      return "GRACE_EXPIRED_UNPAID";
    }

    if (status === "ACTIVE" || status === "ACTIVE_PAID") {
      return "ACTIVE_PAID";
    }

    return "GRACE_EXPIRED_UNPAID";
  }

  private mapPlanVersionToDto(row: RawPlanVersionRecord): PlanVersionSummaryDto {
    const frequency: BillingFrequencyCode =
      row.billingFrequency?.toUpperCase() === "ANNUAL" ? "ANNUAL" : "MONTHLY";

    return {
      planId: row.planByPlanId.id,
      planCode: row.planByPlanId.code,
      displayName: row.planByPlanId.displayName,
      planVersionId: row.id,
      versionNo: row.versionNo,
      billingFrequency: frequency,
      currency: BILLING_CURRENCY_CODE,
      priceAmount: formatPlanPrice20_6(row.priceAmount),
      trialDays: row.trialDays,
      featureLimits: toRecordObject(row.featureLimits),
      usageLimits: toRecordObject(row.usageLimits),
      effectiveFrom: toIsoString(row.effectiveFrom),
      effectiveTo: row.effectiveTo ? toIsoString(row.effectiveTo) : null,
      status: row.status,
    };
  }
}
