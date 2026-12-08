/**
 * Shared Alert Lifecycle & Mandatory Follow-Up Contracts (`D-07`, v1.2 `D-08`–`D-10`, PR `#37` hardened).
 * KPIBreach is detection (Member 03); Alert owns `OPEN -> ACKNOWLEDGED -> RESOLVED` (Member 04).
 */
import type { ResolvedCustomerActorContext } from "../auth";
import {
  resolveDescendantOrganizationUnitIds,
  type OrganizationUnitNodeDto,
  type TenantLifecycleState,
} from "../tenancy";

export const ALERT_LIFECYCLE_STATES = ["OPEN", "ACKNOWLEDGED", "RESOLVED"] as const;
export type AlertLifecycleState = (typeof ALERT_LIFECYCLE_STATES)[number];

export const ALERT_ACTIONS = ["ACKNOWLEDGE", "RESOLVE"] as const;
export type AlertAction = (typeof ALERT_ACTIONS)[number];

export const FOLLOW_UP_STATUSES = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "BLOCKED",
  "COMPLETED",
] as const;
export type FollowUpStatus = (typeof FOLLOW_UP_STATUSES)[number];

export const SEEDED_ROOT_CAUSE_CATEGORIES = [
  "Resource shortage",
  "Process delay",
  "Data issue",
  "Quality failure",
  "Skill gap",
  "External dependency",
  "Other",
] as const;
export type SeededRootCauseCategory = (typeof SEEDED_ROOT_CAUSE_CATEGORIES)[number];

export interface FollowUpRecord {
  readonly id: string;
  readonly alertId: string;
  readonly status: FollowUpStatus;
  readonly rootCauseCategory?: string;
  readonly rootCauseNote?: string;
  readonly updatedByUserId?: string;
  readonly completedAt?: Date | string | null;
}

export interface AlertLifecycleRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly organizationId: string;
  readonly organizationUnitId: string;
  /** Optional ancestor OU chain (root..parent) enabling O(d) descendant scope checks for ADMIN. */
  readonly organizationUnitAncestorIds?: readonly string[];
  readonly teamId: string;
  readonly assignedMemberUserId: string | null;
  readonly lifecycleState: AlertLifecycleState;
  /** Defaults to `true` when omitted; when `true`, a COMPLETED FollowUpRecord is mandatory before RESOLVE. */
  readonly followUpRequired?: boolean;
  readonly followUpRecord?: FollowUpRecord | null;
  readonly followUpStatus?: FollowUpStatus | null;
  readonly tenantLifecycleState?: TenantLifecycleState;
}

export interface AlertTransitionDetails {
  readonly resolutionReason?: string;
  readonly followUpRecord?: FollowUpRecord | null;
  readonly tenantLifecycleState?: TenantLifecycleState;
  /** Optional organization-scoped OU hierarchy nodes for computing ADMIN descendant OU scope (`D-04`). */
  readonly organizationUnits?: readonly Pick<
    OrganizationUnitNodeDto,
    "id" | "organizationId" | "parentOrganizationUnitId"
  >[];
}

export interface AlertTransitionResult {
  readonly state: AlertLifecycleState;
  readonly acknowledgedByUserId?: string;
  readonly acknowledgedAt?: Date;
  readonly resolvedByUserId?: string;
  readonly resolvedAt?: Date;
  readonly resolutionReason?: string;
}

export class AlertLifecycleError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "AlertLifecycleError";
  }
}

function requireCustomerDomainAndActiveTenant(
  alert: AlertLifecycleRecord,
  actor: ResolvedCustomerActorContext,
  details: AlertTransitionDetails,
): void {
  // Runtime identity-domain check: reject PLATFORM / SYSTEM / spoofed contexts even under JS callers
  if (!actor || (actor as { domain?: unknown }).domain !== "CUSTOMER") {
    throw new AlertLifecycleError(
      "FORBIDDEN",
      "Only authenticated CUSTOMER domain actors may transition alerts.",
    );
  }

  if (!actor.tenantId || !alert.tenantId || alert.tenantId !== actor.tenantId) {
    throw new AlertLifecycleError(
      "FORBIDDEN",
      "The alert is outside the actor's tenant.",
    );
  }

  const effectiveTenantState: TenantLifecycleState =
    details.tenantLifecycleState ??
    alert.tenantLifecycleState ??
    actor.tenantLifecycleState ??
    "ACTIVE";

  if (effectiveTenantState === "SUSPENDED") {
    throw new AlertLifecycleError(
      "TENANT_SUSPENDED",
      "Alert mutations are blocked while the tenant is SUSPENDED (D-033).",
    );
  }

  if (effectiveTenantState === "DEACTIVATED") {
    throw new AlertLifecycleError(
      "TENANT_DEACTIVATED",
      "Alert mutations are blocked because the tenant is DEACTIVATED (D-042).",
    );
  }

  if (effectiveTenantState !== "ACTIVE") {
    throw new AlertLifecycleError(
      "TENANT_NOT_ACTIVE",
      `Alert mutations require an ACTIVE tenant (current: ${effectiveTenantState}).`,
    );
  }
}

