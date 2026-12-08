/**
 * Shared Tenancy, Organization Hierarchy, `D-033` Suspended Masking,
 * `D-035` Deletion Gate, and `D-042` Tenant Lifecycle Contracts (`D-03`).
 */

export const TENANT_LIFECYCLE_STATES = [
  "PENDING",
  "PROVISIONING",
  "ACTIVE",
  "SUSPENDED",
  "DEACTIVATED",
] as const;
export type TenantLifecycleState = (typeof TENANT_LIFECYCLE_STATES)[number];

export const TENANT_SUSPENSION_REASONS = [
  "PAYMENT_FAILURE",
  "SUBSCRIPTION_CANCELLED_PERIOD_END",
  "PLATFORM_POLICY",
  "SECURITY_HOLD",
] as const;
export type TenantSuspensionReason = (typeof TENANT_SUSPENSION_REASONS)[number];

/** D-035: Permanent tenant deletion execution must remain disabled until full retention policy approval. */
export const PERMANENT_TENANT_DELETION_EXECUTION_STATE =
  "BLOCKED_UNTIL_RETENTION_POLICY_APPROVED" as const;

export const PERMANENT_DELETION_WORKFLOW_STATES = [
  "REQUESTED",
  "APPROVED_PENDING_RETENTION_GATE",
  "BLOCKED_UNTIL_RETENTION_POLICY_APPROVED",
  "REJECTED",
  "CANCELLED",
] as const;
export type PermanentDeletionWorkflowState =
  (typeof PERMANENT_DELETION_WORKFLOW_STATES)[number];

export function isPermanentTenantDeletionExecutionEnabled(): false {
  return false;
}

/**
 * D-042 Tenant lifecycle state machine:
 * - Normal progression: PENDING -> PROVISIONING -> ACTIVE -> SUSPENDED -> DEACTIVATED.
 * - DEACTIVATED is strictly terminal in the MVP.
 * - Payment-related suspension can return to ACTIVE after verified payment & restored eligibility.
 * - Manual/platform-policy suspension requires authorized Platform Super Admin restoration.
 */
export interface TenantLifecycleTransitionContext {
  readonly suspensionReason?: TenantSuspensionReason;
  readonly paymentVerifiedAndEligible?: boolean;
  readonly restoredByPlatformSuperAdmin?: boolean;
}

export function canTransitionTenantLifecycle(
  current: TenantLifecycleState,
  target: TenantLifecycleState,
  context: TenantLifecycleTransitionContext = {},
): boolean {
  if (current === "DEACTIVATED" || current === target) {
    return false;
  }
  switch (current) {
    case "PENDING":
      return target === "PROVISIONING" || target === "DEACTIVATED";
    case "PROVISIONING":
      return target === "ACTIVE" || target === "DEACTIVATED";
    case "ACTIVE":
      return target === "SUSPENDED" || target === "DEACTIVATED";
    case "SUSPENDED": {
      if (target === "DEACTIVATED") {
        return true;
      }
      if (target === "ACTIVE") {
        const isPaymentSuspension =
          context.suspensionReason === "PAYMENT_FAILURE" ||
          context.suspensionReason === "SUBSCRIPTION_CANCELLED_PERIOD_END";
        if (isPaymentSuspension) {
          return (
            context.paymentVerifiedAndEligible === true ||
            context.restoredByPlatformSuperAdmin === true
          );
        }
        return context.restoredByPlatformSuperAdmin === true;
      }
      return false;
    }
    default:
      return false;
  }
}

/* -------------------------------------------------------------------------- */
/* D-033 Suspended-Tenant Read-Only Surface & PII/Secret Masking Helpers      */
/* -------------------------------------------------------------------------- */

export const SUSPENDED_ALLOWED_READ_SURFACES = [
  "KPI_VALUES",
  "KPI_STATUSES",
  "KPI_TARGETS",
  "KPI_TRENDS_HISTORY",
  "DATA_QUALITY_SUMMARY",
] as const;
export type SuspendedAllowedReadSurface =
  (typeof SUSPENDED_ALLOWED_READ_SURFACES)[number];

export const SUSPENDED_BLOCKED_OPERATIONS = [
  "MUTATION",
  "EXPORT",
  "EVIDENCE_RETRIEVAL",
  "RAW_SOURCE_READ",
  "FILE_UPLOAD",
  "AI_REQUEST",
  "CONNECTOR_CREDENTIAL_ACCESS",
] as const;
export type SuspendedBlockedOperation =
  (typeof SUSPENDED_BLOCKED_OPERATIONS)[number];

export function isTenantOperationalForMutation(
  state: TenantLifecycleState,
): boolean {
  return state === "ACTIVE";
}

export function isTenantReadableByCustomer(
  state: TenantLifecycleState,
): boolean {
  return state === "ACTIVE" || state === "SUSPENDED";
}

export function isAllowedWhenTenantSuspended(surfaceOrOperation: string): boolean {
  return (SUSPENDED_ALLOWED_READ_SURFACES as readonly string[]).includes(
    surfaceOrOperation,
  );
}

export const D033_WITHHELD_VALUE = "[WITHHELD_D033]" as const;
export const D033_MASKED_VALUE = "[MASKED_D033]" as const;

