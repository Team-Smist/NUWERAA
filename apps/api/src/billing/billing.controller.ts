import { Controller, Get, HttpCode, HttpStatus, Param } from "@nestjs/common";
import type {
  PlanVersionSummaryDto,
  ResolvedPlatformActorContext,
  TenantSubscriptionEligibilityResponseDto,
} from "@nuweraa/shared";
import {
  CurrentPlatformActor,
  PlatformAuthenticated,
  RequirePlatformPermission,
} from "../auth";
import { BillingService } from "./billing.service";

/**
 * Platform Billing & Subscription Eligibility Controller (`Demo 04`, `D-10`, `D-040`, `D-057`).
 *
 * - Strictly requires authenticated `PlatformOperator` session with `VIEW` permission.
 * - `:tenantId` is validated as an object reference against server-derived platform scope.
 * - Read-only eligibility reporting; never mutates `Tenant.lifecycleState`.
 */
@PlatformAuthenticated()
@Controller("platform")
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get("plans")
  @HttpCode(HttpStatus.OK)
  @RequirePlatformPermission("VIEW")
  public async listPlans(): Promise<PlanVersionSummaryDto[]> {
    return this.billingService.listActivePlans();
  }

  @Get("tenants/:tenantId/subscription-eligibility")
  @HttpCode(HttpStatus.OK)
  @RequirePlatformPermission("VIEW")
  public async getTenantSubscriptionEligibility(
    @CurrentPlatformActor() actor: ResolvedPlatformActorContext,
    @Param("tenantId") tenantId: string,
  ): Promise<TenantSubscriptionEligibilityResponseDto> {
    return this.billingService.getTenantSubscriptionEligibility(tenantId, actor);
  }
}
