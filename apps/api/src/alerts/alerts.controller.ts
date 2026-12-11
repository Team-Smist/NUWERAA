import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from "@nestjs/common";
import type { ResolvedCustomerActorContext } from "@nuweraa/shared";
import {
  CurrentCustomerActor,
  RequireCustomerPermission,
} from "../auth/decorators";
import { AlertsService } from "./alerts.service";

interface ResolveAlertRequestDto {
  readonly resolutionReason: string;
}

@Controller("customer/alerts")
export class AlertsController {
  constructor(private readonly alerts: AlertsService) {}

  @RequireCustomerPermission("VIEW")
  @Get()
  @HttpCode(HttpStatus.OK)
  public list(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
  ) {
    return this.alerts.listForActor(actor);
  }

  @RequireCustomerPermission("VIEW")
  @Get(":alertId")
  @HttpCode(HttpStatus.OK)
  public get(
    @Param("alertId") alertId: string,
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
  ) {
    return this.alerts.getForActor(alertId, actor);
  }

  @RequireCustomerPermission("UPDATE")
  @Post(":alertId/acknowledge")
  @HttpCode(HttpStatus.OK)
  public acknowledge(
    @Param("alertId") alertId: string,
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Headers("x-correlation-id") correlationId?: string,
  ) {
    return this.alerts.acknowledge(alertId, actor, correlationId);
  }

  @RequireCustomerPermission("UPDATE")
  @Post(":alertId/resolve")
  @HttpCode(HttpStatus.OK)
  public resolve(
    @Param("alertId") alertId: string,
    @Body() body: ResolveAlertRequestDto,
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Headers("x-correlation-id") correlationId?: string,
  ) {
    return this.alerts.resolve(
      alertId,
      body?.resolutionReason,
      actor,
      correlationId,
    );
  }
}
