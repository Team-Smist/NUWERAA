import { Body, Controller, Get, Param, Patch, Post } from "@nestjs/common";
import type { ResolvedCustomerActorContext } from "@nuweraa/shared";
import {
  CurrentCustomerActor,
  RequireCustomerPermission,
  RequireCustomerRoles,
} from "../auth/decorators";
import {
  DataSourcesService,
  type CreateDataSourceInput,
  type RequestActivationInput,
  type ReviewActivationInput,
  type UpdateDataSourceInput,
} from "./data-sources.service";

@Controller("data-sources")
export class DataSourcesController {
  constructor(private readonly service: DataSourcesService) {}

  @Get()
  @RequireCustomerPermission("VIEW")
  list(@CurrentCustomerActor() actor: ResolvedCustomerActorContext) {
    return this.service.list(actor);
  }

  @Get(":id")
  @RequireCustomerPermission("VIEW")
  get(@CurrentCustomerActor() actor: ResolvedCustomerActorContext, @Param("id") id: string) {
    return this.service.get(actor, id);
  }

  @Post()
  @RequireCustomerPermission("ADMINISTER")
  create(@CurrentCustomerActor() actor: ResolvedCustomerActorContext, @Body() body: CreateDataSourceInput) {
    return this.service.create(actor, body);
  }

  @Patch(":id")
  @RequireCustomerPermission("ADMINISTER")
  update(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Param("id") id: string,
    @Body() body: UpdateDataSourceInput,
  ) {
    return this.service.update(actor, id, body);
  }

  @Post(":id/testing")
  @RequireCustomerPermission("ADMINISTER")
  beginTesting(@CurrentCustomerActor() actor: ResolvedCustomerActorContext, @Param("id") id: string) {
    return this.service.beginTesting(actor, id);
  }

  @Post(":id/disable")
  @RequireCustomerPermission("ADMINISTER")
  disable(@CurrentCustomerActor() actor: ResolvedCustomerActorContext, @Param("id") id: string) {
    return this.service.disable(actor, id);
  }

  @Post(":id/activation-requests")
  @RequireCustomerPermission("ADMINISTER")
  requestActivation(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Param("id") id: string,
    @Body() body: RequestActivationInput,
  ) {
    return this.service.requestActivation(actor, id, body);
  }

  @Post(":id/activation-requests/:requestId/review")
  @RequireCustomerRoles("SUPER_ADMIN")
  @RequireCustomerPermission("ADMINISTER")
  reviewActivationRequest(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Param("id") id: string,
    @Param("requestId") requestId: string,
    @Body() body: ReviewActivationInput,
  ) {
    return this.service.reviewActivationRequest(actor, id, requestId, body);
  }
}
