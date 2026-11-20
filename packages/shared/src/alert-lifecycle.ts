
import type { ResolvedCustomerActorContext } from "./index";

export type AlertLifecycleState =
  | "OPEN"
  | "ACKNOWLEDGED"
  | "RESOLVED";

export type AlertAction = "ACKNOWLEDGE" | "RESOLVE";

export type FollowUpStatus =
  | "NOT_STARTED"
  | "IN_PROGRESS"
  | "BLOCKED"
  | "COMPLETED";

export interface AlertLifecycleRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly organizationUnitId: string;
  readonly teamId: string;
  readonly assignedMemberUserId: string | null;
  readonly lifecycleState: AlertLifecycleState;
  readonly followUpRequired: boolean;
  readonly followUpStatus: FollowUpStatus | null;
}

export interface AlertTransitionDetails {
  readonly resolutionReason?: string;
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

function requirePermission(
  actor: ResolvedCustomerActorContext,
): void {
  if (!actor.permissionCodes.includes("UPDATE")) {
    throw new AlertLifecycleError(
      "FORBIDDEN",
      "The actor does not have permission to update this alert.",
    );
  }
}

function requireAlertScope(
  alert: AlertLifecycleRecord,
  actor: ResolvedCustomerActorContext,
): void {
  if (alert.organizationId !== actor.organizationId) {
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
      authorized =
        actor.organizationUnitScopeIds.includes(
          alert.organizationUnitId,
        );
      break;

    case "TEAM_LEADER":
      authorized = actor.teamScopeIds.includes(alert.teamId);
      break;

    case "MEMBER":
      authorized =
        alert.assignedMemberUserId === actor.actorId;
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
  requirePermission(actor);
  requireAlertScope(alert, actor);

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

    if (
      alert.followUpRequired &&
      alert.followUpStatus !== "COMPLETED"
    ) {
      throw new AlertLifecycleError(
        "FOLLOW_UP_INCOMPLETE",
        "Mandatory follow-up must be completed before resolution.",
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
