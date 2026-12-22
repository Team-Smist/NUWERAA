import {
  evaluateSemanticBatchKpiEligibility,
  KPI_DECIMAL_PRECISION,
  KpiBreachDetectedFact,
  KpiPeriodTypeCode,
  KpiThresholdMode,
  SemanticVariableValueBatch,
} from '@nuweraa/shared';
import {
  KPIAssignment,
  KpiCalculationOutcome,
  KPIEvaluationRunResult,
  KPIFormulaVariable,
  KPIObservationInput,
  KpiStatusCode,
  KPITarget,
  TenantIsolationViolationError,
} from './kpi.types';

export interface SemanticInputProvenance {
  readonly acceptedBatchIds: readonly string[];
  readonly mappingVersionIds: readonly string[];
  readonly dataSourceIds: readonly string[];
  readonly rejectedBatches: readonly {
    readonly batchId: string;
    readonly dataSourceId: string;
    readonly mappingVersionId: string;
    readonly reason: 'SOURCE_NOT_ACTIVE' | 'QUALITY_FAILED' | 'STALE' | 'NO_DATA';
  }[];
}

export interface ResolvedM02SemanticInputsResult {
  readonly eligibleForEvaluation: boolean;
  readonly observations: KPIObservationInput[];
  readonly provenance: SemanticInputProvenance;
  readonly fallbackOutcome?:
    | KpiCalculationOutcome.NO_DATA
    | KpiCalculationOutcome.STALE
    | KpiCalculationOutcome.PROCESSING_ERROR;
  readonly fallbackStatusCode?: KpiStatusCode.NO_DATA | KpiStatusCode.STALE;
  readonly reason?: string;
}

/**
 * Formats a finite numeric KPI value to canonical NUMERIC(20,6) fixed-scale decimal string (D-047).
 */
export function formatKpiDecimal20_6(value: number): string {
  if (!Number.isFinite(value)) {
    throw new Error(`Cannot format non-finite KPI value "${value}" as NUMERIC(20,6)`);
  }
  return value.toFixed(KPI_DECIMAL_PRECISION.scale);
}

/**
 * D-05 Cross-Member Contract Adapter (Member 02 Producer -> Member 03 KPI Engine Consumer):
 * Validates and transforms M02 `SemanticVariableValueBatch` payloads into `KPIObservationInput[]`
 * using declared `KPIFormulaVariable` mappings.
 *
 * Invariants enforced:
 * - Strict tenant and organization ownership matching.
 * - Only `ACTIVE` sources with eligible quality/freshness (`evaluateSemanticBatchKpiEligibility`) contribute inputs.
 * - Missing, null, undefined, or rejected inputs NEVER fabricate `0`; missing required inputs yield `NO_DATA` (or `STALE` when rejected for staleness).
 * - Malformed numeric strings or invalid timestamps yield `PROCESSING_ERROR` rather than coercing to `0`.
 */
