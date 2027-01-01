import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const repoRoot = process.cwd();
const controlConsoleRoot = path.join(repoRoot, "apps", "control-console");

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

describe("Demo 13 Control Console PlatformAuditOversightPanel & API integration tests", () => {
  let viteServer;
  let PlatformAuditOversightPanel;
  let isPlatformAuditOversightAllowed;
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

    const panelMod = await viteServer.ssrLoadModule(
      "/src/components/PlatformAuditOversightPanel.tsx",
    );
    api = await viteServer.ssrLoadModule("/src/api.ts");
    PlatformAuditOversightPanel = panelMod.PlatformAuditOversightPanel;
    isPlatformAuditOversightAllowed = panelMod.isPlatformAuditOversightAllowed;
  });

  after(async () => {
    if (viteServer) {
      await viteServer.close();
    }
  });

  test("App.tsx wires the Audit workspace to PlatformAuditOversightPanel instead of a disconnected Placeholder", () => {
    const appSource = fs.readFileSync(
      path.join(controlConsoleRoot, "src", "App.tsx"),
      "utf8",
    );
    assert.match(appSource, /PlatformAuditOversightPanel/);
    assert.doesNotMatch(appSource, /Audit events are not connected/);
  });

  test("buildPlatformAuditEventsPath serializes only supported backend filters and clamps pagination", () => {
    assert.equal(
      api.buildPlatformAuditEventsPath(),
      "/api/v1/platform/audit-events",
    );

    const pathWithFilters = api.buildPlatformAuditEventsPath({
      tenantId: " 00000000-0000-4000-8000-000000000111 ",
      actorDomain: "PLATFORM",
      outcome: "SUCCESS",
      action: " TENANT_PROVISIONED ",
      resourceType: " Tenant ",
      from: "2026-12-01T00:00:00.000Z",
      to: "2026-12-30T23:59:59.000Z",
      page: 2,
      pageSize: 250,
    });

    const parsed = new URL(`http://localhost${pathWithFilters}`);
    assert.equal(parsed.pathname, "/api/v1/platform/audit-events");
    assert.equal(
      parsed.searchParams.get("tenantId"),
      "00000000-0000-4000-8000-000000000111",
    );
    assert.equal(parsed.searchParams.get("actorDomain"), "PLATFORM");
    assert.equal(parsed.searchParams.get("outcome"), "SUCCESS");
    assert.equal(parsed.searchParams.get("action"), "TENANT_PROVISIONED");
    assert.equal(parsed.searchParams.get("resourceType"), "Tenant");
    assert.equal(
      parsed.searchParams.get("from"),
      "2026-12-01T00:00:00.000Z",
    );
    assert.equal(parsed.searchParams.get("to"), "2026-12-30T23:59:59.000Z");
    assert.equal(parsed.searchParams.get("page"), "2");
    assert.equal(parsed.searchParams.get("pageSize"), "100");
  });

  test("fetchPlatformAuditEvents calls GET /api/v1/platform/audit-events with credentials: include and surfaces structured API errors", async () => {
    const originalFetch = globalThis.fetch;
    const calls = [];
    try {
      globalThis.fetch = async (url, init) => {
        calls.push({ url: String(url), init });
        return new Response(
          JSON.stringify({
            items: [
              {
                id: "00000000-0000-4000-8000-00000000a001",
                tenantId: "00000000-0000-4000-8000-000000000101",
                organizationId: "00000000-0000-4000-8000-000000000201",
                actorDomain: "CUSTOMER",
                actorUserId: "00000000-0000-4000-8000-000000000301",
                actorPlatformOperatorId: null,
                systemActorKey: null,
                action: "ALERT_RESOLVED",
                resourceType: "Alert",
                resourceId: "00000000-0000-4000-8000-000000000401",
                outcome: "SUCCESS",
                reason: null,
                correlationId: "corr-demo-13-001",
                metadata: {
                  alertSeverity: "CRITICAL",
                  note: "[MASKED]",
                  email: "[MASKED]",
                },
                occurredAt: "2026-12-30T05:00:00.000Z",
              },
            ],
            total: 1,
            page: 1,
            pageSize: 20,
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        );
      };

      const result = await api.fetchPlatformAuditEvents({
        actorDomain: "CUSTOMER",
        outcome: "SUCCESS",
        page: 1,
        pageSize: 20,
      });

      assert.equal(calls.length, 1);
      assert.match(
        calls[0].url,
        /\/api\/v1\/platform\/audit-events\?actorDomain=CUSTOMER&outcome=SUCCESS&page=1&pageSize=20$/,
      );
      assert.equal(calls[0].init.method, "GET");
      assert.equal(calls[0].init.credentials, "include");
      assert.equal(result.total, 1);
      assert.equal(result.items[0].metadata.note, "[MASKED]");
      assert.equal(result.items[0].metadata.email, "[MASKED]");

      // Verify 403 SCOPE_DENIED structured error parsing
      globalThis.fetch = async () =>
        new Response(
          JSON.stringify({
            error: {
              code: "SCOPE_DENIED",
              message:
                "Requested tenantId is outside platform operator tenant scope.",
              traceId: "trace-403-scope",
            },
          }),
          {
            status: 403,
            headers: { "Content-Type": "application/json" },
          },
        );

      await assert.rejects(
        () =>
          api.fetchPlatformAuditEvents({
            tenantId: "00000000-0000-4000-8000-000000000999",
          }),
        (err) => {
          assert.equal(err.status, 403);
          assert.equal(err.code, "SCOPE_DENIED");
          assert.equal(err.traceId, "trace-403-scope");
          return true;
        },
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("renders initial loading state by default for authorized PLATFORM_SUPER_ADMIN and OPERATIONS_AGENT", () => {
    assert.equal(
      isPlatformAuditOversightAllowed(buildPlatformActor()),
      true,
    );
    assert.equal(
      isPlatformAuditOversightAllowed(
        buildPlatformActor({
          role: "OPERATIONS_AGENT",
          permissionCodes: ["VIEW"],
        }),
      ),
      true,
    );

    const html = renderToStaticMarkup(
      React.createElement(PlatformAuditOversightPanel, {
        actor: buildPlatformActor({
          role: "OPERATIONS_AGENT",
          permissionCodes: ["VIEW"],
        }),
        onSessionInvalidated: () => {},
      }),
    );

    assert.match(html, /data-testid="platform-audit-oversight"/);
    assert.match(html, /data-testid="platform-audit-filter-form"/);
    assert.match(html, /data-testid="platform-audit-loading"/);
    assert.match(html, /GET \/api\/v1\/platform\/audit-events/);
  });

  test("renders populated audit table, pagination range, event inspector, and preserves [MASKED] metadata", () => {
    const sampleResponse = {
      items: [
        {
          id: "00000000-0000-4000-8000-00000000a101",
          tenantId: "00000000-0000-4000-8000-000000000101",
          organizationId: "00000000-0000-4000-8000-000000000201",
          actorDomain: "PLATFORM",
          actorUserId: null,
          actorPlatformOperatorId: "00000000-0000-4000-8000-000000000901",
          systemActorKey: null,
          action: "TENANT_LIFECYCLE_TRANSITIONED",
          resourceType: "Tenant",
          resourceId: "00000000-0000-4000-8000-000000000101",
          outcome: "SUCCESS",
          reason: "Verified operational compliance check",
          correlationId: "corr-audit-oversight-101",
          metadata: {
            previousState: "PROVISIONING",
            targetState: "ACTIVE",
            email: "[MASKED]",
            note: "[MASKED]",
          },
          occurredAt: "2026-12-30T04:15:00.000Z",
        },
      ],
      total: 45,
      page: 2,
      pageSize: 20,
    };

    const html = renderToStaticMarkup(
      React.createElement(PlatformAuditOversightPanel, {
        actor: buildPlatformActor(),
        onSessionInvalidated: () => {},
        initialLoading: false,
        initialResponse: sampleResponse,
        initialTenants: [
          {
            id: "00000000-0000-4000-8000-000000000101",
            code: "KFS-048",
            displayName: "Kestrel Freight Systems",
            lifecycleState: "ACTIVE",
            createdAt: "2026-12-20T00:00:00.000Z",
          },
        ],
      }),
    );

    assert.match(html, /data-testid="platform-audit-table"/);
    assert.match(html, /TENANT_LIFECYCLE_TRANSITIONED/);
    assert.match(html, /KFS-048 · Kestrel Freight Systems/);
    assert.match(html, /Showing 21–21 of 45 audit events/);
    assert.match(html, /Page <strong>2<\/strong> of <strong>3<\/strong>/);
    assert.match(html, /data-testid="platform-audit-inspector"/);
    assert.match(html, /\[MASKED\]/);
  });

  test("restricts TENANT-scoped OPERATIONS_AGENT tenant selector to assigned tenantScopeIds without arbitrary UUID input", () => {
    const scopedTenantId = "00000000-0000-4000-8000-000000000555";
    const html = renderToStaticMarkup(
      React.createElement(PlatformAuditOversightPanel, {
        actor: buildPlatformActor({
          role: "OPERATIONS_AGENT",
          scopeType: "TENANT",
          tenantScopeIds: [scopedTenantId],
          permissionCodes: ["VIEW"],
        }),
        onSessionInvalidated: () => {},
        initialLoading: false,
        initialResponse: { items: [], total: 0, page: 1, pageSize: 20 },
      }),
    );

    assert.match(html, /Tenant Scope \(1\)/);
    assert.match(html, /All assigned tenants \(1\)/);
    assert.match(html, new RegExp(scopedTenantId));
    assert.doesNotMatch(html, /Custom tenant UUID/);
    assert.match(html, /data-testid="platform-audit-empty"/);
  });

  test("denies SUPPORT_AGENT, missing VIEW permission, and non-PLATFORM actors with explicit forbidden state", () => {
    const supportActor = buildPlatformActor({
      role: "SUPPORT_AGENT",
      permissionCodes: ["VIEW"],
    });
    const missingViewActor = buildPlatformActor({
      role: "OPERATIONS_AGENT",
      permissionCodes: ["UPDATE"],
    });
    const customerLikeActor = buildPlatformActor({
      domain: "CUSTOMER",
    });

    assert.equal(isPlatformAuditOversightAllowed(supportActor), false);
    assert.equal(isPlatformAuditOversightAllowed(missingViewActor), false);
    assert.equal(isPlatformAuditOversightAllowed(customerLikeActor), false);

    for (const actor of [supportActor, missingViewActor]) {
      const html = renderToStaticMarkup(
        React.createElement(PlatformAuditOversightPanel, {
          actor,
          onSessionInvalidated: () => {},
        }),
      );
      assert.match(html, /data-testid="platform-audit-forbidden"/);
      assert.doesNotMatch(html, /data-testid="platform-audit-table"/);
    }
  });

  test("renders API error state with Retry button and server forbidden banner when backend rejects request", () => {
    const errorHtml = renderToStaticMarkup(
      React.createElement(PlatformAuditOversightPanel, {
        actor: buildPlatformActor(),
        onSessionInvalidated: () => {},
        initialLoading: false,
        initialError: {
          status: 503,
          code: "SERVICE_UNAVAILABLE",
          message: "Audit query temporarily unavailable.",
          traceId: "trace-503-audit",
        },
      }),
    );

    assert.match(errorHtml, /data-testid="platform-audit-error"/);
    assert.match(errorHtml, /SERVICE_UNAVAILABLE/);
    assert.match(errorHtml, /HTTP 503/);
    assert.match(errorHtml, /data-testid="platform-audit-retry"/);

    const forbiddenFilterHtml = renderToStaticMarkup(
      React.createElement(PlatformAuditOversightPanel, {
        actor: buildPlatformActor({
          role: "OPERATIONS_AGENT",
          scopeType: "TENANT",
          tenantScopeIds: ["00000000-0000-4000-8000-000000000555"],
          permissionCodes: ["VIEW"],
        }),
        onSessionInvalidated: () => {},
        initialLoading: false,
        initialError: {
          status: 403,
          code: "SCOPE_DENIED",
          message:
            "Requested tenantId is outside platform operator tenant scope.",
        },
      }),
    );

    assert.match(forbiddenFilterHtml, /data-testid="platform-audit-forbidden"/);
    assert.match(forbiddenFilterHtml, /SCOPE_DENIED/);
    assert.match(
      forbiddenFilterHtml,
      /data-testid="platform-audit-reset-after-forbidden"/,
    );
  });
});
