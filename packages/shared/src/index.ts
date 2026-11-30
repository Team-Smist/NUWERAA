/**
 * Shared compile-time contracts for NUWERAA applications.
 * These describe backend-resolved context; clients must never choose their own
 * tenant, organization, role, scope or permissions.
 */
export const API_VERSION = "v1" as const;
export const CUSTOMER_ROLES = ["SUPER_ADMIN", "ADMIN", "TEAM_LEADER", "MEMBER"] as const;
export type CustomerRole = (typeof CUSTOMER_ROLES)[number];
export const PLATFORM_ROLES = ["PLATFORM_SUPER_ADMIN", "SUPPORT_AGENT", "OPERATIONS_AGENT"] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];
export const PERMISSION_CODES = ["VIEW", "CREATE", "UPDATE", "DELETE", "EXPORT", "ASSIGN", "APPROVE", "ADMINISTER"] as const;
export type PermissionCode = (typeof PERMISSION_CODES)[number];

export interface ResolvedCustomerActorContext {
  readonly domain: "CUSTOMER";
  readonly actorId: string;
  readonly tenantId: string;
  readonly organizationId: string;
  readonly role: CustomerRole;
  readonly permissionCodes: readonly PermissionCode[];
  readonly organizationUnitScopeIds: readonly string[];
  readonly teamScopeIds: readonly string[];
}
export interface ResolvedPlatformActorContext {
  readonly domain: "PLATFORM";
  readonly actorId: string;
  readonly role: PlatformRole;
  readonly scopeType: "PLATFORM" | "TENANT";
  readonly tenantScopeIds: readonly string[];
  readonly permissionCodes: readonly PermissionCode[];
}
export type ResolvedActorContext = ResolvedCustomerActorContext | ResolvedPlatformActorContext;

export interface ApiErrorBody {
  readonly code: string;
  readonly message: string;
  readonly traceId?: string;
  readonly details?: Readonly<Record<string, unknown>>;
}
export interface ApiErrorResponse { readonly error: ApiErrorBody; }
export interface PageRequest { readonly page: number; readonly pageSize: number; }
export interface AuditEventEnvelope {
  readonly actorDomain: "CUSTOMER" | "PLATFORM" | "SYSTEM";
  readonly actorId?: string;
  readonly tenantId?: string;
  readonly organizationId?: string;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId?: string;
  readonly occurredAt: string;
  readonly outcome: "SUCCESS" | "DENIED" | "FAILED";
  readonly metadata?: Readonly<Record<string, unknown>>;
}

// Public package export for the shared alert lifecycle contract.
export * from "./alert-lifecycle";
