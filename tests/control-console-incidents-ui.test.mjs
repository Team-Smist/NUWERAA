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
    domain: "PLATFORM",
    actorId: "00000000-0000-4000-8000-000000000901",
    role: "PLATFORM_SUPER_ADMIN",
    scopeType: "PLATFORM",
    tenantScopeIds: [],
    permissionCodes: ["VIEW", "CREATE", "UPDATE", "DELETE", "ADMINISTER", "EXPORT"],
    sessionId: "00000000-0000-4000-8000-000000000902",
    mfaVerified: true,
    ...overrides,
  };
}

describe("Control Console PlatformIncidentsPanel SSR tests (Demo 14)", () => {
  let viteServer;
  let PlatformIncidentsPanel;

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
      "/src/components/PlatformIncidentsPanel.tsx",
    );
    PlatformIncidentsPanel = mod.PlatformIncidentsPanel;
  });

  after(async () => {
    if (viteServer) {
      await viteServer.close();
    }
  });

  test("OPERATIONS_AGENT sees persisted incident queue and create-incident form", () => {
    const html = renderToStaticMarkup(
      React.createElement(PlatformIncidentsPanel, {
        actor: buildPlatformActor({
          role: "OPERATIONS_AGENT",
          permissionCodes: ["VIEW", "UPDATE"],
        }),
        onSessionInvalidated: () => {},
      }),
    );
    assert.match(html, /data-testid="platform-incidents-surface"/);
    assert.match(html, /data-testid="incident-create-form"/);
    assert.match(html, /data-testid="incident-create-submit"/);
    assert.doesNotMatch(html, /Incident endpoints awaiting Phase B gate/);
  });

  test("SUPPORT_AGENT has read-only incident view without create form (D-034)", () => {
    const html = renderToStaticMarkup(
      React.createElement(PlatformIncidentsPanel, {
        actor: buildPlatformActor({
          role: "SUPPORT_AGENT",
          permissionCodes: ["VIEW"],
        }),
        onSessionInvalidated: () => {},
      }),
    );
    assert.match(html, /data-testid="platform-incidents-surface"/);
    assert.doesNotMatch(html, /data-testid="incident-create-form"/);
    assert.doesNotMatch(html, /data-testid="incident-create-submit"/);
  });
});
