import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  KpiDslParser,
  KpiDslError,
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

    // 2. Group observations by variable alias
    const obsByAlias = new Map<string, Array<{ value: number; recordedAt: Date }>>();
    for (const obs of observations) {
      const list = obsByAlias.get(obs.variableAlias) ?? [];
      list.push({ value: obs.value, recordedAt: new Date(obs.recordedAt) });
      obsByAlias.set(obs.variableAlias, list);
    }

    // 3. Fallback Check: NO_DATA
    // If any required variable has no observations whatsoever
    for (const requiredVar of requiredAliases) {
      const records = obsByAlias.get(requiredVar);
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
      obsByAlias,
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

    // 5. Evaluate the Formula Deterministically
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
      // In percentage mode: if thresholds are expressed as fractional tolerances (e.g. 0.10 for 10%)
      if (warningThreshold > 0 && warningThreshold <= 1 && targetValue !== 0) {
        effectiveWarning = isHigherBetter
          ? targetValue * (1 - warningThreshold)
          : targetValue * (1 + warningThreshold);
      }
      if (criticalThreshold > 0 && criticalThreshold <= 1 && targetValue !== 0) {
        effectiveCritical = isHigherBetter
          ? targetValue * (1 - criticalThreshold)
          : targetValue * (1 + criticalThreshold);
      }
    }

    if (isHigherBetter) {
      // HIGHER IS BETTER: Value must meet or exceed target
      const meetsTarget = inclusive ? value >= targetValue : value > targetValue;
      if (meetsTarget) {
        return { statusCode: KpiStatusCode.ON_TRACK };
      }

      // Check Warning: between critical and warning threshold
      const meetsWarning = inclusive
        ? value >= effectiveWarning
        : value > effectiveWarning;

      if (meetsWarning) {
        return {
          statusCode: KpiStatusCode.WARNING,
          breachType: 'WARNING',
        };
      }

      // Below critical threshold
      return {
        statusCode: KpiStatusCode.CRITICAL,
        breachType: 'CRITICAL',
      };
    } else {
      // LOWER IS BETTER: Value must stay below or equal to target
      const meetsTarget = inclusive ? value <= targetValue : value < targetValue;
      if (meetsTarget) {
        return { statusCode: KpiStatusCode.ON_TRACK };
      }

      // Check Warning: between target and warning threshold
      const meetsWarning = inclusive
        ? value <= effectiveWarning
        : value < effectiveWarning;

      if (meetsWarning) {
        return {
          statusCode: KpiStatusCode.WARNING,
          breachType: 'WARNING',
        };
      }

      // Above critical threshold
      return {
        statusCode: KpiStatusCode.CRITICAL,
        breachType: 'CRITICAL',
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

    // KpiStatusCode has no PROCESSING_ERROR in Prisma enum, so safe fallback is NO_DATA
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
