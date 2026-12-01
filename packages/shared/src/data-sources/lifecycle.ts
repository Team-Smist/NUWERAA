import type { DataSourceLifecycleState, DataQualityRuleType } from "./types";
import { DEFAULT_DATA_QUALITY_POLICY, type SourceValidationRunSummary } from "./quality";

export interface DataSourceActivationGateInput {
  readonly dataSourceId: string;
  readonly currentState: DataSourceLifecycleState;
  readonly connectionSuccessful: boolean;
  readonly hasDiscoveredSchema: boolean;
  readonly mappedRequiredVariablesCount: number;
  readonly missingRequiredVariablesCount: number;
  readonly validationSummary?: SourceValidationRunSummary;
  readonly validationMaxAgeHours: number;
  readonly evaluatedAt: string;
  readonly validationConfigurationValid: boolean;
  readonly requestedByAuthorizedAdmin: boolean;
  /** Must be resolved by the trusted backend, never supplied as caller authority. */
  readonly finalApproval: { readonly resolvedByTrustedBackend: boolean; readonly actorRole: "SUPER_ADMIN" | "ADMIN" | "OTHER"; readonly actorId: string; readonly approvedAt?: string };
}
export interface DataSourceActivationGateResult {
  readonly canActivate: boolean;
  readonly targetState: DataSourceLifecycleState;
  readonly blockingReasons: readonly string[];
  /** Decision descriptor only. Persistence and audit emission belong to the consuming API workflow. */
  readonly auditDecision?: { readonly action: "DATA_SOURCE_ACTIVATED"; readonly actorId: string; readonly occurredAt: string };
}

function inspectSummary(input: DataSourceActivationGateInput): string[] {
  const errors: string[] = [];
  const summary = input.validationSummary;
  if (!summary) return ["No validation run has been executed."];
  if (summary.dataSourceId !== input.dataSourceId) errors.push("Validation run belongs to a different data source.");
  const started = Date.parse(summary.startedAt);
  const completed = Date.parse(summary.completedAt);
  const evaluated = Date.parse(input.evaluatedAt);
  if (!Number.isFinite(started) || !Number.isFinite(completed) || !Number.isFinite(evaluated) || completed < started) {
    errors.push("Validation run timestamps are invalid or inconsistent.");
  } else {
    if (completed > evaluated) errors.push("Validation run completion cannot be in the future.");
    if (Number.isFinite(input.validationMaxAgeHours) && input.validationMaxAgeHours >= 0 &&
        evaluated - completed > input.validationMaxAgeHours * 3_600_000) errors.push("Validation run is stale under the configured source policy.");
  }
  if (!Number.isFinite(input.validationMaxAgeHours) || input.validationMaxAgeHours < 0) errors.push("A finite non-negative validationMaxAgeHours policy is required.");
  const results = Array.isArray(summary.results) ? summary.results : [];
  if (!Array.isArray(summary.results)) errors.push("Validation results must be an array.");
  if (!Number.isInteger(summary.totalRulesChecked) || summary.totalRulesChecked <= 0 ||
      results.length !== summary.totalRulesChecked ||
      !Number.isInteger(summary.passedRulesCount) || !Number.isInteger(summary.failedRulesCount) ||
      summary.passedRulesCount < 0 || summary.failedRulesCount < 0 ||
      summary.passedRulesCount + summary.failedRulesCount !== summary.totalRulesChecked) {
    errors.push("Validation run rule counts are empty or internally inconsistent.");
  }
  const resultIds = new Set<string>();
  for (const result of results) {
    if (!result.ruleId || resultIds.has(result.ruleId)) errors.push("Validation results contain a missing or duplicate rule ID.");
    resultIds.add(result.ruleId);
    if (!Number.isInteger(result.checkedCount) || !Number.isInteger(result.passedCount) || !Number.isInteger(result.failedCount) ||
        result.checkedCount < 0 || result.passedCount < 0 || result.failedCount < 0 ||
        result.passedCount + result.failedCount !== result.checkedCount ||
        !Number.isFinite(result.failureRate) || result.failureRate < 0 || result.failureRate > 100) {
      errors.push(`Validation result ${result.ruleId || "(unknown)"} has inconsistent row counts.`);
    }
    if (result.severity !== "ERROR" && result.severity !== "WARNING") errors.push(`Validation result ${result.ruleId || "(unknown)"} has an invalid severity.`);
  }
  const policy = summary.policy ?? DEFAULT_DATA_QUALITY_POLICY;
  const dimensions: readonly DataQualityRuleType[] = Array.isArray(policy.requiredDimensions) ? policy.requiredDimensions : [];
  if (!Array.isArray(policy.requiredDimensions)) errors.push("Validation policy requiredDimensions must be an array.");
  for (const dimension of DEFAULT_DATA_QUALITY_POLICY.requiredDimensions) {
    if (!dimensions.includes(dimension)) errors.push(`Validation policy is missing required ${dimension} coverage.`);
  }
  for (const dimension of dimensions) {
    if (!results.some((result) => result.ruleType === dimension)) errors.push(`Validation run is missing required ${dimension} coverage.`);
  }
  if (!Number.isFinite(policy.minimumCompletenessPercentage) || policy.minimumCompletenessPercentage < 0 || policy.minimumCompletenessPercentage > 100 ||
      !Number.isFinite(policy.minimumValidityPercentage) || policy.minimumValidityPercentage < 0 || policy.minimumValidityPercentage > 100 ||
      typeof policy.warningBlocksActivation !== "boolean") errors.push("Persisted validation policy contains invalid D-046 thresholds or warning behavior.");
  const failed = results.filter((result) => !result.passed);
  const hasErrorFailure = failed.some((result) => result.severity === "ERROR");
  const hasWarningFailure = failed.some((result) => result.severity === "WARNING");
  if (summary.failedRulesCount !== failed.length || summary.passedRulesCount !== results.length - failed.length) errors.push("Validation summary pass/fail counts do not match individual results.");
  if (summary.overallStatus === "CONFIGURATION_ERROR") {
    if (!summary.configurationErrors?.length) errors.push("CONFIGURATION_ERROR requires explicit configuration errors.");
  } else if ((summary.configurationErrors?.length ?? 0) > 0) {
    errors.push("A non-configuration status cannot contain configuration errors.");
  } else if (summary.overallStatus === "FAILED" && !hasErrorFailure) {
    errors.push("FAILED status requires a failed ERROR-severity rule.");
  } else if (summary.overallStatus === "WARNING" && (hasErrorFailure || !hasWarningFailure)) {
    errors.push("WARNING status must contain warning failures and no ERROR-severity failures.");
  } else if (summary.overallStatus === "PASSED" && failed.length > 0) {
    errors.push("PASSED status cannot contain failed rules.");
  }
  return errors;
}

