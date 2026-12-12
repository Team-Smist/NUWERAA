import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
} from "@nestjs/common";
import type {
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
import { PlatformOperationsService } from "./platform-operations.service";

@Controller("platform/operations")
export class PlatformOperationsController {
  constructor(private readonly operations: PlatformOperationsService) {}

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
}
