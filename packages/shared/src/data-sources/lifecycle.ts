import type { DataSourceLifecycleState } from "./types";
import type { SourceValidationRunSummary } from "./quality";

export interface DataSourceActivationGateInput {
  readonly currentState: DataSourceLifecycleState;
  readonly connectionSuccessful: boolean;
  readonly hasDiscoveredSchema: boolean;
  readonly mappedRequiredVariablesCount: number;
  readonly missingRequiredVariablesCount: number;
  readonly validationSummary?: SourceValidationRunSummary;
  readonly isAuthorizedByAdmin: boolean;
}

export interface DataSourceActivationGateResult {
  readonly canActivate: boolean;
  readonly targetState: DataSourceLifecycleState;
  readonly blockingReasons: readonly string[];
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

  if (!input.validationSummary) {
    blockingReasons.push("No validation run has been executed.");
  } else if (input.validationSummary.overallStatus === "FAILED") {
    blockingReasons.push("Data quality validation run failed quality thresholds.");
  }

  if (!input.isAuthorizedByAdmin) {
    blockingReasons.push("Activation requires Super Admin or Admin authorization.");
  }

  const canActivate = blockingReasons.length === 0;

  return {
    canActivate,
    targetState: canActivate ? "ACTIVE" : (input.currentState === "ACTIVE" ? "FAILED" : input.currentState),
    blockingReasons,
  };
}

/**
 * Pure predicate ensuring non-ACTIVE sources are never fed into KPI calculation.
 */
export function isSourceEligibleForKpiProcessing(state: DataSourceLifecycleState): boolean {
  return state === "ACTIVE";
}
