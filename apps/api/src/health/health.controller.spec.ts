import { HealthController } from "./health.controller";
import { PrismaService } from "../prisma/prisma.service";

describe("HealthController", () => {
  let prisma: jest.Mocked<Pick<PrismaService, "isDatabaseReady">>;
  let controller: HealthController;

  beforeEach(() => {
    prisma = {
      isDatabaseReady: jest.fn(),
    };
    controller = new HealthController(prisma as PrismaService);
  });

  it("keeps liveness independent of database availability", () => {
    expect(controller.live()).toEqual({
      status: "ok",
      service: "nuweraa-api",
    });
  });

  it("returns 503 and reports database unavailable when the probe fails", async () => {
    prisma.isDatabaseReady.mockResolvedValue(false);
    const response = { status: jest.fn() };

    const result = await controller.ready(response);

    expect(response.status).toHaveBeenCalledWith(503);
    expect(result).toEqual({
      status: "not_ready",
      checks: {
        database: "unavailable",
        worker: "not_integrated",
        scheduler: "not_integrated",
      },
    });
  });

  it("does not claim readiness while worker and scheduler checks are not integrated", async () => {
    prisma.isDatabaseReady.mockResolvedValue(true);
    const response = { status: jest.fn() };

    const result = await controller.ready(response);

    expect(response.status).toHaveBeenCalledWith(503);
    expect(result.status).toBe("not_ready");
    expect(result.checks.database).toBe("healthy");
    expect(result.checks.worker).toBe("not_integrated");
    expect(result.checks.scheduler).toBe("not_integrated");
  });

  it("fails closed if the database readiness probe throws", async () => {
    prisma.isDatabaseReady.mockRejectedValue(new Error("sensitive internal detail"));
    const response = { status: jest.fn() };

    const result = await controller.ready(response);

    expect(response.status).toHaveBeenCalledWith(503);
    expect(result.checks.database).toBe("unavailable");
    expect(JSON.stringify(result)).not.toContain("sensitive internal detail");
  });
});
