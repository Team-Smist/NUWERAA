import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from "@nestjs/common";
import type {
  CreateOperationalIncidentRequestDto,
  ExecuteOperationalIncidentActionRequestDto,
  OperationalIncidentAdvisoryResponseDto,
  OperationalIncidentListResponseDto,
  OperationalIncidentViewDto,
  PlatformOperationalActionRequestDto,
  PlatformOperationalActionResponseDto,
  PlatformRuntimeOverviewDto,
  ResolvedPlatformActorContext,
} from "@nuweraa/shared";
import {
  CurrentPlatformActor,
  RequirePlatformPermission,
  RequirePlatformRoles,
} from "../auth/decorators";
import { PlatformIncidentsService } from "./platform-incidents.service";
import { PlatformOperationsService } from "./platform-operations.service";

@Controller("platform/operations")
export class PlatformOperationsController {
  constructor(
    private readonly operations: PlatformOperationsService,
    private readonly incidents: PlatformIncidentsService,
  ) {}

  @RequirePlatformRoles(
    "PLATFORM_SUPER_ADMIN",
    "OPERATIONS_AGENT",
    "SUPPORT_AGENT",
  )
  @RequirePlatformPermission("VIEW")
  @Get("runtime")
  @HttpCode(HttpStatus.OK)
  public async getRuntimeOverview(): Promise<PlatformRuntimeOverviewDto> {
    return this.operations.getRuntimeOverview();
  }

  @RequirePlatformRoles("PLATFORM_SUPER_ADMIN", "OPERATIONS_AGENT")
  @RequirePlatformPermission("UPDATE")
  @Post("actions")
  @HttpCode(HttpStatus.OK)
  public async executeAction(
    @CurrentPlatformActor() actor: ResolvedPlatformActorContext,
    @Body() dto: PlatformOperationalActionRequestDto,
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<PlatformOperationalActionResponseDto> {
    return this.operations.executeAllowlistedAction(actor, dto, {
      correlationId,
    });
  }

  @RequirePlatformRoles(
    "PLATFORM_SUPER_ADMIN",
    "OPERATIONS_AGENT",
    "SUPPORT_AGENT",
  )
  @RequirePlatformPermission("VIEW")
  @Get("incidents")
  @HttpCode(HttpStatus.OK)
  public async listIncidents(): Promise<OperationalIncidentListResponseDto> {
    return this.incidents.listIncidents();
  }

  @RequirePlatformRoles("PLATFORM_SUPER_ADMIN", "OPERATIONS_AGENT")
  @RequirePlatformPermission("UPDATE")
  @Post("incidents")
  @HttpCode(HttpStatus.CREATED)
  public async createIncident(
    @CurrentPlatformActor() actor: ResolvedPlatformActorContext,
    @Body() dto: CreateOperationalIncidentRequestDto,
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<OperationalIncidentViewDto> {
    return this.incidents.createIncident(actor, dto, { correlationId });
  }

  @RequirePlatformRoles("PLATFORM_SUPER_ADMIN", "OPERATIONS_AGENT")
  @RequirePlatformPermission("UPDATE")
  @Post("incidents/:incidentId/actions")
  @HttpCode(HttpStatus.OK)
  public async executeIncidentAction(
    @CurrentPlatformActor() actor: ResolvedPlatformActorContext,
    @Param("incidentId") incidentId: string,
    @Body() dto: ExecuteOperationalIncidentActionRequestDto,
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<OperationalIncidentViewDto> {
    return this.incidents.executeIncidentAction(actor, incidentId, dto, {
      correlationId,
    });
  }

  @RequirePlatformRoles(
    "PLATFORM_SUPER_ADMIN",
    "OPERATIONS_AGENT",
    "SUPPORT_AGENT",
  )
  @RequirePlatformPermission("VIEW")
  @Post("incidents/:incidentId/advisory")
  @HttpCode(HttpStatus.OK)
  public async generateIncidentAdvisory(
    @CurrentPlatformActor() actor: ResolvedPlatformActorContext,
    @Param("incidentId") incidentId: string,
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<OperationalIncidentAdvisoryResponseDto> {
    return this.incidents.generateAdvisorySummary(actor, incidentId, {
      correlationId,
    });
  }
}
