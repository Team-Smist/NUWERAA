import "reflect-metadata";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ActorContextService } from "./actor-context.service";
import { AuthAuditService } from "./auth-audit.service";
import { AuthHttpException } from "./auth.exception";
import { AuthOutboxService } from "./auth-outbox.service";
import {
  assertStrongPassword,
  buildClearSessionCookieHeader,
  buildSessionSetCookieHeader,
  decryptTotpSecret,
  encryptTotpSecret,
  extractBearerToken,
  generateOpaqueSessionToken,
  generateRecoveryCodes,
  hashOpaqueToken,
  hashPassword,
  hashRecoveryCode,
  issuePreMfaChallengeToken,
  parseCookieHeader,
  SlidingWindowRateLimiter,
  validatePasswordStrength,
  verifyPassword,
  verifyPreMfaChallengeToken,
} from "./crypto.util";
import {
  AllowWhenTenantSuspended,
  CustomerAuthenticated,
  PlatformAuthenticated,
  Public,
  PUBLIC_ROUTE_METADATA_KEY,
  RequireCustomerPermission,
  RequirePlatformPermission,
} from "./decorators";
import { PUBLIC_ROUTE_METADATA_KEY as HEALTH_PUBLIC_KEY } from "../health/public.decorator";
import { NuweraaGlobalAuthGuard } from "./nuweraa-auth.guard";
import {
  buildOtpAuthUri,
  clearAllTotpReplayState,
  decodeBase32,
  encodeBase32,
  generateTotpCode,
  generateTotpSecret,
  verifyTotpCode,
} from "./totp.util";

