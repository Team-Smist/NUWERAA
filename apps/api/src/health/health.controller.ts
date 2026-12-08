import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Optional,
  Res,
} from "@nestjs/common";
import { HealthLivenessResponseDto } from "@nuweraa/shared";
import { PrismaService } from "../prisma/prisma.service";
import { WorkerRuntimeService } from "../worker/worker-runtime.service";
import { HealthService, RuntimeReadinessResponseDto } from "./health.service";
import { Public } from "./public.decorator";

export interface HttpStatusCarrier {
  status?: (statusCode: number) => unknown;
}

@Public()
@Controller("health")
export class HealthController {
  private readonly fallbackService: HealthService;

  constructor(
    @Optional() private readonly healthService?: HealthService,
    @Optional() prisma?: PrismaService,
    @Optional() workerRuntime?: WorkerRuntimeService,
  ) {
    this.fallbackService = new HealthService(prisma, workerRuntime);
  }

  private resolveService(): HealthService {
    return this.healthService ?? this.fallbackService;
  }

  @Public()
  @Get("live")
  @HttpCode(HttpStatus.OK)
  live(): HealthLivenessResponseDto {
    return this.resolveService().checkLiveness();
  }

  @Public()
  @Get("ready")
  async ready(
    @Res({ passthrough: true }) res?: HttpStatusCarrier,
  ): Promise<RuntimeReadinessResponseDto> {
    const readiness = await this.resolveService().checkReadiness();
    const statusCode =
      readiness.status === "ready"
        ? HttpStatus.OK
        : HttpStatus.SERVICE_UNAVAILABLE;
    res?.status?.(statusCode);
    return readiness;
  }
}
