import { Controller, Get, HttpCode, HttpStatus } from "@nestjs/common";

@Controller("health")
export class HealthController {
  @Get("live")
  live(): { status: "ok"; service: "nuweraa-api" } {
    return { status: "ok", service: "nuweraa-api" };
  }

  // Fail closed until real database and worker dependency checks are integrated.
  @Get("ready")
  @HttpCode(HttpStatus.SERVICE_UNAVAILABLE)
  ready(): {
    status: "not_ready";
    checks: { database: "not_integrated"; worker: "not_integrated" };
  } {
    return {
      status: "not_ready",
      checks: { database: "not_integrated", worker: "not_integrated" },
    };
  }
}
