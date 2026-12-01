import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import type { ResolvedCustomerActorContext } from "@nuweraa/shared";

declare module "http" { interface IncomingMessage { customerActorContext?: ResolvedCustomerActorContext; } }

/** Authentication (Member 01) attaches this server-resolved context. Headers/body never establish tenant authority. */
@Injectable()
export class CustomerContextGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const actor = context.switchToHttp().getRequest().customerActorContext as ResolvedCustomerActorContext | undefined;
    if (!actor || actor.domain !== "CUSTOMER") throw new UnauthorizedException("A trusted customer session is required.");
    return true;
  }
}

export function getActorScopeIds(actor: ResolvedCustomerActorContext): { organizationUnitId?: string; teamId?: string } {
  const scoped = actor as unknown as { organizationUnitId?: string; teamId?: string };
  return { organizationUnitId: scoped.organizationUnitId, teamId: scoped.teamId };
}

export function requireSourceManagement(actor: ResolvedCustomerActorContext): void {
  if ((actor.role !== "SUPER_ADMIN" && actor.role !== "ADMIN") || !actor.permissionCodes.includes("ADMINISTER")) {
    throw new UnauthorizedException("Source management requires a resolved Admin or Super Admin permission.");
  }
  if (actor.role === "ADMIN") {
    const { organizationUnitId, teamId } = getActorScopeIds(actor);
    if (!organizationUnitId && !teamId) {
      throw new UnauthorizedException("Admin source management requires a resolved OrganizationUnit or Team scope.");
    }
  }
}
