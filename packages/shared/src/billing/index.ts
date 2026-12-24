/**
 * Shared Demo 04 Billing & Subscription Eligibility API Contracts (`D-10`, `D-038`–`D-041`, `D-057`).
 *
 * Plan names, USD prices, feature limits, and usage limits are loaded dynamically from
 * `Plan` / `PlanVersion` rows in PostgreSQL — never hard-coded in business logic.
 */
import type {
  SubscriptionAccessMode,
  SubscriptionEligibilityFactDto,
} from "../kpi";

export type { SubscriptionEligibilityFactDto };

export type BillingFrequencyCode = "MONTHLY" | "ANNUAL";

/**
 * DB-configurable PlanVersion summary (`D-040`).
 * `priceAmount` is a `NUMERIC(20,6)` decimal string when configured in DB, or `null` if unset.
 */
export interface PlanVersionSummaryDto {
  readonly planId: string;
  readonly planCode: string;
  readonly displayName: string;
  readonly planVersionId: string;
  readonly versionNo: number;
  readonly billingFrequency: BillingFrequencyCode;
  readonly currency: "USD";
  /** NUMERIC(20,6) decimal string when configured; null if unset. */
  readonly priceAmount: string | null;
  readonly trialDays: number;
  readonly featureLimits: Readonly<Record<string, unknown>>;
  readonly usageLimits: Readonly<Record<string, unknown>>;
  readonly effectiveFrom: string;
  readonly effectiveTo: string | null;
  readonly status: string;
}

/**
 * Platform-scoped subscription & payment eligibility response for Demo 04 (`D-10`, `D-042`, `D-057`).
 * Read-only fact envelope: never mutates `Tenant.lifecycleState`.
 */
export interface TenantSubscriptionEligibilityResponseDto {
  readonly eligibility: SubscriptionEligibilityFactDto;
  readonly accessMode: SubscriptionAccessMode;
  readonly planVersion: PlanVersionSummaryDto | null;
  readonly paymentConsentRecorded: boolean;
  /** False when `PAYHERE_MERCHANT_ID` or `PAYHERE_MERCHANT_SECRET` is absent (offline fallback per D-057). */
  readonly providerConfigured: boolean;
}
