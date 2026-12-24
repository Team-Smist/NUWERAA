import "reflect-metadata";
import { IncomingMessage, ServerResponse } from "node:http";
import type { Socket } from "node:net";
import { PassThrough } from "node:stream";
import { INestApplication } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { AppModule } from "./app.module";
import { PrismaService } from "./prisma/prisma.service";
import { WorkerRuntimeService } from "./worker/worker-runtime.service";

interface MockPrismaClient {
  isDatabaseReady: jest.Mock<Promise<boolean>, []>;
  $queryRaw: jest.Mock<Promise<unknown>, unknown[]>;
  auditEvent: {
    create: jest.Mock<Promise<unknown>, [unknown]>;
  };
}

async function invokeHttp(
  nestApp: INestApplication,
  method: string,
  urlPath: string,
): Promise<{ status: number; body: unknown }> {
  const expressApp = nestApp.getHttpAdapter().getInstance() as (
    req: IncomingMessage,
    res: ServerResponse,
  ) => void;

  const socket = new PassThrough() as unknown as Socket & {
    writable?: boolean;
    destroyed?: boolean;
    cork?: () => void;
    uncork?: () => void;
  };
  socket.writable = true;
  socket.destroyed = false;
  socket.cork = () => undefined;
  socket.uncork = () => undefined;

  const req = new IncomingMessage(socket);
  req.method = method;
  req.url = urlPath;
  req.headers = { host: "127.0.0.1" };
  req.push(null);

  const res = new ServerResponse(req);
  res.assignSocket(socket);
  const chunks: Buffer[] = [];
  const origWrite = res.write.bind(res);
  const origEnd = res.end.bind(res);

  res.write = ((chunk: unknown, ...rest: unknown[]) => {
    if (chunk !== undefined && chunk !== null && typeof chunk !== "function") {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    }
    return origWrite(chunk as never, ...(rest as []));
  }) as typeof res.write;

  return new Promise((resolve, reject) => {
    let settled = false;
    const finishResolve = (): void => {
      if (settled) return;
      settled = true;
      res.detachSocket(socket);
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve({
          status: res.statusCode,
          body: text.length > 0 ? JSON.parse(text) : null,
        });
      } catch (err) {
        reject(err);
      }
    };

    res.on("finish", finishResolve);
    res.on("error", reject);

    res.end = ((chunk?: unknown, ...rest: unknown[]) => {
      if (chunk !== undefined && chunk !== null && typeof chunk !== "function") {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
      const out = origEnd(chunk as never, ...(rest as []));
      queueMicrotask(finishResolve);
      return out;
    }) as typeof res.end;

    expressApp(req, res);
  });
}

