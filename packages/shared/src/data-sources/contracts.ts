import type { DataQualityRuleDefinition, DataQualityDimensionResult, SourceValidationRunSummary } from "./quality";
import type {
  FieldMappingDefinition,
  FieldMappingTransformation,
  PhysicalDataType,
  PhysicalFieldDescriptor,
  SemanticDataType,
  SemanticVariableDescriptor,
} from "./mapping";
import type { ActivationRequestStatus, DataSourceConnectorType, DataSourceLifecycleState } from "./types";

/** Transport contracts only; persistence and authorization stay in the API layer. */
export interface CreateDataSourceRequest { readonly name: string; readonly connectorType: DataSourceConnectorType; readonly connectionConfig: Readonly<Record<string, unknown>>; }
export interface DataSourceResponse { readonly id: string; readonly name: string; readonly connectorType: DataSourceConnectorType; readonly lifecycleState: DataSourceLifecycleState; readonly createdAt: string; readonly activatedAt?: string; readonly disabledAt?: string; }
export interface DiscoverFieldsResponse { readonly dataSourceId: string; readonly discoveredAt: string; readonly fields: readonly PhysicalFieldDescriptor[]; }
export interface CreateQualityRuleRequest { readonly dataSourceId: string; readonly rule: DataQualityRuleDefinition; }
export interface CreateFieldMappingRequest { readonly dataSourceId: string; readonly mapping: FieldMappingDefinition; }
export interface FieldMappingResponse { readonly dataSourceId: string; readonly mapping: FieldMappingDefinition; readonly semanticVariable: SemanticVariableDescriptor; }
export interface ValidationRunResponse { readonly dataSourceId: string; readonly summary: SourceValidationRunSummary; readonly results: readonly DataQualityDimensionResult[]; }
export interface CreateActivationRequest { readonly dataSourceId: string; readonly validationRunId: string; readonly requestNote?: string; }
export interface ActivationRequestResponse { readonly id: string; readonly dataSourceId: string; readonly validationRunId: string; readonly status: ActivationRequestStatus; readonly requestedAt: string; readonly reviewedAt?: string; }

/** DEMO 06 secure credential boundary: secrets are write-only and never echoed. */
export type DataSourceCredentialStatus = "CONFIGURED" | "NOT_CONFIGURED";
export interface SetDataSourceCredentialsRequest {
  readonly credentials: Readonly<Record<string, string>>;
}
export interface DataSourceCredentialStatusResponse {
  readonly dataSourceId: string;
  readonly credentialStatus: DataSourceCredentialStatus;
  readonly updatedAt?: string;
}
export interface DataSourceValidationResultDto {
  readonly scope: "CONNECTOR_CONFIGURATION";
  readonly outcome: "PASSED" | "FAILED";
  readonly checkedAt: string;
  readonly errors: readonly string[];
}
export interface ValidateDataSourceConfigurationResponse {
  readonly dataSource: DataSourceResponse;
  readonly validation: DataSourceValidationResultDto;
}
export interface DataSourceActivationRequestSummaryDto {
  readonly id: string;
  readonly dataSourceId: string;
  readonly validationRunId: string | null;
  readonly status: ActivationRequestStatus;
  readonly requestedAt: string;
  readonly reviewedAt: string | null;
  readonly requestNote: string | null;
  readonly reviewNote: string | null;
}
export interface ReviewActivationRequest { readonly decision: "APPROVED" | "REJECTED"; readonly reviewNote?: string; }

/** DEMO 08 & D-05: PhysicalField discovery, SemanticVariable catalog, FieldMapping versioning, and KPI-ready CSV ingestion. */
export interface RegisterPhysicalFieldsRequest {
  readonly fields?: readonly PhysicalFieldDescriptor[];
  readonly csvContent?: string;
}
export interface PhysicalFieldRecordResponse {
  readonly id: string;
  readonly dataSourceId: string;
  readonly namespaceName: string | null;
  readonly tableName: string | null;
  readonly fieldName: string;
  readonly physicalDataType: PhysicalDataType | string;
  readonly schemaVersion: number;
  readonly discoveredAt: string;
}
export interface CreateSemanticVariableRequest {
  readonly code: string;
  readonly name: string;
  readonly dataType: SemanticDataType;
  readonly description?: string;
}
export interface SemanticVariableRecordResponse {
  readonly id: string;
  readonly organizationId: string;
  readonly code: string;
  readonly name: string;
  readonly dataType: SemanticDataType | string;
  readonly description: string | null;
  readonly status: string;
  readonly createdAt: string;
}
export interface FieldMappingVersionResponse {
  readonly id: string;
  readonly physicalFieldId: string;
  readonly physicalFieldName: string;
  readonly physicalDataType: string;
  readonly semanticVariableId: string;
  readonly semanticVariableCode: string;
  readonly semanticVariableName: string;
  readonly semanticDataType: string;
  readonly version: number;
  readonly mappingStatus: string;
  readonly transformation: FieldMappingTransformation | null;
  readonly effectiveFrom: string;
  readonly effectiveTo: string | null;
}
export interface IngestCsvBatchRequest {
  readonly fileName?: string;
  readonly content: string;
  readonly timestampColumn?: string;
}
export interface IngestCsvBatchResponse {
  readonly batchId: string;
  readonly ingestionRunId: string;
  readonly validationRunId: string;
  readonly overallStatus: string;
  readonly mappingVersion: number;
  readonly rowsRead: number;
  readonly valuesEmitted: number;
}
