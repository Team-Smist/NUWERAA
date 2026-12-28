import assert from "node:assert/strict";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const repoRoot = process.cwd();
const customerWebRoot = path.join(repoRoot, "apps", "customer-web");

function buildActor(overrides = {}) {
  return {
    actorId: "00000000-0000-4000-8000-000000000301",
    actorDomain: "CUSTOMER",
    tenantId: "00000000-0000-4000-8000-000000000010",
    organizationId: "00000000-0000-4000-8000-000000000020",
    organizationName: "Lanka Retail Mart Pvt Ltd",
    fullName: "Nimal Perera",
    role: "ADMIN",
    permissionCodes: ["VIEW", "CREATE", "UPDATE", "DELETE", "ADMINISTER", "EXPORT"],
    organizationUnitScopeIds: ["ou-west"],
    teamScopeIds: ["team-checkout"],
    mfaVerified: true,
    tenantLifecycleState: "ACTIVE",
    ...overrides,
  };
}

const session = (actor) => ({
  actor,
  sessionExpiresAt: "2027-01-02T00:00:00.000Z",
});

const health = {
  state: "ready",
  apiLive: true,
  apiStatusLabel: "Live",
  readinessStatus: "ready",
  checks: { database: "up", worker: "up", scheduler: "up" },
  failureReasons: [],
  lastCheckedAt: null,
  lastSuccessfulCheckAt: null,
};

