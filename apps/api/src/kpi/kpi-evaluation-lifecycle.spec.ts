import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { KpiDslParser } from './kpi-dsl.parser';
import { KpiEngineService } from './kpi-engine.service';
import { KpiBreachService } from './kpi-breach.service';
import { KpiEvaluationLifecycleService } from './kpi-evaluation-lifecycle.service';
import {
  KpiCalculationOutcome,
  KpiPeriodType,
  KpiStatusCode,
  KpiTargetType,
  ThresholdMode,
  TenantIsolationViolationError,
  TargetNotFoundError,
  ProcessingError,
} from './kpi.types';

describe('KPI Evaluation Lifecycle & Persistence Suite (PR #36 Fixes)', () => {
  let lifecycleService: KpiEvaluationLifecycleService;
  let breachService: KpiBreachService;
  let prismaMock: any;
  let auditEventsStore: any[] = [];

  const mockTenantId = 'tenant-uuid-1111';
  const otherTenantId = 'tenant-uuid-2222';
  const mockOrgId = 'org-uuid-1111';
  const mockAssignmentId = 'assignment-uuid-1111';
  const mockDefinitionId = 'def-uuid-1111';
  const mockTargetId = 'target-uuid-1111';
  const mockDefVersionId = 'def-ver-uuid-1111';

  const periodStart = new Date('2026-03-01T00:00:00Z');
  const periodEnd = new Date('2026-03-31T23:59:59Z');

  const mockOrganization = {
    id: mockOrgId,
    tenantId: mockTenantId,
    name: 'Acme Corp',
    status: 'ACTIVE',
  };

  const mockTarget = {
    id: mockTargetId,
    assignmentId: mockAssignmentId,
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
    effectiveTo: null,
  };

  const mockAssignment = {
    id: mockAssignmentId,
    organizationId: mockOrgId,
    kpiDefinitionId: mockDefinitionId,
    targetType: KpiTargetType.ORGANIZATION,
    createdByUserId: 'user-1',
    status: 'ACTIVE',
    effectiveFrom: new Date('2026-01-01T00:00:00Z'),
    effectiveTo: null,
    kpiTargetByAssignmentId: [mockTarget],
  };

  const mockDefVersion = {
    id: mockDefVersionId,
    kpiDefinitionId: mockDefinitionId,
    versionNo: 1,
    formulaDsl: 'SUM(revenue) / COUNT(orders)',
    aggregation: 'SUM',
    effectiveFrom: new Date('2026-01-01T00:00:00Z'),
    effectiveTo: null,
    status: 'ACTIVE',
    kpiFormulaVariableByDefinitionVersionId: [
      {
        id: 'var-1',
        definitionVersionId: mockDefVersionId,
        semanticVariableId: 'sem-1',
        variableAlias: 'revenue',
        isRequired: true,
      },
      {
        id: 'var-2',
        definitionVersionId: mockDefVersionId,
        semanticVariableId: 'sem-2',
        variableAlias: 'orders',
        isRequired: true,
      },
    ],
  };

  beforeEach(async () => {
    auditEventsStore = [];

    prismaMock = {
      organization: {
        findUnique: jest.fn().mockImplementation(({ where }: { where: { tenantId?: string; id?: string } }) => {
          if (where.tenantId === mockTenantId || where.id === mockOrgId) {
            return Promise.resolve(mockOrganization);
          }
          return Promise.resolve(null);
        }),
      },
      user: {
        findFirst: jest.fn().mockImplementation(({ where }: any) => {
          if (where.id === 'user-1' && where.organizationId === mockOrgId) {
            return Promise.resolve({ id: 'user-1', organizationId: mockOrgId, email: 'user1@acme.com' });
          }
          return Promise.resolve(null);
        }),
      },
      kPIAssignment: {
        findFirst: jest.fn().mockImplementation(({ where }: any) => {
          if (where.id === mockAssignmentId && where.organizationId === mockOrgId) {
            return Promise.resolve(mockAssignment);
          }
          return Promise.resolve(null);
        }),
        findMany: jest.fn().mockImplementation(({ where }: any) => {
          if (where.organizationId === mockOrgId) {
            return Promise.resolve([mockAssignment]);
          }
          return Promise.resolve([]);
        }),
      },
      kPIDefinitionVersion: {
        findFirst: jest.fn().mockImplementation(({ where }: any) => {
          if (where.kpiDefinitionId === mockDefinitionId) {
            return Promise.resolve(mockDefVersion);
          }
          return Promise.resolve(null);
        }),
        findMany: jest.fn().mockImplementation(({ where }: any) => {
          if (where.kpiDefinitionId === mockDefinitionId) {
            return Promise.resolve([mockDefVersion]);
          }
          return Promise.resolve([]);
        }),
      },
      kPIObservation: {
        create: jest.fn().mockImplementation(({ data }: any) => {
          return Promise.resolve({
            ...data,
            id: data.id ?? 'obs-created-uuid',
            calculatedAt: new Date(),
          });
        }),
      },
      kPIStatus: {
        upsert: jest.fn().mockImplementation(({ create, update }: any) => {
          return Promise.resolve({
            ...create,
            id: create.id ?? 'status-created-uuid',
            evaluatedAt: new Date(),
          });
        }),
      },
      kPIBreach: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(({ data }: any) => {
          return Promise.resolve({
            ...data,
            id: data.id ?? 'breach-created-uuid',
            detectedAt: new Date(),
          });
        }),
        update: jest.fn().mockImplementation(({ where, data }: any) => {
          return Promise.resolve({
            id: where.id,
            ...data,
            detectedAt: new Date(),
          });
        }),
      },
      auditEvent: {
        create: jest.fn().mockImplementation(({ data }: any) => {
          const record = { ...data, id: data.id ?? 'audit-created-uuid', occurredAt: data.occurredAt ?? new Date() };
          auditEventsStore.push(record);
          return Promise.resolve(record);
        }),
        findMany: jest.fn().mockImplementation(({ where }: any) => {
          return Promise.resolve(
            auditEventsStore.filter((e) => {
              if (where.tenantId && e.tenantId !== where.tenantId) return false;
              if (where.action && e.action !== where.action) return false;
              if (where.resourceId && e.resourceId !== where.resourceId) return false;
              return true;
            })
          );
        }),
      },
      $transaction: jest.fn().mockImplementation((fn: any) => {
        if (typeof fn === 'function') {
          return fn(prismaMock);
        }
        return Promise.all(fn);
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KpiDslParser,
        KpiEngineService,
        KpiBreachService,
        KpiEvaluationLifecycleService,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
      ],
    }).compile();

    lifecycleService = module.get<KpiEvaluationLifecycleService>(KpiEvaluationLifecycleService);
    breachService = module.get<KpiBreachService>(KpiBreachService);
  });

  describe('1. Multi-Tenant Scoping & Isolation Invariants', () => {
    it('should throw TenantIsolationViolationError when tenant does not exist', async () => {
      await expect(
        lifecycleService.evaluateAssignment({
          tenantId: 'non-existent-tenant',
          assignmentId: mockAssignmentId,
          periodStart,
          periodEnd,
        })
      ).rejects.toThrow(TenantIsolationViolationError);
    });

    it('should throw TenantIsolationViolationError when assignment does not belong to the tenant', async () => {
      await expect(
        lifecycleService.evaluateAssignment({
          tenantId: otherTenantId,
          assignmentId: mockAssignmentId,
          periodStart,
          periodEnd,
        })
      ).rejects.toThrow(TenantIsolationViolationError);
    });

    it('should throw TargetNotFoundError when assignment has no active target for the period', async () => {
      const assignmentWithoutEffectiveTarget = {
        ...mockAssignment,
        kpiTargetByAssignmentId: [
          {
            ...mockTarget,
            effectiveFrom: new Date('2027-01-01T00:00:00Z'), // Future target only
          },
        ],
      };

      prismaMock.kPIAssignment.findFirst.mockResolvedValueOnce(assignmentWithoutEffectiveTarget);

      await expect(
        lifecycleService.evaluateAssignment({
          tenantId: mockTenantId,
          assignmentId: mockAssignmentId,
          periodStart,
          periodEnd,
        })
      ).rejects.toThrow(TargetNotFoundError);
    });

    // F-05: Multiple overlapping targets rejection
    it('F-05: should throw ProcessingError when multiple overlapping valid KPITargets exist', async () => {
      const assignmentWithOverlappingTargets = {
        ...mockAssignment,
        kpiTargetByAssignmentId: [
          {
            ...mockTarget,
            id: 'target-01',
            effectiveFrom: new Date('2026-01-01T00:00:00Z'),
            effectiveTo: new Date('2026-06-30T00:00:00Z'),
          },
          {
            ...mockTarget,
            id: 'target-02',
            effectiveFrom: new Date('2026-02-01T00:00:00Z'),
            effectiveTo: new Date('2026-07-31T00:00:00Z'),
          },
        ],
      };

      prismaMock.kPIAssignment.findFirst.mockResolvedValueOnce(assignmentWithOverlappingTargets);

      await expect(
        lifecycleService.evaluateAssignment({
          tenantId: mockTenantId,
          assignmentId: mockAssignmentId,
          periodStart,
          periodEnd,
        })
      ).rejects.toThrow(ProcessingError);
    });

    // F-05: Multiple overlapping definition versions rejection
    it('F-05: should throw ProcessingError when multiple overlapping active KPIDefinitionVersions exist', async () => {
      const overlappingVersions = [
        {
          ...mockDefVersion,
          id: 'def-ver-1',
          versionNo: 1,
          effectiveFrom: new Date('2026-01-01T00:00:00Z'),
          effectiveTo: new Date('2026-06-30T00:00:00Z'),
        },
        {
          ...mockDefVersion,
          id: 'def-ver-2',
          versionNo: 2,
          effectiveFrom: new Date('2026-02-01T00:00:00Z'),
          effectiveTo: new Date('2026-07-31T00:00:00Z'),
        },
      ];

      prismaMock.kPIDefinitionVersion.findMany.mockResolvedValueOnce(overlappingVersions);

      await expect(
        lifecycleService.evaluateAssignment({
          tenantId: mockTenantId,
          assignmentId: mockAssignmentId,
          periodStart,
          periodEnd,
        })
      ).rejects.toThrow(ProcessingError);
    });
  });

  describe('2. Evaluation Persistence & Status Lifecycle', () => {
    it('should evaluate ON_TRACK status, persist KPIObservation & KPIStatus in $transaction, and record audit log', async () => {
      const observations = [
        { variableAlias: 'revenue', value: 300, recordedAt: new Date('2026-03-15T10:00:00Z') },
        { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-03-15T10:00:00Z') },
        { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-03-16T10:00:00Z') },
      ]; // 300 / 2 = 150 (>= 100 -> ON_TRACK)

      const result = await lifecycleService.evaluateAssignment({
        tenantId: mockTenantId,
        assignmentId: mockAssignmentId,
        periodStart,
        periodEnd,
        observations,
      });

      // 1. Math result
      expect(result.calculatedValue).toBe(150);
      expect(result.statusCode).toBe(KpiStatusCode.ON_TRACK);
      expect(result.outcome).toBe(KpiCalculationOutcome.SUCCESS);

      // F-06: Atomic transaction was invoked
      expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);

      // 2. Prisma KPIObservation persisted
      expect(prismaMock.kPIObservation.create).toHaveBeenCalledTimes(1);
      const obsCreateArg = prismaMock.kPIObservation.create.mock.calls[0][0].data;
      expect(obsCreateArg.assignmentId).toBe(mockAssignmentId);
      expect(obsCreateArg.calculationOutcome).toBe(KpiCalculationOutcome.SUCCESS);

      // 3. Prisma KPIStatus upserted
      expect(prismaMock.kPIStatus.upsert).toHaveBeenCalledTimes(1);
      const statusUpsertArg = prismaMock.kPIStatus.upsert.mock.calls[0][0].create;
      expect(statusUpsertArg.status).toBe(KpiStatusCode.ON_TRACK);

      // 4. Breach handling: ON_TRACK means no breach
      expect(result.breachResult.action).toBe('NONE');
      expect(result.breachResult.breach).toBeNull();
      expect(prismaMock.kPIBreach.create).not.toHaveBeenCalled();

      // 5. Audit Logging (F-07: Background system-triggered evaluation)
      expect(prismaMock.auditEvent.create).toHaveBeenCalledTimes(1);
      const auditCreateArg = prismaMock.auditEvent.create.mock.calls[0][0].data;
      expect(auditCreateArg.actorDomain).toBe('SYSTEM');
      expect(auditCreateArg.systemActorKey).toBe('kpi-engine-evaluation-lifecycle');
      expect(auditCreateArg.actorUserId).toBeNull();
    });

    it('should handle NO_DATA fallback gracefully without persisting breaches', async () => {
      // Observations missing required 'orders' variable
      const observations = [
        { variableAlias: 'revenue', value: 500, recordedAt: new Date('2026-03-15T10:00:00Z') },
      ];

      const result = await lifecycleService.evaluateAssignment({
        tenantId: mockTenantId,
        assignmentId: mockAssignmentId,
        periodStart,
        periodEnd,
        observations,
      });

      expect(result.calculatedValue).toBeNull();
      expect(result.outcome).toBe(KpiCalculationOutcome.NO_DATA);
      expect(result.statusCode).toBe(KpiStatusCode.NO_DATA);

      // Invariant: Missing data NEVER creates a target breach
      expect(result.breachResult.breach).toBeNull();
      expect(result.breachResult.action).toBe('NONE');
      expect(prismaMock.kPIBreach.create).not.toHaveBeenCalled();

      // Persisted as NO_DATA in database
      expect(prismaMock.kPIStatus.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({ status: KpiStatusCode.NO_DATA }),
        })
      );
    });

    it('should handle STALE data fallback gracefully without persisting breaches', async () => {
      // Outdated observations recorded in January for a March period
      const staleObservations = [
        { variableAlias: 'revenue', value: 200, recordedAt: new Date('2026-01-10T10:00:00Z') },
        { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-01-10T10:00:00Z') },
      ];

      const result = await lifecycleService.evaluateAssignment({
        tenantId: mockTenantId,
        assignmentId: mockAssignmentId,
        periodStart,
        periodEnd,
        observations: staleObservations,
      });

      expect(result.outcome).toBe(KpiCalculationOutcome.STALE);
      expect(result.statusCode).toBe(KpiStatusCode.STALE);
      expect(result.calculatedValue).toBeNull();

      // Invariant: Stale data NEVER falsely triggers a breach
      expect(result.breachResult.breach).toBeNull();
      expect(prismaMock.kPIBreach.create).not.toHaveBeenCalled();
    });
  });

  describe('3. Target Breach Engine & Idempotency (F-02 & F-06)', () => {
    it('F-02: should detect WARNING breach and create an immutable new KPIBreach record', async () => {
      // Value = 85 (target: 100, warning: 80, critical: 60) -> WARNING
      const observations = [
        { variableAlias: 'revenue', value: 85, recordedAt: new Date('2026-03-15T10:00:00Z') },
        { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-03-15T10:00:00Z') },
      ];

      const result = await lifecycleService.evaluateAssignment({
        tenantId: mockTenantId,
        assignmentId: mockAssignmentId,
        periodStart,
        periodEnd,
        observations,
      });

      expect(result.calculatedValue).toBe(85);
      expect(result.statusCode).toBe(KpiStatusCode.WARNING);
      expect(result.breachResult.action).toBe('CREATED');
      expect(result.breachResult.breach).not.toBeNull();
      expect(result.breachResult.breach?.breachType).toBe('WARNING');
      expect(prismaMock.kPIBreach.create).toHaveBeenCalledTimes(1);
      expect(prismaMock.kPIBreach.update).not.toHaveBeenCalled();
    });

    it('F-02: should create a distinct immutable KPIBreach record upon CRITICAL breach and NEVER call update or upsert', async () => {
      // Value = 50 (< 60) -> CRITICAL
      const observations = [
        { variableAlias: 'revenue', value: 50, recordedAt: new Date('2026-03-20T10:00:00Z') },
        { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-03-20T10:00:00Z') },
      ];

      const result = await lifecycleService.evaluateAssignment({
        tenantId: mockTenantId,
        assignmentId: mockAssignmentId,
        periodStart,
        periodEnd,
        observations,
      });

      expect(result.calculatedValue).toBe(50);
      expect(result.statusCode).toBe(KpiStatusCode.CRITICAL);

      // F-02: Distinct new immutable breach record created; update/upsert is NEVER called
      expect(result.breachResult.action).toBe('CREATED');
      expect(prismaMock.kPIBreach.create).toHaveBeenCalledTimes(1);
      expect(prismaMock.kPIBreach.update).not.toHaveBeenCalled();
    });

    it('F-06: should NOT swallow breach persistence errors and bubble up failure', async () => {
      prismaMock.kPIBreach.create.mockRejectedValueOnce(
        new Error('Database write failure on KPIBreach')
      );

      const observations = [
        { variableAlias: 'revenue', value: 50, recordedAt: new Date('2026-03-20T10:00:00Z') },
        { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-03-20T10:00:00Z') },
      ];

      await expect(
        lifecycleService.evaluateAssignment({
          tenantId: mockTenantId,
          assignmentId: mockAssignmentId,
          periodStart,
          periodEnd,
          observations,
        })
      ).rejects.toThrow('Database write failure on KPIBreach');
    });

    it('F-06: should NOT swallow audit persistence errors and bubble up failure', async () => {
      prismaMock.auditEvent.create.mockRejectedValueOnce(
        new Error('Database write failure on AuditEvent')
      );

      const observations = [
        { variableAlias: 'revenue', value: 150, recordedAt: new Date('2026-03-20T10:00:00Z') },
        { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-03-20T10:00:00Z') },
      ];

      await expect(
        lifecycleService.evaluateAssignment({
          tenantId: mockTenantId,
          assignmentId: mockAssignmentId,
          periodStart,
          periodEnd,
          observations,
        })
      ).rejects.toThrow('Database write failure on AuditEvent');
    });
  });

  describe('4. Audit Actor Identity & Tenant Batch Evaluation (F-06 & F-07)', () => {
    it('F-07: should validate user actor belongs to organization and record CUSTOMER actor identity', async () => {
      const observations = [
        { variableAlias: 'revenue', value: 200, recordedAt: new Date('2026-03-10T10:00:00Z') },
        { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-03-10T10:00:00Z') },
      ];

      const result = await lifecycleService.evaluateAssignment({
        tenantId: mockTenantId,
        assignmentId: mockAssignmentId,
        periodStart,
        periodEnd,
        observations,
        actorUserId: 'user-1',
        authenticatedContext: {
          tenantId: mockTenantId,
          organizationId: mockOrgId,
          userId: 'user-1',
        },
      });

      expect(result.statusCode).toBe(KpiStatusCode.ON_TRACK);
      expect(prismaMock.user.findFirst).toHaveBeenCalledWith({
        where: { id: 'user-1', organizationId: mockOrgId },
      });

      const auditCall = prismaMock.auditEvent.create.mock.calls[0][0].data;
      expect(auditCall.actorDomain).toBe('CUSTOMER');
      expect(auditCall.actorUserId).toBe('user-1');
      expect(auditCall.systemActorKey).toBeNull();
      expect(auditCall.metadata.definitionVersionId).toBe(mockDefVersionId);
    });

    it('F-07: should enforce SYSTEM actor identity when actorUserId is omitted', async () => {
      const observations = [
        { variableAlias: 'revenue', value: 200, recordedAt: new Date('2026-03-10T10:00:00Z') },
        { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-03-10T10:00:00Z') },
      ];

      await lifecycleService.evaluateAssignment({
        tenantId: mockTenantId,
        assignmentId: mockAssignmentId,
        periodStart,
        periodEnd,
        observations,
      });

      const auditCall = prismaMock.auditEvent.create.mock.calls[0][0].data;
      expect(auditCall.actorDomain).toBe('SYSTEM');
      expect(auditCall.systemActorKey).toBe('kpi-engine-evaluation-lifecycle');
      expect(auditCall.actorUserId).toBeNull();
    });

    it('F-07: should reject mismatched authenticatedContext tenantId or userId', async () => {
      await expect(
        lifecycleService.evaluateAssignment({
          tenantId: mockTenantId,
          assignmentId: mockAssignmentId,
          periodStart,
          periodEnd,
          authenticatedContext: { tenantId: otherTenantId },
        })
      ).rejects.toThrow(TenantIsolationViolationError);

      await expect(
        lifecycleService.evaluateAssignment({
          tenantId: mockTenantId,
          assignmentId: mockAssignmentId,
          periodStart,
          periodEnd,
          actorUserId: 'user-1',
          authenticatedContext: { tenantId: mockTenantId, userId: 'different-user' },
        })
      ).rejects.toThrow(TenantIsolationViolationError);
    });

    it('F-07: should reject user-triggered evaluation if actorUserId does not belong to target organization', async () => {
      await expect(
        lifecycleService.evaluateAssignment({
          tenantId: mockTenantId,
          assignmentId: mockAssignmentId,
          periodStart,
          periodEnd,
          actorUserId: 'foreign-user-999',
        })
      ).rejects.toThrow(TenantIsolationViolationError);
    });

    it('F-05: should reject partial period coverage for KPITarget and KPIDefinitionVersion', async () => {
      const partialTarget = {
        ...mockTarget,
        effectiveFrom: new Date('2026-03-15T00:00:00Z'), // Starts mid-March
      };
      prismaMock.kPIAssignment.findFirst.mockResolvedValueOnce({
        ...mockAssignment,
        kpiTargetByAssignmentId: [partialTarget],
      });

      await expect(
        lifecycleService.evaluateAssignment({
          tenantId: mockTenantId,
          assignmentId: mockAssignmentId,
          periodStart,
          periodEnd,
        })
      ).rejects.toThrow(/Partial period coverage is not permitted/);

      const partialDefVersion = {
        ...mockDefVersion,
        effectiveTo: new Date('2026-03-15T00:00:00Z'), // Ends mid-March
      };
      prismaMock.kPIDefinitionVersion.findMany.mockResolvedValueOnce([partialDefVersion]);

      await expect(
        lifecycleService.evaluateAssignment({
          tenantId: mockTenantId,
          assignmentId: mockAssignmentId,
          periodStart,
          periodEnd,
        })
      ).rejects.toThrow(/Partial period coverage is not permitted/);
    });

    it('F-06: should evaluate tenant assignments returning structured succeeded/failed outcomes and retrieve definitionVersionId from audit logs', async () => {
      const failingAssignment = {
        ...mockAssignment,
        id: 'assignment-failing-uuid',
      };
      prismaMock.kPIAssignment.findMany.mockResolvedValueOnce([mockAssignment, failingAssignment]);

      const outcomes = await lifecycleService.evaluateTenantAssignments({
        tenantId: mockTenantId,
        periodStart,
        periodEnd,
      });

      expect(outcomes).toHaveLength(2);
      expect(outcomes[0]).toEqual(
        expect.objectContaining({
          assignmentId: mockAssignmentId,
          success: true,
        })
      );
      expect(outcomes[0].result?.statusCode).toBe(KpiStatusCode.NO_DATA);

      expect(outcomes[1]).toEqual(
        expect.objectContaining({
          assignmentId: 'assignment-failing-uuid',
          success: false,
          error: expect.stringContaining('not found for tenant'),
        })
      );

      // Retrieve runs from authoritative database storage and verify definitionVersionId
      const runs = await lifecycleService.getEvaluationRuns(mockTenantId);
      expect(runs).toHaveLength(1);
      expect(runs[0].tenantId).toBe(mockTenantId);
      expect(runs[0].assignmentId).toBe(mockAssignmentId);
      expect(runs[0].definitionVersionId).toBe(mockDefVersionId);
      expect(prismaMock.auditEvent.findMany).toHaveBeenCalled();
    });
  });
});