const D033_WITHHELD_FIELD_KEY =
  /(?:raw[-_]?source|raw[-_]?record|evidence|password|passwd|totp|recovery[-_]?code|secret|credential|api[-_]?key|connection[-_]?string|token)/i;

const D033_PII_FIELD_KEY =
  /(?:full[-_]?name|first[-_]?name|last[-_]?name|display[-_]?name|person[-_]?name|email|phone|mobile|telephone|postal|address|street|national[-_]?id|nic|ssn|passport|tax[-_]?id|iban|bank[-_]?account|card[-_]?number|financial[-_]?id)/i;

export function maskEmailForSuspendedTenant(email: string): string {
  const trimmed = email.trim();
  const atIndex = trimmed.indexOf("@");
  if (atIndex <= 0 || atIndex === trimmed.length - 1) {
    return D033_MASKED_VALUE;
  }
  const localFirst = trimmed[0];
  const domain = trimmed.slice(atIndex + 1);
  const dotIndex = domain.lastIndexOf(".");
  const tld = dotIndex > 0 ? domain.slice(dotIndex) : "";
  return `${localFirst}***@***${tld}`;
}

export function maskPersonNameForSuspendedTenant(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) {
    return D033_MASKED_VALUE;
  }
  return `${trimmed[0]}***`;
}

export function maskSuspendedTenantPayload<T>(payload: T): T {
  const seen = new WeakMap<object, unknown>();
  const visit = (value: unknown): unknown => {
    if (value === null || typeof value !== "object") {
      return value;
    }
    if (value instanceof Date) {
      return new Date(value.getTime());
    }
    if (seen.has(value)) {
      return seen.get(value);
    }
    if (Array.isArray(value)) {
      const arr: unknown[] = [];
      seen.set(value, arr);
      for (const item of value) {
        arr.push(visit(item));
      }
      return arr;
    }
    const output: Record<string, unknown> = {};
    seen.set(value, output);
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (D033_WITHHELD_FIELD_KEY.test(key)) {
        output[key] = D033_WITHHELD_VALUE;
      } else if (D033_PII_FIELD_KEY.test(key)) {
        if (nested === null || nested === undefined) {
          output[key] = nested;
        } else if (/email/i.test(key) && typeof nested === "string") {
          output[key] = maskEmailForSuspendedTenant(nested);
        } else if (/name/i.test(key) && typeof nested === "string") {
          output[key] = maskPersonNameForSuspendedTenant(nested);
        } else {
          output[key] = D033_MASKED_VALUE;
        }
      } else {
        output[key] = visit(nested);
      }
    }
    return output;
  };
  return visit(payload) as T;
}

/* -------------------------------------------------------------------------- */
/* Tenant, Organization, OrganizationUnit & Team Scope DTOs (`D-03`, `D-032`) */
/* -------------------------------------------------------------------------- */

export interface TenantSummaryDto {
  readonly id: string;
  readonly code: string;
  readonly displayName: string;
  readonly lifecycleState: TenantLifecycleState;
  /** D-032: 1:1 Tenant-to-Organization link. */
  readonly organizationId: string;
  readonly suspensionReason?: TenantSuspensionReason | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface OrganizationContextDto {
  readonly id: string;
  readonly tenantId: string;
  readonly code: string;
  readonly name: string;
  readonly timezone: string;
  readonly industryDomain?: string;
  readonly tenantLifecycleState: TenantLifecycleState;
}

export interface OrganizationUnitNodeDto {
  readonly id: string;
  readonly organizationId: string;
  readonly parentOrganizationUnitId: string | null;
  readonly code: string;
  readonly name: string;
}

export interface TeamScopeDto {
  readonly id: string;
  readonly organizationId: string;
  readonly organizationUnitId: string;
  readonly code: string;
  readonly name: string;
  readonly activeTeamLeaderUserId?: string | null;
}

/**
 * Computes the cycle-safe transitive closure of assigned OrganizationUnit IDs
 * and all descendant OrganizationUnits within the same Organization (`D-04`, `D-043`).
 */
export function resolveDescendantOrganizationUnitIds(
  assignedUnitIds: readonly string[],
  allUnits: readonly Pick<OrganizationUnitNodeDto, "id" | "parentOrganizationUnitId">[],
): string[] {
  const childrenByParent = new Map<string, string[]>();
  const knownIds = new Set<string>();
  for (const unit of allUnits) {
    knownIds.add(unit.id);
    if (unit.parentOrganizationUnitId) {
      const list = childrenByParent.get(unit.parentOrganizationUnitId) ?? [];
      list.push(unit.id);
      childrenByParent.set(unit.parentOrganizationUnitId, list);
    }
  }

  const resolved = new Set<string>();
  const queue: string[] = [];
  for (const rootId of assignedUnitIds) {
    if (rootId && !resolved.has(rootId)) {
      resolved.add(rootId);
      if (knownIds.has(rootId)) {
        queue.push(rootId);
      }
    }
  }

  while (queue.length > 0) {
    const current = queue.shift()!;
    const children = childrenByParent.get(current) ?? [];
    for (const childId of children) {
      if (!resolved.has(childId)) {
        resolved.add(childId);
        queue.push(childId);
      }
    }
  }

  return Array.from(resolved);
}
