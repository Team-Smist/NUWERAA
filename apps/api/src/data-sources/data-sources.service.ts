import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { ResolvedCustomerActorContext } from "@nuweraa/shared";
import { PrismaService } from "./prisma.service";
import { requireSourceManagement } from "./customer-context";
import type { Prisma } from "../../../../generated/prisma/client";

export interface CreateDataSourceInput { name: string; connectorType: "CSV" | "EXCEL" | "POSTGRESQL" | "MYSQL" | "MSSQL" | "REST" | "GOOGLE_SHEETS"; connectionConfig: Record<string, unknown>; credentialSecretRef?: string; }
export interface UpdateDataSourceInput { name?: string; connectionConfig?: Record<string, unknown>; credentialSecretRef?: string | null; }

@Injectable()
export class DataSourcesService {
  constructor(private readonly prisma: PrismaService) {}
  private json(value: Record<string, unknown>): Prisma.InputJsonValue { return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue; }
  private assertCreate(input: CreateDataSourceInput): void { if (!input.name.trim() || input.name.length > 160) throw new BadRequestException("A source name of at most 160 characters is required."); if (!input.connectionConfig || Array.isArray(input.connectionConfig)) throw new BadRequestException("connectionConfig must be an object."); }
  async list(actor: ResolvedCustomerActorContext) { return this.prisma.dataSource.findMany({ where: { organizationId: actor.organizationId }, select: { id: true, name: true, connectorType: true, lifecycleState: true, createdAt: true, activatedAt: true, disabledAt: true }, orderBy: { createdAt: "desc" } }); }
  async get(actor: ResolvedCustomerActorContext, id: string) { const source=await this.prisma.dataSource.findFirst({ where:{id,organizationId:actor.organizationId} }); if(!source) throw new NotFoundException("Data source not found."); return source; }
  async create(actor: ResolvedCustomerActorContext,input:CreateDataSourceInput) { requireSourceManagement(actor);this.assertCreate(input);return this.prisma.dataSource.create({data:{organizationId:actor.organizationId,name:input.name.trim(),connectorType:input.connectorType,lifecycleState:"DRAFT",connectionConfig:this.json(input.connectionConfig),credentialSecretRef:input.credentialSecretRef,createdByUserId:actor.actorId,createdAt:new Date()}}); }
  async update(actor: ResolvedCustomerActorContext,id:string,input:UpdateDataSourceInput) { requireSourceManagement(actor);await this.get(actor,id);if(input.name!==undefined&&(!input.name.trim()||input.name.length>160))throw new BadRequestException("Invalid source name.");if(input.connectionConfig!==undefined&&(Array.isArray(input.connectionConfig)||input.connectionConfig===null))throw new BadRequestException("connectionConfig must be an object.");return this.prisma.dataSource.update({where:{id},data:{name:input.name?.trim(),connectionConfig:input.connectionConfig===undefined?undefined:this.json(input.connectionConfig),credentialSecretRef:input.credentialSecretRef}}); }
  async beginTesting(actor: ResolvedCustomerActorContext,id:string) { requireSourceManagement(actor);const source=await this.get(actor,id);if(source.lifecycleState!=="DRAFT"&&source.lifecycleState!=="FAILED")throw new BadRequestException("Only DRAFT or FAILED sources can begin testing.");return this.prisma.dataSource.update({where:{id},data:{lifecycleState:"TESTING"}}); }
  async disable(actor: ResolvedCustomerActorContext,id:string) { requireSourceManagement(actor);await this.get(actor,id);return this.prisma.dataSource.update({where:{id},data:{lifecycleState:"DISABLED",disabledAt:new Date()}}); }
}
