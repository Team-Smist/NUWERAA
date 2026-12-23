import "reflect-metadata";
import {
  Body,
  Controller,
  Get,
  INestApplication,
  Module,
  Param,
  Post,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type {
  ResolvedCustomerActorContext,
  ResolvedPlatformActorContext,
} from "@nuweraa/shared";
import { execFileSync, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as net from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { DataSourcesModule } from "../data-sources/data-sources.module";
import { HealthController } from "../health/health.controller";
import { PrismaModule } from "../prisma/prisma.module";
import { PrismaService } from "../prisma/prisma.service";
import { ActorContextService } from "./actor-context.service";
import { AuthOutboxService } from "./auth-outbox.service";
import { AuthModule } from "./auth.module";
import { defaultAuthRateLimiter, hashOpaqueToken } from "./crypto.util";
import { CustomerAuthService } from "./customer-auth.service";
import {
  AllowWhenTenantSuspended,
  CurrentCustomerActor,
  CurrentPlatformActor,
  RequireCustomerPermission,
  RequirePlatformPermission,
} from "./decorators";
import { PlatformAuthService } from "./platform-auth.service";
import { clearAllTotpReplayState, generateTotpCode } from "./totp.util";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const pg = require("pg");

const DEFAULT_DISPOSABLE_URL =
  "postgresql://postgres@127.0.0.1:54330/nuweraa_migration_test";
const ALLOWED_HOSTS = new Set(["127.0.0.1", "localhost"]);
const ALLOWED_DB_NAME_RX =
  /^(nuweraa_migration_test|nuweraa_[a-z0-9_]+_test)$/i;

const WIN_PG_BIN = "C:\\Program Files\\PostgreSQL\\18\\bin";
const WIN_PG_CTL = path.join(WIN_PG_BIN, "pg_ctl.exe");
const WIN_INITDB = path.join(WIN_PG_BIN, "initdb.exe");
const DEFAULT_WIN_PGDATA =
  process.env.NUWERAA_EPHEMERAL_PGDATA ||
  path.join(os.tmpdir(), "nuweraa_pg18_disposable_54330");

function isTcpPortReachable(
  host: string,
  port: number,
  timeoutMs: number = 1000,
): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
    socket.connect(port, host);
  });
}

function maybeStartEphemeralWindowsPg(
  host: string,
  port: number,
): { dataDir: string } | null {
  if (
    process.platform !== "win32" ||
    port !== 54330 ||
    !fs.existsSync(WIN_PG_CTL)
  ) {
    return null;
  }

  let dataDir = DEFAULT_WIN_PGDATA;
  if (!fs.existsSync(path.join(dataDir, "PG_VERSION"))) {
    if (!fs.existsSync(WIN_INITDB)) {
      return null;
    }
    dataDir = path.join(os.tmpdir(), "nuweraa_pg18_disposable_54330");
    if (!fs.existsSync(path.join(dataDir, "PG_VERSION"))) {
      fs.mkdirSync(dataDir, { recursive: true });
      execFileSync(
        WIN_INITDB,
        [
          "-D",
          dataDir,
          "-U",
          "postgres",
          "-A",
          "trust",
          "--encoding=UTF8",
          "--no-locale",
        ],
        { stdio: "ignore", windowsHide: true },
      );
    }
  }

  const logPath = path.join(dataDir, "pg_disposable_54330.log");
  execFileSync(
    WIN_PG_CTL,
    ["-D", dataDir, "-l", logPath, "-o", `-p ${port} -h ${host}`, "-w", "start"],
    { stdio: "ignore", windowsHide: true },
  );
  return { dataDir };
}

function stopEphemeralWindowsPg(handle: { dataDir: string } | null): void {
  if (!handle?.dataDir || !fs.existsSync(WIN_PG_CTL)) return;
  try {
    execFileSync(WIN_PG_CTL, ["-D", handle.dataDir, "-m", "fast", "stop"], {
      stdio: "ignore",
      windowsHide: true,
    });
  } catch {
    // Ignore shutdown race if already stopped
  }
}

/**
 * Protected probe controller mounted only inside this disposable integration test
 * to verify server-derived R+S+P, BOLA/IDOR rejection, D-033 suspended read-only
 * surfaces, D-034 platform scopes, and default-deny unannotated route blocking.
 */
@Controller("probe")
class AuthGateProbeController {
  constructor(private readonly actorContext: ActorContextService) {}

  @Get("unannotated")
  public unannotated(): { ok: boolean } {
    return { ok: true };
  }

  @RequireCustomerPermission("VIEW")
  @AllowWhenTenantSuspended("KPI_VALUES")
  @Get("customer/kpi-summary/:tenantId")
  public customerKpiSummary(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Param("tenantId") tenantId: string,
  ): { tenantId: string; lifecycleState?: string; actorRole: string } {
    this.actorContext.assertCustomerTenantScope(actor, tenantId);
    return {
      tenantId: actor.tenantId,
      lifecycleState: actor.tenantLifecycleState,
      actorRole: actor.role,
    };
  }

  @RequireCustomerPermission("UPDATE")
  @Post("customer/ou-mutation/:ouId")
  public customerOuMutation(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Param("ouId") ouId: string,
    @Body() _spoofedBody?: Record<string, unknown>,
  ): { actorTenantId: string; ouId: string } {
    this.actorContext.assertCustomerOrganizationUnitScope(actor, [ouId]);
    return { actorTenantId: actor.tenantId, ouId };
  }

  @RequirePlatformPermission("VIEW")
  @Get("platform/tenant-support/:tenantId")
  public platformTenantSupport(
    @CurrentPlatformActor() actor: ResolvedPlatformActorContext,
    @Param("tenantId") tenantId: string,
  ): { operatorRole: string; targetTenantId: string } {
    this.actorContext.assertPlatformTenantScope(actor, tenantId);
    return { operatorRole: actor.role, targetTenantId: tenantId };
  }

  @RequirePlatformPermission("ADMINISTER")
  @Post("platform/super-admin-action")
  public platformSuperAdminAction(
    @CurrentPlatformActor() actor: ResolvedPlatformActorContext,
  ): { actorId: string; role: string } {
    return { actorId: actor.actorId, role: actor.role };
  }
}

@Module({
  imports: [PrismaModule, AuthModule, DataSourcesModule],
  controllers: [HealthController, AuthGateProbeController],
})
class AuthDisposableGateTestAppModule {}

interface HttpTestResult<T = any> {
  readonly status: number;
  readonly body: T;
  readonly setCookie: string | null;
}

function extractCookiePair(
  setCookieHeader: string | null,
  cookieName: string,
): string {
  if (!setCookieHeader) {
    throw new Error(`Expected Set-Cookie header containing ${cookieName}`);
  }
  const match = new RegExp(`(${cookieName}=[^;]+)`).exec(setCookieHeader);
  if (!match) {
    throw new Error(`Cookie ${cookieName} not found in Set-Cookie`);
  }
  return match[1]!;
}

