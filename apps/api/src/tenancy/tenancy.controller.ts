import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from "@nestjs/common";
import type {
  OrganizationUnitNodeDto,
  ResolvedCustomerActorContext,
  ResolvedPlatformActorContext,
  TeamScopeDto,
  TenantSummaryDto,
} from "@nuweraa/shared";
import {
  CurrentCustomerActor,
  CurrentPlatformActor,
  CustomerAuthenticated,
  PlatformAuthenticated,
  RequireCustomerPermission,
  RequireCustomerRoles,
  RequirePlatformPermission,
  RequirePlatformRoles,
} from "../auth";
import {
  CreateAndProvisionTenantDto,
  CreateOrganizationUnitDto,
  CreateTeamDto,
  CustomerOrganizationContextResponse,
  ProvisionedTenantResult,
  RequestTenantDeletionDto,
  TenancyService,
  TenantDeletionRequestDto,
  TransitionTenantLifecycleDto,
} from "./tenancy.service";

@PlatformAuthenticated()
@Controller("platform/tenants")
export class PlatformTenancyController {
  constructor(private readonly tenancy: TenancyService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePlatformRoles("PLATFORM_SUPER_ADMIN")
  @RequirePlatformPermission("ADMINISTER")
  public async createAndProvisionTenant(
    @CurrentPlatformActor() actor: ResolvedPlatformActorContext,
    @Body() body: CreateAndProvisionTenantDto,
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<ProvisionedTenantResult> {
    return this.tenancy.createAndProvisionTenant(actor, {
      ...body,
      correlationId: body?.correlationId ?? correlationId,
    });
  }

  @Get()
  @RequirePlatformRoles(
    "PLATFORM_SUPER_ADMIN",
    "SUPPORT_AGENT",
    "OPERATIONS_AGENT",
  )
  @RequirePlatformPermission("VIEW")
  public async listTenants(
    @CurrentPlatformActor() actor: ResolvedPlatformActorContext,
  ): Promise<TenantSummaryDto[]> {
    return this.tenancy.listTenants(actor);
  }

  @Get(":tenantId")
  @RequirePlatformRoles(
    "PLATFORM_SUPER_ADMIN",
    "SUPPORT_AGENT",
    "OPERATIONS_AGENT",
  )
  @RequirePlatformPermission("VIEW")
  public async getTenantDetail(
    @CurrentPlatformActor() actor: ResolvedPlatformActorContext,
    @Param("tenantId") tenantId: string,
  ): Promise<TenantSummaryDto> {
    return this.tenancy.getTenantDetail(actor, tenantId);
  }

  @Patch(":tenantId/lifecycle")
  @RequirePlatformRoles("PLATFORM_SUPER_ADMIN")
  @RequirePlatformPermission("ADMINISTER")
  public async transitionTenantLifecycle(
    @CurrentPlatformActor() actor: ResolvedPlatformActorContext,
    @Param("tenantId") tenantId: string,
    @Body() body: TransitionTenantLifecycleDto,
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<TenantSummaryDto> {
    return this.tenancy.transitionTenantLifecycle(actor, tenantId, {
      ...body,
      correlationId: body?.correlationId ?? correlationId,
    });
  }

  @Post(":tenantId/deletion-requests")
  @HttpCode(HttpStatus.CREATED)
  @RequirePlatformRoles("PLATFORM_SUPER_ADMIN")
  @RequirePlatformPermission("ADMINISTER")
  public async requestTenantDeletion(
    @CurrentPlatformActor() actor: ResolvedPlatformActorContext,
    @Param("tenantId") tenantId: string,
    @Body() body: RequestTenantDeletionDto,
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<TenantDeletionRequestDto> {
    return this.tenancy.requestTenantDeletion(actor, tenantId, {
      ...body,
      correlationId: body?.correlationId ?? correlationId,
    });
  }

  @Post(":tenantId/deletion-requests/:deletionRequestId/execute")
  @RequirePlatformRoles("PLATFORM_SUPER_ADMIN")
  @RequirePlatformPermission("DELETE")
  public async executePermanentTenantDeletion(
    @CurrentPlatformActor() actor: ResolvedPlatformActorContext,
    @Param("tenantId") tenantId: string,
    @Param("deletionRequestId") deletionRequestId: string,
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<never> {
    return this.tenancy.executePermanentTenantDeletion(
      actor,
      tenantId,
      deletionRequestId,
      correlationId,
    );
  }
}

@CustomerAuthenticated()
@Controller("customer/organization")
export class CustomerOrganizationController {
  constructor(private readonly tenancy: TenancyService) {}

  @Get()
  @RequireCustomerRoles("SUPER_ADMIN", "ADMIN", "TEAM_LEADER", "MEMBER")
  @RequireCustomerPermission("VIEW")
  public async getOrganizationContext(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
  ): Promise<CustomerOrganizationContextResponse> {
    return this.tenancy.getOrganizationContext(actor);
  }

  @Get("units")
  @RequireCustomerRoles("SUPER_ADMIN", "ADMIN", "TEAM_LEADER", "MEMBER")
  @RequireCustomerPermission("VIEW")
  public async listOrganizationUnits(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
  ): Promise<OrganizationUnitNodeDto[]> {
    return this.tenancy.listOrganizationUnits(actor);
  }

  @Post("units")
  @HttpCode(HttpStatus.CREATED)
  @RequireCustomerRoles("SUPER_ADMIN")
  @RequireCustomerPermission("ADMINISTER")
  public async createOrganizationUnit(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Body() body: CreateOrganizationUnitDto,
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<OrganizationUnitNodeDto> {
    return this.tenancy.createOrganizationUnit(actor, {
      ...body,
      correlationId: body?.correlationId ?? correlationId,
    });
  }

  @Get("teams")
  @RequireCustomerRoles("SUPER_ADMIN", "ADMIN", "TEAM_LEADER", "MEMBER")
  @RequireCustomerPermission("VIEW")
  public async listTeams(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
  ): Promise<TeamScopeDto[]> {
    return this.tenancy.listTeams(actor);
  }

  @Post("teams")
  @HttpCode(HttpStatus.CREATED)
  @RequireCustomerRoles("SUPER_ADMIN", "ADMIN")
  @RequireCustomerPermission("CREATE")
  public async createTeam(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Body() body: CreateTeamDto,
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<TeamScopeDto> {
    return this.tenancy.createTeam(actor, {
      ...body,
      correlationId: body?.correlationId ?? correlationId,
    });
  }
}