describe("AppModule Demo 01 Wiring (Health, Worker, Auth, AI, KPI)", () => {
  jest.setTimeout(20_000);
  let app: INestApplication | undefined;
  let mockPrisma: MockPrismaClient;

  async function createTestApp(
    prismaOverrides?: Partial<MockPrismaClient>,
  ): Promise<INestApplication> {
    mockPrisma = {
      isDatabaseReady: jest.fn().mockResolvedValue(true),
      $queryRaw: jest.fn().mockResolvedValue([{ "?column?": 1 }]),
      auditEvent: {
        create: jest.fn().mockResolvedValue({ id: "audit-1" }),
      },
      ...prismaOverrides,
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .compile();

    const nestApp = moduleRef.createNestApplication({ logger: false });
    nestApp.setGlobalPrefix("api/v1");
    nestApp.enableShutdownHooks();
    await nestApp.init();

    app = nestApp;
    return nestApp;
  }

  afterEach(async () => {
    if (app) {
      await app.close();
      app = undefined;
    }
    jest.restoreAllMocks();
  });

  it("compiles AppModule with mocked PrismaService and starts WorkerRuntimeService cleanly", async () => {
    const nestApp = await createTestApp();
    const workerRuntime = nestApp.get(WorkerRuntimeService);
    const snapshot = workerRuntime.getSnapshot();

    expect(snapshot.workerRunning).toBe(true);
    expect(snapshot.schedulerRunning).toBe(true);
    expect(snapshot.workerState).toBe("up");
    expect(snapshot.schedulerState).toBe("up");
  });

  it("serves @Public() GET /api/v1/health/live with 200 ok even when DB is down", async () => {
    const nestApp = await createTestApp({
      isDatabaseReady: jest.fn().mockResolvedValue(false),
      $queryRaw: jest
        .fn()
        .mockRejectedValue(new Error("connect ECONNREFUSED 127.0.0.1:5432")),
    });

    const response = await invokeHttp(nestApp, "GET", "/api/v1/health/live");
    const body = response.body as {
      status: string;
      service: string;
      checkedAt?: string;
    };

    expect(response.status).toBe(200);
    expect(body.status).toBe("ok");
    expect(body.service).toBe("nuweraa-api");
    expect(typeof body.checkedAt).toBe("string");
    expect(mockPrisma.isDatabaseReady).not.toHaveBeenCalled();
  });

  it("serves @Public() GET /api/v1/health/ready as 503 not_ready when DB fails and 200 ready when DB + WorkerRuntimeService are up", async () => {
    const nestApp = await createTestApp({
      isDatabaseReady: jest.fn().mockResolvedValue(false),
    });

    const downResponse = await invokeHttp(nestApp, "GET", "/api/v1/health/ready");
    const downBody = downResponse.body as {
      status: string;
      checks: { database: string; worker: string; scheduler: string };
      failureReasons: string[];
    };

    expect(downResponse.status).toBe(503);
    expect(downBody.status).toBe("not_ready");
    expect(downBody.checks.database).toBe("down");
    expect(downBody.checks.worker).toBe("up");
    expect(downBody.checks.scheduler).toBe("up");
    expect(downBody.failureReasons.length).toBeGreaterThan(0);

    mockPrisma.isDatabaseReady.mockResolvedValue(true);

    const upResponse = await invokeHttp(nestApp, "GET", "/api/v1/health/ready");
    const upBody = upResponse.body as {
      status: string;
      checks: { database: string; worker: string; scheduler: string };
      failureReasons: string[];
    };

    expect(upResponse.status).toBe(200);
    expect(upBody.status).toBe("ready");
    expect(upBody.checks).toEqual({
      database: "up",
      worker: "up",
      scheduler: "up",
    });
    expect(upBody.failureReasons).toEqual([]);
  });

  it("enforces NuweraaGlobalAuthGuard default-deny (401 AUTH_REQUIRED) on session and platform-operations endpoints while keeping health routes @Public()", async () => {
    const nestApp = await createTestApp();

    const [
      liveRes,
      readyRes,
      platformSessionRes,
      customerSessionRes,
      platformOpsRuntimeRes,
      platformOpsActionRes,
      platformIncidentsListRes,
      platformIncidentsCreateRes,
      platformIncidentActionRes,
      platformIncidentAdvisoryRes,
    ] = await Promise.all([
      invokeHttp(nestApp, "GET", "/api/v1/health/live"),
      invokeHttp(nestApp, "GET", "/api/v1/health/ready"),
      invokeHttp(nestApp, "GET", "/api/v1/auth/platform/session"),
      invokeHttp(nestApp, "GET", "/api/v1/auth/customer/session"),
      invokeHttp(nestApp, "GET", "/api/v1/platform/operations/runtime"),
      invokeHttp(nestApp, "POST", "/api/v1/platform/operations/actions"),
      invokeHttp(nestApp, "GET", "/api/v1/platform/operations/incidents"),
      invokeHttp(nestApp, "POST", "/api/v1/platform/operations/incidents"),
      invokeHttp(
        nestApp,
        "POST",
        "/api/v1/platform/operations/incidents/00000000-0000-4000-8000-000000000001/actions",
      ),
      invokeHttp(
        nestApp,
        "POST",
        "/api/v1/platform/operations/incidents/00000000-0000-4000-8000-000000000001/advisory",
      ),
    ]);

    expect(liveRes.status).toBe(200);
    expect(readyRes.status).toBe(200);

    for (const protectedRes of [
      platformSessionRes,
      customerSessionRes,
      platformOpsRuntimeRes,
      platformOpsActionRes,
      platformIncidentsListRes,
      platformIncidentsCreateRes,
      platformIncidentActionRes,
      platformIncidentAdvisoryRes,
    ]) {
      expect(protectedRes.status).toBe(401);
      const body = protectedRes.body as {
        error?: { code?: string };
      };
      expect(body.error?.code).toBe("AUTH_REQUIRED");
    }
  });
});
