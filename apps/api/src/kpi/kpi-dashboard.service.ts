import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  AiInsightResponseDto,
  CustomerKpiDashboardResponseDto,
  KPI_PERIOD_TYPES,
  KpiAssignmentHistoryResponseDto,
  KpiBreachSeverity,
  KpiBreachSummaryDto,
  KpiCalculationOutcomeCode,
  KpiEvaluationRunSummaryDto,
  KpiObservationDetailDto,
  KpiPeriodTypeCode,
  KpiSemanticInputProvenanceDto,
  KpiStatusBreakdownDto,
  KpiStatusCodeValue,
  KpiSummaryItemDto,
  KpiTargetScopeType,
  KpiThresholdMode,
  maskPersonNameForSuspendedTenant,
  maskSuspendedTenantPayload,
  ResolvedCustomerActorContext,
  SemanticVariableValueBatch,
  TenantLifecycleState,
  TriggerKpiEvaluationRequestDto,
  TriggerKpiEvaluationResponseDto,
} from '@nuweraa/shared';
import { AiAdvisoryService } from '../ai/ai-advisory.service';
import { AuthHttpException, resolveCorrelationUuid } from '../auth/auth.exception';
import { PrismaService } from '../prisma/prisma.service';
import { formatKpiDecimal20_6 } from './kpi-contracts.adapter';
import { KpiEvaluationLifecycleService } from './kpi-evaluation-lifecycle.service';
import { KpiScopeService } from './kpi-scope.service';
import {
  KpiCalculationOutcome,
  KpiPeriodType,
  KpiStatusCode,
  KpiTargetType,
  ProcessingError,
  TenantIsolationViolationError,
} from './kpi.types';

