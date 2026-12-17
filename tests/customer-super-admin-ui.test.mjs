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
    role: "SUPER_ADMIN",
    permissionCodes: ["VIEW", "CREATE", "UPDATE", "DELETE", "ADMINISTER", "EXPORT"],
    organizationUnitScopeIds: [],
    teamScopeIds: [],
    mfaVerified: true,
    tenantLifecycleState: "ACTIVE",
    ...overrides,
  };
}

describe("Customer Super Admin UI component tests (real TSX via Vite SSR)", () => {
  let viteServer;
  let CustomerInvitationsPanel;
  let AuthenticatedViews;
  let deriveCustomerNavigation;
  let isSectionVisibleForActor;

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

    const invitationsMod = await viteServer.ssrLoadModule(
      "/src/components/CustomerInvitationsPanel.tsx",
    );
    const viewsMod = await viteServer.ssrLoadModule(
      "/src/components/AuthenticatedViews.tsx",
    );
    const navMod = await viteServer.ssrLoadModule("/src/navigation.ts");

    CustomerInvitationsPanel = invitationsMod.CustomerInvitationsPanel;
    AuthenticatedViews = viewsMod.AuthenticatedViews;
    deriveCustomerNavigation = navMod.deriveCustomerNavigation;
    isSectionVisibleForActor = navMod.isSectionVisibleForActor;
  });

  after(async () => {
    if (viteServer) {
      await viteServer.close();
    }
  });

