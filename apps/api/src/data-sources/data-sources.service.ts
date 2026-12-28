import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional, ServiceUnavailableException } from "@nestjs/common";
import {
  applyFieldMapping,
  assertConnectionConfigBoundary,
  DEFAULT_DATA_QUALITY_POLICY,
  evaluateDataSourceActivationGate,
  executeValidationSuite,
  parseUploadContent,
  SEMANTIC_DATA_TYPES,
  validateConnectorConfiguration,
  validateDataQualityRuleDefinition,
  validateFieldMappings,
  DATA_SOURCE_CONNECTOR_TYPES,
  type ConnectionTestResult,
  type CreateSemanticVariableRequest,
  type DataQualityDimensionResult,
  type DataQualityRuleDefinition,
  type DataSourceActivationGateResult,
  type DataSourceCredentialStatusResponse,
  type DataSourceLifecycleState,
  type DataSourceValidationResultDto,
  type FieldMappingDefinition,
  type FieldMappingTransformation,
  type FieldMappingVersionResponse,
  type IngestCsvBatchRequest,
  type IngestCsvBatchResponse,
  type PhysicalDataType,
  type PhysicalFieldDescriptor,
  type PhysicalFieldRecordResponse,
  type RegisterPhysicalFieldsRequest,
  type ResolvedCustomerActorContext,
  type SemanticDataType,
  type SemanticVariableDescriptor,
  type SemanticVariableRecordResponse,
  type SemanticVariableValueBatch,
  type SourceValidationRunSummary,
} from "@nuweraa/shared";
import { AuthAuditService } from "../auth/auth-audit.service";
import { PrismaService } from "../prisma/prisma.service";
import { getActorScopeIds, requireSourceManagement } from "./customer-context";
import {
  removeDataSourceCredential,
  sealDataSourceCredential,
  validateCredentialPayload,
} from "./data-source-credential.store";
import { toDataSourceResponse, type DataSourceResponse } from "./data-source-response";
import { ConnectorExecutorService } from "./connector-executor.service";
import {
  OpenMetadataOperationalError,
  OpenMetadataProfilingAdapterService,
} from "./openmetadata-profiling.adapter";

export interface CreateDataSourceInput { name: string; connectorType: "CSV" | "EXCEL" | "POSTGRESQL" | "MYSQL" | "MSSQL" | "REST" | "GOOGLE_SHEETS"; connectionConfig: Record<string, unknown>; }
export interface UpdateDataSourceInput { name?: string; connectionConfig?: Record<string, unknown>; }
export interface RequestActivationInput { requestNote?: string; validationRunId?: string; }
export interface ReviewActivationInput { decision: "APPROVED" | "REJECTED"; reviewNote?: string; }
export interface SetDataSourceCredentialsInput { credentials: unknown; }
export interface ActivationRequestSummary { id: string; dataSourceId: string; validationRunId: string | null; status: string; requestedAt: string; reviewedAt: string | null; requestNote: string | null; reviewNote: string | null; }
export interface DataSourceValidationResponse { dataSource: DataSourceResponse; validation: DataSourceValidationResultDto; }
export { toDataSourceResponse, type DataSourceResponse } from "./data-source-response";

const SOURCE_GRANT_PERMISSIONS = ["VIEW", "CREATE", "UPDATE", "DELETE", "EXPORT", "ADMINISTER"] as const;

