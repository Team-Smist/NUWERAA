import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  KpiDslParser,
  KpiDivisionByZeroError,
} from './kpi-dsl.parser';
import {
  KpiCalculationOutcome,
  KpiPeriodType,
  KpiStatusCode,
  KPIEvaluationRequest,
  KPIEvaluationResponse,
  KPIObservation,
  KPIStatus,
  KPIBreach,
  KPITarget,
  ThresholdMode,
} from './kpi.types';

@Injectable()
export class KpiEngineService {
  private readonly logger = new Logger(KpiEngineService.name);

  constructor(private readonly parser: KpiDslParser) {}

  /**
   * Main deterministic evaluation pipeline for a KPI target assignment.
   */
  public evaluate(request: KPIEvaluationRequest): KPIEvaluationResponse {
    const {
      assignment,
      target,
      definitionVersion,
      formulaVariables = [],
      observations = [],
      evaluationTime = new Date(),
      periodStart,
      periodEnd,
      periodType = KpiPeriodType.MONTHLY,
      configVersion = 'v1.0.0',
      staleWindowDays,
    } = request;

    const observationId = randomUUID();
    const statusId = randomUUID();

    // 0. Enforce explicit effective-dated target (do not assume target inheritance)
    if (!target) {
      return this.buildProcessingErrorResponse({
        assignmentId: assignment.id,
        targetId: 'UNASSIGNED',
        definitionVersionId: definitionVersion.id,
        observationId,
        statusId,
        periodType,
        periodStart,
        periodEnd,
        configVersion,
        evaluationTime,
        reason: 'KPIAssignment requires an explicit effective-dated target; target inheritance is not permitted',
      });
    }

    if (
      (target.effectiveFrom && periodEnd < target.effectiveFrom) ||
      (target.effectiveTo && periodStart > target.effectiveTo)
    ) {
      return this.buildFallbackResponse({
        assignmentId: assignment.id,
        targetId: target.id,
        definitionVersionId: definitionVersion.id,
        observationId,
        statusId,
        periodType,
        periodStart,
        periodEnd,
        configVersion,
        evaluationTime,
        outcome: KpiCalculationOutcome.STALE,
        statusCode: KpiStatusCode.STALE,
        dataFreshness: 'STALE',
        reason: `Target "${target.id}" is not effective for period [${periodStart.toISOString()} - ${periodEnd.toISOString()}]`,
      });
    }

    // 1. Parse formula and extract required variables
    let referencedVariables: string[];
    try {
      referencedVariables = this.parser.extractVariables(definitionVersion.formulaDsl);
    } catch (parseError: any) {
      this.logger.error(`Failed to parse formula: ${parseError.message}`);
      return this.buildProcessingErrorResponse({
        assignmentId: assignment.id,
        targetId: target.id,
        definitionVersionId: definitionVersion.id,
        observationId,
        statusId,
        periodType,
        periodStart,
        periodEnd,
        configVersion,
        evaluationTime,
        reason: `Formula syntax error: ${parseError.message}`,
      });
    }

    // Determine all required variables (from formula variables metadata or extracted variables)
    const requiredAliases = new Set<string>();
    if (formulaVariables.length > 0) {
      for (const fv of formulaVariables) {
        if (fv.isRequired) {
          requiredAliases.add(fv.variableAlias);
        }
      }
    }
    // All variables referenced in the formula are required by default
    for (const v of referencedVariables) {
      requiredAliases.add(v);
    }

    // F-04: Filter input observations strictly by requested evaluation period (periodStart <= timestamp <= periodEnd)
    // BEFORE building formula variable aggregates. Out-of-period observations MUST NOT contribute to formula evaluation.
    const startTs = periodStart.getTime();
    const endTs = periodEnd.getTime();

    // Track all provided observations to check for staleness/missing data
    const allObsByAlias = new Map<string, Array<{ value: number; recordedAt: Date }>>();
    for (const obs of observations) {
      const list = allObsByAlias.get(obs.variableAlias) ?? [];
      list.push({ value: obs.value, recordedAt: new Date(obs.recordedAt) });
      allObsByAlias.set(obs.variableAlias, list);
    }

    // 3. Fallback Check: NO_DATA
    // If any required variable has no observations provided whatsoever
    for (const requiredVar of requiredAliases) {
      const records = allObsByAlias.get(requiredVar);
      if (!records || records.length === 0) {
        return this.buildFallbackResponse({
          assignmentId: assignment.id,
          targetId: target.id,
          definitionVersionId: definitionVersion.id,
          observationId,
          statusId,
          periodType,
          periodStart,
          periodEnd,
          configVersion,
          evaluationTime,
          outcome: KpiCalculationOutcome.NO_DATA,
          statusCode: KpiStatusCode.NO_DATA,
          dataFreshness: 'NO_DATA',
          reason: `Missing observation data for required variable "${requiredVar}"`,
        });
      }
    }

    // 4. Fallback Check: STALE
    // Check if observations fall outside the observation window or freshness limit
    const isStale = this.checkDataStaleness({
      obsByAlias: allObsByAlias,
      requiredAliases,
      periodStart,
      periodEnd,
      evaluationTime,
      staleWindowDays,
    });

    if (isStale.stale) {
      return this.buildFallbackResponse({
        assignmentId: assignment.id,
        targetId: target.id,
        definitionVersionId: definitionVersion.id,
        observationId,
        statusId,
        periodType,
        periodStart,
        periodEnd,
        configVersion,
        evaluationTime,
        outcome: KpiCalculationOutcome.STALE,
        statusCode: KpiStatusCode.STALE,
        dataFreshness: 'STALE',
        reason: isStale.reason ?? 'Observation data is outside valid target window',
      });
    }

    // F-04: Filter strictly in-period observations for formula evaluation
    const inPeriodObservations = observations.filter((obs) => {
      const t = new Date(obs.recordedAt).getTime();
      return t >= startTs && t <= endTs;
    });

    const obsByAlias = new Map<string, Array<{ value: number; recordedAt: Date }>>();
    for (const obs of inPeriodObservations) {
      const list = obsByAlias.get(obs.variableAlias) ?? [];
      list.push({ value: obs.value, recordedAt: new Date(obs.recordedAt) });
      obsByAlias.set(obs.variableAlias, list);
    }

    for (const requiredVar of requiredAliases) {
      const inPeriodRecords = obsByAlias.get(requiredVar);
      if (!inPeriodRecords || inPeriodRecords.length === 0) {
        return this.buildFallbackResponse({
          assignmentId: assignment.id,
          targetId: target.id,
          definitionVersionId: definitionVersion.id,
          observationId,
          statusId,
          periodType,
          periodStart,
          periodEnd,
          configVersion,
          evaluationTime,
          outcome: KpiCalculationOutcome.NO_DATA,
          statusCode: KpiStatusCode.NO_DATA,
          dataFreshness: 'NO_DATA',
          reason: `Missing in-period observation data for required variable "${requiredVar}"`,
        });
      }
    }

    // 5. Evaluate the Formula Deterministically using strictly in-period observations
    const variableValues: Record<string, number[]> = {};
    for (const [alias, list] of obsByAlias.entries()) {
      variableValues[alias] = list.map((item) => item.value);
    }

    let calculatedValue: number;
    try {
      const ast = this.parser.parse(definitionVersion.formulaDsl);
      calculatedValue = this.parser.evaluate(ast, variableValues);
    } catch (calcError: any) {
      if (calcError instanceof KpiDivisionByZeroError) {
        return this.buildProcessingErrorResponse({
          assignmentId: assignment.id,
          targetId: target.id,
          definitionVersionId: definitionVersion.id,
          observationId,
          statusId,
          periodType,
          periodStart,
          periodEnd,
          configVersion,
          evaluationTime,
          reason: 'Division by zero during KPI calculation',
        });
      }

      return this.buildProcessingErrorResponse({
        assignmentId: assignment.id,
        targetId: target.id,
        definitionVersionId: definitionVersion.id,
        observationId,
        statusId,
        periodType,
        periodStart,
        periodEnd,
        configVersion,
        evaluationTime,
        reason: calcError.message ?? 'Unknown calculation error',
      });
    }

    // 6. Evaluate Target Thresholds
    const thresholdEvaluation = this.evaluateThresholdStatus(calculatedValue, target);

    const observation: KPIObservation = {
      id: observationId,
      assignmentId: assignment.id,
      definitionVersionId: definitionVersion.id,
      targetId: target.id,
      periodType,
      periodStart,
      periodEnd,
      value: calculatedValue,
      calculationOutcome: KpiCalculationOutcome.SUCCESS,
      dataFreshness: 'FRESH',
      calculatedAt: evaluationTime,
      configVersion,
    };

    const status: KPIStatus = {
      id: statusId,
      assignmentId: assignment.id,
      observationId,
      targetId: target.id,
      periodType,
      periodStart,
      periodEnd,
      status: thresholdEvaluation.statusCode,
      configVersion,
      evaluatedAt: evaluationTime,
    };

    let breach: KPIBreach | null = null;
    if (thresholdEvaluation.breachType) {
      breach = {
        id: randomUUID(),
        observationId,
        targetId: target.id,
        breachType: thresholdEvaluation.breachType,
        detectedAt: evaluationTime,
        configVersion,
      };
    }

    return {
      observation,
      status,
      breach,
      calculatedValue,
      outcome: KpiCalculationOutcome.SUCCESS,
      statusCode: thresholdEvaluation.statusCode,
    };
  }