<<<<<<< HEAD
  test("SUPER_ADMIN sees gated invitation form with ADMIN, TEAM_LEADER, MEMBER options, no fullName PII, and truthful Outbox notice", () => {
=======
  test("SUPER_ADMIN sees invitation form with ADMIN, TEAM_LEADER, MEMBER options and truthful Outbox notice", () => {
>>>>>>> 2df859f961a4c1bdd5cdd61e48cc399b75a94856
    const html = renderToStaticMarkup(
      React.createElement(CustomerInvitationsPanel, { actor: buildActor() }),
    );
    assert.match(html, /data-testid="invitations-status-pill"/);
<<<<<<< HEAD
    assert.match(html, /Gated · Email Delivery Pending/);
    assert.match(html, /data-testid="invitations-outbox-notice"/);
    assert.match(html, /data-testid="customer-invitation-form"/);
    assert.match(html, /Email Delivery Pending/);
    assert.match(html, /value="ADMIN"/);
    assert.match(html, /value="TEAM_LEADER"/);
    assert.match(html, /value="MEMBER"/);
    assert.doesNotMatch(html, /invite-name-input/);
=======
    assert.match(html, /Preview · Outbox Delivery Pending/);
    assert.match(html, /data-testid="invitations-outbox-notice"/);
    assert.match(html, /data-testid="customer-invitation-form"/);
    assert.match(html, /value="ADMIN"/);
    assert.match(html, /value="TEAM_LEADER"/);
    assert.match(html, /value="MEMBER"/);
>>>>>>> 2df859f961a4c1bdd5cdd61e48cc399b75a94856
    assert.doesNotMatch(html, /type="password"/i);
    assert.doesNotMatch(html, /invitationToken/i);
  });

<<<<<<< HEAD
  test("ADMIN role ceiling restricts target role options and filters OU/Team scope to actor.organizationUnitScopeIds", () => {
=======
  test("ADMIN role ceiling restricts target role options to TEAM_LEADER and MEMBER only", () => {
>>>>>>> 2df859f961a4c1bdd5cdd61e48cc399b75a94856
    const html = renderToStaticMarkup(
      React.createElement(CustomerInvitationsPanel, {
        actor: buildActor({
          role: "ADMIN",
          permissionCodes: ["VIEW", "CREATE", "ADMINISTER"],
<<<<<<< HEAD
          organizationUnitScopeIds: ["ou-1"],
        }),
        organizationUnits: [
          { id: "ou-1", organizationId: "org-1", parentId: null, name: "Colombo Branch", code: "CMB" },
          { id: "ou-2", organizationId: "org-1", parentId: null, name: "Kandy Branch", code: "KDY" },
        ],
        teams: [
          { id: "team-1", organizationId: "org-1", organizationUnitId: "ou-1", name: "Colombo Ops" },
          { id: "team-2", organizationId: "org-1", organizationUnitId: "ou-2", name: "Kandy Ops" },
        ],
      }),
    );
    assert.match(html, /data-testid="customer-invitation-form"/);
    assert.match(html, /data-testid="invite-ou-select"/);
    assert.match(html, /data-testid="invite-team-select"/);
    assert.match(html, /Colombo Branch/);
    assert.doesNotMatch(html, /Kandy Branch/);
    assert.match(html, /Colombo Ops/);
    assert.doesNotMatch(html, /Kandy Ops/);
=======
        }),
      }),
    );
    assert.match(html, /data-testid="customer-invitation-form"/);
>>>>>>> 2df859f961a4c1bdd5cdd61e48cc399b75a94856
    assert.doesNotMatch(html, /value="ADMIN"/);
    assert.doesNotMatch(html, /value="SUPER_ADMIN"/);
    assert.match(html, /value="TEAM_LEADER"/);
    assert.match(html, /value="MEMBER"/);
  });

  test("D-033 SUSPENDED tenant hides invitation form and renders suspended notice", () => {
    const html = renderToStaticMarkup(
      React.createElement(CustomerInvitationsPanel, {
        actor: buildActor({ tenantLifecycleState: "SUSPENDED" }),
      }),
    );
    assert.match(html, /data-testid="invitations-d033-notice"/);
    assert.match(html, /D-033 Suspended Tenant/);
    assert.doesNotMatch(html, /data-testid="customer-invitation-form"/);
  });

  test("MEMBER without ADMINISTER sees read-only notice and no invitation form", () => {
    const html = renderToStaticMarkup(
      React.createElement(CustomerInvitationsPanel, {
        actor: buildActor({
          role: "MEMBER",
          permissionCodes: ["VIEW"],
        }),
      }),
    );
    assert.match(html, /Read-Only Access/);
    assert.doesNotMatch(html, /data-testid="customer-invitation-form"/);
  });

  test("AuthenticatedViews mounts CustomerInvitationsPanel in organization section and shows D-033 banner when suspended", () => {
    const actor = buildActor({ tenantLifecycleState: "SUSPENDED" });
    const session = {
      actor,
      sessionExpiresAt: "2027-01-02T00:00:00.000Z",
    };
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
    const html = renderToStaticMarkup(
      React.createElement(AuthenticatedViews, {
        activeSection: "organization",
        session,
        visibleNavItems: deriveCustomerNavigation(actor),
        health,
        isHealthRefreshing: false,
        onRefreshHealth: () => {},
        onSelectSection: () => {},
      }),
    );
    assert.match(html, /data-testid="d033-suspended-banner"/);
    assert.match(html, /data-testid="customer-invitations-panel"/);
    assert.match(html, /data-testid="invitations-d033-notice"/);
    assert.doesNotMatch(html, /data-testid="customer-invitation-form"/);
  });

  test("Customer navigation RBAC shows organization only to SUPER_ADMIN or ADMINISTER", () => {
    assert.equal(isSectionVisibleForActor("organization", buildActor({ role: "SUPER_ADMIN", permissionCodes: ["VIEW"] })), true);
    assert.equal(isSectionVisibleForActor("organization", buildActor({ role: "ADMIN", permissionCodes: ["VIEW", "ADMINISTER"] })), true);
    assert.equal(isSectionVisibleForActor("organization", buildActor({ role: "ADMIN", permissionCodes: ["VIEW"] })), false);
    assert.equal(isSectionVisibleForActor("organization", buildActor({ role: "TEAM_LEADER", permissionCodes: ["VIEW"] })), false);
    assert.equal(isSectionVisibleForActor("organization", buildActor({ role: "MEMBER", permissionCodes: ["VIEW"] })), false);
  });
});
