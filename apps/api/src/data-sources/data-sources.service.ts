import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { ResolvedCustomerActorContext } from "@nuweraa/shared";
import { PrismaService } from "./prisma.service";
import { getActorScopeIds, requireSourceManagement } from "./customer-context";
import type { Prisma } from "../../../../generated/prisma/client";
import { toDataSourceResponse, type DataSourceResponse } from "./data-source-response";

export interface CreateDataSourceInput { name: string; connectorType: "CSV" | "EXCEL" | "POSTGRESQL" | "MYSQL" | "MSSQL" | "REST" | "GOOGLE_SHEETS"; connectionConfig: Record<string, unknown>; }
export interface UpdateDataSourceInput { name?: string; connectionConfig?: Record<string, unknown>; }
export interface RequestActivationInput { requestNote?: string; validationRunId?: string; }
export interface ReviewActivationInput { decision: "APPROVED" | "REJECTED"; reviewNote?: string; }
export { toDataSourceResponse, type DataSourceResponse } from "./data-source-response";

@Injectable()
export class DataSourcesService {
  constructor(private readonly prisma: PrismaService) {}
  private json(value: Record<string, unknown>): Prisma.InputJsonValue { return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue; }
  private assertCreate(input: CreateDataSourceInput): void { if (!input.name?.trim() || input.name.length > 160) throw new BadRequestException("A source name of at most 160 characters is required."); if (!input.connectionConfig || Array.isArray(input.connectionConfig)) throw new BadRequestException("connectionConfig must be an object."); }
  private buildScopeFilters(actor: ResolvedCustomerActorContext): Prisma.DataSourceAccessGrantWhereInput[] {
    const { organizationUnitId, teamId } = getActorScopeIds(actor);
    const scopeFilters: Prisma.DataSourceAccessGrantWhereInput[] = [];
    if (organizationUnitId) scopeFilters.push({ organizationUnitId });
    if (teamId) scopeFilters.push({ teamId });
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
  private async getRecord(actor: ResolvedCustomerActorContext, id: string) { const source=await this.prisma.dataSource.findFirst({ where:{id,organizationId:actor.organizationId} }); if(!source) throw new NotFoundException("Data source not found."); return source; }
  async get(actor: ResolvedCustomerActorContext, id: string): Promise<DataSourceResponse> { const source = await this.getRecord(actor, id); await this.requireSourceAccess(actor, id, "VIEW"); return toDataSourceResponse(source); }
  async create(actor: ResolvedCustomerActorContext,input:CreateDataSourceInput): Promise<DataSourceResponse> { requireSourceManagement(actor);this.assertCreate(input);if("credentialSecretRef" in input)throw new BadRequestException("credentialSecretRef cannot be supplied by the client.");return toDataSourceResponse(await this.prisma.dataSource.create({data:{organizationId:actor.organizationId,name:input.name.trim(),connectorType:input.connectorType,lifecycleState:"DRAFT",connectionConfig:this.json(input.connectionConfig),createdByUserId:actor.actorId,createdAt:new Date()}})); }
  async update(actor: ResolvedCustomerActorContext,id:string,input:UpdateDataSourceInput): Promise<DataSourceResponse> { requireSourceManagement(actor);await this.getRecord(actor,id);await this.requireSourceAccess(actor,id,"UPDATE");if("credentialSecretRef" in input)throw new BadRequestException("credentialSecretRef cannot be supplied by the client.");if(input.name!==undefined&&(!input.name.trim()||input.name.length>160))throw new BadRequestException("Invalid source name.");if(input.connectionConfig!==undefined&&(!input.connectionConfig||Array.isArray(input.connectionConfig)))throw new BadRequestException("connectionConfig must be an object.");return toDataSourceResponse(await this.prisma.dataSource.update({where:{id},data:{name:input.name?.trim(),connectionConfig:input.connectionConfig===undefined?undefined:this.json(input.connectionConfig)}})); }
  async beginTesting(actor: ResolvedCustomerActorContext,id:string): Promise<DataSourceResponse> { requireSourceManagement(actor);const source=await this.getRecord(actor,id);await this.requireSourceAccess(actor,id,"UPDATE");if(source.lifecycleState!=="DRAFT"&&source.lifecycleState!=="FAILED")throw new BadRequestException("Only DRAFT or FAILED sources can begin testing.");return toDataSourceResponse(await this.prisma.dataSource.update({where:{id},data:{lifecycleState:"TESTING"}})); }
  async disable(actor: ResolvedCustomerActorContext,id:string): Promise<DataSourceResponse> { requireSourceManagement(actor);await this.getRecord(actor,id);await this.requireSourceAccess(actor,id,"ADMINISTER");return toDataSourceResponse(await this.prisma.dataSource.update({where:{id},data:{lifecycleState:"DISABLED",disabledAt:new Date()}})); }
  async requestActivation(actor: ResolvedCustomerActorContext, id: string, input: RequestActivationInput = {}) {
    requireSourceManagement(actor);
    const source = await this.getRecord(actor, id);
    await this.requireSourceAccess(actor, id, "ADMINISTER");
    if (source.lifecycleState !== "TESTING") {
      throw new BadRequestException("Activation can only be requested when the data source is in TESTING state.");
    }
    return this.prisma.dataSourceActivationRequest.create({
      data: {
        dataSourceId: id,
        requestedByUserId: actor.actorId,
        validationRunId: input.validationRunId,
        requestedAt: new Date(),
        status: "PENDING",
        requestNote: input.requestNote?.trim() || null,
      },
    });
  }
  async reviewActivationRequest(actor: ResolvedCustomerActorContext, id: string, requestId: string, input: ReviewActivationInput) {
    if (actor.role !== "SUPER_ADMIN" || !actor.permissionCodes.includes("ADMINISTER")) {
      throw new ForbiddenException("Only a Super Admin with ADMINISTER permission can review activation requests.");
    }
    if (input.decision !== "APPROVED" && input.decision !== "REJECTED") {
      throw new BadRequestException("Decision must be APPROVED or REJECTED.");
    }
    const source = await this.getRecord(actor, id);
    const request = await this.prisma.dataSourceActivationRequest.findFirst({ where: { id: requestId, dataSourceId: id } });
    if (!request) throw new NotFoundException("Activation request not found.");
    if (request.status !== "PENDING") throw new BadRequestException("Only PENDING activation requests can be reviewed.");
    if (input.decision === "APPROVED") {
      if (source.lifecycleState !== "TESTING") {
        throw new BadRequestException("Data source must be in TESTING state to be activated.");
      }
      if (!request.validationRunId) {
        throw new BadRequestException("Activation approval requires a linked validationRunId.");
      }
      const validationRun = await this.prisma.sourceValidationRun.findFirst({
        where: { id: request.validationRunId, dataSourceId: id },
        select: { overallStatus: true },
      });
      if (!validationRun || validationRun.overallStatus !== "PASSED") {
        throw new BadRequestException("Referenced validation run did not pass required quality checks.");
      }
    }
    return this.prisma.$transaction(async (tx) => {
      const updatedRequest = await tx.dataSourceActivationRequest.update({
        where: { id: requestId },
        data: {
          status: input.decision,
          reviewedByUserId: actor.actorId,
          reviewedAt: new Date(),
          reviewNote: input.reviewNote?.trim() || null,
        },
      });
      const updatedSource = input.decision === "APPROVED"
        ? await tx.dataSource.update({ where: { id }, data: { lifecycleState: "ACTIVE", activatedAt: new Date() } })
        : source;
      return { request: updatedRequest, dataSource: toDataSourceResponse(updatedSource) };
    });
  }
}
