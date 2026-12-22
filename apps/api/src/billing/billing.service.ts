import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import * as crypto from "node:crypto";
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

export interface PayHereWebhookPayload {
  merchant_id?: string;
  order_id?: string;
  payment_id?: string;
  payhere_amount?: string | number;
  payhere_currency?: string;
  status_code?: string | number;
  md5sig?: string;
  custom_1?: string;
  custom_2?: string;
  subscription_id?: string;
  recurring?: string | number | boolean;
  status_message?: string;
}

export interface PayHereWebhookProcessResult {
  readonly processed: boolean;
  readonly duplicate: boolean;
  readonly providerEventId: string;
  readonly subscriptionId: string | null;
  readonly paymentAttemptId: string | null;
  readonly statusCode: number;
  readonly processingStatus:
    | "PROCESSED"
    | "DUPLICATE"
    | "IGNORED_NO_SUBSCRIPTION";
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Computes the canonical PayHere MD5 checksum matching `kpi-payment-mock.service.ts`:
 * strtoupper(md5(merchant_id + order_id + Number(amount).toFixed(2) + currency + status_code + strtoupper(md5(merchant_secret))))
 */
export function generatePayHereWebhookChecksum(
  merchantId: string,
  orderId: string,
  amount: number,
  currency: string,
  statusCode: number | string,
  merchantSecret: string,
): string {
  const hashedSecret = crypto
    .createHash("md5")
    .update(merchantSecret)
    .digest("hex")
    .toUpperCase();

  const formattedAmount = Number(amount).toFixed(2);
  const raw = `${merchantId}${orderId}${formattedAmount}${currency}${statusCode}${hashedSecret}`;

  return crypto.createHash("md5").update(raw).digest("hex").toUpperCase();
}

/**
 * Verifies an incoming PayHere webhook signature using timing-safe comparison.
 */
export function verifyPayHereWebhookSignature(
  event: {
    merchant_id: string;
    order_id: string;
    payhere_amount: number;
    payhere_currency: string;
    status_code: number | string;
    md5sig: string;
  },
  merchantSecret: string,
): boolean {
  if (!event.md5sig || !merchantSecret || !event.merchant_id || !event.order_id) {
    return false;
  }

  try {
    const expectedChecksum = generatePayHereWebhookChecksum(
      event.merchant_id,
      event.order_id,
      event.payhere_amount,
      event.payhere_currency,
      event.status_code,
      merchantSecret,
    );

    const expectedBuf = Buffer.from(expectedChecksum.toUpperCase(), "utf-8");
    const receivedBuf = Buffer.from(event.md5sig.trim().toUpperCase(), "utf-8");

    if (expectedBuf.length !== receivedBuf.length) {
      return false;
    }

    return crypto.timingSafeEqual(expectedBuf, receivedBuf);
  } catch {
    return false;
  }
}

/**
 * Deterministically maps `("PAYHERE", payment_id, status_code)` into a valid RFC 4122 UUID
 * so `PaymentProviderEvent.providerEventId` (`@unique @db.Uuid`) provides persistent idempotency.
 */
export function derivePayHereProviderEventId(
  paymentId: string,
  statusCode: number | string,
): string {
  const hex = crypto
    .createHash("sha256")
    .update(`PAYHERE:${paymentId.trim()}:${String(statusCode).trim()}`)
    .digest("hex");

  const versionChar = "5";
  const variantNibble = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);

  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `${versionChar}${hex.slice(13, 16)}`,
    `${variantNibble}${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join("-");
}

/**
 * Computes a SHA-256 hex digest (64 chars) over canonical non-secret webhook fields.
 */
export function computePayHerePayloadHash(payload: {
  merchant_id: string;
  order_id: string;
  payment_id: string;
  payhere_amount: number;
  payhere_currency: string;
  status_code: number;
  subscription_id?: string | null;
}): string {
  const canonical = JSON.stringify({
    merchant_id: payload.merchant_id,
    order_id: payload.order_id,
    payment_id: payload.payment_id,
    payhere_amount: Number(payload.payhere_amount).toFixed(2),
    payhere_currency: payload.payhere_currency,
    status_code: payload.status_code,
    subscription_id: payload.subscription_id ?? null,
  });
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

function timingSafeEqualsString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf-8");
  const bufB = Buffer.from(b, "utf-8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function mapPayHereEventType(statusCode: number): string {
  switch (statusCode) {
    case 2:
      return "PAYHERE_PAYMENT_SUCCEEDED";
    case 0:
      return "PAYHERE_PAYMENT_PENDING";
    case -1:
      return "PAYHERE_PAYMENT_CANCELED";
    case -2:
      return "PAYHERE_PAYMENT_FAILED";
    case -3:
      return "PAYHERE_PAYMENT_CHARGEBACK";
    default:
      return `PAYHERE_STATUS_${statusCode}`;
  }
}

function mapPayHereAttemptStatus(statusCode: number): {
  status: string;
  failureCode: string | null;
} {
  switch (statusCode) {
    case 2:
      return { status: "SUCCEEDED", failureCode: null };
    case 0:
      return { status: "PENDING", failureCode: null };
    case -1:
      return { status: "CANCELED", failureCode: "PAYHERE_CANCELED" };
    case -2:
      return { status: "FAILED", failureCode: "PAYHERE_FAILED" };
    case -3:
      return { status: "CHARGEBACK", failureCode: "PAYHERE_CHARGEBACK" };
    default:
      return { status: "UNKNOWN", failureCode: `PAYHERE_STATUS_${statusCode}` };
  }
}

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

  /**
   * Transactional, idempotent PayHere webhook processor (`D-10`, `D-038`–`D-041`, `D-057`).
   *
   * - Fails closed with `503 Service Unavailable` when PayHere env credentials are absent (`D-057`).
   * - Verifies `merchant_id` and timing-safe MD5 `md5sig` before persisting any verified event.
   * - Uses a Prisma transaction (`$transaction`) to deduplicate `PaymentProviderEvent` by a
   *   deterministic UUID derived from `("PAYHERE", payment_id, status_code)`, record `PaymentAttempt`,
   *   update `Subscription` status/period, and open/resolve `PaymentGracePeriod`.
   * - Strictly never mutates `Tenant.lifecycleState` (`D-10`).
   * - Never logs raw secrets or sensitive payloads.
   */
  public async processPayHereWebhook(
    payload: PayHereWebhookPayload,
    asOf: Date = new Date(),
  ): Promise<PayHereWebhookProcessResult> {
    if (!this.isPayHereConfigured()) {
      throw new ServiceUnavailableException(
        "PayHere webhook integration is not configured (missing PAYHERE_MERCHANT_ID or PAYHERE_MERCHANT_SECRET).",
      );
    }

    const expectedMerchantId = process.env.PAYHERE_MERCHANT_ID!.trim();
    const merchantSecret = process.env.PAYHERE_MERCHANT_SECRET!.trim();

    const merchantId = payload?.merchant_id?.trim() ?? "";
    const orderId = payload?.order_id?.trim() ?? "";
    const paymentId = payload?.payment_id?.trim() ?? "";
    const currency = payload?.payhere_currency?.trim().toUpperCase() ?? "";
    const md5sig = payload?.md5sig?.trim() ?? "";
    const rawAmount = payload?.payhere_amount;
    const rawStatusCode = payload?.status_code;

    if (
      !merchantId ||
      !orderId ||
      !paymentId ||
      !currency ||
      !md5sig ||
      rawAmount === undefined ||
      rawAmount === null ||
      rawAmount === "" ||
      rawStatusCode === undefined ||
      rawStatusCode === null ||
      rawStatusCode === ""
    ) {
      throw new BadRequestException(
        "Missing required PayHere webhook notification fields.",
      );
    }

    const amount = Number(rawAmount);
    const statusCode = Number(rawStatusCode);
    if (!Number.isFinite(amount) || amount < 0 || !Number.isInteger(statusCode)) {
      throw new BadRequestException(
        "Invalid numeric payhere_amount or status_code in PayHere webhook.",
      );
    }

    if (!timingSafeEqualsString(merchantId, expectedMerchantId)) {
      throw new UnauthorizedException("Invalid PayHere merchant_id.");
    }

    const isSignatureValid = verifyPayHereWebhookSignature(
      {
        merchant_id: merchantId,
        order_id: orderId,
        payhere_amount: amount,
        payhere_currency: currency,
        status_code: statusCode,
        md5sig,
      },
      merchantSecret,
    );

    if (!isSignatureValid) {
      throw new UnauthorizedException("Invalid PayHere md5sig signature.");
    }

    const providerEventId = derivePayHereProviderEventId(paymentId, statusCode);
    const candidateSubscriptionId =
      payload.subscription_id?.trim() || payload.custom_2?.trim() || null;
    const payloadHash = computePayHerePayloadHash({
      merchant_id: merchantId,
      order_id: orderId,
      payment_id: paymentId,
      payhere_amount: amount,
      payhere_currency: currency,
      status_code: statusCode,
      subscription_id: candidateSubscriptionId,
    });
    const eventType = mapPayHereEventType(statusCode);
    const attemptMapping = mapPayHereAttemptStatus(statusCode);

    return this.prisma.$transaction(async (tx) => {
      const existingEvent = (await tx.paymentProviderEvent.findUnique({
        where: { providerEventId },
      })) as {
        id: string;
        subscriptionId: string | null;
        paymentAttemptId: string | null;
      } | null;

      if (existingEvent) {
        return {
          processed: false,
          duplicate: true,
          providerEventId,
          subscriptionId: existingEvent.subscriptionId ?? null,
          paymentAttemptId: existingEvent.paymentAttemptId ?? null,
          statusCode,
          processingStatus: "DUPLICATE",
        };
      }

      const subscription =
        candidateSubscriptionId && UUID_REGEX.test(candidateSubscriptionId)
          ? ((await tx.subscription.findUnique({
              where: { id: candidateSubscriptionId },
              include: {
                planVersionByPlanVersionId: {
                  select: { billingFrequency: true },
                },
              },
            })) as {
              id: string;
              status: string;
              periodEndsAt: Date | string | null;
              planVersionByPlanVersionId?: { billingFrequency?: string } | null;
            } | null)
          : null;

      if (!subscription) {
        await tx.paymentProviderEvent.create({
          data: {
            id: crypto.randomUUID(),
            paymentAttemptId: null,
            subscriptionId: null,
            providerEventId,
            providerCode: "PAYHERE",
            eventType,
            signatureVerified: true,
            payloadHash,
            receivedAt: asOf,
            processedAt: asOf,
            processingStatus: "IGNORED_NO_SUBSCRIPTION",
          },
        });

        return {
          processed: true,
          duplicate: false,
          providerEventId,
          subscriptionId: null,
          paymentAttemptId: null,
          statusCode,
          processingStatus: "IGNORED_NO_SUBSCRIPTION",
        };
      }

      const latestAttempt = (await tx.paymentAttempt.findFirst({
        where: { subscriptionId: subscription.id },
        orderBy: { attemptNo: "desc" },
        select: { attemptNo: true },
      })) as { attemptNo: number } | null;

      const nextAttemptNo = (latestAttempt?.attemptNo ?? 0) + 1;
      const createdAttempt = (await tx.paymentAttempt.create({
        data: {
          id: crypto.randomUUID(),
          subscriptionId: subscription.id,
          paymentMethodReferenceId: null,
          attemptNo: nextAttemptNo,
          amount: amount.toFixed(6),
          currency,
          providerPaymentRef: paymentId,
          status: attemptMapping.status,
          attemptedAt: asOf,
          retryAfterAt:
            statusCode < 0
              ? new Date(asOf.getTime() + MS_PER_DAY)
              : null,
          failureCode: attemptMapping.failureCode,
        },
      })) as { id: string };

      if (statusCode === 2) {
        const frequency =
          subscription.planVersionByPlanVersionId?.billingFrequency?.toUpperCase() ===
          "ANNUAL"
            ? "ANNUAL"
            : "MONTHLY";
        const periodDurationDays = frequency === "ANNUAL" ? 365 : 30;
        const nextPeriodEndsAt = new Date(
          asOf.getTime() + periodDurationDays * MS_PER_DAY,
        );

        await tx.subscription.update({
          where: { id: subscription.id },
          data: {
            status: "ACTIVE",
            periodStartsAt: asOf,
            periodEndsAt: nextPeriodEndsAt,
          },
        });

        await tx.paymentGracePeriod.updateMany({
          where: {
            subscriptionId: subscription.id,
            status: "ACTIVE",
          },
          data: {
            status: "RESOLVED",
            closedAt: asOf,
          },
        });
      } else if (statusCode === -1 || statusCode === -2 || statusCode === -3) {
        await tx.subscription.update({
          where: { id: subscription.id },
          data: {
            status: "PAST_DUE",
          },
        });

        const existingGrace = (await tx.paymentGracePeriod.findFirst({
          where: {
            subscriptionId: subscription.id,
            status: "ACTIVE",
          },
        })) as { id: string } | null;

        if (!existingGrace) {
          await tx.paymentGracePeriod.create({
            data: {
              id: crypto.randomUUID(),
              subscriptionId: subscription.id,
              failedPaymentAttemptId: createdAttempt.id,
              startsAt: asOf,
              endsAt: new Date(
                asOf.getTime() + PAYMENT_GRACE_PERIOD_DAYS * MS_PER_DAY,
              ),
              status: "ACTIVE",
              closedAt: null,
            },
          });
        }
      }

      await tx.paymentProviderEvent.create({
        data: {
          id: crypto.randomUUID(),
          paymentAttemptId: createdAttempt.id,
          subscriptionId: subscription.id,
          providerEventId,
          providerCode: "PAYHERE",
          eventType,
          signatureVerified: true,
          payloadHash,
          receivedAt: asOf,
          processedAt: asOf,
          processingStatus: "PROCESSED",
        },
      });

      // Strict D-10 invariant: NEVER mutate Tenant.lifecycleState inside BillingService.
      return {
        processed: true,
        duplicate: false,
        providerEventId,
        subscriptionId: subscription.id,
        paymentAttemptId: createdAttempt.id,
        statusCode,
        processingStatus: "PROCESSED",
      };
    });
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
