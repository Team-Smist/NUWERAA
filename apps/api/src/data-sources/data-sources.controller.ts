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
  type SetDataSourceCredentialsInput,
  type UpdateDataSourceInput,
} from "./data-sources.service";
import { ImportBatchesService, type CreateImportBatchInput } from "./import-batches.service";

@Controller("data-sources")
export class DataSourcesController {
  constructor(
    private readonly service: DataSourcesService,
    private readonly importBatchesService: ImportBatchesService,
  ) {}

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

  @Post(":id/validate")
  @RequireCustomerPermission("ADMINISTER")
  validate(@CurrentCustomerActor() actor: ResolvedCustomerActorContext, @Param("id") id: string) {
    return this.service.validateSource(actor, id);
  }

  @Post(":id/credentials")
  @RequireCustomerPermission("ADMINISTER")
  setCredentials(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Param("id") id: string,
    @Body() body: SetDataSourceCredentialsInput,
  ) {
    return this.service.setCredentials(actor, id, body);
  }

  @Get(":id/credentials")
  @RequireCustomerPermission("VIEW")
  getCredentialStatus(@CurrentCustomerActor() actor: ResolvedCustomerActorContext, @Param("id") id: string) {
    return this.service.getCredentialStatus(actor, id);
  }

  @Get(":id/activation-requests")
  @RequireCustomerPermission("VIEW")
  listActivationRequests(@CurrentCustomerActor() actor: ResolvedCustomerActorContext, @Param("id") id: string) {
    return this.service.listActivationRequests(actor, id);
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

  @Post(":id/uploads")
  @RequireCustomerPermission("ADMINISTER")
  uploadCsv(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Param("id") id: string,
    @Body() body: CreateImportBatchInput,
  ) {
    return this.importBatchesService.createImportBatch(actor, id, body);
  }

  @Get(":id/uploads")
  @RequireCustomerPermission("VIEW")
  listUploads(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Param("id") id: string,
  ) {
    return this.importBatchesService.listImportBatches(actor, id);
  }

  @Get(":id/uploads/:batchId")
  @RequireCustomerPermission("VIEW")
  getUpload(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Param("id") id: string,
    @Param("batchId") batchId: string,
  ) {
    return this.importBatchesService.getImportBatch(actor, id, batchId);
  }
}
