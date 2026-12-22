import { ForbiddenException, Injectable, Optional } from '@nestjs/common';
import {
  KpiDashboardRoleScope,
  ResolvedCustomerActorContext,
} from '@nuweraa/shared';
import { ActorContextService } from '../auth/actor-context.service';
import { AuthHttpException } from '../auth/auth.exception';
import { PrismaService } from '../prisma/prisma.service';
import { KpiTargetType } from './kpi.types';

export interface ScopedKpiAssignmentPartition {
  readonly roleScope: KpiDashboardRoleScope;
  readonly teamSummaryAssignments: readonly any[];
  readonly myPerformanceAssignments: readonly any[];
}

export interface KpiActorScopeResolution {
  readonly roleScope: KpiDashboardRoleScope;
  readonly activeTeamMemberIds: ReadonlySet<string>;
  readonly activeTeamLeaderIds: ReadonlySet<string>;
}

/**
 * Server-side KPI role, scope, and permission resolver (`Demo 09` & `Demo 10`, `NUW-D-017`).
 *
 * All scope decisions are derived strictly from the authenticated `ResolvedCustomerActorContext`
 * and database membership records — never from client-supplied tenant, role, or team identifiers.
 */
@Injectable()
export class KpiScopeService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly actorContext?: ActorContextService
  ) {}

  public getRoleDashboardScope(
    role: ResolvedCustomerActorContext['role']
  ): KpiDashboardRoleScope {
    switch (role) {
      case 'SUPER_ADMIN':
        return 'ORG';
      case 'ADMIN':
        return 'ORG_UNIT';
      case 'TEAM_LEADER':
        return 'TEAM';
      case 'MEMBER':
      default:
        return 'SELF';
    }
  }

  /**
   * Verifies authenticated customer actor eligibility and `VIEW` permission for KPI reads.
   */
  public assertCanViewKpis(actor: ResolvedCustomerActorContext): void {
    if (
      !actor ||
      actor.domain !== 'CUSTOMER' ||
      !actor.actorId ||
      !actor.tenantId ||
      !actor.organizationId
    ) {
      throw new ForbiddenException(
        'Authenticated customer actor context is required for KPI access.'
      );
    }

    if (
      actor.tenantLifecycleState === 'DEACTIVATED' ||
      actor.tenantLifecycleState === 'PENDING' ||
      actor.tenantLifecycleState === 'PROVISIONING'
    ) {
      throw new ForbiddenException(
        `Tenant lifecycle state "${actor.tenantLifecycleState}" cannot access KPI data.`
      );
    }

    if (!Array.isArray(actor.permissionCodes) || !actor.permissionCodes.includes('VIEW')) {
      throw new ForbiddenException(
        `Customer actor "${actor.actorId}" lacks VIEW permission for KPI access.`
      );
    }
  }

  /**
   * Enforces Demo 09 & Blueprint 03 evaluation-trigger restriction (`TL-F-107..119`):
   * Only `SUPER_ADMIN` or `ADMIN` with explicit `ADMINISTER` permission may trigger evaluations;
   * `TEAM_LEADER` and `MEMBER` are strictly forbidden.
   */
  public assertCanTriggerEvaluation(actor: ResolvedCustomerActorContext): void {
    if (
      !actor ||
      actor.domain !== 'CUSTOMER' ||
      !actor.actorId ||
      !actor.tenantId ||
      !actor.organizationId
    ) {
      throw new ForbiddenException(
        'Authenticated customer actor context is required to trigger KPI evaluation.'
      );
    }

    if (actor.tenantLifecycleState === 'SUSPENDED') {
      throw new ForbiddenException(
        'KPI evaluation mutations are blocked while tenant is SUSPENDED (D-033).'
      );
    }

    if (actor.tenantLifecycleState === 'DEACTIVATED') {
      throw new ForbiddenException(
        'KPI evaluation is permanently closed for DEACTIVATED tenants (D-042).'
      );
    }

    if (actor.role !== 'SUPER_ADMIN' && actor.role !== 'ADMIN') {
      throw new ForbiddenException(
        `Role "${actor.role}" is not permitted to trigger deterministic KPI evaluations (TL-F-110/TL-F-116).`
      );
    }

    if (
      !Array.isArray(actor.permissionCodes) ||
      !actor.permissionCodes.includes('ADMINISTER')
    ) {
      throw new ForbiddenException(
        `Customer actor "${actor.actorId}" lacks ADMINISTER permission required to trigger KPI evaluations.`
      );
    }
  }

  /**
   * Enforces server-derived Team scope (`403 SCOPE_DENIED` on cross-team IDOR).
   */
  public assertTeamScope(
    actor: ResolvedCustomerActorContext,
    teamId: string
  ): void {
    if (!actor || actor.domain !== 'CUSTOMER' || !teamId || typeof teamId !== 'string') {
      throw new AuthHttpException(
        'SCOPE_DENIED',
        'Target Team is outside actor\'s authorized team scope.'
      );
    }

    if (this.actorContext) {
      this.actorContext.assertCustomerTeamScope(actor, teamId);
      return;
    }

    const allowedSet = new Set(actor.teamScopeIds ?? []);
    if (!allowedSet.has(teamId)) {
      throw new AuthHttpException(
        'SCOPE_DENIED',
        'Target Team is outside actor\'s authorized team scope.'
      );
    }
  }

  /**
   * Resolves active Member and Team Leader user IDs belonging to the actor's authorized Teams.
   * Uses safe optional delegate checks so it works both against M01's 81-model `PrismaService`
   * and isolated unit-test mocks.
   */
  public async resolveActorScope(
    actor: ResolvedCustomerActorContext,
    targetTeamIdsOverride?: readonly string[]
  ): Promise<KpiActorScopeResolution> {
    const now = Date.now();
    const roleScope = this.getRoleDashboardScope(actor.role);
    const scopedTeamIds = Array.from(
      new Set(targetTeamIdsOverride ?? actor.teamScopeIds ?? [])
    ).filter(Boolean);

    const activeTeamMemberIds = new Set<string>();
    const activeTeamLeaderIds = new Set<string>();

    if (scopedTeamIds.length === 0) {
      return {
        roleScope,
        activeTeamMemberIds,
        activeTeamLeaderIds,
      };
    }

    const prismaAny = this.prisma as any;

    // Optional defense-in-depth verification when `team` delegate exists
    let validOrgTeamIds = new Set<string>(scopedTeamIds);
    if (typeof prismaAny.team?.findMany === 'function') {
      const orgTeams = await prismaAny.team.findMany({
        where: {
          id: { in: scopedTeamIds },
          organizationId: actor.organizationId,
        },
      });
      if (Array.isArray(orgTeams) && orgTeams.length > 0) {
        validOrgTeamIds = new Set(
          orgTeams
            .filter(
              (t: any) =>
                t.organizationId === actor.organizationId &&
                t.status !== 'DEACTIVATED' &&
                t.status !== 'INACTIVE'
            )
            .map((t: any) => String(t.id))
        );
      }
    }

    const effectiveTeamIds = scopedTeamIds.filter((id) => validOrgTeamIds.has(id));
    if (effectiveTeamIds.length === 0) {
      return {
        roleScope,
        activeTeamMemberIds,
        activeTeamLeaderIds,
      };
    }

    if (typeof prismaAny.teamMembership?.findMany === 'function') {
      const memberships = await prismaAny.teamMembership.findMany({
        where: {
          teamId: { in: effectiveTeamIds },
          status: 'ACTIVE',
        },
      });

      for (const m of memberships ?? []) {
        if (m.status && m.status !== 'ACTIVE') continue;
        if (!effectiveTeamIds.includes(String(m.teamId))) continue;
        const start = m.startAt ? new Date(m.startAt).getTime() : null;
        const end = m.endAt ? new Date(m.endAt).getTime() : null;
        if (start !== null && !Number.isNaN(start) && start > now) continue;
        if (end !== null && !Number.isNaN(end) && end <= now) continue;
        if (m.memberUserId) {
          activeTeamMemberIds.add(String(m.memberUserId));
        }
      }
    }

    if (
      actor.role === 'ADMIN' &&
      typeof prismaAny.teamLeaderAssignment?.findMany === 'function'
    ) {
      const leaderAssignments = await prismaAny.teamLeaderAssignment.findMany({
        where: {
          teamId: { in: effectiveTeamIds },
          status: 'ACTIVE',
        },
      });

      for (const la of leaderAssignments ?? []) {
        if (la.status && la.status !== 'ACTIVE') continue;
        if (!effectiveTeamIds.includes(String(la.teamId))) continue;
        const start = la.startAt ? new Date(la.startAt).getTime() : null;
        const end = la.endAt ? new Date(la.endAt).getTime() : null;
        if (start !== null && !Number.isNaN(start) && start > now) continue;
        if (end !== null && !Number.isNaN(end) && end <= now) continue;
        if (la.teamLeaderUserId) {
          activeTeamLeaderIds.add(String(la.teamLeaderUserId));
        }
      }
    }

    return {
      roleScope,
      activeTeamMemberIds,
      activeTeamLeaderIds,
    };
  }

  /**
   * Builds a role- and scope-restricted Prisma `where` clause for `KPIAssignment` queries
   * so the database query itself never returns cross-tenant or out-of-scope rows (`DEMO_10`).
   */
  public buildPrismaAssignmentWhere(
    actor: ResolvedCustomerActorContext,
    scope: KpiActorScopeResolution
  ): Record<string, any> {
    const baseWhere: Record<string, any> = {
      organizationId: actor.organizationId,
      status: 'ACTIVE',
    };

    switch (actor.role) {
      case 'SUPER_ADMIN':
        return baseWhere;

      case 'ADMIN': {
        const orClauses: Record<string, any>[] = [];
        if (actor.organizationUnitScopeIds.length > 0) {
          orClauses.push({
            targetType: KpiTargetType.ORG_UNIT,
            targetOrganizationUnitId: { in: [...actor.organizationUnitScopeIds] },
          });
        }
        if (actor.teamScopeIds.length > 0) {
          orClauses.push({
            targetType: KpiTargetType.TEAM,
            targetTeamId: { in: [...actor.teamScopeIds] },
          });
        }
        if (scope.activeTeamMemberIds.size > 0) {
          orClauses.push({
            targetType: KpiTargetType.MEMBER,
            targetMemberUserId: { in: Array.from(scope.activeTeamMemberIds) },
          });
        }
        if (scope.activeTeamLeaderIds.size > 0) {
          orClauses.push({
            targetType: KpiTargetType.TEAM_LEADER,
            targetTeamLeaderUserId: { in: Array.from(scope.activeTeamLeaderIds) },
          });
        }
        orClauses.push({
          targetType: KpiTargetType.MEMBER,
          targetMemberUserId: actor.actorId,
        });
        orClauses.push({
          targetType: KpiTargetType.TEAM_LEADER,
          targetTeamLeaderUserId: actor.actorId,
        });

        return {
          ...baseWhere,
          targetType: { not: KpiTargetType.ORGANIZATION },
          OR: orClauses,
        };
      }

      case 'TEAM_LEADER': {
        const orClauses: Record<string, any>[] = [
          {
            targetType: KpiTargetType.TEAM_LEADER,
            targetTeamLeaderUserId: actor.actorId,
          },
        ];
        if (actor.teamScopeIds.length > 0) {
          orClauses.push({
            targetType: KpiTargetType.TEAM,
            targetTeamId: { in: [...actor.teamScopeIds] },
          });
        }
        if (scope.activeTeamMemberIds.size > 0) {
          orClauses.push({
            targetType: KpiTargetType.MEMBER,
            targetMemberUserId: { in: Array.from(scope.activeTeamMemberIds) },
          });
        }
        return {
          ...baseWhere,
          OR: orClauses,
        };
      }

      case 'MEMBER':
      default: {
        const orClauses: Record<string, any>[] = [
          {
            targetType: KpiTargetType.MEMBER,
            targetMemberUserId: actor.actorId,
          },
        ];
        if (actor.teamScopeIds.length > 0) {
          orClauses.push({
            targetType: KpiTargetType.TEAM,
            targetTeamId: { in: [...actor.teamScopeIds] },
          });
        }
        return {
          ...baseWhere,
          OR: orClauses,
        };
      }
    }
  }

  public isPersonalAssignmentForActor(
    actor: ResolvedCustomerActorContext,
    assignment: any
  ): boolean {
    if (!assignment || assignment.organizationId !== actor.organizationId) {
      return false;
    }
    if (actor.role === 'TEAM_LEADER') {
      // NUW-D-017 / TL-UI-021: strictly own TEAM_LEADER assignment, never Team KPI rollup
      return (
        assignment.targetType === KpiTargetType.TEAM_LEADER &&
        assignment.targetTeamLeaderUserId === actor.actorId
      );
    }
    if (actor.role === 'MEMBER') {
      return (
        assignment.targetType === KpiTargetType.MEMBER &&
        assignment.targetMemberUserId === actor.actorId
      );
    }
    return (
      (assignment.targetType === KpiTargetType.MEMBER &&
        assignment.targetMemberUserId === actor.actorId) ||
      (assignment.targetType === KpiTargetType.TEAM_LEADER &&
        assignment.targetTeamLeaderUserId === actor.actorId)
    );
  }

  public isTeamSummaryAssignmentInScope(
    actor: ResolvedCustomerActorContext,
    assignment: any,
    scope: KpiActorScopeResolution
  ): boolean {
    if (!assignment || assignment.organizationId !== actor.organizationId) {
      return false;
    }

    const ouSet = new Set(actor.organizationUnitScopeIds ?? []);
    const teamSet = new Set(actor.teamScopeIds ?? []);

    switch (actor.role) {
      case 'SUPER_ADMIN':
        // SUPER_ADMIN org summary excludes only own direct personal KPI if shown in My Performance?
        // Actually in ORG summary SUPER_ADMIN oversees org/OU/Team/personal governance assignments,
        // while personal assignments directly owned by actor also appear in myPerformanceItems.
        return !this.isPersonalAssignmentForActor(actor, assignment);

      case 'ADMIN': {
        if (assignment.targetType === KpiTargetType.ORGANIZATION) {
          return false;
        }
        if (this.isPersonalAssignmentForActor(actor, assignment)) {
          return false;
        }
        if (
          assignment.targetType === KpiTargetType.ORG_UNIT &&
          assignment.targetOrganizationUnitId
        ) {
          return ouSet.has(String(assignment.targetOrganizationUnitId));
        }
        if (
          assignment.targetType === KpiTargetType.TEAM &&
          assignment.targetTeamId
        ) {
          return teamSet.has(String(assignment.targetTeamId));
        }
        if (
          assignment.targetType === KpiTargetType.MEMBER &&
          assignment.targetMemberUserId
        ) {
          return scope.activeTeamMemberIds.has(String(assignment.targetMemberUserId));
        }
        if (
          assignment.targetType === KpiTargetType.TEAM_LEADER &&
          assignment.targetTeamLeaderUserId
        ) {
          return scope.activeTeamLeaderIds.has(
            String(assignment.targetTeamLeaderUserId)
          );
        }
        return false;
      }

      case 'TEAM_LEADER': {
        // NUW-D-017: Personal TEAM_LEADER KPIs NEVER leak into Team Performance summary
        if (assignment.targetType === KpiTargetType.TEAM_LEADER) {
          return false;
        }
        if (
          assignment.targetType === KpiTargetType.TEAM &&
          assignment.targetTeamId
        ) {
          return teamSet.has(String(assignment.targetTeamId));
        }
        if (
          assignment.targetType === KpiTargetType.MEMBER &&
          assignment.targetMemberUserId
        ) {
          return scope.activeTeamMemberIds.has(String(assignment.targetMemberUserId));
        }
        return false;
      }

      case 'MEMBER':
      default:
        return (
          assignment.targetType === KpiTargetType.TEAM &&
          Boolean(assignment.targetTeamId) &&
          teamSet.has(String(assignment.targetTeamId))
        );
    }
  }

  public canViewAssignment(
    actor: ResolvedCustomerActorContext,
    assignment: any,
    scope: KpiActorScopeResolution
  ): boolean {
    return (
      this.isPersonalAssignmentForActor(actor, assignment) ||
      this.isTeamSummaryAssignmentInScope(actor, assignment, scope)
    );
  }

  public partitionDashboardAssignments(
    actor: ResolvedCustomerActorContext,
    assignments: readonly any[],
    scope: KpiActorScopeResolution
  ): ScopedKpiAssignmentPartition {
    const teamSummaryAssignments: any[] = [];
    const myPerformanceAssignments: any[] = [];

    for (const assignment of assignments) {
      if (!assignment || assignment.organizationId !== actor.organizationId) {
        continue;
      }
      if (this.isPersonalAssignmentForActor(actor, assignment)) {
        myPerformanceAssignments.push(assignment);
      } else if (this.isTeamSummaryAssignmentInScope(actor, assignment, scope)) {
        teamSummaryAssignments.push(assignment);
      }
    }

    return {
      roleScope: scope.roleScope,
      teamSummaryAssignments,
      myPerformanceAssignments,
    };
  }
}
