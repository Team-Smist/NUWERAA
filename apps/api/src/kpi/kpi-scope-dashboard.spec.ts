import { ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ResolvedCustomerActorContext } from '@nuweraa/shared';
import { AuthHttpException } from '../auth/auth.exception';
import { PrismaService } from '../prisma/prisma.service';
import { KpiDashboardService } from './kpi-dashboard.service';
import { KpiScopeService } from './kpi-scope.service';
import {
  KpiCalculationOutcome,
  KpiPeriodType,
  KpiStatusCode,
  KpiTargetType,
  ThresholdMode,
} from './kpi.types';

describe('KPI Role/Scope & Dashboard Service Suite (Demo 09 & Demo 10)', () => {
  const tenantA = 'tenant-a-uuid';
  const orgA = 'org-a-uuid';
  const orgB = 'org-b-uuid';

  const ouNorth = 'ou-north-uuid';
  const ouSouth = 'ou-south-uuid';
  const teamAlpha = 'team-alpha-uuid';
  const teamBeta = 'team-beta-uuid';
  const teamSouth = 'team-south-uuid';

  const superAdminId = 'user-sa-uuid';
  const adminNorthId = 'user-admin-north-uuid';
  const leaderAlphaId = 'user-tl-alpha-uuid';
  const leaderBetaId = 'user-tl-beta-uuid';
  const memberAlpha1Id = 'user-member-alpha-1-uuid';
  const memberAlpha2Id = 'user-member-alpha-2-uuid';
  const memberBetaId = 'user-member-beta-uuid';

  const superAdminActor: ResolvedCustomerActorContext = {
    domain: 'CUSTOMER',
    actorId: superAdminId,
    tenantId: tenantA,
    organizationId: orgA,
    role: 'SUPER_ADMIN',
    permissionCodes: [
      'VIEW',
      'CREATE',
      'UPDATE',
      'DELETE',
      'EXPORT',
      'ASSIGN',
      'APPROVE',
      'ADMINISTER',
    ],
    organizationUnitScopeIds: [ouNorth, ouSouth],
    teamScopeIds: [teamAlpha, teamBeta, teamSouth],
    tenantLifecycleState: 'ACTIVE',
  };

  const adminNorthActor: ResolvedCustomerActorContext = {
    domain: 'CUSTOMER',
    actorId: adminNorthId,
    tenantId: tenantA,
    organizationId: orgA,
    role: 'ADMIN',
    permissionCodes: ['VIEW', 'CREATE', 'UPDATE', 'DELETE', 'EXPORT', 'ASSIGN', 'ADMINISTER'],
    organizationUnitScopeIds: [ouNorth],
    teamScopeIds: [teamAlpha, teamBeta],
    tenantLifecycleState: 'ACTIVE',
  };

  const teamLeaderAlphaActor: ResolvedCustomerActorContext = {
    domain: 'CUSTOMER',
    actorId: leaderAlphaId,
    tenantId: tenantA,
    organizationId: orgA,
    role: 'TEAM_LEADER',
    permissionCodes: ['VIEW', 'CREATE', 'UPDATE', 'EXPORT', 'ASSIGN'],
    organizationUnitScopeIds: [ouNorth],
    teamScopeIds: [teamAlpha],
    tenantLifecycleState: 'ACTIVE',
  };

  const memberAlpha1Actor: ResolvedCustomerActorContext = {
    domain: 'CUSTOMER',
    actorId: memberAlpha1Id,
    tenantId: tenantA,
    organizationId: orgA,
    role: 'MEMBER',
    permissionCodes: ['VIEW', 'CREATE', 'UPDATE', 'EXPORT'],
    organizationUnitScopeIds: [ouNorth],
    teamScopeIds: [teamAlpha],
    tenantLifecycleState: 'ACTIVE',
  };

  const defRev = {
    id: 'def-rev-uuid',
    organizationId: orgA,
    code: 'RETAIL_REVENUE_GROWTH',
    name: 'Retail Revenue Growth',
    unit: 'USD',
    kpiDefinitionVersionByKpiDefinitionId: [
      {
        id: 'def-ver-rev-1',
        kpiDefinitionId: 'def-rev-uuid',
        versionNo: 2,
        formulaDsl: 'SUM(revenue) / COUNT(orders)',
        effectiveFrom: new Date('2026-01-01T00:00:00Z'),
        effectiveTo: null,
        status: 'ACTIVE',
      },
    ],
  };

  const defSla = {
    id: 'def-sla-uuid',
    organizationId: orgA,
    code: 'FULFILLMENT_SLA',
    name: 'Order Fulfillment SLA',
    unit: '%',
    kpiDefinitionVersionByKpiDefinitionId: [
      {
        id: 'def-ver-sla-1',
        kpiDefinitionId: 'def-sla-uuid',
        versionNo: 1,
        formulaDsl: 'AVG(on_time_pct)',
        effectiveFrom: new Date('2026-01-01T00:00:00Z'),
        effectiveTo: null,
        status: 'ACTIVE',
      },
    ],
  };

  function makeTarget(assignmentId: string, targetId: string, val = 100) {
    return {
      id: targetId,
      assignmentId,
      versionNo: 3,
      targetValue: val,
      thresholdMode: ThresholdMode.ABSOLUTE,
      comparisonOperator: '>=',
      direction: 'HIGHER_IS_BETTER',
      warningThreshold: val * 0.8,
      criticalThreshold: val * 0.6,
      inclusive: true,
      thresholdUnit: 'USD',
      effectiveFrom: new Date('2026-01-01T00:00:00Z'),
      effectiveTo: new Date('2027-01-01T00:00:00Z'),
    };
  }

  let assignmentsStore: any[];
  let statusesStore: any[];
  let observationsStore: any[];
  let breachesStore: any[];
  let auditEventsStore: any[];
  let teamMembershipsStore: any[];
  let teamLeadersStore: any[];

  let prismaMock: any;
  let scopeService: KpiScopeService;
  let dashboardService: KpiDashboardService;

  beforeEach(async () => {
    const periodStart = new Date('2026-03-01T00:00:00Z');
    const periodEnd = new Date('2026-04-01T00:00:00Z');

    teamMembershipsStore = [
      {
        id: 'tm-1',
        teamId: teamAlpha,
        memberUserId: memberAlpha1Id,
        status: 'ACTIVE',
        startAt: new Date('2026-01-01T00:00:00Z'),
        endAt: null,
      },
      {
        id: 'tm-2',
        teamId: teamAlpha,
        memberUserId: memberAlpha2Id,
        status: 'ACTIVE',
        startAt: new Date('2026-01-01T00:00:00Z'),
        endAt: null,
      },
      {
        id: 'tm-inactive',
        teamId: teamAlpha,
        memberUserId: memberBetaId,
        status: 'ENDED',
        startAt: new Date('2025-01-01T00:00:00Z'),
        endAt: new Date('2025-12-31T00:00:00Z'),
      },
      {
        id: 'tm-3',
        teamId: teamBeta,
        memberUserId: memberBetaId,
        status: 'ACTIVE',
        startAt: new Date('2026-01-01T00:00:00Z'),
        endAt: null,
      },
    ];

    teamLeadersStore = [
      {
        id: 'tla-1',
        teamId: teamAlpha,
        teamLeaderUserId: leaderAlphaId,
        status: 'ACTIVE',
        startAt: new Date('2026-01-01T00:00:00Z'),
        endAt: null,
      },
      {
        id: 'tla-2',
        teamId: teamBeta,
        teamLeaderUserId: leaderBetaId,
        status: 'ACTIVE',
        startAt: new Date('2026-01-01T00:00:00Z'),
        endAt: null,
      },
    ];

    assignmentsStore = [
      // 1. ORGANIZATION-wide KPI (visible only to SUPER_ADMIN)
      {
        id: 'assign-org',
        organizationId: orgA,
        kpiDefinitionId: defRev.id,
        targetType: KpiTargetType.ORGANIZATION,
        targetOrganizationUnitId: null,
        targetTeamId: null,
        targetMemberUserId: null,
        targetTeamLeaderUserId: null,
        status: 'ACTIVE',
        kpiDefinitionByKpiDefinitionId: defRev,
        kpiTargetByAssignmentId: [makeTarget('assign-org', 'tgt-org', 1000)],
      },
      // 2. ORG_UNIT North KPI (SUPER_ADMIN + Admin North)
      {
        id: 'assign-ou-north',
        organizationId: orgA,
        kpiDefinitionId: defRev.id,
        targetType: KpiTargetType.ORG_UNIT,
        targetOrganizationUnitId: ouNorth,
        targetTeamId: null,
        targetMemberUserId: null,
        targetTeamLeaderUserId: null,
        status: 'ACTIVE',
        organizationUnitByTargetOrganizationUnitId: { id: ouNorth, name: 'North Region' },
        kpiDefinitionByKpiDefinitionId: defRev,
        kpiTargetByAssignmentId: [makeTarget('assign-ou-north', 'tgt-ou-north', 500)],
      },
      // 3. ORG_UNIT South KPI (SUPER_ADMIN only, out of Admin North scope)
      {
        id: 'assign-ou-south',
        organizationId: orgA,
        kpiDefinitionId: defRev.id,
        targetType: KpiTargetType.ORG_UNIT,
        targetOrganizationUnitId: ouSouth,
        targetTeamId: null,
        targetMemberUserId: null,
        targetTeamLeaderUserId: null,
        status: 'ACTIVE',
        organizationUnitByTargetOrganizationUnitId: { id: ouSouth, name: 'South Region' },
        kpiDefinitionByKpiDefinitionId: defRev,
        kpiTargetByAssignmentId: [makeTarget('assign-ou-south', 'tgt-ou-south', 450)],
      },
      // 4. TEAM Alpha KPI (ON_TRACK = 125.500000)
      {
        id: 'assign-team-alpha',
        organizationId: orgA,
        kpiDefinitionId: defRev.id,
        targetType: KpiTargetType.TEAM,
        targetOrganizationUnitId: null,
        targetTeamId: teamAlpha,
        targetMemberUserId: null,
        targetTeamLeaderUserId: null,
        status: 'ACTIVE',
        teamByTargetTeamId: { id: teamAlpha, organizationId: orgA, name: 'Alpha Store Ops' },
        kpiDefinitionByKpiDefinitionId: defRev,
        kpiTargetByAssignmentId: [makeTarget('assign-team-alpha', 'tgt-team-alpha', 100)],
      },
      // 5. TEAM Beta KPI (CRITICAL = 45.000000 with breach; forbidden for TL Alpha & Member Alpha1)
      {
        id: 'assign-team-beta',
        organizationId: orgA,
        kpiDefinitionId: defSla.id,
        targetType: KpiTargetType.TEAM,
        targetOrganizationUnitId: null,
        targetTeamId: teamBeta,
        targetMemberUserId: null,
        targetTeamLeaderUserId: null,
        status: 'ACTIVE',
        teamByTargetTeamId: { id: teamBeta, organizationId: orgA, name: 'Beta Store Ops' },
        kpiDefinitionByKpiDefinitionId: defSla,
        kpiTargetByAssignmentId: [makeTarget('assign-team-beta', 'tgt-team-beta', 100)],
      },
      // 6. MEMBER Alpha 1 KPI (NO_DATA with observationId = NULL)
      {
        id: 'assign-member-alpha-1',
        organizationId: orgA,
        kpiDefinitionId: defSla.id,
        targetType: KpiTargetType.MEMBER,
        targetOrganizationUnitId: null,
        targetTeamId: null,
        targetMemberUserId: memberAlpha1Id,
        targetTeamLeaderUserId: null,
        status: 'ACTIVE',
        userByTargetMemberUserId: { id: memberAlpha1Id, displayName: 'Kasun Perera' },
        kpiDefinitionByKpiDefinitionId: defSla,
        kpiTargetByAssignmentId: [makeTarget('assign-member-alpha-1', 'tgt-member-a1', 90)],
      },
      // 7. MEMBER Alpha 2 KPI (STALE input — hidden from Member Alpha 1, visible to TL Alpha)
      {
        id: 'assign-member-alpha-2',
        organizationId: orgA,
        kpiDefinitionId: defSla.id,
        targetType: KpiTargetType.MEMBER,
        targetOrganizationUnitId: null,
        targetTeamId: null,
        targetMemberUserId: memberAlpha2Id,
        targetTeamLeaderUserId: null,
        status: 'ACTIVE',
        userByTargetMemberUserId: { id: memberAlpha2Id, displayName: 'Nimali Silva' },
        kpiDefinitionByKpiDefinitionId: defSla,
        kpiTargetByAssignmentId: [makeTarget('assign-member-alpha-2', 'tgt-member-a2', 90)],
      },
      // 8. TEAM_LEADER Alpha Personal KPI (`NUW-D-017` — visible in TL Alpha My Performance ONLY, NEVER in Team Performance)
      {
        id: 'assign-tl-alpha-self',
        organizationId: orgA,
        kpiDefinitionId: defRev.id,
        targetType: KpiTargetType.TEAM_LEADER,
        targetOrganizationUnitId: null,
        targetTeamId: null,
        targetMemberUserId: null,
        targetTeamLeaderUserId: leaderAlphaId,
        status: 'ACTIVE',
        userByTargetTeamLeaderUserId: { id: leaderAlphaId, displayName: 'Ruwan Fernando' },
        kpiDefinitionByKpiDefinitionId: defRev,
        kpiTargetByAssignmentId: [makeTarget('assign-tl-alpha-self', 'tgt-tl-a1', 200)],
      },
      // 9. TEAM_LEADER Beta Personal KPI (must NEVER be visible to TL Alpha)
      {
        id: 'assign-tl-beta-self',
        organizationId: orgA,
        kpiDefinitionId: defRev.id,
        targetType: KpiTargetType.TEAM_LEADER,
        targetOrganizationUnitId: null,
        targetTeamId: null,
        targetMemberUserId: null,
        targetTeamLeaderUserId: leaderBetaId,
        status: 'ACTIVE',
        userByTargetTeamLeaderUserId: { id: leaderBetaId, displayName: 'Other Leader' },
        kpiDefinitionByKpiDefinitionId: defRev,
        kpiTargetByAssignmentId: [makeTarget('assign-tl-beta-self', 'tgt-tl-b1', 200)],
      },
      // 10. Foreign organization assignment (must NEVER be visible to Tenant A)
      {
        id: 'assign-foreign-org',
        organizationId: orgB,
        kpiDefinitionId: defRev.id,
        targetType: KpiTargetType.ORGANIZATION,
        targetOrganizationUnitId: null,
        targetTeamId: null,
        targetMemberUserId: null,
        targetTeamLeaderUserId: null,
        status: 'ACTIVE',
        kpiDefinitionByKpiDefinitionId: defRev,
        kpiTargetByAssignmentId: [makeTarget('assign-foreign-org', 'tgt-foreign', 100)],
      },
    ];

    observationsStore = [
      {
        id: 'obs-team-alpha-1',
        assignmentId: 'assign-team-alpha',
        definitionVersionId: 'def-ver-rev-1',
        targetId: 'tgt-team-alpha',
        periodType: KpiPeriodType.MONTHLY,
        periodStart,
        periodEnd,
        value: '125.5',
        calculationOutcome: KpiCalculationOutcome.SUCCESS,
        dataFreshness: 'FRESH',
        calculatedAt: new Date('2026-03-20T10:00:00Z'),
        configVersion: 'cfg-2026-03',
      },
      {
        id: 'obs-team-beta-1',
        assignmentId: 'assign-team-beta',
        definitionVersionId: 'def-ver-sla-1',
        targetId: 'tgt-team-beta',
        periodType: KpiPeriodType.MONTHLY,
        periodStart,
        periodEnd,
        value: '45.000000',
        calculationOutcome: KpiCalculationOutcome.SUCCESS,
        dataFreshness: 'FRESH',
        calculatedAt: new Date('2026-03-20T10:05:00Z'),
        configVersion: 'cfg-2026-03',
      },
      {
        id: 'obs-member-a2-stale',
        assignmentId: 'assign-member-alpha-2',
        definitionVersionId: 'def-ver-sla-1',
        targetId: 'tgt-member-a2',
        periodType: KpiPeriodType.MONTHLY,
        periodStart,
        periodEnd,
        value: null,
        calculationOutcome: KpiCalculationOutcome.STALE,
        dataFreshness: 'STALE',
        calculatedAt: null,
        configVersion: 'cfg-2026-03',
      },
      {
        id: 'obs-tl-alpha-self',
        assignmentId: 'assign-tl-alpha-self',
        definitionVersionId: 'def-ver-rev-1',
        targetId: 'tgt-tl-a1',
        periodType: KpiPeriodType.MONTHLY,
        periodStart,
        periodEnd,
        value: 215.25,
        calculationOutcome: KpiCalculationOutcome.SUCCESS,
        dataFreshness: 'FRESH',
        calculatedAt: new Date('2026-03-20T10:15:00Z'),
        configVersion: 'cfg-2026-03',
      },
    ];

    statusesStore = [
      {
        id: 'st-team-alpha',
        assignmentId: 'assign-team-alpha',
        observationId: 'obs-team-alpha-1',
        targetId: 'tgt-team-alpha',
        periodType: KpiPeriodType.MONTHLY,
        periodStart,
        periodEnd,
        status: KpiStatusCode.ON_TRACK,
        configVersion: 'cfg-2026-03',
        evaluatedAt: new Date('2026-03-20T10:00:01Z'),
      },
      {
        id: 'st-team-beta',
        assignmentId: 'assign-team-beta',
        observationId: 'obs-team-beta-1',
        targetId: 'tgt-team-beta',
        periodType: KpiPeriodType.MONTHLY,
        periodStart,
        periodEnd,
        status: KpiStatusCode.CRITICAL,
        configVersion: 'cfg-2026-03',
        evaluatedAt: new Date('2026-03-20T10:05:01Z'),
      },
      // OWN-033: observationId = NULL for NO_DATA
      {
        id: 'st-member-a1-nodata',
        assignmentId: 'assign-member-alpha-1',
        observationId: null,
        targetId: 'tgt-member-a1',
        periodType: KpiPeriodType.MONTHLY,
        periodStart,
        periodEnd,
        status: KpiStatusCode.NO_DATA,
        configVersion: 'cfg-2026-03',
        evaluatedAt: new Date('2026-03-20T10:10:01Z'),
      },
      {
        id: 'st-member-a2-stale',
        assignmentId: 'assign-member-alpha-2',
        observationId: 'obs-member-a2-stale',
        targetId: 'tgt-member-a2',
        periodType: KpiPeriodType.MONTHLY,
        periodStart,
        periodEnd,
        status: KpiStatusCode.STALE,
        configVersion: 'cfg-2026-03',
        evaluatedAt: new Date('2026-03-20T10:12:01Z'),
      },
      {
        id: 'st-tl-alpha-self',
        assignmentId: 'assign-tl-alpha-self',
        observationId: 'obs-tl-alpha-self',
        targetId: 'tgt-tl-a1',
        periodType: KpiPeriodType.MONTHLY,
        periodStart,
        periodEnd,
        status: KpiStatusCode.ON_TRACK,
        configVersion: 'cfg-2026-03',
        evaluatedAt: new Date('2026-03-20T10:15:01Z'),
      },
    ];

    breachesStore = [
      {
        id: 'breach-team-beta-1',
        observationId: 'obs-team-beta-1',
        targetId: 'tgt-team-beta',
        breachType: 'CRITICAL',
        detectedAt: new Date('2026-03-20T10:05:02Z'),
        configVersion: 'cfg-2026-03',
      },
      // Even if a stray breach row existed for a non-SUCCESS observation, service must never surface breaches for STALE/NO_DATA
      {
        id: 'breach-bogus-stale',
        observationId: 'obs-member-a2-stale',
        targetId: 'tgt-member-a2',
        breachType: 'CRITICAL',
        detectedAt: new Date('2026-03-20T10:12:02Z'),
        configVersion: 'cfg-2026-03',
      },
    ];

    auditEventsStore = [
      {
        id: 'audit-1',
        correlationId: 'run-team-alpha-1',
        tenantId: tenantA,
        organizationId: orgA,
        action: 'KPI_EVALUATION_RUN',
        resourceType: 'KPIAssignment',
        resourceId: 'assign-team-alpha',
        outcome: 'SUCCESS',
        reason: null,
        occurredAt: new Date('2026-03-20T10:00:01Z'),
        metadata: {
          observationId: 'obs-team-alpha-1',
          definitionVersionId: 'def-ver-rev-1',
          formulaUsed: 'SUM(revenue) / COUNT(orders)',
          evaluatedValue: 125.5,
          durationMs: 14,
          targetId: 'tgt-team-alpha',
          periodType: 'MONTHLY',
          periodStart: periodStart.toISOString(),
          periodEnd: periodEnd.toISOString(),
          statusCode: 'ON_TRACK',
          isIdempotentReplay: false,
          semanticProvenance: {
            acceptedBatchIds: ['batch-retail-01'],
            mappingVersionIds: ['map-v2'],
            dataSourceIds: ['ds-pos-01'],
            rejectedBatches: [],
          },
        },
      },
      {
        id: 'audit-2',
        correlationId: 'run-member-a2-stale',
        tenantId: tenantA,
        organizationId: orgA,
        action: 'KPI_EVALUATION_RUN',
        resourceType: 'KPIAssignment',
        resourceId: 'assign-member-alpha-2',
        outcome: 'STALE',
        reason: 'Source batch exceeded 24h freshness window; displayName=Nimali Silva, rawSourcePayload=secret',
        occurredAt: new Date('2026-03-20T10:12:01Z'),
        metadata: {
          observationId: 'obs-member-a2-stale',
          definitionVersionId: 'def-ver-sla-1',
          formulaUsed: 'AVG(on_time_pct)',
          evaluatedValue: null,
          durationMs: 7,
          targetId: 'tgt-member-a2',
          periodType: 'MONTHLY',
          periodStart: periodStart.toISOString(),
          periodEnd: periodEnd.toISOString(),
          statusCode: 'STALE',
          isIdempotentReplay: true,
        },
      },
    ];

    prismaMock = {
      organization: {
        findUnique: jest.fn().mockImplementation(({ where }: any) =>
          where.tenantId === tenantA
            ? Promise.resolve({ id: orgA, tenantId: tenantA, status: 'ACTIVE' })
            : Promise.resolve(null)
        ),
      },
      team: {
        findMany: jest.fn().mockImplementation(({ where }: any) => {
          const allTeams = [
            { id: teamAlpha, organizationId: orgA, organizationUnitId: ouNorth, status: 'ACTIVE' },
            { id: teamBeta, organizationId: orgA, organizationUnitId: ouNorth, status: 'ACTIVE' },
            { id: teamSouth, organizationId: orgA, organizationUnitId: ouSouth, status: 'ACTIVE' },
          ];
          const inIds: string[] = where?.id?.in ?? [];
          return Promise.resolve(
            allTeams.filter(
              (t) =>
                (!where?.organizationId || t.organizationId === where.organizationId) &&
                (inIds.length === 0 || inIds.includes(t.id))
            )
          );
        }),
      },
      teamMembership: {
        findMany: jest.fn().mockImplementation(({ where }: any) => {
          const teamIds: string[] = where?.teamId?.in ?? [];
          return Promise.resolve(
            teamMembershipsStore.filter(
              (m) =>
                (teamIds.length === 0 || teamIds.includes(m.teamId)) &&
                (!where?.status || m.status === where.status)
            )
          );
        }),
      },
      teamLeaderAssignment: {
        findMany: jest.fn().mockImplementation(({ where }: any) => {
          const teamIds: string[] = where?.teamId?.in ?? [];
          return Promise.resolve(
            teamLeadersStore.filter(
              (la) =>
                (teamIds.length === 0 || teamIds.includes(la.teamId)) &&
                (!where?.status || la.status === where.status)
            )
          );
        }),
      },
      kPIAssignment: {
        findMany: jest.fn().mockImplementation(({ where }: any) => {
          return Promise.resolve(
            assignmentsStore.filter((a) => a.organizationId === where.organizationId)
          );
        }),
        findFirst: jest.fn().mockImplementation(({ where }: any) => {
          const match = assignmentsStore.find(
            (a) => a.id === where.id && a.organizationId === where.organizationId
          );
          return Promise.resolve(match ?? null);
        }),
      },
      kPIStatus: {
        findMany: jest.fn().mockImplementation(({ where }: any) => {
          const ids: string[] = where?.assignmentId?.in ?? [];
          return Promise.resolve(
            statusesStore.filter((s) => ids.length === 0 || ids.includes(s.assignmentId))
          );
        }),
      },
      kPIObservation: {
        findMany: jest.fn().mockImplementation(({ where }: any) => {
          const ids: string[] = where?.assignmentId?.in ?? [];
          return Promise.resolve(
            observationsStore.filter((o) => ids.length === 0 || ids.includes(o.assignmentId))
          );
        }),
      },
      kPIBreach: {
        findMany: jest.fn().mockImplementation(({ where }: any) => {
          const ids: string[] = where?.observationId?.in ?? [];
          return Promise.resolve(
            breachesStore.filter((b) => ids.length === 0 || ids.includes(b.observationId))
          );
        }),
      },
      auditEvent: {
        findMany: jest.fn().mockImplementation(({ where }: any) => {
          return Promise.resolve(
            auditEventsStore.filter(
              (e) =>
                e.tenantId === where.tenantId &&
                (!where.resourceId || e.resourceId === where.resourceId)
            )
          );
        }),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KpiScopeService,
        KpiDashboardService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    scopeService = module.get(KpiScopeService);
    dashboardService = module.get(KpiDashboardService);
  });

  describe('1. Role & Scope Isolation Across All 4 Customer Roles (Demo 10)', () => {
    it('SUPER_ADMIN sees all orgA KPIs (roleScope=ORG) and zero foreign-org KPIs', async () => {
      const res = await dashboardService.getDashboardSummary(superAdminActor);
      expect(res.roleScope).toBe('ORG');
      const allIds = [...res.teamSummaryItems, ...res.myPerformanceItems].map(
        (i) => i.assignmentId
      );
      expect(allIds).toContain('assign-org');
      expect(allIds).toContain('assign-ou-north');
      expect(allIds).toContain('assign-ou-south');
      expect(allIds).toContain('assign-team-alpha');
      expect(allIds).toContain('assign-team-beta');
      expect(allIds).not.toContain('assign-foreign-org');

      // Check NUMERIC(20,6) decimal formatting
      const alphaItem = res.teamSummaryItems.find(
        (i) => i.assignmentId === 'assign-team-alpha'
      )!;
      expect(alphaItem.currentValue).toBe('125.500000');
      expect(alphaItem.targetValue).toBe('100.000000');
      expect(alphaItem.statusCode).toBe('ON_TRACK');
    });

    it('ADMIN sees only assigned OU + descendant team scope (roleScope=ORG_UNIT), excluding ORGANIZATION & South OU', async () => {
      const res = await dashboardService.getDashboardSummary(adminNorthActor);
      expect(res.roleScope).toBe('ORG_UNIT');
      const allIds = [...res.teamSummaryItems, ...res.myPerformanceItems].map(
        (i) => i.assignmentId
      );
      expect(allIds).toContain('assign-ou-north');
      expect(allIds).toContain('assign-team-alpha');
      expect(allIds).toContain('assign-team-beta');
      expect(allIds).toContain('assign-member-alpha-1');
      expect(allIds).toContain('assign-tl-alpha-self');
      expect(allIds).not.toContain('assign-org');
      expect(allIds).not.toContain('assign-ou-south');
      expect(allIds).not.toContain('assign-foreign-org');
    });

    it('TEAM_LEADER sees active Team + active Team Members in teamSummaryItems and ONLY personal TEAM_LEADER KPIs in myPerformanceItems (NUW-D-017)', async () => {
      const res = await dashboardService.getDashboardSummary(teamLeaderAlphaActor);
      expect(res.roleScope).toBe('TEAM');

      const teamIds = res.teamSummaryItems.map((i) => i.assignmentId);
      const personalIds = res.myPerformanceItems.map((i) => i.assignmentId);

      // Team Performance contains Team Alpha + active members (alpha1, alpha2) only
      expect(teamIds).toEqual(
        expect.arrayContaining([
          'assign-team-alpha',
          'assign-member-alpha-1',
          'assign-member-alpha-2',
        ])
      );
      expect(teamIds).toHaveLength(3);
      // Personal KPI NEVER leaks into Team rollup
      expect(teamIds).not.toContain('assign-tl-alpha-self');
      expect(teamIds).not.toContain('assign-team-beta');
      expect(teamIds).not.toContain('assign-ou-north');
      expect(teamIds).not.toContain('assign-org');

      // My Performance contains ONLY own TEAM_LEADER KPI (never other TL's)
      expect(personalIds).toEqual(['assign-tl-alpha-self']);
      expect(res.myPerformanceItems[0].currentValue).toBe('215.250000');
      expect(personalIds).not.toContain('assign-tl-beta-self');
    });

    it('MEMBER sees own personal KPIs in myPerformanceItems and authorized team KPIs only (never other Members KPIs)', async () => {
      const res = await dashboardService.getDashboardSummary(memberAlpha1Actor);
      expect(res.roleScope).toBe('SELF');
      expect(res.myPerformanceItems.map((i) => i.assignmentId)).toEqual([
        'assign-member-alpha-1',
      ]);
      expect(res.teamSummaryItems.map((i) => i.assignmentId)).toEqual([
        'assign-team-alpha',
      ]);
      const combinedIds = [...res.teamSummaryItems, ...res.myPerformanceItems].map(
        (i) => i.assignmentId
      );
      expect(combinedIds).not.toContain('assign-member-alpha-2');
      expect(combinedIds).not.toContain('assign-tl-alpha-self');
    });
  });

  describe('2. Team Leader Personal KPI (`NUW-D-017`) & Empty State', () => {
    it('getMyKpis returns strictly own personal KPI and returns empty list when no personal assignment exists', async () => {
      const ownRes = await dashboardService.getMyKpis(teamLeaderAlphaActor);
      expect(ownRes.roleScope).toBe('SELF');
      expect(ownRes.teamSummaryItems).toEqual([]);
      expect(ownRes.myPerformanceItems.map((i) => i.assignmentId)).toEqual([
        'assign-tl-alpha-self',
      ]);

      // Remove personal assignment -> valid empty state without fabricated 0 or mock KPIs
      assignmentsStore = assignmentsStore.filter(
        (a) => a.id !== 'assign-tl-alpha-self'
      );
      const emptyRes = await dashboardService.getMyKpis(teamLeaderAlphaActor);
      expect(emptyRes.myPerformanceItems).toEqual([]);
      expect(emptyRes.statusBreakdown).toEqual({
        ON_TRACK: 0,
        WARNING: 0,
        CRITICAL: 0,
        NO_DATA: 0,
        STALE: 0,
        total: 0,
      });
    });
  });

  describe('3. IDOR Rejection, Evaluation Trigger RBAC & Scope Boundaries', () => {
    it('returns positive getTeamKpis for authorized teamAlpha and rejects cross-team getTeamKpis IDOR access with 403 SCOPE_DENIED', async () => {
      const validTeamRes = await dashboardService.getTeamKpis(
        teamLeaderAlphaActor,
        teamAlpha
      );
      expect(validTeamRes.roleScope).toBe('TEAM');
      expect(validTeamRes.myPerformanceItems).toEqual([]);
      expect(validTeamRes.teamSummaryItems.map((i) => i.assignmentId)).toEqual(
        expect.arrayContaining([
          'assign-team-alpha',
          'assign-member-alpha-1',
          'assign-member-alpha-2',
        ])
      );
      expect(
        validTeamRes.teamSummaryItems.map((i) => i.assignmentId)
      ).not.toContain('assign-tl-alpha-self');

      await expect(
        dashboardService.getTeamKpis(teamLeaderAlphaActor, teamBeta)
      ).rejects.toThrow(AuthHttpException);

      try {
        await dashboardService.getTeamKpis(teamLeaderAlphaActor, teamBeta);
      } catch (err: any) {
        expect(err.getStatus()).toBe(403);
        expect(err.errorCode).toBe('SCOPE_DENIED');
      }
    });

    it('rejects cross-leader getAssignmentHistory IDOR with 403 SCOPE_DENIED', async () => {
      await expect(
        dashboardService.getAssignmentHistory(
          teamLeaderAlphaActor,
          'assign-tl-beta-self'
        )
      ).rejects.toMatchObject({ errorCode: 'SCOPE_DENIED' });

      await expect(
        dashboardService.getAssignmentHistory(
          memberAlpha1Actor,
          'assign-member-alpha-2'
        )
      ).rejects.toMatchObject({ errorCode: 'SCOPE_DENIED' });
    });

    it('assertCanTriggerEvaluation allows SUPER_ADMIN/ADMIN with ADMINISTER and throws ForbiddenException for TEAM_LEADER and MEMBER', () => {
      expect(() =>
        scopeService.assertCanTriggerEvaluation(superAdminActor)
      ).not.toThrow();
      expect(() =>
        scopeService.assertCanTriggerEvaluation(adminNorthActor)
      ).not.toThrow();

      expect(() =>
        scopeService.assertCanTriggerEvaluation(teamLeaderAlphaActor)
      ).toThrow(ForbiddenException);
      expect(() =>
        scopeService.assertCanTriggerEvaluation(memberAlpha1Actor)
      ).toThrow(ForbiddenException);

      // ADMIN without ADMINISTER permission is also rejected
      expect(() =>
        scopeService.assertCanTriggerEvaluation({
          ...adminNorthActor,
          permissionCodes: ['VIEW', 'CREATE', 'UPDATE'],
        })
      ).toThrow(ForbiddenException);

      // SUSPENDED tenant cannot trigger evaluations (D-033)
      expect(() =>
        scopeService.assertCanTriggerEvaluation({
          ...superAdminActor,
          tenantLifecycleState: 'SUSPENDED',
        })
      ).toThrow(ForbiddenException);
    });
  });

  describe('4. NO_DATA / STALE / PROCESSING_ERROR Semantics & Provenance History (Demo 09)', () => {
    it('never fabricates "0.000000" or breaches for NO_DATA (nullable observationId) or STALE', async () => {
      const res = await dashboardService.getDashboardSummary(teamLeaderAlphaActor);

      const noDataItem = res.teamSummaryItems.find(
        (i) => i.assignmentId === 'assign-member-alpha-1'
      )!;
      expect(noDataItem.statusCode).toBe('NO_DATA');
      expect(noDataItem.calculationOutcome).toBe('NO_DATA');
      expect(noDataItem.currentValue).toBeNull();
      expect(noDataItem.activeBreachCount).toBe(0);
      expect(noDataItem.latestBreachId).toBeNull();

      const staleItem = res.teamSummaryItems.find(
        (i) => i.assignmentId === 'assign-member-alpha-2'
      )!;
      expect(staleItem.statusCode).toBe('STALE');
      expect(staleItem.calculationOutcome).toBe('STALE');
      expect(staleItem.currentValue).toBeNull();
      // Even though bogus stale breach existed in store, service never treats STALE as breach
      expect(staleItem.activeBreachCount).toBe(0);
      expect(staleItem.latestBreachId).toBeNull();
    });

    it('returns reproducible Demo 09 observation history and run provenance (and treats PROCESSING_ERROR safely)', async () => {
      const alphaHistory = await dashboardService.getAssignmentHistory(
        teamLeaderAlphaActor,
        'assign-team-alpha'
      );
      expect(alphaHistory.observations).toHaveLength(1);
      expect(alphaHistory.observations[0]).toMatchObject({
        observationId: 'obs-team-alpha-1',
        definitionVersionId: 'def-ver-rev-1',
        versionNo: 2,
        formulaDsl: 'SUM(revenue) / COUNT(orders)',
        targetId: 'tgt-team-alpha',
        targetVersionNo: 3,
        evaluatedValue: '125.500000',
        statusOutcome: 'ON_TRACK',
        calculationOutcome: 'SUCCESS',
        semanticProvenance: {
          acceptedBatchIds: ['batch-retail-01'],
          mappingVersionIds: ['map-v2'],
          dataSourceIds: ['ds-pos-01'],
          rejectedBatches: [],
        },
      });
      expect(alphaHistory.evaluationRuns[0]).toMatchObject({
        runId: 'run-team-alpha-1',
        definitionVersionId: 'def-ver-rev-1',
        versionNo: 2,
        formulaDsl: 'SUM(revenue) / COUNT(orders)',
        evaluatedValue: '125.500000',
        statusOutcome: 'ON_TRACK',
        isIdempotentReplay: false,
      });

      // Nullable observationId NO_DATA history
      const noDataHistory = await dashboardService.getAssignmentHistory(
        memberAlpha1Actor,
        'assign-member-alpha-1'
      );
      expect(noDataHistory.observations).toHaveLength(1);
      expect(noDataHistory.observations[0].observationId).toBeNull();
      expect(noDataHistory.observations[0].evaluatedValue).toBeNull();
      expect(noDataHistory.observations[0].statusOutcome).toBe('NO_DATA');
      expect(noDataHistory.observations[0].breaches).toEqual([]);

      // PROCESSING_ERROR history preserves failureReason, keeps evaluatedValue null, never emits breaches
      observationsStore.push({
        id: 'obs-err-1',
        assignmentId: 'assign-team-alpha',
        definitionVersionId: 'def-ver-rev-1',
        targetId: 'tgt-team-alpha',
        periodType: KpiPeriodType.MONTHLY,
        periodStart: new Date('2026-02-01T00:00:00Z'),
        periodEnd: new Date('2026-03-01T00:00:00Z'),
        value: null,
        calculationOutcome: KpiCalculationOutcome.PROCESSING_ERROR,
        dataFreshness: 'ERROR',
        calculatedAt: null,
        configVersion: 'cfg-2026-02',
      });
      const errHistory = await dashboardService.getAssignmentHistory(
        teamLeaderAlphaActor,
        'assign-team-alpha'
      );
      const errObs = errHistory.observations.find(
        (o) => o.observationId === 'obs-err-1'
      )!;
      expect(errObs.calculationOutcome).toBe('PROCESSING_ERROR');
      expect(errObs.evaluatedValue).toBeNull();
      expect(errObs.statusOutcome).toBe('NO_DATA');
      expect(errObs.breaches).toEqual([]);
    });
  });

  describe('5. D-033 Suspended Tenant Read-Only Masking', () => {
    it('keeps KPI values/statuses/targets readable while masking PII when tenantLifecycleState is SUSPENDED', async () => {
      const suspendedTeamLeader: ResolvedCustomerActorContext = {
        ...teamLeaderAlphaActor,
        tenantLifecycleState: 'SUSPENDED',
      };

      const res = await dashboardService.getDashboardSummary(suspendedTeamLeader);
      expect(res.tenantLifecycleState).toBe('SUSPENDED');

      const teamKpi = res.teamSummaryItems.find(
        (i) => i.assignmentId === 'assign-team-alpha'
      )!;
      expect(teamKpi.currentValue).toBe('125.500000');
      expect(teamKpi.statusCode).toBe('ON_TRACK');
      expect(teamKpi.targetValue).toBe('100.000000');

      const memberKpi = res.teamSummaryItems.find(
        (i) => i.assignmentId === 'assign-member-alpha-1'
      )!;
      expect(memberKpi.targetScopeLabel).toBe('Member (K***)');
      expect(memberKpi.targetScopeLabel).not.toContain('Kasun Perera');

      const selfKpi = res.myPerformanceItems[0];
      expect(selfKpi.targetScopeLabel).toBe('Team Leader (R***)');
      expect(selfKpi.targetScopeLabel).not.toContain('Ruwan Fernando');

      const suspendedHistory = await dashboardService.getAssignmentHistory(
        suspendedTeamLeader,
        'assign-tl-alpha-self'
      );
      expect(suspendedHistory.summary.currentValue).toBe('215.250000');
      expect(suspendedHistory.summary.targetScopeLabel).toBe('Team Leader (R***)');
    });
  });
});
