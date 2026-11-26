import { Controller, Get, HttpCode, HttpStatus } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service";

@Controller("health")
export class HealthController {
  constructor(private readonly prismaService: PrismaService) {}

  @Get("live")
  live(): { status: "ok"; service: "nuweraa-api" } {
    return { status: "ok", service: "nuweraa-api" };
  }

  @Get("ready")
  @HttpCode(HttpStatus.SERVICE_UNAVAILABLE)
  async ready(): Promise<{
    status: "not_ready";
    checks: {
      database: "ok" | "unavailable";
      worker: "not_integrated";
    };
  }> {
    const databaseReady = await this.prismaService.isDatabaseReady();

    return {
      status: "not_ready",
      checks: {
        database: databaseReady ? "ok" : "unavailable",
        worker: "not_integrated",
      },
    };
  }
}
