import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import type {
  AiInsightResponseDto,
  CustomerKpiDashboardResponseDto,
  KpiAssignmentHistoryResponseDto,
  ResolvedCustomerActorContext,
  TriggerKpiEvaluationRequestDto,
  TriggerKpiEvaluationResponseDto,
} from '@nuweraa/shared';
import {
  AllowWhenTenantSuspended,
  CurrentCustomerActor,
  RequireCustomerPermission,
  RequireCustomerRoles,
} from '../auth/decorators';
import { KpiDashboardService } from './kpi-dashboard.service';

/**
 * Customer KPI & Team Leader Dashboard REST Controller (`Demo 09` & `Demo 10`).
 *
 * Security invariants enforced at route + service layers:
 * - All routes require explicit customer authentication and RBAC (`NuweraaGlobalAuthGuard` enforces default-deny + domain separation).
 * - Never trusts caller-supplied `tenantId`, `organizationId`, `actorId`, `role`, or raw formula strings.
 * - `TEAM_LEADER` and `MEMBER` are read-only on KPI configuration/calculation (`TL-F-107..119`).
 * - Suspended tenants (`D-033`) remain readable on `KPI_STATUSES`, `KPI_VALUES`, and `KPI_TRENDS_HISTORY`
 *   while evaluation triggers and advisory AI requests fail closed (`403 TENANT_SUSPENDED_READ_ONLY`).
 */
@Controller('customer')
export class KpiController {
  constructor(private readonly kpiDashboardService: KpiDashboardService) {}

  @RequireCustomerRoles('SUPER_ADMIN', 'ADMIN', 'TEAM_LEADER', 'MEMBER')
  @RequireCustomerPermission('VIEW')
  @AllowWhenTenantSuspended('KPI_STATUSES')
  @Get('dashboard/summary')
  @HttpCode(HttpStatus.OK)
  public async getDashboardSummary(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext
  ): Promise<CustomerKpiDashboardResponseDto> {
    return this.kpiDashboardService.getDashboardSummary(actor);
  }

  @RequireCustomerRoles('SUPER_ADMIN', 'ADMIN', 'TEAM_LEADER', 'MEMBER')
  @RequireCustomerPermission('VIEW')
  @AllowWhenTenantSuspended('KPI_VALUES')
  @Get('teams/:teamId/kpis')
  @HttpCode(HttpStatus.OK)
  public async getTeamKpis(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Param('teamId') teamId: string
  ): Promise<CustomerKpiDashboardResponseDto> {
    return this.kpiDashboardService.getTeamKpis(actor, teamId);
  }

  @RequireCustomerRoles('SUPER_ADMIN', 'ADMIN', 'TEAM_LEADER', 'MEMBER')
  @RequireCustomerPermission('VIEW')
  @AllowWhenTenantSuspended('KPI_VALUES')
  @Get('me/kpis')
  @HttpCode(HttpStatus.OK)
  public async getMyKpis(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext
  ): Promise<CustomerKpiDashboardResponseDto> {
    return this.kpiDashboardService.getMyKpis(actor);
  }

  @RequireCustomerRoles('SUPER_ADMIN', 'ADMIN', 'TEAM_LEADER', 'MEMBER')
  @RequireCustomerPermission('VIEW')
  @AllowWhenTenantSuspended('KPI_TRENDS_HISTORY')
  @Get('kpis/assignments/:assignmentId/history')
  @HttpCode(HttpStatus.OK)
  public async getAssignmentHistory(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Param('assignmentId') assignmentId: string
  ): Promise<KpiAssignmentHistoryResponseDto> {
    return this.kpiDashboardService.getAssignmentHistory(actor, assignmentId);
  }

  @RequireCustomerRoles('SUPER_ADMIN', 'ADMIN')
  @RequireCustomerPermission('ADMINISTER')
  @Post('kpis/evaluations')
  @HttpCode(HttpStatus.OK)
  public async triggerEvaluation(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Body() dto: TriggerKpiEvaluationRequestDto & Record<string, unknown>
  ): Promise<TriggerKpiEvaluationResponseDto> {
    return this.kpiDashboardService.triggerEvaluation(actor, dto);
  }

  @RequireCustomerRoles('SUPER_ADMIN', 'ADMIN', 'TEAM_LEADER', 'MEMBER')
  @RequireCustomerPermission('VIEW')
  @Post('kpis/observations/:observationId/explain')
  @HttpCode(HttpStatus.OK)
  public async explainObservation(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Param('observationId') observationId: string,
    @Headers('x-correlation-id') correlationId?: string
  ): Promise<AiInsightResponseDto> {
    return this.kpiDashboardService.explainObservation(
      actor,
      observationId,
      correlationId
    );
  }
}
