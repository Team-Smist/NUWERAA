/**
 * Shared KPI Deterministic Evaluation Enums, `KpiBreachDetectedFact` (`D-06`),
 * Demo 09 / Demo 10 Dashboard & Evaluation API DTOs,
 * and `SubscriptionEligibilityFactDto` (`D-10`, `D-038`–`D-041`).
 */
import type { TenantLifecycleState } from "../tenancy";

export const KPI_AGGREGATION_FUNCTIONS = ["SUM", "AVG", "MIN", "MAX", "COUNT"] as const;
export type KpiAggregationFunction = (typeof KPI_AGGREGATION_FUNCTIONS)[number];

export const KPI_CALCULATION_OUTCOMES = [
  "SUCCESS",
  "NO_DATA",
  "STALE",
  "PROCESSING_ERROR",
] as const;
export type KpiCalculationOutcomeCode = (typeof KPI_CALCULATION_OUTCOMES)[number];

export const KPI_STATUS_CODES = [
  "ON_TRACK",
  "WARNING",
  "CRITICAL",
  "NO_DATA",
  "STALE",
] as const;
export type KpiStatusCodeValue = (typeof KPI_STATUS_CODES)[number];

export const KPI_PERIOD_TYPES = ["DAILY", "WEEKLY", "MONTHLY"] as const;
export type KpiPeriodTypeCode = (typeof KPI_PERIOD_TYPES)[number];

export const KPI_TARGET_TYPES = [
  "ORGANIZATION",
  "ORG_UNIT",
  "TEAM",
  "MEMBER",
  "TEAM_LEADER",
] as const;
export type KpiTargetScopeType = (typeof KPI_TARGET_TYPES)[number];

export const KPI_THRESHOLD_MODES = ["ABSOLUTE", "PERCENTAGE"] as const;
export type KpiThresholdMode = (typeof KPI_THRESHOLD_MODES)[number];

export const KPI_TARGET_DIRECTIONS = [
  "HIGHER_IS_BETTER",
  "LOWER_IS_BETTER",
  "CLOSER_TO_TARGET",
] as const;
export type KpiTargetDirection = (typeof KPI_TARGET_DIRECTIONS)[number];

export const KPI_COMPARISON_OPERATORS = [">=", ">", "<=", "<", "=="] as const;
export type KpiComparisonOperator = (typeof KPI_COMPARISON_OPERATORS)[number];

export const KPI_BREACH_SEVERITIES = ["WARNING", "CRITICAL", "TARGET_BREACH"] as const;
export type KpiBreachSeverity = (typeof KPI_BREACH_SEVERITIES)[number];

/** D-047: Canonical KPI internal decimal precision `NUMERIC(20,6)`, default 2 display decimals. */
export const KPI_DECIMAL_PRECISION = {
  precision: 20,
  scale: 6,
  defaultDisplayDecimals: 2,
} as const;

/**
 * `D-06` Cross-Member Contract (Producer: Member 03 KPI Engine -> Consumer: Member 04 Alert Service):
 * Member 03 owns deterministic KPI truth & breach detection; Member 04 creates/manages Alert lifecycle.
 */
export interface KpiBreachDetectedFact {
  readonly breachId: string;
  readonly tenantId: string;
  readonly organizationId: string;
  readonly organizationUnitId: string;
  readonly teamId?: string | null;
  readonly assignedMemberUserId?: string | null;
  readonly assignmentId: string;
  readonly kpiDefinitionId: string;
  readonly kpiCode: string;
  readonly observationId: string;
  readonly targetId: string;
  readonly periodType: KpiPeriodTypeCode;
  readonly periodStart: string;
  readonly periodEnd: string;
  /** NUMERIC(20,6) decimal string representation preserving exact precision. */
  readonly evaluatedValue: string;
  readonly targetValue: string;
  readonly thresholdMode: KpiThresholdMode;
  readonly statusCode: "WARNING" | "CRITICAL";
  readonly breachSeverity: KpiBreachSeverity;
  readonly configVersion: string;
  readonly detectedAt: string;
  readonly followUpRequired: boolean;
  readonly correlationId: string;
}

/* -------------------------------------------------------------------------- */
/* D-10 & D-038..D-041 Subscription & Payment Eligibility Fact Contract       */
/* -------------------------------------------------------------------------- */

export const SUBSCRIPTION_BILLING_STATES = [
  "TRIAL_ACTIVE",
  "ACTIVE_PAID",
  "PAST_DUE_GRACE",
  "GRACE_EXPIRED_UNPAID",
  "CANCEL_AT_PERIOD_END",
  "CANCELLED_EXPIRED",
] as const;
export type SubscriptionBillingState = (typeof SUBSCRIPTION_BILLING_STATES)[number];