@Injectable()
export class DataSourcesService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly audit?: AuthAuditService,
    @Optional() private readonly connectorExecutor?: ConnectorExecutorService,
    @Optional() private readonly openMetadata?: OpenMetadataProfilingAdapterService,
  ) {}

  private json(value: Record<string, unknown>): Record<string, unknown> {
    return JSON.parse(JSON.stringify(value)) as Record<string, unknown>;
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  private assertConnectionConfig(value: unknown): asserts value is Record<string, unknown> {
    if (!this.isRecord(value)) throw new BadRequestException("connectionConfig must be an object.");
  }

  private assertOptionalNote(value: unknown, field: string): void {
    if (value !== undefined && typeof value !== "string") {
      throw new BadRequestException(`${field} must be a string.`);
    }
  }

  private assertCreate(input: CreateDataSourceInput): void {
    if (!this.isRecord(input)) throw new BadRequestException("Request body must be an object.");
    if (typeof input.name !== "string" || !input.name.trim() || input.name.length > 160) {
      throw new BadRequestException("A source name of at most 160 characters is required.");
    }
    if (
      typeof input.connectorType !== "string" ||
      !(DATA_SOURCE_CONNECTOR_TYPES as readonly string[]).includes(input.connectorType)
    ) {
      throw new BadRequestException("connectorType must be a supported data source connector.");
    }
    this.assertConnectionConfig(input.connectionConfig);
    const boundary = assertConnectionConfigBoundary(input.connectorType, input.connectionConfig);
    if (!boundary.valid) throw new BadRequestException(boundary.errors.join(" "));
    const configValidation = validateConnectorConfiguration(input.connectorType, input.connectionConfig);
    if (!configValidation.valid) throw new BadRequestException(configValidation.errors.join(" "));
  }

  private async recordDataSourceAudit(
    actor: ResolvedCustomerActorContext,
    action: string,
    resourceId: string,
    outcome: "SUCCESS" | "FAILED" | "DENIED",
    metadata: Record<string, unknown>,
  ): Promise<void> {
    if (!this.audit) return;
    await this.audit.record({
      actorDomain: "CUSTOMER",
      actorUserId: actor.actorId,
      tenantId: actor.tenantId,
      organizationId: actor.organizationId,
      action,
      resourceType: "DataSource",
      resourceId,
      outcome,
      metadata,
    });
  }

  private async grantCreatorAdminAccess(
    tx: any,
    actor: ResolvedCustomerActorContext,
    dataSourceId: string,
    now: Date,
  ): Promise<void> {
    const assignment = await tx.roleAssignment.findFirst({
      where: {
        userId: actor.actorId,
        role: "ADMIN",
        status: "ACTIVE",
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
      },
      orderBy: { effectiveFrom: "desc" },
      select: { id: true },
    });
    if (!assignment) {
      throw new ForbiddenException("No active Admin role assignment can own data source access grants.");
    }
    const { organizationUnitIds } = getActorScopeIds(actor);
    if (organizationUnitIds.length === 0) {
      throw new ForbiddenException("A resolved OrganizationUnit scope is required.");
    }
    for (const organizationUnitId of organizationUnitIds) {
      const grant = await tx.dataSourceAccessGrant.create({
        data: {
          dataSourceId,
          organizationUnitId,
          grantedByRoleAssignmentId: assignment.id,
          status: "ACTIVE",
          effectiveFrom: now,
        },
        select: { id: true },
      });
      await tx.dataSourceAccessPermission.createMany({
        data: SOURCE_GRANT_PERMISSIONS.map((permissionCode) => ({
          accessGrantId: grant.id,
          permissionCode,
        })),
      });
    }
  }

  private buildScopeFilters(actor: ResolvedCustomerActorContext): Record<string, unknown>[] {
    const { organizationUnitIds, teamIds } = getActorScopeIds(actor);
    const scopeFilters: Record<string, unknown>[] = [];
    for (const organizationUnitId of organizationUnitIds) scopeFilters.push({ organizationUnitId });
    for (const teamId of teamIds) scopeFilters.push({ teamId });
    if (scopeFilters.length === 0) {
      throw new ForbiddenException("A resolved OrganizationUnit or Team scope is required.");
    }
    return scopeFilters;
  }

  private async requireSourceAccess(actor: ResolvedCustomerActorContext, dataSourceId: string, permission: "VIEW" | "UPDATE" | "ADMINISTER"): Promise<void> {
    if (actor.role === "SUPER_ADMIN" && actor.permissionCodes.includes("ADMINISTER")) return;
    if (!actor.permissionCodes.includes(permission)) {
      throw new ForbiddenException(`Missing required permission: ${permission}.`);
    }
    const now = new Date();
    const scopeFilters = this.buildScopeFilters(actor);
    const grant = await this.prisma.dataSourceAccessGrant.findFirst({
      where: {
        dataSourceId,
        status: "ACTIVE",
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
        AND: [{ OR: scopeFilters }],
        dataSourceAccessPermissionByAccessGrantId: { some: { permissionCode: permission } },
      },
      select: { id: true },
    });
    if (!grant) {
      throw new ForbiddenException("No active DataSourceAccessGrant permits this operation.");
    }
  }

  async list(actor: ResolvedCustomerActorContext): Promise<DataSourceResponse[]> {
    const isOrgAdmin = actor.role === "SUPER_ADMIN" && actor.permissionCodes.includes("ADMINISTER");
    if (!isOrgAdmin && !actor.permissionCodes.includes("VIEW")) {
      throw new ForbiddenException("Missing required permission: VIEW.");
    }
    const now = new Date();
    const scopeFilters = isOrgAdmin ? [] : this.buildScopeFilters(actor);
    return this.prisma.dataSource.findMany({
      where: {
        organizationId: actor.organizationId,
        ...(isOrgAdmin
          ? {}
          : {
              dataSourceAccessGrantByDataSourceId: {
                some: {
                  status: "ACTIVE",
                  effectiveFrom: { lte: now },
                  OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
                  AND: [{ OR: scopeFilters }],
                  dataSourceAccessPermissionByAccessGrantId: { some: { permissionCode: "VIEW" } },
                },
              },
            }),
      },
      select: { id: true, name: true, connectorType: true, lifecycleState: true, createdAt: true, activatedAt: true, disabledAt: true },
      orderBy: { createdAt: "desc" },
    });
  }

  private async getRecord(actor: ResolvedCustomerActorContext, id: string) {
    const source = await this.prisma.dataSource.findFirst({ where: { id, organizationId: actor.organizationId } });
    if (!source) throw new NotFoundException("Data source not found.");
    return source;
  }

  async get(actor: ResolvedCustomerActorContext, id: string): Promise<DataSourceResponse> {
    const source = await this.getRecord(actor, id);
    await this.requireSourceAccess(actor, id, "VIEW");
    return toDataSourceResponse(source);
  }

  async create(actor: ResolvedCustomerActorContext, input: CreateDataSourceInput): Promise<DataSourceResponse> {
    requireSourceManagement(actor);
    this.assertCreate(input);
    if ("credentialSecretRef" in input) throw new BadRequestException("credentialSecretRef cannot be supplied by the client.");
    if ("credentials" in input) throw new BadRequestException("Credentials must be supplied through the credentials endpoint.");
    const now = new Date();
    const created = await this.prisma.$transaction(async (tx) => {
      const createdSource = await tx.dataSource.create({
        data: {
          organizationId: actor.organizationId,
          name: input.name.trim(),
          connectorType: input.connectorType,
          lifecycleState: "DRAFT",
          connectionConfig: this.json(input.connectionConfig),
          createdByUserId: actor.actorId,
          createdAt: now,
        },
      });
      if (actor.role === "ADMIN") {
        await this.grantCreatorAdminAccess(tx, actor, createdSource.id, now);
      }
      return createdSource;
    });
    await this.recordDataSourceAudit(actor, "DATA_SOURCE_CREATED", created.id, "SUCCESS", {
      name: created.name,
      connectorType: created.connectorType,
      lifecycleState: created.lifecycleState,
    });
    return toDataSourceResponse(created);
  }

  async update(actor: ResolvedCustomerActorContext, id: string, input: UpdateDataSourceInput): Promise<DataSourceResponse> {
    requireSourceManagement(actor);
    if (!this.isRecord(input)) throw new BadRequestException("Request body must be an object.");
    const source = await this.getRecord(actor, id);
    await this.requireSourceAccess(actor, id, "UPDATE");
    if ("credentialSecretRef" in input) throw new BadRequestException("credentialSecretRef cannot be supplied by the client.");
    if ("credentials" in input) throw new BadRequestException("Credentials must be supplied through the credentials endpoint.");
    if (input.name !== undefined && (typeof input.name !== "string" || !input.name.trim() || input.name.length > 160)) {
      throw new BadRequestException("Invalid source name.");
    }
    if (input.connectionConfig !== undefined) {
      this.assertConnectionConfig(input.connectionConfig);
      const boundary = assertConnectionConfigBoundary(source.connectorType, input.connectionConfig);
      if (!boundary.valid) throw new BadRequestException(boundary.errors.join(" "));
      const configValidation = validateConnectorConfiguration(source.connectorType, input.connectionConfig);
      if (!configValidation.valid) throw new BadRequestException(configValidation.errors.join(" "));
    }
    if (
      input.connectionConfig !== undefined &&
      (source.lifecycleState === "ACTIVE" || source.lifecycleState === "DISABLED")
    ) {
      throw new BadRequestException("Connection configuration cannot be changed while a source is ACTIVE or DISABLED.");
    }
    const updated = await this.prisma.dataSource.update({
      where: { id },
      data: {
        name: input.name?.trim(),
        connectionConfig: input.connectionConfig === undefined ? undefined : this.json(input.connectionConfig),
      },
    });
    await this.recordDataSourceAudit(actor, "DATA_SOURCE_UPDATED", id, "SUCCESS", {
      changedFields: [
        ...(input.name !== undefined ? ["name"] : []),
        ...(input.connectionConfig !== undefined ? ["connectionConfig"] : []),
      ],
    });
    return toDataSourceResponse(updated);
  }

  async beginTesting(actor: ResolvedCustomerActorContext, id: string): Promise<DataSourceResponse> {
    requireSourceManagement(actor);
    await this.getRecord(actor, id);
    await this.requireSourceAccess(actor, id, "UPDATE");
    const updated = await this.prisma.dataSource.updateMany?.({
      where: { id, organizationId: actor.organizationId, lifecycleState: { in: ["DRAFT", "FAILED"] } },
      data: { lifecycleState: "TESTING" },
    });
    if (!updated || updated.count !== 1) {
      throw new BadRequestException("Only DRAFT or FAILED sources can begin testing.");
    }
    await this.recordDataSourceAudit(actor, "DATA_SOURCE_TESTING_STARTED", id, "SUCCESS", {
      lifecycleState: "TESTING",
    });
    return toDataSourceResponse(await this.getRecord(actor, id));
  }

  async validateSource(actor: ResolvedCustomerActorContext, id: string): Promise<DataSourceValidationResponse> {
    requireSourceManagement(actor);
    const source = await this.getRecord(actor, id);
    await this.requireSourceAccess(actor, id, "UPDATE");
    if (source.lifecycleState === "ACTIVE" || source.lifecycleState === "DISABLED") {
      throw new BadRequestException("Only DRAFT, TESTING, or FAILED sources can be validated.");
    }
    const validation = validateConnectorConfiguration(source.connectorType, source.connectionConfig);
    const outcome = validation.valid ? "PASSED" : "FAILED";
    const nextState: DataSourceLifecycleState = validation.valid ? "TESTING" : "FAILED";
    const now = new Date();
    const updated = await this.prisma.dataSource.updateMany?.({
      where: { id, organizationId: actor.organizationId, lifecycleState: { in: ["DRAFT", "TESTING", "FAILED"] } },
      data: { lifecycleState: nextState },
    });
    if (!updated || updated.count !== 1) {
      throw new BadRequestException("Data source state changed; retry validation.");
    }
    await this.recordDataSourceAudit(actor, "DATA_SOURCE_VALIDATED", id, "SUCCESS", {
      connectorType: source.connectorType,
      validationScope: "CONNECTOR_CONFIGURATION",
      validationOutcome: outcome,
      errorCount: validation.errors.length,
      errors: validation.errors.slice(0, 10),
    });
    return {
      dataSource: toDataSourceResponse(await this.getRecord(actor, id)),
      validation: {
        scope: "CONNECTOR_CONFIGURATION",
        outcome,
        checkedAt: now.toISOString(),
        errors: validation.errors,
      },
    };
  }

  async testConnection(
    actor: ResolvedCustomerActorContext,
    id: string,
  ): Promise<{ dataSource: DataSourceResponse; connectionTest: ConnectionTestResult }> {
    requireSourceManagement(actor);
    const source = await this.getRecord(actor, id);
    await this.requireSourceAccess(actor, id, "ADMINISTER");
    if (source.lifecycleState === "ACTIVE" || source.lifecycleState === "DISABLED") {
      throw new BadRequestException("Only DRAFT, TESTING, or FAILED sources can be connection-tested.");
    }
    const startedAt = new Date();
    const executor = this.connectorExecutor ?? new ConnectorExecutorService();
    const result = await executor.testConnection({
      dataSourceId: source.id,
      organizationId: actor.organizationId,
      connectorType: source.connectorType,
      connectionConfig: this.isRecord(source.connectionConfig) ? source.connectionConfig : {},
      credentialSecretRef: source.credentialSecretRef ?? null,
    });
    const completedAt = new Date();
    const nextState: DataSourceLifecycleState = result.success ? "TESTING" : "FAILED";
    const sanitizedMetadata = {
      connectorType: source.connectorType,
      lifecycleState: nextState,
      latencyMs: result.latencyMs,
      schemaDiscoveredCount: result.schemaDiscovered?.length ?? 0,
      ...(result.errorCode ? { errorCode: result.errorCode } : {}),
    };
    const updated = await this.prisma.dataSource.updateMany?.({
      where: {
        id: source.id,
        organizationId: actor.organizationId,
        lifecycleState: { in: ["DRAFT", "TESTING", "FAILED"] },
      },
      data: { lifecycleState: nextState },
    });
    if (!updated || updated.count !== 1) {
      throw new BadRequestException("Data source state changed; retry the connection test.");
    }
    await this.prisma.sourceValidationRun?.create?.({
      data: {
        dataSourceId: source.id,
        startedAt,
        completedAt,
        overallStatus: result.success ? "PASSED" : "FAILED",
        qualityPolicyVersion: "connection-test-v1",
        runKind: "CONNECTION",
        metadata: sanitizedMetadata,
      },
    });
    await this.recordDataSourceAudit(
      actor,
      "DATA_SOURCE_CONNECTION_TESTED",
      id,
      result.success ? "SUCCESS" : "FAILED",
      {
        connectorType: source.connectorType,
        lifecycleState: nextState,
        latencyMs: result.latencyMs,
        schemaDiscoveredCount: result.schemaDiscovered?.length ?? 0,
        ...(result.errorCode ? { errorCode: result.errorCode } : {}),
      },
    );
    return {
      dataSource: toDataSourceResponse(await this.getRecord(actor, id)),
      connectionTest: result,
    };
  }

  async setCredentials(
    actor: ResolvedCustomerActorContext,
    id: string,
    input: SetDataSourceCredentialsInput,
  ): Promise<DataSourceCredentialStatusResponse> {
    requireSourceManagement(actor);
    const body: unknown = input;
    if (!this.isRecord(body)) throw new BadRequestException("Request body must be an object.");
    if ("credentialSecretRef" in body) {
      throw new BadRequestException("credentialSecretRef cannot be supplied by the client.");
    }
    const unknownKeys = Object.keys(body).filter((key) => key !== "credentials");
    if (unknownKeys.length > 0) {
      throw new BadRequestException("Request body must contain only the credentials field.");
    }
    const credentials = validateCredentialPayload(body.credentials);
    const source = await this.getRecord(actor, id);
    await this.requireSourceAccess(actor, id, "ADMINISTER");
    if (source.lifecycleState === "DISABLED") {
      throw new BadRequestException("Credentials cannot be updated for a DISABLED data source.");
    }
    const previousRef: string | null = source.credentialSecretRef ?? null;
    const ref = await sealDataSourceCredential({
      sourceId: id,
      organizationId: actor.organizationId,
      credentials,
    });
    try {
      await this.prisma.dataSource.update({
        where: { id },
        data: { credentialSecretRef: ref },
      });
    } catch (error) {
      await removeDataSourceCredential(ref).catch(() => undefined);
      throw error;
    }
    if (previousRef && previousRef !== ref) {
      await removeDataSourceCredential(previousRef).catch(() => undefined);
    }
    await this.recordDataSourceAudit(actor, "DATA_SOURCE_CREDENTIALS_SET", id, "SUCCESS", {
      credentialStatus: "CONFIGURED",
      credentialCount: Object.keys(credentials).length,
    });
    return { dataSourceId: id, credentialStatus: "CONFIGURED" };
  }

  async getCredentialStatus(
    actor: ResolvedCustomerActorContext,
    id: string,
  ): Promise<DataSourceCredentialStatusResponse> {
    const source = await this.getRecord(actor, id);
    await this.requireSourceAccess(actor, id, "VIEW");
    return {
      dataSourceId: source.id,
      credentialStatus: source.credentialSecretRef ? "CONFIGURED" : "NOT_CONFIGURED",
    };
  }

  async listActivationRequests(
    actor: ResolvedCustomerActorContext,
    id: string,
  ): Promise<ActivationRequestSummary[]> {
    const source = await this.getRecord(actor, id);
    await this.requireSourceAccess(actor, id, "VIEW");
    const requests = await this.prisma.dataSourceActivationRequest.findMany({
      where: { dataSourceId: source.id },
      orderBy: { requestedAt: "desc" },
    });
    return requests.map((request: any) => ({
      id: request.id,
      dataSourceId: request.dataSourceId,
      validationRunId: request.validationRunId ?? null,
      status: request.status,
      requestedAt: this.toIso(request.requestedAt),
      reviewedAt: request.reviewedAt ? this.toIso(request.reviewedAt) : null,
      requestNote: request.requestNote ?? null,
      reviewNote: request.reviewNote ?? null,
    }));
  }

  async disable(actor: ResolvedCustomerActorContext, id: string): Promise<DataSourceResponse> {
    requireSourceManagement(actor);
    const source = await this.getRecord(actor, id);
    await this.requireSourceAccess(actor, id, "ADMINISTER");
    const disabled = await this.prisma.dataSource.update({
      where: { id },
      data: { lifecycleState: "DISABLED", disabledAt: new Date() },
    });
    await this.recordDataSourceAudit(actor, "DATA_SOURCE_DISABLED", id, "SUCCESS", {
      previousLifecycleState: source.lifecycleState,
      lifecycleState: "DISABLED",
    });
    return toDataSourceResponse(disabled);
  }

  async requestActivation(actor: ResolvedCustomerActorContext, id: string, input: RequestActivationInput = {}) {
    requireSourceManagement(actor);
    const body: unknown = input;
    if (!this.isRecord(body)) throw new BadRequestException("Request body must be an object.");
    this.assertOptionalNote(body.requestNote, "requestNote");
    if (body.validationRunId !== undefined && (typeof body.validationRunId !== "string" || !body.validationRunId.trim())) {
      throw new BadRequestException("validationRunId must be a non-empty string.");
    }
    const source = await this.getRecord(actor, id);
    await this.requireSourceAccess(actor, id, "ADMINISTER");
    if (source.lifecycleState !== "TESTING") {
      throw new BadRequestException("Activation can only be requested when the data source is in TESTING state.");
    }
    const validationRunId = input.validationRunId?.trim();
    if (validationRunId !== undefined) {
      const validationRun = await this.prisma.sourceValidationRun.findFirst({
        where: { id: validationRunId, dataSourceId: id, runKind: "QUALITY" },
        select: { overallStatus: true },
      });
      if (!validationRun || validationRun.overallStatus !== "PASSED") {
        throw new BadRequestException("Referenced validation run must belong to this data source, be a QUALITY run, and have PASSED status.");
      }
    }
    if (source.connectorType === "POSTGRESQL" || source.connectorType === "REST") {
      const latestConnectionRun = await this.prisma.sourceValidationRun?.findFirst?.({
        where: { dataSourceId: id, runKind: "CONNECTION" },
        orderBy: { startedAt: "desc" },
        select: { overallStatus: true },
      });
      if (!latestConnectionRun || latestConnectionRun.overallStatus !== "PASSED") {
        throw new BadRequestException("A PASSED connection test run is required before requesting activation for POSTGRESQL or REST sources.");
      }
    }
    const created = await this.prisma.dataSourceActivationRequest.create({
      data: {
        dataSourceId: id,
        requestedByUserId: actor.actorId,
        validationRunId,
        requestedAt: new Date(),
        status: "PENDING",
        requestNote: input.requestNote?.trim() || null,
      },
    });
    await this.recordDataSourceAudit(actor, "DATA_SOURCE_ACTIVATION_REQUESTED", id, "SUCCESS", {
      activationRequestId: created.id,
      validationRunId: validationRunId ?? null,
      hasRequestNote: Boolean(input.requestNote?.trim()),
    });
    return created;
  }

  private toIso(value: unknown): string {
    if (value instanceof Date) return value.toISOString();
    return typeof value === "string" ? value : "";
  }

  private async evaluateActivationGate(
    tx: any,
    actor: ResolvedCustomerActorContext,
    source: { id: string; lifecycleState: DataSourceLifecycleState },
    validationRunId: string | undefined,
    now: Date,
  ): Promise<DataSourceActivationGateResult> {
    const [physicalFields, qualityRules, mappings, validationRun] = await Promise.all([
      tx.physicalField.findMany({
        where: { dataSourceId: source.id },
        select: { fieldName: true, physicalDataType: true },
      }),
      tx.dataQualityRule.findMany({ where: { dataSourceId: source.id } }),
      tx.fieldMapping.findMany({
        where: { physicalFieldByPhysicalFieldId: { dataSourceId: source.id } },
        include: { physicalFieldByPhysicalFieldId: true, semanticVariableBySemanticVariableId: true },
      }),
      validationRunId
        ? tx.sourceValidationRun.findFirst({
            where: { id: validationRunId, dataSourceId: source.id, runKind: "QUALITY" },
            include: {
              sourceValidationResultByValidationRunId: {
                include: { dataQualityRuleByDataQualityRuleId: true },
              },
            },
          })
        : Promise.resolve(null),
    ]);

    const semanticVariables = new Map<string, SemanticVariableDescriptor>();
    for (const mapping of mappings) {
      const variable = mapping.semanticVariableBySemanticVariableId;
      if (variable) {
        semanticVariables.set(variable.id, {
          code: variable.code,
          name: variable.name,
          dataType: variable.dataType as SemanticVariableDescriptor["dataType"],
        });
      }
    }
    const mappingDefinitions = mappings.map((mapping: any) => ({
      physicalFieldName: mapping.physicalFieldByPhysicalFieldId?.fieldName ?? "",
      semanticVariableCode: mapping.semanticVariableBySemanticVariableId?.code ?? "",
    }));
    const mappingValidation = validateFieldMappings(
      physicalFields.map((field: any) => ({
        fieldName: field.fieldName,
        physicalDataType: field.physicalDataType as PhysicalFieldDescriptor["physicalDataType"],
        nullable: true,
      })),
      [...semanticVariables.values()],
      mappingDefinitions,
      [],
    );

    const validationConfigurationValid = qualityRules.length > 0 && qualityRules.every((rule: any) =>
      validateDataQualityRuleDefinition({
        ruleId: rule.id,
        ruleType: rule.ruleType,
        ruleName: rule.ruleType,
        config: rule.configuration,
        severity: "ERROR",
      } as DataQualityRuleDefinition).valid,
    );

    let validationSummary: SourceValidationRunSummary | undefined;
    if (validationRun) {
      const results: DataQualityDimensionResult[] = validationRun.sourceValidationResultByValidationRunId.map((row: any) => {
        const rule = row.dataQualityRuleByDataQualityRuleId;
        const checkedCount = Number(row.checkedCount);
        const failedCount = Number(row.failedCount);
        const details = this.isRecord(row.details) ? row.details : undefined;
        return {
          ruleId: rule?.id ?? row.dataQualityRuleId,
          ruleType: rule?.ruleType,
          ruleName: typeof details?.ruleName === "string" ? details.ruleName : (rule?.ruleType ?? "UNKNOWN"),
          passed: row.outcome === "PASSED",
          checkedCount,
          passedCount: Number(row.passedCount),
          failedCount,
          failureRate: checkedCount > 0 ? (failedCount / checkedCount) * 100 : 0,
          ...(details ? { details } : {}),
        };
      });
      const passed = results.filter((result) => result.passed).length;
      validationSummary = {
        dataSourceId: validationRun.dataSourceId,
        startedAt: this.toIso(validationRun.startedAt),
        completedAt: this.toIso(validationRun.completedAt),
        overallStatus: validationRun.overallStatus as SourceValidationRunSummary["overallStatus"],
        totalRulesChecked: results.length,
        passedRulesCount: passed,
        failedRulesCount: results.length - passed,
        results,
        configurationErrors: results.flatMap((result) =>
          typeof result.details?.configurationError === "string" ? [result.details.configurationError] : [],
        ),
        policy: {
          ...DEFAULT_DATA_QUALITY_POLICY,
          requiredDimensions: [...DEFAULT_DATA_QUALITY_POLICY.requiredDimensions],
        },
      };
    }

    return evaluateDataSourceActivationGate({
      dataSourceId: source.id,
      currentState: source.lifecycleState,
      connectionSuccessful: Boolean(validationSummary && validationSummary.results.length > 0),
      hasDiscoveredSchema: physicalFields.length > 0,
      mappedRequiredVariablesCount: mappingDefinitions.length,
      missingRequiredVariablesCount: mappingValidation.valid ? 0 : Math.max(1, mappingValidation.errors.length),
      validationSummary,
      validationConfigurationValid,
      requestedByAuthorizedAdmin: true,
      finalApproval: {
        resolvedByTrustedBackend: true,
        actorRole: "SUPER_ADMIN",
        actorId: actor.actorId,
        approvedAt: now.toISOString(),
      },
    });
  }

  async reviewActivationRequest(actor: ResolvedCustomerActorContext, id: string, requestId: string, input: ReviewActivationInput) {
    if (actor.role !== "SUPER_ADMIN" || !actor.permissionCodes.includes("ADMINISTER")) {
      throw new ForbiddenException("Only a Super Admin with ADMINISTER permission can review activation requests.");
    }
    const body: unknown = input;
    if (!this.isRecord(body)) throw new BadRequestException("Request body must be an object.");
    if (body.decision !== "APPROVED" && body.decision !== "REJECTED") {
      throw new BadRequestException("Decision must be APPROVED or REJECTED.");
    }
    this.assertOptionalNote(body.reviewNote, "reviewNote");
    const source = await this.getRecord(actor, id);
    const request = await this.prisma.dataSourceActivationRequest.findFirst({ where: { id: requestId, dataSourceId: id } });
    if (!request) throw new NotFoundException("Activation request not found.");
    if (request.status !== "PENDING") throw new BadRequestException("Only PENDING activation requests can be reviewed.");
    if (input.decision === "APPROVED" && source.lifecycleState !== "TESTING") {
      throw new BadRequestException("Data source must be in TESTING state to be activated.");
    }
    const result = await this.prisma.$transaction(async (tx) => {
      const reviewedAt = new Date();
      const consumed = await tx.dataSourceActivationRequest.updateMany({
        where: { id: requestId, dataSourceId: id, status: "PENDING" },
        data: {
          status: input.decision,
          reviewedByUserId: actor.actorId,
          reviewedAt,
          reviewNote: input.reviewNote?.trim() || null,
        },
      });
      if (consumed.count !== 1) {
        throw new BadRequestException("Only PENDING activation requests can be reviewed.");
      }
      const currentSource = await tx.dataSource.findFirst({ where: { id, organizationId: actor.organizationId } });
      if (!currentSource) throw new NotFoundException("Data source not found.");
      let updatedSource = currentSource;
      if (input.decision === "APPROVED") {
        const gate = await this.evaluateActivationGate(tx, actor, currentSource, request.validationRunId, reviewedAt);
        if (!gate.canActivate) {
          throw new BadRequestException(`Activation gate rejected the request: ${gate.blockingReasons.join(" ")}`);
        }
        const activated = await tx.dataSource.updateMany({
          where: { id, organizationId: actor.organizationId, lifecycleState: "TESTING" },
          data: { lifecycleState: "ACTIVE", activatedAt: reviewedAt, activatedByUserId: actor.actorId },
        });
        if (activated.count !== 1) {
          throw new BadRequestException("Data source is no longer in TESTING state.");
        }
        updatedSource = (await tx.dataSource.findFirst({ where: { id, organizationId: actor.organizationId } })) ?? currentSource;
      }
      const updatedRequest = await tx.dataSourceActivationRequest.findFirst({ where: { id: requestId, dataSourceId: id } });
      return { request: updatedRequest, dataSource: toDataSourceResponse(updatedSource) };
    });
    await this.recordDataSourceAudit(
      actor,
      input.decision === "APPROVED" ? "DATA_SOURCE_ACTIVATION_APPROVED" : "DATA_SOURCE_ACTIVATION_REJECTED",
      id,
      "SUCCESS",
      {
        activationRequestId: requestId,
        validationRunId: request.validationRunId ?? null,
      },
    );
    return result;
  }

  private inferPhysicalDataType(values: unknown[]): PhysicalDataType {
    const nonEmpty = values.filter((v) => v !== undefined && v !== null && String(v).trim() !== "");
    if (nonEmpty.length === 0) return "STRING";
    if (nonEmpty.every((v) => typeof v === "number" || (!Number.isNaN(Number(String(v).trim())) && Number.isFinite(Number(String(v).trim()))))) {
      return "NUMBER";
    }
    if (nonEmpty.every((v) => {
      const s = String(v).trim().toLowerCase();
      return s === "true" || s === "false";
    })) {
      return "BOOLEAN";
    }
    if (nonEmpty.every((v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v).trim()))) {
      return "DATE";
    }
    if (nonEmpty.every((v) => /^\d{4}-\d{2}-\d{2}T/.test(String(v).trim()) && Number.isFinite(Date.parse(String(v))))) {
      return "TIMESTAMP";
    }
    return "STRING";
  }

  private parseTransformDsl(raw: string | null | undefined): FieldMappingTransformation | null {
    if (!raw) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      return this.isRecord(parsed) ? (parsed as FieldMappingTransformation) : null;
    } catch {
      return null;
    }
  }

  private toPhysicalFieldResponse(row: any): PhysicalFieldRecordResponse {
    return {
      id: row.id,
      dataSourceId: row.dataSourceId,
      namespaceName: row.namespaceName ?? null,
      tableName: row.tableName ?? null,
      fieldName: row.fieldName,
      physicalDataType: row.physicalDataType,
      schemaVersion: row.schemaVersion,
      discoveredAt: this.toIso(row.discoveredAt),
    };
  }

  private toSemanticVariableResponse(row: any): SemanticVariableRecordResponse {
    return {
      id: row.id,
      organizationId: row.organizationId,
      code: row.code,
      name: row.name,
      dataType: row.dataType,
      description: row.description ?? null,
      status: row.status,
      createdAt: this.toIso(row.createdAt),
    };
  }

  private toFieldMappingVersionResponse(row: any): FieldMappingVersionResponse {
    return {
      id: row.id,
      physicalFieldId: row.physicalFieldId,
      physicalFieldName: row.physicalFieldByPhysicalFieldId?.fieldName ?? "",
      physicalDataType: row.physicalFieldByPhysicalFieldId?.physicalDataType ?? "UNKNOWN",
      semanticVariableId: row.semanticVariableId,
      semanticVariableCode: row.semanticVariableBySemanticVariableId?.code ?? "",
      semanticVariableName: row.semanticVariableBySemanticVariableId?.name ?? "",
      semanticDataType: row.semanticVariableBySemanticVariableId?.dataType ?? "STRING",
      version: row.version,
      mappingStatus: row.mappingStatus,
      transformation: this.parseTransformDsl(row.transformDsl),
      effectiveFrom: this.toIso(row.effectiveFrom),
      effectiveTo: row.effectiveTo ? this.toIso(row.effectiveTo) : null,
    };
  }

  async listPhysicalFields(actor: ResolvedCustomerActorContext, id: string): Promise<PhysicalFieldRecordResponse[]> {
    await this.getRecord(actor, id);
    await this.requireSourceAccess(actor, id, "VIEW");
    const rows = await this.prisma.physicalField.findMany({
      where: { dataSourceId: id },
      orderBy: [{ schemaVersion: "desc" }, { fieldName: "asc" }],
    });
    return rows.map((row: any) => this.toPhysicalFieldResponse(row));
  }

  async discoverPhysicalFields(
    actor: ResolvedCustomerActorContext,
    id: string,
    input: RegisterPhysicalFieldsRequest,
  ): Promise<PhysicalFieldRecordResponse[]> {
    requireSourceManagement(actor);
    await this.getRecord(actor, id);
    await this.requireSourceAccess(actor, id, "ADMINISTER");
    if (!this.isRecord(input)) throw new BadRequestException("Request body must be an object.");

    let descriptors: PhysicalFieldDescriptor[] = [];
    if (Array.isArray(input.fields) && input.fields.length > 0) {
      descriptors = [...input.fields];
    } else if (typeof input.csvContent === "string" && input.csvContent.trim().length > 0) {
      const parsed = parseUploadContent(input.csvContent);
      if (!parsed.ok) throw new BadRequestException(parsed.error);
      if (parsed.headers.length === 0) throw new BadRequestException("CSV header row is empty.");
      descriptors = parsed.headers.map((header) => ({
        fieldName: header,
        physicalDataType: this.inferPhysicalDataType(parsed.rows.map((r) => r[header])),
        nullable: parsed.rows.some((r) => r[header] === undefined || r[header] === null || r[header] === ""),
      }));
    } else {
      throw new BadRequestException("Provide either non-empty fields or csvContent for field discovery.");
    }

    const now = new Date();
    const created = await this.prisma.$transaction(async (tx) => {
      const latest = await tx.physicalField.findFirst({
        where: { dataSourceId: id },
        orderBy: { schemaVersion: "desc" },
        select: { schemaVersion: true },
      });
      const nextVersion = (latest?.schemaVersion ?? 0) + 1;
      const rows: any[] = [];
      for (const field of descriptors) {
        if (!field.fieldName?.trim()) throw new BadRequestException("Physical fieldName must be non-empty.");
        const row = await tx.physicalField.create({
          data: {
            dataSourceId: id,
            namespaceName: field.namespaceName ?? null,
            tableName: field.tableName ?? null,
            fieldName: field.fieldName.trim(),
            physicalDataType: field.physicalDataType ?? "STRING",
            schemaVersion: nextVersion,
            discoveredAt: now,
          },
        });
        rows.push(row);
      }
      return rows;
    });

    await this.recordDataSourceAudit(actor, "DATA_SOURCE_FIELDS_DISCOVERED", id, "SUCCESS", {
      fieldCount: created.length,
      schemaVersion: created[0]?.schemaVersion ?? 1,
    });
    return created.map((row) => this.toPhysicalFieldResponse(row));
  }

  async listSemanticVariables(actor: ResolvedCustomerActorContext): Promise<SemanticVariableRecordResponse[]> {
    const isOrgAdmin = actor.role === "SUPER_ADMIN" && actor.permissionCodes.includes("ADMINISTER");
    if (!isOrgAdmin && !actor.permissionCodes.includes("VIEW")) {
      throw new ForbiddenException("Missing required permission: VIEW.");
    }
    const rows = await this.prisma.semanticVariable.findMany({
      where: { organizationId: actor.organizationId },
      orderBy: { code: "asc" },
    });
    return rows.map((row: any) => this.toSemanticVariableResponse(row));
  }

  async createSemanticVariable(
    actor: ResolvedCustomerActorContext,
    input: CreateSemanticVariableRequest,
  ): Promise<SemanticVariableRecordResponse> {
    requireSourceManagement(actor);
    if (!this.isRecord(input)) throw new BadRequestException("Request body must be an object.");
    if (typeof input.code !== "string" || !input.code.trim() || input.code.trim().length > 80) {
      throw new BadRequestException("Semantic variable code (1..80 chars) is required.");
    }
    if (typeof input.name !== "string" || !input.name.trim() || input.name.trim().length > 160) {
      throw new BadRequestException("Semantic variable name (1..160 chars) is required.");
    }
    if (typeof input.dataType !== "string" || !(SEMANTIC_DATA_TYPES as readonly string[]).includes(input.dataType)) {
      throw new BadRequestException(`dataType must be one of: ${SEMANTIC_DATA_TYPES.join(", ")}.`);
    }
    const code = input.code.trim();
    const existing = await this.prisma.semanticVariable.findFirst({
      where: { organizationId: actor.organizationId, code },
      select: { id: true },
    });
    if (existing) {
      throw new BadRequestException(`Semantic variable code "${code}" already exists in this organization.`);
    }
    const created = await this.prisma.semanticVariable.create({
      data: {
        organizationId: actor.organizationId,
        code,
        name: input.name.trim(),
        dataType: input.dataType,
        description: typeof input.description === "string" && input.description.trim() ? input.description.trim() : null,
        status: "ACTIVE",
        createdAt: new Date(),
      },
    });
    await this.recordDataSourceAudit(actor, "SEMANTIC_VARIABLE_CREATED", created.id, "SUCCESS", {
      code,
      dataType: input.dataType,
    });
    return this.toSemanticVariableResponse(created);
  }

  async listFieldMappings(actor: ResolvedCustomerActorContext, id: string): Promise<FieldMappingVersionResponse[]> {
    await this.getRecord(actor, id);
    await this.requireSourceAccess(actor, id, "VIEW");
    const rows = await this.prisma.fieldMapping.findMany({
      where: { physicalFieldByPhysicalFieldId: { dataSourceId: id } },
      include: {
        physicalFieldByPhysicalFieldId: true,
        semanticVariableBySemanticVariableId: true,
      },
      orderBy: [{ version: "desc" }, { effectiveFrom: "desc" }],
    });
    return rows.map((row: any) => this.toFieldMappingVersionResponse(row));
  }

  async createFieldMapping(
    actor: ResolvedCustomerActorContext,
    id: string,
    input: {
      readonly physicalFieldName?: string;
      readonly semanticVariableCode?: string;
      readonly transformation?: FieldMappingTransformation;
      readonly mapping?: FieldMappingDefinition;
    },
  ): Promise<FieldMappingVersionResponse> {
    requireSourceManagement(actor);
    await this.getRecord(actor, id);
    await this.requireSourceAccess(actor, id, "ADMINISTER");
    if (!this.isRecord(input)) throw new BadRequestException("Request body must be an object.");

    const def: FieldMappingDefinition = this.isRecord(input.mapping)
      ? (input.mapping as unknown as FieldMappingDefinition)
      : {
          physicalFieldName: String(input.physicalFieldName ?? "").trim(),
          semanticVariableCode: String(input.semanticVariableCode ?? "").trim(),
          ...(input.transformation ? { transformation: input.transformation } : {}),
        };

    const physicalField = await this.prisma.physicalField.findFirst({
      where: { dataSourceId: id, fieldName: def.physicalFieldName },
      orderBy: { schemaVersion: "desc" },
    });
    if (!physicalField) {
      throw new NotFoundException(`Physical field "${def.physicalFieldName}" not found for this data source.`);
    }
    const semanticVariable = await this.prisma.semanticVariable.findFirst({
      where: { organizationId: actor.organizationId, code: def.semanticVariableCode },
    });
    if (!semanticVariable) {
      throw new NotFoundException(`Semantic variable "${def.semanticVariableCode}" not found in this organization.`);
    }

    const validation = validateFieldMappings(
      [{ fieldName: physicalField.fieldName, physicalDataType: physicalField.physicalDataType as PhysicalDataType, nullable: true }],
      [{ code: semanticVariable.code, name: semanticVariable.name, dataType: semanticVariable.dataType as SemanticDataType }],
      [def],
    );
    if (!validation.valid) {
      throw new BadRequestException(validation.errors.join(" "));
    }

    const now = new Date();
    const latest = await this.prisma.fieldMapping.findFirst({
      where: { physicalFieldByPhysicalFieldId: { dataSourceId: id } },
      orderBy: { version: "desc" },
      select: { version: true },
    });
    const nextVersion = (latest?.version ?? 0) + 1;

    const created = await this.prisma.fieldMapping.create({
      data: {
        physicalFieldId: physicalField.id,
        semanticVariableId: semanticVariable.id,
        createdByUserId: actor.actorId,
        version: nextVersion,
        mappingStatus: "DRAFT",
        transformDsl: def.transformation ? JSON.stringify(def.transformation) : null,
        effectiveFrom: now,
      },
      include: {
        physicalFieldByPhysicalFieldId: true,
        semanticVariableBySemanticVariableId: true,
      },
    });

    await this.recordDataSourceAudit(actor, "FIELD_MAPPING_DRAFT_CREATED", created.id, "SUCCESS", {
      dataSourceId: id,
      version: nextVersion,
      physicalFieldName: physicalField.fieldName,
      semanticVariableCode: semanticVariable.code,
    });
    return this.toFieldMappingVersionResponse(created);
  }

  async approveFieldMapping(
    actor: ResolvedCustomerActorContext,
    id: string,
    mappingId: string,
  ): Promise<FieldMappingVersionResponse> {
    requireSourceManagement(actor);
    await this.getRecord(actor, id);
    await this.requireSourceAccess(actor, id, "ADMINISTER");

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const target = await tx.fieldMapping.findFirst({
        where: { id: mappingId, physicalFieldByPhysicalFieldId: { dataSourceId: id } },
        include: {
          physicalFieldByPhysicalFieldId: true,
          semanticVariableBySemanticVariableId: true,
        },
      });
      if (!target) throw new NotFoundException("Field mapping not found.");
      if (target.mappingStatus === "SUPERSEDED") {
        throw new BadRequestException("Cannot approve a SUPERSEDED field mapping.");
      }

      const activeOthers = await tx.fieldMapping.findMany({
        where: {
          id: { not: mappingId },
          mappingStatus: "ACTIVE",
          physicalFieldByPhysicalFieldId: { dataSourceId: id },
          physicalFieldId: { not: target.physicalFieldId },
          semanticVariableId: { not: target.semanticVariableId },
        },
        include: {
          physicalFieldByPhysicalFieldId: true,
          semanticVariableBySemanticVariableId: true,
        },
      });
      const candidateSet = [...activeOthers, target];
      const validation = validateFieldMappings(
        candidateSet.map((m: any) => ({
          fieldName: m.physicalFieldByPhysicalFieldId.fieldName,
          physicalDataType: m.physicalFieldByPhysicalFieldId.physicalDataType as PhysicalDataType,
          nullable: true,
        })),
        candidateSet.map((m: any) => ({
          code: m.semanticVariableBySemanticVariableId.code,
          name: m.semanticVariableBySemanticVariableId.name,
          dataType: m.semanticVariableBySemanticVariableId.dataType as SemanticDataType,
        })),
        candidateSet.map((m: any) => {
          const transformation = this.parseTransformDsl(m.transformDsl);
          return {
            physicalFieldName: m.physicalFieldByPhysicalFieldId.fieldName,
            semanticVariableCode: m.semanticVariableBySemanticVariableId.code,
            ...(transformation ? { transformation } : {}),
          };
        }),
      );
      if (!validation.valid) {
        throw new BadRequestException(validation.errors.join(" "));
      }

      await tx.fieldMapping.updateMany({
        where: {
          id: { not: mappingId },
          mappingStatus: "ACTIVE",
          physicalFieldByPhysicalFieldId: { dataSourceId: id },
          OR: [
            { physicalFieldId: target.physicalFieldId },
            { semanticVariableId: target.semanticVariableId },
          ],
        },
        data: { mappingStatus: "SUPERSEDED", effectiveTo: now },
      });

      return tx.fieldMapping.update({
        where: { id: mappingId },
        data: { mappingStatus: "ACTIVE", effectiveTo: null },
        include: {
          physicalFieldByPhysicalFieldId: true,
          semanticVariableBySemanticVariableId: true,
        },
      });
    });

    await this.recordDataSourceAudit(actor, "FIELD_MAPPING_APPROVED", mappingId, "SUCCESS", {
      dataSourceId: id,
      version: updated.version,
      physicalFieldName: updated.physicalFieldByPhysicalFieldId?.fieldName ?? "",
      semanticVariableCode: updated.semanticVariableBySemanticVariableId?.code ?? "",
    });
    return this.toFieldMappingVersionResponse(updated);
  }

  private resolveRecordedAtIso(row: Record<string, unknown>, timestampColumn: string | undefined, fallback: Date): string {
    const candidates = [
      timestampColumn,
      "recorded_at",
      "recorded_date",
      "timestamp",
      "date",
    ].filter((c): c is string => typeof c === "string" && c.trim().length > 0);
    for (const col of candidates) {
      const raw = row[col];
      if (raw === undefined || raw === null || String(raw).trim() === "") continue;
      const text = String(raw).trim();
      const isoText = /^\d{4}-\d{2}-\d{2}$/.test(text) ? `${text}T00:00:00.000Z` : text;
      const parsed = Date.parse(isoText);
      if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
    }
    return fallback.toISOString();
  }

  async ingestCsvBatch(
    actor: ResolvedCustomerActorContext,
    id: string,
    input: IngestCsvBatchRequest,
  ): Promise<IngestCsvBatchResponse> {
    requireSourceManagement(actor);
    const source = await this.getRecord(actor, id);
    await this.requireSourceAccess(actor, id, "ADMINISTER");
    if (source.lifecycleState !== "ACTIVE") {
      throw new BadRequestException("Only ACTIVE data sources can ingest KPI batches.");
    }
    if (!this.isRecord(input) || typeof input.content !== "string" || !input.content.trim()) {
      throw new BadRequestException("CSV content is required for ingestion.");
    }

    const activeMappings = await this.prisma.fieldMapping.findMany({
      where: {
        mappingStatus: "ACTIVE",
        physicalFieldByPhysicalFieldId: { dataSourceId: id },
      },
      include: {
        physicalFieldByPhysicalFieldId: true,
        semanticVariableBySemanticVariableId: true,
      },
      orderBy: { version: "desc" },
    });
    if (activeMappings.length === 0) {
      throw new BadRequestException("At least one ACTIVE FieldMapping is required before ingesting KPI batches.");
    }

    const parsed = parseUploadContent(input.content);
    if (!parsed.ok) throw new BadRequestException(parsed.error);
    if (parsed.rows.length === 0) throw new BadRequestException("CSV content contains no data rows.");

    const now = new Date();
    const maxVersion = Math.max(...activeMappings.map((m: any) => Number(m.version) || 1));
    const values: SemanticVariableValueBatch["values"][number][] = [];

    for (const row of parsed.rows) {
      const recordedAt = this.resolveRecordedAtIso(row, input.timestampColumn, now);
      for (const mapping of activeMappings) {
        const physicalName = mapping.physicalFieldByPhysicalFieldId.fieldName;
        const semVar = mapping.semanticVariableBySemanticVariableId;
        if (semVar.dataType !== "INTEGER" && semVar.dataType !== "DECIMAL") continue;
        const transformation = this.parseTransformDsl(mapping.transformDsl) ?? undefined;
        const transformed = applyFieldMapping(row[physicalName], transformation);
        if (transformed === undefined || transformed === null || String(transformed).trim() === "") continue;
        const numeric = Number(transformed);
        if (!Number.isFinite(numeric)) {
          throw new BadRequestException(
            `Mapped numeric value for "${physicalName}" -> "${semVar.code}" is not a finite number.`,
          );
        }
        values.push({
          semanticVariableId: semVar.id,
          semanticVariableCode: semVar.code,
          recordedAt,
          numericValue: numeric,
        });
      }
    }

    if (values.length === 0) {
      throw new BadRequestException("No numeric semantic variable values were produced from the CSV using ACTIVE mappings.");
    }

    const batchId = `batch-${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`;
    const semanticBatch: SemanticVariableValueBatch = {
      batchId,
      tenantId: actor.tenantId,
      organizationId: actor.organizationId,
      dataSourceId: id,
      sourceLifecycleState: "ACTIVE",
      mappingVersionId: `map-v${maxVersion}`,
      qualityStatus: "PASSED",
      ingestedAt: now.toISOString(),
      freshnessMaxAgeHours: 48,
      values,
    };

    const persisted = await this.prisma.$transaction(async (tx) => {
      let rule = await tx.dataQualityRule.findFirst({
        where: { dataSourceId: id, status: "ACTIVE" },
        select: { id: true },
      });
      if (!rule) {
        rule = await tx.dataQualityRule.create({
          data: {
            dataSourceId: id,
            createdByUserId: actor.actorId,
            ruleType: "SCHEMA",
            configuration: { qualityPolicyVersion: "d-051-v1" },
            version: 1,
            status: "ACTIVE",
            createdAt: now,
          },
          select: { id: true },
        });
      }

      const ingestionRun = await tx.ingestionRun.create({
        data: {
          dataSourceId: id,
          startedByUserId: actor.actorId,
          runMode: "MANUAL",
          startedAt: now,
          completedAt: now,
          status: "COMPLETED",
          recordsRead: BigInt(parsed.rows.length),
          recordsAccepted: BigInt(parsed.rows.length),
          recordsRejected: BigInt(0),
          failureCode: null,
        },
        select: { id: true },
      });

      const validationRun = await tx.sourceValidationRun.create({
        data: {
          dataSourceId: id,
          ingestionRunId: ingestionRun.id,
          startedAt: now,
          completedAt: now,
          overallStatus: "PASSED",
          qualityPolicyVersion: "d-051-v1",
        },
        select: { id: true },
      });

      await tx.sourceValidationResult.create({
        data: {
          validationRunId: validationRun.id,
          dataQualityRuleId: rule.id,
          outcome: "PASSED",
          checkedCount: BigInt(values.length),
          passedCount: BigInt(values.length),
          failedCount: BigInt(0),
          details: this.json({ semanticBatches: [semanticBatch] }),
        },
      });

      return { ingestionRunId: ingestionRun.id, validationRunId: validationRun.id };
    });

    await this.recordDataSourceAudit(actor, "DATA_SOURCE_KPI_BATCH_INGESTED", persisted.ingestionRunId, "SUCCESS", {
      dataSourceId: id,
      batchId,
      validationRunId: persisted.validationRunId,
      mappingVersion: maxVersion,
      rowsRead: parsed.rows.length,
      valuesEmitted: values.length,
    });

    return {
      batchId,
      ingestionRunId: persisted.ingestionRunId,
      validationRunId: persisted.validationRunId,
      overallStatus: "PASSED",
      mappingVersion: maxVersion,
      rowsRead: parsed.rows.length,
      valuesEmitted: values.length,
    };
  }

  async listQualityRules(actor: ResolvedCustomerActorContext, id: string) {
    await this.getRecord(actor, id);
    await this.requireSourceAccess(actor, id, "VIEW");
    return this.prisma.dataQualityRule.findMany({
      where: { dataSourceId: id },
      orderBy: [{ version: "desc" }, { createdAt: "desc" }],
    });
  }

  async createQualityRule(
    actor: ResolvedCustomerActorContext,
    id: string,
    input: {
      readonly ruleType?: DataQualityRuleDefinition["ruleType"];
      readonly ruleName?: string;
      readonly config?: DataQualityRuleDefinition["config"];
      readonly severity?: "ERROR" | "WARNING";
    },
  ) {
    requireSourceManagement(actor);
    await this.getRecord(actor, id);
    await this.requireSourceAccess(actor, id, "ADMINISTER");
    if (!this.isRecord(input) || typeof input.ruleType !== "string" || !this.isRecord(input.config)) {
      throw new BadRequestException("ruleType and config are required.");
    }
    const ruleName =
      typeof input.ruleName === "string" && input.ruleName.trim().length > 0
        ? input.ruleName.trim()
        : input.ruleType;
    const severity = input.severity === "WARNING" ? "WARNING" : "ERROR";
    const validation = validateDataQualityRuleDefinition({
      ruleId: "pending",
      ruleType: input.ruleType,
      ruleName,
      config: input.config as DataQualityRuleDefinition["config"],
      severity,
    } as DataQualityRuleDefinition);
    if (!validation.valid) {
      throw new BadRequestException(validation.errors.join(" "));
    }

    const existing = await this.prisma.dataQualityRule.findMany({
      where: { dataSourceId: id, ruleType: input.ruleType },
      select: { version: true },
    });
    const nextVersion = existing.reduce((max: number, row: any) => Math.max(max, Number(row.version ?? 0)), 0) + 1;

    const created = await this.prisma.dataQualityRule.create({
      data: {
        dataSourceId: id,
        createdByUserId: actor.actorId,
        ruleType: input.ruleType,
        configuration: this.json(input.config),
        version: nextVersion,
        status: "ACTIVE",
        createdAt: new Date(),
      },
    });
    await this.recordDataSourceAudit(actor, "DATA_QUALITY_RULE_CREATED", created.id, "SUCCESS", {
      dataSourceId: id,
      ruleType: input.ruleType,
      version: nextVersion,
    });
    return created;
  }

  async runOpenMetadataQualityValidation(actor: ResolvedCustomerActorContext, id: string) {
    requireSourceManagement(actor);
    const source = await this.getRecord(actor, id);
    await this.requireSourceAccess(actor, id, "ADMINISTER");
    if (source.lifecycleState === "DISABLED") {
      throw new BadRequestException("Quality validation cannot run for a DISABLED data source.");
    }
    const rules = await this.prisma.dataQualityRule.findMany({
      where: { dataSourceId: id, status: "ACTIVE" },
      orderBy: [{ version: "desc" }, { createdAt: "desc" }],
    });
    if (rules.length === 0) {
      throw new BadRequestException("At least one ACTIVE DataQualityRule is required before running quality validation.");
    }
    const adapter = this.openMetadata ?? new OpenMetadataProfilingAdapterService();
    const startedAt = new Date();
    let adapterResults: readonly DataQualityDimensionResult[];
    try {
      const profiled = await adapter.profile({
        dataSourceId: source.id,
        connectorType: source.connectorType,
      });
      adapterResults = profiled.results;
    } catch (error: unknown) {
      const operational =
        error instanceof OpenMetadataOperationalError
          ? error
          : new OpenMetadataOperationalError("UNREACHABLE", "OpenMetadata profiling failed.");
      await this.recordDataSourceAudit(actor, "DATA_SOURCE_PROFILING_FAILED", id, "FAILED", {
        dataSourceId: id,
        provider: "OPENMETADATA",
        operationalFailure: true,
        errorCode: operational.code,
        ...(operational.httpStatus ? { httpStatus: operational.httpStatus } : {}),
      });
      throw new ServiceUnavailableException(
        `OpenMetadata profiling is unavailable (${operational.code}): ${operational.message}`,
      );
    }
    const rulesByType = new Map<string, any>();
    for (const rule of rules) {
      if (!rulesByType.has(rule.ruleType)) rulesByType.set(rule.ruleType, rule);
    }
    const mappedResults: DataQualityDimensionResult[] = [];
    for (const result of adapterResults) {
      const rule = rulesByType.get(result.ruleType);
      if (!rule) continue;
      mappedResults.push({
        ...result,
        ruleId: rule.id,
        ruleName: rule.ruleType,
      });
    }
    if (mappedResults.length === 0) {
      throw new BadRequestException(
        "No ACTIVE DataQualityRule matches the quality dimensions returned by OpenMetadata.",
      );
    }
    const passedRules = mappedResults.filter((result) => result.passed).length;
    const presentDimensions = new Set(mappedResults.map((result) => result.ruleType));
    const missingRequiredDimensions = DEFAULT_DATA_QUALITY_POLICY.requiredDimensions.filter(
      (dimension) => !presentDimensions.has(dimension),
    );
    const overallStatus =
      passedRules === mappedResults.length && missingRequiredDimensions.length === 0
        ? "PASSED"
        : "FAILED";
    const completedAt = new Date();
    const summary: SourceValidationRunSummary = {
      dataSourceId: id,
      startedAt: startedAt.toISOString(),
      completedAt: completedAt.toISOString(),
      overallStatus,
      totalRulesChecked: mappedResults.length,
      passedRulesCount: passedRules,
      failedRulesCount: mappedResults.length - passedRules,
      results: mappedResults,
      policy: {
        ...DEFAULT_DATA_QUALITY_POLICY,
        requiredDimensions: [...DEFAULT_DATA_QUALITY_POLICY.requiredDimensions],
      },
    };
    const run = await this.prisma.$transaction(async (tx) => {
      const createdRun = await tx.sourceValidationRun.create({
        data: {
          dataSourceId: id,
          startedAt,
          completedAt,
          overallStatus,
          qualityPolicyVersion: "openmetadata-d-046-v1",
        },
        select: { id: true },
      });
      for (const result of mappedResults) {
        await tx.sourceValidationResult.create({
          data: {
            validationRunId: createdRun.id,
            dataQualityRuleId: result.ruleId,
            outcome: result.passed ? "PASSED" : "FAILED",
            checkedCount: BigInt(result.checkedCount),
            passedCount: BigInt(result.passedCount),
            failedCount: BigInt(result.failedCount),
            details: this.json({
              ruleName: result.ruleName,
              failureRate: result.failureRate,
              source: "OPENMETADATA",
              ...(result.details ?? {}),
            }),
          },
        });
      }
      return createdRun;
    });
    await this.recordDataSourceAudit(actor, "DATA_SOURCE_QUALITY_VALIDATION_RUN", run.id, "SUCCESS", {
      dataSourceId: id,
      provider: "OPENMETADATA",
      overallStatus,
      totalRulesChecked: mappedResults.length,
      passedRulesCount: passedRules,
    });
    return { validationRunId: run.id, summary };
  }

  async runQualityValidation(
    actor: ResolvedCustomerActorContext,
    id: string,
    input: { readonly content?: string; readonly severity?: "ERROR" | "WARNING" },
  ) {
    requireSourceManagement(actor);
    await this.getRecord(actor, id);
    await this.requireSourceAccess(actor, id, "ADMINISTER");
    if (!this.isRecord(input) || typeof input.content !== "string" || input.content.trim().length === 0) {
      throw new BadRequestException("CSV content is required.");
    }
    const parsed = parseUploadContent(input.content);
    if (!parsed.ok) {
      throw new BadRequestException(parsed.error);
    }

    const rules = await this.prisma.dataQualityRule.findMany({
      where: { dataSourceId: id, status: "ACTIVE" },
      orderBy: [{ createdAt: "asc" }],
    });
    if (rules.length === 0) {
      throw new BadRequestException("At least one ACTIVE DataQualityRule is required before running quality validation.");
    }

    const severity = input.severity === "WARNING" ? "WARNING" : "ERROR";
    const ruleDefs: DataQualityRuleDefinition[] = rules.map((r: any) => ({
      ruleId: r.id,
      ruleType: r.ruleType,
      ruleName: r.ruleType,
      config: r.configuration,
      severity,
    }));

    const summary = executeValidationSuite(id, parsed.rows, ruleDefs, DEFAULT_DATA_QUALITY_POLICY);
    const now = new Date();
    const run = await this.prisma.$transaction(async (tx) => {
      const createdRun = await tx.sourceValidationRun.create({
        data: {
          dataSourceId: id,
          startedAt: new Date(summary.startedAt),
          completedAt: now,
          overallStatus: summary.overallStatus,
          qualityPolicyVersion: "d-051-v1",
        },
        select: { id: true },
      });

      for (const result of summary.results) {
        await tx.sourceValidationResult.create({
          data: {
            validationRunId: createdRun.id,
            dataQualityRuleId: result.ruleId,
            outcome: result.passed ? "PASSED" : "FAILED",
            checkedCount: BigInt(result.checkedCount),
            passedCount: BigInt(result.passedCount),
            failedCount: BigInt(result.failedCount),
            details: this.json({
              ruleName: result.ruleName,
              failureRate: result.failureRate,
            }),
          },
        });
      }

      return createdRun;
    });

    await this.recordDataSourceAudit(actor, "DATA_SOURCE_QUALITY_VALIDATION_RUN", run.id, "SUCCESS", {
      dataSourceId: id,
      overallStatus: summary.overallStatus,
      totalRulesChecked: summary.totalRulesChecked,
      passedRulesCount: summary.passedRulesCount,
    });

    return { validationRunId: run.id, summary };
  }
}
