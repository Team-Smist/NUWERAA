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

export interface RuleConfigurationValidation { readonly valid: boolean; readonly errors: readonly string[]; }
/** Validate rule metadata before a connector adapter or database is involved. */
export function validateDataQualityRuleDefinition(rule: DataQualityRuleDefinition): RuleConfigurationValidation {
  const errors: string[] = [];
  if (typeof rule.ruleId !== "string" || !rule.ruleId.trim()) errors.push("ruleId is required.");
  if (typeof rule.ruleName !== "string" || !rule.ruleName.trim() || rule.ruleName.length > 160) errors.push("ruleName must be 1-160 characters.");
  if (rule.severity !== "ERROR" && rule.severity !== "WARNING") errors.push("severity must be ERROR or WARNING.");
  if (!rule.config || typeof rule.config !== "object" || Array.isArray(rule.config)) errors.push("rule configuration must be an object.");
  const config = rule.config as unknown as Record<string, unknown>;
  if (rule.ruleType === "COMPLETENESS" && (!Array.isArray(config.requiredFields) || !config.requiredFields.length || config.requiredFields.some(field => typeof field !== "string" || !field.trim()) || !Number.isFinite(config.maxNullPercentage) || (config.maxNullPercentage as number) < 0 || (config.maxNullPercentage as number) > 100)) errors.push("Invalid completeness configuration.");
  if (rule.ruleType === "VALIDITY" && (typeof config.fieldName !== "string" || !config.fieldName.trim() || typeof config.expectedType !== "string" || (config.regexPattern !== undefined && typeof config.regexPattern !== "string"))) errors.push("Invalid validity configuration.");
  if (rule.ruleType === "VALIDITY" && typeof config.regexPattern === "string") { try { new RegExp(config.regexPattern); } catch { errors.push("Invalid validity regular expression."); } }
  if (rule.ruleType === "DUPLICATE" && (!Array.isArray(config.keyFields) || !config.keyFields.length || config.keyFields.some(field => typeof field !== "string" || !field.trim()) || typeof config.allowDuplicates !== "boolean" || (config.maxDuplicatePercentage !== undefined && (!Number.isFinite(config.maxDuplicatePercentage) || (config.maxDuplicatePercentage as number) < 0 || (config.maxDuplicatePercentage as number) > 100)))) errors.push("Invalid duplicate configuration.");
  if (rule.ruleType === "FRESHNESS" && (typeof config.timestampField !== "string" || !config.timestampField.trim() || !Number.isFinite(config.maxAgeHours) || (config.maxAgeHours as number) < 0 || (config.referenceTimestamp !== undefined && (typeof config.referenceTimestamp !== "string" || !Number.isFinite(Date.parse(config.referenceTimestamp)))))) errors.push("Invalid freshness configuration.");
  if (rule.ruleType === "RANGE" && (typeof config.numericField !== "string" || !config.numericField.trim() || (config.minValue !== undefined && !Number.isFinite(config.minValue)) || (config.maxValue !== undefined && !Number.isFinite(config.maxValue)) || (typeof config.minValue === "number" && typeof config.maxValue === "number" && config.minValue > config.maxValue))) errors.push("Invalid range configuration.");
  return { valid: errors.length === 0, errors };
}

/** D-046 defaults. Source-specific freshness/range values remain rule configuration. */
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

/** OpenMetadata boundary: adapter failures are operational failures, not quality results. */
export interface OpenMetadataProfilingAdapter {
  profile(input: { dataSourceId: string; connectorType: string }): Promise<{ results: readonly DataQualityDimensionResult[] }>;
}