function toIsoOrNull(value: Date | string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function toIsoRequired(value: Date | string | null | undefined, fallback = new Date(0)): string {
  return toIsoOrNull(value) ?? fallback.toISOString();
}

function formatNumericOrNull(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const num = typeof value === 'number' ? value : Number(String(value));
  if (!Number.isFinite(num)) return null;
  return formatKpiDecimal20_6(num);
}

function normalizeStatusCode(value: unknown): KpiStatusCodeValue {
  switch (value) {
    case KpiStatusCode.ON_TRACK:
    case 'ON_TRACK':
      return 'ON_TRACK';
    case KpiStatusCode.WARNING:
    case 'WARNING':
      return 'WARNING';
    case KpiStatusCode.CRITICAL:
    case 'CRITICAL':
      return 'CRITICAL';
    case KpiStatusCode.STALE:
    case 'STALE':
      return 'STALE';
    case KpiStatusCode.NO_DATA:
    case 'NO_DATA':
    default:
      return 'NO_DATA';
  }
}

function normalizeCalculationOutcome(value: unknown): KpiCalculationOutcomeCode {
  switch (value) {
    case KpiCalculationOutcome.SUCCESS:
    case 'SUCCESS':
      return 'SUCCESS';
    case KpiCalculationOutcome.STALE:
    case 'STALE':
      return 'STALE';
    case KpiCalculationOutcome.PROCESSING_ERROR:
    case 'PROCESSING_ERROR':
      return 'PROCESSING_ERROR';
    case KpiCalculationOutcome.NO_DATA:
    case 'NO_DATA':
    default:
      return 'NO_DATA';
  }
}

function normalizePeriodType(value: unknown): KpiPeriodTypeCode {
  if (value === KpiPeriodType.DAILY || value === 'DAILY') return 'DAILY';
  if (value === KpiPeriodType.WEEKLY || value === 'WEEKLY') return 'WEEKLY';
  return 'MONTHLY';
}

function normalizeBreachSeverity(value: unknown): KpiBreachSeverity {
  if (value === 'CRITICAL') return 'CRITICAL';
  if (value === 'TARGET_BREACH') return 'TARGET_BREACH';
  return 'WARNING';
}

function isEffectiveAt(
  record: { effectiveFrom?: Date | string; effectiveTo?: Date | string | null },
  nowMs: number
): boolean {
  const from = record.effectiveFrom ? new Date(record.effectiveFrom).getTime() : 0;
  const to = record.effectiveTo ? new Date(record.effectiveTo).getTime() : null;
  return from <= nowMs && (to === null || to > nowMs);
}

/**
 * Role- and scope-aware KPI Dashboard & History service (`Demo 09` & `Demo 10`).
 *
 * Guarantees:
 * - Server-derived tenant, organization, role, and team scope filtering via `KpiScopeService`.
 * - Distinct preservation of `NO_DATA`, `STALE`, and `PROCESSING_ERROR` (never fabricates `"0.000000"` or fake breaches).
 * - Exact `NUMERIC(20,6)` decimal string formatting (`D-047`).
 * - `D-033` suspended-tenant read-only payload masking (`maskSuspendedTenantPayload`).
 */
@Injectable()
export class KpiDashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopeService: KpiScopeService,
    @Optional() private readonly aiAdvisoryService?: AiAdvisoryService,
    @Optional()
    private readonly lifecycleService?: KpiEvaluationLifecycleService
  ) {}

  private async verifyTenantOrganizationBinding(
    actor: ResolvedCustomerActorContext
  ): Promise<void> {
    const prismaAny = this.prisma as any;
    if (typeof prismaAny.organization?.findUnique !== 'function') {
      return;
    }
    const org = await prismaAny.organization.findUnique({
      where: { tenantId: actor.tenantId },
    });
    if (org && org.id !== actor.organizationId) {
      throw new AuthHttpException(
        'SCOPE_DENIED',
        'Resolved organization does not match authenticated actor context.'
      );
    }
  }

  private buildAssignmentInclude(): Record<string, any> {
    return {
      kpiDefinitionByKpiDefinitionId: {
        include: {
          kpiDefinitionVersionByKpiDefinitionId: true,
        },
      },
      organizationUnitByTargetOrganizationUnitId: true,
      teamByTargetTeamId: true,
      userByTargetMemberUserId: true,
      userByTargetTeamLeaderUserId: true,
      kpiTargetByAssignmentId: true,
      kpiStatusByAssignmentId: true,
      kpiObservationByAssignmentId: {
        include: {
          kpiBreachByObservationId: true,
          kpiDefinitionVersionByDefinitionVersionId: true,
          kpiTargetByTargetId: true,
        },
      },
    };
  }

  private async fetchScopedRelatedCollections(
    assignmentIds: readonly string[]
  ): Promise<{
    statusesByAssignment: Map<string, any[]>;
    observationsByAssignment: Map<string, any[]>;
    breachesByObservationId: Map<string, any[]>;
  }> {
    const statusesByAssignment = new Map<string, any[]>();
    const observationsByAssignment = new Map<string, any[]>();
    const breachesByObservationId = new Map<string, any[]>();

    if (assignmentIds.length === 0) {
      return {
        statusesByAssignment,
        observationsByAssignment,
        breachesByObservationId,
      };
    }

    const prismaAny = this.prisma as any;

    if (typeof prismaAny.kPIStatus?.findMany === 'function') {
      const statusRows = await prismaAny.kPIStatus.findMany({
        where: { assignmentId: { in: [...assignmentIds] } },
        orderBy: { evaluatedAt: 'desc' },
      });
      for (const row of statusRows ?? []) {
        const list = statusesByAssignment.get(row.assignmentId) ?? [];
        list.push(row);
        statusesByAssignment.set(row.assignmentId, list);
      }
    }

    const allObsIds: string[] = [];
    if (typeof prismaAny.kPIObservation?.findMany === 'function') {
      const obsRows = await prismaAny.kPIObservation.findMany({
        where: { assignmentId: { in: [...assignmentIds] } },
        orderBy: [{ periodStart: 'desc' }, { calculatedAt: 'desc' }],
        include: {
          kpiBreachByObservationId: true,
          kpiDefinitionVersionByDefinitionVersionId: true,
          kpiTargetByTargetId: true,
          kpiStatusByObservationId: true,
        },
      });
      for (const row of obsRows ?? []) {
        const list = observationsByAssignment.get(row.assignmentId) ?? [];
        list.push(row);
        observationsByAssignment.set(row.assignmentId, list);
        if (row.id) allObsIds.push(row.id);
      }
    }

    if (
      allObsIds.length > 0 &&
      typeof prismaAny.kPIBreach?.findMany === 'function'
    ) {
      const breachRows = await prismaAny.kPIBreach.findMany({
        where: { observationId: { in: allObsIds } },
        orderBy: { detectedAt: 'desc' },
      });
      for (const breach of breachRows ?? []) {
        const list = breachesByObservationId.get(breach.observationId) ?? [];
        list.push(breach);
        breachesByObservationId.set(breach.observationId, list);
      }
    }

    return {
      statusesByAssignment,
      observationsByAssignment,
      breachesByObservationId,
    };
  }

  private resolveTargetScopeLabel(
    assignment: any,
    isSuspended: boolean
  ): string {
    switch (assignment.targetType) {
      case KpiTargetType.ORGANIZATION:
        return 'Organization';
      case KpiTargetType.ORG_UNIT:
        return (
          assignment.organizationUnitByTargetOrganizationUnitId?.name ??
          `Organization Unit (${assignment.targetOrganizationUnitId ?? 'scoped'})`
        );
      case KpiTargetType.TEAM:
        return (
          assignment.teamByTargetTeamId?.name ??
          `Team (${assignment.targetTeamId ?? 'scoped'})`
        );
      case KpiTargetType.MEMBER: {
        const rawName =
          assignment.userByTargetMemberUserId?.displayName ??
          assignment.userByTargetMemberUserId?.fullName;
        if (rawName) {
          return isSuspended
            ? `Member (${maskPersonNameForSuspendedTenant(String(rawName))})`
            : `Member: ${String(rawName)}`;
        }
        return `Member (${assignment.targetMemberUserId ?? 'self'})`;
      }
      case KpiTargetType.TEAM_LEADER: {
        const rawName =
          assignment.userByTargetTeamLeaderUserId?.displayName ??
          assignment.userByTargetTeamLeaderUserId?.fullName;
        if (rawName) {
          return isSuspended
            ? `Team Leader (${maskPersonNameForSuspendedTenant(String(rawName))})`
            : `Team Leader: ${String(rawName)}`;
        }
        return `Team Leader (${assignment.targetTeamLeaderUserId ?? 'self'})`;
      }
      default:
        return String(assignment.targetType ?? 'UNKNOWN');
    }
  }

  private selectLatestStatus(
    assignment: any,
    statusesByAssignment: Map<string, any[]>
  ): any | null {
    const candidates = [
      ...(assignment.kpiStatusByAssignmentId ?? []),
      ...(statusesByAssignment.get(assignment.id) ?? []),
    ];
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => {
      const aTime = new Date(a.evaluatedAt ?? a.periodEnd ?? 0).getTime();
      const bTime = new Date(b.evaluatedAt ?? b.periodEnd ?? 0).getTime();
      return bTime - aTime;
    });
    return candidates[0];
  }

  private selectLatestObservation(
    assignment: any,
    observationsByAssignment: Map<string, any[]>,
    linkedObservationId?: string | null
  ): any | null {
    const candidates = [
      ...(assignment.kpiObservationByAssignmentId ?? []),
      ...(observationsByAssignment.get(assignment.id) ?? []),
    ];
    if (candidates.length === 0) return null;
    if (linkedObservationId) {
      const exact = candidates.find((o) => o.id === linkedObservationId);
      if (exact) return exact;
    }
    candidates.sort((a, b) => {
      const aTime = new Date(a.calculatedAt ?? a.periodEnd ?? 0).getTime();
      const bTime = new Date(b.calculatedAt ?? b.periodEnd ?? 0).getTime();
      return bTime - aTime;
    });
    return candidates[0];
  }

  private selectApplicableTarget(
    assignment: any,
    targetId?: string | null
  ): any | null {
    const targets: any[] = assignment.kpiTargetByAssignmentId ?? [];
    if (targets.length === 0) return null;
    if (targetId) {
      const matched = targets.find((t) => t.id === targetId);
      if (matched) return matched;
    }
    const nowMs = Date.now();
    const active = targets.find((t) => isEffectiveAt(t, nowMs));
    if (active) return active;
    const sorted = [...targets].sort(
      (a, b) =>
        new Date(b.effectiveFrom ?? 0).getTime() -
        new Date(a.effectiveFrom ?? 0).getTime()
    );
    return sorted[0] ?? null;
  }

  private buildSummaryItem(
    assignment: any,
    collections: {
      statusesByAssignment: Map<string, any[]>;
      observationsByAssignment: Map<string, any[]>;
      breachesByObservationId: Map<string, any[]>;
    },
    isSuspended: boolean
  ): KpiSummaryItemDto {
    const latestStatus = this.selectLatestStatus(
      assignment,
      collections.statusesByAssignment
    );

    // Explicitly respect OWN-033 nullable KPIStatus.observationId when latestStatus links null
    const linkedObsId =
      latestStatus && 'observationId' in latestStatus
        ? (latestStatus.observationId ?? null)
        : undefined;

    const latestObservation =
      linkedObsId === null
        ? null
        : this.selectLatestObservation(
            assignment,
            collections.observationsByAssignment,
            linkedObsId
          );

    const activeTarget = this.selectApplicableTarget(
      assignment,
      latestStatus?.targetId ?? latestObservation?.targetId
    );

    const statusCode = normalizeStatusCode(latestStatus?.status);
    const calculationOutcome: KpiCalculationOutcomeCode = latestObservation
      ? normalizeCalculationOutcome(latestObservation.calculationOutcome)
      : statusCode === 'STALE'
        ? 'STALE'
        : 'NO_DATA';

    // Non-negotiable invariant: NO_DATA / STALE / PROCESSING_ERROR MUST NEVER fabricate "0.000000"
    const currentValue =
      calculationOutcome === 'SUCCESS' && latestObservation
        ? formatNumericOrNull(latestObservation.value)
        : null;

    const dataFreshness =
      latestObservation?.dataFreshness ??
      (statusCode === 'STALE' ? 'STALE' : 'NO_DATA');

    const obsBreaches =
      latestObservation && calculationOutcome === 'SUCCESS'
        ? [
            ...(latestObservation.kpiBreachByObservationId ?? []),
            ...(collections.breachesByObservationId.get(latestObservation.id) ?? []),
          ]
        : [];

    const uniqueBreachesMap = new Map<string, any>();
    for (const breach of obsBreaches) {
      if (breach?.id) {
        uniqueBreachesMap.set(breach.id, breach);
      }
    }
    const uniqueBreaches = Array.from(uniqueBreachesMap.values()).sort(
      (a, b) =>
        new Date(b.detectedAt ?? 0).getTime() -
        new Date(a.detectedAt ?? 0).getTime()
    );

    // Never emit/surface breaches on non-performance fallback statuses (NO_DATA / STALE / PROCESSING_ERROR)
    const allowBreaches =
      calculationOutcome === 'SUCCESS' &&
      (statusCode === 'WARNING' || statusCode === 'CRITICAL');

    const activeBreachCount = allowBreaches ? uniqueBreaches.length : 0;
    const latestBreachId =
      allowBreaches && uniqueBreaches.length > 0 ? uniqueBreaches[0].id : null;

    const def = assignment.kpiDefinitionByKpiDefinitionId;

    return {
      assignmentId: assignment.id,
      definitionId: assignment.kpiDefinitionId,
      kpiCode: def?.code ?? 'KPI_UNKNOWN',
      kpiName: def?.name ?? 'Untitled KPI',
      unit: def?.unit ?? '',
      targetType: assignment.targetType as KpiTargetScopeType,
      targetScopeLabel: this.resolveTargetScopeLabel(assignment, isSuspended),
      currentValue,
      targetValue: formatNumericOrNull(activeTarget?.targetValue),
      warningThreshold: formatNumericOrNull(activeTarget?.warningThreshold),
      criticalThreshold: formatNumericOrNull(activeTarget?.criticalThreshold),
      thresholdMode:
        (activeTarget?.thresholdMode as KpiThresholdMode | undefined) ?? null,
      inclusive:
        typeof activeTarget?.inclusive === 'boolean'
          ? activeTarget.inclusive
          : null,
      statusCode,
      calculationOutcome,
      dataFreshness,
      lastEvaluatedAt: toIsoOrNull(
        latestStatus?.evaluatedAt ?? latestObservation?.calculatedAt
      ),
      activeBreachCount,
      latestBreachId,
    };
  }

  private computeStatusBreakdown(
    items: readonly KpiSummaryItemDto[]
  ): KpiStatusBreakdownDto {
    let onTrack = 0;
    let warning = 0;
    let critical = 0;
    let noData = 0;
    let stale = 0;

    for (const item of items) {
      switch (item.statusCode) {
        case 'ON_TRACK':
          onTrack += 1;
          break;
        case 'WARNING':
          warning += 1;
          break;
        case 'CRITICAL':
          critical += 1;
          break;
        case 'STALE':
          stale += 1;
          break;
        case 'NO_DATA':
        default:
          noData += 1;
          break;
      }
    }

    return {
      ON_TRACK: onTrack,
      WARNING: warning,
      CRITICAL: critical,
      NO_DATA: noData,
      STALE: stale,
      total: items.length,
    };
  }

  private finalizeDashboardResponse(
    actor: ResolvedCustomerActorContext,
    payload: CustomerKpiDashboardResponseDto
  ): CustomerKpiDashboardResponseDto {
    if (actor.tenantLifecycleState === 'SUSPENDED') {
      return maskSuspendedTenantPayload(payload);
    }
    return payload;
  }

  /**
   * Role- and scope-aware KPI Dashboard Summary (`DEMO_10`).
   */
  public async getDashboardSummary(
    actor: ResolvedCustomerActorContext
  ): Promise<CustomerKpiDashboardResponseDto> {
    this.scopeService.assertCanViewKpis(actor);
    await this.verifyTenantOrganizationBinding(actor);

    const scope = await this.scopeService.resolveActorScope(actor);
    const where = this.scopeService.buildPrismaAssignmentWhere(actor, scope);

    const rawAssignments =
      (await this.prisma.kPIAssignment.findMany({
        where,
        include: this.buildAssignmentInclude(),
      })) ?? [];

    const partition = this.scopeService.partitionDashboardAssignments(
      actor,
      rawAssignments,
      scope
    );

    const allScopedAssignments = [
      ...partition.teamSummaryAssignments,
      ...partition.myPerformanceAssignments,
    ];
    const collections = await this.fetchScopedRelatedCollections(
      allScopedAssignments.map((a) => a.id)
    );

    const isSuspended = actor.tenantLifecycleState === 'SUSPENDED';

    const teamSummaryItems = partition.teamSummaryAssignments.map((a) =>
      this.buildSummaryItem(a, collections, isSuspended)
    );
    const myPerformanceItems = partition.myPerformanceAssignments.map((a) =>
      this.buildSummaryItem(a, collections, isSuspended)
    );

    const response: CustomerKpiDashboardResponseDto = {
      roleScope: partition.roleScope,
      teamSummaryItems,
      myPerformanceItems,
      statusBreakdown: this.computeStatusBreakdown([
        ...teamSummaryItems,
        ...myPerformanceItems,
      ]),
      tenantLifecycleState:
        (actor.tenantLifecycleState as TenantLifecycleState | undefined) ??
        'ACTIVE',
      generatedAt: new Date().toISOString(),
    };

    return this.finalizeDashboardResponse(actor, response);
  }

  /**
   * Team-scoped KPI view (`GET /api/v1/customer/teams/:teamId/kpis`).
   * Rejects cross-team IDOR access with `403 SCOPE_DENIED` (`TL-F-115`).
   */
  public async getTeamKpis(
    actor: ResolvedCustomerActorContext,
    teamId: string
  ): Promise<CustomerKpiDashboardResponseDto> {
    this.scopeService.assertCanViewKpis(actor);
    this.scopeService.assertTeamScope(actor, teamId);
    await this.verifyTenantOrganizationBinding(actor);

    const scope = await this.scopeService.resolveActorScope(actor, [teamId]);
    const orClauses: Record<string, any>[] = [
      { targetType: KpiTargetType.TEAM, targetTeamId: teamId },
    ];
    if (actor.role !== 'MEMBER' && scope.activeTeamMemberIds.size > 0) {
      orClauses.push({
        targetType: KpiTargetType.MEMBER,
        targetMemberUserId: { in: Array.from(scope.activeTeamMemberIds) },
      });
    }

    const rawAssignments =
      (await this.prisma.kPIAssignment.findMany({
        where: {
          organizationId: actor.organizationId,
          status: 'ACTIVE',
          OR: orClauses,
        },
        include: this.buildAssignmentInclude(),
      })) ?? [];

    // Filter strictly to the requested authorized teamId & its active members (no TEAM_LEADER personal rollup)
    const teamScopedAssignments = rawAssignments.filter((a: any) => {
      if (a.organizationId !== actor.organizationId) return false;
      if (a.targetType === KpiTargetType.TEAM) {
        return a.targetTeamId === teamId;
      }
      if (a.targetType === KpiTargetType.MEMBER && a.targetMemberUserId) {
        if (actor.role === 'MEMBER') {
          return a.targetMemberUserId === actor.actorId;
        }
        return scope.activeTeamMemberIds.has(String(a.targetMemberUserId));
      }
      return false;
    });

    const collections = await this.fetchScopedRelatedCollections(
      teamScopedAssignments.map((a: any) => a.id)
    );
    const isSuspended = actor.tenantLifecycleState === 'SUSPENDED';

    const teamSummaryItems = teamScopedAssignments.map((a: any) =>
      this.buildSummaryItem(a, collections, isSuspended)
    );

    const response: CustomerKpiDashboardResponseDto = {
      roleScope: 'TEAM',
      teamSummaryItems,
      myPerformanceItems: [],
      statusBreakdown: this.computeStatusBreakdown(teamSummaryItems),
      tenantLifecycleState:
        (actor.tenantLifecycleState as TenantLifecycleState | undefined) ??
        'ACTIVE',
      generatedAt: new Date().toISOString(),
    };

    return this.finalizeDashboardResponse(actor, response);
  }

  /**
   * Personal KPI view (`GET /api/v1/customer/me/kpis`, `TL-UI-021` / `NUW-D-017`).
   * Always derives identity from `actor.actorId` and keeps Team KPIs strictly excluded.
   */
  public async getMyKpis(
    actor: ResolvedCustomerActorContext
  ): Promise<CustomerKpiDashboardResponseDto> {
    this.scopeService.assertCanViewKpis(actor);
    await this.verifyTenantOrganizationBinding(actor);

    const rawAssignments =
      (await this.prisma.kPIAssignment.findMany({
        where: {
          organizationId: actor.organizationId,
          status: 'ACTIVE',
          OR: [
            {
              targetType: KpiTargetType.TEAM_LEADER,
              targetTeamLeaderUserId: actor.actorId,
            },
            {
              targetType: KpiTargetType.MEMBER,
              targetMemberUserId: actor.actorId,
            },
          ],
        },
        include: this.buildAssignmentInclude(),
      })) ?? [];

    const personalAssignments = rawAssignments.filter((a: any) =>
      this.scopeService.isPersonalAssignmentForActor(actor, a)
    );

    const collections = await this.fetchScopedRelatedCollections(
      personalAssignments.map((a: any) => a.id)
    );
    const isSuspended = actor.tenantLifecycleState === 'SUSPENDED';

    const myPerformanceItems = personalAssignments.map((a: any) =>
      this.buildSummaryItem(a, collections, isSuspended)
    );

    const response: CustomerKpiDashboardResponseDto = {
      roleScope: 'SELF',
      teamSummaryItems: [],
      myPerformanceItems,
      statusBreakdown: this.computeStatusBreakdown(myPerformanceItems),
      tenantLifecycleState:
        (actor.tenantLifecycleState as TenantLifecycleState | undefined) ??
        'ACTIVE',
      generatedAt: new Date().toISOString(),
    };

    return this.finalizeDashboardResponse(actor, response);
  }

  /**
   * Scoped KPI observation & evaluation run history (`Demo 09` & `TL-UI-004`).
   */
  public async getAssignmentHistory(
    actor: ResolvedCustomerActorContext,
    assignmentId: string
  ): Promise<KpiAssignmentHistoryResponseDto> {
    this.scopeService.assertCanViewKpis(actor);
    await this.verifyTenantOrganizationBinding(actor);

    const assignment = await this.prisma.kPIAssignment.findFirst({
      where: {
        id: assignmentId,
        organizationId: actor.organizationId,
      },
      include: this.buildAssignmentInclude(),
    });

    const scope = await this.scopeService.resolveActorScope(actor);

    if (
      !assignment ||
      !this.scopeService.canViewAssignment(actor, assignment, scope)
    ) {
      throw new AuthHttpException(
        'SCOPE_DENIED',
        `Assignment "${assignmentId}" is outside actor's authorized scope.`
      );
    }

    const collections = await this.fetchScopedRelatedCollections([assignment.id]);
    const isSuspended = actor.tenantLifecycleState === 'SUSPENDED';
    const summary = this.buildSummaryItem(assignment, collections, isSuspended);

    const prismaAny = this.prisma as any;

    const rawDefVersions: any[] =
      assignment.kpiDefinitionByKpiDefinitionId
        ?.kpiDefinitionVersionByKpiDefinitionId ??
      (typeof prismaAny.kPIDefinitionVersion?.findMany === 'function'
        ? await prismaAny.kPIDefinitionVersion.findMany({
            where: { kpiDefinitionId: assignment.kpiDefinitionId },
          })
        : []);

    const defVersionById = new Map<string, any>();
    for (const dv of rawDefVersions ?? []) {
      if (dv?.id) defVersionById.set(dv.id, dv);
    }

    const targetById = new Map<string, any>();
    for (const t of assignment.kpiTargetByAssignmentId ?? []) {
      if (t?.id) targetById.set(t.id, t);
    }

    const rawObservations = [
      ...(assignment.kpiObservationByAssignmentId ?? []),
      ...(collections.observationsByAssignment.get(assignment.id) ?? []),
    ];

    const dedupObsMap = new Map<string, any>();
    for (const obs of rawObservations) {
      if (obs?.id) dedupObsMap.set(obs.id, obs);
    }

    const auditEvents =
      typeof prismaAny.auditEvent?.findMany === 'function'
        ? (await prismaAny.auditEvent.findMany({
            where: {
              tenantId: actor.tenantId,
              action: 'KPI_EVALUATION_RUN',
              resourceType: 'KPIAssignment',
              resourceId: assignment.id,
            },
            orderBy: { occurredAt: 'desc' },
          })) ?? []
        : [];

    const runByObsId = new Map<string, any>();
    const evaluationRuns: KpiEvaluationRunSummaryDto[] = [];

    for (const evt of auditEvents) {
      const meta = evt.metadata ?? {};
      const dv = meta.definitionVersionId
        ? defVersionById.get(meta.definitionVersionId)
        : null;
      const target = meta.targetId ? targetById.get(meta.targetId) : null;
      const runSummary: KpiEvaluationRunSummaryDto = {
        runId: evt.correlationId ?? evt.id,
        assignmentId: assignment.id,
        definitionVersionId: String(meta.definitionVersionId ?? ''),
        versionNo: typeof dv?.versionNo === 'number' ? dv.versionNo : null,
        formulaDsl: String(meta.formulaUsed ?? dv?.formulaDsl ?? ''),
        targetId: String(meta.targetId ?? target?.id ?? ''),
        targetVersionNo:
          typeof target?.versionNo === 'number' ? target.versionNo : null,
        effectiveFrom: toIsoOrNull(target?.effectiveFrom),
        effectiveTo: toIsoOrNull(target?.effectiveTo),
        periodType: meta.periodType
          ? normalizePeriodType(meta.periodType)
          : null,
        periodStart: toIsoOrNull(meta.periodStart),
        periodEnd: toIsoOrNull(meta.periodEnd),
        evaluatedValue: formatNumericOrNull(meta.evaluatedValue),
        statusOutcome: normalizeStatusCode(meta.statusCode ?? evt.outcome),
        calculationOutcome: normalizeCalculationOutcome(evt.outcome),
        durationMs: typeof meta.durationMs === 'number' ? meta.durationMs : 0,
        timestamp: toIsoRequired(evt.occurredAt),
        isIdempotentReplay: Boolean(meta.isIdempotentReplay),
        semanticProvenance:
          (meta.semanticProvenance as KpiSemanticInputProvenanceDto | undefined) ??
          null,
        failureReason: evt.reason ? String(evt.reason) : null,
      };
      evaluationRuns.push(runSummary);
      if (meta.observationId) {
        runByObsId.set(String(meta.observationId), evt);
      }
    }

    const sortedObs = Array.from(dedupObsMap.values()).sort((a, b) => {
      const pDiff =
        new Date(b.periodStart ?? 0).getTime() -
        new Date(a.periodStart ?? 0).getTime();
      if (pDiff !== 0) return pDiff;
      return (
        new Date(b.calculatedAt ?? 0).getTime() -
        new Date(a.calculatedAt ?? 0).getTime()
      );
    });

    const def = assignment.kpiDefinitionByKpiDefinitionId;
    const statusByObsId = new Map<string, any>();
    const standaloneNullStatuses: any[] = [];

    const allStatuses = [
      ...(assignment.kpiStatusByAssignmentId ?? []),
      ...(collections.statusesByAssignment.get(assignment.id) ?? []),
    ];
    for (const st of allStatuses) {
      if (st.observationId) {
        statusByObsId.set(st.observationId, st);
      } else {
        standaloneNullStatuses.push(st);
      }
    }

    const observationDetails: KpiObservationDetailDto[] = sortedObs.map(
      (obs: any) => {
        const dv =
          obs.kpiDefinitionVersionByDefinitionVersionId ??
          defVersionById.get(obs.definitionVersionId);
        const target =
          obs.kpiTargetByTargetId ?? targetById.get(obs.targetId);
        const linkedStatus =
          obs.kpiStatusByObservationId ?? statusByObsId.get(obs.id);
        const matchingEvt =
          runByObsId.get(obs.id) ??
          auditEvents.find(
            (e: any) => e.metadata?.targetId === obs.targetId
          );

        const calculationOutcome = normalizeCalculationOutcome(
          obs.calculationOutcome
        );
        const statusOutcome = normalizeStatusCode(
          linkedStatus?.status ??
            (calculationOutcome === 'STALE'
              ? 'STALE'
              : calculationOutcome === 'NO_DATA' ||
                  calculationOutcome === 'PROCESSING_ERROR'
                ? 'NO_DATA'
                : matchingEvt?.metadata?.statusCode)
        );

        const rawBreaches =
          calculationOutcome === 'SUCCESS'
            ? [
                ...(obs.kpiBreachByObservationId ?? []),
                ...(collections.breachesByObservationId.get(obs.id) ?? []),
              ]
            : [];

        const uniqueBreaches = new Map<string, KpiBreachSummaryDto>();
        for (const b of rawBreaches) {
          if (!b?.id) continue;
          uniqueBreaches.set(b.id, {
            id: b.id,
            breachType: normalizeBreachSeverity(b.breachType),
            detectedAt: toIsoRequired(b.detectedAt),
            configVersion: String(b.configVersion ?? obs.configVersion),
          });
        }

        return {
          observationId: obs.id,
          assignmentId: assignment.id,
          definitionId: assignment.kpiDefinitionId,
          kpiCode: def?.code ?? 'KPI_UNKNOWN',
          kpiName: def?.name ?? 'Untitled KPI',
          unit: def?.unit ?? '',
          definitionVersionId: obs.definitionVersionId,
          versionNo: typeof dv?.versionNo === 'number' ? dv.versionNo : null,
          formulaDsl: String(
            dv?.formulaDsl ?? matchingEvt?.metadata?.formulaUsed ?? ''
          ),
          targetId: obs.targetId,
          targetVersionNo:
            typeof target?.versionNo === 'number' ? target.versionNo : null,
          effectiveFrom: toIsoRequired(target?.effectiveFrom ?? dv?.effectiveFrom),
          effectiveTo: toIsoOrNull(target?.effectiveTo),
          periodType: normalizePeriodType(obs.periodType),
          periodStart: toIsoRequired(obs.periodStart),
          periodEnd: toIsoRequired(obs.periodEnd),
          evaluatedValue:
            calculationOutcome === 'SUCCESS'
              ? formatNumericOrNull(obs.value)
              : null,
          targetValue: formatNumericOrNull(target?.targetValue),
          warningThreshold: formatNumericOrNull(target?.warningThreshold),
          criticalThreshold: formatNumericOrNull(target?.criticalThreshold),
          thresholdMode:
            (target?.thresholdMode as KpiThresholdMode | undefined) ??
            'ABSOLUTE',
          inclusive:
            typeof target?.inclusive === 'boolean' ? target.inclusive : true,
          statusOutcome,
          calculationOutcome,
          dataFreshness: String(obs.dataFreshness ?? 'NO_DATA'),
          calculatedAt: toIsoOrNull(obs.calculatedAt),
          evaluatedAt: toIsoOrNull(linkedStatus?.evaluatedAt),
          configVersion: String(obs.configVersion),
          isIdempotentReplay: Boolean(matchingEvt?.metadata?.isIdempotentReplay),
          semanticProvenance:
            (matchingEvt?.metadata?.semanticProvenance as
              | KpiSemanticInputProvenanceDto
              | undefined) ?? null,
          failureReason: matchingEvt?.reason ? String(matchingEvt.reason) : null,
          breaches: Array.from(uniqueBreaches.values()),
        };
      }
    );

    // Include standalone OWN-033 KPIStatus rows with observationId = NULL if not already represented
    for (const st of standaloneNullStatuses) {
      const stPeriodStart = toIsoRequired(st.periodStart);
      const stPeriodEnd = toIsoRequired(st.periodEnd);
      const alreadyPresent = observationDetails.some(
        (od) =>
          od.periodType === normalizePeriodType(st.periodType) &&
          od.periodStart === stPeriodStart &&
          od.periodEnd === stPeriodEnd
      );
      if (alreadyPresent) continue;

      const target = targetById.get(st.targetId);
      const statusOutcome = normalizeStatusCode(st.status);
      const calculationOutcome: KpiCalculationOutcomeCode =
        statusOutcome === 'STALE' ? 'STALE' : 'NO_DATA';
      const fallbackDv = rawDefVersions[0] ?? null;

      observationDetails.push({
        observationId: null,
        assignmentId: assignment.id,
        definitionId: assignment.kpiDefinitionId,
        kpiCode: def?.code ?? 'KPI_UNKNOWN',
        kpiName: def?.name ?? 'Untitled KPI',
        unit: def?.unit ?? '',
        definitionVersionId: String(fallbackDv?.id ?? ''),
        versionNo:
          typeof fallbackDv?.versionNo === 'number' ? fallbackDv.versionNo : null,
        formulaDsl: String(fallbackDv?.formulaDsl ?? ''),
        targetId: st.targetId,
        targetVersionNo:
          typeof target?.versionNo === 'number' ? target.versionNo : null,
        effectiveFrom: toIsoRequired(target?.effectiveFrom),
        effectiveTo: toIsoOrNull(target?.effectiveTo),
        periodType: normalizePeriodType(st.periodType),
        periodStart: stPeriodStart,
        periodEnd: stPeriodEnd,
        evaluatedValue: null,
        targetValue: formatNumericOrNull(target?.targetValue),
        warningThreshold: formatNumericOrNull(target?.warningThreshold),
        criticalThreshold: formatNumericOrNull(target?.criticalThreshold),
        thresholdMode:
          (target?.thresholdMode as KpiThresholdMode | undefined) ?? 'ABSOLUTE',
        inclusive:
          typeof target?.inclusive === 'boolean' ? target.inclusive : true,
        statusOutcome,
        calculationOutcome,
        dataFreshness: statusOutcome === 'STALE' ? 'STALE' : 'NO_DATA',
        calculatedAt: null,
        evaluatedAt: toIsoOrNull(st.evaluatedAt),
        configVersion: String(st.configVersion ?? ''),
        isIdempotentReplay: false,
        semanticProvenance: null,
        failureReason: null,
        breaches: [],
      });
    }

    const response: KpiAssignmentHistoryResponseDto = {
      summary,
      observations: observationDetails,
      evaluationRuns,
      tenantLifecycleState:
        (actor.tenantLifecycleState as TenantLifecycleState | undefined) ??
        'ACTIVE',
      generatedAt: new Date().toISOString(),
    };

    if (actor.tenantLifecycleState === 'SUSPENDED') {
      return maskSuspendedTenantPayload(response);
    }

    return response;
  }

  /**
   * Generates a strictly advisory AI explanation (`advisoryOnly: true`, `D-049` / `D-11`)
   * for an authorized `KPIObservation`. Blocked while tenant is `SUSPENDED` (`D-033`) or `DEACTIVATED` (`D-042`).
   * Never creates or mutates any KPI, target, status, breach, or alert record.
   */
  public async explainObservation(
    actor: ResolvedCustomerActorContext,
    observationId: string,
    correlationId?: string
  ): Promise<AiInsightResponseDto> {
    if (!actor || actor.domain !== 'CUSTOMER') {
      throw new ForbiddenException(
        'Only authenticated customer actors may request KPI explanations.'
      );
    }
    if (actor.tenantLifecycleState === 'SUSPENDED') {
      throw new ForbiddenException(
        'Advisory AI explanations are blocked while tenant is SUSPENDED (D-033).'
      );
    }
    if (actor.tenantLifecycleState === 'DEACTIVATED') {
      throw new ForbiddenException(
        'Advisory AI explanations are permanently disabled for DEACTIVATED tenants (D-042).'
      );
    }

    this.scopeService.assertCanViewKpis(actor);
    await this.verifyTenantOrganizationBinding(actor);

    if (!observationId || typeof observationId !== 'string' || observationId.trim().length === 0) {
      throw new BadRequestException('A valid observationId is required.');
    }

    const prismaAny = this.prisma as any;
    const observation =
      typeof prismaAny.kPIObservation?.findFirst === 'function'
        ? await prismaAny.kPIObservation.findFirst({
            where: { id: observationId.trim() },
            include: {
              kpiAssignmentByAssignmentId: {
                include: {
                  kpiDefinitionByKpiDefinitionId: true,
                },
              },
              kpiDefinitionVersionByDefinitionVersionId: true,
              kpiTargetByTargetId: true,
              kpiStatusByObservationId: true,
              kpiBreachByObservationId: true,
            },
          })
        : null;

    if (!observation) {
      throw new AuthHttpException(
        'SCOPE_DENIED',
        `KPI observation "${observationId}" is outside actor's authorized scope.`
      );
    }

    let assignment = observation.kpiAssignmentByAssignmentId;
    if (!assignment && typeof prismaAny.kPIAssignment?.findFirst === 'function') {
      assignment = await prismaAny.kPIAssignment.findFirst({
        where: {
          id: observation.assignmentId,
          organizationId: actor.organizationId,
        },
        include: {
          kpiDefinitionByKpiDefinitionId: true,
        },
      });
    }

    const scope = await this.scopeService.resolveActorScope(actor);
    if (
      !assignment ||
      assignment.organizationId !== actor.organizationId ||
      !this.scopeService.canViewAssignment(actor, assignment, scope)
    ) {
      throw new AuthHttpException(
        'SCOPE_DENIED',
        `KPI observation "${observationId}" is outside actor's authorized scope.`
      );
    }

    const def = assignment.kpiDefinitionByKpiDefinitionId;
    const dv = observation.kpiDefinitionVersionByDefinitionVersionId;
    const target = observation.kpiTargetByTargetId;
    const linkedStatus = observation.kpiStatusByObservationId;
    const calculationOutcome = normalizeCalculationOutcome(
      observation.calculationOutcome
    );
    const statusOutcome = normalizeStatusCode(
      linkedStatus?.status ??
        (calculationOutcome === 'STALE' ? 'STALE' : 'NO_DATA')
    );

    const breaches: any[] =
      calculationOutcome === 'SUCCESS'
        ? observation.kpiBreachByObservationId ?? []
        : [];
    const latestBreach = breaches[0] ?? null;

    const sanitizedContext: Record<string, unknown> = {
      assignmentId: assignment.id,
      kpiCode: def?.code ?? 'KPI_UNKNOWN',
      kpiName: def?.name ?? 'Untitled KPI',
      unit: def?.unit ?? '',
      formulaDsl: dv?.formulaDsl ?? '',
      definitionVersionId: observation.definitionVersionId,
      periodType: normalizePeriodType(observation.periodType),
      periodStart: toIsoRequired(observation.periodStart),
      periodEnd: toIsoRequired(observation.periodEnd),
      calculationOutcome,
      evaluatedValue:
        calculationOutcome === 'SUCCESS'
          ? formatNumericOrNull(observation.value)
          : null,
      statusOutcome,
      dataFreshness: String(observation.dataFreshness ?? 'NO_DATA'),
      targetValue: formatNumericOrNull(target?.targetValue),
      warningThreshold: formatNumericOrNull(target?.warningThreshold),
      criticalThreshold: formatNumericOrNull(target?.criticalThreshold),
      latestBreachType: latestBreach?.breachType ?? null,
    };

    const aiService = this.aiAdvisoryService ?? new AiAdvisoryService();
    return aiService.generateAuthorizedInsight(actor, {
      capability: 'KPI_EXPLANATION',
      correlationId: resolveCorrelationUuid(correlationId),
      scopedResourceIds: [observation.id, assignment.id],
      sanitizedContext,
    });
  }

  /**
   * Executes a server-authorized deterministic KPI evaluation (`Demo 09`).
   * - Strictly restricted to `SUPER_ADMIN` / `ADMIN` with `ADMINISTER` permission.
   * - Rejects caller-supplied identity/scope/formula override fields.
   * - Loads persisted M02 semantic batches from DB (`IngestionRun` / `SourceValidationRun` / `SourceValidationResult`)
   *   when present; missing inputs evaluate deterministically to `NO_DATA` without fabricating `0`.
   */
  public async triggerEvaluation(
    actor: ResolvedCustomerActorContext,
    rawBody: TriggerKpiEvaluationRequestDto & Record<string, unknown>
  ): Promise<TriggerKpiEvaluationResponseDto> {
    this.scopeService.assertCanTriggerEvaluation(actor);
    await this.verifyTenantOrganizationBinding(actor);

    if (!this.lifecycleService) {
      throw new UnprocessableEntityException(
        'KPI evaluation lifecycle service is unavailable.'
      );
    }

    if (!rawBody || typeof rawBody !== 'object') {
      throw new BadRequestException('Evaluation trigger request body is required.');
    }

    const forbiddenOverrideKeys = [
      'tenantId',
      'organizationId',
      'actorId',
      'actorUserId',
      'role',
      'scope',
      'formulaDsl',
      'formula',
      'observations',
      'semanticBatches',
    ];
    for (const key of forbiddenOverrideKeys) {
      if (key in rawBody && rawBody[key] !== undefined) {
        throw new BadRequestException(
          `Caller-supplied override field "${key}" is prohibited; actor scope, approved formula DSL, and persisted inputs are resolved server-side.`
        );
      }
    }

    const assignmentId =
      typeof rawBody.assignmentId === 'string' ? rawBody.assignmentId.trim() : '';
    if (!assignmentId) {
      throw new BadRequestException('assignmentId is required.');
    }

    if (!(KPI_PERIOD_TYPES as readonly string[]).includes(rawBody.periodType)) {
      throw new BadRequestException(
        `Invalid periodType "${String(rawBody.periodType)}".`
      );
    }

    const periodStart = new Date(rawBody.periodStart);
    const periodEnd = new Date(rawBody.periodEnd);
    if (
      Number.isNaN(periodStart.getTime()) ||
      Number.isNaN(periodEnd.getTime()) ||
      periodEnd.getTime() < periodStart.getTime()
    ) {
      throw new BadRequestException(
        'Valid ISO periodStart and periodEnd with periodEnd >= periodStart are required.'
      );
    }

    const semanticBatches = await this.loadPersistedSemanticBatchesForOrg(
      actor.organizationId,
      periodStart,
      periodEnd
    );

    let runResult;
    try {
      runResult = await this.lifecycleService.evaluateAssignment({
        assignmentId,
        periodStart,
        periodEnd,
        periodType: rawBody.periodType as KpiPeriodType,
        configVersion:
          typeof rawBody.configVersion === 'string' && rawBody.configVersion.trim()
            ? rawBody.configVersion.trim()
            : undefined,
        staleWindowDays:
          typeof rawBody.staleWindowDays === 'number'
            ? rawBody.staleWindowDays
            : undefined,
        ...(semanticBatches !== undefined
          ? { semanticBatches }
          : { observations: [] }),
        referenceNowIso: new Date().toISOString(),
        context: actor,
      });
    } catch (err: unknown) {
      if (err instanceof TenantIsolationViolationError) {
        throw new AuthHttpException('SCOPE_DENIED', err.message);
      }
      if (err instanceof ProcessingError) {
        throw new UnprocessableEntityException(err.message);
      }
      throw err;
    }

    const assignment = await this.prisma.kPIAssignment.findFirst({
      where: { id: assignmentId, organizationId: actor.organizationId },
      include: {
        kpiDefinitionByKpiDefinitionId: {
          include: { kpiDefinitionVersionByKpiDefinitionId: true },
        },
        kpiTargetByAssignmentId: true,
      },
    });
    const def = assignment?.kpiDefinitionByKpiDefinitionId;
    const dv = (def?.kpiDefinitionVersionByKpiDefinitionId ?? []).find(
      (v: any) => v.id === runResult.observation.definitionVersionId
    );
    const target = (assignment?.kpiTargetByAssignmentId ?? []).find(
      (t: any) => t.id === runResult.observation.targetId
    );

    const evaluatedValue =
      runResult.outcome === KpiCalculationOutcome.SUCCESS &&
      runResult.calculatedValue !== null
        ? formatKpiDecimal20_6(runResult.calculatedValue)
        : null;
    const semanticProvenance =
      (runResult.evaluationRun.metadata?.semanticProvenance as
        | KpiSemanticInputProvenanceDto
        | undefined) ?? null;
    const failureReason = runResult.evaluationRun.metadata?.reason
      ? String(runResult.evaluationRun.metadata.reason)
      : null;

    const breach = runResult.breachResult.breach;
    const breaches: KpiBreachSummaryDto[] = breach
      ? [
          {
            id: breach.id,
            breachType: normalizeBreachSeverity(breach.breachType),
            detectedAt: toIsoRequired(breach.detectedAt),
            configVersion: breach.configVersion,
          },
        ]
      : [];

    const runSummary: KpiEvaluationRunSummaryDto = {
      runId: runResult.evaluationRun.id,
      assignmentId: runResult.evaluationRun.assignmentId,
      definitionVersionId: runResult.evaluationRun.definitionVersionId,
      versionNo: typeof dv?.versionNo === 'number' ? dv.versionNo : null,
      formulaDsl: runResult.evaluationRun.formulaUsed,
      targetId: runResult.evaluationRun.targetId,
      targetVersionNo:
        typeof target?.versionNo === 'number' ? target.versionNo : null,
      effectiveFrom: toIsoOrNull(target?.effectiveFrom),
      effectiveTo: toIsoOrNull(target?.effectiveTo),
      periodType: normalizePeriodType(runResult.observation.periodType),
      periodStart: runResult.observation.periodStart.toISOString(),
      periodEnd: runResult.observation.periodEnd.toISOString(),
      evaluatedValue,
      statusOutcome: normalizeStatusCode(runResult.statusCode),
      calculationOutcome: normalizeCalculationOutcome(runResult.outcome),
      durationMs: runResult.evaluationRun.durationMs,
      timestamp: runResult.evaluationRun.timestamp.toISOString(),
      isIdempotentReplay: Boolean(runResult.isIdempotentReplay),
      semanticProvenance,
      failureReason,
    };

    const observationDetail: KpiObservationDetailDto = {
      observationId: runResult.observation.id,
      assignmentId: runResult.observation.assignmentId,
      definitionId: assignment?.kpiDefinitionId ?? '',
      kpiCode: def?.code ?? 'KPI_UNKNOWN',
      kpiName: def?.name ?? 'Untitled KPI',
      unit: def?.unit ?? '',
      definitionVersionId: runResult.observation.definitionVersionId,
      versionNo: typeof dv?.versionNo === 'number' ? dv.versionNo : null,
      formulaDsl: runResult.evaluationRun.formulaUsed,
      targetId: runResult.observation.targetId,
      targetVersionNo:
        typeof target?.versionNo === 'number' ? target.versionNo : null,
      effectiveFrom: toIsoRequired(target?.effectiveFrom),
      effectiveTo: toIsoOrNull(target?.effectiveTo),
      periodType: normalizePeriodType(runResult.observation.periodType),
      periodStart: runResult.observation.periodStart.toISOString(),
      periodEnd: runResult.observation.periodEnd.toISOString(),
      evaluatedValue,
      targetValue: formatNumericOrNull(target?.targetValue),
      warningThreshold: formatNumericOrNull(target?.warningThreshold),
      criticalThreshold: formatNumericOrNull(target?.criticalThreshold),
      thresholdMode:
        (target?.thresholdMode as KpiThresholdMode | undefined) ?? 'ABSOLUTE',
      inclusive: typeof target?.inclusive === 'boolean' ? target.inclusive : true,
      statusOutcome: normalizeStatusCode(runResult.statusCode),
      calculationOutcome: normalizeCalculationOutcome(runResult.outcome),
      dataFreshness: runResult.observation.dataFreshness,
      calculatedAt: toIsoOrNull(runResult.observation.calculatedAt),
      evaluatedAt: toIsoOrNull(runResult.status.evaluatedAt),
      configVersion: runResult.observation.configVersion,
      isIdempotentReplay: Boolean(runResult.isIdempotentReplay),
      semanticProvenance,
      failureReason,
      breaches,
    };

    return {
      run: runSummary,
      observation: observationDetail,
      breachCreated: runResult.breachResult.action === 'CREATED',
      breachId: breach?.id ?? null,
    };
  }

  /**
   * Resolves persisted M02 D-05 semantic variable batches scoped strictly to `organizationId`
   * from `IngestionRun -> SourceValidationRun -> SourceValidationResult`.
   */
  private async loadPersistedSemanticBatchesForOrg(
    organizationId: string,
    _periodStart: Date,
    _periodEnd: Date
  ): Promise<SemanticVariableValueBatch[] | undefined> {
    const prismaAny = this.prisma as any;
    if (typeof prismaAny.ingestionRun?.findMany !== 'function') {
      return undefined;
    }

    const runs =
      (await prismaAny.ingestionRun.findMany({
        where: {
          status: 'COMPLETED',
          dataSourceByDataSourceId: {
            organizationId,
          },
        },
        include: {
          dataSourceByDataSourceId: true,
          sourceValidationRunByIngestionRunId: {
            include: {
              sourceValidationResultByValidationRunId: true,
            },
          },
        },
      })) ?? [];

    const batches: SemanticVariableValueBatch[] = [];
    for (const run of runs) {
      for (const valRun of run.sourceValidationRunByIngestionRunId ?? []) {
        for (const result of valRun.sourceValidationResultByValidationRunId ?? []) {
          const maybeBatches = result?.details?.semanticBatches;
          if (Array.isArray(maybeBatches)) {
            for (const b of maybeBatches) {
              if (b && b.organizationId === organizationId) {
                batches.push(b as SemanticVariableValueBatch);
              }
            }
          }
        }
      }
    }

    return batches.length > 0 ? batches : undefined;
  }
}
