export const DATA_SOURCE_CONNECTOR_TYPES = [
  "CSV",
  "EXCEL",
  "POSTGRESQL",
  "MYSQL",
  "MSSQL",
  "REST",
  "GOOGLE_SHEETS",
] as const;
export type DataSourceConnectorType = (typeof DATA_SOURCE_CONNECTOR_TYPES)[number];

export const DATA_SOURCE_LIFECYCLE_STATES = [
  "DRAFT",
  "TESTING",
  "ACTIVE",
  "FAILED",
  "DISABLED",
] as const;
export type DataSourceLifecycleState = (typeof DATA_SOURCE_LIFECYCLE_STATES)[number];

export const ACTIVATION_REQUEST_STATUSES = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
] as const;
export type ActivationRequestStatus = (typeof ACTIVATION_REQUEST_STATUSES)[number];

export const DATA_QUALITY_RULE_TYPES = [
  "COMPLETENESS",
  "VALIDITY",
  "DUPLICATE",
  "FRESHNESS",
  "RANGE",
] as const;
export type DataQualityRuleType = (typeof DATA_QUALITY_RULE_TYPES)[number];

export const INGESTION_RUN_MODES = [
  "MANUAL",
  "DAILY_SCHEDULED",
] as const;
export type IngestionRunMode = (typeof INGESTION_RUN_MODES)[number];

/** Contract only: enforcement belongs in Member 01's trusted tenant authorization layer. */
export interface DataSourceAccessGrant {
  readonly dataSourceId: string;
  readonly tenantId: string;
  readonly scopeType: "ORGANIZATION_UNIT" | "TEAM";
  readonly scopeId: string;
  readonly permissionCodes: readonly ("VIEW" | "CREATE" | "UPDATE" | "DELETE" | "EXPORT" | "ADMINISTER")[];
}

/* -------------------------------------------------------------------------- */
/* D-05 Data-Source -> KPI Engine Semantic Variable Value Batch Contract      */
/* -------------------------------------------------------------------------- */

export type SemanticBatchQualityState =
  | "PASSED"
  | "WARNING"
  | "FAILED"
  | "STALE"
  | "NO_DATA";

export interface SemanticVariableValuePoint {
  readonly semanticVariableId: string;
  readonly semanticVariableCode: string;
  readonly recordedAt: string;
  readonly numericValue?: string | number | null;
  readonly stringValue?: string | null;
  readonly booleanValue?: boolean | null;
  readonly unit?: string;
}

/**
 * `D-05` Cross-Member Contract (Producer: Member 02 -> Consumer: Member 03 KPI Engine):
 * Physical Field -> Semantic Variable -> KPI Formula.
 * Only ACTIVE sources with validated batches feed deterministic KPI calculation.
 */
export interface SemanticVariableValueBatch {
  readonly batchId: string;
  readonly tenantId: string;
  readonly organizationId: string;
  readonly dataSourceId: string;
  readonly sourceLifecycleState: DataSourceLifecycleState;
  readonly mappingVersionId: string;
  readonly qualityStatus: SemanticBatchQualityState;
  readonly ingestedAt: string;
  readonly freshnessMaxAgeHours?: number;
  readonly values: readonly SemanticVariableValuePoint[];
}

export interface SemanticBatchKpiEligibilityResult {
  readonly eligible: boolean;
  readonly outcomeIfIneligible?: "SOURCE_NOT_ACTIVE" | "QUALITY_FAILED" | "STALE" | "NO_DATA";
}

export function evaluateSemanticBatchKpiEligibility(
  batch: SemanticVariableValueBatch,
  referenceNowIso?: string,
): SemanticBatchKpiEligibilityResult {
  if (batch.sourceLifecycleState !== "ACTIVE") {
    return { eligible: false, outcomeIfIneligible: "SOURCE_NOT_ACTIVE" };
  }
  if (batch.qualityStatus === "FAILED") {
    return { eligible: false, outcomeIfIneligible: "QUALITY_FAILED" };
  }
  if (batch.qualityStatus === "STALE") {
    return { eligible: false, outcomeIfIneligible: "STALE" };
  }
  if (batch.qualityStatus === "NO_DATA" || batch.values.length === 0) {
    return { eligible: false, outcomeIfIneligible: "NO_DATA" };
  }
  if (
    batch.freshnessMaxAgeHours !== undefined &&
    Number.isFinite(batch.freshnessMaxAgeHours) &&
    batch.freshnessMaxAgeHours > 0
  ) {
    const nowMs = referenceNowIso ? Date.parse(referenceNowIso) : Date.now();
    const ingestedMs = Date.parse(batch.ingestedAt);
    if (
      !Number.isFinite(nowMs) ||
      !Number.isFinite(ingestedMs) ||
      nowMs - ingestedMs > batch.freshnessMaxAgeHours * 3_600_000
    ) {
      return { eligible: false, outcomeIfIneligible: "STALE" };
    }
  }
  return { eligible: true };
}