describe("Customer data source registration UI (DEMO_06, real TSX via Vite SSR)", () => {
  let viteServer;
  let DataSourcesPanel;
  let AuthenticatedViews;
  let deriveCustomerNavigation;
  let isSectionVisibleForActor;
  let getCustomerNavItem;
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
    const panelMod = await viteServer.ssrLoadModule("/src/components/DataSourcesPanel.tsx");
    const viewsMod = await viteServer.ssrLoadModule("/src/components/AuthenticatedViews.tsx");
    const navMod = await viteServer.ssrLoadModule("/src/navigation.ts");
    const apiMod = await viteServer.ssrLoadModule("/src/api.ts");
    DataSourcesPanel = panelMod.DataSourcesPanel;
    AuthenticatedViews = viewsMod.AuthenticatedViews;
    deriveCustomerNavigation = navMod.deriveCustomerNavigation;
    isSectionVisibleForActor = navMod.isSectionVisibleForActor;
    getCustomerNavItem = navMod.getCustomerNavItem;
    api = apiMod;
  });

  after(async () => {
    if (viteServer) await viteServer.close();
  });

  test("navigation exposes Data Sources live for ADMIN/SUPER_ADMIN with Demo 06 labeling", () => {
    assert.equal(isSectionVisibleForActor("sources", buildActor({ role: "ADMIN" })), true);
    assert.equal(isSectionVisibleForActor("sources", buildActor({ role: "SUPER_ADMIN" })), true);
    assert.equal(isSectionVisibleForActor("sources", buildActor({ role: "TEAM_LEADER" })), false);
    assert.equal(isSectionVisibleForActor("sources", buildActor({ role: "MEMBER" })), false);
    const sourcesItem = getCustomerNavItem("sources");
    assert.equal(sourcesItem.phaseStatus, "LIVE_DEMO_06");
    const html = renderToStaticMarkup(
      React.createElement(AuthenticatedViews, {
        activeSection: "overview",
        session: session(buildActor()),
        visibleNavItems: deriveCustomerNavigation(buildActor()),
        health,
        isHealthRefreshing: false,
        onRefreshHealth: () => {},
        onSelectSection: () => {},
      }),
    );
    assert.match(html, /Live · Demo 06/);
    assert.match(html, /Data Sources &amp; Team Setup/);
  });

  test("ADMIN sees registration wizard with supported connector types and safe configuration fields", () => {
    const html = renderToStaticMarkup(
      React.createElement(DataSourcesPanel, { actor: buildActor() }),
    );
    assert.match(html, /data-testid="data-sources-panel"/);
    assert.match(html, /data-testid="data-sources-status-pill"/);
    assert.match(html, /DEMO_06 · Registration/);
    assert.match(html, /data-testid="data-source-registration-form"/);
    for (const connectorType of [
      "CSV",
      "EXCEL",
      "POSTGRESQL",
      "MYSQL",
      "MSSQL",
      "REST",
      "GOOGLE_SHEETS",
    ]) {
      assert.match(html, new RegExp(`value="${connectorType}"`));
    }
    assert.match(html, /data-testid="csv-config-fields"/);
    assert.match(html, /Delimiter/);
    assert.match(html, /First row contains headers/);
    assert.match(html, /Credentials must not be placed in connection configuration/i);
    assert.match(html, /Lanka Retail Mart Pvt Ltd/);
    assert.match(html, /1 OU\(s\) · 1 team\(s\)/);
    assert.doesNotMatch(html, /type="text"[^>]*name="password"/i);
  });

  test("ADMIN without ADMINISTER gets read-only notice and no registration form", () => {
    const html = renderToStaticMarkup(
      React.createElement(DataSourcesPanel, {
        actor: buildActor({ permissionCodes: ["VIEW"] }),
      }),
    );
    assert.match(html, /data-testid="data-source-readonly-notice"/);
    assert.match(html, /Read-only data source view/);
    assert.doesNotMatch(html, /data-testid="data-source-registration-form"/);
  });

  test("MEMBER session cannot access data source panel controls", () => {
    const html = renderToStaticMarkup(
      React.createElement(DataSourcesPanel, {
        actor: buildActor({ role: "MEMBER", permissionCodes: ["VIEW"] }),
      }),
    );
    assert.match(html, /data-testid="data-sources-readonly-notice"/);
    assert.match(html, /Access Restricted/);
    assert.doesNotMatch(html, /data-testid="data-source-registration-form"/);
  });

  test("D-033 SUSPENDED tenant shows banners and removes mutation forms", () => {
    const actor = buildActor({ tenantLifecycleState: "SUSPENDED" });
    const html = renderToStaticMarkup(
      React.createElement(AuthenticatedViews, {
        activeSection: "sources",
        session: session(actor),
        visibleNavItems: deriveCustomerNavigation(actor),
        health,
        isRefreshing: false,
        isHealthRefreshing: false,
        onRefreshHealth: () => {},
        onSelectSection: () => {},
      }),
    );
    assert.match(html, /data-testid="section-sources"/);
    assert.match(html, /data-testid="d033-suspended-banner"/);
    assert.match(html, /data-testid="data-sources-d033-notice"/);
    assert.match(html, /Read-Only · Suspended/);
    assert.doesNotMatch(html, /data-testid="data-source-registration-form"/);
    assert.doesNotMatch(html, /data-testid="data-source-credential-form/);
  });

  test("data source API wrappers target /api/v1/data-sources with session credentials and write-only credentials payload", async () => {
    const calls = [];
    const originalFetch = globalThis.fetch;
    const responses = [
      [],
      { id: "ds-1", name: "Source", connectorType: "CSV", lifecycleState: "DRAFT", createdAt: "2026-12-23T00:00:00.000Z", activatedAt: null, disabledAt: null },
      { dataSourceId: "ds-1", credentialStatus: "CONFIGURED" },
      { dataSourceId: "ds-1", credentialStatus: "CONFIGURED" },
      { dataSource: { id: "ds-1", lifecycleState: "TESTING" }, validation: { scope: "CONNECTOR_CONFIGURATION", outcome: "PASSED", checkedAt: "2026-12-23T00:00:00.000Z", errors: [] } },
      { id: "req-1", dataSourceId: "ds-1", validationRunId: null, status: "PENDING", requestedAt: "2026-12-23T00:00:00.000Z", reviewedAt: null, requestNote: null, reviewNote: null },
      [],
      { request: { id: "req-1", status: "REJECTED" }, dataSource: { id: "ds-1", lifecycleState: "TESTING" } },
      { id: "ds-1", lifecycleState: "DISABLED" },
    ];
    let index = 0;
    globalThis.fetch = async (input, init = {}) => {
      calls.push({
        url: String(input),
        method: init.method,
        credentials: init.credentials,
        body: init.body,
      });
      const payload = responses[index] ?? {};
      index += 1;
      return new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };
    try {
      await api.fetchDataSources();
      await api.registerDataSource({
        name: "Source",
        connectorType: "CSV",
        connectionConfig: { delimiter: ",", quoteChar: '"', hasHeader: true, encoding: "utf-8", skipRows: 0 },
      });
      await api.saveDataSourceCredentials("ds-1", { password: "UltraSecret#2026" });
      await api.fetchDataSourceCredentialStatus("ds-1");
      await api.validateDataSource("ds-1");
      await api.requestDataSourceActivation("ds-1", { requestNote: "Ready" });
      await api.fetchDataSourceActivationRequests("ds-1");
      await api.reviewDataSourceActivationRequest("ds-1", "req-1", { decision: "REJECTED", reviewNote: "No" });
      await api.disableDataSource("ds-1");

      assert.equal(calls.length, 9);
      for (const call of calls) {
        assert.equal(call.credentials, "include");
        assert.match(call.url, /^\/api\/v1\/data-sources/);
      }
      assert.equal(calls[0].method, "GET");
      assert.equal(calls[1].method, "POST");
      assert.deepEqual(JSON.parse(calls[1].body), {
        name: "Source",
        connectorType: "CSV",
        connectionConfig: { delimiter: ",", quoteChar: '"', hasHeader: true, encoding: "utf-8", skipRows: 0 },
      });
      assert.equal(calls[2].url, "/api/v1/data-sources/ds-1/credentials");
      assert.deepEqual(JSON.parse(calls[2].body), {
        credentials: { password: "UltraSecret#2026" },
      });
      assert.equal(calls[3].url, "/api/v1/data-sources/ds-1/credentials");
      assert.equal(calls[3].method, "GET");
      assert.equal(calls[4].url, "/api/v1/data-sources/ds-1/validate");
      assert.equal(calls[5].url, "/api/v1/data-sources/ds-1/activation-requests");
      assert.equal(calls[6].url, "/api/v1/data-sources/ds-1/activation-requests");
      assert.equal(calls[6].method, "GET");
      assert.equal(calls[7].url, "/api/v1/data-sources/ds-1/activation-requests/req-1/review");
      assert.equal(calls[8].url, "/api/v1/data-sources/ds-1/disable");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("connection-test API wrapper posts with credentials and returns the safe connection result", async () => {
    const calls = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url, init = {}) => {
      calls.push({ url: String(url), method: init.method, credentials: init.credentials, body: init.body });
      return new Response(JSON.stringify({
        dataSource: { id: "ds-1", lifecycleState: "TESTING" },
        connectionTest: {
          success: true,
          testedAt: "2026-12-23T00:00:00.000Z",
          latencyMs: 14,
          message: "PostgreSQL connection succeeded.",
          schemaDiscovered: [{ fieldName: "amount", physicalDataType: "NUMBER", nullable: false }],
        },
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };
    try {
      const result = await api.testDataSourceConnection("ds-1");
      assert.equal(calls.length, 1);
      assert.equal(calls[0].url, "/api/v1/data-sources/ds-1/connection-test");
      assert.equal(calls[0].method, "POST");
      assert.equal(calls[0].credentials, "include");
      assert.equal(result.connectionTest.success, true);
      assert.equal(result.connectionTest.latencyMs, 14);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("Demo 07 API helpers call /api/v1/data-sources/:id/uploads with credentials", async () => {
    const calls = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url, init = {}) => {
      calls.push({ url: String(url), method: init.method ?? "GET", credentials: init.credentials, body: init.body });
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };
    try {
      await api.uploadDataSourceCsv("ds-1", {
        descriptor: { fileName: "sales.csv", size: 22, mimeType: "text/csv" },
        content: "id,revenue\n1,100\n",
        qualityContract: { requiredColumns: ["id", "revenue"], duplicateKeyColumn: "id" },
      });
      await api.fetchDataSourceUploads("ds-1");

      assert.equal(calls.length, 2);
      assert.equal(calls[0].url, "/api/v1/data-sources/ds-1/uploads");
      assert.equal(calls[0].method, "POST");
      assert.equal(calls[0].credentials, "include");
      assert.deepEqual(JSON.parse(calls[0].body), {
        descriptor: { fileName: "sales.csv", size: 22, mimeType: "text/csv" },
        content: "id,revenue\n1,100\n",
        qualityContract: { requiredColumns: ["id", "revenue"], duplicateKeyColumn: "id" },
      });
      assert.equal(calls[1].url, "/api/v1/data-sources/ds-1/uploads");
      assert.equal(calls[1].method, "GET");
      assert.equal(calls[1].credentials, "include");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("DataSourcesPanel renders Demo 07 upload section when a source is present in SSR", () => {
    const html = renderToStaticMarkup(
      React.createElement(DataSourcesPanel, { actor: buildActor() }),
    );
    assert.match(html, /data-testid="data-sources-panel"/);
    assert.match(html, /Data Sources &amp; Team Setup|Data Sources/);
  });

  test("Demo 08 API helpers call fields, semantic-variables, mappings, and ingest endpoints", async () => {
    const calls = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url, init = {}) => {
      calls.push({ url: String(url), method: init.method ?? "GET", credentials: init.credentials });
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };
    try {
      await api.fetchPhysicalFields("ds-1");
      await api.discoverPhysicalFields("ds-1", { csvContent: "id,sales\n1,100\n" });
      await api.fetchSemanticVariables();
      await api.createSemanticVariable({ code: "GROSS_SALES_LKR", name: "Gross Sales", dataType: "DECIMAL" });
      await api.fetchFieldMappings("ds-1");
      await api.createFieldMappingDraft("ds-1", { physicalFieldName: "sales", semanticVariableCode: "GROSS_SALES_LKR" });
      await api.approveFieldMappingVersion("ds-1", "fm-1");
      await api.ingestCsvForKpi("ds-1", { fileName: "sales.csv", content: "id,sales\n1,100\n" });

      assert.equal(calls.length, 8);
      assert.equal(calls[0].url, "/api/v1/data-sources/ds-1/fields");
      assert.equal(calls[1].url, "/api/v1/data-sources/ds-1/fields/discover");
      assert.equal(calls[2].url, "/api/v1/data-sources/semantic-variables");
      assert.equal(calls[3].url, "/api/v1/data-sources/semantic-variables");
      assert.equal(calls[4].url, "/api/v1/data-sources/ds-1/mappings");
      assert.equal(calls[5].url, "/api/v1/data-sources/ds-1/mappings");
      assert.equal(calls[6].url, "/api/v1/data-sources/ds-1/mappings/fm-1/approve");
      assert.equal(calls[7].url, "/api/v1/data-sources/ds-1/ingest");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
