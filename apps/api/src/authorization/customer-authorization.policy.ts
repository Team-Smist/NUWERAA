import type {
  PermissionCode,
  ResolvedCustomerActorContext,
} from "@nuweraa/shared";

/**
 * Resource scope is resolved from persisted records by the server.
 * Never construct this object from request-body tenant/organization/scope claims.
 */
export interface CustomerResourceScope {
  readonly tenantId: string;
  readonly organizationId: string;
  /** Must include the resource unit and any authorized ancestor/descendant expansion. */
  readonly organizationUnitId?: string;
  readonly teamId?: string;
}

export type TenantLifecycleState =
  | "PENDING"
  | "PROVISIONING"
  | "ACTIVE"
  | "SUSPENDED"
  | "DEACTIVATED";

export interface CustomerAuthorizationRequest {
  readonly actor: ResolvedCustomerActorContext;
  readonly resource: CustomerResourceScope;
  readonly permission: PermissionCode;
  readonly tenantState: TenantLifecycleState;
  /**
   * True only for the approved masked KPI/status/target/trend/history and
   * non-sensitive data-quality summary read surface.
   */
  readonly suspendedReadSurface?: boolean;
}

/**
 * Fail-closed customer authorization policy.
 *
 * This is a policy primitive, not an authentication mechanism. Callers must
 * supply an actor created by a trusted server-side session resolver and a
 * resource scope loaded from persisted data. Controllers must not pass
 * caller-supplied tenant, organization, unit, team, role or permission claims.
 */
export function isCustomerAccessAllowed(
  request: CustomerAuthorizationRequest,
): boolean {
  const { actor, resource, permission, tenantState } = request;

  if (!actor.actorId || !actor.tenantId || !actor.organizationId) return false;
  if (!resource.tenantId || !resource.organizationId) return false;

  // Customer actors cannot cross either tenant or organization boundaries.
  if (actor.tenantId !== resource.tenantId) return false;
  if (actor.organizationId !== resource.organizationId) return false;

  // DEACTIVATED is terminal; no customer access is allowed.
  if (tenantState === "DEACTIVATED") return false;

  // Only a narrow, explicitly marked read-only surface survives suspension.
  if (tenantState === "SUSPENDED") {
    if (permission !== "VIEW" || request.suspendedReadSurface !== true) {
      return false;
    }
  } else if (tenantState !== "ACTIVE") {
    // Pending/provisioning tenants are not available to customer operations.
    return false;
  }

  if (!actor.permissionCodes.includes(permission)) return false;

  // Scope lists are server-resolved. Empty scope means no access, not global.
  if (resource.organizationUnitId) {
    if (!actor.organizationUnitScopeIds.includes(resource.organizationUnitId)) {
      return false;
    }
  }

  if (resource.teamId) {
    if (!actor.teamScopeIds.includes(resource.teamId)) return false;
  }

  return true;
}
