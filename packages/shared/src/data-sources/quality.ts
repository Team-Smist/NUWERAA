import type { DataQualityRuleType } from "./types";
import type { PhysicalDataType } from "./mapping";

export interface CompletenessRuleConfig {
  readonly requiredFields: readonly string[];
  readonly maxNullPercentage: number;
}
export interface ValidityRuleConfig {
  readonly fieldName: string;
  readonly expectedType: PhysicalDataType;
  readonly regexPattern?: string;
  readonly allowedValues?: readonly (string | number | boolean)[];
}
export interface DuplicateRuleConfig {
  readonly keyFields: readonly string[];
  readonly allowDuplicates: boolean;
  readonly maxDuplicatePercentage?: number;
}
export interface FreshnessRuleConfig {
  readonly timestampField: string;
  readonly maxAgeHours: number;
  readonly referenceTimestamp?: string;
}
export interface RangeRuleConfig {
  readonly numericField: string;
  readonly minValue?: number;
  readonly maxValue?: number;
  readonly inclusive?: boolean;
}
export type DataQualityRuleConfig =
  | CompletenessRuleConfig
  | ValidityRuleConfig
  | DuplicateRuleConfig
  | FreshnessRuleConfig
  | RangeRuleConfig;

export interface DataQualityRuleDefinition {
  readonly ruleId: string;
  readonly ruleType: DataQualityRuleType;
  readonly ruleName: string;
  readonly config: DataQualityRuleConfig;
  readonly severity: "ERROR" | "WARNING";
}

/** D-046 defaults. Freshness and range values remain governed source-specific settings. */
export interface DataQualityPolicy {
  readonly requiredDimensions: readonly DataQualityRuleType[];
  readonly minimumCompletenessPercentage: number;
  readonly minimumValidityPercentage: number;
  readonly warningBlocksActivation: boolean;
}

export const DEFAULT_DATA_QUALITY_POLICY: DataQualityPolicy = {
  requiredDimensions: ["COMPLETENESS", "VALIDITY", "DUPLICATE", "FRESHNESS", "RANGE"],
  minimumCompletenessPercentage: 95,
  minimumValidityPercentage: 98,
  warningBlocksActivation: true,
};

export interface DataQualityDimensionResult {
  readonly ruleId: string;
  readonly ruleType: DataQualityRuleType;
  readonly ruleName: string;
  readonly severity?: "ERROR" | "WARNING";
  readonly passed: boolean;
  readonly checkedCount: number;
  readonly passedCount: number;
  readonly failedCount: number;
  readonly failureRate: number;
  readonly details?: Readonly<Record<string, unknown>>;
  readonly sampleFailures?: readonly unknown[];
}

export interface SourceValidationRunSummary {
  readonly dataSourceId: string;
  readonly startedAt: string;
  readonly completedAt: string;
  readonly overallStatus: "PASSED" | "FAILED" | "WARNING" | "CONFIGURATION_ERROR";
  readonly totalRulesChecked: number;
  readonly passedRulesCount: number;
  readonly failedRulesCount: number;
  readonly results: readonly DataQualityDimensionResult[];
  readonly configurationErrors?: readonly string[];
  readonly policy?: DataQualityPolicy;
}

/** Contract boundary only: adapter errors must be surfaced as operational failures, not quality failures. */
export interface OpenMetadataProfilingAdapter {
  profile(input: { dataSourceId: string; connectorType: string }): Promise<{ results: readonly DataQualityDimensionResult[] }>;
}