describe("Phase A2 Shared AuthN/AuthZ Unit Suite (D-02, D-08, D-055)", () => {
  beforeEach(() => {
    clearAllTotpReplayState();
  });

  describe("1. Password Policy & scrypt Hashing (crypto.util)", () => {
    it("enforces >=12 chars with uppercase, lowercase, digit, and symbol", () => {
      expect(validatePasswordStrength("Short1!").valid).toBe(false);
      expect(validatePasswordStrength("alllowercase123!").valid).toBe(false);
      expect(validatePasswordStrength("ALLUPPERCASE123!").valid).toBe(false);
      expect(validatePasswordStrength("NoDigitsHere!!!!").valid).toBe(false);
      expect(validatePasswordStrength("NoSymbolsHere123").valid).toBe(false);
      expect(validatePasswordStrength("StrongPassw0rd!2026").valid).toBe(true);

      expect(() => assertStrongPassword("weak")).toThrow(AuthHttpException);
    });

    it("hashes passwords with scrypt within VarChar(255) and verifies in constant time", () => {
      const hash = hashPassword("CorrectHorseBattery!99");
      expect(hash.startsWith("scrypt$16384$8$1$")).toBe(true);
      expect(hash.length).toBeLessThanOrEqual(255);
      expect(verifyPassword("CorrectHorseBattery!99", hash)).toBe(true);
      expect(verifyPassword("WrongHorseBattery!99", hash)).toBe(false);
      expect(verifyPassword("CorrectHorseBattery!99", "malformed")).toBe(false);
    });
  });

  describe("2. RFC 6238 TOTP, AES-256-GCM Secret Protection & Replay Guard", () => {
    it("matches RFC 6238 SHA1 6-digit TOTP reference vector and round-trips Base32", () => {
      // RFC 6238 standard 20-byte ASCII test seed "12345678901234567890"
      const rfcSeedBase32 = encodeBase32(
        Buffer.from("12345678901234567890", "ascii"),
      );
      expect(decodeBase32(rfcSeedBase32).toString("ascii")).toBe(
        "12345678901234567890",
      );
      // T = 59s -> RFC 6238 SHA-1 expected 8-digit ends in 287082 (6-digit: 287082)
      expect(generateTotpCode(rfcSeedBase32, 59_000)).toBe("287082");
      // T = 1111111109s -> expected 6-digit: 081804
      expect(generateTotpCode(rfcSeedBase32, 1_111_111_109_000)).toBe("081804");
    });

    it("encrypts and decrypts TOTP secrets via AES-256-GCM and detects ciphertext tampering", () => {
      const secret = generateTotpSecret();
      const uri = buildOtpAuthUri({
        issuer: "NUWERAA",
        accountName: "admin@tenant.lk",
        secret,
      });
      expect(uri).toContain("otpauth://totp/NUWERAA:admin%40tenant.lk?");
      expect(uri).toContain("digits=6&period=30");

      const encrypted = encryptTotpSecret(secret);
      expect(Buffer.from(encrypted).toString("utf8")).not.toContain(secret);
      expect(decryptTotpSecret(encrypted)).toBe(secret);

      const tampered = Buffer.from(encrypted);
      tampered[tampered.length - 1] ^= 0xff;
      expect(() => decryptTotpSecret(tampered)).toThrow();
    });

    it("accepts +/-1 step clock skew and blocks same-step or older-step TOTP replay (MFA-T-05)", () => {
      const secret = generateTotpSecret();
      const actorId = "11111111-1111-4111-8111-111111111111";
      const baseTime = 1_765_200_000_000;

      // Accept -1 step skew (30s earlier)
      const prevStepCode = generateTotpCode(secret, baseTime - 30_000);
      const firstCheck = verifyTotpCode({
        actorDomain: "CUSTOMER",
        actorId,
        base32Secret: secret,
        code: prevStepCode,
        nowMs: baseTime,
      });
      expect(firstCheck.valid).toBe(true);

      // Replaying the exact same code in the same window MUST fail with REPLAYED
      const replayCheck = verifyTotpCode({
        actorDomain: "CUSTOMER",
        actorId,
        base32Secret: secret,
        code: prevStepCode,
        nowMs: baseTime,
      });
      expect(replayCheck.valid).toBe(false);
      expect(replayCheck.reason).toBe("REPLAYED");

      // Next 30s step succeeds
      const currentStepCode = generateTotpCode(secret, baseTime);
      const secondCheck = verifyTotpCode({
        actorDomain: "CUSTOMER",
        actorId,
        base32Secret: secret,
        code: currentStepCode,
        nowMs: baseTime,
      });
      expect(secondCheck.valid).toBe(true);
    });
  });

  describe("3. Recovery Codes, Challenge Tokens, Cookies & Rate Limiter", () => {
    it("generates 8 XXXX-XXXX recovery codes and hashes case/hyphen-insensitively", () => {
      const { plaintextCodes, codeHashes } = generateRecoveryCodes();
      expect(plaintextCodes).toHaveLength(8);
      expect(codeHashes).toHaveLength(8);
      for (let i = 0; i < 8; i += 1) {
        expect(plaintextCodes[i]).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
        expect(codeHashes[i]).not.toBe(plaintextCodes[i]);
        expect(
          hashRecoveryCode(plaintextCodes[i]!.toLowerCase().replace("-", " ")),
        ).toBe(codeHashes[i]);
      }
    });

    it("enforces domain, purpose, 5-min expiry, and single-use on pre-MFA challenge tokens", () => {
      const actorId = "22222222-2222-4222-8222-222222222222";
      const nowMs = Date.now();
      const issued = issuePreMfaChallengeToken({
        domain: "CUSTOMER",
        actorId,
        purpose: "MFA_CHALLENGE",
        nowMs,
      });

      // Cross-domain verification fails with IDENTITY_DOMAIN_MISMATCH
      expect(() =>
        verifyPreMfaChallengeToken(issued.challengeToken, "PLATFORM"),
      ).toThrow(AuthHttpException);

      // Wrong purpose fails
      expect(() =>
        verifyPreMfaChallengeToken(
          issued.challengeToken,
          "CUSTOMER",
          "MFA_ENROLL",
        ),
      ).toThrow(AuthHttpException);

      // Expired after >5 minutes fails
      expect(() =>
        verifyPreMfaChallengeToken(
          issued.challengeToken,
          "CUSTOMER",
          "MFA_CHALLENGE",
          { nowMs: nowMs + 5 * 60 * 1000 + 1 },
        ),
      ).toThrow(AuthHttpException);

      // Consuming succeeds once and rejects replay
      const claims = verifyPreMfaChallengeToken(
        issued.challengeToken,
        "CUSTOMER",
        "MFA_CHALLENGE",
        { consume: true, nowMs },
      );
      expect(claims.actorId).toBe(actorId);

      expect(() =>
        verifyPreMfaChallengeToken(
          issued.challengeToken,
          "CUSTOMER",
          "MFA_CHALLENGE",
          { nowMs },
        ),
      ).toThrow(AuthHttpException);
    });

    it("separates nwr_cust_sid / cst_ and nwr_plat_sid / plt_ transports and throttles after 5 failures", () => {
      const custToken = generateOpaqueSessionToken("CUSTOMER");
      const platToken = generateOpaqueSessionToken("PLATFORM");
      expect(custToken.rawToken.startsWith("cst_")).toBe(true);
      expect(platToken.rawToken.startsWith("plt_")).toBe(true);

      const setCookie = buildSessionSetCookieHeader({
        domain: "CUSTOMER",
        rawToken: custToken.rawToken,
        expiresAt: new Date(Date.now() + 60_000),
      });
      expect(setCookie).toContain("nwr_cust_sid=cst_");
      expect(setCookie).toContain("HttpOnly");
      expect(setCookie).toContain("SameSite=Lax");
      expect(setCookie).toContain("Path=/api/v1");

      const clearCookie = buildClearSessionCookieHeader("PLATFORM");
      expect(clearCookie).toContain("nwr_plat_sid=");
      expect(clearCookie).toContain("Max-Age=0");

      const parsed = parseCookieHeader(
        `nwr_cust_sid=${custToken.rawToken}; nwr_plat_sid=${platToken.rawToken}`,
      );
      expect(parsed.nwr_cust_sid).toBe(custToken.rawToken);
      expect(parsed.nwr_plat_sid).toBe(platToken.rawToken);
      expect(extractBearerToken(`Bearer ${custToken.rawToken}`)).toBe(
        custToken.rawToken,
      );

      const limiter = new SlidingWindowRateLimiter(5, 60_000);
      for (let i = 0; i < 5; i += 1) {
        limiter.assertAllowed("login", "user@example.com", undefined, 1000 + i);
        limiter.recordFailure("login", "user@example.com", 1000 + i);
      }
      expect(() =>
        limiter.assertAllowed("login", "user@example.com", undefined, 1010),
      ).toThrow(AuthHttpException);
    });
  });

  describe("4. Metadata Key Alignment & NuweraaGlobalAuthGuard Default-Deny", () => {
    it("shares exact PUBLIC_ROUTE_METADATA_KEY ('nuweraa:isPublic') with HealthController", () => {
      expect(PUBLIC_ROUTE_METADATA_KEY).toBe("nuweraa:isPublic");
      expect(PUBLIC_ROUTE_METADATA_KEY).toBe(HEALTH_PUBLIC_KEY);
    });

    it("enforces @Public(), blocks unannotated routes, and rejects cross-domain & D-033 mutations", async () => {
      class SampleController {
        @Public()
        publicRoute() {}

        unannotatedRoute() {}

        @CustomerAuthenticated()
        customerSession() {}

        @RequireCustomerPermission("CREATE")
        customerMutation() {}

        @RequireCustomerPermission("VIEW")
        @AllowWhenTenantSuspended("KPI_VALUES")
        suspendedKpiSummary() {}

        @PlatformAuthenticated()
        platformSession() {}

        @RequirePlatformPermission("ADMINISTER")
        platformAdminOnly() {}
      }

      const auditEvents: any[] = [];
      const mockAudit = {
        record: jest.fn(async (ev: any) => {
          auditEvents.push(ev);
        }),
      } as unknown as AuthAuditService;

      const custToken = generateOpaqueSessionToken("CUSTOMER");
      const platToken = generateOpaqueSessionToken("PLATFORM");

      const mockActorContext = {
        resolveCustomerSession: jest.fn(async () => ({
          actor: {
            domain: "CUSTOMER" as const,
            actorId: "33333333-3333-4333-8333-333333333333",
            tenantId: "44444444-4444-4444-8444-444444444444",
            organizationId: "55555555-5555-4555-8555-555555555555",
            role: "SUPER_ADMIN" as const,
            permissionCodes: ["VIEW", "CREATE", "ADMINISTER"] as const,
            organizationUnitScopeIds: [],
            teamScopeIds: [],
            sessionId: "66666666-6666-4666-8666-666666666666",
            mfaVerified: true,
            tenantLifecycleState: "SUSPENDED" as const,
          },
          sessionId: "66666666-6666-4666-8666-666666666666",
          sessionExpiresAt: new Date(Date.now() + 60_000).toISOString(),
        })),
        resolvePlatformSession: jest.fn(async () => ({
          actor: {
            domain: "PLATFORM" as const,
            actorId: "77777777-7777-4777-8777-777777777777",
            role: "SUPPORT_AGENT" as const,
            scopeType: "TENANT" as const,
            tenantScopeIds: ["44444444-4444-4444-8444-444444444444"],
            permissionCodes: ["VIEW", "CREATE", "UPDATE", "ASSIGN"] as const,
            sessionId: "88888888-8888-4888-8888-888888888888",
            mfaVerified: true,
          },
          sessionId: "88888888-8888-4888-8888-888888888888",
          sessionExpiresAt: new Date(Date.now() + 60_000).toISOString(),
        })),
      } as unknown as ActorContextService;

      const guard = new NuweraaGlobalAuthGuard(
        new Reflector(),
        mockActorContext,
        mockAudit,
      );

      const buildCtx = (
        methodName: keyof SampleController,
        httpMethod: string,
        headers: Record<string, string>,
      ): ExecutionContext =>
        ({
          getHandler: () => SampleController.prototype[methodName],
          getClass: () => SampleController,
          switchToHttp: () => ({
            getRequest: () => ({
              method: httpMethod,
              url: `/${String(methodName)}`,
              headers,
            }),
          }),
        }) as unknown as ExecutionContext;

      // @Public() passes without token
      await expect(
        guard.canActivate(buildCtx("publicRoute", "GET", {})),
      ).resolves.toBe(true);

      // Unannotated route fails closed (default-deny D-055)
      await expect(
        guard.canActivate(
          buildCtx("unannotatedRoute", "GET", {
            cookie: `nwr_cust_sid=${custToken.rawToken}`,
          }),
        ),
      ).rejects.toMatchObject({ errorCode: "PERMISSION_DENIED" });

      // Cross-domain: customer cookie against platform route -> 403 IDENTITY_DOMAIN_MISMATCH
      await expect(
        guard.canActivate(
          buildCtx("platformSession", "GET", {
            cookie: `nwr_cust_sid=${custToken.rawToken}`,
          }),
        ),
      ).rejects.toMatchObject({ errorCode: "IDENTITY_DOMAIN_MISMATCH" });

      // Cross-domain: platform Bearer token against customer route -> 403 IDENTITY_DOMAIN_MISMATCH
      await expect(
        guard.canActivate(
          buildCtx("customerSession", "GET", {
            authorization: `Bearer ${platToken.rawToken}`,
          }),
        ),
      ).rejects.toMatchObject({ errorCode: "IDENTITY_DOMAIN_MISMATCH" });

      // D-033 SUSPENDED: mutation blocked with 403 TENANT_SUSPENDED_READ_ONLY
      await expect(
        guard.canActivate(
          buildCtx("customerMutation", "POST", {
            cookie: `nwr_cust_sid=${custToken.rawToken}`,
          }),
        ),
      ).rejects.toMatchObject({ errorCode: "TENANT_SUSPENDED_READ_ONLY" });

      // D-033 SUSPENDED: opted-in KPI_VALUES summary GET succeeds
      await expect(
        guard.canActivate(
          buildCtx("suspendedKpiSummary", "GET", {
            cookie: `nwr_cust_sid=${custToken.rawToken}`,
          }),
        ),
      ).resolves.toBe(true);

      // Platform R+S+P: SUPPORT_AGENT blocked from ADMINISTER route -> 403 PERMISSION_DENIED
      await expect(
        guard.canActivate(
          buildCtx("platformAdminOnly", "POST", {
            cookie: `nwr_plat_sid=${platToken.rawToken}`,
          }),
        ),
      ).rejects.toMatchObject({ errorCode: "PERMISSION_DENIED" });

      expect(auditEvents.length).toBeGreaterThanOrEqual(4);
    });
  });

  describe("5. ActorContextService AdminCoverageAssignment & Scope Derivation", () => {
    it("merges active AdminCoverageAssignment OU scopes with transitive descendant inheritance (D-043)", async () => {
      const token = generateOpaqueSessionToken("CUSTOMER");
      const now = new Date();
      const userId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
      const orgId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
      const tenantId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
      const raId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
      const covId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

      const ouNorth = "10000000-0000-4000-8000-000000000001";
      const ouNorthChild = "10000000-0000-4000-8000-000000000002";
      const ouSouthCovered = "10000000-0000-4000-8000-000000000003";
      const ouSouthChild = "10000000-0000-4000-8000-000000000004";
      const ouUnassigned = "10000000-0000-4000-8000-000000000005";

      const mockPrisma: any = {
        customerAuthSession: {
          findUnique: jest.fn(async ({ where }: any) =>
            where.sessionTokenHash === hashOpaqueToken(token.rawToken)
              ? {
                  id: "99999999-9999-4999-8999-999999999999",
                  userId,
                  expiresAt: new Date(now.getTime() + 3600_000),
                  mfaVerifiedAt: now,
                  revokedAt: null,
                }
              : null,
          ),
          update: jest.fn(async () => ({})),
        },
        platformAuthSession: { findUnique: jest.fn(async () => null) },
        user: {
          findUnique: jest.fn(async () => ({
            id: userId,
            organizationId: orgId,
            accountStatus: "ACTIVE",
            mfaStatus: "VERIFIED",
            deactivatedAt: null,
          })),
        },
        organization: {
          findUnique: jest.fn(async () => ({
            id: orgId,
            tenantId,
            status: "ACTIVE",
          })),
        },
        tenant: {
          findUnique: jest.fn(async () => ({
            id: tenantId,
            lifecycleState: "ACTIVE",
          })),
        },
        roleAssignment: {
          findMany: jest.fn(async () => [
            {
              id: raId,
              userId,
              role: "ADMIN",
              status: "ACTIVE",
              effectiveFrom: new Date(now.getTime() - 60_000),
              effectiveTo: null,
            },
          ]),
        },
        roleAssignmentScope: {
          findMany: jest.fn(async () => [
            { roleAssignmentId: raId, organizationUnitId: ouNorth },
          ]),
        },
        adminCoverageAssignment: {
          findMany: jest.fn(async () => [
            {
              id: covId,
              organizationId: orgId,
              coveringAdminRoleAssignmentId: raId,
              status: "ACTIVE",
              revokedAt: null,
              startsAt: new Date(now.getTime() - 60_000),
              endsAt: new Date(now.getTime() + 3600_000),
            },
          ]),
        },
        adminCoverageScope: {
          findMany: jest.fn(async () => [
            { coverageAssignmentId: covId, organizationUnitId: ouSouthCovered },
          ]),
        },
        adminCoveragePermission: {
          findMany: jest.fn(async () => []),
        },
        organizationUnit: {
          findMany: jest.fn(async () => [
            { id: ouNorth, parentUnitId: null, status: "ACTIVE" },
            { id: ouNorthChild, parentUnitId: ouNorth, status: "ACTIVE" },
            { id: ouSouthCovered, parentUnitId: null, status: "ACTIVE" },
            { id: ouSouthChild, parentUnitId: ouSouthCovered, status: "ACTIVE" },
            { id: ouUnassigned, parentUnitId: null, status: "ACTIVE" },
          ]),
        },
        team: {
          findMany: jest.fn(async () => [
            {
              id: "20000000-0000-4000-8000-000000000001",
              organizationUnitId: ouSouthChild,
              status: "ACTIVE",
            },
            {
              id: "20000000-0000-4000-8000-000000000002",
              organizationUnitId: ouUnassigned,
              status: "ACTIVE",
            },
          ]),
        },
      };

      const service = new ActorContextService(mockPrisma);
      const resolved = await service.resolveCustomerSession(token.rawToken, {
        now,
      });

      expect(resolved.actor.role).toBe("ADMIN");
      expect(resolved.actor.organizationUnitScopeIds).toEqual(
        expect.arrayContaining([
          ouNorth,
          ouNorthChild,
          ouSouthCovered,
          ouSouthChild,
        ]),
      );
      expect(resolved.actor.organizationUnitScopeIds).not.toContain(
        ouUnassigned,
      );
      expect(resolved.actor.teamScopeIds).toEqual([
        "20000000-0000-4000-8000-000000000001",
      ]);
    });
  });
});

