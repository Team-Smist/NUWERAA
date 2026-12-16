import { Injectable } from "@nestjs/common";
import {
  CustomerRole,
  getDefaultPermissionsForCustomerRole,
  getDefaultPermissionsForPlatformRole,
  PermissionCode,
  PlatformRole,
  resolveDescendantOrganizationUnitIds,
  ResolvedCustomerActorContext,
  ResolvedPlatformActorContext,
  TenantLifecycleState,
} from "@nuweraa/shared";
import { PrismaService } from "../prisma/prisma.service";
import { AuthHttpException } from "./auth.exception";
import { hashOpaqueToken, inspectOpaqueTokenDomain } from "./crypto.util";

const CUSTOMER_ROLE_PRECEDENCE: Readonly<Record<CustomerRole, number>> = {
  SUPER_ADMIN: 4,
  ADMIN: 3,
  TEAM_LEADER: 2,
  MEMBER: 1,
};

const PLATFORM_ROLE_PRECEDENCE: Readonly<Record<PlatformRole, number>> = {
  PLATFORM_SUPER_ADMIN: 3,
  SUPPORT_AGENT: 2,
  OPERATIONS_AGENT: 1,
};

export interface ResolvedCustomerSessionEnvelope {
  readonly actor: ResolvedCustomerActorContext;
  readonly sessionId: string;
  readonly sessionExpiresAt: string;
}

export interface ResolvedPlatformSessionEnvelope {
  readonly actor: ResolvedPlatformActorContext;
  readonly sessionId: string;
  readonly sessionExpiresAt: string;
}