  /**
   * Deterministically checks if observations are stale relative to the target period or freshness window.
   */
  private checkDataStaleness(params: {
    obsByAlias: Map<string, Array<{ value: number; recordedAt: Date }>>;
    requiredAliases: Set<string>;
    periodStart: Date;
    periodEnd: Date;
    evaluationTime: Date;
    staleWindowDays?: number;
  }): { stale: boolean; reason?: string } {
    const {
      obsByAlias,
      requiredAliases,
      periodStart,
      periodEnd,
      evaluationTime,
      staleWindowDays,
    } = params;

    const startTs = periodStart.getTime();
    const endTs = periodEnd.getTime();
    const maxAgeMs =
      staleWindowDays !== undefined && staleWindowDays > 0
        ? staleWindowDays * 24 * 60 * 60 * 1000
        : null;

    for (const alias of requiredAliases) {
      const records = obsByAlias.get(alias) ?? [];

      // Check if all observations for this alias are outside the window
      const inWindowRecords = records.filter((r) => {
        const t = r.recordedAt.getTime();
        return t >= startTs && t <= endTs;
      });

      if (inWindowRecords.length === 0) {
        return {
          stale: true,
          reason: `All observations for "${alias}" are outside target period [${periodStart.toISOString()} - ${periodEnd.toISOString()}]`,
        };
      }

      // If a maximum age is configured, check against latest observation
      if (maxAgeMs !== null) {
        const latestObsTime = Math.max(...inWindowRecords.map((r) => r.recordedAt.getTime()));
        if (evaluationTime.getTime() - latestObsTime > maxAgeMs) {
          return {
            stale: true,
            reason: `Latest observation for "${alias}" is older than allowable stale window (${staleWindowDays} days)`,
          };
        }
      }
    }

    return { stale: false };
  }