export const TRIAL_DURATION_DAYS = 7 as const;
export const PAYMENT_GRACE_PERIOD_DAYS = 7 as const;
export const BILLING_CURRENCY_CODE = "USD" as const;

/**
 * `D-10` Cross-Member Contract (Producer: Member 03 Billing -> Consumers: Member 01 Tenant Lifecycle & Member 05 Control Console):
 * Reports verified provider/subscription eligibility facts separately from Tenant lifecycle state (`D-042`).
 * `D-040`: Exact commercial plan names, prices, usage limits, and taxes remain configurable via PlanVersion, never hard-coded.
 */
export interface SubscriptionEligibilityFactDto {
  readonly subscriptionId: string;
  readonly tenantId: string;
  readonly organizationId: string;
  readonly planCode: string;
  readonly planVersionId: string;
  readonly billingState: SubscriptionBillingState;
  readonly currencyCode: typeof BILLING_CURRENCY_CODE;
  readonly isEligibleForFullAccess: boolean;
  readonly isReadOnlyGracePeriod: boolean;
  readonly recommendsPaymentSuspension: boolean;
  readonly canReversePaymentSuspension: boolean;
  readonly trialEndsAt?: string | null;
  readonly currentPeriodEndsAt: string;
  readonly graceEndsAt?: string | null;
  readonly lastVerifiedWebhookEventId?: string | null;
  readonly evaluatedAt: string;
  /** Configuration-driven entitlements loaded from PlanVersion (`D-040`). */
  readonly configuredEntitlements?: Readonly<Record<string, number | boolean | string>>;
}

export type SubscriptionAccessMode =
  | "FULL_ACCESS"
  | "READ_ONLY_GRACE"
  | "SUSPENSION_RECOMMENDED";

export function evaluateSubscriptionAccessMode(
  fact: Pick<
    SubscriptionEligibilityFactDto,
    "billingState" | "isEligibleForFullAccess" | "isReadOnlyGracePeriod" | "recommendsPaymentSuspension"
  >,
): SubscriptionAccessMode {
  if (
    fact.recommendsPaymentSuspension ||
    fact.billingState === "GRACE_EXPIRED_UNPAID" ||
    fact.billingState === "CANCELLED_EXPIRED"
  ) {
    return "SUSPENSION_RECOMMENDED";
  }
  if (fact.isReadOnlyGracePeriod || fact.billingState === "PAST_DUE_GRACE") {
    return "READ_ONLY_GRACE";
  }
  if (fact.isEligibleForFullAccess) {
    return "FULL_ACCESS";
  }
  return "SUSPENSION_RECOMMENDED";
}

/* -------------------------------------------------------------------------- */
/* Demo 09 & Demo 10 Shared KPI Dashboard & Evaluation API Contracts          */
/* -------------------------------------------------------------------------- */

export const KPI_DASHBOARD_ROLE_SCOPES = ["ORG", "ORG_UNIT", "TEAM", "SELF"] as const;
export type KpiDashboardRoleScope = (typeof KPI_DASHBOARD_ROLE_SCOPES)[number];

export interface KpiRejectedBatchProvenanceDto {
  readonly batchId: string;
  readonly dataSourceId: string;
  readonly mappingVersionId: string;
  readonly reason: "SOURCE_NOT_ACTIVE" | "QUALITY_FAILED" | "STALE" | "NO_DATA";
}

export interface KpiSemanticInputProvenanceDto {
  readonly acceptedBatchIds: readonly string[];
  readonly mappingVersionIds: readonly string[];
  readonly dataSourceIds: readonly string[];
  readonly rejectedBatches: readonly KpiRejectedBatchProvenanceDto[];
}

export interface KpiBreachSummaryDto {
  readonly id: string;
  readonly breachType: KpiBreachSeverity;
  readonly detectedAt: string;
  readonly configVersion: string;
}

export interface KpiSummaryItemDto {
  readonly assignmentId: string;
  readonly definitionId: string;
  readonly kpiCode: string;
  readonly kpiName: string;
  readonly unit: string;
  readonly targetType: KpiTargetScopeType;
  readonly targetScopeLabel: string;
  /** Canonical NUMERIC(20,6) decimal string when calculationOutcome === 'SUCCESS'; null for NO_DATA/STALE/PROCESSING_ERROR. */
  readonly currentValue: string | null;
  readonly targetValue: string | null;
  readonly warningThreshold: string | null;
  readonly criticalThreshold: string | null;
  readonly thresholdMode: KpiThresholdMode | null;
  readonly inclusive: boolean | null;
  readonly statusCode: KpiStatusCodeValue;
  readonly calculationOutcome: KpiCalculationOutcomeCode;
  readonly dataFreshness: string;
  readonly lastEvaluatedAt: string | null;
  readonly activeBreachCount: number;
  readonly latestBreachId: string | null;
}

