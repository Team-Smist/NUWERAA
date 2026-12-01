import type { DataSourceLifecycleState } from "./types";
import { DEFAULT_DATA_QUALITY_POLICY, type SourceValidationRunSummary } from "./quality";

export interface DataSourceActivationGateInput {
  readonly dataSourceId?: string;
  readonly expectedDataSourceId?: string;
  readonly currentState: DataSourceLifecycleState;
  readonly connectionSuccessful: boolean;
  readonly hasDiscoveredSchema: boolean;
  readonly mappedRequiredVariablesCount: number;
  readonly missingRequiredVariablesCount: number;
  readonly validationSummary?: SourceValidationRunSummary;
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
  } else {
    const summary = input.validationSummary;
    const requiredDimensions = summary.policy?.requiredDimensions ?? DEFAULT_DATA_QUALITY_POLICY.requiredDimensions;
    const presentDimensions = new Set(summary.results.map((r) => r.ruleType));
    const missingDimensions = requiredDimensions.filter((d) => !presentDimensions.has(d));
    const actualPassed = summary.results.filter((r) => r.passed).length;
    const actualFailed = summary.results.filter((r) => !r.passed).length;
    const hasInconsistentResultCounts = summary.results.some(
      (r) => r.checkedCount < 0 || r.passedCount < 0 || r.failedCount < 0 || r.passedCount + r.failedCount !== r.checkedCount
    );

    const expectedId = input.expectedDataSourceId ?? input.dataSourceId;
    if (expectedId && summary.dataSourceId !== expectedId) {
      blockingReasons.push("Validation run belongs to a different data source.");
    } else if (summary.overallStatus === "FAILED" || summary.overallStatus === "CONFIGURATION_ERROR") {
      blockingReasons.push("Data quality validation run failed quality thresholds or configuration checks.");
    } else if (
      summary.totalRulesChecked === 0 ||
      summary.results.length !== summary.totalRulesChecked ||
      summary.passedRulesCount + summary.failedRulesCount !== summary.totalRulesChecked ||
      summary.passedRulesCount !== actualPassed ||
      summary.failedRulesCount !== actualFailed ||
      hasInconsistentResultCounts
    ) {
      blockingReasons.push("Validation run is empty or internally inconsistent.");
    } else if (missingDimensions.length > 0) {
      blockingReasons.push(`Validation run is missing required quality dimensions: ${missingDimensions.join(", ")}.`);
    } else if (summary.overallStatus === "WARNING" && (summary.policy?.warningBlocksActivation ?? true)) {
      blockingReasons.push("Warning-level quality failures block activation under the configured policy.");
    }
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