  /**
   * Evaluates the calculated numeric value against target thresholds deterministically.
   * F-03: Actively applies BOTH effectiveWarning AND effectiveCritical thresholds.
   *
   * Higher-is-better mode:
   * - value >= target -> ON_TRACK
   * - warning <= value < target -> WARNING
   * - value < critical -> CRITICAL
   *
   * Lower-is-better mode:
   * - value <= target -> ON_TRACK
   * - target < value <= warning -> WARNING
   * - value > critical -> CRITICAL
   */
  public evaluateThresholdStatus(
    value: number,
    target: KPITarget
  ): {
    statusCode: KpiStatusCode;
    breachType?: 'WARNING' | 'CRITICAL';
  } {
    const {
      targetValue,
      thresholdMode,
      warningThreshold,
      criticalThreshold,
      inclusive,
      direction = 'HIGHER_IS_BETTER',
      comparisonOperator,
    } = target;

    const isHigherBetter =
      direction.toUpperCase() === 'HIGHER_IS_BETTER' ||
      direction.toUpperCase() === 'UP' ||
      comparisonOperator === '>=' ||
      comparisonOperator === '>';

    // Normalize thresholds if percentage mode
    let effectiveWarning = warningThreshold;
    let effectiveCritical = criticalThreshold;

    if (thresholdMode === ThresholdMode.PERCENTAGE) {
      if (warningThreshold > 0 && targetValue !== 0) {
        const warningRatio = warningThreshold > 1 ? warningThreshold / 100 : warningThreshold;
        effectiveWarning = isHigherBetter
          ? targetValue * (1 - warningRatio)
          : targetValue * (1 + warningRatio);
      }
      if (criticalThreshold > 0 && targetValue !== 0) {
        const criticalRatio = criticalThreshold > 1 ? criticalThreshold / 100 : criticalThreshold;
        effectiveCritical = isHigherBetter
          ? targetValue * (1 - criticalRatio)
          : targetValue * (1 + criticalRatio);
      }
    }

    if (isHigherBetter) {
      // HIGHER IS BETTER:
      // 1. Meets target: ON_TRACK
      const meetsTarget = inclusive ? value >= targetValue : value > targetValue;
      if (meetsTarget) {
        return { statusCode: KpiStatusCode.ON_TRACK };
      }

      // 2. Passes warning threshold (warning <= value < target): WARNING
      const passesWarning = inclusive ? value >= effectiveWarning : value > effectiveWarning;
      if (passesWarning) {
        return {
          statusCode: KpiStatusCode.WARNING,
          breachType: 'WARNING',
        };
      }

      // 3. Below warning: check critical threshold lower bound
      // Inclusive means value >= effectiveCritical passes; failing means value < effectiveCritical.
      // Exclusive means value > effectiveCritical passes; failing means value <= effectiveCritical.
      const passesCritical = inclusive ? value >= effectiveCritical : value > effectiveCritical;
      if (!passesCritical) {
        return {
          statusCode: KpiStatusCode.CRITICAL,
          breachType: 'CRITICAL',
        };
      }

      // 4. Between critical and warning: WARNING
      return {
        statusCode: KpiStatusCode.WARNING,
        breachType: 'WARNING',
      };
    } else {
      // LOWER IS BETTER:
      // 1. Meets target: ON_TRACK
      const meetsTarget = inclusive ? value <= targetValue : value < targetValue;
      if (meetsTarget) {
        return { statusCode: KpiStatusCode.ON_TRACK };
      }

      // 2. Passes warning threshold (target < value <= warning): WARNING
      const passesWarning = inclusive ? value <= effectiveWarning : value < effectiveWarning;
      if (passesWarning) {
        return {
          statusCode: KpiStatusCode.WARNING,
          breachType: 'WARNING',
        };
      }

      // 3. Above warning: check critical threshold upper bound
      const passesCritical = inclusive ? value <= effectiveCritical : value < effectiveCritical;
      if (!passesCritical) {
        return {
          statusCode: KpiStatusCode.CRITICAL,
          breachType: 'CRITICAL',
        };
      }

      // 4. Between warning and critical: WARNING
      return {
        statusCode: KpiStatusCode.WARNING,
        breachType: 'WARNING',
      };
    }
  }

