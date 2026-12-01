import type { DataSourceLifecycleState } from "./types";
import type { SourceValidationRunSummary } from "./quality";

export interface DataSourceActivationGateInput {
  readonly currentState: DataSourceLifecycleState;
  readonly connectionSuccessful: boolean;
  readonly hasDiscoveredSchema: boolean;
  readonly mappedRequiredVariablesCount: number;
  readonly missingRequiredVariablesCount: number;
  readonly validationSummary?: SourceValidationRunSummary;
  /** The authoritative source ID retrieved by the server for this activation request. */
  readonly expectedValidationDataSourceId?: string;
  readonly validationConfigurationValid: boolean;
  readonly requestedByAuthorizedAdmin: boolean;
  /** Must be resolved from backend session/policy context, never supplied by a client. */
  readonly finalApproval: { readonly resolvedByTrustedBackend: boolean; readonly actorRole: "SUPER_ADMIN" | "ADMIN" | "OTHER"; readonly actorId: string; readonly approvedAt?: string };
}

export interface DataSourceActivationGateResult {
  readonly canActivate: boolean;
  readonly targetState: DataSourceLifecycleState;
  readonly blockingReasons: readonly string[];
  readonly auditDecision?: { readonly action: "DATA_SOURCE_ACTIVATED"; readonly actorId: string; readonly occurredAt: string };
}

/**
 * Enforces the core NUWERAA business rule:
 * "Only ACTIVE sources feed KPI processing. Activation requires connection success,
 * required mappings, valid validation configuration, acceptable quality and authorization."
 */
export function evaluateDataSourceActivationGate(
  input: DataSourceActivationGateInput
): DataSourceActivationGateResult {
  const blockingReasons: string[] = [];

  if (input.currentState !== "TESTING") {
    blockingReasons.push("Activation is permitted only from TESTING; FAILED sources must be retested first.");
  }
  if (!input.connectionSuccessful) {
    blockingReasons.push("Connection test has not succeeded.");
  }

  if (!input.hasDiscoveredSchema) {
    blockingReasons.push("Data source schema has not been discovered.");
  }

  if (input.missingRequiredVariablesCount > 0 || input.mappedRequiredVariablesCount === 0) {
    blockingReasons.push(
      `Required semantic variable mappings incomplete (${input.missingRequiredVariablesCount} missing).`
    );
  }

  if (!input.validationConfigurationValid) {
    blockingReasons.push("Validation configuration is invalid or incomplete.");
  }
  if (!input.validationSummary) {
    blockingReasons.push("No validation run has been executed.");
  } else if (input.validationSummary.overallStatus === "FAILED" || input.validationSummary.overallStatus === "CONFIGURATION_ERROR") {
    blockingReasons.push("Data quality validation run failed quality thresholds or configuration checks.");
  } else if (input.validationSummary.totalRulesChecked === 0 || input.validationSummary.results.length !== input.validationSummary.totalRulesChecked || input.validationSummary.passedRulesCount + input.validationSummary.failedRulesCount !== input.validationSummary.totalRulesChecked) {
    blockingReasons.push("Validation run is empty or internally inconsistent.");
  } else if (input.expectedValidationDataSourceId && input.validationSummary.dataSourceId !== input.expectedValidationDataSourceId) {
    blockingReasons.push("Validation run does not belong to this data source.");
  } else if ((input.validationSummary.policy?.requiredDimensions ?? ["COMPLETENESS", "VALIDITY", "DUPLICATE", "FRESHNESS", "RANGE"]).some(dimension => !input.validationSummary!.results.some(result => result.ruleType === dimension))) {
    blockingReasons.push("Validation run does not cover every required quality dimension.");
  } else if (input.validationSummary.overallStatus === "WARNING" && (input.validationSummary.policy?.warningBlocksActivation ?? true)) {
    blockingReasons.push("Warning-level quality failures block activation under the configured policy.");
  }

  if (!input.requestedByAuthorizedAdmin) {
    blockingReasons.push("Activation requires an authorized Admin request.");
  }
  if (!input.finalApproval.resolvedByTrustedBackend || input.finalApproval.actorRole !== "SUPER_ADMIN") {
    blockingReasons.push("Final activation approval requires trusted Super Admin authorization.");
  }

  const canActivate = blockingReasons.length === 0;

  return {
    canActivate,
    targetState: canActivate ? "ACTIVE" : input.currentState,
    blockingReasons,
    auditDecision: canActivate ? { action: "DATA_SOURCE_ACTIVATED", actorId: input.finalApproval.actorId, occurredAt: input.finalApproval.approvedAt ?? new Date().toISOString() } : undefined,
  };
}

/**
 * Pure predicate ensuring non-ACTIVE sources are never fed into KPI calculation.
 */
export function isSourceEligibleForKpiProcessing(state: DataSourceLifecycleState): boolean {
  return state === "ACTIVE";
}
