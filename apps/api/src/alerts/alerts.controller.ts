import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
} from "@nestjs/common";
import type { FollowUpStatus, ResolvedCustomerActorContext } from "@nuweraa/shared";
import {
  CurrentCustomerActor,
  RequireCustomerPermission,
} from "../auth/decorators";
import { AlertsService } from "./alerts.service";

interface ResolveAlertRequestDto {
  readonly resolutionReason: string;
}

interface UpsertFollowUpRequestDto {
  readonly status: FollowUpStatus;
  readonly summary?: string;
  readonly requiredForResolution?: boolean;
}

interface UpsertRootCauseRequestDto {
  readonly categoryId?: string | null;
  readonly categoryName?: string | null;
  readonly note: string;
}

@Controller("customer/alerts")
export class AlertsController {
  constructor(private readonly alerts: AlertsService) {}

  @RequireCustomerPermission("VIEW")
  @Get()
  @HttpCode(HttpStatus.OK)
  public list(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Query("state") state?: string,
    @Query("breachType") breachType?: string,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string,
  ) {
    return this.alerts.listPaginatedForActor(actor, {
      state,
      breachType,
      page,
      pageSize,
    });
  }

  @RequireCustomerPermission("VIEW")
  @Get("summary")
  @HttpCode(HttpStatus.OK)
  public summary(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
  ) {
    return this.alerts.getSummaryForActor(actor);
  }

  @RequireCustomerPermission("VIEW")
  @Get("root-cause-categories")
  @HttpCode(HttpStatus.OK)
  public listRootCauseCategories(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
  ) {
    return this.alerts.listRootCauseCategories(actor);
  }

  @RequireCustomerPermission("VIEW")
  @Get("notifications")
  @HttpCode(HttpStatus.OK)
  public listNotifications(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
  ) {
    return this.alerts.listNotificationsForActor(actor);
  }

  @RequireCustomerPermission("VIEW")
  @Post("notifications/:notificationId/read")
  @HttpCode(HttpStatus.OK)
  public markNotificationRead(
    @Param("notificationId") notificationId: string,
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
  ) {
    return this.alerts.markNotificationRead(notificationId, actor);
  }

  @RequireCustomerPermission("EXPORT")
  @Post("exports")
  @HttpCode(HttpStatus.OK)
  public exportCsv(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Body() body?: { readonly format?: "CSV" | "PDF" },
    @Headers("x-correlation-id") correlationId?: string,
  ) {
    return this.alerts.exportAlertsCsv(
      actor,
      correlationId,
      body?.format === "PDF" ? "PDF" : "CSV",
    );
  }

  @RequireCustomerPermission("EXPORT")
  @Get("exports")
  @HttpCode(HttpStatus.OK)
  public listExports(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
  ) {
    return this.alerts.listExportJobsForActor(actor);
  }

  @RequireCustomerPermission("EXPORT")
  @Get("exports/:jobId")
  @HttpCode(HttpStatus.OK)
  public getExportJob(
    @Param("jobId") jobId: string,
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
  ) {
    return this.alerts.getExportJobForActor(jobId, actor);
  }

  @RequireCustomerPermission("EXPORT")
  @Get("exports/:jobId/download")
  @HttpCode(HttpStatus.OK)
  public async downloadExport(
    @Param("jobId") jobId: string,
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Res({ passthrough: true })
    res: { setHeader(name: string, value: string): void },
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<StreamableFile> {
    const result = await this.alerts.downloadExport(jobId, actor, correlationId);
    res.setHeader("Content-Type", result.contentType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${result.filename}"`,
    );
    return new StreamableFile(result.content);
  }

  @RequireCustomerPermission("VIEW")
  @Get(":alertId")
  @HttpCode(HttpStatus.OK)
  public get(
    @Param("alertId") alertId: string,
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
  ) {
    return this.alerts.getForActor(alertId, actor);
  }

  @RequireCustomerPermission("VIEW")
  @Get(":alertId/audit")
  @HttpCode(HttpStatus.OK)
  public listAudit(
    @Param("alertId") alertId: string,
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
  ) {
    return this.alerts.listAuditEventsForAlert(alertId, actor);
  }

  @RequireCustomerPermission("UPDATE")
  @Post(":alertId/acknowledge")
  @HttpCode(HttpStatus.OK)
  public acknowledge(
    @Param("alertId") alertId: string,
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Headers("x-correlation-id") correlationId?: string,
  ) {
    return this.alerts.acknowledge(alertId, actor, correlationId);
  }

  @RequireCustomerPermission("UPDATE")
  @Put(":alertId/follow-up")
  @HttpCode(HttpStatus.OK)
  public upsertFollowUp(
    @Param("alertId") alertId: string,
    @Body() body: UpsertFollowUpRequestDto,
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Headers("x-correlation-id") correlationId?: string,
  ) {
    return this.alerts.upsertFollowUp(alertId, body, actor, correlationId);
  }

  @RequireCustomerPermission("UPDATE")
  @Put(":alertId/root-cause")
  @HttpCode(HttpStatus.OK)
  public upsertRootCause(
    @Param("alertId") alertId: string,
    @Body() body: UpsertRootCauseRequestDto,
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Headers("x-correlation-id") correlationId?: string,
  ) {
    return this.alerts.upsertRootCause(alertId, body, actor, correlationId);
  }

  @RequireCustomerPermission("UPDATE")
  @Post(":alertId/comments")
  @HttpCode(HttpStatus.CREATED)
  public addComment(
    @Param("alertId") alertId: string,
    @Body() body: { readonly body: string; readonly commentType?: "COMMENT" | "MEMBER_CONTEXT" },
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Headers("x-correlation-id") correlationId?: string,
  ) {
    return this.alerts.addComment(alertId, body, actor, correlationId);
  }

  @RequireCustomerPermission("UPDATE")
  @Post(":alertId/evidence")
  @HttpCode(HttpStatus.CREATED)
  public addEvidence(
    @Param("alertId") alertId: string,
    @Body() body: { readonly fileName: string; readonly mediaType: string; readonly summary?: string },
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Headers("x-correlation-id") correlationId?: string,
  ) {
    return this.alerts.addEvidence(alertId, body, actor, correlationId);
  }

  @RequireCustomerPermission("UPDATE")
  @Post(":alertId/resolve")
  @HttpCode(HttpStatus.OK)
  public resolve(
    @Param("alertId") alertId: string,
    @Body() body: ResolveAlertRequestDto,
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Headers("x-correlation-id") correlationId?: string,
  ) {
    return this.alerts.resolve(
      alertId,
      body?.resolutionReason,
      actor,
      correlationId,
    );
  }
}
