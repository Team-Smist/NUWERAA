import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import {
  DEFAULT_DATA_QUALITY_POLICY,
  evaluateDataSourceActivationGate,
  validateDataQualityRuleDefinition,
  validateFieldMappings,
  type DataQualityDimensionResult,
  type DataQualityRuleDefinition,
  type DataSourceActivationGateResult,
  type DataSourceLifecycleState,
  type PhysicalFieldDescriptor,
  type ResolvedCustomerActorContext,
  type SemanticVariableDescriptor,
  type SourceValidationRunSummary,
} from "@nuweraa/shared";
import { PrismaService } from "../prisma/prisma.service";
import { getActorScopeIds, requireSourceManagement } from "./customer-context";
import { toDataSourceResponse, type DataSourceResponse } from "./data-source-response";

export interface CreateDataSourceInput { name: string; connectorType: "CSV" | "EXCEL" | "POSTGRESQL" | "MYSQL" | "MSSQL" | "REST" | "GOOGLE_SHEETS"; connectionConfig: Record<string, unknown>; }
export interface UpdateDataSourceInput { name?: string; connectionConfig?: Record<string, unknown>; }
export interface RequestActivationInput { requestNote?: string; validationRunId?: string; }
export interface ReviewActivationInput { decision: "APPROVED" | "REJECTED"; reviewNote?: string; }
export { toDataSourceResponse, type DataSourceResponse } from "./data-source-response";

@Injectable()
export class DataSourcesService {
  constructor(private readonly prisma: PrismaService) {}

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
    this.assertConnectionConfig(input.connectionConfig);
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
    return toDataSourceResponse(
      await this.prisma.dataSource.create({
        data: {
          organizationId: actor.organizationId,
          name: input.name.trim(),
          connectorType: input.connectorType,
          lifecycleState: "DRAFT",
          connectionConfig: this.json(input.connectionConfig),
          createdByUserId: actor.actorId,
          createdAt: new Date(),
        },
      }),
    );
  }

  async update(actor: ResolvedCustomerActorContext, id: string, input: UpdateDataSourceInput): Promise<DataSourceResponse> {
    requireSourceManagement(actor);
    if (!this.isRecord(input)) throw new BadRequestException("Request body must be an object.");
    await this.getRecord(actor, id);
    await this.requireSourceAccess(actor, id, "UPDATE");
    if ("credentialSecretRef" in input) throw new BadRequestException("credentialSecretRef cannot be supplied by the client.");
    if (input.name !== undefined && (typeof input.name !== "string" || !input.name.trim() || input.name.length > 160)) {
      throw new BadRequestException("Invalid source name.");
    }
    if (input.connectionConfig !== undefined) this.assertConnectionConfig(input.connectionConfig);
    return toDataSourceResponse(
      await this.prisma.dataSource.update({
        where: { id },
        data: {
          name: input.name?.trim(),
          connectionConfig: input.connectionConfig === undefined ? undefined : this.json(input.connectionConfig),
        },
      }),
    );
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
    return toDataSourceResponse(await this.getRecord(actor, id));
  }

  async disable(actor: ResolvedCustomerActorContext, id: string): Promise<DataSourceResponse> {
    requireSourceManagement(actor);
    await this.getRecord(actor, id);
    await this.requireSourceAccess(actor, id, "ADMINISTER");
    return toDataSourceResponse(
      await this.prisma.dataSource.update({ where: { id }, data: { lifecycleState: "DISABLED", disabledAt: new Date() } }),
    );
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
    return this.prisma.dataSourceActivationRequest.create({
      data: {
        dataSourceId: id,
        requestedByUserId: actor.actorId,
        validationRunId,
        requestedAt: new Date(),
        status: "PENDING",
        requestNote: input.requestNote?.trim() || null,
      },
    });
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
    return this.prisma.$transaction(async (tx) => {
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
  }
}
