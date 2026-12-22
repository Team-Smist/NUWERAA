import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { KpiDslParser } from './kpi-dsl.parser';
import { KpiEngineService } from './kpi-engine.service';
import { KpiBreachService } from './kpi-breach.service';
import {
  KpiEvaluationLifecycleService,
  AuthenticatedRequestContext,
  SystemExecutionContext,
} from './kpi-evaluation-lifecycle.service';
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

describe('KPI Evaluation Lifecycle & Persistence Suite (Issue #28)', () => {
  let lifecycleService: KpiEvaluationLifecycleService;
  let prismaMock: any;
  let auditEventsStore: any[];
  let observationsStore: any[];
  let breachesStore: any[];

  const mockTenantId = 'tenant-uuid-1111';
  const otherTenantId = 'tenant-uuid-2222';
  const mockOrgId = 'org-uuid-1111';
  const mockAssignmentId = 'assignment-uuid-1111';
  const mockDefinitionId = 'def-uuid-1111';
  const mockTargetId = 'target-uuid-1111';
  const mockDefVersionId = 'def-ver-uuid-1111';

  const systemContext: SystemExecutionContext = {
    isSystemJob: true,
    systemActorKey: 'kpi-engine-evaluation-lifecycle',
    tenantId: mockTenantId,
  };

  const userContext: AuthenticatedRequestContext = {
    domain: 'CUSTOMER',
    actorId: 'user-1',
    tenantId: mockTenantId,
    organizationId: mockOrgId,
    role: 'SUPER_ADMIN',
    permissionCodes: ['ADMINISTER', 'VIEW'],
    organizationUnitScopeIds: [],
    teamScopeIds: [],
  };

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
    observationsStore = [];
    breachesStore = [];
    prismaMock = {
      user: {
        findFirst: jest.fn().mockImplementation(({ where }: any) => {
          if (where.id === 'user-1' && where.organizationId === mockOrgId) {
            return Promise.resolve({ id: 'user-1', organizationId: mockOrgId });
          }
          return Promise.resolve(null);
        }),
      },
      organization: {
        findUnique: jest.fn().mockImplementation(({ where }: { where: { tenantId?: string; id?: string } }) => {
          if (where.tenantId === mockTenantId || where.id === mockOrgId) {
            return Promise.resolve(mockOrganization);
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
        findFirst: jest.fn().mockImplementation(({ where }: any) => {
          const matches = observationsStore.filter((obs) => {
            if (where.assignmentId && obs.assignmentId !== where.assignmentId) return false;
            if (where.definitionVersionId && obs.definitionVersionId !== where.definitionVersionId) return false;
            if (where.targetId && obs.targetId !== where.targetId) return false;
            if (where.periodType && obs.periodType !== where.periodType) return false;
            if (where.periodStart && new Date(obs.periodStart).getTime() !== new Date(where.periodStart).getTime()) return false;
            if (where.periodEnd && new Date(obs.periodEnd).getTime() !== new Date(where.periodEnd).getTime()) return false;
            if (where.configVersion && obs.configVersion !== where.configVersion) return false;
            return true;
          });
          return Promise.resolve(matches.length > 0 ? matches[matches.length - 1] : null);
        }),
        create: jest.fn().mockImplementation(({ data }: any) => {
          const record = {
            ...data,
            id: data.id ?? 'obs-created-uuid',
            calculatedAt: data.calculatedAt ?? new Date(),
          };
          observationsStore.push(record);
          return Promise.resolve(record);
        }),
      },
      kPIStatus: {
        upsert: jest.fn().mockImplementation(({ create }: any) => {
          return Promise.resolve({
            ...create,
            id: create.id ?? 'status-created-uuid',
            evaluatedAt: new Date(),
          });
        }),
      },
      kPIBreach: {
        findFirst: jest.fn().mockImplementation(({ where }: any) => {
          if (!where) return Promise.resolve(null);
          const match = breachesStore.find((b) => {
            if (where.observationId && b.observationId !== where.observationId) return false;
            if (where.targetId && b.targetId !== where.targetId) return false;
            if (where.breachType && b.breachType !== where.breachType) return false;
            return true;
          });
          return Promise.resolve(match ?? null);
        }),
        create: jest.fn().mockImplementation(({ data }: any) => {
          const record = {
            ...data,
            id: data.id ?? 'breach-created-uuid',
            detectedAt: data.detectedAt ?? new Date(),
          };
          breachesStore.push(record);
          return Promise.resolve(record);
        }),
        update: jest.fn().mockImplementation(({ where, data }: any) => {
          return Promise.resolve({
            id: where.id,
            ...data,
            detectedAt: new Date(),
          });
        }),
      },
      alert: {
        create: jest.fn(),
        update: jest.fn(),
        upsert: jest.fn(),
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
              if (where.resourceId && typeof where.resourceId === 'string' && e.resourceId !== where.resourceId) return false;
              if (where.resourceId?.in && !where.resourceId.in.includes(e.resourceId)) return false;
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
  });

  describe('1. Multi-Tenant Scoping & Isolation Invariants', () => {
    it('should throw TenantIsolationViolationError when tenant does not exist', async () => {
      await expect(
        lifecycleService.evaluateAssignment({
          assignmentId: mockAssignmentId,
          periodStart,
          periodEnd,
          context: {
            isSystemJob: true,
            systemActorKey: 'kpi-engine-evaluation-lifecycle',
            tenantId: 'non-existent-tenant',
          },
        })
      ).rejects.toThrow(TenantIsolationViolationError);
    });

    it('should throw TenantIsolationViolationError when assignment does not belong to the tenant', async () => {
      await expect(
        lifecycleService.evaluateAssignment({
          assignmentId: mockAssignmentId,
          periodStart,
          periodEnd,
          context: {
            isSystemJob: true,
            systemActorKey: 'kpi-engine-evaluation-lifecycle',
            tenantId: otherTenantId,
          },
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
          assignmentId: mockAssignmentId,
          periodStart,
          periodEnd,
          context: systemContext,
        })
      ).rejects.toThrow(TargetNotFoundError);
    });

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
          assignmentId: mockAssignmentId,
          periodStart,
          periodEnd,
          context: systemContext,
        })
      ).rejects.toThrow(ProcessingError);
    });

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
          assignmentId: mockAssignmentId,
          periodStart,
          periodEnd,
          context: systemContext,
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
        assignmentId: mockAssignmentId,
        periodStart,
        periodEnd,
        observations,
        context: systemContext,
      });

      expect(result.calculatedValue).toBe(150);
      expect(result.statusCode).toBe(KpiStatusCode.ON_TRACK);
      expect(result.outcome).toBe(KpiCalculationOutcome.SUCCESS);

      expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
      expect(prismaMock.kPIObservation.create).toHaveBeenCalledTimes(1);
      expect(prismaMock.kPIStatus.upsert).toHaveBeenCalledTimes(1);
      expect(result.breachResult.action).toBe('NONE');
      expect(result.breachResult.breach).toBeNull();
      expect(prismaMock.kPIBreach.create).not.toHaveBeenCalled();

      expect(prismaMock.auditEvent.create).toHaveBeenCalledTimes(1);
      const auditCreateArg = prismaMock.auditEvent.create.mock.calls[0][0].data;
      expect(auditCreateArg.actorDomain).toBe('SYSTEM');
      expect(auditCreateArg.systemActorKey).toBe('kpi-engine-evaluation-lifecycle');
      expect(auditCreateArg.actorUserId).toBeNull();
      expect(auditCreateArg.metadata.definitionVersionId).toBe(mockDefVersionId);
    });

    it('should handle NO_DATA fallback gracefully without persisting breaches', async () => {
      const observations = [
        { variableAlias: 'revenue', value: 500, recordedAt: new Date('2026-03-15T10:00:00Z') },
      ];

      const result = await lifecycleService.evaluateAssignment({
        assignmentId: mockAssignmentId,
        periodStart,
        periodEnd,
        observations,
        context: systemContext,
      });

      expect(result.calculatedValue).toBeNull();
      expect(result.outcome).toBe(KpiCalculationOutcome.NO_DATA);
      expect(result.statusCode).toBe(KpiStatusCode.NO_DATA);
      expect(result.breachResult.breach).toBeNull();
      expect(result.breachResult.action).toBe('NONE');
      expect(prismaMock.kPIBreach.create).not.toHaveBeenCalled();
    });

    it('should handle STALE data fallback gracefully without persisting breaches', async () => {
      const staleObservations = [
        { variableAlias: 'revenue', value: 200, recordedAt: new Date('2026-01-10T10:00:00Z') },
        { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-01-10T10:00:00Z') },
      ];

      const result = await lifecycleService.evaluateAssignment({
        assignmentId: mockAssignmentId,
        periodStart,
        periodEnd,
        observations: staleObservations,
        context: systemContext,
      });

      expect(result.outcome).toBe(KpiCalculationOutcome.STALE);
      expect(result.statusCode).toBe(KpiStatusCode.STALE);
      expect(result.calculatedValue).toBeNull();
      expect(result.breachResult.breach).toBeNull();
      expect(prismaMock.kPIBreach.create).not.toHaveBeenCalled();
    });
  });

  describe('3. Target Breach Engine & Idempotency (F-02 & F-06)', () => {
    it('F-02: should detect WARNING breach and create an immutable new KPIBreach record', async () => {
      const observations = [
        { variableAlias: 'revenue', value: 85, recordedAt: new Date('2026-03-15T10:00:00Z') },
        { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-03-15T10:00:00Z') },
      ];

      const result = await lifecycleService.evaluateAssignment({
        assignmentId: mockAssignmentId,
        periodStart,
        periodEnd,
        observations,
        context: systemContext,
      });

      expect(result.calculatedValue).toBe(85);
      expect(result.statusCode).toBe(KpiStatusCode.WARNING);
      expect(result.breachResult.action).toBe('CREATED');
      expect(result.breachResult.breach?.breachType).toBe('WARNING');
      expect(prismaMock.kPIBreach.create).toHaveBeenCalledTimes(1);
      expect(prismaMock.kPIBreach.update).not.toHaveBeenCalled();
    });

    it('F-02: should create a distinct immutable KPIBreach record upon CRITICAL breach and NEVER call update or upsert', async () => {
      const observations = [
        { variableAlias: 'revenue', value: 50, recordedAt: new Date('2026-03-20T10:00:00Z') },
        { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-03-20T10:00:00Z') },
      ];

      const result = await lifecycleService.evaluateAssignment({
        assignmentId: mockAssignmentId,
        periodStart,
        periodEnd,
        observations,
        context: systemContext,
      });

      expect(result.calculatedValue).toBe(50);
      expect(result.statusCode).toBe(KpiStatusCode.CRITICAL);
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
          assignmentId: mockAssignmentId,
          periodStart,
          periodEnd,
          observations,
          context: systemContext,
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
          assignmentId: mockAssignmentId,
          periodStart,
          periodEnd,
          observations,
          context: systemContext,
        })
      ).rejects.toThrow('Database write failure on AuditEvent');
    });
  });

  describe('4. Mandatory Authenticated Context & Tenant Batch Evaluation (F-05, F-06, F-07)', () => {
    it('F-07: should validate user actor belongs to organization and record CUSTOMER actor identity', async () => {
      const observations = [
        { variableAlias: 'revenue', value: 200, recordedAt: new Date('2026-03-10T10:00:00Z') },
        { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-03-10T10:00:00Z') },
      ];

      const result = await lifecycleService.evaluateAssignment({
        assignmentId: mockAssignmentId,
        periodStart,
        periodEnd,
        observations,
        context: userContext,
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

    it('F-01: should reject evaluation without ADMINISTER permission', async () => {
      const readOnlyContext: AuthenticatedRequestContext = {
        ...userContext,
        permissionCodes: ['VIEW'],
      };
      await expect(
        lifecycleService.evaluateAssignment({
          assignmentId: mockAssignmentId,
          periodStart,
          periodEnd,
          context: readOnlyContext,
        })
      ).rejects.toThrow(/lacks required permission "ADMINISTER"/);
    });

    it('F-01: should deny an Admin when the KPI assignment is outside the resolved unit/team scope', async () => {
      const outOfScopeAdmin: AuthenticatedRequestContext = {
        ...userContext,
        role: 'ADMIN',
        permissionCodes: ['ADMINISTER'],
        organizationUnitScopeIds: ['unit-authorized'],
        teamScopeIds: [],
      };
      await expect(
        lifecycleService.evaluateAssignment({
          assignmentId: mockAssignmentId,
          periodStart,
          periodEnd,
          context: outOfScopeAdmin,
        })
      ).rejects.toThrow(/not authorized to evaluate KPI assignment/);
    });

    it('F-07: should reject mismatched organizationId or foreign actorUserId in AuthenticatedRequestContext', async () => {
      await expect(
        lifecycleService.evaluateAssignment({
          assignmentId: mockAssignmentId,
          periodStart,
          periodEnd,
          context: {
            ...userContext,
            organizationId: 'wrong-org-id',
          },
        })
      ).rejects.toThrow(TenantIsolationViolationError);

      await expect(
        lifecycleService.evaluateAssignment({
          assignmentId: mockAssignmentId,
          periodStart,
          periodEnd,
          context: {
            ...userContext,
            actorId: 'foreign-user-999',
          },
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
          assignmentId: mockAssignmentId,
          periodStart,
          periodEnd,
          context: systemContext,
        })
      ).rejects.toThrow(/Partial period coverage is not permitted/);

      const partialDefVersion = {
        ...mockDefVersion,
        effectiveTo: new Date('2026-03-15T00:00:00Z'), // Ends mid-March
      };
      prismaMock.kPIDefinitionVersion.findMany.mockResolvedValueOnce([partialDefVersion]);

      await expect(
        lifecycleService.evaluateAssignment({
          assignmentId: mockAssignmentId,
          periodStart,
          periodEnd,
          context: systemContext,
        })
      ).rejects.toThrow(/Partial period coverage is not permitted/);
    });

    it('F-01: should require VIEW permission before retrieving evaluation history', async () => {
      const noViewContext: AuthenticatedRequestContext = {
        ...userContext,
        permissionCodes: ['ADMINISTER'],
      };
      await expect(
        lifecycleService.getEvaluationRuns(noViewContext)
      ).rejects.toThrow(/lacks required permission "VIEW"/);
    });

    it('F-01: should not return evaluation history for assignments outside a Member scope', async () => {
      const memberContext: AuthenticatedRequestContext = {
        ...userContext,
        role: 'MEMBER',
        permissionCodes: ['VIEW'],
        organizationUnitScopeIds: [],
        teamScopeIds: [],
      };
      await expect(
        lifecycleService.getEvaluationRuns(memberContext, mockAssignmentId)
      ).rejects.toThrow(/not authorized to view KPI evaluation history/);
    });

    it('F-06: should evaluate tenant assignments returning structured succeeded/failed outcomes and retrieve definitionVersionId from audit logs', async () => {
      const failingAssignment = {
        ...mockAssignment,
        id: 'assignment-failing-uuid',
      };
      prismaMock.kPIAssignment.findMany.mockResolvedValueOnce([mockAssignment, failingAssignment]);

      const outcomes = await lifecycleService.evaluateTenantAssignments({
        periodStart,
        periodEnd,
        context: systemContext,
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

      const runs = await lifecycleService.getEvaluationRuns(systemContext);
      expect(runs).toHaveLength(1);
      expect(runs[0].tenantId).toBe(mockTenantId);
      expect(runs[0].assignmentId).toBe(mockAssignmentId);
      expect(runs[0].definitionVersionId).toBe(mockDefVersionId);
      expect(prismaMock.auditEvent.findMany).toHaveBeenCalled();
    });
  });

  describe('5. Issue #46 Step 02: Successive Target Boundaries & Retry Idempotency', () => {
    it('should deterministically select two successive half-open [effectiveFrom, effectiveTo) targets across adjacent periods without false overlap errors', async () => {
      const targetV1 = {
        ...mockTarget,
        id: 'target-v1-jan-feb',
        versionNo: 1,
        targetValue: '100.000000',
        warningThreshold: '80.000000',
        criticalThreshold: '60.000000',
        effectiveFrom: new Date('2026-01-01T00:00:00Z'),
        effectiveTo: new Date('2026-03-01T00:00:00Z'), // Half-open [Jan 1, Mar 1)
      };
      const targetV2 = {
        ...mockTarget,
        id: 'target-v2-mar-may',
        versionNo: 2,
        targetValue: '150.000000',
        warningThreshold: '120.000000',
        criticalThreshold: '90.000000',
        effectiveFrom: new Date('2026-03-01T00:00:00Z'), // Exact boundary instant Mar 1
        effectiveTo: new Date('2026-06-01T00:00:00Z'), // Half-open [Mar 1, Jun 1)
      };

      const successiveAssignment = {
        ...mockAssignment,
        kpiTargetByAssignmentId: [targetV1, targetV2],
      };
      prismaMock.kPIAssignment.findFirst.mockResolvedValue(successiveAssignment);

      // 1. Evaluate Period 1: [2026-01-01T00:00:00Z, 2026-03-01T00:00:00Z) with value = 110 -> ON_TRACK under targetV1 (100)
      const febResult = await lifecycleService.evaluateAssignment({
        assignmentId: mockAssignmentId,
        periodStart: new Date('2026-01-01T00:00:00Z'),
        periodEnd: new Date('2026-03-01T00:00:00Z'),
        observations: [
          { variableAlias: 'revenue', value: 110, recordedAt: new Date('2026-02-15T12:00:00Z') },
          { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-02-15T12:00:00Z') },
        ],
        context: systemContext,
      });

      expect(febResult.observation.targetId).toBe('target-v1-jan-feb');
      expect(febResult.calculatedValue).toBe(110);
      expect(febResult.statusCode).toBe(KpiStatusCode.ON_TRACK);
      expect(febResult.breachResult.breach).toBeNull();

      // 2. Evaluate Period 2: [2026-03-01T00:00:00Z, 2026-04-01T00:00:00Z) with same value = 110 -> CRITICAL/WARNING under targetV2 (150, warning 120, critical 90 -> WARNING)
      const marResult = await lifecycleService.evaluateAssignment({
        assignmentId: mockAssignmentId,
        periodStart: new Date('2026-03-01T00:00:00Z'),
        periodEnd: new Date('2026-04-01T00:00:00Z'),
        observations: [
          { variableAlias: 'revenue', value: 110, recordedAt: new Date('2026-03-15T12:00:00Z') },
          { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-03-15T12:00:00Z') },
        ],
        context: systemContext,
      });

      expect(marResult.observation.targetId).toBe('target-v2-mar-may');
      expect(marResult.calculatedValue).toBe(110);
      expect(marResult.statusCode).toBe(KpiStatusCode.WARNING);
      expect(marResult.breachResult.action).toBe('CREATED');

      // 3. Single-instant boundary date (pStart === pEnd === 2026-03-01T00:00:00Z) belongs strictly to targetV2 [Mar 1, Jun 1)
      const exactBoundaryDayResult = await lifecycleService.evaluateAssignment({
        assignmentId: mockAssignmentId,
        periodType: KpiPeriodType.DAILY,
        periodStart: new Date('2026-03-01T00:00:00Z'),
        periodEnd: new Date('2026-03-01T00:00:00Z'),
        observations: [
          { variableAlias: 'revenue', value: 160, recordedAt: new Date('2026-03-01T00:00:00Z') },
          { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-03-01T00:00:00Z') },
        ],
        context: systemContext,
      });

      expect(exactBoundaryDayResult.observation.targetId).toBe('target-v2-mar-may');
      expect(exactBoundaryDayResult.statusCode).toBe(KpiStatusCode.ON_TRACK);
    });

    it('should guarantee retry idempotency: re-running the exact same breach evaluation reuses KPIObservation, avoids duplicate KPIBreach, and never mutates historical breaches', async () => {
      const breachObservations = [
        { variableAlias: 'revenue', value: 50, recordedAt: new Date('2026-03-20T10:00:00Z') },
        { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-03-20T10:00:00Z') },
      ];

      // 1st execution -> creates KPIObservation and immutable KPIBreach + emits D-06 KpiBreachDetectedFact
      const firstRun = await lifecycleService.evaluateAssignment({
        assignmentId: mockAssignmentId,
        periodStart,
        periodEnd,
        observations: breachObservations,
        context: systemContext,
      });

      expect(firstRun.isIdempotentReplay).toBe(false);
      expect(firstRun.statusCode).toBe(KpiStatusCode.CRITICAL);
      expect(firstRun.breachResult.action).toBe('CREATED');
      expect(firstRun.breachResult.isDuplicatePrevented).toBe(false);
      expect(firstRun.breachDetectedFact).not.toBeNull();
      expect(prismaMock.kPIObservation.create).toHaveBeenCalledTimes(1);
      expect(prismaMock.kPIBreach.create).toHaveBeenCalledTimes(1);

      // 2nd execution (exact retry/replay of same period, versions, and inputs)
      const retryRun = await lifecycleService.evaluateAssignment({
        assignmentId: mockAssignmentId,
        periodStart,
        periodEnd,
        observations: breachObservations,
        context: systemContext,
      });

      expect(retryRun.isIdempotentReplay).toBe(true);
      expect(retryRun.observation.id).toBe(firstRun.observation.id);
      expect(retryRun.breachResult.breach?.id).toBe(firstRun.breachResult.breach?.id);
      expect(retryRun.breachResult.action).toBe('NONE');
      expect(retryRun.breachResult.isDuplicatePrevented).toBe(true);
      // Duplicate downstream D-06 breach fact emission suppressed on replay
      expect(retryRun.breachDetectedFact).toBeNull();

      // Zero duplicate KPIObservation or KPIBreach inserts; zero mutations on historical KPIBreach or Alert
      expect(prismaMock.kPIObservation.create).toHaveBeenCalledTimes(1);
      expect(prismaMock.kPIBreach.create).toHaveBeenCalledTimes(1);
      expect(prismaMock.kPIBreach.update).not.toHaveBeenCalled();
      expect(prismaMock.alert.create).not.toHaveBeenCalled();
    });

    it('should create a distinct new KPIObservation and immutable KPIBreach when re-evaluated with changed input values while leaving prior KPIBreach untouched', async () => {
      // Initial evaluation: WARNING (value = 85)
      const firstRun = await lifecycleService.evaluateAssignment({
        assignmentId: mockAssignmentId,
        periodStart,
        periodEnd,
        observations: [
          { variableAlias: 'revenue', value: 85, recordedAt: new Date('2026-03-10T10:00:00Z') },
          { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-03-10T10:00:00Z') },
        ],
        context: systemContext,
      });

      // Subsequent evaluation with updated input data: CRITICAL (value = 45)
      const updatedRun = await lifecycleService.evaluateAssignment({
        assignmentId: mockAssignmentId,
        periodStart,
        periodEnd,
        observations: [
          { variableAlias: 'revenue', value: 45, recordedAt: new Date('2026-03-25T10:00:00Z') },
          { variableAlias: 'orders', value: 1, recordedAt: new Date('2026-03-25T10:00:00Z') },
        ],
        context: systemContext,
      });

      expect(updatedRun.isIdempotentReplay).toBe(false);
      expect(updatedRun.observation.id).not.toBe(firstRun.observation.id);
      expect(updatedRun.statusCode).toBe(KpiStatusCode.CRITICAL);
      expect(updatedRun.breachResult.action).toBe('CREATED');
      expect(updatedRun.breachDetectedFact?.statusCode).toBe('CRITICAL');
      expect(prismaMock.kPIObservation.create).toHaveBeenCalledTimes(2);
      expect(prismaMock.kPIBreach.create).toHaveBeenCalledTimes(2);
      expect(prismaMock.kPIBreach.update).not.toHaveBeenCalled();
    });
  });
});
