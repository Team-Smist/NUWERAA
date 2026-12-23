import "reflect-metadata";
import { HttpStatus, Logger } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { PrismaService } from "../prisma/prisma.service";
import {
  WORKER_RUNTIME_OPTIONS,
  WorkerRuntimeOptions,
  WorkerRuntimeService,
} from "../worker/worker-runtime.service";
import { HealthController, HttpStatusCarrier } from "./health.controller";
import { HEALTH_CHECK_OPTIONS, HealthService } from "./health.service";
import { PUBLIC_ROUTE_METADATA_KEY } from "./public.decorator";

function createStatusSpy(): HttpStatusCarrier & { statusCode: number | null } {
  return {
    statusCode: null,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
  };
}

describe("HealthController & WorkerRuntimeService (DEMO_01 & D-09)", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("marks HealthController and live/ready handlers with @Public() metadata (nuweraa:isPublic)", () => {
    expect(Reflect.getMetadata(PUBLIC_ROUTE_METADATA_KEY, HealthController)).toBe(
      true,
    );
    expect(
      Reflect.getMetadata(
        PUBLIC_ROUTE_METADATA_KEY,
        HealthController.prototype.live,
      ),
    ).toBe(true);
    expect(
      Reflect.getMetadata(
        PUBLIC_ROUTE_METADATA_KEY,
        HealthController.prototype.ready,
      ),
    ).toBe(true);
  });

  it("returns HTTP 503 for an unready probe through the Nest HTTP adapter", async () => {
    const workerRuntime = new WorkerRuntimeService({ autoStartOnInit: false });
    const databaseProbe = jest.fn().mockResolvedValue(true);
    const healthService = new HealthService(
      { isDatabaseReady: databaseProbe } as unknown as PrismaService,
      workerRuntime,
    );
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: HealthService, useValue: healthService }],
    }).compile();
    const app = moduleRef.createNestApplication();

    try {
      await app.listen(0, "127.0.0.1");
      const address = app.getHttpServer().address();
      if (!address || typeof address === "string") {
        throw new Error("Expected an ephemeral HTTP server address.");
      }

      const liveResponse = await fetch(
        `http://127.0.0.1:${address.port}/health/live`,
      );
      expect(liveResponse.status).toBe(HttpStatus.OK);
      await expect(liveResponse.json()).resolves.toMatchObject({
        status: "ok",
        service: "nuweraa-api",
      });
      expect(databaseProbe).not.toHaveBeenCalled();

      const response = await fetch(
        `http://127.0.0.1:${address.port}/health/ready`,
      );

      expect(response.status).toBe(HttpStatus.SERVICE_UNAVAILABLE);
      await expect(response.json()).resolves.toMatchObject({
        status: "not_ready",
        checks: { worker: "down", scheduler: "down" },
      });
      expect(databaseProbe).toHaveBeenCalledTimes(1);
    } finally {
      await app.close();
      workerRuntime.stopRuntime();
    }
  });

  it("(a) returns 200 liveness strictly from process state even while PostgreSQL and worker are down", async () => {
    const failingPrisma = {
      isDatabaseReady: jest
        .fn()
        .mockRejectedValue(new Error("connect ECONNREFUSED 127.0.0.1:5432")),
    };
    const workerRuntime = new WorkerRuntimeService({ autoStartOnInit: false });

    const moduleRef: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        HealthService,
        { provide: PrismaService, useValue: failingPrisma },
        { provide: WorkerRuntimeService, useValue: workerRuntime },
      ],
    }).compile();

    const controller = moduleRef.get(HealthController);
    const live = controller.live();

    expect(live.status).toBe("ok");
    expect(live.service).toBe("nuweraa-api");
    expect(typeof live.checkedAt).toBe("string");
    expect(Number.isNaN(Date.parse(live.checkedAt!))).toBe(false);
    expect(failingPrisma.isDatabaseReady).not.toHaveBeenCalled();

    const res = createStatusSpy();
    const ready = await controller.ready(res);
    expect(res.statusCode).toBe(HttpStatus.SERVICE_UNAVAILABLE);
    expect(ready.status).toBe("not_ready");

    workerRuntime.stopRuntime();
  });

  it("(b) returns 503 not_ready when PostgreSQL is unavailable (both isDatabaseReady=false and $queryRaw fallback error)", async () => {
    const workerRuntime = new WorkerRuntimeService({ autoStartOnInit: false });
    workerRuntime.startRuntime();

    try {
      // Path 1: isDatabaseReady() resolves false
      const falsePrisma = {
        isDatabaseReady: jest.fn().mockResolvedValue(false),
      } as unknown as PrismaService;
      const serviceWithFalseDb = new HealthService(falsePrisma, workerRuntime);
      const controller1 = new HealthController(serviceWithFalseDb);

      const res1 = createStatusSpy();
      const body1 = await controller1.ready(res1);
      expect(res1.statusCode).toBe(HttpStatus.SERVICE_UNAVAILABLE);
      expect(body1.status).toBe("not_ready");
      expect(body1.checks).toEqual({
        database: "down",
        worker: "up",
        scheduler: "up",
      });
      expect(body1.failureReasons.length).toBeGreaterThan(0);

      // Path 2: Tagged-template $queryRaw fallback when isDatabaseReady is not present
      jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
      const fallbackPrisma = {
        $queryRaw: jest
          .fn()
          .mockRejectedValue(new Error("database connection reset")),
      } as unknown as PrismaService;
      const serviceWithFallbackDb = new HealthService(
        fallbackPrisma,
        workerRuntime,
      );
      const controller2 = new HealthController(serviceWithFallbackDb);

      const res2 = createStatusSpy();
      const body2 = await controller2.ready(res2);
      expect(res2.statusCode).toBe(HttpStatus.SERVICE_UNAVAILABLE);
      expect(body2.status).toBe("not_ready");
      expect(body2.checks.database).toBe("down");
      expect((fallbackPrisma as unknown as { $queryRaw: jest.Mock }).$queryRaw).toHaveBeenCalledTimes(1);
    } finally {
      workerRuntime.stopRuntime();
    }
  });

  it("(c) returns 503 not_ready when worker or scheduler is stopped or heartbeat age exceeds staleness threshold", async () => {
    let fakeNowMs = 1_700_000_000_000;
    const runtimeOptions: WorkerRuntimeOptions = {
      autoStartOnInit: false,
      workerHeartbeatIntervalMs: 60_000,
      schedulerTickIntervalMs: 60_000,
      heartbeatStaleThresholdMs: 5_000,
      now: () => fakeNowMs,
    };

    const healthyPrisma = {
      isDatabaseReady: jest.fn().mockResolvedValue(true),
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        HealthService,
        WorkerRuntimeService,
        { provide: WORKER_RUNTIME_OPTIONS, useValue: runtimeOptions },
        { provide: PrismaService, useValue: healthyPrisma },
      ],
    }).compile();

    const controller = moduleRef.get(HealthController);
    const workerRuntime = moduleRef.get(WorkerRuntimeService);

    try {
      // Before startRuntime(), no heartbeats have executed -> 503
      const beforeStartRes = createStatusSpy();
      const beforeStartBody = await controller.ready(beforeStartRes);
      expect(beforeStartRes.statusCode).toBe(HttpStatus.SERVICE_UNAVAILABLE);
      expect(beforeStartBody.status).toBe("not_ready");
      expect(beforeStartBody.checks.worker).toBe("down");
      expect(beforeStartBody.checks.scheduler).toBe("down");

      // Start runtime -> fresh real heartbeats -> 200
      workerRuntime.startRuntime();
      const activeRes = createStatusSpy();
      const activeBody = await controller.ready(activeRes);
      expect(activeRes.statusCode).toBe(HttpStatus.OK);
      expect(activeBody.status).toBe("ready");

      // Advance clock past 5,000ms threshold without firing interval -> stale heartbeats -> 503
      fakeNowMs += 5_001;
      const staleRes = createStatusSpy();
      const staleBody = await controller.ready(staleRes);
      expect(staleRes.statusCode).toBe(HttpStatus.SERVICE_UNAVAILABLE);
      expect(staleBody.status).toBe("not_ready");
      expect(staleBody.checks.worker).toBe("down");
      expect(staleBody.checks.scheduler).toBe("down");

      // Fresh tick restores health -> 200, then stopping scheduler alone degrades readiness -> 503
      await workerRuntime.executeWorkerTick();
      await workerRuntime.executeSchedulerTick();
      workerRuntime.stopScheduler();

      const schedulerStoppedRes = createStatusSpy();
      const schedulerStoppedBody = await controller.ready(schedulerStoppedRes);
      expect(schedulerStoppedRes.statusCode).toBe(HttpStatus.SERVICE_UNAVAILABLE);
      expect(schedulerStoppedBody.status).toBe("not_ready");
      expect(schedulerStoppedBody.checks).toEqual({
        database: "up",
        worker: "up",
        scheduler: "down",
      });
    } finally {
      workerRuntime.stopRuntime();
    }
  });

  it("(d) returns 503 not_ready when PostgreSQL probe exceeds bounded timeout", async () => {
    jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const hangingPrisma = {
      isDatabaseReady: jest.fn(
        () =>
          new Promise<boolean>(() => {
            // Intentionally never settles to verify bounded readiness timeout
          }),
      ),
    };
    const workerRuntime = new WorkerRuntimeService({ autoStartOnInit: false });
    workerRuntime.startRuntime();

    try {
      const moduleRef: TestingModule = await Test.createTestingModule({
        controllers: [HealthController],
        providers: [
          HealthService,
          { provide: HEALTH_CHECK_OPTIONS, useValue: { dbTimeoutMs: 40 } },
          { provide: PrismaService, useValue: hangingPrisma },
          { provide: WorkerRuntimeService, useValue: workerRuntime },
        ],
      }).compile();

      const controller = moduleRef.get(HealthController);
      const res = createStatusSpy();
      const body = await controller.ready(res);

      expect(res.statusCode).toBe(HttpStatus.SERVICE_UNAVAILABLE);
      expect(body.status).toBe("not_ready");
      expect(body.checks).toEqual({
        database: "down",
        worker: "up",
        scheduler: "up",
      });
      expect(body.failureReasons).toContain(
        "Database connectivity check timed out.",
      );
    } finally {
      workerRuntime.stopRuntime();
    }
  });

  it("(e) returns 200 ready ONLY when PostgreSQL, worker, and scheduler are genuinely healthy (including tagged $queryRaw fallback)", async () => {
    const taggedTemplatePrisma = {
      $queryRaw: jest.fn().mockResolvedValue([{ "?column?": 1 }]),
    };
    const workerRuntime = new WorkerRuntimeService({ autoStartOnInit: false });
    workerRuntime.startRuntime();

    try {
      const moduleRef: TestingModule = await Test.createTestingModule({
        controllers: [HealthController],
        providers: [
          HealthService,
          { provide: PrismaService, useValue: taggedTemplatePrisma },
          { provide: WorkerRuntimeService, useValue: workerRuntime },
        ],
      }).compile();

      const controller = moduleRef.get(HealthController);
      const res = createStatusSpy();
      const body = await controller.ready(res);

      expect(res.statusCode).toBe(HttpStatus.OK);
      expect(body.status).toBe("ready");
      expect(body.checks).toEqual({
        database: "up",
        worker: "up",
        scheduler: "up",
      });
      expect(body.failureReasons).toEqual([]);
      expect(body.reason).toBeUndefined();
      expect(taggedTemplatePrisma.$queryRaw).toHaveBeenCalledTimes(1);
    } finally {
      workerRuntime.stopRuntime();
    }
  });

  it("(f) redacts postgresql://user:secret@host/db credentials and URIs from both HTTP payload and operational logs", async () => {
    const capturedLogs: string[] = [];
    jest
      .spyOn(Logger.prototype, "warn")
      .mockImplementation((message: unknown) => {
        capturedLogs.push(String(message));
      });
    jest
      .spyOn(Logger.prototype, "error")
      .mockImplementation((message: unknown) => {
        capturedLogs.push(String(message));
      });

    const leakedConnectionUri =
      "postgresql://user:secret@host/db?password=superSecretPassword123";
    const leakyPrisma = {
      isDatabaseReady: jest.fn().mockRejectedValue(
        new Error(
          `PrismaClientInitializationError: Can't reach database server at ${leakedConnectionUri} with Bearer eyJhbGciOiJIUzI1NiJ9.secret`,
        ),
      ),
    };
    const workerRuntime = new WorkerRuntimeService({ autoStartOnInit: false });
    workerRuntime.startRuntime();

    try {
      const moduleRef: TestingModule = await Test.createTestingModule({
        controllers: [HealthController],
        providers: [
          HealthService,
          { provide: PrismaService, useValue: leakyPrisma },
          { provide: WorkerRuntimeService, useValue: workerRuntime },
        ],
      }).compile();

      const controller = moduleRef.get(HealthController);
      const res = createStatusSpy();
      const body = await controller.ready(res);

      expect(res.statusCode).toBe(HttpStatus.SERVICE_UNAVAILABLE);
      expect(body.status).toBe("not_ready");

      const serializedBody = JSON.stringify(body);
      expect(serializedBody).not.toContain("postgresql://");
      expect(serializedBody).not.toContain("user:secret");
      expect(serializedBody).not.toContain("secret");
      expect(serializedBody).not.toContain("superSecretPassword123");
      expect(serializedBody).not.toContain("host/db");
      expect(serializedBody).not.toContain("eyJhbGciOiJIUzI1NiJ9");

      expect(capturedLogs.length).toBeGreaterThan(0);
      const combinedLogs = capturedLogs.join("\n");
      expect(combinedLogs).not.toContain("postgresql://user:secret@host/db");
      expect(combinedLogs).not.toContain("user:secret");
      expect(combinedLogs).not.toContain("superSecretPassword123");
      expect(combinedLogs).not.toContain("eyJhbGciOiJIUzI1NiJ9");
    } finally {
      workerRuntime.stopRuntime();
    }
  });

  it("executes registered scheduled jobs and queued background tasks with redacted error handling", async () => {
    const warnings: string[] = [];
    jest
      .spyOn(Logger.prototype, "warn")
      .mockImplementation((msg: unknown) => warnings.push(String(msg)));

    let fakeNowMs = 1_700_000_100_000;
    const runtime = new WorkerRuntimeService({
      autoStartOnInit: false,
      workerHeartbeatIntervalMs: 60_000,
      schedulerTickIntervalMs: 60_000,
      heartbeatStaleThresholdMs: 15_000,
      now: () => fakeNowMs,
    });

    try {
      let jobRuns = 0;
      runtime.registerJob({
        id: "escalation-sweep",
        name: "Alert Escalation Sweep",
        intervalMs: 1_000,
        handler: () => {
          jobRuns += 1;
        },
      });

      runtime.startRuntime();
      // Wait microtask queue for initial async ticks
      await runtime.executeSchedulerTick();
      expect(jobRuns).toBe(1);
      expect(runtime.getRegisteredJobCount()).toBe(1);

      let taskExecuted = false;
      runtime.enqueueTask("kpi-recompute", () => {
        taskExecuted = true;
      });
      runtime.enqueueTask("failing-connector-sync", () => {
        throw new Error("Failed connecting to postgresql://admin:topsecret@db.internal/prod");
      });

      await runtime.executeWorkerTick();
      const snapshot = runtime.getSnapshot();
      expect(taskExecuted).toBe(true);
      expect(snapshot.processedTaskCount).toBe(1);
      expect(snapshot.failedTaskCount).toBe(1);
      expect(snapshot.registeredJobs).toBe(1);
      expect(warnings.join("\n")).not.toContain("topsecret");
      expect(warnings.join("\n")).not.toContain("postgresql://admin:topsecret");
    } finally {
      runtime.stopRuntime();
    }
  });
});
