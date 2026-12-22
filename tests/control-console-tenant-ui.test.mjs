import assert from "node:assert/strict";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const repoRoot = process.cwd();
const controlConsoleRoot = path.join(repoRoot, "apps", "control-console");

function buildPlatformActor(overrides = {}) {
  return {
    actorId: "00000000-0000-4000-8000-000000000901",
    actorDomain: "PLATFORM",
    fullName: "Platform Super Admin",
    role: "PLATFORM_SUPER_ADMIN",
    scopeType: "GLOBAL",
    tenantScopeIds: [],
    permissionCodes: ["VIEW", "CREATE", "UPDATE", "DELETE", "ADMINISTER", "EXPORT"],
    mfaVerified: true,
    ...overrides,
  };
}

describe("Control Console TenantManagementPanel SSR tests", () => {
  let viteServer;
  let TenantManagementPanel;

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

    const mod = await viteServer.ssrLoadModule(
      "/src/components/TenantManagementPanel.tsx",
    );
    TenantManagementPanel = mod.TenantManagementPanel;
  });

  after(async () => {
    if (viteServer) {
      await viteServer.close();
    }
  });

  test("PLATFORM_SUPER_ADMIN sees live tenant directory and create-tenant modal when open", () => {
    const html = renderToStaticMarkup(
      React.createElement(TenantManagementPanel, {
        actor: buildPlatformActor(),
        createOpen: true,
        onCloseCreate: () => {},
        onSessionInvalidated: () => {},
      }),
    );
    assert.match(html, /data-testid="platform-tenant-directory"/);
    assert.match(html, /data-testid="tenants-live-badge"/);
    assert.match(html, /data-testid="create-tenant-modal"/);
    assert.match(html, /data-testid="create-tenant-code"/);
    assert.match(html, /data-testid="create-tenant-admin-email"/);
    assert.match(html, /data-testid="create-tenant-submit"/);
    assert.doesNotMatch(html, /Form preview only/);
  });

  test("SUPPORT_AGENT does not get enabled create-tenant submit button", () => {
    const html = renderToStaticMarkup(
      React.createElement(TenantManagementPanel, {
        actor: buildPlatformActor({
          role: "SUPPORT_AGENT",
          scopeType: "SCOPED",
          permissionCodes: ["VIEW"],
        }),
        createOpen: true,
        onCloseCreate: () => {},
        onSessionInvalidated: () => {},
      }),
    );
    assert.match(html, /data-testid="platform-tenant-directory"/);
    assert.match(html, /disabled=""[^>]*data-testid="create-tenant-submit"|data-testid="create-tenant-submit"[^>]*disabled=""/);
  });
});