export interface KpiStatusBreakdownDto {
  readonly ON_TRACK: number;
  readonly WARNING: number;
  readonly CRITICAL: number;
  readonly NO_DATA: number;
  readonly STALE: number;
  readonly total: number;
}

export interface CustomerKpiDashboardResponseDto {
  readonly roleScope: KpiDashboardRoleScope;
  readonly teamSummaryItems: readonly KpiSummaryItemDto[];
  readonly myPerformanceItems: readonly KpiSummaryItemDto[];
  readonly statusBreakdown: KpiStatusBreakdownDto;
  readonly tenantLifecycleState: TenantLifecycleState;
  readonly generatedAt: string;
}

export interface KpiObservationDetailDto {
  readonly observationId: string | null;
  readonly assignmentId: string;
  readonly definitionId: string;
  readonly kpiCode: string;
  readonly kpiName: string;
  readonly unit: string;
  readonly definitionVersionId: string;
  readonly versionNo: number | null;
  readonly formulaDsl: string;
  readonly targetId: string;
  readonly targetVersionNo: number | null;
  readonly effectiveFrom: string;
  readonly effectiveTo: string | null;
  readonly periodType: KpiPeriodTypeCode;
  readonly periodStart: string;
  readonly periodEnd: string;
  /** Canonical NUMERIC(20,6) decimal string when available; never fabricated as "0.000000" for NO_DATA/STALE/PROCESSING_ERROR. */
  readonly evaluatedValue: string | null;
  readonly targetValue: string | null;
  readonly warningThreshold: string | null;
  readonly criticalThreshold: string | null;
  readonly thresholdMode: KpiThresholdMode;
  readonly inclusive: boolean;
  readonly statusOutcome: KpiStatusCodeValue;
  readonly calculationOutcome: KpiCalculationOutcomeCode;
  readonly dataFreshness: string;
  readonly calculatedAt: string | null;
  readonly evaluatedAt: string | null;
  readonly configVersion: string;
  readonly isIdempotentReplay: boolean;
  readonly semanticProvenance: KpiSemanticInputProvenanceDto | null;
  readonly failureReason: string | null;
  readonly breaches: readonly KpiBreachSummaryDto[];
}

export interface KpiEvaluationRunSummaryDto {
  readonly runId: string;
  readonly assignmentId: string;
  readonly definitionVersionId: string;
  readonly versionNo: number | null;
  readonly formulaDsl: string;
  readonly targetId: string;
  readonly targetVersionNo: number | null;
  readonly effectiveFrom: string | null;
  readonly effectiveTo: string | null;
  readonly periodType: KpiPeriodTypeCode | null;
  readonly periodStart: string | null;
  readonly periodEnd: string | null;
  readonly evaluatedValue: string | null;
  readonly statusOutcome: KpiStatusCodeValue;
  readonly calculationOutcome: KpiCalculationOutcomeCode;
  readonly durationMs: number;
  readonly timestamp: string;
  readonly isIdempotentReplay: boolean;
  readonly semanticProvenance: KpiSemanticInputProvenanceDto | null;
  readonly failureReason: string | null;
}

export interface KpiAssignmentHistoryResponseDto {
  readonly summary: KpiSummaryItemDto;
  readonly observations: readonly KpiObservationDetailDto[];
  readonly evaluationRuns: readonly KpiEvaluationRunSummaryDto[];
  readonly tenantLifecycleState: TenantLifecycleState;
  readonly generatedAt: string;
}

/**
 * Trigger contract for deterministic KPI evaluation (`DEMO_09`).
 * Identity/scope (`tenantId`, `organizationId`, `actorId`, `role`) are ALWAYS derived server-side
 * from the authenticated session, and `formulaDsl` is ALWAYS loaded from the approved
 * `KPIDefinitionVersion` — never accepted from client payloads.
 */
export interface TriggerKpiEvaluationRequestDto {
  readonly assignmentId: string;
  readonly periodType: KpiPeriodTypeCode;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly configVersion?: string;
  readonly staleWindowDays?: number;
}

export interface TriggerKpiEvaluationResponseDto {
  readonly run: KpiEvaluationRunSummaryDto;
  readonly observation: KpiObservationDetailDto;
  readonly breachCreated: boolean;
  readonly breachId: string | null;
}
