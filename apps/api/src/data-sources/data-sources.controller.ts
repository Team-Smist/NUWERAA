import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { ResolvedCustomerActorContext } from "@nuweraa/shared";
import { CustomerContextGuard } from "./customer-context";
import { DataSourcesService, type CreateDataSourceInput, type UpdateDataSourceInput } from "./data-sources.service";
type ContextRequest = Request & { customerActorContext: ResolvedCustomerActorContext };
@Controller("data-sources") @UseGuards(CustomerContextGuard)
export class DataSourcesController {
  constructor(private readonly service:DataSourcesService) {}
  @Get() list(@Req() req:ContextRequest){return this.service.list(req.customerActorContext);}
  @Get(":id") get(@Req() req:ContextRequest,@Param("id") id:string){return this.service.get(req.customerActorContext,id);}
  @Post() create(@Req() req:ContextRequest,@Body() body:CreateDataSourceInput){return this.service.create(req.customerActorContext,body);}
  @Patch(":id") update(@Req() req:ContextRequest,@Param("id") id:string,@Body() body:UpdateDataSourceInput){return this.service.update(req.customerActorContext,id,body);}
  @Post(":id/testing") beginTesting(@Req() req:ContextRequest,@Param("id") id:string){return this.service.beginTesting(req.customerActorContext,id);}
  @Post(":id/disable") disable(@Req() req:ContextRequest,@Param("id") id:string){return this.service.disable(req.customerActorContext,id);}
}