describe("DEMO_02 AuthOutbox local operator delivery sink", () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalOutboxDir = process.env.NUWERAA_AUTH_OUTBOX_DIR;

  afterEach(() => {
    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }
    if (originalOutboxDir === undefined) {
      delete process.env.NUWERAA_AUTH_OUTBOX_DIR;
    } else {
      process.env.NUWERAA_AUTH_OUTBOX_DIR = originalOutboxDir;
    }
  });

  it("writes a mode-0600 JSON delivery record outside production and never in production", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nuweraa-outbox-"));
    try {
      process.env.NODE_ENV = "test";
      process.env.NUWERAA_AUTH_OUTBOX_DIR = dir;
      const outbox = new AuthOutboxService();
      const record = {
        kind: "CUSTOMER_INVITATION" as const,
        referenceId: "inv-123",
        recipientEmail: "admin@example.test",
        rawToken: "cinv_test_token",
        expiresAt: "2026-12-23T00:00:00.000Z",
      };
      outbox.enqueue(record);

      const filePath = path.join(dir, "CUSTOMER_INVITATION-inv-123.json");
      expect(fs.existsSync(filePath)).toBe(true);
      expect(JSON.parse(fs.readFileSync(filePath, "utf8"))).toEqual(record);
      if (process.platform !== "win32") {
        expect(fs.statSync(filePath).mode & 0o777).toBe(0o600);
      }
      expect(outbox.consumeLatestForReference("inv-123")).toEqual(record);

      const productionDir = path.join(dir, "production");
      process.env.NODE_ENV = "production";
      process.env.NUWERAA_AUTH_OUTBOX_DIR = productionDir;
      const productionOutbox = new AuthOutboxService();
      productionOutbox.enqueue(record);
      expect(fs.existsSync(productionDir)).toBe(false);
      expect(productionOutbox.consumeLatestForReference("inv-123")).toBeUndefined();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
