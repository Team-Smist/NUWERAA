import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import {
  assertConnectionConfigBoundary,
  DEFAULT_DATA_QUALITY_POLICY,
  evaluateDataSourceActivationGate,
  validateConnectorConfiguration,
  validateDataQualityRuleDefinition,
  validateFieldMappings,
  DATA_SOURCE_CONNECTOR_TYPES,
  type DataQualityDimensionResult,
  type DataQualityRuleDefinition,
  type DataSourceActivationGateResult,
  type DataSourceCredentialStatusResponse,
  type DataSourceLifecycleState,
  type DataSourceValidationResultDto,
  type PhysicalFieldDescriptor,
  type ResolvedCustomerActorContext,
  type SemanticVariableDescriptor,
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
        where: { id: validationRunId, dataSourceId: id },
        select: { overallStatus: true },
      });
      if (!validationRun || validationRun.overallStatus !== "PASSED") {
        throw new BadRequestException("Referenced validation run must belong to this data source and have PASSED status.");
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
            where: { id: validationRunId, dataSourceId: source.id },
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
}