function requirePermission(actor: ResolvedCustomerActorContext): void {
  if (!Array.isArray(actor.permissionCodes) || !actor.permissionCodes.includes("UPDATE")) {
    throw new AlertLifecycleError(
      "FORBIDDEN",
      "The actor does not have permission to update this alert.",
    );
  }
}

function isAdminAuthorizedForOrganizationUnit(
  alert: AlertLifecycleRecord,
  actor: ResolvedCustomerActorContext,
  details: AlertTransitionDetails,
): boolean {
  const assignedScopes = actor.organizationUnitScopeIds ?? [];
  if (assignedScopes.length === 0) {
    return false;
  }
  if (assignedScopes.includes(alert.organizationUnitId)) {
    return true;
  }
  if (
    Array.isArray(alert.organizationUnitAncestorIds) &&
    alert.organizationUnitAncestorIds.some((ancestorId) => assignedScopes.includes(ancestorId))
  ) {
    return true;
  }
  if (Array.isArray(details.organizationUnits) && details.organizationUnits.length > 0) {
    const sameOrgUnits = details.organizationUnits.filter(
      (unit) => unit.organizationId === alert.organizationId,
    );
    const expanded = resolveDescendantOrganizationUnitIds(assignedScopes, sameOrgUnits);
    return expanded.includes(alert.organizationUnitId);
  }
  return false;
}

function requireAlertScope(
  alert: AlertLifecycleRecord,
  actor: ResolvedCustomerActorContext,
  details: AlertTransitionDetails,
): void {
  if (!actor.organizationId || alert.organizationId !== actor.organizationId) {
    throw new AlertLifecycleError(
      "FORBIDDEN",
      "The alert is outside the actor's organization.",
    );
  }

  let authorized = false;

  switch (actor.role) {
    case "SUPER_ADMIN":
      authorized = true;
      break;

    case "ADMIN":
      authorized = isAdminAuthorizedForOrganizationUnit(alert, actor, details);
      break;

    case "TEAM_LEADER":
      authorized = Array.isArray(actor.teamScopeIds) && actor.teamScopeIds.includes(alert.teamId);
      break;

    case "MEMBER":
      authorized = Boolean(actor.actorId) && alert.assignedMemberUserId === actor.actorId;
      break;
  }

  if (!authorized) {
    throw new AlertLifecycleError(
      "FORBIDDEN",
      "The actor is not authorized within this alert's scope.",
    );
  }
}

export function transitionAlert(
  alert: AlertLifecycleRecord,
  action: AlertAction,
  actor: ResolvedCustomerActorContext,
  details: AlertTransitionDetails = {},
  now: Date = new Date(),
): AlertTransitionResult {
  requireCustomerDomainAndActiveTenant(alert, actor, details);
  requirePermission(actor);
  requireAlertScope(alert, actor, details);

  if (action === "ACKNOWLEDGE") {
    if (alert.lifecycleState !== "OPEN") {
      throw new AlertLifecycleError(
        "INVALID_TRANSITION",
        "Only an OPEN alert can be acknowledged.",
      );
    }

    return {
      state: "ACKNOWLEDGED",
      acknowledgedByUserId: actor.actorId,
      acknowledgedAt: now,
    };
  }

  if (action === "RESOLVE") {
    if (actor.role === "MEMBER") {
      throw new AlertLifecycleError(
        "FORBIDDEN",
        "Members cannot resolve alerts.",
      );
    }

    if (alert.lifecycleState !== "ACKNOWLEDGED") {
      throw new AlertLifecycleError(
        "INVALID_TRANSITION",
        "Only an ACKNOWLEDGED alert can be resolved.",
      );
    }

    const reason = details.resolutionReason?.trim();
    if (!reason) {
      throw new AlertLifecycleError(
        "RESOLUTION_REASON_REQUIRED",
        "A resolution reason is required.",
      );
    }

    const followUpRequired = alert.followUpRequired ?? true;
    const followUpRecord = details.followUpRecord ?? alert.followUpRecord;

    if (followUpRecord && followUpRecord.alertId !== alert.id) {
      throw new AlertLifecycleError(
        "FOLLOW_UP_INCOMPLETE",
        "FollowUpRecord does not belong to the target alert.",
      );
    }

    if (followUpRequired) {
      if (!followUpRecord || followUpRecord.status !== "COMPLETED") {
        throw new AlertLifecycleError(
          "FOLLOW_UP_INCOMPLETE",
          "A COMPLETED FollowUpRecord is mandatory before alert resolution.",
        );
      }
      if (alert.followUpStatus !== undefined && alert.followUpStatus !== null && alert.followUpStatus !== "COMPLETED") {
        throw new AlertLifecycleError(
          "FOLLOW_UP_INCOMPLETE",
          "Alert followUpStatus conflicts with completed FollowUpRecord requirement.",
        );
      }
    } else if (followUpRecord && followUpRecord.status !== "COMPLETED") {
      throw new AlertLifecycleError(
        "FOLLOW_UP_INCOMPLETE",
        "Attached FollowUpRecord must be COMPLETED before alert resolution.",
      );
    }

    return {
      state: "RESOLVED",
      resolvedByUserId: actor.actorId,
      resolvedAt: now,
      resolutionReason: reason,
    };
  }

  throw new AlertLifecycleError(
    "INVALID_ACTION",
    "The requested alert action is not supported.",
  );
}
