import { ForbiddenException } from "@nestjs/common";
import type { ResolvedCustomerActorContext } from "@nuweraa/shared";

export interface ActorScopeIds {
  organizationUnitIds: string[];
  teamIds: string[];
}

/** Server-derived scope arrays only; caller-supplied scope is never read here. */
export function getActorScopeIds(actor: ResolvedCustomerActorContext): ActorScopeIds {
  return {
    organizationUnitIds: [...actor.organizationUnitScopeIds],
    teamIds: [...actor.teamScopeIds],
  };
}

export function requireSourceManagement(actor: ResolvedCustomerActorContext): void {
  if ((actor.role !== "SUPER_ADMIN" && actor.role !== "ADMIN") || !actor.permissionCodes.includes("ADMINISTER")) {
    throw new ForbiddenException("Source management requires a resolved Admin or Super Admin permission.");
  }
  if (actor.role === "ADMIN") {
    const { organizationUnitIds, teamIds } = getActorScopeIds(actor);
    if (organizationUnitIds.length === 0 && teamIds.length === 0) {
      throw new ForbiddenException("Admin source management requires a resolved OrganizationUnit or Team scope.");
    }
  }
}
