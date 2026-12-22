import type { DataSourceLifecycleState } from "./types";
import { DEFAULT_DATA_QUALITY_POLICY, type SourceValidationRunSummary } from "./quality";
export interface DataSourceActivationGateInput {
  /** Resolved from the trusted backend resource context, never accepted from a caller payload. */
  readonly dataSourceId?: string;
  /** Alias for the authoritative data source the validation run must belong to. */
  readonly expectedValidationDataSourceId?: string;
  readonly currentState: DataSourceLifecycleState; readonly connectionSuccessful: boolean;
  readonly hasDiscoveredSchema: boolean; readonly mappedRequiredVariablesCount: number;
  readonly missingRequiredVariablesCount: number; readonly validationSummary?: SourceValidationRunSummary;
  readonly validationConfigurationValid: boolean; readonly requestedByAuthorizedAdmin: boolean;
  /** Must be resolved from backend session/policy context, never supplied by a client. */
  readonly finalApproval: { readonly resolvedByTrustedBackend: boolean; readonly actorRole: "SUPER_ADMIN" | "ADMIN" | "OTHER"; readonly actorId: string; readonly approvedAt?: string };
  /** Policy-owned maximum age for the authoritative validation run. Defaults to 24 hours. */
  readonly validationMaxAgeMinutes?: number;
}
export interface DataSourceActivationGateResult {
  readonly canActivate: boolean; readonly targetState: DataSourceLifecycleState;
  readonly blockingReasons: readonly string[];
  /** Decision descriptor only; persistence belongs to the consuming API/audit service. */
  readonly auditDecision?: { readonly action: "DATA_SOURCE_ACTIVATED"; readonly actorId: string; readonly occurredAt: string };
}
const DEFAULT_VALIDATION_MAX_AGE_MINUTES = 24 * 60;
export function evaluateDataSourceActivationGate(input: DataSourceActivationGateInput): DataSourceActivationGateResult {
  const blockingReasons: string[] = [];
  if (input.currentState !== "TESTING") blockingReasons.push("Activation is permitted only from TESTING; FAILED sources must be retested first.");
  if (!input.connectionSuccessful) blockingReasons.push("Connection test has not succeeded.");
  if (!input.hasDiscoveredSchema) blockingReasons.push("Data source schema has not been discovered.");
  if (!Number.isInteger(input.mappedRequiredVariablesCount) || input.mappedRequiredVariablesCount < 0 ||
      !Number.isInteger(input.missingRequiredVariablesCount) || input.missingRequiredVariablesCount < 0 ||
      input.missingRequiredVariablesCount > 0 || input.mappedRequiredVariablesCount === 0) {
    blockingReasons.push("Required semantic variable mappings incomplete.");
  }
  if (!input.validationConfigurationValid) blockingReasons.push("Validation configuration is invalid or incomplete.");
  if (!input.validationSummary) {
    blockingReasons.push("No validation run has been executed.");
  } else {
    const summary = input.validationSummary;
    const required = summary.policy?.requiredDimensions ?? DEFAULT_DATA_QUALITY_POLICY.requiredDimensions;
    const present = new Set(summary.results.map((result) => result.ruleType));
    const missing = required.filter((dimension) => !present.has(dimension));
    const passed = summary.results.filter((result) => result.passed).length;
    const failed = summary.results.length - passed;
    const expectedId = (input.dataSourceId ?? input.expectedValidationDataSourceId)?.trim() ?? "";
    if (!expectedId) blockingReasons.push("Activation requires an authoritative data source ID.");
    const started = Date.parse(summary.startedAt);
    const completed = Date.parse(summary.completedAt);
    const maxAge = input.validationMaxAgeMinutes ?? DEFAULT_VALIDATION_MAX_AGE_MINUTES;
    if (expectedId && summary.dataSourceId !== expectedId) blockingReasons.push("Validation run belongs to a different data source.");
    if (!Number.isFinite(started) || !Number.isFinite(completed) || completed < started || completed > Date.now()) {
      blockingReasons.push("Validation run timestamps are invalid or incomplete.");
    } else if (!Number.isFinite(maxAge) || maxAge <= 0 || Date.now() - completed > maxAge * 60_000) {
      blockingReasons.push("Validation run is stale.");
    }
    const invalidCounts = summary.results.some((result) =>
      !Number.isInteger(result.checkedCount) || result.checkedCount <= 0 ||
      !Number.isInteger(result.passedCount) || result.passedCount < 0 ||
      !Number.isInteger(result.failedCount) || result.failedCount < 0 ||
      result.passedCount + result.failedCount !== result.checkedCount ||
      result.details?.configurationError !== undefined
    );
    const ruleIds = summary.results.map((result) => result.ruleId);
    if (summary.totalRulesChecked <= 0 || summary.results.length !== summary.totalRulesChecked ||
        new Set(ruleIds).size !== ruleIds.length || summary.passedRulesCount !== passed ||
        summary.failedRulesCount !== failed || summary.passedRulesCount + summary.failedRulesCount !== summary.totalRulesChecked ||
        invalidCounts) {
      blockingReasons.push("Validation run is empty or internally inconsistent.");
    }
    if (missing.length > 0) blockingReasons.push(`Validation run is missing required quality dimensions: ${missing.join(", ")}.`);
    if (summary.results.some((result) => result.details?.policyMinimumPassed === false)) {
      blockingReasons.push("Validation run violates a non-waivable D-046 minimum quality threshold.");
    }
    if (summary.overallStatus === "FAILED" || summary.overallStatus === "CONFIGURATION_ERROR") {
      blockingReasons.push("Data quality validation run failed quality thresholds or configuration checks.");
    }
    if (summary.overallStatus === "WARNING" && (summary.policy?.warningBlocksActivation ?? true)) {
      blockingReasons.push("Warning-level quality failures block activation under the configured policy.");
    }
    if (summary.overallStatus === "PASSED" && failed > 0) blockingReasons.push("Validation status conflicts with failed rule results.");
    if (summary.overallStatus !== "PASSED" && summary.results.every((result) => result.passed) &&
        summary.failedRulesCount === 0) blockingReasons.push("Validation summary status conflicts with passing rule results.");
  }
  if (!input.requestedByAuthorizedAdmin) blockingReasons.push("Activation requires an authorized Admin request.");
  if (!input.finalApproval.resolvedByTrustedBackend || input.finalApproval.actorRole !== "SUPER_ADMIN" ||
      !input.finalApproval.actorId?.trim()) blockingReasons.push("Final activation approval requires trusted Super Admin authorization.");
  const approvedAt = input.finalApproval.approvedAt ? Date.parse(input.finalApproval.approvedAt) : Date.now();
  if (!Number.isFinite(approvedAt) || approvedAt > Date.now()) blockingReasons.push("Final approval timestamp is invalid.");
  const canActivate = blockingReasons.length === 0;
  return {
    canActivate, targetState: canActivate ? "ACTIVE" : input.currentState, blockingReasons,
    auditDecision: canActivate ? { action: "DATA_SOURCE_ACTIVATED", actorId: input.finalApproval.actorId, occurredAt: new Date(approvedAt).toISOString() } : undefined,
  };
}
export function isSourceEligibleForKpiProcessing(state: DataSourceLifecycleState): boolean { return state === "ACTIVE"; }
