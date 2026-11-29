import { Test, TestingModule } from '@nestjs/testing';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { KpiModule } from './kpi.module';
import {
  KpiDslParser,
  KpiDslSyntaxError,
  KpiDslValidationError,
  KpiDivisionByZeroError,
} from './kpi-dsl.parser';
import { KpiEngineService } from './kpi-engine.service';
import {
  KpiPaymentMockService,
  PaymentAttemptFact,
  SubscriptionFact,
  PayHereWebhookEvent,
} from './kpi-payment-mock.service';
import {
  KpiAggregation,
  KpiCalculationOutcome,
  KpiPeriodType,
  KpiStatusCode,
  KpiTargetType,
  ThresholdMode,
  KPIAssignment,
  KPIDefinitionVersion,
  KPITarget,
  KPIEvaluationRequest,
} from './kpi.types';

describe('KPI Engine & DSL Parser Suite', () => {
  let parser: KpiDslParser;
  let engine: KpiEngineService;
  let paymentMock: KpiPaymentMockService;

  const mockAssignment: KPIAssignment = {
    id: '11111111-1111-1111-1111-111111111111',
    organizationId: 'org-001',
    kpiDefinitionId: 'kpi-def-001',
    targetType: KpiTargetType.ORGANIZATION,
    createdByUserId: 'user-001',
    status: 'ACTIVE',
    effectiveFrom: new Date('2026-01-01T00:00:00Z'),
  };

  const mockTargetHigherIsBetter: KPITarget = {
    id: 'target-001',
    assignmentId: mockAssignment.id,
    versionNo: 1,
    targetValue: 100,
    thresholdMode: ThresholdMode.ABSOLUTE,
    comparisonOperator: '>=',
    direction: 'HIGHER_IS_BETTER',
    warningThreshold: 80,
    criticalThreshold: 60,
    inclusive: true,
    thresholdUnit: 'USD',
    effectiveFrom: new Date('2026-01-01T00:00:00Z'),
  };

  const mockTargetLowerIsBetter: KPITarget = {
    id: 'target-002',
    assignmentId: mockAssignment.id,
    versionNo: 1,
    targetValue: 10,
    thresholdMode: ThresholdMode.ABSOLUTE,
    comparisonOperator: '<=',
    direction: 'LOWER_IS_BETTER',
    warningThreshold: 15,
    criticalThreshold: 20,
    inclusive: true,
    thresholdUnit: 'ms',
    effectiveFrom: new Date('2026-01-01T00:00:00Z'),
  };

  const mockDefinitionVersion: KPIDefinitionVersion = {
    id: 'ver-001',
    kpiDefinitionId: 'kpi-def-001',
    versionNo: 1,
    formulaDsl: 'SUM(revenue) / COUNT(orders)',
    aggregation: KpiAggregation.SUM,
    effectiveFrom: new Date('2026-01-01T00:00:00Z'),
    status: 'ACTIVE',
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [KpiDslParser, KpiEngineService, KpiPaymentMockService],
    }).compile();

    parser = module.get<KpiDslParser>(KpiDslParser);
    engine = module.get<KpiEngineService>(KpiEngineService);
    paymentMock = module.get<KpiPaymentMockService>(KpiPaymentMockService);
  });

  describe('1. Restricted Grammar & Parser Constraints', () => {
    it('should tokenize and parse basic arithmetic and operator precedence', () => {
      const ast = parser.parse('10 + 20 * 2 - (8 / 4)');
      const result = parser.evaluate(ast, {});
      // 10 + 40 - 2 = 48
      expect(result).toBe(48);
    });

    it('should evaluate allowed aggregate functions: SUM, AVG, MIN, MAX, COUNT', () => {
      const data = { values: [10, 20, 30, 40] };

      expect(parser.evaluate(parser.parse('SUM(values)'), data)).toBe(100);
      expect(parser.evaluate(parser.parse('AVG(values)'), data)).toBe(25);
      expect(parser.evaluate(parser.parse('MIN(values)'), data)).toBe(10);
      expect(parser.evaluate(parser.parse('MAX(values)'), data)).toBe(40);
      expect(parser.evaluate(parser.parse('COUNT(values)'), data)).toBe(4);
    });

    it('should parse and evaluate complex KPI formula SUM(revenue) / COUNT(orders)', () => {
      const formula = 'SUM(revenue) / COUNT(orders)';
      const ast = parser.parse(formula);
      const variables = parser.extractVariables(formula);

      expect(variables).toEqual(['revenue', 'orders']);

      const evaluated = parser.evaluate(ast, {
        revenue: [150, 250, 100], // sum = 500
        orders: [1, 2],           // count = 2
      });

      expect(evaluated).toBe(250);
    });

    it('should support unary minus operations', () => {
      const ast = parser.parse('-SUM(costs) + 50');
      const res = parser.evaluate(ast, { costs: [20, 10] });
      expect(res).toBe(20);
    });

    it('should strictly reject dynamic execution keywords: eval()', () => {
      expect(() => parser.parse('eval("2 + 2")')).toThrow(KpiDslValidationError);
      expect(() => parser.tokenize('eval(x)')).toThrow(KpiDslValidationError);
    });

    it('should strictly reject Function constructor and dangerous globals', () => {
      expect(() => parser.parse('Function("return 1")()')).toThrow(KpiDslValidationError);
      expect(() => parser.parse('process.exit()')).toThrow(KpiDslValidationError);
      expect(() => parser.parse('require("fs")')).toThrow(KpiDslValidationError);
      expect(() => parser.parse('import(x)')).toThrow(KpiDslValidationError);
      expect(() => parser.parse('__proto__')).toThrow(KpiDslValidationError);
    });

    it('should reject non-whitelisted functions', () => {
      expect(() => parser.parse('SQRT(revenue)')).toThrow(
        /Disallowed or unknown function "SQRT"/
      );
      expect(() => parser.parse('ALERT(1)')).toThrow(
        /Disallowed or unknown function "ALERT"/
      );
      expect(() => parser.parse('CUSTOM_FUNC(orders)')).toThrow(
        /Disallowed or unknown function "CUSTOM_FUNC"/
      );
    });

    it('should reject unauthorized syntax, characters, and malicious payloads', () => {
      expect(() => parser.parse('SUM(revenue); DROP TABLE users;')).toThrow(KpiDslSyntaxError);
      expect(() => parser.parse('SUM(revenue) == 100')).toThrow(KpiDslSyntaxError);
      expect(() => parser.parse('revenue && orders')).toThrow(KpiDslSyntaxError);
      expect(() => parser.parse('SUM(revenue) `test`')).toThrow(KpiDslSyntaxError);
      expect(() => parser.parse('{ revenue: 1 }')).toThrow(KpiDslSyntaxError);
      expect(() => parser.parse('[1, 2, 3]')).toThrow(KpiDslSyntaxError);
      expect(() => parser.parse('')).toThrow(KpiDslSyntaxError);
      expect(() => parser.parse('   ')).toThrow(KpiDslSyntaxError);
      expect(() => parser.parse('(SUM(revenue)')).toThrow(KpiDslSyntaxError);
      expect(() => parser.parse('SUM(revenue) +')).toThrow(KpiDslSyntaxError);
    });

    it('should reject division by zero deterministically', () => {
      const ast = parser.parse('SUM(revenue) / 0');
      expect(() => parser.evaluate(ast, { revenue: [100] })).toThrow(KpiDivisionByZeroError);
    });
  });

  describe('2. Deterministic Status & Fallback Handling in KpiEngineService', () => {
    const periodStart = new Date('2026-03-01T00:00:00Z');
    const periodEnd = new Date('2026-03-31T23:59:59Z');
    const evaluationTime = new Date('2026-04-01T10:00:00Z');

    it('should enforce explicit effective-dated target requirement (no target inheritance)', () => {
      const unassignedTargetRequest: any = {
        assignment: mockAssignment,
        target: null,
        definitionVersion: mockDefinitionVersion,
        observations: [],
        periodStart,
        periodEnd,
        periodType: KpiPeriodType.MONTHLY,
      };

      const result = engine.evaluate(unassignedTargetRequest);
      expect(result.outcome).toBe(KpiCalculationOutcome.PROCESSING_ERROR);
      expect(result.reason).toContain('KPIAssignment requires an explicit effective-dated target');

      // Target with expired effective window
      const expiredTarget: KPITarget = {
        ...mockTargetHigherIsBetter,
        effectiveFrom: new Date('2025-01-01T00:00:00Z'),
        effectiveTo: new Date('2025-12-31T23:59:59Z'), // expired before March 2026
      };

      const staleTargetResult = engine.evaluate({
        assignment: mockAssignment,
        target: expiredTarget,
        definitionVersion: mockDefinitionVersion,
        observations: [
          { variableAlias: 'revenue', value: 100, recordedAt: new Date('2026-03-15T00:00:00Z') },
          { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-03-15T00:00:00Z') },
        ],
        periodStart,
        periodEnd,
        periodType: KpiPeriodType.MONTHLY,
      });

      expect(staleTargetResult.outcome).toBe(KpiCalculationOutcome.STALE);
      expect(staleTargetResult.statusCode).toBe(KpiStatusCode.STALE);
      expect(staleTargetResult.breach).toBeNull();
    });

    it('should return NO_DATA when required observation inputs are missing and NOT trigger breach', () => {
      const request: KPIEvaluationRequest = {
        assignment: mockAssignment,
        target: mockTargetHigherIsBetter,
        definitionVersion: mockDefinitionVersion,
        observations: [
          // revenue present, but orders is completely missing
          { variableAlias: 'revenue', value: 500, recordedAt: new Date('2026-03-15T12:00:00Z') },
        ],
        periodStart,
        periodEnd,
        periodType: KpiPeriodType.MONTHLY,
        evaluationTime,
      };

      const result = engine.evaluate(request);

      expect(result.outcome).toBe(KpiCalculationOutcome.NO_DATA);
      expect(result.statusCode).toBe(KpiStatusCode.NO_DATA);
      expect(result.calculatedValue).toBeNull();
      // Crucial requirement: missing data MUST NOT trigger target breach
      expect(result.breach).toBeNull();
      expect(result.reason).toContain('Missing observation data');
    });

    it('should return STALE when observations are outside valid target period and NOT trigger breach', () => {
      const request: KPIEvaluationRequest = {
        assignment: mockAssignment,
        target: mockTargetHigherIsBetter,
        definitionVersion: mockDefinitionVersion,
        observations: [
          // Observations recorded back in January, but target period is March
          { variableAlias: 'revenue', value: 1000, recordedAt: new Date('2026-01-15T12:00:00Z') },
          { variableAlias: 'orders', value: 5, recordedAt: new Date('2026-01-15T12:00:00Z') },
        ],
        periodStart,
        periodEnd,
        periodType: KpiPeriodType.MONTHLY,
        evaluationTime,
      };

      const result = engine.evaluate(request);

      expect(result.outcome).toBe(KpiCalculationOutcome.STALE);
      expect(result.statusCode).toBe(KpiStatusCode.STALE);
      expect(result.calculatedValue).toBeNull();
      // Crucial requirement: stale data MUST NOT falsely trigger target breach
      expect(result.breach).toBeNull();
      expect(result.observation.dataFreshness).toBe('STALE');
    });

    it('should return STALE when observations exceed staleWindowDays limit', () => {
      const request: KPIEvaluationRequest = {
        assignment: mockAssignment,
        target: mockTargetHigherIsBetter,
        definitionVersion: mockDefinitionVersion,
        observations: [
          { variableAlias: 'revenue', value: 500, recordedAt: new Date('2026-03-02T00:00:00Z') },
          { variableAlias: 'orders', value: 2, recordedAt: new Date('2026-03-02T00:00:00Z') },
        ],
        periodStart,
        periodEnd,
        periodType: KpiPeriodType.MONTHLY,
        evaluationTime: new Date('2026-03-25T00:00:00Z'),
        staleWindowDays: 7, // 23 days old exceeds 7 days limit
      };

      const result = engine.evaluate(request);

      expect(result.outcome).toBe(KpiCalculationOutcome.STALE);
      expect(result.statusCode).toBe(KpiStatusCode.STALE);
      expect(result.breach).toBeNull();
    });

    it('should return PROCESSING_ERROR upon division by zero and NOT trigger breach', () => {
      const request: KPIEvaluationRequest = {
        assignment: mockAssignment,
        target: mockTargetHigherIsBetter,
        definitionVersion: mockDefinitionVersion,
        observations: [
          { variableAlias: 'revenue', value: 500, recordedAt: new Date('2026-03-15T12:00:00Z') },
          { variableAlias: 'orders', value: 0, recordedAt: new Date('2026-03-15T12:00:00Z') },
        ],
        periodStart,
        periodEnd,
        periodType: KpiPeriodType.MONTHLY,
        evaluationTime,
      };

      const divZeroVersion: KPIDefinitionVersion = {
        ...mockDefinitionVersion,
        formulaDsl: 'SUM(revenue) / (COUNT(orders) - 1)', // 1 - 1 = 0
      };

      const result = engine.evaluate({
        ...request,
        definitionVersion: divZeroVersion,
      });

      expect(result.outcome).toBe(KpiCalculationOutcome.PROCESSING_ERROR);
      expect(result.statusCode).toBe(KpiStatusCode.NO_DATA);
      expect(result.calculatedValue).toBeNull();
      expect(result.breach).toBeNull();
      expect(result.reason).toContain('Division by zero');
    });

    // F-04: Strict observation period filtering
    it('F-04: should strictly filter observations by period so out-of-period observations do not contaminate formula aggregates', () => {
      const request: KPIEvaluationRequest = {
        assignment: mockAssignment,
        target: mockTargetHigherIsBetter,
        definitionVersion: mockDefinitionVersion, // SUM(revenue) / COUNT(orders)
        periodStart,
        periodEnd,
        periodType: KpiPeriodType.MONTHLY,
        evaluationTime,
        observations: [
          // Valid in-period observations for March 2026
          { variableAlias: 'revenue', value: 100, recordedAt: new Date('2026-03-10T12:00:00Z') },
          { variableAlias: 'revenue', value: 200, recordedAt: new Date('2026-03-20T12:00:00Z') },
          { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-03-15T12:00:00Z') },
          { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-03-25T12:00:00Z') },

          // Contaminating out-of-period observations (past: February 2026, future: April 2026)
          { variableAlias: 'revenue', value: 10000, recordedAt: new Date('2026-02-28T23:59:59Z') },
          { variableAlias: 'revenue', value: 50000, recordedAt: new Date('2026-04-01T00:00:01Z') },
          { variableAlias: 'orders', value: 999, recordedAt: new Date('2026-02-28T23:59:59Z') },
        ],
      };

      const result = engine.evaluate(request);

      expect(result.outcome).toBe(KpiCalculationOutcome.SUCCESS);
      // In-period sum(revenue) = 100 + 200 = 300; count(orders) = 2.
      // 300 / 2 = 150. If out-of-period observations contaminated, value would be far higher.
      expect(result.calculatedValue).toBe(150);
      expect(result.statusCode).toBe(KpiStatusCode.ON_TRACK);
    });

    it('F-04: should reject future-dated observations instead of treating negative age as fresh', () => {
      const result = engine.evaluate({
        assignment: mockAssignment,
        target: mockTargetHigherIsBetter,
        definitionVersion: mockDefinitionVersion,
        periodStart,
        periodEnd,
        periodType: KpiPeriodType.MONTHLY,
        evaluationTime: new Date('2026-03-31T23:59:59Z'),
        observations: [
          { variableAlias: 'revenue', value: 100, recordedAt: new Date('2026-03-15T12:00:00Z') },
          { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-04-01T00:00:00Z') },
        ],
      });

      expect(result.outcome).toBe(KpiCalculationOutcome.PROCESSING_ERROR);
      expect(result.statusCode).toBe(KpiStatusCode.NO_DATA);
      expect(result.calculatedValue).toBeNull();
      expect(result.breach).toBeNull();
      expect(result.reason).toContain('Future-dated observation rejected');
    });

    // F-03: Threshold evaluation for HIGHER_IS_BETTER
    it('F-03: should evaluate ON_TRACK, WARNING, and CRITICAL thresholds actively (HIGHER_IS_BETTER)', () => {
      const baseRequest: KPIEvaluationRequest = {
        assignment: mockAssignment,
        target: mockTargetHigherIsBetter, // Target = 100, Warning = 80, Critical = 60
        definitionVersion: mockDefinitionVersion, // SUM(revenue) / COUNT(orders)
        periodStart,
        periodEnd,
        periodType: KpiPeriodType.MONTHLY,
        evaluationTime,
        observations: [],
      };

      // 1. ON_TRACK: Value = 120 (>= 100)
      const onTrackResult = engine.evaluate({
        ...baseRequest,
        observations: [
          { variableAlias: 'revenue', value: 240, recordedAt: new Date('2026-03-10T00:00:00Z') },
          { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-03-10T00:00:00Z') },
          { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-03-11T00:00:00Z') },
        ],
      });
      expect(onTrackResult.calculatedValue).toBe(120);
      expect(onTrackResult.statusCode).toBe(KpiStatusCode.ON_TRACK);
      expect(onTrackResult.breach).toBeNull();

      // 2. WARNING: Value = 85 (warning <= value < target: 80 <= 85 < 100)
      const warningResult = engine.evaluate({
        ...baseRequest,
        observations: [
          { variableAlias: 'revenue', value: 85, recordedAt: new Date('2026-03-10T00:00:00Z') },
          { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-03-10T00:00:00Z') },
        ],
      });
      expect(warningResult.calculatedValue).toBe(85);
      expect(warningResult.statusCode).toBe(KpiStatusCode.WARNING);
      expect(warningResult.breach).not.toBeNull();
      expect(warningResult.breach?.breachType).toBe('WARNING');

      // 3. WARNING between critical and warning (e.g., 70: 60 <= 70 < 80)
      const midWarningResult = engine.evaluate({
        ...baseRequest,
        observations: [
          { variableAlias: 'revenue', value: 70, recordedAt: new Date('2026-03-10T00:00:00Z') },
          { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-03-10T00:00:00Z') },
        ],
      });
      expect(midWarningResult.calculatedValue).toBe(70);
      expect(midWarningResult.statusCode).toBe(KpiStatusCode.WARNING);
      expect(midWarningResult.breach?.breachType).toBe('WARNING');

      // 4. CRITICAL: Value = 50 (value < critical: 50 < 60)
      const criticalResult = engine.evaluate({
        ...baseRequest,
        observations: [
          { variableAlias: 'revenue', value: 50, recordedAt: new Date('2026-03-10T00:00:00Z') },
          { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-03-10T00:00:00Z') },
        ],
      });
      expect(criticalResult.calculatedValue).toBe(50);
      expect(criticalResult.statusCode).toBe(KpiStatusCode.CRITICAL);
      expect(criticalResult.breach).not.toBeNull();
      expect(criticalResult.breach?.breachType).toBe('CRITICAL');
    });

    // F-03: Threshold evaluation for LOWER_IS_BETTER
    it('F-03: should evaluate ON_TRACK, WARNING, and CRITICAL thresholds actively (LOWER_IS_BETTER)', () => {
      const latencyVersion: KPIDefinitionVersion = {
        id: 'ver-002',
        kpiDefinitionId: 'kpi-def-002',
        versionNo: 1,
        formulaDsl: 'AVG(latency)',
        aggregation: KpiAggregation.AVG,
        effectiveFrom: new Date('2026-01-01T00:00:00Z'),
        status: 'ACTIVE',
      };

      const baseRequest: KPIEvaluationRequest = {
        assignment: mockAssignment,
        target: mockTargetLowerIsBetter, // Target <= 10, Warning <= 15, Critical > 20
        definitionVersion: latencyVersion,
        periodStart,
        periodEnd,
        periodType: KpiPeriodType.MONTHLY,
        evaluationTime,
        observations: [],
      };

      // 1. ON_TRACK: Value = 8 (<= 10)
      const onTrack = engine.evaluate({
        ...baseRequest,
        observations: [
          { variableAlias: 'latency', value: 8, recordedAt: new Date('2026-03-10T00:00:00Z') },
        ],
      });
      expect(onTrack.calculatedValue).toBe(8);
      expect(onTrack.statusCode).toBe(KpiStatusCode.ON_TRACK);
      expect(onTrack.breach).toBeNull();

      // 2. WARNING: Value = 14 (target < value <= warning: 10 < 14 <= 15)
      const warning = engine.evaluate({
        ...baseRequest,
        observations: [
          { variableAlias: 'latency', value: 14, recordedAt: new Date('2026-03-10T00:00:00Z') },
        ],
      });
      expect(warning.calculatedValue).toBe(14);
      expect(warning.statusCode).toBe(KpiStatusCode.WARNING);
      expect(warning.breach?.breachType).toBe('WARNING');

      // 3. WARNING between warning and critical: Value = 18 (15 < 18 <= 20)
      const midWarning = engine.evaluate({
        ...baseRequest,
        observations: [
          { variableAlias: 'latency', value: 18, recordedAt: new Date('2026-03-10T00:00:00Z') },
        ],
      });
      expect(midWarning.calculatedValue).toBe(18);
      expect(midWarning.statusCode).toBe(KpiStatusCode.WARNING);
      expect(midWarning.breach?.breachType).toBe('WARNING');

      // 4. CRITICAL: Value = 25 (value > critical: 25 > 20)
      const critical = engine.evaluate({
        ...baseRequest,
        observations: [
          { variableAlias: 'latency', value: 25, recordedAt: new Date('2026-03-10T00:00:00Z') },
        ],
      });
      expect(critical.calculatedValue).toBe(25);
      expect(critical.statusCode).toBe(KpiStatusCode.CRITICAL);
      expect(critical.breach?.breachType).toBe('CRITICAL');
    });

    // F-03: Boundary edge cases (inclusive vs exclusive)
    it('F-03: should handle inclusive vs exclusive boundary edge cases deterministically', () => {
      // 1. HIGHER_IS_BETTER boundary tests
      const inclusiveTarget: KPITarget = {
        ...mockTargetHigherIsBetter,
        targetValue: 100,
        warningThreshold: 80,
        criticalThreshold: 60,
        inclusive: true,
      };

      // Value exactly at target: 100 -> ON_TRACK when inclusive
      expect(engine.evaluateThresholdStatus(100, inclusiveTarget).statusCode).toBe(KpiStatusCode.ON_TRACK);
      // Value exactly at warning: 80 -> WARNING when inclusive
      expect(engine.evaluateThresholdStatus(80, inclusiveTarget).statusCode).toBe(KpiStatusCode.WARNING);
      // Value exactly at critical: 60 -> WARNING when inclusive (value < 60 is critical, so 60 is not critical)
      expect(engine.evaluateThresholdStatus(60, inclusiveTarget).statusCode).toBe(KpiStatusCode.WARNING);
      // Value just below critical: 59.99 -> CRITICAL
      expect(engine.evaluateThresholdStatus(59.99, inclusiveTarget).statusCode).toBe(KpiStatusCode.CRITICAL);

      // Exclusive target
      const exclusiveTarget: KPITarget = {
        ...inclusiveTarget,
        comparisonOperator: '>',
        inclusive: false,
      };
      // Value exactly at target: 100 -> WARNING when exclusive (must strictly exceed target)
      expect(engine.evaluateThresholdStatus(100, exclusiveTarget).statusCode).toBe(KpiStatusCode.WARNING);
      // Value strictly above target: 100.01 -> ON_TRACK
      expect(engine.evaluateThresholdStatus(100.01, exclusiveTarget).statusCode).toBe(KpiStatusCode.ON_TRACK);
      // Value exactly at critical: 60 -> CRITICAL when exclusive (value <= critical is critical)
      expect(engine.evaluateThresholdStatus(60, exclusiveTarget).statusCode).toBe(KpiStatusCode.CRITICAL);

      // 2. LOWER_IS_BETTER boundary tests
      const inclusiveLower: KPITarget = {
        ...mockTargetLowerIsBetter,
        targetValue: 10,
        warningThreshold: 15,
        criticalThreshold: 20,
        inclusive: true,
      };
      // Exactly at target: 10 -> ON_TRACK when inclusive
      expect(engine.evaluateThresholdStatus(10, inclusiveLower).statusCode).toBe(KpiStatusCode.ON_TRACK);
      // Exactly at warning: 15 -> WARNING
      expect(engine.evaluateThresholdStatus(15, inclusiveLower).statusCode).toBe(KpiStatusCode.WARNING);
      // Exactly at critical: 20 -> WARNING when inclusive (value > 20 is critical)
      expect(engine.evaluateThresholdStatus(20, inclusiveLower).statusCode).toBe(KpiStatusCode.WARNING);
      // Just above critical: 20.01 -> CRITICAL
      expect(engine.evaluateThresholdStatus(20.01, inclusiveLower).statusCode).toBe(KpiStatusCode.CRITICAL);

      const exclusiveLower: KPITarget = {
        ...inclusiveLower,
        comparisonOperator: '<',
        inclusive: false,
      };
      // Exactly at target: 10 -> WARNING when exclusive (must strictly stay below target)
      expect(engine.evaluateThresholdStatus(10, exclusiveLower).statusCode).toBe(KpiStatusCode.WARNING);
      // Strictly below target: 9.99 -> ON_TRACK
      expect(engine.evaluateThresholdStatus(9.99, exclusiveLower).statusCode).toBe(KpiStatusCode.ON_TRACK);
      // Exactly at critical: 20 -> CRITICAL when exclusive (value >= critical is critical)
      expect(engine.evaluateThresholdStatus(20, exclusiveLower).statusCode).toBe(KpiStatusCode.CRITICAL);
    });

    it('F-03: should evaluate PERCENTAGE thresholdMode correctly for both higher and lower modes', () => {
      // HIGHER_IS_BETTER with percentage tolerances (10% warning, 25% critical)
      const percentageTargetHigher: KPITarget = {
        ...mockTargetHigherIsBetter,
        targetValue: 200,
        thresholdMode: ThresholdMode.PERCENTAGE,
        warningThreshold: 0.10, // 200 * 0.9 = 180
        criticalThreshold: 0.25, // 200 * 0.75 = 150
      };

      // 205 >= 200 -> ON_TRACK
      expect(engine.evaluateThresholdStatus(205, percentageTargetHigher).statusCode).toBe(KpiStatusCode.ON_TRACK);
      // 190 < 200, >= 180 -> WARNING
      expect(engine.evaluateThresholdStatus(190, percentageTargetHigher).statusCode).toBe(KpiStatusCode.WARNING);
      // 160 < 180, >= 150 -> WARNING
      expect(engine.evaluateThresholdStatus(160, percentageTargetHigher).statusCode).toBe(KpiStatusCode.WARNING);
      // 140 < 150 -> CRITICAL
      expect(engine.evaluateThresholdStatus(140, percentageTargetHigher).statusCode).toBe(KpiStatusCode.CRITICAL);

      // LOWER_IS_BETTER with percentage tolerances (10% warning, 25% critical)
      const percentageTargetLower: KPITarget = {
        ...mockTargetLowerIsBetter,
        targetValue: 100,
        thresholdMode: ThresholdMode.PERCENTAGE,
        warningThreshold: 0.10, // 100 * 1.1 = 110
        criticalThreshold: 0.25, // 100 * 1.25 = 125
      };

      // 95 <= 100 -> ON_TRACK
      expect(engine.evaluateThresholdStatus(95, percentageTargetLower).statusCode).toBe(KpiStatusCode.ON_TRACK);
      // 105 > 100, <= 110 -> WARNING
      expect(engine.evaluateThresholdStatus(105, percentageTargetLower).statusCode).toBe(KpiStatusCode.WARNING);
      // 120 > 110, <= 125 -> WARNING
      expect(engine.evaluateThresholdStatus(120, percentageTargetLower).statusCode).toBe(KpiStatusCode.WARNING);
      // 130 > 125 -> CRITICAL
      expect(engine.evaluateThresholdStatus(130, percentageTargetLower).statusCode).toBe(KpiStatusCode.CRITICAL);
    });

    it('F-03: should reject conflicting direction/operator and invalid threshold configurations', () => {
      expect(() => engine.evaluateThresholdStatus(90, {
        ...mockTargetHigherIsBetter,
        direction: 'LOWER_IS_BETTER',
      })).toThrow(/conflicts with direction/);

      expect(() => engine.evaluateThresholdStatus(90, {
        ...mockTargetHigherIsBetter,
        warningThreshold: 55,
        criticalThreshold: 80,
      })).toThrow(/threshold ordering/);

      expect(() => engine.evaluateThresholdStatus(90, {
        ...mockTargetHigherIsBetter,
        thresholdMode: ThresholdMode.PERCENTAGE,
        warningThreshold: 10,
        criticalThreshold: 101,
      })).toThrow(/between 0 and 100 percent/);
    });
  });

  describe('3. Payment Mock Scenarios & Webhook Integration (PayHere & Subscriptions)', () => {
    const merchantSecret = 'nuweraa-payhere-secret-abc12345';
    const merchantId = '1211111';

    // F-08: Ensure @TestOnlyMock annotations and disclaimers are present
    it('F-08: should confirm KpiPaymentMockService contains @TestOnlyMock docstrings and disclaimer comments', () => {
      const sourcePath = path.resolve(__dirname, 'kpi-payment-mock.service.ts');
      const fileContent = fs.readFileSync(sourcePath, 'utf-8');

      expect(fileContent).toContain('@TestOnlyMock');
      expect(fileContent).toContain('strictly intended for local mock and unit test environments');
      expect(fileContent).toContain('authoritative production idempotency store');
    });

    it('should compute and verify PayHere MD5 checksum matching standard specification', () => {
      const orderId = 'order-998877';
      const amount = 2500.0;
      const currency = 'LKR';
      const statusCode = 2; // Success

      const checksum = paymentMock.generatePayHereChecksum(
        merchantId,
        orderId,
        amount,
        currency,
        statusCode,
        merchantSecret
      );

      expect(typeof checksum).toBe('string');
      expect(checksum.length).toBe(32); // MD5 hex length

      const verificationResult = paymentMock.verifyPayHereChecksum(
        {
          merchant_id: merchantId,
          order_id: orderId,
          payhere_amount: amount,
          payhere_currency: currency,
          status_code: statusCode,
          md5sig: checksum,
        },
        merchantSecret
      );

      expect(verificationResult).toBe(true);

      // Verify tampered amount is rejected
      const tamperedResult = paymentMock.verifyPayHereChecksum(
        {
          merchant_id: merchantId,
          order_id: orderId,
          payhere_amount: 9999.0, // altered amount
          payhere_currency: currency,
          status_code: statusCode,
          md5sig: checksum,
        },
        merchantSecret
      );
      expect(tamperedResult).toBe(false);
    });

    it('should verify generic HMAC-SHA256 signatures deterministically', () => {
      const payload = JSON.stringify({ event: 'charge.succeeded', amount: 5000 });
      const secret = 'hmac-secret-xyz';

      const validSig = crypto
        .createHmac('sha256', secret)
        .update(payload)
        .digest('hex');

      expect(paymentMock.verifyHmacSignature(payload, validSig, secret)).toBe(true);
      expect(paymentMock.verifyHmacSignature(payload, 'deadbeef', secret)).toBe(false);
    });

    it('should process webhook idempotency and reject duplicate webhook deliveries', () => {
      paymentMock.resetCache();

      const orderId = 'order-idempotency-01';
      const paymentId = 'pay-32001122';
      const amount = 1500;
      const currency = 'USD';
      const statusCode = 2;

      const md5sig = paymentMock.generatePayHereChecksum(
        merchantId,
        orderId,
        amount,
        currency,
        statusCode,
        merchantSecret
      );

      const event: PayHereWebhookEvent = {
        merchant_id: merchantId,
        order_id: orderId,
        payment_id: paymentId,
        payhere_amount: amount,
        payhere_currency: currency,
        status_code: statusCode,
        md5sig,
      };

      // 1. First delivery -> processed successfully
      const firstResult = paymentMock.processWebhookEvent(event, merchantSecret);
      expect(firstResult.isProcessed).toBe(true);
      expect(firstResult.isDuplicate).toBe(false);
      expect(firstResult.isValidSignature).toBe(true);

      // 2. Duplicate delivery with same payment_id -> rejected as duplicate
      const duplicateResult = paymentMock.processWebhookEvent(event, merchantSecret);
      expect(duplicateResult.isProcessed).toBe(false);
      expect(duplicateResult.isDuplicate).toBe(true);
      expect(duplicateResult.reason).toContain('Duplicate webhook event');
    });

    it('should detect and reject out-of-order webhook delivery', () => {
      paymentMock.resetCache();

      const orderId = 'order-order-seq-02';
      const paymentId1 = 'pay-seq-1';
      const paymentId2 = 'pay-seq-2';

      // 1. Success event (status_code: 2) arrives
      const sigSuccess = paymentMock.generatePayHereChecksum(
        merchantId,
        orderId,
        1000,
        'USD',
        2,
        merchantSecret
      );
      const successEvent: PayHereWebhookEvent = {
        merchant_id: merchantId,
        order_id: orderId,
        payment_id: paymentId1,
        payhere_amount: 1000,
        payhere_currency: 'USD',
        status_code: 2,
        md5sig: sigSuccess,
      };

      const resSuccess = paymentMock.processWebhookEvent(successEvent, merchantSecret);
      expect(resSuccess.isProcessed).toBe(true);

      // 2. A delayed pending event (status_code: 0) arrives after success
      const sigPending = paymentMock.generatePayHereChecksum(
        merchantId,
        orderId,
        1000,
        'USD',
        0,
        merchantSecret
      );
      const delayedPendingEvent: PayHereWebhookEvent = {
        merchant_id: merchantId,
        order_id: orderId,
        payment_id: paymentId2,
        payhere_amount: 1000,
        payhere_currency: 'USD',
        status_code: 0,
        md5sig: sigPending,
      };

      const resDelayed = paymentMock.processWebhookEvent(delayedPendingEvent, merchantSecret);
      expect(resDelayed.isProcessed).toBe(false);
      expect(resDelayed.isOutOfOrder).toBe(true);
      expect(resDelayed.reason).toContain('Out-of-order event');
    });

    it('should evaluate 7-day trial and 7-day grace period subscription eligibility (D-038 & D-039)', () => {
      const now = new Date('2026-03-20T10:00:00Z');

      // 1. ACTIVE subscription -> eligible
      const activeSub: SubscriptionFact = {
        id: 'sub-active',
        tenantId: 'tenant-01',
        status: 'ACTIVE',
        startedAt: new Date('2026-01-01T00:00:00Z'),
      };
      expect(paymentMock.evaluateSubscriptionEligibility(activeSub, now).isEligible).toBe(true);

      // 2. TRIALING subscription within 7 days -> eligible
      const activeTrial: SubscriptionFact = {
        id: 'sub-trial-active',
        tenantId: 'tenant-02',
        status: 'TRIALING',
        startedAt: new Date('2026-03-15T00:00:00Z'),
        trialEndsAt: new Date('2026-03-22T00:00:00Z'),
      };
      expect(paymentMock.evaluateSubscriptionEligibility(activeTrial, now).isEligible).toBe(true);

      // 3. TRIALING expired -> ineligible
      const expiredTrial: SubscriptionFact = {
        id: 'sub-trial-expired',
        tenantId: 'tenant-03',
        status: 'TRIALING',
        startedAt: new Date('2026-03-01T00:00:00Z'),
        trialEndsAt: new Date('2026-03-08T00:00:00Z'),
      };
      expect(paymentMock.evaluateSubscriptionEligibility(expiredTrial, now).isEligible).toBe(false);

      // 4. PAST_DUE within 7-day grace period -> eligible
      const pastDueGrace: SubscriptionFact = {
        id: 'sub-grace',
        tenantId: 'tenant-04',
        status: 'PAST_DUE',
        startedAt: new Date('2026-01-01T00:00:00Z'),
        gracePeriodEndsAt: new Date('2026-03-25T00:00:00Z'),
      };
      expect(paymentMock.evaluateSubscriptionEligibility(pastDueGrace, now).isEligible).toBe(true);

      // 5. PAST_DUE grace period expired -> ineligible
      const pastDueExpired: SubscriptionFact = {
        id: 'sub-grace-expired',
        tenantId: 'tenant-05',
        status: 'PAST_DUE',
        startedAt: new Date('2026-01-01T00:00:00Z'),
        gracePeriodEndsAt: new Date('2026-03-10T00:00:00Z'),
      };
      expect(paymentMock.evaluateSubscriptionEligibility(pastDueExpired, now).isEligible).toBe(false);
    });

    it('should transform payment facts into KPI observations and calculate success rate', () => {
      const attempts: PaymentAttemptFact[] = [
        {
          id: 'att-1',
          subscriptionId: 'sub-01',
          attemptNo: 1,
          amount: 50,
          status: 'SUCCEEDED',
          occurredAt: new Date('2026-03-10T10:00:00Z'),
        },
        {
          id: 'att-2',
          subscriptionId: 'sub-01',
          attemptNo: 2,
          amount: 50,
          status: 'SUCCEEDED',
          occurredAt: new Date('2026-03-11T10:00:00Z'),
        },
        {
          id: 'att-3',
          subscriptionId: 'sub-02',
          attemptNo: 1,
          amount: 100,
          status: 'FAILED',
          occurredAt: new Date('2026-03-12T10:00:00Z'),
        },
        {
          id: 'att-4',
          subscriptionId: 'sub-03',
          attemptNo: 1,
          amount: 50,
          status: 'SUCCEEDED',
          occurredAt: new Date('2026-03-13T10:00:00Z'),
        },
      ];

      // 3 SUCCEEDED out of 4 -> 75%
      const observations = paymentMock.toObservationInputs(attempts);

      const successRateDefVersion: KPIDefinitionVersion = {
        id: 'ver-payment-rate',
        kpiDefinitionId: 'kpi-payment-rate',
        versionNo: 1,
        formulaDsl: '(SUM(successful_payments) / COUNT(payment_attempts)) * 100',
        aggregation: KpiAggregation.AVG,
        effectiveFrom: new Date('2026-01-01T00:00:00Z'),
        status: 'ACTIVE',
      };

      const paymentTarget: KPITarget = {
        id: 'target-payment',
        assignmentId: mockAssignment.id,
        versionNo: 1,
        targetValue: 80, // Target 80% success
        thresholdMode: ThresholdMode.ABSOLUTE,
        comparisonOperator: '>=',
        direction: 'HIGHER_IS_BETTER',
        warningThreshold: 70, // 70% warning
        criticalThreshold: 50, // 50% critical
        inclusive: true,
        thresholdUnit: '%',
        effectiveFrom: new Date('2026-01-01T00:00:00Z'),
      };

      const evalResponse = engine.evaluate({
        assignment: mockAssignment,
        target: paymentTarget,
        definitionVersion: successRateDefVersion,
        observations,
        periodStart: new Date('2026-03-01T00:00:00Z'),
        periodEnd: new Date('2026-03-31T23:59:59Z'),
        periodType: KpiPeriodType.MONTHLY,
      });

      expect(evalResponse.outcome).toBe(KpiCalculationOutcome.SUCCESS);
      expect(evalResponse.calculatedValue).toBe(75);
      // 75% is below target 80% but >= warning 70% -> WARNING
      expect(evalResponse.statusCode).toBe(KpiStatusCode.WARNING);
      expect(evalResponse.breach?.breachType).toBe('WARNING');
    });

    it('F-08: should throw startup error if KpiPaymentMockService is instantiated in production mode', () => {
      const originalEnv = process.env.NODE_ENV;
      try {
        process.env.NODE_ENV = 'production';
        expect(() => new KpiPaymentMockService()).toThrow(
          /KpiPaymentMockService is strictly a test\/mock service and MUST NOT be instantiated in production mode/
        );
      } finally {
        process.env.NODE_ENV = originalEnv;
      }
    });

    it('Issue #8: should prevent KpiModule dynamic provider factory from resolving KpiPaymentMockService in production', async () => {
      const originalEnv = process.env.NODE_ENV;
      try {
        process.env.NODE_ENV = 'production';
        await expect(
          Test.createTestingModule({
            imports: [KpiModule],
          }).compile()
        ).rejects.toThrow(
          /KpiPaymentMockService is strictly forbidden in production module registry/
        );
      } finally {
        process.env.NODE_ENV = originalEnv;
      }
    });
  });
});
