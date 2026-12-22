import { Test, TestingModule } from '@nestjs/testing';
import { SemanticVariableValueBatch } from '@nuweraa/shared';
import { PrismaService } from '../prisma/prisma.service';
import { KpiDslParser } from './kpi-dsl.parser';
import { KpiEngineService } from './kpi-engine.service';
import { KpiBreachService } from './kpi-breach.service';
import {
  KpiEvaluationLifecycleService,
  SystemExecutionContext,
} from './kpi-evaluation-lifecycle.service';
import {
  buildKpiBreachDetectedFact,
  formatKpiDecimal20_6,
  resolveM02SemanticBatchesToKpiInputs,
} from './kpi-contracts.adapter';
import {
  KpiCalculationOutcome,
  KPIFormulaVariable,
  KpiPeriodType,
  KpiStatusCode,
  KpiTargetType,
  TenantIsolationViolationError,
  ThresholdMode,
} from './kpi.types';

describe('Issue #46 Cross-Member Contracts Suite (D-05 M02->M03 & D-06 M03->M04)', () => {
  const tenantId = 'tenant-retail-001';
  const organizationId = 'org-retail-001';
  const organizationUnitId = 'ou-colombo-west';
  const teamId = 'team-checkout-ops';
  const assignmentId = 'assign-aov-001';
  const definitionId = 'def-aov-001';
  const definitionVersionId = 'def-ver-aov-v1';
  const targetId = 'target-aov-v1';

  const periodStart = new Date('2026-03-01T00:00:00Z');
  const periodEnd = new Date('2026-04-01T00:00:00Z');
  const referenceNowIso = '2026-03-16T12:00:00.000Z';

  const formulaVariables: KPIFormulaVariable[] = [
    {
      id: 'fv-rev-1',
      definitionVersionId,
      semanticVariableId: 'sem-var-gross-revenue',
      variableAlias: 'revenue',
      isRequired: true,
    },
    {
      id: 'fv-ord-2',
      definitionVersionId,
      semanticVariableId: 'sem-var-order-count',
      variableAlias: 'orders',
      isRequired: true,
    },
  ];

  const validActiveSemanticBatch: SemanticVariableValueBatch = {
    batchId: 'batch-2026-03-16-01',
    tenantId,
    organizationId,
    dataSourceId: 'ds-pos-csv-01',
    sourceLifecycleState: 'ACTIVE',
    mappingVersionId: 'map-ver-retail-v2',
    qualityStatus: 'PASSED',
    ingestedAt: '2026-03-16T08:00:00.000Z',
    freshnessMaxAgeHours: 24,
    values: [
      {
        semanticVariableId: 'sem-var-gross-revenue',
        semanticVariableCode: 'GROSS_REVENUE_USD',
        recordedAt: '2026-03-15T10:00:00.000Z',
        numericValue: '90.500000',
        unit: 'USD',
      },
      {
        semanticVariableId: 'sem-var-gross-revenue',
        semanticVariableCode: 'GROSS_REVENUE_USD',
        recordedAt: '2026-03-15T14:00:00.000Z',
        numericValue: 59.5,
        unit: 'USD',
      },
      {
        semanticVariableId: 'sem-var-order-count',
        semanticVariableCode: 'ORDER_COUNT',
        recordedAt: '2026-03-15T10:00:00.000Z',
        numericValue: 1,
        unit: 'COUNT',
      },
      {
        semanticVariableId: 'sem-var-order-count',
        semanticVariableCode: 'ORDER_COUNT',
        recordedAt: '2026-03-15T14:00:00.000Z',
        numericValue: 2,
        unit: 'COUNT',
      },
    ],
  };

  let lifecycleService: KpiEvaluationLifecycleService;
  let prismaMock: any;
  let observationsStore: any[];
  let breachesStore: any[];
  let auditEventsStore: any[];

  const systemContext: SystemExecutionContext = {
    isSystemJob: true,
    systemActorKey: 'kpi-engine-evaluation-lifecycle',
    tenantId,
  };

  beforeEach(async () => {
    observationsStore = [];
    breachesStore = [];
    auditEventsStore = [];

    const mockTarget = {
      id: targetId,
      assignmentId,
      versionNo: 1,
      targetValue: '100.000000',
      thresholdMode: ThresholdMode.ABSOLUTE,
      comparisonOperator: '>=',
      direction: 'HIGHER_IS_BETTER',
      warningThreshold: '80.000000',
      criticalThreshold: '60.000000',
      inclusive: true,
      thresholdUnit: 'USD',
      effectiveFrom: new Date('2026-01-01T00:00:00Z'),
      effectiveTo: new Date('2026-07-01T00:00:00Z'),
    };

    const mockAssignment = {
      id: assignmentId,
      organizationId,
      kpiDefinitionId: definitionId,
      targetOrganizationUnitId: null,
      targetTeamId: teamId,
      targetMemberUserId: null,
      targetTeamLeaderUserId: null,
      targetType: KpiTargetType.TEAM,
      createdByUserId: 'user-admin-01',
      status: 'ACTIVE',
      effectiveFrom: new Date('2026-01-01T00:00:00Z'),
      effectiveTo: null,
      teamByTargetTeamId: {
        id: teamId,
        organizationId,
        organizationUnitId,
      },
      kpiDefinitionByKpiDefinitionId: {
        id: definitionId,
        organizationId,
        code: 'RETAIL_AVG_ORDER_VALUE',
        name: 'Average Order Value',
        unit: 'USD',
        status: 'ACTIVE',
      },
      kpiTargetByAssignmentId: [mockTarget],
    };

    const mockDefVersion = {
      id: definitionVersionId,
      kpiDefinitionId: definitionId,
      versionNo: 1,
      formulaDsl: 'SUM(revenue) / SUM(orders)',
      aggregation: 'AVG',
      effectiveFrom: new Date('2026-01-01T00:00:00Z'),
      effectiveTo: new Date('2026-07-01T00:00:00Z'),
      status: 'ACTIVE',
      kpiFormulaVariableByDefinitionVersionId: formulaVariables,
    };

    prismaMock = {
      organization: {
        findUnique: jest.fn().mockImplementation(({ where }: any) =>
          where.tenantId === tenantId
            ? Promise.resolve({ id: organizationId, tenantId, status: 'ACTIVE' })
            : Promise.resolve(null)
        ),
      },
      kPIAssignment: {
        findFirst: jest.fn().mockImplementation(({ where }: any) =>
          where.id === assignmentId && where.organizationId === organizationId
            ? Promise.resolve(mockAssignment)
            : Promise.resolve(null)
        ),
      },
      kPIDefinitionVersion: {
        findMany: jest.fn().mockResolvedValue([mockDefVersion]),
      },
      kPIObservation: {
        findFirst: jest.fn().mockImplementation(({ where }: any) => {
          const matches = observationsStore.filter(
            (o) =>
              o.assignmentId === where.assignmentId &&
              o.definitionVersionId === where.definitionVersionId &&
              o.targetId === where.targetId &&
              o.periodType === where.periodType &&
              new Date(o.periodStart).getTime() === new Date(where.periodStart).getTime() &&
              new Date(o.periodEnd).getTime() === new Date(where.periodEnd).getTime() &&
              o.configVersion === where.configVersion
          );
          return Promise.resolve(matches.length > 0 ? matches[matches.length - 1] : null);
        }),
        create: jest.fn().mockImplementation(({ data }: any) => {
          const record = { ...data, id: data.id ?? 'obs-1', calculatedAt: new Date() };
          observationsStore.push(record);
          return Promise.resolve(record);
        }),
      },
      kPIStatus: {
        upsert: jest.fn().mockImplementation(({ create }: any) =>
          Promise.resolve({ ...create, evaluatedAt: new Date() })
        ),
      },
      kPIBreach: {
        findFirst: jest.fn().mockImplementation(({ where }: any) => {
          const match = breachesStore.find(
            (b) =>
              b.observationId === where.observationId &&
              b.targetId === where.targetId &&
              b.breachType === where.breachType
          );
          return Promise.resolve(match ?? null);
        }),
        create: jest.fn().mockImplementation(({ data }: any) => {
          const record = { ...data, detectedAt: data.detectedAt ?? new Date() };
          breachesStore.push(record);
          return Promise.resolve(record);
        }),
        update: jest.fn(),
      },
      alert: {
        create: jest.fn(),
        update: jest.fn(),
      },
      auditEvent: {
        create: jest.fn().mockImplementation(({ data }: any) => {
          auditEventsStore.push(data);
          return Promise.resolve(data);
        }),
      },
      $transaction: jest.fn().mockImplementation((fn: any) => fn(prismaMock)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KpiDslParser,
        KpiEngineService,
        KpiBreachService,
        KpiEvaluationLifecycleService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    lifecycleService = module.get(KpiEvaluationLifecycleService);
  });

  describe('1. D-05 Contract (M02 SemanticVariableValueBatch -> M03 KPI Engine)', () => {
    it('accepts ACTIVE source + PASSED quality batch + approved mapping version and records provenance', () => {
      const resolved = resolveM02SemanticBatchesToKpiInputs({
        tenantId,
        organizationId,
        formulaVariables,
        batches: [validActiveSemanticBatch],
        referenceNowIso,
      });

      expect(resolved.eligibleForEvaluation).toBe(true);
      expect(resolved.observations).toHaveLength(4);
      expect(resolved.provenance).toEqual({
        acceptedBatchIds: ['batch-2026-03-16-01'],
        mappingVersionIds: ['map-ver-retail-v2'],
        dataSourceIds: ['ds-pos-csv-01'],
        rejectedBatches: [],
      });
    });

    it('rejects cross-tenant or cross-organization semantic batches with TenantIsolationViolationError', () => {
      const spoofedBatch: SemanticVariableValueBatch = {
        ...validActiveSemanticBatch,
        tenantId: 'tenant-foreign-999',
      };

      expect(() =>
        resolveM02SemanticBatchesToKpiInputs({
          tenantId,
          organizationId,
          formulaVariables,
          batches: [spoofedBatch],
          referenceNowIso,
        })
      ).toThrow(TenantIsolationViolationError);
    });

    it('returns NO_DATA (never fabricates 0 and never emits breach) when source is not ACTIVE, quality FAILED, or required input is null/missing', async () => {
      const draftBatch: SemanticVariableValueBatch = {
        ...validActiveSemanticBatch,
        batchId: 'batch-draft-01',
        sourceLifecycleState: 'DRAFT',
      };
      const failedQualityBatch: SemanticVariableValueBatch = {
        ...validActiveSemanticBatch,
        batchId: 'batch-failed-02',
        qualityStatus: 'FAILED',
      };
      const nullRevenueBatch: SemanticVariableValueBatch = {
        ...validActiveSemanticBatch,
        batchId: 'batch-null-rev-03',
        values: [
          {
            semanticVariableId: 'sem-var-gross-revenue',
            semanticVariableCode: 'GROSS_REVENUE_USD',
            recordedAt: '2026-03-15T10:00:00.000Z',
            numericValue: null, // Must NOT coerce to 0!
          },
          {
            semanticVariableId: 'sem-var-order-count',
            semanticVariableCode: 'ORDER_COUNT',
            recordedAt: '2026-03-15T10:00:00.000Z',
            numericValue: 5,
          },
        ],
      };

      const result = await lifecycleService.evaluateAssignment({
        assignmentId,
        periodStart,
        periodEnd,
        semanticBatches: [draftBatch, failedQualityBatch, nullRevenueBatch],
        referenceNowIso,
        context: systemContext,
      });

      expect(result.outcome).toBe(KpiCalculationOutcome.NO_DATA);
      expect(result.statusCode).toBe(KpiStatusCode.NO_DATA);
      expect(result.calculatedValue).toBeNull();
      expect(result.calculatedValue).not.toBe(0);
      expect(result.breachResult.breach).toBeNull();
      expect(result.breachDetectedFact).toBeNull();
      expect(prismaMock.kPIBreach.create).not.toHaveBeenCalled();
    });

    it('returns STALE (never fabricates 0 and never emits breach) when batch freshness window is exceeded', async () => {
      const expiredFreshnessBatch: SemanticVariableValueBatch = {
        ...validActiveSemanticBatch,
        batchId: 'batch-stale-01',
        ingestedAt: '2026-03-10T00:00:00.000Z',
        freshnessMaxAgeHours: 24, // 6.5 days old at referenceNowIso (2026-03-16T12:00:00Z)
      };

      const result = await lifecycleService.evaluateAssignment({
        assignmentId,
        periodStart,
        periodEnd,
        semanticBatches: [expiredFreshnessBatch],
        referenceNowIso,
        context: systemContext,
      });

      expect(result.outcome).toBe(KpiCalculationOutcome.STALE);
      expect(result.statusCode).toBe(KpiStatusCode.STALE);
      expect(result.calculatedValue).toBeNull();
      expect(result.breachResult.breach).toBeNull();
      expect(result.breachDetectedFact).toBeNull();
      expect(prismaMock.kPIBreach.create).not.toHaveBeenCalled();
    });

    it('returns PROCESSING_ERROR (never coerces to 0) on malformed numericValue in semantic batch', async () => {
      const corruptBatch: SemanticVariableValueBatch = {
        ...validActiveSemanticBatch,
        values: [
          {
            semanticVariableId: 'sem-var-gross-revenue',
            semanticVariableCode: 'GROSS_REVENUE_USD',
            recordedAt: '2026-03-15T10:00:00.000Z',
            numericValue: 'NOT_A_NUMBER',
          },
          {
            semanticVariableId: 'sem-var-order-count',
            semanticVariableCode: 'ORDER_COUNT',
            recordedAt: '2026-03-15T10:00:00.000Z',
            numericValue: 2,
          },
        ],
      };

      const result = await lifecycleService.evaluateAssignment({
        assignmentId,
        periodStart,
        periodEnd,
        semanticBatches: [corruptBatch],
        referenceNowIso,
        context: systemContext,
      });

      expect(result.outcome).toBe(KpiCalculationOutcome.PROCESSING_ERROR);
      expect(result.calculatedValue).toBeNull();
      expect(result.breachResult.breach).toBeNull();
      expect(result.breachDetectedFact).toBeNull();
    });
  });

  describe('2. D-06 Contract (M03 KPIBreach Handoff -> M04 Alert Service)', () => {
    it('emits an immutable NUMERIC(20,6) KpiBreachDetectedFact on initial breach, suppresses duplicate fact on replay, and never creates Alert rows', async () => {
      // validActiveSemanticBatch: revenue = 90.5 + 59.5 = 150.0; orders = 1 + 2 = 3 -> 150 / 3 = 50 (< critical 60 -> CRITICAL)
      const firstEval = await lifecycleService.evaluateAssignment({
        assignmentId,
        periodStart,
        periodEnd,
        semanticBatches: [validActiveSemanticBatch],
        referenceNowIso,
        configVersion: 'cfg-2026-03',
        context: systemContext,
      });

      expect(firstEval.outcome).toBe(KpiCalculationOutcome.SUCCESS);
      expect(firstEval.calculatedValue).toBe(50);
      expect(firstEval.statusCode).toBe(KpiStatusCode.CRITICAL);

      const fact = firstEval.breachDetectedFact;
      expect(fact).not.toBeNull();
      expect(Object.isFrozen(fact)).toBe(true);
      expect(fact).toEqual({
        breachId: firstEval.breachResult.breach!.id,
        tenantId,
        organizationId,
        organizationUnitId,
        teamId,
        assignedMemberUserId: null,
        assignmentId,
        kpiDefinitionId: definitionId,
        kpiCode: 'RETAIL_AVG_ORDER_VALUE',
        observationId: firstEval.observation.id,
        targetId,
        periodType: 'MONTHLY',
        periodStart: periodStart.toISOString(),
        periodEnd: periodEnd.toISOString(),
        evaluatedValue: '50.000000',
        targetValue: '100.000000',
        thresholdMode: 'ABSOLUTE',
        statusCode: 'CRITICAL',
        breachSeverity: 'CRITICAL',
        configVersion: 'cfg-2026-03',
        detectedAt: firstEval.breachResult.breach!.detectedAt.toISOString(),
        followUpRequired: true,
        correlationId: firstEval.evaluationRun.id,
      });

      // Provenance recorded in AuditEvent metadata
      expect(auditEventsStore[0].metadata.semanticProvenance).toEqual({
        acceptedBatchIds: ['batch-2026-03-16-01'],
        mappingVersionIds: ['map-ver-retail-v2'],
        dataSourceIds: ['ds-pos-csv-01'],
        rejectedBatches: [],
      });

      // Replay exact same semantic batch -> idempotent: no duplicate observation/breach, fact suppressed (null)
      const replayEval = await lifecycleService.evaluateAssignment({
        assignmentId,
        periodStart,
        periodEnd,
        semanticBatches: [validActiveSemanticBatch],
        referenceNowIso,
        configVersion: 'cfg-2026-03',
        context: systemContext,
      });

      expect(replayEval.isIdempotentReplay).toBe(true);
      expect(replayEval.breachResult.isDuplicatePrevented).toBe(true);
      expect(replayEval.breachDetectedFact).toBeNull();
      expect(prismaMock.kPIObservation.create).toHaveBeenCalledTimes(1);
      expect(prismaMock.kPIBreach.create).toHaveBeenCalledTimes(1);
      expect(prismaMock.kPIBreach.update).not.toHaveBeenCalled();

      // Member 03 strictly never creates or mutates Alert entities
      expect(prismaMock.alert.create).not.toHaveBeenCalled();
      expect(prismaMock.alert.update).not.toHaveBeenCalled();
    });

    it('formats NUMERIC(20,6) strings deterministically and returns null fact for ON_TRACK evaluations', async () => {
      expect(formatKpiDecimal20_6(123.45)).toBe('123.450000');

      const onTrackBatch: SemanticVariableValueBatch = {
        ...validActiveSemanticBatch,
        values: [
          {
            semanticVariableId: 'sem-var-gross-revenue',
            semanticVariableCode: 'GROSS_REVENUE_USD',
            recordedAt: '2026-03-15T10:00:00.000Z',
            numericValue: '360.000000',
          },
          {
            semanticVariableId: 'sem-var-order-count',
            semanticVariableCode: 'ORDER_COUNT',
            recordedAt: '2026-03-15T10:00:00.000Z',
            numericValue: 3,
          },
        ],
      };

      const onTrackEval = await lifecycleService.evaluateAssignment({
        assignmentId,
        periodStart,
        periodEnd,
        semanticBatches: [onTrackBatch],
        referenceNowIso,
        context: systemContext,
      });

      expect(onTrackEval.calculatedValue).toBe(120);
      expect(onTrackEval.statusCode).toBe(KpiStatusCode.ON_TRACK);
      expect(onTrackEval.breachDetectedFact).toBeNull();
      expect(
        buildKpiBreachDetectedFact({
          tenantId,
          organizationId,
          assignment: {
            id: assignmentId,
            organizationId,
            kpiDefinitionId: definitionId,
            targetType: KpiTargetType.TEAM,
            createdByUserId: 'user-admin-01',
            status: 'ACTIVE',
            effectiveFrom: new Date('2026-01-01T00:00:00Z'),
          },
          kpiCode: 'RETAIL_AVG_ORDER_VALUE',
          target: {
            id: targetId,
            assignmentId,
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
          },
          evaluationResult: onTrackEval,
        })
      ).toBeNull();
    });
  });
});
