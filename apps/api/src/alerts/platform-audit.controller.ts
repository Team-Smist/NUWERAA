import { Controller, Get, HttpCode, HttpStatus, Query } from "@nestjs/common";
import type { ResolvedPlatformActorContext } from "@nuweraa/shared";
import {
  CurrentPlatformActor,
  RequirePlatformPermission,
  RequirePlatformRoles,
} from "../auth/decorators";
import { AlertsService } from "./alerts.service";

@Controller("platform/audit-events")
export class PlatformAuditController {
  constructor(private readonly alerts: AlertsService) {}

  @RequirePlatformRoles("PLATFORM_SUPER_ADMIN", "OPERATIONS_AGENT")
  @RequirePlatformPermission("VIEW")
  @Get()
  @HttpCode(HttpStatus.OK)
  public list(
    @CurrentPlatformActor() actor: ResolvedPlatformActorContext,
    @Query("tenantId") tenantId?: string,
    @Query("actorDomain") actorDomain?: string,
    @Query("action") action?: string,
    @Query("resourceType") resourceType?: string,
    @Query("outcome") outcome?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string,
  ) {
    return this.alerts.listPlatformAuditEvents(actor, {
      tenantId,
      actorDomain,
      action,
      resourceType,
      outcome,
      from,
      to,
      page,
      pageSize,
    });
  }
}
