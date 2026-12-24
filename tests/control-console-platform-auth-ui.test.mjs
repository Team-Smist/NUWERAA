import assert from "node:assert/strict";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const repoRoot = process.cwd();
const controlConsoleRoot = path.join(repoRoot, "apps", "control-console");

async function noopAuthenticated() {}
function noopSessionInvalidated() {}

function buildPlatformActor(overrides = {}) {
  return {
    domain: "PLATFORM",
    actorId: "00000000-0000-4000-8000-000000000901",
    role: "PLATFORM_SUPER_ADMIN",
    scopeType: "PLATFORM",
    tenantScopeIds: [],
    permissionCodes: [
      "VIEW",
      "CREATE",
      "UPDATE",
      "DELETE",
      "EXPORT",
      "ASSIGN",
      "APPROVE",
      "ADMINISTER",
    ],
    sessionId: "00000000-0000-4000-8000-000000000902",
    mfaVerified: true,
    ...overrides,
  };
}

describe("DEMO_03 Control Console platform operator auth UI (real TSX via Vite SSR)", () => {
  let viteServer;
  let PlatformAuthPanel;
  let PlatformOperatorsPanel;
  let navigation;
  let api;

  before(async () => {
    viteServer = await createServer({
      root: controlConsoleRoot,
      configFile: path.join(controlConsoleRoot, "vite.config.ts"),
      logLevel: "error",
      ssr: {
        external: ["@nuweraa/shared"],
      },
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: "custom",
    });

    const authMod = await viteServer.ssrLoadModule(
      "/src/components/PlatformAuthPanel.tsx",
    );
    const operatorsMod = await viteServer.ssrLoadModule(
      "/src/components/PlatformOperatorsPanel.tsx",
    );
    navigation = await viteServer.ssrLoadModule("/src/navigation.ts");
    api = await viteServer.ssrLoadModule("/src/api.ts");
    PlatformAuthPanel = authMod.PlatformAuthPanel;
    PlatformOperatorsPanel = operatorsMod.PlatformOperatorsPanel;
  });

  after(async () => {
    if (viteServer) {
      await viteServer.close();
    }
  });

  test("renders distinct PlatformOperator sign-in with no customer form or public signup", () => {
    const html = renderToStaticMarkup(
      React.createElement(PlatformAuthPanel, {
        initialSessionNotice: null,
        onAuthenticated: noopAuthenticated,
      }),
    );
    assert.match(html, /data-testid="platform-auth-panel"/);
    assert.match(html, /Platform Operator Sign-In/);
    assert.match(html, /data-testid="platform-login-form"/);
    assert.match(html, /data-testid="platform-login-submit"/);
    assert.match(html, /data-testid="auth-tab-invite-redeem"/);
    assert.match(html, /data-testid="auth-tab-recovery-redeem"/);
    assert.match(html, /no public signup/i);
    assert.match(html, /\/api\/v1\/auth\/platform\/\*/);
    assert.doesNotMatch(html, /data-testid="customer-auth-panel"/);
    assert.doesNotMatch(html, /data-testid="customer-login-form"/);
    assert.doesNotMatch(html, /name="bootstrapSecret"/);
  });

  test("renders 24-hour invitation activation and D-037 recovery redemption screens", () => {
    const inviteHtml = renderToStaticMarkup(
      React.createElement(PlatformAuthPanel, {
        initialSessionNotice: null,
        onAuthenticated: noopAuthenticated,
        mode: "INVITE_REDEEM",
      }),
    );
    assert.match(inviteHtml, /data-testid="platform-invite-redeem-form"/);
    assert.match(inviteHtml, /name="invitationToken"/);
    assert.match(inviteHtml, /name="password"/);
    assert.match(inviteHtml, /data-testid="platform-invite-redeem-submit"/);
    assert.match(inviteHtml, /24-hour/);
    assert.match(inviteHtml, /PlatformOperator/);

    const recoveryHtml = renderToStaticMarkup(
      React.createElement(PlatformAuthPanel, {
        initialSessionNotice: null,
        onAuthenticated: noopAuthenticated,
        mode: "RECOVERY_REDEEM",
      }),
    );
    assert.match(recoveryHtml, /data-testid="platform-recovery-redeem-form"/);
    assert.match(recoveryHtml, /name="recoveryToken"/);
    assert.match(recoveryHtml, /name="newPassword"/);
    assert.match(recoveryHtml, /data-testid="platform-recovery-redeem-submit"/);
    assert.match(recoveryHtml, /30-minute/);
    assert.match(recoveryHtml, /D-037/);
    assert.doesNotMatch(recoveryHtml, /name="bootstrapSecret"/);
  });

  test("renders session-expiry and revocation states with re-authentication guidance", () => {
    for (const code of ["SESSION_EXPIRED", "SESSION_REVOKED"]) {
      const html = renderToStaticMarkup(
        React.createElement(PlatformAuthPanel, {
          initialSessionNotice: {
            status: 401,
            code,
            message: `Platform operator session ${code === "SESSION_EXPIRED" ? "has expired" : "has been revoked"}.`,
          },
          onAuthenticated: noopAuthenticated,
        }),
      );
      assert.match(html, /data-testid="platform-session-expired-banner"/);
      assert.match(html, new RegExp(code));
      assert.match(html, /Authenticate again with password and TOTP MFA/);
      assert.doesNotMatch(html, /data-testid="platform-auth-error"/);
      assert.match(html, /data-testid="platform-login-form"/);
    }
  });

  test("renders identity-domain mismatch guidance and hides AUTH_REQUIRED from the login screen", () => {
    const mismatchHtml = renderToStaticMarkup(
      React.createElement(PlatformAuthPanel, {
        initialSessionNotice: {
          status: 403,
          code: "IDENTITY_DOMAIN_MISMATCH",
          message: "Customer credentials cannot access platform operator endpoints.",
        },
        onAuthenticated: noopAuthenticated,
      }),
    );
    assert.match(mismatchHtml, /data-testid="platform-auth-error"/);
    assert.match(mismatchHtml, /IDENTITY_DOMAIN_MISMATCH/);
    assert.match(mismatchHtml, /HTTP 403/);
    assert.match(mismatchHtml, /Customer accounts \(User\) cannot sign in to Control Console/);

    const authRequiredHtml = renderToStaticMarkup(
      React.createElement(PlatformAuthPanel, {
        initialSessionNotice: {
          status: 401,
          code: "AUTH_REQUIRED",
          message: "Platform operator authentication is required.",
        },
        onAuthenticated: noopAuthenticated,
      }),
    );
    assert.doesNotMatch(authRequiredHtml, /data-testid="platform-auth-error"/);
    assert.doesNotMatch(authRequiredHtml, /data-testid="platform-session-expired-banner"/);
    assert.match(authRequiredHtml, /data-testid="platform-login-form"/);
  });

  test("role- and scope-aware navigation exposes only authorized platform capabilities", () => {
    const allSections = navigation.ALL_PLATFORM_NAV.map((item) => item.id);

    const superAdminNav = navigation.derivePlatformNavigation(
      buildPlatformActor(),
    );
    assert.deepEqual(
      superAdminNav.map((item) => item.id),
      allSections,
    );
    assert.ok(allSections.includes("operators"));
    assert.ok(allSections.includes("audit"));
    assert.ok(allSections.includes("subscriptions"));

    const supportNav = navigation.derivePlatformNavigation(
      buildPlatformActor({
        role: "SUPPORT_AGENT",
        scopeType: "TENANT",
        tenantScopeIds: ["00000000-0000-4000-8000-000000000777"],
        permissionCodes: ["VIEW", "CREATE", "UPDATE", "ASSIGN"],
      }),
    );
    assert.deepEqual(
      supportNav.map((item) => item.id),
      ["overview", "tenants", "health", "support"],
    );
    assert.equal(
      navigation.isSectionAllowedForOperator("operators", buildPlatformActor({
        role: "SUPPORT_AGENT",
        permissionCodes: ["VIEW"],
      })),
      false,
    );
    assert.equal(
      JSON.stringify(supportNav).includes("00000000-0000-4000-8000-000000000777"),
      false,
    );

    const operationsNav = navigation.derivePlatformNavigation(
      buildPlatformActor({
        role: "OPERATIONS_AGENT",
        permissionCodes: ["VIEW", "UPDATE"],
      }),
    );
    assert.deepEqual(
      operationsNav.map((item) => item.id),
      ["overview", "audit", "health"],
    );

    const unauthenticatedNav = navigation.derivePlatformNavigation(null);
    assert.deepEqual(
      unauthenticatedNav.map((item) => item.id),
      ["overview", "health"],
    );
  });

  test("PlatformOperatorsPanel exposes Super Admin invitation form, D-037 recovery approvals, and D-034 role matrix", () => {
    const html = renderToStaticMarkup(
      React.createElement(PlatformOperatorsPanel, {
        actor: buildPlatformActor({
          fullName: "Platform Root Operator",
        }),
        onSessionInvalidated: noopSessionInvalidated,
      }),
    );
    assert.match(html, /data-testid="platform-invite-panel"/);
    assert.match(html, /data-testid="platform-invite-form"/);
    assert.match(html, /name="email"/);
    assert.match(html, /name="fullName"/);
    assert.match(html, /name="targetRole"/);
    assert.match(html, /name="scopeType"/);
    assert.match(html, /data-testid="platform-invite-submit"/);
    assert.match(html, /data-testid="platform-recovery-approvals"/);
    assert.match(html, /Pending Operator Recovery Requests \(D-037\)/);
    assert.match(html, /data-testid="platform-role-matrix"/);
    assert.match(html, /PLATFORM_SUPER_ADMIN/);
    assert.match(html, /SUPPORT_AGENT/);
    assert.match(html, /OPERATIONS_AGENT/);
    assert.match(html, /D-034/);

    const initiateHtml = renderToStaticMarkup(
      React.createElement(PlatformAuthPanel, {
        initialSessionNotice: null,
        onAuthenticated: async () => {},
        mode: "RECOVERY_INITIATE",
      }),
    );
    assert.match(initiateHtml, /data-testid="platform-recovery-initiate-form"/);
    assert.match(initiateHtml, /Submit Recovery Request/);
    assert.match(initiateHtml, /name="reason"/);
  });

  test("platform API wrappers target /api/v1/auth/platform with session credentials", async () => {
    const calls = [];
    const originalFetch = globalThis.fetch;
    const responses = [
      {
        actorDomain: "PLATFORM",
        nextStep: "MFA_CHALLENGE",
        challengeToken: "mfa_plt.token",
        challengeExpiresAt: "2026-12-23T00:00:00.000Z",
      },
      {
        enrollmentId: "00000000-0000-4000-8000-000000000903",
        otpauthUri: "otpauth://totp/NUWERAA:ops?secret=TEST",
        manualEntryKey: "JBSWY3DPEHPK3PXP",
        expiresAt: "2026-12-23T00:00:00.000Z",
      },
      {
        actorDomain: "PLATFORM",
        mfaVerified: true,
        recoveryCodes: ["AAAA-BBBB"],
        sessionExpiresAt: "2026-12-23T00:00:00.000Z",
      },
      {
        actorDomain: "PLATFORM",
        mfaVerified: true,
        usedRecoveryCode: false,
        sessionExpiresAt: "2026-12-23T00:00:00.000Z",
      },
      {
        actorDomain: "PLATFORM",
        actorId: "00000000-0000-4000-8000-000000000901",
        accountState: "MFA_ENROLLMENT_PENDING",
        nextStep: "MFA_ENROLL",
        challengeToken: "mfa_plt.invite",
        challengeExpiresAt: "2026-12-23T00:00:00.000Z",
      },
      {
        actorDomain: "PLATFORM",
        nextStep: "MFA_ENROLL",
        challengeToken: "mfa_plt.recovery",
        challengeExpiresAt: "2026-12-23T00:00:00.000Z",
      },
      { revoked: true, revokedAt: "2026-12-22T23:59:00.000Z" },
      {
        invitationId: "00000000-0000-4000-8000-000000000904",
        email: "support.a@nuweraa.platform",
        targetRole: "SUPPORT_AGENT",
        expiresAt: "2026-12-23T00:00:00.000Z",
      },
      {
        recoveryCaseId: "00000000-0000-4000-8000-000000000905",
        status: "PENDING_APPROVAL",
        expiresAt: "2026-12-23T00:30:00.000Z",
        requiresOperatorOrSuperAdminApproval: true,
      },
      {
        cases: [
          {
            recoveryCaseId: "00000000-0000-4000-8000-000000000905",
            targetPlatformOperatorId: "00000000-0000-4000-8000-000000000901",
            targetEmail: "root.ops@nuweraa.platform",
            targetDisplayName: "Root Ops",
            caseStatus: "PENDING_APPROVAL",
            verificationStatus: "PENDING",
            openedAt: "2026-12-23T00:00:00.000Z",
          },
        ],
      },
      {
        recoveryCaseId: "00000000-0000-4000-8000-000000000905",
        status: "APPROVED_TOKEN_ISSUED",
        expiresAt: "2026-12-23T00:30:00.000Z",
        requiresOperatorOrSuperAdminApproval: false,
      },
    ];
    let responseIndex = 0;

    globalThis.fetch = async (input, init = {}) => {
      calls.push({
        url: String(input),
        method: init.method,
        credentials: init.credentials,
        headers: init.headers,
        body: init.body,
      });
      const payload = responses[responseIndex] ?? responses[responses.length - 1];
      responseIndex += 1;
      return new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    try {
      await api.loginPlatform({
        email: "root.ops@nuweraa.platform",
        password: "StrongPassw0rd!2026",
      });
      await api.enrollPlatformMfa({ challengeToken: "mfa_plt.token" });
      await api.verifyPlatformMfa({
        challengeToken: "mfa_plt.token",
        enrollmentId: "00000000-0000-4000-8000-000000000903",
        totpCode: "123456",
      });
      await api.challengePlatformMfa({
        challengeToken: "mfa_plt.token",
        totpCode: "654321",
      });
      await api.redeemPlatformInvitation({
        invitationToken: "pinv_single_use_token",
        fullName: "Support Agent A",
        password: "StrongPassw0rd!2026",
      });
      await api.redeemPlatformRecovery({
        recoveryToken: "prec_single_use_token",
        newPassword: "RecoveredPassw0rd!2026",
      });
      await api.logoutPlatform();
      await api.createPlatformInvitation({
        email: "support.a@nuweraa.platform",
        fullName: "Support Agent A",
        targetRole: "SUPPORT_AGENT",
        scopeType: "TENANT",
        tenantScopeIds: ["00000000-0000-4000-8000-000000000777"],
      });
      await api.initiatePlatformRecovery({
        email: "root.ops@nuweraa.platform",
        reason: "Lost authenticator",
      });
      await api.listPlatformRecoveryCases();
      await api.approvePlatformRecovery({
        recoveryCaseId: "00000000-0000-4000-8000-000000000905",
      });

      assert.equal(calls.length, 11);
      assert.equal(calls[8].url, "/api/v1/auth/platform/recovery/initiate");
      assert.equal(calls[9].url, "/api/v1/auth/platform/recovery/cases");
      assert.equal(calls[10].url, "/api/v1/auth/platform/recovery/approve");
      assert.deepEqual(
        calls.map((call) => call.method),
        [...Array(9).fill("POST"), "GET", "POST"],
      );
      for (const call of calls) {
        assert.equal(call.credentials, "include");
        assert.match(call.url, /^\/api\/v1\/auth\/platform\//);
      }
      assert.ok(calls[0].url.endsWith("/auth/platform/login"));
      assert.ok(calls[1].url.endsWith("/auth/platform/mfa/enroll"));
      assert.ok(calls[2].url.endsWith("/auth/platform/mfa/verify"));
      assert.ok(calls[3].url.endsWith("/auth/platform/mfa/challenge"));
      assert.ok(calls[4].url.endsWith("/auth/platform/invitations/redeem"));
      assert.ok(calls[5].url.endsWith("/auth/platform/recovery/redeem"));
      assert.ok(calls[6].url.endsWith("/auth/platform/logout"));
      assert.ok(calls[7].url.endsWith("/auth/platform/invitations"));
      assert.deepEqual(JSON.parse(calls[0].body), {
        email: "root.ops@nuweraa.platform",
        password: "StrongPassw0rd!2026",
      });
      assert.deepEqual(JSON.parse(calls[3].body), {
        challengeToken: "mfa_plt.token",
        totpCode: "654321",
      });
      assert.deepEqual(JSON.parse(calls[6].body), {});
      assert.deepEqual(JSON.parse(calls[7].body), {
        email: "support.a@nuweraa.platform",
        fullName: "Support Agent A",
        targetRole: "SUPPORT_AGENT",
        scopeType: "TENANT",
        tenantScopeIds: ["00000000-0000-4000-8000-000000000777"],
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("session probe distinguishes authenticated, expired/revoked, domain-mismatch, and unreachable states", async () => {
    const actor = buildPlatformActor();
    const originalFetch = globalThis.fetch;
    const scenarios = [
      {
        response: new Response(
          JSON.stringify({
            authenticated: true,
            actor,
            sessionExpiresAt: "2026-12-23T00:00:00.000Z",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
        expectedStatus: "authenticated",
      },
      {
        response: new Response(
          JSON.stringify({
            error: {
              code: "SESSION_EXPIRED",
              message: "Platform operator session has expired.",
            },
          }),
          { status: 401, headers: { "Content-Type": "application/json" } },
        ),
        expectedStatus: "unauthenticated",
        expectedCode: "SESSION_EXPIRED",
      },
      {
        response: new Response(
          JSON.stringify({
            error: {
              code: "IDENTITY_DOMAIN_MISMATCH",
              message: "Customer session cannot access platform operator endpoints.",
            },
          }),
          { status: 403, headers: { "Content-Type": "application/json" } },
        ),
        expectedStatus: "unauthenticated",
        expectedCode: "IDENTITY_DOMAIN_MISMATCH",
      },
      {
        response: new Response(
          JSON.stringify({
            error: {
              code: "SERVICE_UNAVAILABLE",
              message: "API unavailable.",
            },
          }),
          { status: 503, headers: { "Content-Type": "application/json" } },
        ),
        expectedStatus: "unreachable",
        expectedCode: "SERVICE_UNAVAILABLE",
      },
    ];

    try {
      for (const scenario of scenarios) {
        let captured;
        globalThis.fetch = async (input, init = {}) => {
          captured = { url: String(input), init };
          return scenario.response.clone();
        };
        const result = await api.probePlatformSession();
        assert.equal(result.status, scenario.expectedStatus);
        if (scenario.expectedCode) {
          assert.equal(result.error.code, scenario.expectedCode);
        }
        assert.equal(captured.init.method, "GET");
        assert.equal(captured.init.credentials, "include");
        assert.equal(captured.init.cache, "no-store");
        assert.ok(String(captured.url).endsWith("/api/v1/auth/platform/session"));
      }
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("runtime readiness fails closed when scheduler health is missing", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input) => {
      const url = String(input);
      if (url.endsWith("/health/live")) {
        return new Response(
          JSON.stringify({
            status: "ok",
            service: "nuweraa-api",
            checkedAt: "2026-12-23T00:00:00.000Z",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/health/ready")) {
        return new Response(
          JSON.stringify({
            status: "ready",
            service: "nuweraa-api",
            checkedAt: "2026-12-23T00:00:00.000Z",
            checks: { database: "up", worker: "up" },
            failureReasons: [],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      throw new Error(`Unexpected health request: ${url}`);
    };

    try {
      const result = await api.fetchRuntimeHealth(null);
      assert.equal(result.state, "degraded");
      assert.equal(result.readinessStatus, "not_ready");
      assert.equal(result.checks.scheduler, "unknown");
      assert.ok(result.failureReasons.length > 0);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("session invalidation codes require re-authentication", () => {
    assert.equal(api.isSessionInvalidationErrorCode("SESSION_EXPIRED"), true);
    assert.equal(api.isSessionInvalidationErrorCode("SESSION_REVOKED"), true);
    assert.equal(api.isSessionInvalidationErrorCode("AUTH_REQUIRED"), true);
    assert.equal(api.isSessionInvalidationErrorCode("PERMISSION_DENIED"), false);
  });
});