export function resolveM02SemanticBatchesToKpiInputs(params: {
  tenantId: string;
  organizationId: string;
  formulaVariables: readonly KPIFormulaVariable[];
  batches: readonly SemanticVariableValueBatch[];
  referenceNowIso?: string;
}): ResolvedM02SemanticInputsResult {
  const { tenantId, organizationId, formulaVariables, batches, referenceNowIso } = params;

  for (const batch of batches) {
    if (batch.tenantId !== tenantId || batch.organizationId !== organizationId) {
      throw new TenantIsolationViolationError(
        `Semantic batch "${batch.batchId}" (tenant="${batch.tenantId}", org="${batch.organizationId}") violates target scope (tenant="${tenantId}", org="${organizationId}")`
      );
    }
  }

  const variableBySemanticId = new Map<string, KPIFormulaVariable>();
  for (const fv of formulaVariables) {
    variableBySemanticId.set(fv.semanticVariableId, fv);
  }

  const acceptedBatchIds: string[] = [];
  const mappingVersionSet = new Set<string>();
  const dataSourceSet = new Set<string>();
  const rejectedBatches: Array<{
    readonly batchId: string;
    readonly dataSourceId: string;
    readonly mappingVersionId: string;
    readonly reason: 'SOURCE_NOT_ACTIVE' | 'QUALITY_FAILED' | 'STALE' | 'NO_DATA';
  }> = [];

  // Track rejection reasons per semanticVariableId so stale batches report STALE rather than NO_DATA
  const staleSemanticVariableIds = new Set<string>();
  const observations: KPIObservationInput[] = [];

  for (const batch of batches) {
    const eligibility = evaluateSemanticBatchKpiEligibility(batch, referenceNowIso);
    if (!eligibility.eligible) {
      const rejectionReason = eligibility.outcomeIfIneligible ?? 'NO_DATA';
      rejectedBatches.push({
        batchId: batch.batchId,
        dataSourceId: batch.dataSourceId,
        mappingVersionId: batch.mappingVersionId,
        reason: rejectionReason,
      });

      if (rejectionReason === 'STALE') {
        for (const pt of batch.values) {
          staleSemanticVariableIds.add(pt.semanticVariableId);
        }
      }
      continue;
    }

    acceptedBatchIds.push(batch.batchId);
    mappingVersionSet.add(batch.mappingVersionId);
    dataSourceSet.add(batch.dataSourceId);

    for (const point of batch.values) {
      const mappedVar = variableBySemanticId.get(point.semanticVariableId);
      if (!mappedVar) {
        continue;
      }

      // Missing/null numeric values must NEVER be fabricated as 0
      if (
        point.numericValue === null ||
        point.numericValue === undefined ||
        (typeof point.numericValue === 'string' && point.numericValue.trim() === '')
      ) {
        continue;
      }

      const parsedNumeric =
        typeof point.numericValue === 'number'
          ? point.numericValue
          : Number(point.numericValue);

      if (!Number.isFinite(parsedNumeric)) {
        return {
          eligibleForEvaluation: false,
          observations: [],
          provenance: {
            acceptedBatchIds,
            mappingVersionIds: Array.from(mappingVersionSet),
            dataSourceIds: Array.from(dataSourceSet),
            rejectedBatches,
          },
          fallbackOutcome: KpiCalculationOutcome.PROCESSING_ERROR,
          fallbackStatusCode: KpiStatusCode.NO_DATA,
          reason: `Invalid numericValue "${String(point.numericValue)}" in semantic batch "${batch.batchId}" for variable "${mappedVar.variableAlias}"`,
        };
      }

      const recordedDate = new Date(point.recordedAt);
      if (Number.isNaN(recordedDate.getTime())) {
        return {
          eligibleForEvaluation: false,
          observations: [],
          provenance: {
            acceptedBatchIds,
            mappingVersionIds: Array.from(mappingVersionSet),
            dataSourceIds: Array.from(dataSourceSet),
            rejectedBatches,
          },
          fallbackOutcome: KpiCalculationOutcome.PROCESSING_ERROR,
          fallbackStatusCode: KpiStatusCode.NO_DATA,
          reason: `Invalid recordedAt timestamp "${point.recordedAt}" in semantic batch "${batch.batchId}" for variable "${mappedVar.variableAlias}"`,
        };
      }

      observations.push({
        variableAlias: mappedVar.variableAlias,
        value: parsedNumeric,
        recordedAt: recordedDate,
      });
    }
  }

  const provenance: SemanticInputProvenance = {
    acceptedBatchIds,
    mappingVersionIds: Array.from(mappingVersionSet),
    dataSourceIds: Array.from(dataSourceSet),
    rejectedBatches,
  };

  // Check required variables: never convert missing/rejected/stale inputs into 0
  const populatedAliases = new Set(observations.map((o) => o.variableAlias));
  for (const fv of formulaVariables) {
    if (!fv.isRequired) {
      continue;
    }
    if (!populatedAliases.has(fv.variableAlias)) {
      const hasStaleBatch =
        staleSemanticVariableIds.has(fv.semanticVariableId) ||
        (batches.length > 0 &&
          rejectedBatches.length === batches.length &&
          rejectedBatches.every((rb) => rb.reason === 'STALE'));

      if (hasStaleBatch) {
        return {
          eligibleForEvaluation: false,
          observations: [],
          provenance,
          fallbackOutcome: KpiCalculationOutcome.STALE,
          fallbackStatusCode: KpiStatusCode.STALE,
          reason: `Semantic variable "${fv.variableAlias}" (${fv.semanticVariableId}) has only STALE source batches`,
        };
      }

      return {
        eligibleForEvaluation: false,
        observations: [],
        provenance,
        fallbackOutcome: KpiCalculationOutcome.NO_DATA,
        fallbackStatusCode: KpiStatusCode.NO_DATA,
        reason: `No eligible ACTIVE semantic batch values found for required variable "${fv.variableAlias}" (${fv.semanticVariableId})`,
      };
    }
  }

  return {
    eligibleForEvaluation: true,
    observations,
    provenance,
  };
}

