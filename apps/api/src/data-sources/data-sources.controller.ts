import { Body, Controller, Get, Param, Patch, Post } from "@nestjs/common";
import type {
  CreateSemanticVariableRequest,
  FieldMappingTransformation,
  IngestCsvBatchRequest,
  RegisterPhysicalFieldsRequest,
  ResolvedCustomerActorContext,
} from "@nuweraa/shared";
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

  @Get("semantic-variables")
  @RequireCustomerPermission("VIEW")
  listSemanticVariables(@CurrentCustomerActor() actor: ResolvedCustomerActorContext) {
    return this.service.listSemanticVariables(actor);
  }

  @Post("semantic-variables")
  @RequireCustomerPermission("ADMINISTER")
  createSemanticVariable(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Body() body: CreateSemanticVariableRequest,
  ) {
    return this.service.createSemanticVariable(actor, body);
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

  @Post(":id/connection-test")
  @RequireCustomerPermission("ADMINISTER")
  testConnection(@CurrentCustomerActor() actor: ResolvedCustomerActorContext, @Param("id") id: string) {
    return this.service.testConnection(actor, id);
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

  @Get(":id/fields")
  @RequireCustomerPermission("VIEW")
  listPhysicalFields(@CurrentCustomerActor() actor: ResolvedCustomerActorContext, @Param("id") id: string) {
    return this.service.listPhysicalFields(actor, id);
  }

  @Post(":id/fields/discover")
  @RequireCustomerPermission("ADMINISTER")
  discoverPhysicalFields(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Param("id") id: string,
    @Body() body: RegisterPhysicalFieldsRequest,
  ) {
    return this.service.discoverPhysicalFields(actor, id, body);
  }

  @Get(":id/mappings")
  @RequireCustomerPermission("VIEW")
  listFieldMappings(@CurrentCustomerActor() actor: ResolvedCustomerActorContext, @Param("id") id: string) {
    return this.service.listFieldMappings(actor, id);
  }

  @Post(":id/mappings")
  @RequireCustomerPermission("ADMINISTER")
  createFieldMapping(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Param("id") id: string,
    @Body()
    body: {
      readonly physicalFieldName?: string;
      readonly semanticVariableCode?: string;
      readonly transformation?: FieldMappingTransformation;
    },
  ) {
    return this.service.createFieldMapping(actor, id, body);
  }

  @Post(":id/mappings/:mappingId/approve")
  @RequireCustomerPermission("ADMINISTER")
  approveFieldMapping(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Param("id") id: string,
    @Param("mappingId") mappingId: string,
  ) {
    return this.service.approveFieldMapping(actor, id, mappingId);
  }

  @Post(":id/ingest")
  @RequireCustomerPermission("ADMINISTER")
  ingestCsvBatch(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Param("id") id: string,
    @Body() body: IngestCsvBatchRequest,
  ) {
    return this.service.ingestCsvBatch(actor, id, body);
  }

  @Get(":id/quality-rules")
  @RequireCustomerPermission("VIEW")
  listQualityRules(@CurrentCustomerActor() actor: ResolvedCustomerActorContext, @Param("id") id: string) {
    return this.service.listQualityRules(actor, id);
  }

  @Post(":id/quality-rules")
  @RequireCustomerPermission("ADMINISTER")
  createQualityRule(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Param("id") id: string,
    @Body() body: any,
  ) {
    return this.service.createQualityRule(actor, id, body);
  }

  @Post(":id/quality-runs/openmetadata")
  @RequireCustomerPermission("ADMINISTER")
  runOpenMetadataQualityValidation(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Param("id") id: string,
  ) {
    return this.service.runOpenMetadataQualityValidation(actor, id);
  }

  @Post(":id/quality-runs")
  @RequireCustomerPermission("ADMINISTER")
  runQualityValidation(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Param("id") id: string,
    @Body() body: { readonly content?: string; readonly severity?: "ERROR" | "WARNING" },
  ) {
    return this.service.runQualityValidation(actor, id, body);
  }
}
