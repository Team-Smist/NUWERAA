import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const repoRoot = process.cwd();
const controlConsoleRoot = path.join(repoRoot, "apps", "control-console");

async function withControlConsoleModule(modulePath, fn) {
  const vite = await createServer({
    root: controlConsoleRoot,
    configFile: path.join(controlConsoleRoot, "vite.config.ts"),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
    ssr: {
      external: ["@nuweraa/shared"],
    },
    optimizeDeps: { noDiscovery: true },
  });

  try {
    const mod = await vite.ssrLoadModule(modulePath);
    return await fn(mod);
  } finally {
    await vite.close();
  }
}

const sampleHealth = {
  state: "ready",
  statusLabel: "All dependencies ready",
  checkedAt: "2026-12-23T00:00:00.000Z",
  lastSuccessfulCheckAt: "2026-12-23T00:00:00.000Z",
  liveness: {
    status: "ok",
    service: "nuweraa-api",
    timestamp: "2026-12-23T00:00:00.000Z",
    uptimeSeconds: 12,
  },
  readiness: {
    status: "ready",
    service: "nuweraa-api",
    timestamp: "2026-12-23T00:00:00.000Z",
    dependencies: {
      database: { status: "up", latencyMs: 4 },
      worker: { status: "up", mode: "in_process", lastBeatAt: null },
    },
  },
  error: null,
};

test("Control Console PlatformAuthEntry renders loading, unauthenticated invitation-only entry, and unreachable states", async () => {
  await withControlConsoleModule("/src/App.tsx", async (mod) => {
    const loadingHtml = renderToStaticMarkup(
      React.createElement(mod.PlatformAuthEntry, {
        health: sampleHealth,
        isHealthRefreshing: false,
        sessionState: { status: "loading" },
        onRefreshHealth: () => {},
        onRefreshSession: async () => {},
      }),
    );
    assert.match(loadingHtml, /class="auth-loading"/);
    assert.match(loadingHtml, /Checking platform session/);

    const entryHtml = renderToStaticMarkup(
      React.createElement(mod.PlatformAuthEntry, {
        health: sampleHealth,
        isHealthRefreshing: false,
        sessionState: {
          status: "unauthenticated",
          error: {
            code: "AUTH_REQUIRED",
            message: "Authentication required.",
            status: 401,
          },
        },
        onRefreshHealth: () => {},
        onRefreshSession: async () => {},
      }),
    );
    assert.match(entryHtml, /class="auth-entry"/);
    assert.match(entryHtml, /INVITATION ONLY/);
    assert.match(entryHtml, /MFA REQUIRED/);
    assert.match(entryHtml, /Activate Invitation/);
    assert.doesNotMatch(entryHtml, />Sign Up</);
    assert.doesNotMatch(entryHtml, /PROTECTED WORKSPACES/);

    const unreachableHtml = renderToStaticMarkup(
      React.createElement(mod.PlatformAuthEntry, {
        health: sampleHealth,
        isHealthRefreshing: false,
        sessionState: {
          status: "unreachable",
          error: {
            code: "NETWORK_ERROR",
            message: "Unable to reach platform API.",
            status: 0,
          },
        },
        onRefreshHealth: () => {},
        onRefreshSession: async () => {},
      }),
    );
    assert.match(unreachableHtml, /Authentication service unavailable/);
    assert.match(unreachableHtml, /Retry connection/);
  });
});
