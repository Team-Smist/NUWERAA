import { Controller, Get, HttpStatus, Res } from "@nestjs/common";
import type { Response } from "express";
import { PrismaService } from "../prisma/prisma.service";

type DependencyState = "healthy" | "unavailable" | "not_integrated";

@Controller("health")
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("live")
  live(): { status: "ok"; service: "nuweraa-api" } {
    return { status: "ok", service: "nuweraa-api" };
  }

  @Get("ready")
  async ready(
    @Res({ passthrough: true }) response: Response,
  ): Promise<{
    status: "ready" | "not_ready";
    checks: {
      database: DependencyState;
      worker: DependencyState;
      scheduler: DependencyState;
    };
  }> {
    let database: DependencyState = "unavailable";
    try {
      database = (await this.prisma.isDatabaseReady()) ? "healthy" : "unavailable";
    } catch {
      // Health endpoints must fail closed without exposing internal error details.
      database = "unavailable";
    }

    // These dependencies are not yet integrated. Do not report readiness until
    // their owners provide real health contracts and checks.
    const checks = {
      database,
      worker: "not_integrated" as const,
      scheduler: "not_integrated" as const,
    };
    const ready = Object.values(checks).every((state) => state === "healthy");

    response.status(ready ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    return { status: ready ? "ready" : "not_ready", checks };
  }
}
