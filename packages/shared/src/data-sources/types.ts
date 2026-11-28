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
  readonly permissionCodes: readonly ("VIEW" | "CREATE" | "UPDATE" | "DELETE" | "EXPORT")[];
}