/** Pure policy predicate. Callers must supply persisted validation evidence and already-authorized server context. */
export function evaluateDataSourceActivationGate(input: DataSourceActivationGateInput): DataSourceActivationGateResult {
  const blockingReasons: string[] = [];
  if (input.currentState !== "TESTING") blockingReasons.push("Activation is permitted only from TESTING; FAILED sources must be retested first.");
  if (input.connectionSuccessful !== true) blockingReasons.push("Connection test has not succeeded through the real connector.");
  if (input.hasDiscoveredSchema !== true) blockingReasons.push("Data source schema has not been discovered.");
  if (!Number.isInteger(input.mappedRequiredVariablesCount) || input.mappedRequiredVariablesCount <= 0 ||
      !Number.isInteger(input.missingRequiredVariablesCount) || input.missingRequiredVariablesCount !== 0) {
    blockingReasons.push("Required semantic variable mappings incomplete or invalid.");
  }
  if (input.validationConfigurationValid !== true) blockingReasons.push("Validation configuration is invalid or incomplete.");
  blockingReasons.push(...inspectSummary(input));
  if (input.validationSummary?.overallStatus === "FAILED" || input.validationSummary?.overallStatus === "CONFIGURATION_ERROR") {
    blockingReasons.push("Data quality validation failed quality thresholds or has a configuration error.");
  }
  if (input.validationSummary?.overallStatus === "WARNING" && (input.validationSummary.policy?.warningBlocksActivation ?? true)) {
    blockingReasons.push("Warning-level quality failures block activation under the configured policy.");
  }
  if (input.requestedByAuthorizedAdmin !== true) blockingReasons.push("Activation requires an authorized Admin request.");
  if (!input.finalApproval?.resolvedByTrustedBackend || input.finalApproval.actorRole !== "SUPER_ADMIN" ||
      typeof input.finalApproval.actorId !== "string" || !input.finalApproval.actorId.trim()) {
    blockingReasons.push("Final activation approval requires trusted Super Admin authorization.");
  }
  const approvedAt = input.finalApproval?.approvedAt ?? input.evaluatedAt;
  if (!Number.isFinite(Date.parse(approvedAt)) || Date.parse(approvedAt) > Date.parse(input.evaluatedAt)) {
    blockingReasons.push("Final approval timestamp is invalid or occurs after evaluation.");
  }
  const canActivate = blockingReasons.length === 0;
  return {
    canActivate,
    targetState: canActivate ? "ACTIVE" : input.currentState,
    blockingReasons,
    auditDecision: canActivate ? { action: "DATA_SOURCE_ACTIVATED", actorId: input.finalApproval.actorId, occurredAt: approvedAt } : undefined,
  };
}

/** Non-ACTIVE sources are never eligible for KPI calculation. */
export function isSourceEligibleForKpiProcessing(state: DataSourceLifecycleState): boolean {
  return state === "ACTIVE";
}
