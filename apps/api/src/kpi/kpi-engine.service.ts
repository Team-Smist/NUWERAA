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

    const targetEffFromTs = target.effectiveFrom
      ? new Date(target.effectiveFrom).getTime()
      : null;
    const targetEffToTs = target.effectiveTo
      ? new Date(target.effectiveTo).getTime()
      : null;
    const pStartTs = periodStart.getTime();
    const pEndTs = periodEnd.getTime();

    // Half-open [effectiveFrom, effectiveTo) target coverage check
    if (
      (targetEffFromTs !== null && pStartTs < targetEffFromTs) ||
      (targetEffToTs !== null &&
        (pStartTs >= targetEffToTs || pEndTs > targetEffToTs))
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

    // Reject malformed or future-dated observations before freshness or formula processing.
    // Future timestamps produce negative ages and must never be treated as fresh data.
    const evaluationTimestamp = evaluationTime.getTime();
    if (!Number.isFinite(evaluationTimestamp)) {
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
        reason: 'Invalid evaluationTime supplied to KPI calculation',
      });
    }

    for (const obs of observations) {
      const recordedTimestamp = new Date(obs.recordedAt).getTime();
      if (!Number.isFinite(recordedTimestamp)) {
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
          reason: `Invalid recordedAt timestamp for variable "${obs.variableAlias}"`,
        });
      }
      if (recordedTimestamp > evaluationTimestamp) {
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
          reason: `Future-dated observation rejected for variable "${obs.variableAlias}"`,
        });
      }
    }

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

    // 6. Evaluate Target Thresholds. Invalid configuration is a processing error,
    // never a performance status or a silent direction-selection fallback.
    let thresholdEvaluation: { statusCode: KpiStatusCode; breachType?: 'WARNING' | 'CRITICAL' };
    try {
      thresholdEvaluation = this.evaluateThresholdStatus(calculatedValue, target);
    } catch (thresholdError: any) {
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
        reason: `Invalid KPI threshold configuration: ${thresholdError?.message ?? String(thresholdError)}`,
      });
    }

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
      direction,
      comparisonOperator,
    } = target;

    if (![value, targetValue, warningThreshold, criticalThreshold].every(Number.isFinite)) {
      throw new Error('KPI value and all configured thresholds must be finite numbers');
    }

    const normalizedDirection = String(direction ?? '').toUpperCase();
    const isHigherBetter =
      normalizedDirection === 'HIGHER_IS_BETTER' || normalizedDirection === 'UP';
    const isLowerBetter =
      normalizedDirection === 'LOWER_IS_BETTER' || normalizedDirection === 'DOWN';

    if (!isHigherBetter && !isLowerBetter) {
      throw new Error(`Unsupported KPI direction "${direction}"`);
    }

    const expectedOperator = isHigherBetter
      ? (inclusive ? '>=' : '>')
      : (inclusive ? '<=' : '<');

    if (comparisonOperator !== expectedOperator) {
      throw new Error(
        `Comparison operator "${comparisonOperator}" conflicts with direction "${direction}" and inclusive=${inclusive}; expected "${expectedOperator}"`
      );
    }

    if (thresholdMode !== ThresholdMode.ABSOLUTE && thresholdMode !== ThresholdMode.PERCENTAGE) {
      throw new Error(`Unsupported threshold mode "${thresholdMode}"`);
    }

    let effectiveWarning = warningThreshold;
    let effectiveCritical = criticalThreshold;

    if (thresholdMode === ThresholdMode.PERCENTAGE) {
      if (targetValue === 0) {
        throw new Error('Percentage thresholds cannot be applied to a zero target value');
      }
      for (const [name, threshold] of [
        ['warningThreshold', warningThreshold],
        ['criticalThreshold', criticalThreshold],
      ] as const) {
        if (threshold < 0 || threshold > 100) {
          throw new Error(`${name} must be between 0 and 100 percent`);
        }
      }

      const warningRatio = warningThreshold > 1 ? warningThreshold / 100 : warningThreshold;
      const criticalRatio = criticalThreshold > 1 ? criticalThreshold / 100 : criticalThreshold;
      effectiveWarning = isHigherBetter
        ? targetValue * (1 - warningRatio)
        : targetValue * (1 + warningRatio);
      effectiveCritical = isHigherBetter
        ? targetValue * (1 - criticalRatio)
        : targetValue * (1 + criticalRatio);
    }

    // Validate the complete threshold band before classifying any KPI value.
    // Higher-is-better: critical <= warning < target.
    // Lower-is-better: target < warning <= critical.
    if (isHigherBetter && !(effectiveCritical <= effectiveWarning && effectiveWarning < targetValue)) {
      throw new Error('Invalid HIGHER_IS_BETTER threshold ordering: expected critical <= warning < target');
    }
    if (isLowerBetter && !(targetValue < effectiveWarning && effectiveWarning <= effectiveCritical)) {
      throw new Error('Invalid LOWER_IS_BETTER threshold ordering: expected target < warning <= critical');
    }

    if (isHigherBetter) {
      const meetsTarget = inclusive ? value >= targetValue : value > targetValue;
      if (meetsTarget) return { statusCode: KpiStatusCode.ON_TRACK };

      const passesWarning = inclusive ? value >= effectiveWarning : value > effectiveWarning;
      if (passesWarning) {
        return { statusCode: KpiStatusCode.WARNING, breachType: 'WARNING' };
      }

      const passesCritical = inclusive ? value >= effectiveCritical : value > effectiveCritical;
      if (!passesCritical) {
        return { statusCode: KpiStatusCode.CRITICAL, breachType: 'CRITICAL' };
      }

      return { statusCode: KpiStatusCode.WARNING, breachType: 'WARNING' };
    }

    const meetsTarget = inclusive ? value <= targetValue : value < targetValue;
    if (meetsTarget) return { statusCode: KpiStatusCode.ON_TRACK };

    const passesWarning = inclusive ? value <= effectiveWarning : value < effectiveWarning;
    if (passesWarning) {
      return { statusCode: KpiStatusCode.WARNING, breachType: 'WARNING' };
    }

    const passesCritical = inclusive ? value <= effectiveCritical : value < effectiveCritical;
    if (!passesCritical) {
      return { statusCode: KpiStatusCode.CRITICAL, breachType: 'CRITICAL' };
    }

    return { statusCode: KpiStatusCode.WARNING, breachType: 'WARNING' };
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