/**
 * D-06 Cross-Member Contract Builder (Member 03 KPI Engine Producer -> Member 04 Alert Service Consumer):
 * Deterministically emits an immutable `KpiBreachDetectedFact` payload ONLY when a new `WARNING` or `CRITICAL`
 * `KPIBreach` is created (`breachResult.action === 'CREATED'`).
 *
 * Returns `null` on:
 * - `ON_TRACK`, `NO_DATA`, `STALE`, or `PROCESSING_ERROR`
 * - Idempotent evaluation replays (`breachResult.isDuplicatePrevented === true`)
 *
 * Member 03 strictly never creates or mutates `Alert` records.
 */
export function buildKpiBreachDetectedFact(params: {
  tenantId: string;
  organizationId: string;
  organizationUnitId?: string | null;
  assignment: KPIAssignment;
  kpiCode: string;
  target: KPITarget;
  evaluationResult: KPIEvaluationRunResult;
  followUpRequired?: boolean;
}): KpiBreachDetectedFact | null {
  const {
    tenantId,
    organizationId,
    organizationUnitId,
    assignment,
    kpiCode,
    target,
    evaluationResult,
    followUpRequired = true,
  } = params;

  if (evaluationResult.outcome !== KpiCalculationOutcome.SUCCESS) {
    return null;
  }

  if (
    evaluationResult.statusCode !== KpiStatusCode.WARNING &&
    evaluationResult.statusCode !== KpiStatusCode.CRITICAL
  ) {
    return null;
  }

  const breach = evaluationResult.breachResult.breach;
  if (
    !breach ||
    evaluationResult.breachResult.isDuplicatePrevented ||
    evaluationResult.breachResult.action !== 'CREATED' ||
    evaluationResult.calculatedValue === null
  ) {
    return null;
  }

  const fact: KpiBreachDetectedFact = {
    breachId: breach.id,
    tenantId,
    organizationId,
    organizationUnitId:
      organizationUnitId ?? assignment.targetOrganizationUnitId ?? organizationId,
    teamId: assignment.targetTeamId ?? null,
    assignedMemberUserId: assignment.targetMemberUserId ?? null,
    assignmentId: assignment.id,
    kpiDefinitionId: assignment.kpiDefinitionId,
    kpiCode,
    observationId: evaluationResult.observation.id,
    targetId: target.id,
    periodType: evaluationResult.observation.periodType as KpiPeriodTypeCode,
    periodStart: evaluationResult.observation.periodStart.toISOString(),
    periodEnd: evaluationResult.observation.periodEnd.toISOString(),
    evaluatedValue: formatKpiDecimal20_6(evaluationResult.calculatedValue),
    targetValue: formatKpiDecimal20_6(target.targetValue),
    thresholdMode: target.thresholdMode as KpiThresholdMode,
    statusCode: evaluationResult.statusCode,
    breachSeverity:
      breach.breachType === 'CRITICAL' ? 'CRITICAL' : 'WARNING',
    configVersion: breach.configVersion,
    detectedAt: breach.detectedAt.toISOString(),
    followUpRequired,
    correlationId: evaluationResult.evaluationRun.id,
  };

  return Object.freeze(fact);
}