describe("Phase A2 Disposable PostgreSQL 18.7 Integration Gate (DEMO_02, DEMO_03, MFA-T-01..11)", () => {
  jest.setTimeout(120_000);

  let ephemeralPgHandle: { dataDir: string } | null = null;
  let disposableDbActive = false;
  const explicitDisposableUrl =
    process.env.NUWERAA_TEST_DATABASE_URL?.trim() || undefined;
  const requireDisposableDb =
    Boolean(explicitDisposableUrl) ||
    process.env.NUWERAA_FORCE_DISPOSABLE_DB_TESTS === "true";
  let app: INestApplication;
  let prisma: PrismaService;
  let outbox: AuthOutboxService;
  let customerAuthService: CustomerAuthService;
  let platformAuthService: PlatformAuthService;
  let baseUrl = "";

  const CUST_BOOTSTRAP_SECRET = "DisposableTestCustBootstrapSecret#2026";
  const PLAT_BOOTSTRAP_SECRET = "DisposableTestPlatBootstrapSecret#2026";
  const STRONG_PW_1 = "CustSuperAdm!n#2026";
  const STRONG_PW_2 = "InvitedAdm!n#2026";
  const STRONG_PW_3 = "PlatOperat0r!2026";
  const RECOVERED_PW = "RecoveredAdm!n#2027";

  const knownPlaintextSecrets: string[] = [
    CUST_BOOTSTRAP_SECRET,
    PLAT_BOOTSTRAP_SECRET,
    STRONG_PW_1,
    STRONG_PW_2,
    STRONG_PW_3,
    RECOVERED_PW,
  ];

  async function apiCall<T = any>(
    method: string,
    routePath: string,
    options: {
      readonly body?: unknown;
      readonly cookie?: string;
      readonly bearer?: string;
      readonly headers?: Record<string, string>;
    } = {},
  ): Promise<HttpTestResult<T>> {
    const headers: Record<string, string> = {
      ...(options.body !== undefined
        ? { "content-type": "application/json" }
        : {}),
      ...(options.cookie ? { cookie: options.cookie } : {}),
      ...(options.bearer ? { authorization: `Bearer ${options.bearer}` } : {}),
      ...(options.headers ?? {}),
    };

    const res = await fetch(`${baseUrl}${routePath}`, {
      method,
      headers: {
        connection: "close",
        ...headers,
      },
      body:
        options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const text = await res.text();
    const parsed = text ? JSON.parse(text) : null;
    return {
      status: res.status,
      body: parsed as T,
      setCookie: res.headers.get("set-cookie"),
    };
  }

  beforeAll(async () => {
    delete process.env.PGDATABASE;
    const rawUrl = explicitDisposableUrl || DEFAULT_DISPOSABLE_URL;
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    const port = parsed.port ? Number(parsed.port) : 5432;
    const dbName = decodeURIComponent(parsed.pathname.replace(/^\//, ""));

    if (!ALLOWED_HOSTS.has(host)) {
      throw new Error(`Refusing non-local disposable DB host: ${host}`);
    }
    if (
      dbName.toLowerCase() === "nuweraa" ||
      !ALLOWED_DB_NAME_RX.test(dbName)
    ) {
      throw new Error(
        `CRITICAL SAFETY BLOCK: Invalid disposable database "${dbName}"`,
      );
    }

    // In CI unit/contract `validate` jobs (`NUWERAA_TEST_DATABASE_URL` unset),
    // defer live PostgreSQL replay to `disposable-postgres-isolation` (or any run
    // with `NUWERAA_TEST_DATABASE_URL` / `NUWERAA_FORCE_DISPOSABLE_DB_TESTS=true`),
    // where disposable PostgreSQL reachability and full replay remain strictly fail-closed.
    if (!requireDisposableDb && Boolean(process.env.CI)) {
      disposableDbActive = false;
      return;
    }

    const reachable = await isTcpPortReachable(host, port);
    if (!reachable) {
      ephemeralPgHandle = maybeStartEphemeralWindowsPg(host, port);
      const up = await isTcpPortReachable(host, port, 4000);
      if (!up) {
        if (requireDisposableDb) {
          throw new Error(
            `Disposable PostgreSQL is not reachable at ${host}:${port}`,
          );
        }
        disposableDbActive = false;
        return;
      }
    }

    const adminUrlObj = new URL(parsed.toString());
    adminUrlObj.pathname = "/postgres";
    const adminClient = new pg.Client({
      connectionString: adminUrlObj.toString(),
    });
    await adminClient.connect();
    try {
      await adminClient.query(
        `SELECT pg_terminate_backend(pid)
           FROM pg_stat_activity
          WHERE datname = $1 AND pid <> pg_backend_pid()`,
        [dbName],
      );
      await adminClient.query(`DROP DATABASE IF EXISTS "${dbName}"`);
      await adminClient.query(`CREATE DATABASE "${dbName}"`);
    } finally {
      await adminClient.end();
    }

    const repoRoot = path.resolve(__dirname, "../../../..");
    const prismaCliPath = path.join(
      repoRoot,
      "node_modules",
      "prisma",
      "build",
      "index.js",
    );
    const childEnv: NodeJS.ProcessEnv = {
      ...process.env,
      DATABASE_URL: parsed.toString(),
      NUWERAA_TEST_DATABASE_URL: parsed.toString(),
    };
    delete childEnv.PGDATABASE;

    const migrateRes = spawnSync(
      process.execPath,
      [prismaCliPath, "migrate", "deploy", "--config", "prisma7.config.ts"],
      { cwd: repoRoot, env: childEnv, encoding: "utf8" },
    );
    if (migrateRes.status !== 0) {
      throw new Error(
        `Disposable migration replay failed: ${migrateRes.stderr || migrateRes.stdout}`,
      );
    }

    process.env.DATABASE_URL = parsed.toString();
    process.env.NUWERAA_CUSTOMER_BOOTSTRAP_SECRET = CUST_BOOTSTRAP_SECRET;
    process.env.NUWERAA_PLATFORM_BOOTSTRAP_SECRET = PLAT_BOOTSTRAP_SECRET;
    process.env.NUWERAA_MFA_ENCRYPTION_KEY =
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

    const moduleRef = await Test.createTestingModule({
      imports: [AuthDisposableGateTestAppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    await app.listen(0, "127.0.0.1");

    const addr = app.getHttpServer().address();
    const boundPort = typeof addr === "object" && addr ? addr.port : 0;
    baseUrl = `http://127.0.0.1:${boundPort}/api/v1`;

    prisma = moduleRef.get(PrismaService);
    outbox = moduleRef.get(AuthOutboxService);
    customerAuthService = moduleRef.get(CustomerAuthService);
    platformAuthService = moduleRef.get(PlatformAuthService);

    // Hard-assert live connection is targeting disposable DB and never preserved `nuweraa`
    const dbIdentity = await prisma.$queryRaw<
      Array<{ db_name: string; pg_ver: string }>
    >`SELECT current_database() AS db_name, version() AS pg_ver`;
    expect(dbIdentity[0]?.db_name).toBe(dbName);
    expect(dbIdentity[0]?.db_name.toLowerCase()).not.toBe("nuweraa");
    disposableDbActive = true;
  });

  afterAll(async () => {
    try {
      await prisma?.$disconnect();
    } catch {
      // ignore disconnect errors during teardown
    }
    if (app) {
      app.getHttpServer()?.closeAllConnections?.();
      await app.close();
    }
    stopEphemeralWindowsPg(ephemeralPgHandle);
  });

  beforeEach(() => {
    defaultAuthRateLimiter.clearAll();
    clearAllTotpReplayState();
  });

  it("verifies @Public() health route, default-deny unannotated route, and unauthenticated rejections (D-055, MFA-T-02)", async () => {
    if (!disposableDbActive) {
      expect(requireDisposableDb).toBe(false);
      return;
    }
    const live = await apiCall("GET", "/health/live");
    expect(live.status).toBe(200);
    expect(live.body.status).toBe("ok");

    const unannotated = await apiCall("GET", "/probe/unannotated");
    expect(unannotated.status).toBe(403);
    expect(unannotated.body.error.code).toBe("PERMISSION_DENIED");

    const noCustAuth = await apiCall("GET", "/auth/customer/session");
    expect(noCustAuth.status).toBe(401);
    expect(noCustAuth.body.error.code).toBe("AUTH_REQUIRED");

    const noPlatAuth = await apiCall("GET", "/auth/platform/session");
    expect(noPlatAuth.status).toBe(401);
    expect(noPlatAuth.body.error.code).toBe("AUTH_REQUIRED");

    // No public self-signup endpoint exists (MFA-T-02) & wrong bootstrap secret is denied
    const publicSignup = await apiCall("POST", "/auth/customer/register", {
      body: { email: "attacker@evil.test", password: STRONG_PW_1 },
    });
    expect(publicSignup.status).toBe(404);

    const badBootstrap = await apiCall("POST", "/auth/customer/bootstrap", {
      body: {
        bootstrapSecret: "wrong-secret",
        tenantCode: "RETAIL-LK-01",
        email: "ceo@retail-lk.test",
        fullName: "Nimal Perera",
        password: STRONG_PW_1,
      },
    });
    expect(badBootstrap.status).toBe(400);
    expect(badBootstrap.body.error.code).toBe("BOOTSTRAP_TOKEN_INVALID");
  });

  it("executes full DEMO_02 customer bootstrap, replay block, pre-MFA isolation, TOTP verify, recovery codes, and rate limiting (MFA-T-01, MFA-T-04..06)", async () => {
    if (!disposableDbActive) {
      expect(requireDisposableDb).toBe(false);
      return;
    }
    // 1. One-time customer Super Admin bootstrap
    const boot = await apiCall("POST", "/auth/customer/bootstrap", {
      body: {
        bootstrapSecret: CUST_BOOTSTRAP_SECRET,
        tenantCode: "RETAIL-LK-01",
        email: "superadmin@retail-lk.test",
        fullName: "Nimal Perera",
        password: STRONG_PW_1,
      },
    });
    expect(boot.status).toBe(201);
    expect(boot.body.accountState).toBe("MFA_ENROLLMENT_PENDING");
    expect(boot.body.nextStep).toBe("MFA_ENROLL");
    knownPlaintextSecrets.push(boot.body.challengeToken);

    // 2. Replay of bootstrap secret for the tenant MUST fail with 409 (MFA-T-01)
    const replayBoot = await apiCall("POST", "/auth/customer/bootstrap", {
      body: {
        bootstrapSecret: CUST_BOOTSTRAP_SECRET,
        tenantCode: "RETAIL-LK-01",
        email: "second@retail-lk.test",
        fullName: "Replay Attacker",
        password: STRONG_PW_1,
      },
    });
    expect(replayBoot.status).toBe(409);
    expect(replayBoot.body.error.code).toBe("BOOTSTRAP_ALREADY_COMPLETED");

    // 3. Pre-MFA challengeToken has ZERO operational privileges on protected endpoints (MFA-T-04)
    const preMfaSessionAttempt = await apiCall("GET", "/auth/customer/session", {
      bearer: boot.body.challengeToken,
    });
    expect(preMfaSessionAttempt.status).toBe(403);
    expect(preMfaSessionAttempt.body.error.code).toBe("MFA_ENROLLMENT_REQUIRED");

    // 4. Enroll TOTP MFA -> secret encrypted at rest, shown once
    const enroll = await apiCall("POST", "/auth/customer/mfa/enroll", {
      body: { challengeToken: boot.body.challengeToken },
    });
    expect(enroll.status).toBe(200);
    expect(enroll.body.otpauthUri).toContain("otpauth://totp/");
    expect(enroll.body.manualEntryKey.length).toBeGreaterThanOrEqual(32);
    knownPlaintextSecrets.push(enroll.body.manualEntryKey);
    knownPlaintextSecrets.push(enroll.body.otpauthUri);

    // Verify DB stores encrypted Bytes, never raw Base32 secret
    const dbFactor = await prisma.customerMFAFactor.findUnique({
      where: { id: enroll.body.enrollmentId },
    });
    expect(dbFactor.status).toBe("PENDING");
    expect(
      Buffer.from(dbFactor.encryptedSecret).toString("utf8"),
    ).not.toContain(enroll.body.manualEntryKey);

    // 5. Invalid TOTP code rejected before enabling MFA (MFA-T-05)
    const badVerify = await apiCall("POST", "/auth/customer/mfa/verify", {
      body: {
        challengeToken: boot.body.challengeToken,
        enrollmentId: enroll.body.enrollmentId,
        totpCode: "000000",
      },
    });
    expect(badVerify.status).toBe(401);
    expect(badVerify.body.error.code).toBe("MFA_CODE_INVALID");

    // 6. Live 6-digit TOTP verifies factor, issues 8 recovery codes once, and sets nwr_cust_sid cookie
    const validTotp = generateTotpCode(enroll.body.manualEntryKey);
    const verified = await apiCall("POST", "/auth/customer/mfa/verify", {
      body: {
        challengeToken: boot.body.challengeToken,
        enrollmentId: enroll.body.enrollmentId,
        totpCode: validTotp,
      },
    });
    expect(verified.status).toBe(200);
    expect(verified.body.mfaVerified).toBe(true);
    expect(verified.body.recoveryCodes).toHaveLength(8);
    knownPlaintextSecrets.push(...verified.body.recoveryCodes);

    const custCookie = extractCookiePair(verified.setCookie, "nwr_cust_sid");
    knownPlaintextSecrets.push(custCookie.split("=")[1]!);

    // Verify DB stores hashed recovery codes and hashed session token only
    const dbCodes = await prisma.customerMFARecoveryCode.findMany({
      where: { userId: boot.body.actorId },
    });
    expect(dbCodes).toHaveLength(8);
    for (const row of dbCodes) {
      expect(verified.body.recoveryCodes).not.toContain(row.codeHash);
    }

    // 7. Replaying the same TOTP code on a fresh login challenge within the same 30s step is blocked (MFA-T-05)
    const secondLogin = await apiCall("POST", "/auth/customer/login", {
      body: {
        email: "superadmin@retail-lk.test",
        password: STRONG_PW_1,
      },
    });
    expect(secondLogin.status).toBe(200);
    expect(secondLogin.body.nextStep).toBe("MFA_CHALLENGE");

    const replayedTotp = await apiCall("POST", "/auth/customer/mfa/challenge", {
      body: {
        challengeToken: secondLogin.body.challengeToken,
        totpCode: validTotp,
      },
    });
    expect(replayedTotp.status).toBe(401);
    expect(replayedTotp.body.error.code).toBe("MFA_CODE_INVALID");

    // 8. Single-use recovery code succeeds once and fails on second use (MFA-T-06)
    const oneRecoveryCode = verified.body.recoveryCodes[0]!;
    const recoveryChallenge1 = await apiCall(
      "POST",
      "/auth/customer/mfa/challenge",
      {
        body: {
          challengeToken: secondLogin.body.challengeToken,
          recoveryCode: oneRecoveryCode,
        },
      },
    );
    expect(recoveryChallenge1.status).toBe(200);
    expect(recoveryChallenge1.body.usedRecoveryCode).toBe(true);

    const thirdLogin = await apiCall("POST", "/auth/customer/login", {
      body: {
        email: "superadmin@retail-lk.test",
        password: STRONG_PW_1,
      },
    });
    const recoveryChallengeReplay = await apiCall(
      "POST",
      "/auth/customer/mfa/challenge",
      {
        body: {
          challengeToken: thirdLogin.body.challengeToken,
          recoveryCode: oneRecoveryCode,
        },
      },
    );
    expect(recoveryChallengeReplay.status).toBe(401);
    expect(recoveryChallengeReplay.body.error.code).toBe("MFA_CODE_INVALID");

    // 9. 5 rapid failed login attempts trigger 429 RATE_LIMITED on the 6th attempt
    for (let i = 0; i < 5; i += 1) {
      const failRes = await apiCall("POST", "/auth/customer/login", {
        body: {
          email: "superadmin@retail-lk.test",
          password: "WrongPassword!123",
        },
        headers: { "x-forwarded-for": "203.0.113.55" },
      });
      expect(failRes.status).toBe(401);
    }
    const throttledRes = await apiCall("POST", "/auth/customer/login", {
      body: {
        email: "superadmin@retail-lk.test",
        password: "WrongPassword!123",
      },
      headers: { "x-forwarded-for": "203.0.113.55" },
    });
    expect(throttledRes.status).toBe(429);
    expect(throttledRes.body.error.code).toBe("RATE_LIMITED");
  });

  it("enforces 24h hashed single-use invitations, ADMIN role/OU ceilings, transitive descendant OU scopes, and cross-tenant IDOR protection (MFA-T-03, MFA-T-08..10, D-043)", async () => {
    if (!disposableDbActive) {
      expect(requireDisposableDb).toBe(false);
      return;
    }
    // Sign in as bootstrapped Super Admin using recovery code #2
    const superUser = await prisma.user.findFirst({
      where: { email: "superadmin@retail-lk.test" },
    });
    const factor = await prisma.customerMFAFactor.findFirst({
      where: { userId: superUser.id, status: "VERIFIED" },
    });
    expect(factor).not.toBeNull();

    // Create active session via recovery code #2? Or issue fresh TOTP via login + challenge
    const loginRes = await apiCall("POST", "/auth/customer/login", {
      body: { email: "superadmin@retail-lk.test", password: STRONG_PW_1 },
    });
    // Use unused recovery code from DB? Let's decrypt or mint a fresh recovery test via second unused code from knownPlaintextSecrets!
    // Even cleaner: generate TOTP at current timestamp (clearAllTotpReplayState ran in beforeEach)
    const { decryptTotpSecret } = await import("./crypto.util");
    const superSecret = decryptTotpSecret(factor.encryptedSecret);
    const superChal = await apiCall("POST", "/auth/customer/mfa/challenge", {
      body: {
        challengeToken: loginRes.body.challengeToken,
        totpCode: generateTotpCode(superSecret),
      },
    });
    expect(superChal.status).toBe(200);
    const superCookie = extractCookiePair(superChal.setCookie, "nwr_cust_sid");

    const sessionRes = await apiCall("GET", "/auth/customer/session", {
      cookie: superCookie,
    });
    expect(sessionRes.status).toBe(200);
    const orgId = sessionRes.body.actor.organizationId as string;
    const tenantAId = sessionRes.body.actor.tenantId as string;

    // Seed OU hierarchy in Org A + a second isolated Tenant B
    const now = new Date();
    const ouWest = await prisma.organizationUnit.create({
      data: {
        organizationId: orgId,
        parentUnitId: null,
        name: "Western Province Division",
        unitType: "DIVISION",
        status: "ACTIVE",
        createdAt: now,
      },
    });
    const ouColomboStore = await prisma.organizationUnit.create({
      data: {
        organizationId: orgId,
        parentUnitId: ouWest.id,
        name: "Colombo Flagship Supermarket",
        unitType: "STORE",
        status: "ACTIVE",
        createdAt: now,
      },
    });
    const ouEast = await prisma.organizationUnit.create({
      data: {
        organizationId: orgId,
        parentUnitId: null,
        name: "Eastern Province Division",
        unitType: "DIVISION",
        status: "ACTIVE",
        createdAt: now,
      },
    });
    const teamCheckout = await prisma.team.create({
      data: {
        organizationId: orgId,
        organizationUnitId: ouColomboStore.id,
        name: "Colombo Checkout Operations",
        status: "ACTIVE",
        createdAt: now,
      },
    });

    const tenantB = await prisma.tenant.create({
      data: {
        tenantCode: "RETAIL-LK-02",
        contactEmail: "owner@tenant-b.test",
        lifecycleState: "ACTIVE",
        createdAt: now,
        activatedAt: now,
      },
    });
    await prisma.organization.create({
      data: {
        tenantId: tenantB.id,
        name: "Tenant B Supermarket Group",
        timezone: "Asia/Colombo",
        status: "ACTIVE",
        createdAt: now,
      },
    });

    // MFA-T-08: Super Admin can invite Co-Super Admin post-launch
    const coSuperInvite = await apiCall("POST", "/auth/customer/invitations", {
      cookie: superCookie,
      body: {
        email: "cosuper@retail-lk.test",
        targetRole: "SUPER_ADMIN",
      },
    });
    expect(coSuperInvite.status).toBe(201);
    expect(JSON.stringify(coSuperInvite.body)).not.toContain("cinv_");

    // Super Admin invites ADMIN scoped to parent ouWest
    const adminInvite = await apiCall("POST", "/auth/customer/invitations", {
      cookie: superCookie,
      body: {
        email: "west.admin@retail-lk.test",
        targetRole: "ADMIN",
        organizationUnitScopeIds: [ouWest.id],
      },
    });
    expect(adminInvite.status).toBe(201);

    const dispatchedAdminInvite = outbox.consumeLatestForReference(
      adminInvite.body.invitationId,
    )!;
    expect(dispatchedAdminInvite).toBeDefined();
    knownPlaintextSecrets.push(dispatchedAdminInvite.rawToken);

    // Verify DB stores SHA-256 tokenHash only
    const dbInvite = await prisma.customerInvitation.findUnique({
      where: { id: adminInvite.body.invitationId },
    });
    expect(dbInvite.tokenHash).toBe(
      hashOpaqueToken(dispatchedAdminInvite.rawToken),
    );
    expect(dbInvite.tokenHash).not.toBe(dispatchedAdminInvite.rawToken);

    // Redeem ADMIN invitation -> enroll & verify TOTP
    const adminRedeem = await apiCall(
      "POST",
      "/auth/customer/invitations/redeem",
      {
        body: {
          invitationToken: dispatchedAdminInvite.rawToken,
          fullName: "Kavindi Silva",
          password: STRONG_PW_2,
        },
      },
    );
    expect(adminRedeem.status).toBe(200);
    expect(adminRedeem.body.accountState).toBe("MFA_ENROLLMENT_PENDING");

    // MFA-T-03: Single-use invitation token cannot be redeemed a second time
    const replayInviteRedeem = await apiCall(
      "POST",
      "/auth/customer/invitations/redeem",
      {
        body: {
          invitationToken: dispatchedAdminInvite.rawToken,
          fullName: "Replay User",
          password: STRONG_PW_2,
        },
      },
    );
    expect(replayInviteRedeem.status).toBe(400);
    expect(replayInviteRedeem.body.error.code).toBe(
      "INVITATION_INVALID_OR_EXPIRED",
    );

    // MFA-T-03: Expired (>24h) invitation token is rejected
    const expiredCoSuperToken = outbox.consumeLatestForReference(
      coSuperInvite.body.invitationId,
    )!.rawToken;
    knownPlaintextSecrets.push(expiredCoSuperToken);
    await prisma.customerInvitation.update({
      where: { id: coSuperInvite.body.invitationId },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    const expiredRedeem = await apiCall(
      "POST",
      "/auth/customer/invitations/redeem",
      {
        body: {
          invitationToken: expiredCoSuperToken,
          fullName: "Late CoSuper",
          password: STRONG_PW_2,
        },
      },
    );
    expect(expiredRedeem.status).toBe(400);
    expect(expiredRedeem.body.error.code).toBe("INVITATION_INVALID_OR_EXPIRED");

    // Complete ADMIN MFA enrollment & verification
    const adminEnroll = await apiCall("POST", "/auth/customer/mfa/enroll", {
      body: { challengeToken: adminRedeem.body.challengeToken },
    });
    knownPlaintextSecrets.push(
      adminEnroll.body.manualEntryKey,
      adminEnroll.body.otpauthUri,
    );
    const adminVerify = await apiCall("POST", "/auth/customer/mfa/verify", {
      body: {
        challengeToken: adminRedeem.body.challengeToken,
        enrollmentId: adminEnroll.body.enrollmentId,
        totpCode: generateTotpCode(adminEnroll.body.manualEntryKey),
      },
    });
    expect(adminVerify.status).toBe(200);
    knownPlaintextSecrets.push(...adminVerify.body.recoveryCodes);
    const adminCookie = extractCookiePair(adminVerify.setCookie, "nwr_cust_sid");

    // Verify server-derived transitive descendant OU scope (ouWest + child ouColomboStore, NOT ouEast)
    const adminSession = await apiCall("GET", "/auth/customer/session", {
      cookie: adminCookie,
      headers: { "x-tenant-id": tenantB.id },
    });
    expect(adminSession.status).toBe(200);
    expect(adminSession.body.actor.tenantId).toBe(tenantAId);
    expect(adminSession.body.actor.role).toBe("ADMIN");
    expect(adminSession.body.actor.organizationUnitScopeIds).toEqual(
      expect.arrayContaining([ouWest.id, ouColomboStore.id]),
    );
    expect(adminSession.body.actor.organizationUnitScopeIds).not.toContain(
      ouEast.id,
    );
    expect(adminSession.body.actor.teamScopeIds).toContain(teamCheckout.id);

    // MFA-T-09: ADMIN attempting to invite SUPER_ADMIN -> 403 INVITATION_ROLE_CEILING_EXCEEDED
    const adminInvitesSuper = await apiCall(
      "POST",
      "/auth/customer/invitations",
      {
        cookie: adminCookie,
        body: {
          email: "escalate@retail-lk.test",
          targetRole: "SUPER_ADMIN",
          organizationUnitScopeIds: [ouWest.id],
        },
      },
    );
    expect(adminInvitesSuper.status).toBe(403);
    expect(adminInvitesSuper.body.error.code).toBe(
      "INVITATION_ROLE_CEILING_EXCEEDED",
    );

    // ADMIN attempting to invite user in out-of-scope ouEast -> 403 SCOPE_DENIED
    const adminInvitesOutOfScope = await apiCall(
      "POST",
      "/auth/customer/invitations",
      {
        cookie: adminCookie,
        body: {
          email: "east.leader@retail-lk.test",
          targetRole: "TEAM_LEADER",
          organizationUnitScopeIds: [ouEast.id],
        },
      },
    );
    expect(adminInvitesOutOfScope.status).toBe(403);
    expect(adminInvitesOutOfScope.body.error.code).toBe("SCOPE_DENIED");

    // MFA-T-10: Scoped endpoint enforces OU scope and cross-tenant IDOR/BOLA rejection on every request
    const inScopeMutation = await apiCall(
      "POST",
      `/probe/customer/ou-mutation/${ouColomboStore.id}`,
      {
        cookie: adminCookie,
        body: { tenantId: tenantB.id, role: "SUPER_ADMIN" },
      },
    );
    expect(inScopeMutation.status).toBe(201);
    expect(inScopeMutation.body.actorTenantId).toBe(tenantAId);

    const outOfScopeMutation = await apiCall(
      "POST",
      `/probe/customer/ou-mutation/${ouEast.id}`,
      { cookie: adminCookie, body: {} },
    );
    expect(outOfScopeMutation.status).toBe(403);
    expect(outOfScopeMutation.body.error.code).toBe("SCOPE_DENIED");

    const crossTenantRead = await apiCall(
      "GET",
      `/probe/customer/kpi-summary/${tenantB.id}`,
      { cookie: adminCookie },
    );
    expect(crossTenantRead.status).toBe(403);
    expect(crossTenantRead.body.error.code).toBe("SCOPE_DENIED");

    // ADMIN invites MEMBER in descendant teamCheckout -> MEMBER cannot call /invitations
    const memberInvite = await apiCall("POST", "/auth/customer/invitations", {
      cookie: adminCookie,
      body: {
        email: "cashier.member@retail-lk.test",
        targetRole: "MEMBER",
        teamId: teamCheckout.id,
      },
    });
    expect(memberInvite.status).toBe(201);
    const memberRawToken = outbox.consumeLatestForReference(
      memberInvite.body.invitationId,
    )!.rawToken;
    knownPlaintextSecrets.push(memberRawToken);

    const memberRedeem = await apiCall(
      "POST",
      "/auth/customer/invitations/redeem",
      {
        body: {
          invitationToken: memberRawToken,
          fullName: "Kasun Jayasuriya",
          password: STRONG_PW_2,
        },
      },
    );
    const memberEnroll = await apiCall("POST", "/auth/customer/mfa/enroll", {
      body: { challengeToken: memberRedeem.body.challengeToken },
    });
    knownPlaintextSecrets.push(
      memberEnroll.body.manualEntryKey,
      memberEnroll.body.otpauthUri,
    );
    const memberVerify = await apiCall("POST", "/auth/customer/mfa/verify", {
      body: {
        challengeToken: memberRedeem.body.challengeToken,
        enrollmentId: memberEnroll.body.enrollmentId,
        totpCode: generateTotpCode(memberEnroll.body.manualEntryKey),
      },
    });
    knownPlaintextSecrets.push(...memberVerify.body.recoveryCodes);
    const memberCookie = extractCookiePair(
      memberVerify.setCookie,
      "nwr_cust_sid",
    );

    const memberSession = await apiCall("GET", "/auth/customer/session", {
      cookie: memberCookie,
    });
    expect(memberSession.body.actor.role).toBe("MEMBER");
    expect(memberSession.body.actor.teamScopeIds).toEqual([teamCheckout.id]);

    const memberInvitesAttempt = await apiCall(
      "POST",
      "/auth/customer/invitations",
      {
        cookie: memberCookie,
        body: { email: "nope@retail-lk.test", targetRole: "MEMBER" },
      },
    );
    expect(memberInvitesAttempt.status).toBe(403);
    expect(memberInvitesAttempt.body.error.code).toBe("PERMISSION_DENIED");
  });

  it("lists/resends/revokes invitations and exposes user/membership directory with scope-aware controls (DEMO_05)", async () => {
    if (!disposableDbActive) {
      expect(requireDisposableDb).toBe(false);
      return;
    }

    const superUser = await prisma.user.findFirst({ where: { email: "superadmin@retail-lk.test" } });
    const adminUser = await prisma.user.findFirst({ where: { email: "west.admin@retail-lk.test" } });
    expect(superUser).not.toBeNull();
    expect(adminUser).not.toBeNull();

    // Fresh MFA sessions (replay guard cleared in beforeEach).
    const { decryptTotpSecret } = await import("./crypto.util");
    const superFactor = await prisma.customerMFAFactor.findFirst({ where: { userId: superUser!.id, status: "VERIFIED" } });
    const adminFactor = await prisma.customerMFAFactor.findFirst({ where: { userId: adminUser!.id, status: "VERIFIED" } });
    const superLogin = await apiCall("POST", "/auth/customer/login", { body: { email: "superadmin@retail-lk.test", password: STRONG_PW_1 } });
    const superChal = await apiCall("POST", "/auth/customer/mfa/challenge", { body: { challengeToken: superLogin.body.challengeToken, totpCode: generateTotpCode(decryptTotpSecret(superFactor!.encryptedSecret)) } });
    const superCookie = extractCookiePair(superChal.setCookie, "nwr_cust_sid");
    const adminLogin = await apiCall("POST", "/auth/customer/login", { body: { email: "west.admin@retail-lk.test", password: STRONG_PW_2 } });
    const adminChal = await apiCall("POST", "/auth/customer/mfa/challenge", { body: { challengeToken: adminLogin.body.challengeToken, totpCode: generateTotpCode(decryptTotpSecret(adminFactor!.encryptedSecret)) } });
    const adminCookie = extractCookiePair(adminChal.setCookie, "nwr_cust_sid");

    const superSession = await apiCall("GET", "/auth/customer/session", { cookie: superCookie });
    const orgId = superSession.body.actor.organizationId as string;
    const ouWest = await prisma.organizationUnit.findFirst({ where: { organizationId: orgId, name: "Western Province Division" } });
    const team = await prisma.team.findFirst({ where: { organizationId: orgId, name: "Colombo Checkout Operations" } });
    const ouEast = await prisma.organizationUnit.findFirst({ where: { organizationId: orgId, name: "Eastern Province Division" } });
    expect(ouWest).not.toBeNull();
    expect(team).not.toBeNull();
    expect(ouEast).not.toBeNull();

    // Out-of-scope ADMIN whose OU scope does not intersect west.admin's scope.
    const eastAdmin = await prisma.user.create({ data: { organizationId: orgId, displayName: "Eastern Admin", email: "east.admin@retail-lk.test", passwordHash: "not-a-real-hash", accountStatus: "ACTIVE", mfaStatus: "VERIFIED", createdAt: new Date() } });
    const eastAssignment = await prisma.roleAssignment.create({ data: { userId: eastAdmin.id, role: "ADMIN", status: "ACTIVE", effectiveFrom: new Date(Date.now() - 86400000) } });
    await prisma.roleAssignmentScope.create({ data: { roleAssignmentId: eastAssignment.id, organizationUnitId: ouEast!.id, createdAt: new Date() } });

    // User with one in-scope MEMBER assignment and one out-of-scope ADMIN assignment:
    // directory must report only in-scope role/OU metadata to west.admin.
    const multiScope = await prisma.user.create({ data: { organizationId: orgId, displayName: "Mixed Scope User", email: "mixed.scope@retail-lk.test", passwordHash: "not-a-real-hash", accountStatus: "ACTIVE", mfaStatus: "VERIFIED", createdAt: new Date() } });
    const multiScopeOut = await prisma.roleAssignment.create({ data: { userId: multiScope.id, role: "ADMIN", status: "ACTIVE", effectiveFrom: new Date(Date.now() - 86400000) } });
    await prisma.roleAssignmentScope.create({ data: { roleAssignmentId: multiScopeOut.id, organizationUnitId: ouEast!.id, createdAt: new Date() } });
    const multiScopeIn = await prisma.roleAssignment.create({ data: { userId: multiScope.id, role: "MEMBER", status: "ACTIVE", effectiveFrom: new Date(Date.now() - 86400000) } });
    await prisma.roleAssignmentScope.create({ data: { roleAssignmentId: multiScopeIn.id, organizationUnitId: ouWest!.id, createdAt: new Date() } });

    const eastTeam = await prisma.team.create({ data: { organizationId: orgId, organizationUnitId: ouEast!.id, name: "Eastern QA Team", status: "ACTIVE", createdAt: new Date() } });
    await prisma.teamMembership.create({ data: { teamId: eastTeam.id, memberUserId: multiScope.id, startAt: new Date(Date.now() - 86400000), isPrimary: false, status: "ACTIVE" } });

    // Admin issues a pending invitation (team-scoped MEMBER).
    const invite = await apiCall("POST", "/auth/customer/invitations", {
      cookie: adminCookie,
      body: { email: "demo5.member@retail-lk.test", targetRole: "MEMBER", organizationUnitScopeIds: [ouWest!.id], teamId: team!.id },
    });
    expect(invite.status).toBe(201);
    expect(JSON.stringify(invite.body)).not.toContain("cinv_");

    // List invitations: admin sees own; member denied.
    const adminList = await apiCall("GET", "/auth/customer/invitations", { cookie: adminCookie });
    expect(adminList.status).toBe(200);
    const adminListed = adminList.body.find((i: any) => i.invitationId === invite.body.invitationId);
    expect(adminListed?.status).toBe("PENDING");
    expect(adminListed?.createdByUserId).toBe(adminUser!.id);
    expect(adminListed?.organizationUnitScopeIds).toContain(ouWest!.id);
    expect(JSON.stringify(adminList.body)).not.toContain("tokenHash");

    const memberAssignment = await prisma.roleAssignment.findFirst({ where: { role: "MEMBER", status: "ACTIVE" } });
    expect(memberAssignment).not.toBeNull();
    const memberUser = await prisma.user.findUnique({ where: { id: memberAssignment!.userId } });
    expect(memberUser).not.toBeNull();
    const memberFactor = await prisma.customerMFAFactor.findFirst({ where: { userId: memberUser!.id, status: "VERIFIED" } });
    expect(memberFactor).not.toBeNull();
    const memberLogin = await apiCall("POST", "/auth/customer/login", { body: { email: memberUser!.email, password: STRONG_PW_2 } });
    const memberChal = await apiCall("POST", "/auth/customer/mfa/challenge", { body: { challengeToken: memberLogin.body.challengeToken, totpCode: generateTotpCode(decryptTotpSecret(memberFactor!.encryptedSecret)) } });
    const memberCookie = extractCookiePair(memberChal.setCookie, "nwr_cust_sid");
    const memberList = await apiCall("GET", "/auth/customer/invitations", { cookie: memberCookie });
    expect(memberList.status).toBe(403);

    const superList = await apiCall("GET", "/auth/customer/invitations", { cookie: superCookie });
    expect(superList.status).toBe(200);
    expect(superList.body.some((i: any) => i.invitationId === invite.body.invitationId)).toBe(true);

    // Resend: new pending token, old pending revoked.
    const resendable = await prisma.customerInvitation.create({ data: { organizationId: orgId, invitedByUserId: adminUser!.id, inviteeEmail: "demo5.resend@retail-lk.test", intendedRole: "MEMBER", initialTeamId: team!.id, tokenHash: hashOpaqueToken("cinv_demo5_resend"), expiresAt: new Date(Date.now() + 86400000), status: "PENDING" } });
    await prisma.customerInvitationScope.create({ data: { invitationId: resendable.id, organizationUnitId: ouWest!.id, createdAt: new Date() } });
    const resent = await apiCall("POST", `/auth/customer/invitations/${resendable.id}/resend`, { cookie: adminCookie });
    expect(resent.status).toBe(200);
    expect(resent.body.invitationId).not.toBe(resendable.id);
    expect(JSON.stringify(resent.body)).not.toContain("cinv_");
    const oldInvite = await prisma.customerInvitation.findUnique({ where: { id: resendable.id } });
    expect(oldInvite!.status).toBe("REVOKED");
    const resentRow = await prisma.customerInvitation.findUnique({ where: { id: resent.body.invitationId } });
    expect(resentRow!.status).toBe("PENDING");
    expect(resentRow!.initialTeamId).toBe(team!.id);

    // Wrong admin cannot resend SUPER_ADMIN-created invitation.
    const coSuper = await prisma.customerInvitation.findFirst({ where: { organizationId: orgId, intendedRole: "SUPER_ADMIN", inviteeEmail: "cosuper@retail-lk.test" } });
    expect(coSuper).not.toBeNull();
    const wrongAdminResend = await apiCall("POST", `/auth/customer/invitations/${coSuper!.id}/resend`, { cookie: adminCookie });
    expect(wrongAdminResend.status).toBe(403);

    // Resend revalidates the role ceiling against current actor authority.
    const ceilingResend = await prisma.customerInvitation.create({ data: { organizationId: orgId, invitedByUserId: adminUser!.id, inviteeEmail: "ceiling.resend@retail-lk.test", intendedRole: "SUPER_ADMIN", tokenHash: hashOpaqueToken("cinv_demo5_ceiling_resend"), expiresAt: new Date(Date.now() + 86400000), status: "PENDING" } });
    await prisma.customerInvitationScope.create({ data: { invitationId: ceilingResend.id, organizationUnitId: ouWest!.id, createdAt: new Date() } });
    const ceilingResendRes = await apiCall("POST", `/auth/customer/invitations/${ceilingResend.id}/resend`, { cookie: adminCookie });
    expect(ceilingResendRes.status).toBe(403);
    expect(ceilingResendRes.body.error.code).toBe("INVITATION_ROLE_CEILING_EXCEEDED");

    // Resend revalidates ADMIN OU scope: out-of-scope OU and unscoped invitations denied.
    const outOfScopeResend = await prisma.customerInvitation.create({ data: { organizationId: orgId, invitedByUserId: adminUser!.id, inviteeEmail: "east.resend@retail-lk.test", intendedRole: "MEMBER", tokenHash: hashOpaqueToken("cinv_demo5_out_of_scope_resend"), expiresAt: new Date(Date.now() + 86400000), status: "PENDING" } });
    await prisma.customerInvitationScope.create({ data: { invitationId: outOfScopeResend.id, organizationUnitId: ouEast!.id, createdAt: new Date() } });
    const outOfScopeResendRes = await apiCall("POST", `/auth/customer/invitations/${outOfScopeResend.id}/resend`, { cookie: adminCookie });
    expect(outOfScopeResendRes.status).toBe(403);
    expect(outOfScopeResendRes.body.error.code).toBe("SCOPE_DENIED");

    const unscopedResend = await prisma.customerInvitation.create({ data: { organizationId: orgId, invitedByUserId: adminUser!.id, inviteeEmail: "unscoped.resend@retail-lk.test", intendedRole: "MEMBER", tokenHash: hashOpaqueToken("cinv_demo5_unscoped_resend"), expiresAt: new Date(Date.now() + 86400000), status: "PENDING" } });
    const unscopedResendRes = await apiCall("POST", `/auth/customer/invitations/${unscopedResend.id}/resend`, { cookie: adminCookie });
    expect(unscopedResendRes.status).toBe(403);
    expect(unscopedResendRes.body.error.code).toBe("SCOPE_DENIED");

    // Revoke pending; cannot revoke again.
    const revoke = await apiCall("POST", `/auth/customer/invitations/${resent.body.invitationId}/revoke`, { cookie: adminCookie });
    expect(revoke.status).toBe(200);
    expect(revoke.body.status).toBe("REVOKED");
    const revokeAgain = await apiCall("POST", `/auth/customer/invitations/${resent.body.invitationId}/revoke`, { cookie: adminCookie });
    expect(revokeAgain.status).toBe(400);
    expect(revokeAgain.body.error.code).toBe("INVITATION_INVALID_OR_EXPIRED");

    // Users directory (ADMIN/SUPER_ADMIN only).
    const usersRes = await apiCall("GET", "/auth/customer/users", { cookie: adminCookie });
    expect(usersRes.status).toBe(200);
    const listedAdmin = usersRes.body.find((u: any) => u.email === "west.admin@retail-lk.test");
    expect(listedAdmin?.role).toBe("ADMIN");
    expect(JSON.stringify(usersRes.body)).not.toContain("passwordHash");
    const adminVisibleEmails = usersRes.body.map((u: any) => u.email);
    expect(adminVisibleEmails).toContain("west.admin@retail-lk.test");
    expect(adminVisibleEmails).toContain("cashier.member@retail-lk.test");
    expect(adminVisibleEmails).not.toContain("superadmin@retail-lk.test");
    expect(adminVisibleEmails).not.toContain("east.admin@retail-lk.test");
    const listedMultiScope = usersRes.body.find((u: any) => u.email === "mixed.scope@retail-lk.test");
    expect(listedMultiScope?.role).toBe("MEMBER");
    const superUsersRes = await apiCall("GET", "/auth/customer/users", { cookie: superCookie });
    expect(superUsersRes.status).toBe(200);
    const superVisibleEmails = superUsersRes.body.map((u: any) => u.email);
    expect(superVisibleEmails).toContain("superadmin@retail-lk.test");
    expect(superVisibleEmails).toContain("east.admin@retail-lk.test");
    const memberUsers = await apiCall("GET", "/auth/customer/users", { cookie: memberCookie });
    expect(memberUsers.status).toBe(403);

    // Memberships: member sees self; admin sees org.
    const memberMemberships = await apiCall("GET", "/auth/customer/memberships", { cookie: memberCookie });
    expect(memberMemberships.status).toBe(200);
    expect(memberMemberships.body).toHaveLength(1);
    expect(memberMemberships.body[0].userId).toBe(memberUser!.id);
    expect(memberMemberships.body[0].teams.some((t: any) => t.teamId === team!.id && t.relationship === "MEMBER")).toBe(true);
    const adminMemberships = await apiCall("GET", "/auth/customer/memberships", { cookie: adminCookie });
    expect(adminMemberships.status).toBe(200);
    const adminOwn = adminMemberships.body.find((m: any) => m.userId === adminUser!.id);
    expect(adminOwn?.role).toBe("ADMIN");
    expect(adminOwn?.organizationUnitIds).toContain(ouWest!.id);
    const adminMembershipIds = adminMemberships.body.map((m: any) => m.userId);
    expect(adminMembershipIds).toContain(memberUser!.id);
    expect(adminMembershipIds).not.toContain(superUser!.id);
    expect(adminMembershipIds).not.toContain(eastAdmin.id);
    const adminMultiScope = adminMemberships.body.find((m: any) => m.userId === multiScope.id);
    expect(adminMultiScope?.role).toBe("MEMBER");
    expect(adminMultiScope?.organizationUnitIds).toEqual([ouWest!.id]);
    expect(adminMultiScope?.organizationUnitIds).not.toContain(ouEast!.id);
    expect(adminMultiScope?.teams.some((t: any) => t.teamId === eastTeam.id)).toBe(false);
    const superMultiScope = (await apiCall("GET", "/auth/customer/memberships", { cookie: superCookie })).body.find((m: any) => m.userId === multiScope.id);
    expect(superMultiScope?.role).toBe("ADMIN");
    expect(superMultiScope?.organizationUnitIds).toEqual(expect.arrayContaining([ouWest!.id, ouEast!.id]));
    expect(superMultiScope?.teams.some((t: any) => t.teamId === eastTeam.id)).toBe(true);

    // Cross-tenant revoke denied (do not create PlatformOperator; bootstrap test follows).
    const tenantB = await prisma.tenant.findUnique({ where: { tenantCode: "RETAIL-LK-02" } });
    const otherOrg = await prisma.organization.findFirst({ where: { tenantId: tenantB!.id } });
    const foreignInviter = await prisma.user.create({ data: { organizationId: otherOrg!.id, displayName: "Tenant B Admin", email: "admin@tenant-b.test", passwordHash: "x", accountStatus: "ACTIVE", mfaStatus: "VERIFIED", createdAt: new Date() } });
    const foreignInvite = await prisma.customerInvitation.create({ data: { organizationId: otherOrg!.id, invitedByUserId: foreignInviter.id, invitedByPlatformOperatorId: null, inviteeEmail: "foreign@x.test", intendedRole: "SUPER_ADMIN", tokenHash: hashOpaqueToken("cinv_foreign"), expiresAt: new Date(Date.now() + 86400000), status: "PENDING" } });
    const crossTenantRevoke = await apiCall("POST", `/auth/customer/invitations/${foreignInvite.id}/revoke`, { cookie: adminCookie });
    expect(crossTenantRevoke.status).toBe(400);
    expect(crossTenantRevoke.body.error.code).toBe("INVITATION_INVALID_OR_EXPIRED");

    const auditRows = await prisma.auditEvent.findMany({ where: { organizationId: orgId, action: { in: ["auth.customer.invitation.resent", "auth.customer.invitation.revoked"] } } });
    const actions = auditRows.map((a: any) => a.action);
    expect(actions).toContain("auth.customer.invitation.resent");
    expect(actions).toContain("auth.customer.invitation.revoked");
    expect(JSON.stringify(auditRows)).not.toContain("cinv_");
  });

  it("rate-limits invitation resend and revoke attempts per actor/client key (6th attempt in 60s returns 429 RATE_LIMITED) (DEMO_05)", async () => {
    if (!disposableDbActive) {
      expect(requireDisposableDb).toBe(false);
      return;
    }
    const adminUser = await prisma.user.findFirst({ where: { email: "west.admin@retail-lk.test" } });
    expect(adminUser).not.toBeNull();
    const { decryptTotpSecret } = await import("./crypto.util");
    const adminFactor = await prisma.customerMFAFactor.findFirst({ where: { userId: adminUser!.id, status: "VERIFIED" } });
    expect(adminFactor).not.toBeNull();
    const adminLogin = await apiCall("POST", "/auth/customer/login", { body: { email: "west.admin@retail-lk.test", password: STRONG_PW_2 } });
    const adminChal = await apiCall("POST", "/auth/customer/mfa/challenge", { body: { challengeToken: adminLogin.body.challengeToken, totpCode: generateTotpCode(decryptTotpSecret(adminFactor!.encryptedSecret)) } });
    const adminCookie = extractCookiePair(adminChal.setCookie, "nwr_cust_sid");
    const orgId = adminUser!.organizationId;
    const ouWest = await prisma.organizationUnit.findFirst({ where: { organizationId: orgId, name: "Western Province Division" } });
    const team = await prisma.team.findFirst({ where: { organizationId: orgId, name: "Colombo Checkout Operations" } });
    expect(ouWest).not.toBeNull();
    expect(team).not.toBeNull();

    let currentInvitationId = (await prisma.customerInvitation.create({ data: { organizationId: orgId, invitedByUserId: adminUser!.id, inviteeEmail: "ratelimit.resend@retail-lk.test", intendedRole: "MEMBER", initialTeamId: team!.id, tokenHash: hashOpaqueToken("cinv_demo5_ratelimit_resend_0"), expiresAt: new Date(Date.now() + 86400000), status: "PENDING" } })).id;
    await prisma.customerInvitationScope.create({ data: { invitationId: currentInvitationId, organizationUnitId: ouWest!.id, createdAt: new Date() } });

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const res = await apiCall("POST", `/auth/customer/invitations/${currentInvitationId}/resend`, { cookie: adminCookie });
      expect(res.status).toBe(200);
      currentInvitationId = res.body.invitationId;
    }
    const resendLimited = await apiCall("POST", `/auth/customer/invitations/${currentInvitationId}/resend`, { cookie: adminCookie });
    expect(resendLimited.status).toBe(429);
    expect(resendLimited.body.error.code).toBe("RATE_LIMITED");

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const res = await apiCall("POST", `/auth/customer/invitations/${currentInvitationId}/revoke`, { cookie: adminCookie });
      expect(res.status).toBe(attempt === 0 ? 200 : 400);
    }
    const revokeLimited = await apiCall("POST", `/auth/customer/invitations/${currentInvitationId}/revoke`, { cookie: adminCookie });
    expect(revokeLimited.status).toBe(429);
    expect(revokeLimited.body.error.code).toBe("RATE_LIMITED");
  });

  it("enforces DEMO_03 PlatformOperator identity separation, role boundaries (D-034), D-037 30m recovery, session revocation (MFA-T-11), D-033/D-042 gates, and zero-secret AuditEvent rows", async () => {
    if (!disposableDbActive) {
      expect(requireDisposableDb).toBe(false);
      return;
    }
    const tenantA = await prisma.tenant.findUnique({
      where: { tenantCode: "RETAIL-LK-01" },
    });
    const tenantB = await prisma.tenant.findUnique({
      where: { tenantCode: "RETAIL-LK-02" },
    });
    const superUser = await prisma.user.findFirst({
      where: { email: "superadmin@retail-lk.test" },
    });
    const adminUser = await prisma.user.findFirst({
      where: { email: "west.admin@retail-lk.test" },
    });

    // 1. Platform Super Admin Bootstrap & Replay Prevention
    const platBoot = await apiCall("POST", "/auth/platform/bootstrap", {
      body: {
        bootstrapSecret: PLAT_BOOTSTRAP_SECRET,
        email: "root.ops@nuweraa.platform",
        fullName: "Platform Root Operator",
        password: STRONG_PW_3,
      },
    });
    expect(platBoot.status).toBe(201);
    expect(platBoot.body.actorDomain).toBe("PLATFORM");

    const platBootReplay = await apiCall("POST", "/auth/platform/bootstrap", {
      body: {
        bootstrapSecret: PLAT_BOOTSTRAP_SECRET,
        email: "root2@nuweraa.platform",
        fullName: "Second Root",
        password: STRONG_PW_3,
      },
    });
    expect(platBootReplay.status).toBe(409);
    expect(platBootReplay.body.error.code).toBe("BOOTSTRAP_ALREADY_COMPLETED");

    // Enroll & verify Platform Super Admin TOTP
    const platEnroll = await apiCall("POST", "/auth/platform/mfa/enroll", {
      body: { challengeToken: platBoot.body.challengeToken },
    });
    knownPlaintextSecrets.push(
      platEnroll.body.manualEntryKey,
      platEnroll.body.otpauthUri,
    );
    const platVerify = await apiCall("POST", "/auth/platform/mfa/verify", {
      body: {
        challengeToken: platBoot.body.challengeToken,
        enrollmentId: platEnroll.body.enrollmentId,
        totpCode: generateTotpCode(platEnroll.body.manualEntryKey),
      },
    });
    expect(platVerify.status).toBe(200);
    knownPlaintextSecrets.push(...platVerify.body.recoveryCodes);
    const platSuperCookie = extractCookiePair(
      platVerify.setCookie,
      "nwr_plat_sid",
    );
    (globalThis as any).__nuweraaTestPlatRecoveryCode = platVerify.body.recoveryCodes[1];

    const platSession = await apiCall("GET", "/auth/platform/session", {
      cookie: platSuperCookie,
    });
    expect(platSession.status).toBe(200);
    expect(platSession.body.actor.role).toBe("PLATFORM_SUPER_ADMIN");
    expect(platSession.body.actor.scopeType).toBe("PLATFORM");

    // 1b. Active PlatformOperator password login requires TOTP challenge before session access (MFA-T-04)
    const platLogin = await apiCall("POST", "/auth/platform/login", {
      body: { email: "root.ops@nuweraa.platform", password: STRONG_PW_3 },
    });
    expect(platLogin.status).toBe(200);
    expect(platLogin.body.nextStep).toBe("MFA_CHALLENGE");
    expect(platLogin.setCookie).toBeNull();

    const preMfaPlatSession = await apiCall("GET", "/auth/platform/session", {
      bearer: platLogin.body.challengeToken,
    });
    expect(preMfaPlatSession.status).toBe(403);
    expect(preMfaPlatSession.body.error.code).toBe("MFA_CHALLENGE_REQUIRED");

    const platChallenge = await apiCall(
      "POST",
      "/auth/platform/mfa/challenge",
      {
        body: {
          challengeToken: platLogin.body.challengeToken,
          totpCode: generateTotpCode(
            platEnroll.body.manualEntryKey,
            Date.now() + 30_000,
          ),
        },
      },
    );
    expect(platChallenge.status).toBe(200);
    expect(platChallenge.body.usedRecoveryCode).toBe(false);
    const platChallengedCookie = extractCookiePair(
      platChallenge.setCookie,
      "nwr_plat_sid",
    );
    const platChallengedSession = await apiCall(
      "GET",
      "/auth/platform/session",
      { cookie: platChallengedCookie },
    );
    expect(platChallengedSession.status).toBe(200);
    expect(platChallengedSession.body.actor.role).toBe("PLATFORM_SUPER_ADMIN");

    // 2. Cross-Domain Credential & Session Confusion Rejection (DEMO_02 §9, DEMO_03 §9)
    const custCredsOnPlatLogin = await apiCall("POST", "/auth/platform/login", {
      body: { email: "superadmin@retail-lk.test", password: STRONG_PW_1 },
    });
    expect(custCredsOnPlatLogin.status).toBe(401);
    expect(custCredsOnPlatLogin.body.error.code).toBe("INVALID_CREDENTIALS");

    const platCredsOnCustLogin = await apiCall("POST", "/auth/customer/login", {
      body: { email: "root.ops@nuweraa.platform", password: STRONG_PW_3 },
    });
    expect(platCredsOnCustLogin.status).toBe(401);
    expect(platCredsOnCustLogin.body.error.code).toBe("INVALID_CREDENTIALS");

    // Obtain live customer Super Admin cookie
    const { decryptTotpSecret } = await import("./crypto.util");
    const custFactor = await prisma.customerMFAFactor.findFirst({
      where: { userId: superUser.id, status: "VERIFIED" },
    });
    const custLogin = await apiCall("POST", "/auth/customer/login", {
      body: { email: "superadmin@retail-lk.test", password: STRONG_PW_1 },
    });
    const custChal = await apiCall("POST", "/auth/customer/mfa/challenge", {
      body: {
        challengeToken: custLogin.body.challengeToken,
        totpCode: generateTotpCode(
          decryptTotpSecret(custFactor.encryptedSecret),
        ),
      },
    });
    const custSuperCookie = extractCookiePair(
      custChal.setCookie,
      "nwr_cust_sid",
    );

    // Customer session presented to Platform endpoint -> 403 IDENTITY_DOMAIN_MISMATCH
    const custOnPlatRoute = await apiCall("GET", "/auth/platform/session", {
      cookie: custSuperCookie,
    });
    expect(custOnPlatRoute.status).toBe(403);
    expect(custOnPlatRoute.body.error.code).toBe("IDENTITY_DOMAIN_MISMATCH");

    // Platform session presented to Customer endpoint -> 403 IDENTITY_DOMAIN_MISMATCH
    const platOnCustRoute = await apiCall("GET", "/auth/customer/session", {
      cookie: platSuperCookie,
    });
    expect(platOnCustRoute.status).toBe(403);
    expect(platOnCustRoute.body.error.code).toBe("IDENTITY_DOMAIN_MISMATCH");

    // 3. Invite SUPPORT_AGENT (TENANT-scoped to Tenant A) & OPERATIONS_AGENT (PLATFORM-scoped)
    const supportInvite = await apiCall("POST", "/auth/platform/invitations", {
      cookie: platSuperCookie,
      body: {
        email: "support.a@nuweraa.platform",
        targetRole: "SUPPORT_AGENT",
        scopeType: "TENANT",
        tenantScopeIds: [tenantA.id],
      },
    });
    expect(supportInvite.status).toBe(201);
    const supportToken = outbox.consumeLatestForReference(
      supportInvite.body.invitationId,
    )!.rawToken;
    knownPlaintextSecrets.push(supportToken);

    const supportRedeem = await apiCall(
      "POST",
      "/auth/platform/invitations/redeem",
      {
        body: {
          invitationToken: supportToken,
          fullName: "Tenant A Support Agent",
          password: STRONG_PW_3,
        },
      },
    );
    const supportEnroll = await apiCall("POST", "/auth/platform/mfa/enroll", {
      body: { challengeToken: supportRedeem.body.challengeToken },
    });
    knownPlaintextSecrets.push(
      supportEnroll.body.manualEntryKey,
      supportEnroll.body.otpauthUri,
    );
    const supportVerify = await apiCall("POST", "/auth/platform/mfa/verify", {
      body: {
        challengeToken: supportRedeem.body.challengeToken,
        enrollmentId: supportEnroll.body.enrollmentId,
        totpCode: generateTotpCode(supportEnroll.body.manualEntryKey),
      },
    });
    knownPlaintextSecrets.push(...supportVerify.body.recoveryCodes);
    const supportCookie = extractCookiePair(
      supportVerify.setCookie,
      "nwr_plat_sid",
    );
    (globalThis as any).__nuweraaTestSupportCookie = supportCookie;

    // SUPPORT_AGENT can access scoped Tenant A support, blocked from Tenant B & blocked from ADMINISTER actions
    const supportTenantA = await apiCall(
      "GET",
      `/probe/platform/tenant-support/${tenantA.id}`,
      { cookie: supportCookie },
    );
    expect(supportTenantA.status).toBe(200);

    const supportTenantB = await apiCall(
      "GET",
      `/probe/platform/tenant-support/${tenantB.id}`,
      { cookie: supportCookie },
    );
    expect(supportTenantB.status).toBe(403);
    expect(supportTenantB.body.error.code).toBe("SCOPE_DENIED");

    const supportTriesSuperAction = await apiCall(
      "POST",
      "/probe/platform/super-admin-action",
      { cookie: supportCookie },
    );
    expect(supportTriesSuperAction.status).toBe(403);
    expect(supportTriesSuperAction.body.error.code).toBe("PERMISSION_DENIED");

    const supportTriesInvite = await apiCall(
      "POST",
      "/auth/platform/invitations",
      {
        cookie: supportCookie,
        body: {
          email: "illegal@nuweraa.platform",
          targetRole: "SUPPORT_AGENT",
          scopeType: "PLATFORM",
        },
      },
    );
    expect(supportTriesInvite.status).toBe(403);

    // Invite & enroll OPERATIONS_AGENT -> blocked from customer business-data tenant access (D-034)
    const opsInvite = await apiCall("POST", "/auth/platform/invitations", {
      cookie: platSuperCookie,
      body: {
        email: "sre.ops@nuweraa.platform",
        targetRole: "OPERATIONS_AGENT",
        scopeType: "PLATFORM",
      },
    });
    const opsToken = outbox.consumeLatestForReference(
      opsInvite.body.invitationId,
    )!.rawToken;
    knownPlaintextSecrets.push(opsToken);
    const opsRedeem = await apiCall(
      "POST",
      "/auth/platform/invitations/redeem",
      {
        body: {
          invitationToken: opsToken,
          fullName: "SRE Operations Agent",
          password: STRONG_PW_3,
        },
      },
    );
    const opsEnroll = await apiCall("POST", "/auth/platform/mfa/enroll", {
      body: { challengeToken: opsRedeem.body.challengeToken },
    });
    knownPlaintextSecrets.push(
      opsEnroll.body.manualEntryKey,
      opsEnroll.body.otpauthUri,
    );
    const opsVerify = await apiCall("POST", "/auth/platform/mfa/verify", {
      body: {
        challengeToken: opsRedeem.body.challengeToken,
        enrollmentId: opsEnroll.body.enrollmentId,
        totpCode: generateTotpCode(opsEnroll.body.manualEntryKey),
      },
    });
    knownPlaintextSecrets.push(...opsVerify.body.recoveryCodes);
    const opsCookie = extractCookiePair(opsVerify.setCookie, "nwr_plat_sid");

    const opsTriesCustomerTenantSupport = await apiCall(
      "GET",
      `/probe/platform/tenant-support/${tenantA.id}`,
      { cookie: opsCookie },
    );
    expect(opsTriesCustomerTenantSupport.status).toBe(403);
    expect(opsTriesCustomerTenantSupport.body.error.code).toBe(
      "PERMISSION_DENIED",
    );

    // 4. D-037 30-Minute Recovery & Super Admin Self-Service Block (MFA-T-07)
    const superSelfRecovery = await apiCall(
      "POST",
      "/auth/customer/recovery/initiate",
      {
        body: {
          email: "superadmin@retail-lk.test",
          reason: "Lost phone authenticator",
        },
      },
    );
    expect(superSelfRecovery.status).toBe(403);
    expect(superSelfRecovery.body.error.code).toBe(
      "RECOVERY_APPROVAL_REQUIRED",
    );

    // Customer ADMIN initiates D-037 recovery -> Customer SUPER_ADMIN approves -> 30m single-use token
    const adminRecoveryInit = await apiCall(
      "POST",
      "/auth/customer/recovery/initiate",
      {
        body: {
          email: "west.admin@retail-lk.test",
          reason: "Replaced mobile handset",
        },
      },
    );
    expect(adminRecoveryInit.status).toBe(200);
    expect(adminRecoveryInit.body.status).toBe("PENDING_APPROVAL");

    const custSuperSession = await apiCall("GET", "/auth/customer/session", {
      cookie: custSuperCookie,
    });
    const issuedAdminRecovery =
      await customerAuthService.approveAndIssueCustomerRecoveryToken({
        approver: custSuperSession.body.actor,
        targetUserId: adminUser.id,
        recoveryCaseId: adminRecoveryInit.body.recoveryCaseId,
      });
    knownPlaintextSecrets.push(issuedAdminRecovery.rawRecoveryToken);

    const redeemedAdminRecovery = await apiCall(
      "POST",
      "/auth/customer/recovery/redeem",
      {
        body: {
          recoveryToken: issuedAdminRecovery.rawRecoveryToken,
          newPassword: RECOVERED_PW,
        },
      },
    );
    expect(redeemedAdminRecovery.status).toBe(200);
    expect(redeemedAdminRecovery.body.nextStep).toBe("MFA_ENROLL");

    // Replaying redeemed recovery token fails (D-037)
    const replayRecovery = await apiCall(
      "POST",
      "/auth/customer/recovery/redeem",
      {
        body: { recoveryToken: issuedAdminRecovery.rawRecoveryToken },
      },
    );
    expect(replayRecovery.status).toBe(400);
    expect(replayRecovery.body.error.code).toBe("RECOVERY_EXPIRED_OR_USED");

    // Expired >30m PlatformOperator recovery token fails, valid <=30m succeeds
    const expiredPlatRecovery =
      await platformAuthService.approveAndIssuePlatformRecoveryToken({
        approver: platSession.body.actor,
        targetPlatformOperatorId: supportRedeem.body.actorId,
        now: new Date(Date.now() - 31 * 60 * 1000),
      });
    knownPlaintextSecrets.push(expiredPlatRecovery.rawRecoveryToken);

    const expiredPlatRedeem = await apiCall(
      "POST",
      "/auth/platform/recovery/redeem",
      {
        body: { recoveryToken: expiredPlatRecovery.rawRecoveryToken },
      },
    );
    expect(expiredPlatRedeem.status).toBe(400);
    expect(expiredPlatRedeem.body.error.code).toBe("RECOVERY_EXPIRED_OR_USED");

    const validPlatRecovery =
      await platformAuthService.approveAndIssuePlatformRecoveryToken({
        approver: platSession.body.actor,
        targetPlatformOperatorId: supportRedeem.body.actorId,
      });
    knownPlaintextSecrets.push(validPlatRecovery.rawRecoveryToken);

    const validPlatRedeem = await apiCall(
      "POST",
      "/auth/platform/recovery/redeem",
      {
        body: { recoveryToken: validPlatRecovery.rawRecoveryToken },
      },
    );
    expect(validPlatRedeem.status).toBe(200);
    expect(validPlatRedeem.body.nextStep).toBe("MFA_ENROLL");

    // Previous supportCookie was revoked by recovery -> fails immediately (MFA-T-11)
    const revokedByRecovery = await apiCall("GET", "/auth/platform/session", {
      cookie: supportCookie,
    });
    expect(revokedByRecovery.status).toBe(401);
    expect(revokedByRecovery.body.error.code).toBe("SESSION_REVOKED");

    // 5. D-033 SUSPENDED & D-042 DEACTIVATED Lifecycle Gates + Logout Revocation (MFA-T-11)
    await prisma.tenant.update({
      where: { id: tenantA.id },
      data: {
        lifecycleState: "SUSPENDED",
        suspensionReason: "PAYMENT_FAILURE",
      },
    });

    // Allowed D-033 summary read & session introspection succeed while SUSPENDED
    const suspendedSession = await apiCall("GET", "/auth/customer/session", {
      cookie: custSuperCookie,
    });
    expect(suspendedSession.status).toBe(200);
    expect(suspendedSession.body.actor.tenantLifecycleState).toBe("SUSPENDED");

    const suspendedSummaryRead = await apiCall(
      "GET",
      `/probe/customer/kpi-summary/${tenantA.id}`,
      { cookie: custSuperCookie },
    );
    expect(suspendedSummaryRead.status).toBe(200);

    // Mutations & invitations blocked while SUSPENDED (D-033)
    const suspendedInviteBlocked = await apiCall(
      "POST",
      "/auth/customer/invitations",
      {
        cookie: custSuperCookie,
        body: { email: "blocked@retail-lk.test", targetRole: "MEMBER" },
      },
    );
    expect(suspendedInviteBlocked.status).toBe(403);
    expect(suspendedInviteBlocked.body.error.code).toBe(
      "TENANT_SUSPENDED_READ_ONLY",
    );

    // Restore to ACTIVE, test logout revocation (MFA-T-11), then test DEACTIVATED (D-042)
    await prisma.tenant.update({
      where: { id: tenantA.id },
      data: { lifecycleState: "ACTIVE", suspensionReason: null },
    });

    const platLogout = await apiCall("POST", "/auth/platform/logout", {
      cookie: platSuperCookie,
    });
    expect(platLogout.status).toBe(200);
    expect(platLogout.body.revoked).toBe(true);

    const afterPlatLogout = await apiCall("GET", "/auth/platform/session", {
      cookie: platSuperCookie,
    });
    expect(afterPlatLogout.status).toBe(401);
    expect(afterPlatLogout.body.error.code).toBe("SESSION_REVOKED");

    // Platform recovery-code challenge is single-use and issues an active session (MFA-T-06)
    const postLogoutLogin = await apiCall("POST", "/auth/platform/login", {
      body: { email: "root.ops@nuweraa.platform", password: STRONG_PW_3 },
    });
    expect(postLogoutLogin.status).toBe(200);
    expect(postLogoutLogin.body.nextStep).toBe("MFA_CHALLENGE");

    const recoveryCodeChallenge = await apiCall(
      "POST",
      "/auth/platform/mfa/challenge",
      {
        body: {
          challengeToken: postLogoutLogin.body.challengeToken,
          recoveryCode: platVerify.body.recoveryCodes[0],
        },
      },
    );
    expect(recoveryCodeChallenge.status).toBe(200);
    expect(recoveryCodeChallenge.body.usedRecoveryCode).toBe(true);
    const recoveryChallengedCookie = extractCookiePair(
      recoveryCodeChallenge.setCookie,
      "nwr_plat_sid",
    );
    const sessionAfterRecoveryCode = await apiCall(
      "GET",
      "/auth/platform/session",
      { cookie: recoveryChallengedCookie },
    );
    expect(sessionAfterRecoveryCode.status).toBe(200);

    const replayLogin = await apiCall("POST", "/auth/platform/login", {
      body: { email: "root.ops@nuweraa.platform", password: STRONG_PW_3 },
    });
    expect(replayLogin.status).toBe(200);
    const replayRecoveryChallenge = await apiCall(
      "POST",
      "/auth/platform/mfa/challenge",
      {
        body: {
          challengeToken: replayLogin.body.challengeToken,
          recoveryCode: platVerify.body.recoveryCodes[0],
        },
      },
    );
    expect(replayRecoveryChallenge.status).toBe(401);
    expect(replayRecoveryChallenge.body.error.code).toBe("MFA_CODE_INVALID");

    await prisma.tenant.update({
      where: { id: tenantA.id },
      data: { lifecycleState: "DEACTIVATED", deactivatedAt: new Date() },
    });

    const deactivatedSessionBlocked = await apiCall(
      "GET",
      "/auth/customer/session",
      { cookie: custSuperCookie },
    );
    expect(deactivatedSessionBlocked.status).toBe(403);
    expect(deactivatedSessionBlocked.body.error.code).toBe(
      "TENANT_DEACTIVATED",
    );

    // Logout remains permitted so browser cookie & DB session can still be cleaned up
    const custLogout = await apiCall("POST", "/auth/customer/logout", {
      cookie: custSuperCookie,
    });
    expect(custLogout.status).toBe(200);

    // 6. Inspect persisted AuditEvent rows in PostgreSQL (v1.6.1 / D-044)
    const allAudits = await prisma.auditEvent.findMany();
    expect(allAudits.length).toBeGreaterThanOrEqual(25);

    const domainsSeen = new Set(allAudits.map((a: any) => a.actorDomain));
    expect(domainsSeen).toEqual(new Set(["CUSTOMER", "PLATFORM", "SYSTEM"]));

    // DEMO_03 sensitive PlatformOperator actions are audited with platform actor facts
    const platformAuditActions = new Set(
      allAudits
        .filter((a: any) => a.actorDomain === "PLATFORM")
        .map((a: any) => a.action),
    );
    for (const expectedAction of [
      "auth.platform.bootstrap.completed",
      "auth.platform.login.password_verified",
      "auth.platform.mfa.enrollment_started",
      "auth.platform.mfa.verified",
      "auth.platform.mfa.challenge_succeeded",
      "auth.platform.invitation.created",
      "auth.platform.invitation.redeemed",
      "auth.platform.recovery.approved",
      "auth.platform.recovery.redeemed",
      "auth.platform.session.revoked",
      "auth.platform.permission_denied",
    ]) {
      expect(platformAuditActions.has(expectedAction)).toBe(true);
    }

    // Append-only immutability check at PrismaService layer
    await expect(
      (prisma.auditEvent as any).delete({ where: { id: allAudits[0].id } }),
    ).rejects.toThrow(/append-only/i);

    // Zero secrets/passwords/tokens/seeds in serialized AuditEvent rows
    const serializedAuditDump = JSON.stringify(allAudits);
    for (const secretValue of knownPlaintextSecrets) {
      if (secretValue && secretValue.length >= 6) {
        expect(serializedAuditDump).not.toContain(secretValue);
      }
    }
    expect(serializedAuditDump).not.toContain("otpauth://");
    expect(serializedAuditDump).not.toContain("cst_");
    expect(serializedAuditDump).not.toContain("plt_");
    expect(serializedAuditDump).not.toContain("cinv_");
    expect(serializedAuditDump).not.toContain("pinv_");
    expect(serializedAuditDump).not.toContain("rec_");
    expect(serializedAuditDump).not.toContain("mfa_cst.");
    expect(serializedAuditDump).not.toContain("mfa_plt.");
  });

  it("executes HTTP D-037 platform recovery workflow: initiate, non-Super-Admin/self-approval blocks, peer Super Admin approve, outbox token, password reset, session revocation, and fresh MFA", async () => {
    if (!disposableDbActive) {
      expect(requireDisposableDb).toBe(false);
      return;
    }

    const rootEmail = "root.ops@nuweraa.platform";
    const rootRecoveryCode: string = (globalThis as any).__nuweraaTestPlatRecoveryCode;
    expect(rootRecoveryCode).toBeTruthy();

    // Sign in independently via password + unused recovery code to obtain a fresh Root Super Admin session
    const rootSignIn = await apiCall("POST", "/auth/platform/login", {
      body: { email: rootEmail, password: STRONG_PW_3 },
    });
    expect(rootSignIn.status).toBe(200);
    const rootMfa = await apiCall("POST", "/auth/platform/mfa/challenge", {
      body: {
        challengeToken: rootSignIn.body.challengeToken,
        recoveryCode: rootRecoveryCode,
      },
    });
    expect(rootMfa.status).toBe(200);
    const platformCookie = extractCookiePair(rootMfa.setCookie, "nwr_plat_sid");
    expect(platformCookie).toBeTruthy();

    // 1. Invite & activate a second PLATFORM_SUPER_ADMIN (peer approver) via normal invitation flow
    const peerEmail = "peer.superadmin@nuweraa.platform";
    const peerPassword = "PeerSuper!Password2026#";
    knownPlaintextSecrets.push(peerPassword);
    const peerInviteRes = await apiCall(
      "POST",
      "/auth/platform/invitations",
      {
        cookie: platformCookie,
        body: {
          email: peerEmail,
          fullName: "Peer Super Admin",
          targetRole: "PLATFORM_SUPER_ADMIN",
          scopeType: "PLATFORM",
        },
      },
    );
    expect(peerInviteRes.status).toBe(201);
    const peerInviteOutbox = outbox.consumeLatestForEmail(
      "PLATFORM_INVITATION",
      peerEmail,
    );
    expect(peerInviteOutbox?.rawToken).toBeDefined();

    const peerRedeem = await apiCall("POST", "/auth/platform/invitations/redeem", {
      body: {
        invitationToken: peerInviteOutbox!.rawToken,
        fullName: "Peer Super Admin",
        password: peerPassword,
      },
    });
    expect(peerRedeem.status).toBe(200);

    const peerEnroll = await apiCall("POST", "/auth/platform/mfa/enroll", {
      body: { challengeToken: peerRedeem.body.challengeToken },
    });
    expect(peerEnroll.status).toBe(200);
    const peerVerify = await apiCall("POST", "/auth/platform/mfa/verify", {
      body: {
        challengeToken: peerRedeem.body.challengeToken,
        enrollmentId: peerEnroll.body.enrollmentId,
        totpCode: generateTotpCode(peerEnroll.body.manualEntryKey),
      },
    });
    expect(peerVerify.status).toBe(200);
    const peerCookie = extractCookiePair(peerVerify.setCookie, "nwr_plat_sid");
    expect(peerCookie).toBeTruthy();

    // Also invite & activate an active SUPPORT_AGENT to verify 403 role enforcement
    const supportEmail = "support.d037@nuweraa.platform";
    const supportInviteRes = await apiCall("POST", "/auth/platform/invitations", {
      cookie: peerCookie,
      body: {
        email: supportEmail,
        fullName: "Support D037",
        targetRole: "SUPPORT_AGENT",
        scopeType: "PLATFORM",
      },
    });
    expect(supportInviteRes.status).toBe(201);
    const supportInviteOutbox = outbox.consumeLatestForEmail(
      "PLATFORM_INVITATION",
      supportEmail,
    );
    const supportPassword = "Support!Password2026#";
    knownPlaintextSecrets.push(supportPassword);
    const supportRedeem = await apiCall("POST", "/auth/platform/invitations/redeem", {
      body: {
        invitationToken: supportInviteOutbox!.rawToken,
        fullName: "Support D037",
        password: supportPassword,
      },
    });
    expect(supportRedeem.status).toBe(200);
    const supportEnroll = await apiCall("POST", "/auth/platform/mfa/enroll", {
      body: { challengeToken: supportRedeem.body.challengeToken },
    });
    const supportVerify = await apiCall("POST", "/auth/platform/mfa/verify", {
      body: {
        challengeToken: supportRedeem.body.challengeToken,
        enrollmentId: supportEnroll.body.enrollmentId,
        totpCode: generateTotpCode(supportEnroll.body.manualEntryKey),
      },
    });
    expect(supportVerify.status).toBe(200);
    const activeSupportCookie = extractCookiePair(supportVerify.setCookie, "nwr_plat_sid");

    // 2. Anti-enumeration: unknown email returns 200 PENDING_APPROVAL without disclosing account existence
    const unknownInitRes = await apiCall("POST", "/auth/platform/recovery/initiate", {
      body: {
        email: "nonexistent.operator@nuweraa.platform",
        reason: "Testing anti-enumeration on platform recovery initiate",
      },
    });
    expect(unknownInitRes.status).toBe(200);
    expect(unknownInitRes.body.status).toBe("PENDING_APPROVAL");

    // 2b. Rate limiting on recovery/initiate triggers 429 RATE_LIMITED after repeated requests
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await apiCall("POST", "/auth/platform/recovery/initiate", {
        body: {
          email: "ratelimit.probe@nuweraa.platform",
          reason: "Testing rate limit enforcement on valid recovery initiate payloads",
        },
      });
    }
    const throttledInit = await apiCall("POST", "/auth/platform/recovery/initiate", {
      body: {
        email: "ratelimit.probe@nuweraa.platform",
        reason: "Testing rate limit enforcement on valid recovery initiate payloads",
      },
    });
    expect(throttledInit.status).toBe(429);
    expect(throttledInit.body.error.code).toBe("RATE_LIMITED");

    // 2c. Root Platform Super Admin initiates recovery via public HTTP endpoint
    const initRes = await apiCall("POST", "/auth/platform/recovery/initiate", {
      body: {
        email: rootEmail,
        reason: "Forgot Platform Super Admin password during D-037 test",
      },
    });
    expect(initRes.status).toBe(200);
    expect(initRes.body.status).toBe("PENDING_APPROVAL");
    const caseId = initRes.body.recoveryCaseId;
    expect(caseId).toBeDefined();

    // 3. Negative: SUPPORT_AGENT cannot list or approve pending recovery cases
    const supportList = await apiCall("GET", "/auth/platform/recovery/cases", {
      cookie: activeSupportCookie,
    });
    expect(supportList.status).toBe(403);
    const supportApprove = await apiCall("POST", "/auth/platform/recovery/approve", {
      cookie: activeSupportCookie,
      body: { recoveryCaseId: caseId },
    });
    expect(supportApprove.status).toBe(403);

    // 4. Negative: Target operator cannot self-approve their own pending case
    const selfApprove = await apiCall("POST", "/auth/platform/recovery/approve", {
      cookie: platformCookie,
      body: { recoveryCaseId: caseId },
    });
    expect(selfApprove.status).toBe(403);
    expect(selfApprove.body.error.code).toBe("RECOVERY_APPROVAL_REQUIRED");

    // 5. Positive: Peer PLATFORM_SUPER_ADMIN lists pending cases and approves
    const peerList = await apiCall("GET", "/auth/platform/recovery/cases", {
      cookie: peerCookie,
    });
    expect(peerList.status).toBe(200);
    expect(
      peerList.body.cases.some((c: any) => c.recoveryCaseId === caseId),
    ).toBe(true);

    const peerApprove = await apiCall("POST", "/auth/platform/recovery/approve", {
      cookie: peerCookie,
      body: { recoveryCaseId: caseId },
    });
    expect(peerApprove.status).toBe(200);
    expect(peerApprove.body.status).toBe("APPROVED_TOKEN_ISSUED");
    expect(JSON.stringify(peerApprove.body)).not.toContain("rec_");

    const recOutbox = outbox.consumeLatestForEmail("PLATFORM_RECOVERY", rootEmail);
    expect(recOutbox?.rawToken.startsWith("rec_")).toBe(true);
    knownPlaintextSecrets.push(recOutbox!.rawToken);

    // 6. Negative: Invalid recovery token fails
    const badRedeem = await apiCall("POST", "/auth/platform/recovery/redeem", {
      body: {
        recoveryToken: "rec_invalid_token_value_123456",
        newPassword: "NewRoot!Password2026#",
      },
    });
    expect(badRedeem.status).toBe(400);
    expect(badRedeem.body.error.code).toBe("RECOVERY_EXPIRED_OR_USED");

    // 7. Positive: Redeem recovery token with new strong password
    const newRootPassword = "RecoveredRoot!Password2026#";
    knownPlaintextSecrets.push(newRootPassword);
    const redeemRes = await apiCall("POST", "/auth/platform/recovery/redeem", {
      body: {
        recoveryToken: recOutbox!.rawToken,
        newPassword: newRootPassword,
      },
    });
    expect(redeemRes.status).toBe(200);
    expect(redeemRes.body.nextStep).toBe("MFA_ENROLL");

    // 8. Negative: Replay of the same recovery token fails
    const replayRedeem = await apiCall("POST", "/auth/platform/recovery/redeem", {
      body: {
        recoveryToken: recOutbox!.rawToken,
        newPassword: newRootPassword,
      },
    });
    expect(replayRedeem.status).toBe(400);
    expect(replayRedeem.body.error.code).toBe("RECOVERY_EXPIRED_OR_USED");

    // 9. Prior Root session cookie is revoked
    const oldSessionRes = await apiCall("GET", "/auth/platform/session", {
      cookie: platformCookie,
    });
    expect(oldSessionRes.status).toBe(401);

    // 10. Fresh TOTP MFA enrollment & verification
    const freshEnroll = await apiCall("POST", "/auth/platform/mfa/enroll", {
      body: { challengeToken: redeemRes.body.challengeToken },
    });
    expect(freshEnroll.status).toBe(200);
    const freshVerify = await apiCall("POST", "/auth/platform/mfa/verify", {
      body: {
        challengeToken: redeemRes.body.challengeToken,
        enrollmentId: freshEnroll.body.enrollmentId,
        totpCode: generateTotpCode(freshEnroll.body.manualEntryKey),
      },
    });
    expect(freshVerify.status).toBe(200);
    expect(freshVerify.body.recoveryCodes).toHaveLength(8);
    const newRootCookie = extractCookiePair(freshVerify.setCookie, "nwr_plat_sid");
    expect(newRootCookie).toBeTruthy();

    // 11. Subsequent login works with NEW password + NEW TOTP
    const loginRes = await apiCall("POST", "/auth/platform/login", {
      body: { email: rootEmail, password: newRootPassword },
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.nextStep).toBe("MFA_CHALLENGE");
    const challengeRes = await apiCall("POST", "/auth/platform/mfa/challenge", {
      body: {
        challengeToken: loginRes.body.challengeToken,
        totpCode: generateTotpCode(
          freshEnroll.body.manualEntryKey,
          Date.now() + 30_000,
        ),
      },
    });
    expect(challengeRes.status).toBe(200);

    // 12. AuditEvent recorded recovery request & zero secrets leaked across newly emitted rows
    const reqAudits = await prisma.auditEvent.findMany({
      where: { action: "auth.platform.recovery.requested" },
    });
    expect(reqAudits.length).toBeGreaterThanOrEqual(1);

    const postRecoveryAudits = await prisma.auditEvent.findMany();
    const postSerialized = JSON.stringify(postRecoveryAudits);
    for (const secretValue of knownPlaintextSecrets) {
      if (secretValue && secretValue.length >= 6) {
        expect(postSerialized).not.toContain(secretValue);
      }
    }
    expect(postSerialized).not.toContain("rec_");
  });
  it("registers, validates, secures credentials, and governs lifecycle of a data source (DEMO_06)", async () => {
    if (!disposableDbActive) {
      expect(requireDisposableDb).toBe(false);
      return;
    }
    const bootstrapRes = await apiCall("POST", "/auth/customer/bootstrap", {
      body: {
        bootstrapSecret: CUST_BOOTSTRAP_SECRET,
        tenantCode: "DEMO06-LK",
        email: "superadmin@demo06.test",
        fullName: "Demo 06 Registrar",
        password: STRONG_PW_1,
      },
    });
    expect(bootstrapRes.status).toBe(201);
    expect(bootstrapRes.body.accountState).toBe("MFA_ENROLLMENT_PENDING");
    const enrollRes = await apiCall("POST", "/auth/customer/mfa/enroll", {
      body: { challengeToken: bootstrapRes.body.challengeToken },
    });
    expect(enrollRes.status).toBe(200);
    knownPlaintextSecrets.push(enrollRes.body.manualEntryKey);
    const verifyRes = await apiCall("POST", "/auth/customer/mfa/verify", {
      body: {
        challengeToken: bootstrapRes.body.challengeToken,
        enrollmentId: enrollRes.body.enrollmentId,
        totpCode: generateTotpCode(enrollRes.body.manualEntryKey),
      },
    });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.mfaVerified).toBe(true);
    knownPlaintextSecrets.push(...verifyRes.body.recoveryCodes);
    const superCookie = extractCookiePair(verifyRes.setCookie, "nwr_cust_sid");
    knownPlaintextSecrets.push(superCookie.split("=")[1]!);

    // 1. Secret-like config fields and SSRF-unsafe endpoints are rejected and never persisted
    const secretCreate = await apiCall("POST", "/data-sources", {
      cookie: superCookie,
      body: {
        name: "Invalid Secret Source",
        connectorType: "CSV",
        connectionConfig: {
          delimiter: ",",
          quoteChar: '"',
          hasHeader: true,
          encoding: "utf-8",
          skipRows: 0,
          password: "must-not-be-accepted",
        },
      },
    });
    expect(secretCreate.status).toBe(400);
    expect(JSON.stringify(secretCreate.body)).not.toContain("must-not-be-accepted");
    const ssrfCreate = await apiCall("POST", "/data-sources", {
      cookie: superCookie,
      body: {
        name: "Invalid SSRF Source",
        connectorType: "REST",
        connectionConfig: {
          endpointUrl: "http://127.0.0.1:8080/internal",
          method: "GET",
        },
      },
    });
    expect(ssrfCreate.status).toBe(400);

    const initialList = await apiCall("GET", "/data-sources", { cookie: superCookie });
    expect(initialList.status).toBe(200);

    // 2. Register valid CSV data source in DRAFT
    const createRes = await apiCall("POST", "/data-sources", {
      cookie: superCookie,
      body: {
        name: "DEMO_06 Registration Source",
        connectorType: "CSV",
        connectionConfig: {
          delimiter: ",",
          quoteChar: '"',
          hasHeader: true,
          encoding: "utf-8",
          skipRows: 0,
        },
      },
    });
    expect(createRes.status).toBe(201);
    const createdId = createRes.body.id;
    expect(createRes.body.lifecycleState).toBe("DRAFT");
    expect(JSON.stringify(createRes.body)).not.toContain("credentialSecretRef");

    // 3. Credentials are write-only, encrypted at rest, and never echoed
    const secretValue = "RegistrationTestSecret#2026";
    knownPlaintextSecrets.push(secretValue);
    const credRes = await apiCall("POST", `/data-sources/${createdId}/credentials`, {
      cookie: superCookie,
      body: { credentials: { password: secretValue } },
    });
    expect(credRes.status).toBe(201);
    expect(credRes.body).toEqual({ dataSourceId: createdId, credentialStatus: "CONFIGURED" });
    expect(JSON.stringify(credRes.body)).not.toContain(secretValue);
    expect(JSON.stringify(credRes.body)).not.toContain("dscred:");

    const credStatusRes = await apiCall("GET", `/data-sources/${createdId}/credentials`, {
      cookie: superCookie,
    });
    expect(credStatusRes.status).toBe(200);
    expect(credStatusRes.body).toEqual({ dataSourceId: createdId, credentialStatus: "CONFIGURED" });

    const storedSource = await prisma.dataSource.findFirst({ where: { id: createdId } });
    expect(storedSource?.credentialSecretRef).toMatch(/^dscred:v1:[0-9a-f-]{36}$/);
    expect(JSON.stringify(storedSource)).not.toContain(secretValue);

    const secretDir = path.resolve(process.cwd(), ".data", "data-source-credentials");
    const credentialFiles = fs.existsSync(secretDir) ? fs.readdirSync(secretDir) : [];
    for (const file of credentialFiles) {
      expect(fs.readFileSync(path.join(secretDir, file), "utf8")).not.toContain(secretValue);
    }

    // 4. Connector-configuration validation transitions DRAFT -> TESTING
    const validateRes = await apiCall("POST", `/data-sources/${createdId}/validate`, {
      cookie: superCookie,
    });
    expect(validateRes.status).toBe(201);
    expect(validateRes.body.validation.scope).toBe("CONNECTOR_CONFIGURATION");
    expect(validateRes.body.validation.outcome).toBe("PASSED");
    expect(validateRes.body.validation.errors).toEqual([]);
    expect(validateRes.body.dataSource.lifecycleState).toBe("TESTING");

    // 5. Activation request is recorded; approval is truthfully blocked by missing run/schema/mapping evidence
    const actRes = await apiCall("POST", `/data-sources/${createdId}/activation-requests`, {
      cookie: superCookie,
      body: { requestNote: "Ready for activation review" },
    });
    expect(actRes.status).toBe(201);
    expect(actRes.body.status).toBe("PENDING");

    const requestsRes = await apiCall("GET", `/data-sources/${createdId}/activation-requests`, {
      cookie: superCookie,
    });
    expect(requestsRes.status).toBe(200);
    expect(requestsRes.body).toHaveLength(1);
    expect(requestsRes.body[0].status).toBe("PENDING");

    const reviewApproveRes = await apiCall(
      "POST",
      `/data-sources/${createdId}/activation-requests/${actRes.body.id}/review`,
      {
        cookie: superCookie,
        body: { decision: "APPROVED", reviewNote: "Blocked until DEMO_07/08 evidence exists" },
      },
    );
    expect(reviewApproveRes.status).toBe(400);
    const stillTesting = await prisma.dataSource.findFirst({ where: { id: createdId } });
    expect(stillTesting?.lifecycleState).toBe("TESTING");

    const reviewRejectRes = await apiCall(
      "POST",
      `/data-sources/${createdId}/activation-requests/${actRes.body.id}/review`,
      {
        cookie: superCookie,
        body: { decision: "REJECTED", reviewNote: "Missing validation evidence" },
      },
    );
    expect(reviewRejectRes.status).toBe(201);
    expect(reviewRejectRes.body.request.status).toBe("REJECTED");

    // 6. Disable source and verify lifecycle listing
    const disableRes = await apiCall("POST", `/data-sources/${createdId}/disable`, {
      cookie: superCookie,
    });
    expect(disableRes.status).toBe(201);
    expect(disableRes.body.lifecycleState).toBe("DISABLED");

    const listRes = await apiCall("GET", "/data-sources", { cookie: superCookie });
    expect(listRes.status).toBe(200);
    const listed = listRes.body.find((source: any) => source.id === createdId);
    expect(listed?.lifecycleState).toBe("DISABLED");

    // 7. Audit events recorded for lifecycle actions without secret leakage
    const audits = await prisma.auditEvent.findMany({
      where: { resourceType: "DataSource", resourceId: createdId },
    });
    const actions = audits.map((event) => event.action);
    for (const expectedAction of [
      "DATA_SOURCE_CREATED",
      "DATA_SOURCE_CREDENTIALS_SET",
      "DATA_SOURCE_VALIDATED",
      "DATA_SOURCE_ACTIVATION_REQUESTED",
      "DATA_SOURCE_ACTIVATION_REJECTED",
      "DATA_SOURCE_DISABLED",
    ]) {
      expect(actions).toContain(expectedAction);
    }
    expect(JSON.stringify(audits)).not.toContain(secretValue);
    expect(JSON.stringify(audits)).not.toContain("dscred:");
  });
});
