import assert from "node:assert/strict";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const repoRoot = process.cwd();
const customerWebRoot = path.join(repoRoot, "apps", "customer-web");

async function noopAuthenticated() {}

describe("DEMO_02 Customer Web identity flows (real TSX via Vite SSR)", () => {
  let viteServer;
  let CustomerAuthPanel;
  let api;

  before(async () => {
    viteServer = await createServer({
      root: customerWebRoot,
      configFile: path.join(customerWebRoot, "vite.config.ts"),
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

    const panelMod = await viteServer.ssrLoadModule(
      "/src/components/CustomerAuthPanel.tsx",
    );
    api = await viteServer.ssrLoadModule("/src/api.ts");
    CustomerAuthPanel = panelMod.CustomerAuthPanel;
  });

  after(async () => {
    if (viteServer) {
      await viteServer.close();
    }
  });

  test("SIGN_IN mode renders the credential login form", () => {
    const html = renderToStaticMarkup(
      React.createElement(CustomerAuthPanel, {
        initialSessionNotice: null,
        onAuthenticated: noopAuthenticated,
      }),
    );
    assert.match(html, /data-testid="customer-auth-panel"/);
    assert.match(html, /data-auth-mode="SIGN_IN"/);
    assert.match(html, /data-testid="customer-login-form"/);
    assert.match(html, /data-testid="login-submit-button"/);
    assert.doesNotMatch(html, /data-testid="customer-bootstrap-form"/);
  });

  test("REDEEM_INVITATION mode renders the out-of-band token redemption form", () => {
    const html = renderToStaticMarkup(
      React.createElement(CustomerAuthPanel, {
        initialSessionNotice: null,
        onAuthenticated: noopAuthenticated,
        mode: "REDEEM_INVITATION",
      }),
    );
    assert.match(html, /data-auth-mode="REDEEM_INVITATION"/);
    assert.match(html, /data-testid="customer-invitation-redeem-form"/);
    assert.match(html, /name="invitationToken"/);
    assert.match(html, /data-testid="invitation-redeem-submit-button"/);
    assert.match(html, /24 hours/);
    assert.doesNotMatch(html, /cinv_/);
  });

  test("ACCOUNT_RECOVERY mode renders initiate and redeem forms with D-037 copy", () => {
    const html = renderToStaticMarkup(
      React.createElement(CustomerAuthPanel, {
        initialSessionNotice: null,
        onAuthenticated: noopAuthenticated,
        mode: "ACCOUNT_RECOVERY",
      }),
    );
    assert.match(html, /data-testid="customer-recovery-panel"/);
    assert.match(html, /data-testid="customer-recovery-initiate-form"/);
    assert.match(html, /data-testid="customer-recovery-redeem-form"/);
    assert.match(html, /name="recoveryToken"/);
    assert.match(html, /30 minutes/);
    assert.match(html, /D-037/);
  });

  test("BOOTSTRAP mode is non-public and requires the operator bootstrap secret", () => {
    const html = renderToStaticMarkup(
      React.createElement(CustomerAuthPanel, {
        initialSessionNotice: null,
        onAuthenticated: noopAuthenticated,
        mode: "BOOTSTRAP",
      }),
    );
    assert.match(html, /data-testid="customer-bootstrap-form"/);
    assert.match(html, /name="bootstrapSecret"/);
    assert.match(html, /name="tenantCode"/);
    assert.match(html, /data-testid="bootstrap-submit-button"/);
    assert.match(html, /not a public sign-up form/i);
    assert.doesNotMatch(html, /data-testid="customer-login-form"/);
  });

  test("API wrappers call the DEMO_02 customer auth endpoints with session credentials", async () => {
    const calls = [];
    const originalFetch = globalThis.fetch;
    const responses = [
      {
        actorDomain: "CUSTOMER",
        actorId: "actor-1",
        accountState: "MFA_ENROLLMENT_PENDING",
        nextStep: "MFA_ENROLL",
        challengeToken: "mfa_cst.token",
        challengeExpiresAt: "2026-12-23T00:00:00.000Z",
      },
      {
        actorDomain: "CUSTOMER",
        actorId: "actor-2",
        accountState: "MFA_ENROLLMENT_PENDING",
        nextStep: "MFA_ENROLL",
        challengeToken: "mfa_cst.token2",
        challengeExpiresAt: "2026-12-23T00:00:00.000Z",
      },
      {
        recoveryCaseId: "case-1",
        status: "PENDING_APPROVAL",
        expiresAt: "2026-12-23T00:30:00.000Z",
        requiresOperatorOrSuperAdminApproval: true,
      },
      {
        actorDomain: "CUSTOMER",
        nextStep: "MFA_CHALLENGE",
        challengeToken: "mfa_cst.token3",
        challengeExpiresAt: "2026-12-23T00:00:00.000Z",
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
      await api.bootstrapCustomer({
        bootstrapSecret: "operator-secret",
        tenantCode: "LankaRetail",
        email: "superadmin@example.test",
        fullName: "Nimal Perera",
        password: "StrongPassw0rd!2026",
      });
      await api.redeemCustomerInvitation({
        invitationToken: "cinv_single_use_token",
        fullName: "Kavithi Silva",
        password: "StrongPassw0rd!2026",
      });
      await api.initiateCustomerRecovery({
        email: "admin@example.test",
        reason: "Lost authenticator device",
      });
      await api.redeemCustomerRecovery({
        recoveryToken: "rec_single_use_token",
        newPassword: "StrongPassw0rd!2026",
      });

      assert.equal(calls.length, 4);
      assert.deepEqual(
        calls.map((call) => call.method),
        ["POST", "POST", "POST", "POST"],
      );
      for (const call of calls) {
        assert.equal(call.credentials, "include");
        assert.match(call.url, /^\/api\/v1\/auth\/customer\//);
      }
      assert.ok(calls[0].url.endsWith("/auth/customer/bootstrap"));
      assert.ok(calls[1].url.endsWith("/auth/customer/invitations/redeem"));
      assert.ok(calls[2].url.endsWith("/auth/customer/recovery/initiate"));
      assert.ok(calls[3].url.endsWith("/auth/customer/recovery/redeem"));
      assert.deepEqual(JSON.parse(calls[2].body), {
        email: "admin@example.test",
        reason: "Lost authenticator device",
      });
      assert.deepEqual(JSON.parse(calls[3].body), {
        recoveryToken: "rec_single_use_token",
        newPassword: "StrongPassw0rd!2026",
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("operator invitation delivery flag stays off unless explicitly enabled", () => {
    assert.equal(api.isCustomerInvitationDeliveryEnabled(), false);
  });
});
