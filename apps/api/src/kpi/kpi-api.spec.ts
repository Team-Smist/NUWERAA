import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { SemanticVariableValueBatch } from '@nuweraa/shared';
import { AiAdvisoryService } from '../ai/ai-advisory.service';
import { ActorContextService } from '../auth/actor-context.service';
import { AuthAuditService } from '../auth/auth-audit.service';
import { hashOpaqueToken } from '../auth/crypto.util';
import { NuweraaGlobalAuthGuard } from '../auth/nuweraa-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { KpiBreachService } from './kpi-breach.service';
import { KpiController } from './kpi.controller';
import { KpiDashboardService } from './kpi-dashboard.service';
import { KpiDslParser } from './kpi-dsl.parser';
import { KpiEngineService } from './kpi-engine.service';
import { KpiEvaluationLifecycleService } from './kpi-evaluation-lifecycle.service';
import { KpiOwnershipValidator } from './kpi-ownership.validator';
import { KpiScopeService } from './kpi-scope.service';
import {
  KpiCalculationOutcome,
  KpiPeriodType,
  KpiStatusCode,
  KpiTargetType,
  ThresholdMode,
} from './kpi.types';

describe('KPI Controller & NuweraaGlobalAuthGuard RBAC Integration Suite (Demo 09 & Demo 10)', () => {
  jest.setTimeout(30_000);

  let app: INestApplication;
  let baseUrl = '';

  const tenantActiveId = '11111111-1111-4111-8111-111111111111';
  const orgActiveId = '22222222-2222-4222-8222-222222222222';
  const tenantSuspendedId = '11111111-1111-4111-8111-999999999999';
  const orgSuspendedId = '22222222-2222-4222-8222-999999999999';

  const ouNorthId = '33333333-3333-4333-8333-111111111111';
  const ouSuspendedId = '33333333-3333-4333-8333-999999999999';
  const teamAlphaId = '44444444-4444-4444-8444-111111111111';
  const teamBetaId = '44444444-4444-4444-8444-222222222222';
  const teamSuspendedId = '44444444-4444-4444-8444-999999999999';

  const adminUserId = '55555555-5555-4555-8555-111111111111';
  const tlAlphaUserId = '55555555-5555-4555-8555-222222222222';
  const memberAlphaUserId = '55555555-5555-4555-8555-333333333333';
  const tlSuspendedUserId = '55555555-5555-4555-8555-999999999999';
  const platformOpId = '66666666-6666-4666-8666-111111111111';

  const defId = '77777777-7777-4777-8777-111111111111';
  const defVersionId = '77777777-7777-4777-8777-222222222222';
  const semRevId = '77777777-7777-4777-8777-333333333333';
  const semOrdersId = '77777777-7777-4777-8777-444444444444';

  const assignTeamAlphaId = '88888888-8888-4888-8888-111111111111';
  const assignTlAlphaSelfId = '88888888-8888-4888-8888-222222222222';
  const assignTeamBetaId = '88888888-8888-4888-8888-333333333333';
  const assignSuspendedTeamId = '88888888-8888-4888-8888-999999999999';

  const targetTeamAlphaId = '99999999-9999-4999-8999-111111111111';
  const targetTlAlphaSelfId = '99999999-9999-4999-8999-222222222222';
  const targetTeamBetaId = '99999999-9999-4999-8999-333333333333';
  const targetSuspendedTeamId = '99999999-9999-4999-8999-999999999999';

  const obsTeamAlphaId = 'aaaaaaaa-aaaa-4aaa-8aaa-111111111111';
  const obsSuspendedId = 'aaaaaaaa-aaaa-4aaa-8aaa-999999999999';

  const tokenTlAlpha = 'cst_tl_alpha_session_token_v1';
  const tokenAdminNorth = 'cst_admin_north_session_token_v1';
  const tokenMemberAlpha = 'cst_member_alpha_session_token_v1';
  const tokenTlSuspended = 'cst_tl_suspended_session_token_v1';
  const tokenPlatformOp = 'plt_ops_platform_session_token_v1';

  let observationsStore: any[];
  let statusesStore: any[];
  let breachesStore: any[];
  let auditEventsStore: any[];
  let ingestionRunsStore: any[];

  async function apiRequest<T = any>(
    method: string,
    path: string,
    options: { token?: string; body?: unknown } = {}
  ): Promise<{ status: number; body: T }> {
    const response = await fetch(`${baseUrl}/api/v1${path}`, {
      method,
      headers: {
        ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
        ...(options.body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const text = await response.text();
    const parsed = text ? JSON.parse(text) : null;
    return { status: response.status, body: parsed as T };
  }

  function resetDynamicStores(): void {
    const marStart = new Date('2026-03-01T00:00:00.000Z');
    const marEnd = new Date('2026-04-01T00:00:00.000Z');

    observationsStore = [
      {
        id: obsTeamAlphaId,
        assignmentId: assignTeamAlphaId,
        definitionVersionId: defVersionId,
        targetId: targetTeamAlphaId,
        periodType: KpiPeriodType.MONTHLY,
        periodStart: marStart,
        periodEnd: marEnd,
        value: '110.000000',
        calculationOutcome: KpiCalculationOutcome.SUCCESS,
        dataFreshness: 'FRESH',
        calculatedAt: new Date('2026-03-20T10:00:00.000Z'),
        configVersion: 'cfg-mar-v1',
      },
      {
        id: obsSuspendedId,
        assignmentId: assignSuspendedTeamId,
        definitionVersionId: defVersionId,
        targetId: targetSuspendedTeamId,
        periodType: KpiPeriodType.MONTHLY,
        periodStart: marStart,
        periodEnd: marEnd,
        value: '85.250000',
        calculationOutcome: KpiCalculationOutcome.SUCCESS,
        dataFreshness: 'FRESH',
        calculatedAt: new Date('2026-03-20T10:00:00.000Z'),
        configVersion: 'cfg-mar-v1',
      },
    ];

    statusesStore = [
      {
        id: 'bbbbbbbb-bbbb-4bbb-8bbb-111111111111',
        assignmentId: assignTeamAlphaId,
        observationId: obsTeamAlphaId,
        targetId: targetTeamAlphaId,
        periodType: KpiPeriodType.MONTHLY,
        periodStart: marStart,
        periodEnd: marEnd,
        status: KpiStatusCode.ON_TRACK,
        configVersion: 'cfg-mar-v1',
        evaluatedAt: new Date('2026-03-20T10:00:01.000Z'),
      },
      {
        id: 'bbbbbbbb-bbbb-4bbb-8bbb-999999999999',
        assignmentId: assignSuspendedTeamId,
        observationId: obsSuspendedId,
        targetId: targetSuspendedTeamId,
        periodType: KpiPeriodType.MONTHLY,
        periodStart: marStart,
        periodEnd: marEnd,
        status: KpiStatusCode.WARNING,
        configVersion: 'cfg-mar-v1',
        evaluatedAt: new Date('2026-03-20T10:00:01.000Z'),
      },
    ];

    breachesStore = [];
    auditEventsStore = [];
    ingestionRunsStore = [];
  }

  beforeAll(async () => {
    resetDynamicStores();

    const futureExpiry = new Date(Date.now() + 3_600_000);
    const pastMfa = new Date(Date.now() - 60_000);

    const sessions = [
      { id: 'sess-1', userId: tlAlphaUserId, sessionTokenHash: hashOpaqueToken(tokenTlAlpha), expiresAt: futureExpiry, revokedAt: null, mfaVerifiedAt: pastMfa },
      { id: 'sess-2', userId: adminUserId, sessionTokenHash: hashOpaqueToken(tokenAdminNorth), expiresAt: futureExpiry, revokedAt: null, mfaVerifiedAt: pastMfa },
      { id: 'sess-3', userId: memberAlphaUserId, sessionTokenHash: hashOpaqueToken(tokenMemberAlpha), expiresAt: futureExpiry, revokedAt: null, mfaVerifiedAt: pastMfa },
      { id: 'sess-4', userId: tlSuspendedUserId, sessionTokenHash: hashOpaqueToken(tokenTlSuspended), expiresAt: futureExpiry, revokedAt: null, mfaVerifiedAt: pastMfa },
    ];

    const platformSessions = [
      { id: 'psess-1', platformOperatorId: platformOpId, sessionTokenHash: hashOpaqueToken(tokenPlatformOp), expiresAt: futureExpiry, revokedAt: null, mfaVerifiedAt: pastMfa },
    ];

    const users = [
      { id: adminUserId, organizationId: orgActiveId, displayName: 'Alice Admin', accountStatus: 'ACTIVE', mfaStatus: 'VERIFIED', deactivatedAt: null },
      { id: tlAlphaUserId, organizationId: orgActiveId, displayName: 'Ruwan Leader', accountStatus: 'ACTIVE', mfaStatus: 'VERIFIED', deactivatedAt: null },
      { id: memberAlphaUserId, organizationId: orgActiveId, displayName: 'Kasun Member', accountStatus: 'ACTIVE', mfaStatus: 'VERIFIED', deactivatedAt: null },
      { id: tlSuspendedUserId, organizationId: orgSuspendedId, displayName: 'Suspended Leader', accountStatus: 'ACTIVE', mfaStatus: 'VERIFIED', deactivatedAt: null },
    ];

    const orgs = [
      { id: orgActiveId, tenantId: tenantActiveId, status: 'ACTIVE' },
      { id: orgSuspendedId, tenantId: tenantSuspendedId, status: 'ACTIVE' },
    ];

    const tenants = [
      { id: tenantActiveId, lifecycleState: 'ACTIVE' },
      { id: tenantSuspendedId, lifecycleState: 'SUSPENDED' },
    ];

    const roleAssignments = [
      { id: 'ra-1', userId: adminUserId, role: 'ADMIN', status: 'ACTIVE', effectiveFrom: new Date('2026-01-01T00:00:00Z'), effectiveTo: null },
      { id: 'ra-2', userId: tlAlphaUserId, role: 'TEAM_LEADER', status: 'ACTIVE', effectiveFrom: new Date('2026-01-01T00:00:00Z'), effectiveTo: null },
      { id: 'ra-3', userId: memberAlphaUserId, role: 'MEMBER', status: 'ACTIVE', effectiveFrom: new Date('2026-01-01T00:00:00Z'), effectiveTo: null },
      { id: 'ra-4', userId: tlSuspendedUserId, role: 'TEAM_LEADER', status: 'ACTIVE', effectiveFrom: new Date('2026-01-01T00:00:00Z'), effectiveTo: null },
    ];

    const orgUnits = [
      { id: ouNorthId, organizationId: orgActiveId, parentUnitId: null, status: 'ACTIVE' },
      { id: ouSuspendedId, organizationId: orgSuspendedId, parentUnitId: null, status: 'ACTIVE' },
    ];

    const teams = [
      { id: teamAlphaId, organizationId: orgActiveId, organizationUnitId: ouNorthId, name: 'Alpha Ops', status: 'ACTIVE' },
      { id: teamBetaId, organizationId: orgActiveId, organizationUnitId: ouNorthId, name: 'Beta Ops', status: 'ACTIVE' },
      { id: teamSuspendedId, organizationId: orgSuspendedId, organizationUnitId: ouSuspendedId, name: 'Suspended Ops', status: 'ACTIVE' },
    ];

    const roleAssignmentScopes = [
      { id: 'ras-1', roleAssignmentId: 'ra-1', organizationUnitId: ouNorthId },
    ];

    const teamLeaderAssignments = [
      { id: 'tla-1', teamId: teamAlphaId, teamLeaderUserId: tlAlphaUserId, status: 'ACTIVE', startAt: new Date('2026-01-01T00:00:00Z'), endAt: null },
      { id: 'tla-susp', teamId: teamSuspendedId, teamLeaderUserId: tlSuspendedUserId, status: 'ACTIVE', startAt: new Date('2026-01-01T00:00:00Z'), endAt: null },
    ];

    const teamMemberships = [
      { id: 'tm-1', teamId: teamAlphaId, memberUserId: memberAlphaUserId, isPrimary: true, status: 'ACTIVE', startAt: new Date('2026-01-01T00:00:00Z'), endAt: null },
    ];

    const kpiDef = {
      id: defId,
      organizationId: orgActiveId,
      code: 'RETAIL_AOV',
      name: 'Average Order Value',
      unit: 'USD',
      status: 'ACTIVE',
      kpiDefinitionVersionByKpiDefinitionId: [
        {
          id: defVersionId,
          kpiDefinitionId: defId,
          versionNo: 1,
          formulaDsl: 'SUM(revenue) / COUNT(orders)',
          aggregation: 'SUM',
          effectiveFrom: new Date('2026-01-01T00:00:00Z'),
          effectiveTo: null,
          status: 'ACTIVE',
        },
      ],
    };

    const defVersions = [
      {
        id: defVersionId,
        kpiDefinitionId: defId,
        versionNo: 1,
        formulaDsl: 'SUM(revenue) / COUNT(orders)',
        aggregation: 'SUM',
        effectiveFrom: new Date('2026-01-01T00:00:00Z'),
        effectiveTo: null,
        status: 'ACTIVE',
        kpiDefinitionByKpiDefinitionId: kpiDef,
        kpiFormulaVariableByDefinitionVersionId: [
          {
            id: 'fv-1',
            definitionVersionId: defVersionId,
            semanticVariableId: semRevId,
            variableAlias: 'revenue',
            isRequired: true,
            semanticVariableBySemanticVariableId: { id: semRevId, organizationId: orgActiveId },
          },
          {
            id: 'fv-2',
            definitionVersionId: defVersionId,
            semanticVariableId: semOrdersId,
            variableAlias: 'orders',
            isRequired: true,
            semanticVariableBySemanticVariableId: { id: semOrdersId, organizationId: orgActiveId },
          },
        ],
      },
    ];

    const targets = [
      {
        id: targetTeamAlphaId,
        assignmentId: assignTeamAlphaId,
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
      },
      {
        id: targetTlAlphaSelfId,
        assignmentId: assignTlAlphaSelfId,
        versionNo: 1,
        targetValue: '150.000000',
        thresholdMode: ThresholdMode.ABSOLUTE,
        comparisonOperator: '>=',
        direction: 'HIGHER_IS_BETTER',
        warningThreshold: '120.000000',
        criticalThreshold: '90.000000',
        inclusive: true,
        thresholdUnit: 'USD',
        effectiveFrom: new Date('2026-01-01T00:00:00Z'),
        effectiveTo: null,
      },
      {
        id: targetTeamBetaId,
        assignmentId: assignTeamBetaId,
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
      },
      {
        id: targetSuspendedTeamId,
        assignmentId: assignSuspendedTeamId,
        versionNo: 1,
        targetValue: '100.000000',
        thresholdMode: ThresholdMode.ABSOLUTE,
        comparisonOperator: '>=',
        direction: 'HIGHER_IS_BETTER',
        warningThreshold: '90.000000',
        criticalThreshold: '70.000000',
        inclusive: true,
        thresholdUnit: 'USD',
        effectiveFrom: new Date('2026-01-01T00:00:00Z'),
        effectiveTo: null,
      },
    ];

    const assignments = [
      {
        id: assignTeamAlphaId,
        organizationId: orgActiveId,
        kpiDefinitionId: defId,
        targetType: KpiTargetType.TEAM,
        targetOrganizationUnitId: null,
        targetTeamId: teamAlphaId,
        targetMemberUserId: null,
        targetTeamLeaderUserId: null,
        createdByUserId: adminUserId,
        status: 'ACTIVE',
        effectiveFrom: new Date('2026-01-01T00:00:00Z'),
        effectiveTo: null,
        kpiDefinitionByKpiDefinitionId: kpiDef,
        teamByTargetTeamId: teams[0],
        kpiTargetByAssignmentId: [targets[0]],
      },
      {
        id: assignTlAlphaSelfId,
        organizationId: orgActiveId,
        kpiDefinitionId: defId,
        targetType: KpiTargetType.TEAM_LEADER,
        targetOrganizationUnitId: null,
        targetTeamId: null,
        targetMemberUserId: null,
        targetTeamLeaderUserId: tlAlphaUserId,
        createdByUserId: adminUserId,
        status: 'ACTIVE',
        effectiveFrom: new Date('2026-01-01T00:00:00Z'),
        effectiveTo: null,
        kpiDefinitionByKpiDefinitionId: kpiDef,
        userByTargetTeamLeaderUserId: { id: tlAlphaUserId, organizationId: orgActiveId, displayName: 'Ruwan Leader' },
        kpiTargetByAssignmentId: [targets[1]],
      },
      {
        id: assignTeamBetaId,
        organizationId: orgActiveId,
        kpiDefinitionId: defId,
        targetType: KpiTargetType.TEAM,
        targetOrganizationUnitId: null,
        targetTeamId: teamBetaId,
        targetMemberUserId: null,
        targetTeamLeaderUserId: null,
        createdByUserId: adminUserId,
        status: 'ACTIVE',
        effectiveFrom: new Date('2026-01-01T00:00:00Z'),
        effectiveTo: null,
        kpiDefinitionByKpiDefinitionId: kpiDef,
        teamByTargetTeamId: teams[1],
        kpiTargetByAssignmentId: [targets[2]],
      },
      {
        id: assignSuspendedTeamId,
        organizationId: orgSuspendedId,
        kpiDefinitionId: defId,
        targetType: KpiTargetType.TEAM,
        targetOrganizationUnitId: null,
        targetTeamId: teamSuspendedId,
        targetMemberUserId: null,
        targetTeamLeaderUserId: null,
        createdByUserId: adminUserId,
        status: 'ACTIVE',
        effectiveFrom: new Date('2026-01-01T00:00:00Z'),
        effectiveTo: null,
        kpiDefinitionByKpiDefinitionId: kpiDef,
        teamByTargetTeamId: teams[2],
        kpiTargetByAssignmentId: [targets[3]],
      },
    ];

    const prismaMock: any = {
      customerAuthSession: {
        findUnique: jest.fn(async ({ where }: any) =>
          sessions.find((s) => s.sessionTokenHash === where.sessionTokenHash) ?? null
        ),
        update: jest.fn(async ({ where, data }: any) => ({ ...where, ...data })),
      },
      platformAuthSession: {
        findUnique: jest.fn(async ({ where }: any) =>
          platformSessions.find((s) => s.sessionTokenHash === where.sessionTokenHash) ?? null
        ),
        update: jest.fn(async ({ where, data }: any) => ({ ...where, ...data })),
      },
      user: {
        findUnique: jest.fn(async ({ where }: any) =>
          users.find((u) => u.id === where.id) ?? null
        ),
        findFirst: jest.fn(async ({ where }: any) =>
          users.find((u) => u.id === where.id && u.organizationId === where.organizationId) ?? null
        ),
      },
      platformOperator: {
        findUnique: jest.fn(async ({ where }: any) =>
          where.id === platformOpId
            ? { id: platformOpId, accountStatus: 'ACTIVE', mfaStatus: 'VERIFIED', deactivatedAt: null }
            : null
        ),
      },
      platformRoleAssignment: {
        findMany: jest.fn(async () => [
          { id: 'pra-1', platformOperatorId: platformOpId, role: 'OPERATIONS_AGENT', status: 'ACTIVE', effectiveFrom: new Date('2026-01-01T00:00:00Z'), effectiveTo: null },
        ]),
      },
      platformRoleAssignmentScope: {
        findMany: jest.fn(async () => [
          { id: 'pras-1', platformRoleAssignmentId: 'pra-1', scopeType: 'PLATFORM', tenantId: null },
        ]),
      },
      organization: {
        findUnique: jest.fn(async ({ where }: any) =>
          orgs.find((o) => o.id === where.id || o.tenantId === where.tenantId) ?? null
        ),
      },
      tenant: {
        findUnique: jest.fn(async ({ where }: any) =>
          tenants.find((t) => t.id === where.id) ?? null
        ),
      },
      roleAssignment: {
        findMany: jest.fn(async ({ where }: any) =>
          roleAssignments.filter((ra) => ra.userId === where.userId)
        ),
      },
      roleAssignmentScope: {
        findMany: jest.fn(async ({ where }: any) => {
          const ids: string[] = where?.roleAssignmentId?.in ?? [];
          return roleAssignmentScopes.filter((s) => ids.includes(s.roleAssignmentId));
        }),
      },
      adminCoverageAssignment: { findMany: jest.fn(async () => []) },
      organizationUnit: {
        findMany: jest.fn(async ({ where }: any) =>
          orgUnits.filter((ou) => ou.organizationId === where.organizationId)
        ),
      },
      team: {
        findMany: jest.fn(async ({ where }: any) =>
          teams.filter(
            (t) =>
              (!where.organizationId || t.organizationId === where.organizationId) &&
              (!where.id?.in || where.id.in.includes(t.id))
          )
        ),
        findFirst: jest.fn(async ({ where }: any) =>
          teams.find((t) => t.id === where.id && t.organizationId === where.organizationId) ?? null
        ),
      },
      teamLeaderAssignment: {
        findMany: jest.fn(async ({ where }: any) =>
          teamLeaderAssignments.filter(
            (la) =>
              (!where.teamLeaderUserId || la.teamLeaderUserId === where.teamLeaderUserId) &&
              (!where.teamId?.in || where.teamId.in.includes(la.teamId))
          )
        ),
      },
      teamMembership: {
        findMany: jest.fn(async ({ where }: any) =>
          teamMemberships.filter(
            (tm) =>
              (!where.memberUserId || tm.memberUserId === where.memberUserId) &&
              (!where.teamId?.in || where.teamId.in.includes(tm.teamId))
          )
        ),
      },
      kPIDefinitionVersion: {
        findMany: jest.fn(async ({ where }: any) =>
          defVersions.filter((v) => v.kpiDefinitionId === where.kpiDefinitionId)
        ),
      },
      kPIAssignment: {
        findMany: jest.fn(async ({ where }: any) =>
          assignments.filter((a) => a.organizationId === where.organizationId)
        ),
        findFirst: jest.fn(async ({ where }: any) =>
          assignments.find((a) => a.id === where.id && a.organizationId === where.organizationId) ?? null
        ),
      },
      kPIObservation: {
        findMany: jest.fn(async ({ where }: any) => {
          const ids: string[] = where?.assignmentId?.in ?? [];
          return observationsStore.filter((o) => ids.includes(o.assignmentId));
        }),
        findFirst: jest.fn(async ({ where }: any) => {
          const obs = observationsStore.find((o) => {
            if (where.id && o.id !== where.id) return false;
            if (where.assignmentId && o.assignmentId !== where.assignmentId) return false;
            if (where.definitionVersionId && o.definitionVersionId !== where.definitionVersionId) return false;
            if (where.targetId && o.targetId !== where.targetId) return false;
            if (where.periodType && o.periodType !== where.periodType) return false;
            if (where.periodStart && o.periodStart.getTime() !== where.periodStart.getTime()) return false;
            if (where.periodEnd && o.periodEnd.getTime() !== where.periodEnd.getTime()) return false;
            if (where.configVersion && o.configVersion !== where.configVersion) return false;
            return true;
          });
          if (!obs) return null;
          const matchingAssign = assignments.find((a) => a.id === obs.assignmentId);
          const matchingDv = defVersions.find((v) => v.id === obs.definitionVersionId);
          const matchingTarget = targets.find((t) => t.id === obs.targetId);
          return {
            ...obs,
            kpiAssignmentByAssignmentId: matchingAssign ?? null,
            kpiDefinitionVersionByDefinitionVersionId: matchingDv ?? null,
            kpiTargetByTargetId: matchingTarget ?? null,
            kpiStatusByObservationId: statusesStore.find((s) => s.observationId === obs.id) ?? null,
            kpiBreachByObservationId: breachesStore.filter((b) => b.observationId === obs.id),
          };
        }),
        create: jest.fn(async ({ data }: any) => {
          observationsStore.push(data);
          return data;
        }),
      },
      kPIStatus: {
        findMany: jest.fn(async ({ where }: any) => {
          const ids: string[] = where?.assignmentId?.in ?? [];
          return statusesStore.filter((s) => ids.includes(s.assignmentId));
        }),
        findFirst: jest.fn(async ({ where }: any) =>
          statusesStore.find((s) => s.assignmentId === where.assignmentId) ?? null
        ),
        upsert: jest.fn(async ({ where, create, update }: any) => {
          const key = where.assignmentId_periodType_periodStart_periodEnd;
          const idx = statusesStore.findIndex(
            (s) =>
              s.assignmentId === key.assignmentId &&
              s.periodType === key.periodType &&
              s.periodStart.getTime() === key.periodStart.getTime() &&
              s.periodEnd.getTime() === key.periodEnd.getTime()
          );
          if (idx >= 0) {
            statusesStore[idx] = { ...statusesStore[idx], ...update };
            return statusesStore[idx];
          }
          statusesStore.push(create);
          return create;
        }),
      },
      kPIBreach: {
        findMany: jest.fn(async ({ where }: any) => {
          const ids: string[] = where?.observationId?.in ?? [];
          return breachesStore.filter((b) => ids.includes(b.observationId));
        }),
        findFirst: jest.fn(async ({ where }: any) =>
          breachesStore.find(
            (b) =>
              b.observationId === where.observationId &&
              b.targetId === where.targetId &&
              b.breachType === where.breachType
          ) ?? null
        ),
        create: jest.fn(async ({ data }: any) => {
          breachesStore.push(data);
          return data;
        }),
      },
      ingestionRun: {
        findMany: jest.fn(async () => ingestionRunsStore),
      },
      auditEvent: {
        create: jest.fn(async ({ data }: any) => {
          auditEventsStore.push(data);
          return data;
        }),
        findMany: jest.fn(async ({ where }: any) =>
          auditEventsStore.filter(
            (e) =>
              e.tenantId === where.tenantId &&
              (!where.resourceId || e.resourceId === where.resourceId)
          )
        ),
      },
      $transaction: jest.fn(async (fn: any) => fn(prismaMock)),
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      controllers: [KpiController],
      providers: [
        KpiDslParser,
        KpiEngineService,
        KpiOwnershipValidator,
        KpiBreachService,
        KpiEvaluationLifecycleService,
        KpiScopeService,
        KpiDashboardService,
        {
          provide: AiAdvisoryService,
          useValue: new AiAdvisoryService(),
        },
        ActorContextService,
        AuthAuditService,
        NuweraaGlobalAuthGuard,
        {
          provide: APP_GUARD,
          useClass: NuweraaGlobalAuthGuard,
        },
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication({ logger: false });
    app.setGlobalPrefix('api/v1');
    await app.init();
    await app.listen(0, '127.0.0.1');
    const addr = app.getHttpServer().address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  beforeEach(() => {
    resetDynamicStores();
  });

  it('allows TEAM_LEADER to read summary, own team KPIs, personal Me KPIs, and assignment history with strict scope', async () => {
    const summaryRes = await apiRequest('GET', '/customer/dashboard/summary', {
      token: tokenTlAlpha,
    });
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.roleScope).toBe('TEAM');
    expect(summaryRes.body.teamSummaryItems.map((i: any) => i.assignmentId)).toEqual([
      assignTeamAlphaId,
    ]);
    expect(summaryRes.body.myPerformanceItems.map((i: any) => i.assignmentId)).toEqual([
      assignTlAlphaSelfId,
    ]);

    const teamRes = await apiRequest('GET', `/customer/teams/${teamAlphaId}/kpis`, {
      token: tokenTlAlpha,
    });
    expect(teamRes.status).toBe(200);
    expect(teamRes.body.teamSummaryItems[0].currentValue).toBe('110.000000');

    const meRes = await apiRequest('GET', '/customer/me/kpis', {
      token: tokenTlAlpha,
    });
    expect(meRes.status).toBe(200);
    expect(meRes.body.roleScope).toBe('SELF');
    expect(meRes.body.myPerformanceItems.map((i: any) => i.assignmentId)).toEqual([
      assignTlAlphaSelfId,
    ]);

    const historyRes = await apiRequest(
      'GET',
      `/customer/kpis/assignments/${assignTeamAlphaId}/history`,
      { token: tokenTlAlpha }
    );
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.observations[0].evaluatedValue).toBe('110.000000');
  });

  it('rejects cross-team IDOR access for TEAM_LEADER with 403 SCOPE_DENIED', async () => {
    const res = await apiRequest('GET', `/customer/teams/${teamBetaId}/kpis`, {
      token: tokenTlAlpha,
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('SCOPE_DENIED');
  });

  it('forbids TEAM_LEADER and MEMBER from POST /customer/kpis/evaluations (403)', async () => {
    const payload = {
      assignmentId: assignTeamAlphaId,
      periodType: 'MONTHLY',
      periodStart: '2026-04-01T00:00:00.000Z',
      periodEnd: '2026-05-01T00:00:00.000Z',
    };

    const tlEvalRes = await apiRequest('POST', '/customer/kpis/evaluations', {
      token: tokenTlAlpha,
      body: payload,
    });
    expect(tlEvalRes.status).toBe(403);

    const memberEvalRes = await apiRequest('POST', '/customer/kpis/evaluations', {
      token: tokenMemberAlpha,
      body: payload,
    });
    expect(memberEvalRes.status).toBe(403);
  });

  it('allows ADMIN with ADMINISTER to run POST /customer/kpis/evaluations with NUMERIC(20,6) output and NO_DATA preservation', async () => {
    // 1. No persisted M02 batches for April -> deterministic NO_DATA preservation (evaluatedValue = null, no breach)
    const noDataRes = await apiRequest('POST', '/customer/kpis/evaluations', {
      token: tokenAdminNorth,
      body: {
        assignmentId: assignTeamAlphaId,
        periodType: 'MONTHLY',
        periodStart: '2026-04-01T00:00:00.000Z',
        periodEnd: '2026-05-01T00:00:00.000Z',
      },
    });
    expect(noDataRes.status).toBe(200);
    expect(noDataRes.body.observation.calculationOutcome).toBe('NO_DATA');
    expect(noDataRes.body.observation.statusOutcome).toBe('NO_DATA');
    expect(noDataRes.body.observation.evaluatedValue).toBeNull();
    expect(noDataRes.body.breachCreated).toBe(false);

    // 2. Persisted ACTIVE M02 semantic batch for May -> deterministic NUMERIC(20,6) evaluation
    const batch: SemanticVariableValueBatch = {
      batchId: 'batch-may-01',
      tenantId: tenantActiveId,
      organizationId: orgActiveId,
      dataSourceId: 'ds-pos-may',
      sourceLifecycleState: 'ACTIVE',
      mappingVersionId: 'map-may-v1',
      qualityStatus: 'PASSED',
      ingestedAt: new Date().toISOString(),
      freshnessMaxAgeHours: 48,
      values: [
        {
          semanticVariableId: semRevId,
          semanticVariableCode: 'REVENUE',
          recordedAt: '2026-05-10T10:00:00.000Z',
          numericValue: 250,
        },
        {
          semanticVariableId: semOrdersId,
          semanticVariableCode: 'ORDERS',
          recordedAt: '2026-05-10T10:00:00.000Z',
          numericValue: 1,
        },
        {
          semanticVariableId: semOrdersId,
          semanticVariableCode: 'ORDERS',
          recordedAt: '2026-05-11T10:00:00.000Z',
          numericValue: 1,
        },
      ],
    };

    ingestionRunsStore.push({
      id: 'ing-may-1',
      status: 'COMPLETED',
      sourceValidationRunByIngestionRunId: [
        {
          id: 'val-run-1',
          sourceValidationResultByValidationRunId: [
            {
              id: 'val-res-1',
              details: { semanticBatches: [batch] },
            },
          ],
        },
      ],
    });

    const evalRes = await apiRequest('POST', '/customer/kpis/evaluations', {
      token: tokenAdminNorth,
      body: {
        assignmentId: assignTeamAlphaId,
        periodType: 'MONTHLY',
        periodStart: '2026-05-01T00:00:00.000Z',
        periodEnd: '2026-06-01T00:00:00.000Z',
      },
    });
    expect(evalRes.status).toBe(200);
    expect(evalRes.body.observation.calculationOutcome).toBe('SUCCESS');
    expect(evalRes.body.observation.evaluatedValue).toBe('125.000000');
    expect(evalRes.body.observation.statusOutcome).toBe('ON_TRACK');
    expect(evalRes.body.breachCreated).toBe(false);

    // 3. Rejects caller-supplied tenantId / formulaDsl override fields (400 Bad Request)
    const spoofRes = await apiRequest('POST', '/customer/kpis/evaluations', {
      token: tokenAdminNorth,
      body: {
        assignmentId: assignTeamAlphaId,
        periodType: 'MONTHLY',
        periodStart: '2026-05-01T00:00:00.000Z',
        periodEnd: '2026-06-01T00:00:00.000Z',
        formulaDsl: 'process.exit(1)',
      },
    });
    expect(spoofRes.status).toBe(400);
  });

  it('allows TEAM_LEADER on active tenant to request advisory AI explanation without mutating KPI truth', async () => {
    const explainRes = await apiRequest(
      'POST',
      `/customer/kpis/observations/${obsTeamAlphaId}/explain`,
      { token: tokenTlAlpha }
    );
    expect(explainRes.status).toBe(200);
    expect(explainRes.body.advisoryOnly).toBe(true);
    expect(explainRes.body.capability).toBe('KPI_EXPLANATION');
    expect(explainRes.body.tenantId).toBe(tenantActiveId);
    expect(explainRes.body.organizationId).toBe(orgActiveId);
  });

  it('allows SUSPENDED tenant read-only KPI summary (D-033) and blocks evaluation trigger & AI explanation with 403 TENANT_SUSPENDED_READ_ONLY', async () => {
    const readRes = await apiRequest('GET', '/customer/dashboard/summary', {
      token: tokenTlSuspended,
    });
    expect(readRes.status).toBe(200);
    expect(readRes.body.tenantLifecycleState).toBe('SUSPENDED');
    expect(readRes.body.teamSummaryItems[0].currentValue).toBe('85.250000');
    expect(readRes.body.teamSummaryItems[0].statusCode).toBe('WARNING');

    const evalBlocked = await apiRequest('POST', '/customer/kpis/evaluations', {
      token: tokenTlSuspended,
      body: {
        assignmentId: assignSuspendedTeamId,
        periodType: 'MONTHLY',
        periodStart: '2026-04-01T00:00:00.000Z',
        periodEnd: '2026-05-01T00:00:00.000Z',
      },
    });
    expect(evalBlocked.status).toBe(403);
    expect(evalBlocked.body.error.code).toBe('TENANT_SUSPENDED_READ_ONLY');

    const aiBlocked = await apiRequest(
      'POST',
      `/customer/kpis/observations/${obsSuspendedId}/explain`,
      { token: tokenTlSuspended }
    );
    expect(aiBlocked.status).toBe(403);
    expect(aiBlocked.body.error.code).toBe('TENANT_SUSPENDED_READ_ONLY');
  });

  it('rejects PLATFORM operator session tokens on customer KPI routes (403 IDENTITY_DOMAIN_MISMATCH)', async () => {
    const res = await apiRequest('GET', '/customer/dashboard/summary', {
      token: tokenPlatformOp,
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('IDENTITY_DOMAIN_MISMATCH');
  });
});