@Injectable()
export class ActorContextService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Resolves a trusted server-derived `ResolvedCustomerActorContext` strictly from
   * PostgreSQL (`CustomerAuthSession -> User -> Organization -> Tenant`, active
   * `RoleAssignment`, `RoleAssignmentScope`, active `AdminCoverageAssignment`,
   * recursive descendant `OrganizationUnit`s, `TeamLeaderAssignment`, and primary
   * `TeamMembership`). Never trusts caller-supplied tenantId, role, or scope (`D-032`, `D-043`).
   */
  public async resolveCustomerSession(
    rawSessionToken: string,
    options: { readonly now?: Date; readonly traceId?: string; readonly touchLastSeen?: boolean } = {},
  ): Promise<ResolvedCustomerSessionEnvelope> {
    const now = options.now ?? new Date();
    const traceId = options.traceId;

    if (!rawSessionToken || typeof rawSessionToken !== "string") {
      throw new AuthHttpException(
        "AUTH_REQUIRED",
        "Customer authentication session is required.",
        { traceId },
      );
    }

    const detectedDomain = inspectOpaqueTokenDomain(rawSessionToken);
    if (detectedDomain === "PLATFORM") {
      throw new AuthHttpException(
        "IDENTITY_DOMAIN_MISMATCH",
        "Platform operator credentials cannot access customer resources.",
        { traceId },
      );
    }

    const sessionTokenHash = hashOpaqueToken(rawSessionToken);
    const session = await this.prisma.customerAuthSession.findUnique({
      where: { sessionTokenHash },
    });

    if (!session) {
      const opposite = await this.prisma.platformAuthSession.findUnique({
        where: { sessionTokenHash },
      });
      if (opposite) {
        throw new AuthHttpException(
          "IDENTITY_DOMAIN_MISMATCH",
          "Platform operator session cannot access customer endpoints.",
          { traceId },
        );
      }
      throw new AuthHttpException(
        "AUTH_REQUIRED",
        "Invalid customer authentication session.",
        { traceId },
      );
    }

    if (session.revokedAt !== null && session.revokedAt !== undefined) {
      throw new AuthHttpException(
        "SESSION_REVOKED",
        "Customer session has been revoked.",
        { traceId },
      );
    }

    const expiresAt = new Date(session.expiresAt);
    if (expiresAt.getTime() <= now.getTime()) {
      throw new AuthHttpException(
        "SESSION_EXPIRED",
        "Customer session has expired.",
        { traceId },
      );
    }

    if (!session.mfaVerifiedAt) {
      throw new AuthHttpException(
        "MFA_CHALLENGE_REQUIRED",
        "Mandatory second-factor verification is incomplete for this session.",
        { traceId },
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { id: session.userId },
    });

    if (!user) {
      throw new AuthHttpException(
        "AUTH_REQUIRED",
        "Customer account no longer exists.",
        { traceId },
      );
    }

    if (
      user.deactivatedAt !== null ||
      user.accountStatus === "DEACTIVATED"
    ) {
      throw new AuthHttpException(
        "ACCOUNT_DEACTIVATED",
        "Customer account is deactivated.",
        { traceId },
      );
    }

    if (user.accountStatus === "LOCKED") {
      throw new AuthHttpException(
        "ACCOUNT_LOCKED",
        "Customer account is locked.",
        { traceId },
      );
    }

    if (user.mfaStatus !== "VERIFIED" || user.accountStatus !== "ACTIVE") {
      throw new AuthHttpException(
        "MFA_ENROLLMENT_REQUIRED",
        "Customer account must complete mandatory TOTP MFA verification.",
        { traceId },
      );
    }

    const organization = await this.prisma.organization.findUnique({
      where: { id: user.organizationId },
    });
    if (!organization) {
      throw new AuthHttpException(
        "PERMISSION_DENIED",
        "Customer organization context could not be resolved.",
        { traceId },
      );
    }

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: organization.tenantId },
    });
    if (!tenant) {
      throw new AuthHttpException(
        "PERMISSION_DENIED",
        "Customer tenant context could not be resolved.",
        { traceId },
      );
    }

    const allRoleAssignments = await this.prisma.roleAssignment.findMany({
      where: { userId: user.id },
    });
    const activeAssignments = allRoleAssignments.filter((ra: any) => {
      if (ra.status !== "ACTIVE") return false;
      const from = new Date(ra.effectiveFrom).getTime();
      const to = ra.effectiveTo ? new Date(ra.effectiveTo).getTime() : null;
      return from <= now.getTime() && (to === null || to > now.getTime());
    });

    if (activeAssignments.length === 0) {
      throw new AuthHttpException(
        "PERMISSION_DENIED",
        "Customer user has no active role assignment.",
        { traceId },
      );
    }

    let primaryRole: CustomerRole = activeAssignments[0].role as CustomerRole;
    const permissionSet = new Set<PermissionCode>();

    for (const assignment of activeAssignments) {
      const candidateRole = assignment.role as CustomerRole;
      if (
        CUSTOMER_ROLE_PRECEDENCE[candidateRole] >
        CUSTOMER_ROLE_PRECEDENCE[primaryRole]
      ) {
        primaryRole = candidateRole;
      }
      for (const perm of getDefaultPermissionsForCustomerRole(candidateRole)) {
        permissionSet.add(perm);
      }
    }

    const allOrgUnitsRaw = await this.prisma.organizationUnit.findMany({
      where: { organizationId: organization.id },
    });
    const activeOrgUnits = allOrgUnitsRaw.filter(
      (ou: any) => ou.status !== "DEACTIVATED" && ou.status !== "INACTIVE",
    );

    const allTeamsRaw = await this.prisma.team.findMany({
      where: { organizationId: organization.id },
    });
    const activeTeams = allTeamsRaw.filter(
      (team: any) =>
        team.status !== "DEACTIVATED" && team.status !== "INACTIVE",
    );

    let organizationUnitScopeIds: string[] = [];
    let teamScopeIds: string[] = [];

    if (primaryRole === "SUPER_ADMIN") {
      organizationUnitScopeIds = activeOrgUnits.map((ou: any) => ou.id as string);
      teamScopeIds = activeTeams.map((t: any) => t.id as string);
    } else if (primaryRole === "ADMIN") {
      const activeAssignmentIds = activeAssignments.map((ra: any) => ra.id as string);
      const roleScopes = await this.prisma.roleAssignmentScope.findMany({
        where: { roleAssignmentId: { in: activeAssignmentIds } },
      });
      const assignedRootUnitIds = new Set<string>(
        roleScopes.map((s: any) => s.organizationUnitId as string),
      );

      // Active AdminCoverageAssignment grants temporary delegated OU scope & bounded permissions
      const coverageRows = await this.prisma.adminCoverageAssignment.findMany({
        where: {
          organizationId: organization.id,
          coveringAdminRoleAssignmentId: { in: activeAssignmentIds },
        },
      });
      const activeCoverageIds = coverageRows
        .filter((c: any) => {
          if (c.status !== "ACTIVE" || c.revokedAt !== null) return false;
          const startsAt = new Date(c.startsAt).getTime();
          const endsAt = new Date(c.endsAt).getTime();
          return startsAt <= now.getTime() && endsAt > now.getTime();
        })
        .map((c: any) => c.id as string);

      if (activeCoverageIds.length > 0) {
        const coverageScopes = await this.prisma.adminCoverageScope.findMany({
          where: { coverageAssignmentId: { in: activeCoverageIds } },
        });
        for (const cs of coverageScopes) {
          assignedRootUnitIds.add(cs.organizationUnitId as string);
        }
        const coveragePerms =
          await this.prisma.adminCoveragePermission.findMany({
            where: { coverageAssignmentId: { in: activeCoverageIds } },
          });
        const adminCeiling = new Set(
          getDefaultPermissionsForCustomerRole("ADMIN"),
        );
        for (const cp of coveragePerms) {
          const code = cp.permissionCode as PermissionCode;
          if (adminCeiling.has(code)) {
            permissionSet.add(code);
          }
        }
      }

      const validOrgUnitIdSet = new Set(
        activeOrgUnits.map((ou: any) => ou.id as string),
      );
      const sameOrgRootIds = Array.from(assignedRootUnitIds).filter((id) =>
        validOrgUnitIdSet.has(id),
      );

      organizationUnitScopeIds = resolveDescendantOrganizationUnitIds(
        sameOrgRootIds,
        activeOrgUnits.map((ou: any) => ({
          id: ou.id as string,
          parentOrganizationUnitId: (ou.parentUnitId as string | null) ?? null,
        })),
      );

      const scopedOuSet = new Set(organizationUnitScopeIds);
      teamScopeIds = activeTeams
        .filter((team: any) => scopedOuSet.has(team.organizationUnitId as string))
        .map((team: any) => team.id as string);
    } else if (primaryRole === "TEAM_LEADER") {
      const leaderAssignments =
        await this.prisma.teamLeaderAssignment.findMany({
          where: { teamLeaderUserId: user.id },
        });
      const activeTeamById = new Map<string, any>(
        activeTeams.map((t: any) => [t.id as string, t]),
      );
      const activeLeaderTeams = leaderAssignments
        .filter((la: any) => {
          if (la.status !== "ACTIVE") return false;
          const start = new Date(la.startAt).getTime();
          const end = la.endAt ? new Date(la.endAt).getTime() : null;
          return (
            start <= now.getTime() &&
            (end === null || end > now.getTime()) &&
            activeTeamById.has(la.teamId as string)
          );
        })
        .sort(
          (a: any, b: any) =>
            new Date(b.startAt).getTime() - new Date(a.startAt).getTime(),
        );

      // D-05: at most one active TeamLeaderAssignment team scope
      if (activeLeaderTeams.length > 0) {
        const primaryTeamId = activeLeaderTeams[0].teamId as string;
        teamScopeIds = [primaryTeamId];
        const teamRecord = activeTeamById.get(primaryTeamId);
        if (teamRecord?.organizationUnitId) {
          organizationUnitScopeIds = [teamRecord.organizationUnitId as string];
        }
      }
    } else {
      // MEMBER: active primary TeamMembership (D-05, D-043)
      const memberships = await this.prisma.teamMembership.findMany({
        where: { memberUserId: user.id },
      });
      const activeTeamById = new Map<string, any>(
        activeTeams.map((t: any) => [t.id as string, t]),
      );
      const activePrimary = memberships
        .filter((tm: any) => {
          if (tm.status !== "ACTIVE" || tm.isPrimary !== true) return false;
          const start = new Date(tm.startAt).getTime();
          const end = tm.endAt ? new Date(tm.endAt).getTime() : null;
          return (
            start <= now.getTime() &&
            (end === null || end > now.getTime()) &&
            activeTeamById.has(tm.teamId as string)
          );
        })
        .sort(
          (a: any, b: any) =>
            new Date(b.startAt).getTime() - new Date(a.startAt).getTime(),
        );

      if (activePrimary.length > 0) {
        const primaryTeamId = activePrimary[0].teamId as string;
        teamScopeIds = [primaryTeamId];
        const teamRecord = activeTeamById.get(primaryTeamId);
        if (teamRecord?.organizationUnitId) {
          organizationUnitScopeIds = [teamRecord.organizationUnitId as string];
        }
      }
    }

    if (options.touchLastSeen !== false) {
      await this.prisma.customerAuthSession.update({
        where: { id: session.id },
        data: { lastSeenAt: now },
      });
    }

    const actor: ResolvedCustomerActorContext = Object.freeze({
      domain: "CUSTOMER" as const,
      actorId: user.id as string,
      tenantId: tenant.id as string,
      organizationId: organization.id as string,
      role: primaryRole,
      permissionCodes: Object.freeze(Array.from(permissionSet)),
      organizationUnitScopeIds: Object.freeze(organizationUnitScopeIds),
      teamScopeIds: Object.freeze(teamScopeIds),
      sessionId: session.id as string,
      mfaVerified: true,
      tenantLifecycleState: tenant.lifecycleState as TenantLifecycleState,
    });

    return {
      actor,
      sessionId: session.id as string,
      sessionExpiresAt: expiresAt.toISOString(),
    };
  }

  /**
   * Resolves a trusted server-derived `ResolvedPlatformActorContext` strictly from
   * PostgreSQL (`PlatformAuthSession -> PlatformOperator -> PlatformRoleAssignment -> PlatformRoleAssignmentScope`).
   * Never trusts caller-supplied role, scopeType, or tenantScopeIds (`D-034`).
   */
  public async resolvePlatformSession(
    rawSessionToken: string,
    options: { readonly now?: Date; readonly traceId?: string; readonly touchLastSeen?: boolean } = {},
  ): Promise<ResolvedPlatformSessionEnvelope> {
    const now = options.now ?? new Date();
    const traceId = options.traceId;

    if (!rawSessionToken || typeof rawSessionToken !== "string") {
      throw new AuthHttpException(
        "AUTH_REQUIRED",
        "Platform operator authentication session is required.",
        { traceId },
      );
    }

    const detectedDomain = inspectOpaqueTokenDomain(rawSessionToken);
    if (detectedDomain === "CUSTOMER") {
      throw new AuthHttpException(
        "IDENTITY_DOMAIN_MISMATCH",
        "Customer credentials cannot access platform operator endpoints.",
        { traceId },
      );
    }

    const sessionTokenHash = hashOpaqueToken(rawSessionToken);
    const session = await this.prisma.platformAuthSession.findUnique({
      where: { sessionTokenHash },
    });

    if (!session) {
      const opposite = await this.prisma.customerAuthSession.findUnique({
        where: { sessionTokenHash },
      });
      if (opposite) {
        throw new AuthHttpException(
          "IDENTITY_DOMAIN_MISMATCH",
          "Customer session cannot access platform operator endpoints.",
          { traceId },
        );
      }
      throw new AuthHttpException(
        "AUTH_REQUIRED",
        "Invalid platform operator authentication session.",
        { traceId },
      );
    }

    if (session.revokedAt !== null && session.revokedAt !== undefined) {
      throw new AuthHttpException(
        "SESSION_REVOKED",
        "Platform operator session has been revoked.",
        { traceId },
      );
    }

    const expiresAt = new Date(session.expiresAt);
    if (expiresAt.getTime() <= now.getTime()) {
      throw new AuthHttpException(
        "SESSION_EXPIRED",
        "Platform operator session has expired.",
        { traceId },
      );
    }

    if (!session.mfaVerifiedAt) {
      throw new AuthHttpException(
        "MFA_CHALLENGE_REQUIRED",
        "Mandatory second-factor verification is incomplete for this platform session.",
        { traceId },
      );
    }

    const operator = await this.prisma.platformOperator.findUnique({
      where: { id: session.platformOperatorId },
    });

    if (!operator) {
      throw new AuthHttpException(
        "AUTH_REQUIRED",
        "Platform operator account no longer exists.",
        { traceId },
      );
    }

    if (
      operator.deactivatedAt !== null ||
      operator.accountStatus === "DEACTIVATED"
    ) {
      throw new AuthHttpException(
        "ACCOUNT_DEACTIVATED",
        "Platform operator account is deactivated.",
        { traceId },
      );
    }

    if (operator.accountStatus === "LOCKED") {
      throw new AuthHttpException(
        "ACCOUNT_LOCKED",
        "Platform operator account is locked.",
        { traceId },
      );
    }

    if (
      operator.mfaStatus !== "VERIFIED" ||
      operator.accountStatus !== "ACTIVE"
    ) {
      throw new AuthHttpException(
        "MFA_ENROLLMENT_REQUIRED",
        "Platform operator must complete mandatory TOTP MFA verification.",
        { traceId },
      );
    }

    const allAssignments = await this.prisma.platformRoleAssignment.findMany({
      where: { platformOperatorId: operator.id },
    });
    const activeAssignments = allAssignments.filter((ra: any) => {
      if (ra.status !== "ACTIVE") return false;
      const from = new Date(ra.effectiveFrom).getTime();
      const to = ra.effectiveTo ? new Date(ra.effectiveTo).getTime() : null;
      return from <= now.getTime() && (to === null || to > now.getTime());
    });

    if (activeAssignments.length === 0) {
      throw new AuthHttpException(
        "PERMISSION_DENIED",
        "Platform operator has no active platform role assignment.",
        { traceId },
      );
    }

    let primaryRole: PlatformRole = activeAssignments[0].role as PlatformRole;
    const permissionSet = new Set<PermissionCode>();

    for (const assignment of activeAssignments) {
      const candidateRole = assignment.role as PlatformRole;
      if (
        PLATFORM_ROLE_PRECEDENCE[candidateRole] >
        PLATFORM_ROLE_PRECEDENCE[primaryRole]
      ) {
        primaryRole = candidateRole;
      }
      for (const perm of getDefaultPermissionsForPlatformRole(candidateRole)) {
        permissionSet.add(perm);
      }
    }

    const activeAssignmentIds = activeAssignments.map((ra: any) => ra.id as string);
    const scopeRows = await this.prisma.platformRoleAssignmentScope.findMany({
      where: { platformRoleAssignmentId: { in: activeAssignmentIds } },
    });

    let scopeType: "PLATFORM" | "TENANT" =
      primaryRole === "PLATFORM_SUPER_ADMIN" ? "PLATFORM" : "TENANT";
    const tenantScopeSet = new Set<string>();

    if (scopeRows.length > 0) {
      const hasPlatformWide = scopeRows.some(
        (s: any) => s.scopeType === "PLATFORM",
      );
      if (hasPlatformWide) {
        scopeType = "PLATFORM";
      } else {
        scopeType = "TENANT";
        for (const s of scopeRows) {
          if (s.scopeType === "TENANT" && s.tenantId) {
            tenantScopeSet.add(s.tenantId as string);
          }
        }
      }
    }

    if (options.touchLastSeen !== false) {
      await this.prisma.platformAuthSession.update({
        where: { id: session.id },
        data: { lastSeenAt: now },
      });
    }

    const actor: ResolvedPlatformActorContext = Object.freeze({
      domain: "PLATFORM" as const,
      actorId: operator.id as string,
      role: primaryRole,
      scopeType,
      tenantScopeIds: Object.freeze(
        scopeType === "PLATFORM" ? [] : Array.from(tenantScopeSet),
      ),
      permissionCodes: Object.freeze(Array.from(permissionSet)),
      sessionId: session.id as string,
      mfaVerified: true,
    });

    return {
      actor,
      sessionId: session.id as string,
      sessionExpiresAt: expiresAt.toISOString(),
    };
  }

  /* ------------------------------------------------------------------------ */
  /* Reusable Server-Side Scope Assertion Helpers (`D-032`, `D-034`, `D-043`) */
  /* ------------------------------------------------------------------------ */

  public assertCustomerTenantScope(
    actor: ResolvedCustomerActorContext,
    targetTenantId: string,
    traceId?: string,
  ): void {
    if (!targetTenantId || actor.tenantId !== targetTenantId) {
      throw new AuthHttpException(
        "SCOPE_DENIED",
        "Cross-tenant resource access is prohibited.",
        { traceId },
      );
    }
  }

  public assertCustomerOrganizationScope(
    actor: ResolvedCustomerActorContext,
    targetOrganizationId: string,
    traceId?: string,
  ): void {
    if (!targetOrganizationId || actor.organizationId !== targetOrganizationId) {
      throw new AuthHttpException(
        "SCOPE_DENIED",
        "Cross-organization resource access is prohibited.",
        { traceId },
      );
    }
  }

  public assertCustomerOrganizationUnitScope(
    actor: ResolvedCustomerActorContext,
    targetOrganizationUnitIds: readonly string[],
    traceId?: string,
  ): void {
    if (actor.role === "SUPER_ADMIN") {
      const allowedSet = new Set(actor.organizationUnitScopeIds);
      for (const unitId of targetOrganizationUnitIds) {
        if (!allowedSet.has(unitId)) {
          throw new AuthHttpException(
            "SCOPE_DENIED",
            "Target OrganizationUnit does not belong to actor organization.",
            { traceId },
          );
        }
      }
      return;
    }

    const allowedSet = new Set(actor.organizationUnitScopeIds);
    for (const unitId of targetOrganizationUnitIds) {
      if (!allowedSet.has(unitId)) {
        throw new AuthHttpException(
          "SCOPE_DENIED",
          "Target OrganizationUnit is outside actor's assigned scope.",
          { traceId },
        );
      }
    }
  }

  public assertCustomerTeamScope(
    actor: ResolvedCustomerActorContext,
    targetTeamId: string,
    traceId?: string,
  ): void {
    const allowedSet = new Set(actor.teamScopeIds);
    if (!allowedSet.has(targetTeamId)) {
      throw new AuthHttpException(
        "SCOPE_DENIED",
        "Target Team is outside actor's authorized team scope.",
        { traceId },
      );
    }
  }

  public assertPlatformTenantScope(
    actor: ResolvedPlatformActorContext,
    targetTenantId: string,
    options: { readonly allowOperationsAgentTenantData?: boolean; readonly traceId?: string } = {},
  ): void {
    if (
      actor.role === "OPERATIONS_AGENT" &&
      !options.allowOperationsAgentTenantData
    ) {
      throw new AuthHttpException(
        "PERMISSION_DENIED",
        "Operations Agent has no default customer business-data access (D-034).",
        { traceId: options.traceId },
      );
    }
    if (
      actor.scopeType === "TENANT" &&
      !actor.tenantScopeIds.includes(targetTenantId)
    ) {
      throw new AuthHttpException(
        "SCOPE_DENIED",
        "Target tenant is outside platform operator's assigned tenant scope.",
        { traceId: options.traceId },
      );
    }
  }
}