  /**
   * Helper to build a fallback response (NO_DATA, STALE) ensuring NO breaches are created.
   */
  private buildFallbackResponse(params: {
    assignmentId: string;
    targetId: string;
    definitionVersionId: string;
    observationId: string;
    statusId: string;
    periodType: KpiPeriodType;
    periodStart: Date;
    periodEnd: Date;
    configVersion: string;
    evaluationTime: Date;
    outcome: KpiCalculationOutcome;
    statusCode: KpiStatusCode;
    dataFreshness: string;
    reason: string;
  }): KPIEvaluationResponse {
    const observation: KPIObservation = {
      id: params.observationId,
      assignmentId: params.assignmentId,
      definitionVersionId: params.definitionVersionId,
      targetId: params.targetId,
      periodType: params.periodType,
      periodStart: params.periodStart,
      periodEnd: params.periodEnd,
      value: null,
      calculationOutcome: params.outcome,
      dataFreshness: params.dataFreshness,
      calculatedAt: null,
      configVersion: params.configVersion,
    };

    const status: KPIStatus = {
      id: params.statusId,
      assignmentId: params.assignmentId,
      observationId: params.observationId,
      targetId: params.targetId,
      periodType: params.periodType,
      periodStart: params.periodStart,
      periodEnd: params.periodEnd,
      status: params.statusCode,
      configVersion: params.configVersion,
      evaluatedAt: params.evaluationTime,
    };

    // Critical invariant: Missing or stale data MUST NOT trigger breaches!
    return {
      observation,
      status,
      breach: null,
      calculatedValue: null,
      outcome: params.outcome,
      statusCode: params.statusCode,
      reason: params.reason,
    };
  }

  /**
   * Helper to build a PROCESSING_ERROR response ensuring NO breaches are created.
   */
  private buildProcessingErrorResponse(params: {
    assignmentId: string;
    targetId: string;
    definitionVersionId: string;
    observationId: string;
    statusId: string;
    periodType: KpiPeriodType;
    periodStart: Date;
    periodEnd: Date;
    configVersion: string;
    evaluationTime: Date;
    reason: string;
  }): KPIEvaluationResponse {
    const observation: KPIObservation = {
      id: params.observationId,
      assignmentId: params.assignmentId,
      definitionVersionId: params.definitionVersionId,
      targetId: params.targetId,
      periodType: params.periodType,
      periodStart: params.periodStart,
      periodEnd: params.periodEnd,
      value: null,
      calculationOutcome: KpiCalculationOutcome.PROCESSING_ERROR,
      dataFreshness: 'ERROR',
      calculatedAt: null,
      configVersion: params.configVersion,
    };

    const status: KPIStatus = {
      id: params.statusId,
      assignmentId: params.assignmentId,
      observationId: params.observationId,
      targetId: params.targetId,
      periodType: params.periodType,
      periodStart: params.periodStart,
      periodEnd: params.periodEnd,
      status: KpiStatusCode.NO_DATA,
      configVersion: params.configVersion,
      evaluatedAt: params.evaluationTime,
    };

    return {
      observation,
      status,
      breach: null,
      calculatedValue: null,
      outcome: KpiCalculationOutcome.PROCESSING_ERROR,
      statusCode: KpiStatusCode.NO_DATA,
      reason: params.reason,
    };
  }
}
