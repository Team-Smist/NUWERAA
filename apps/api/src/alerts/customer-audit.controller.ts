import { Controller, Get, HttpCode, HttpStatus, Query } from "@nestjs/common";
import type { ResolvedCustomerActorContext } from "@nuweraa/shared";
import { CurrentCustomerActor, RequireCustomerPermission } from "../auth/decorators";
import { AlertsService } from "./alerts.service";

@Controller("customer/audit-events")
export class CustomerAuditController {
  constructor(private readonly alerts: AlertsService) {}

  @RequireCustomerPermission("VIEW")
  @Get()
  @HttpCode(HttpStatus.OK)
  public list(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Query("action") action?: string,
    @Query("resourceType") resourceType?: string,
    @Query("outcome") outcome?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string,
  ) {
    return this.alerts.listScopedAuditEvents(actor, {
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
