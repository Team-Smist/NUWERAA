import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, JSX } from "react";
import { PLATFORM_ROLES } from "@nuweraa/shared";
import {
  fetchRuntimeHealth,
  logoutPlatform,
  probePlatformSession,
  type ParsedApiError,
  type PlatformSessionProbeResult,
  type PlatformSessionView,
  type RuntimeHealthSnapshot,
} from "./api";
import { Icon } from "./components/Icons";
import { PlatformAuthPanel } from "./components/PlatformAuthPanel";
import { PlatformIncidentsPanel } from "./components/PlatformIncidentsPanel";
import { PlatformOperationsPanel } from "./components/PlatformOperationsPanel";
import { PlatformOperatorsPanel } from "./components/PlatformOperatorsPanel";
import {
  overallHealthBadgeMeta,
  RuntimeHealthPanel,
  TopbarHealthBadge,
} from "./components/RuntimeHealthPanel";
import {
  ALL_PLATFORM_NAV,
  derivePlatformNavigation,
  formatPlatformRoleLabel,
  getPlatformNavItem,
  type Section,
} from "./navigation";

type TenantStatus =
  | "ALL"
  | "PENDING"
  | "PROVISIONING"
  | "ACTIVE"
  | "SUSPENDED"
  | "DEACTIVATED";

type SessionProbeUiState =
  | { readonly status: "loading" }
  | PlatformSessionProbeResult;

const INITIAL_HEALTH_SNAPSHOT: RuntimeHealthSnapshot = {
  state: "loading",
  apiLive: false,
  apiStatusLabel: "Checking…",
  readinessStatus: "not_ready",
  checks: {
    database: "unknown",
    worker: "unknown",
    scheduler: "unknown",
  },
  failureReasons: [],
  lastCheckedAt: null,
  lastSuccessfulCheckAt: null,
};

const NAV_GROUPS = [
  "WORKSPACE",
  "MANAGEMENT",
  "GOVERNANCE",
  "OPERATIONS",
] as const;

export function App(): JSX.Element {
  const [active, setActive] = useState<Section>("overview");
  const [sessionState, setSessionState] = useState<SessionProbeUiState>({
    status: "loading",
  });
  const [health, setHealth] = useState<RuntimeHealthSnapshot>(
    INITIAL_HEALTH_SNAPSHOT,
  );
  const [isHealthRefreshing, setIsHealthRefreshing] = useState<boolean>(true);
  const [tenantStatus, setTenantStatus] = useState<TenantStatus>("ALL");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  const lastSuccessfulCheckRef = useRef<string | null>(null);

  const refreshHealth = useCallback(async (): Promise<void> => {
    setIsHealthRefreshing(true);
    try {
      const next = await fetchRuntimeHealth(lastSuccessfulCheckRef.current);
      if (next.state === "ready" && next.lastSuccessfulCheckAt) {
        lastSuccessfulCheckRef.current = next.lastSuccessfulCheckAt;
      }
      setHealth(next);
    } finally {
      setIsHealthRefreshing(false);
    }
  }, []);

  const refreshSession = useCallback(async (): Promise<void> => {
    setLogoutError(null);
    const probe = await probePlatformSession();
    setSessionState(probe);
  }, []);

  useEffect(() => {
    void refreshSession();
    void refreshHealth();
  }, [refreshSession, refreshHealth]);

  const authenticatedSession: PlatformSessionView | null =
    sessionState.status === "authenticated" ? sessionState.session : null;
  const actor = authenticatedSession?.actor ?? null;

  const visibleNavItems = useMemo(
    () => derivePlatformNavigation(actor),
    [actor],
  );

  const resolvedSection: Section = useMemo(() => {
    return visibleNavItems.some((item) => item.id === active)
      ? active
      : "overview";
  }, [visibleNavItems, active]);

  const current = getPlatformNavItem(resolvedSection);

  const filteredPlaceholder = useMemo(() => {
    const term = search.trim();
    if (term) {
      return `Search is ready for “${term}”. Tenant records will appear when the Phase B tenant-list API is connected.`;
    }
    if (tenantStatus !== "ALL") {
      return `The ${tenantStatus.toLowerCase()} filter is selected. Live filtering will be enabled with the Phase B tenant-list API.`;
    }
    return "Tenant records will appear here when the authorized Phase B tenant-list API is connected.";
  }, [search, tenantStatus]);

  function submitCreate(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setNotice(
      "Tenant creation is not submitted. Phase B tenant-provisioning API integration awaits handover gates.",
    );
  }

  function handleSessionInvalidated(err: ParsedApiError): void {
    setActive("overview");
    setMobileNavOpen(false);
    setSessionState({
      status: "unauthenticated",
      error: err,
    });
  }

  async function handleSignOut(): Promise<void> {
    setIsSigningOut(true);
    setLogoutError(null);
    try {
      await logoutPlatform();
      setActive("overview");
      setMobileNavOpen(false);
      await refreshSession();
    } catch (err: unknown) {
      setLogoutError(
        err instanceof Error
          ? err.message
          : "Unable to complete platform sign-out.",
      );
    } finally {
      setIsSigningOut(false);
    }
  }

  function handleTopbarHealthClick(): void {
    setActive("health");
    setMobileNavOpen(false);
    void refreshHealth();
  }

  const sidebarDotTone =
    health.state === "ready"
      ? "dot-ready"
      : health.state === "degraded"
        ? "dot-degraded"
        : health.state === "unavailable"
          ? "dot-unavailable"
          : "dot-pending";

  // Authentication is a dedicated public entry route. Keep the platform
  // identity flow outside the operator dashboard and its navigation shell.
  if (sessionState.status === "loading") {
    return <main className="auth-loading" role="status">Checking platform session…</main>;
  }

  if (sessionState.status !== "authenticated") {
    return (
      <main className="auth-entry">
        <aside className="auth-entry-aside">
          <div className="brand-lockup">
            <span className="brand-mark">N</span>
            <span className="brand-name">NUWERAA<small>PLATFORM CONTROL</small></span>
          </div>
          <div className="auth-aside-copy">
            <p className="eyebrow">SECURE PLATFORM ACCESS</p>
            <h1>Manage your platform with confidence.</h1>
            <p>Control Console access is reserved for invited Platform Operators. Every operator signs in with mandatory authenticator MFA.</p>
            <div className="auth-security-card"><Icon name="shield" /><span>Platform identities are isolated from customer accounts. Roles, scope and permissions are resolved by the platform API.</span></div>
          </div>
          <span className="auth-entry-footer">NUWERAA SMIST · CONTROL CONSOLE</span>
        </aside>
        <section className="auth-entry-content">
          <div className="auth-entry-card">
            <p className="eyebrow">INVITATION ONLY · MFA REQUIRED</p>
            <h2>Welcome back</h2>
            <p className="auth-entry-subtitle">Sign in to the NUWERAA Control Console</p>
            {sessionState.status === "unreachable" && <div className="api-error-banner" role="alert"><strong>Authentication service unavailable</strong><p>{sessionState.error.message}</p><button type="button" className="secondary-button" onClick={() => void refreshSession()}>Retry connection</button></div>}
            {sessionState.status !== "unreachable" && <PlatformAuthPanel initialSessionNotice={sessionState.status === "unauthenticated" ? sessionState.error : null} onAuthenticated={refreshSession} />}
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      {mobileNavOpen && (
        <button
          type="button"
          className="mobile-scrim"
          aria-label="Close navigation"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      <aside className={`sidebar ${mobileNavOpen ? "sidebar-open" : ""}`}>
        <div className="brand-lockup">
          <span className="brand-mark">N</span>
          <span className="brand-name">
            NUWERAA<small>PLATFORM CONTROL</small>
          </span>
          <button
            type="button"
            className="icon-button mobile-close"
            aria-label="Close navigation"
            onClick={() => setMobileNavOpen(false)}
          >
            <Icon name="close" />
          </button>
        </div>

        <div className="operator-card" data-testid="sidebar-operator-card">
          <div className="operator-avatar">
            {actor ? actor.role.slice(0, 2) : "PO"}
          </div>
          <div>
            <strong>
              {actor
                ? actor.fullName ?? formatPlatformRoleLabel(actor.role)
                : "Platform workspace"}
            </strong>
            <span>
              {actor
                ? `${formatPlatformRoleLabel(actor.role)} · ${actor.scopeType}`
                : sessionState.status === "loading"
                  ? "Checking session…"
                  : "Sign in required"}
            </span>
          </div>
          <span className={`status-dot ${sidebarDotTone}`} />
        </div>

        <nav className="side-nav" aria-label="Platform navigation">
          {NAV_GROUPS.map((group) => {
            const items = visibleNavItems.filter((item) => item.group === group);
            if (items.length === 0) return null;
            return (
              <div className="nav-group" key={group}>
                <p className="nav-heading">{group}</p>
                {items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`nav-link ${resolvedSection === item.id ? "nav-link-active" : ""}`}
                    onClick={() => {
                      setActive(item.id);
                      setMobileNavOpen(false);
                      setNotice("");
                    }}
                    data-testid={`nav-item-${item.id}`}
                  >
                    <Icon name={item.id} />
                    <span>{item.label}</span>
                    {resolvedSection === item.id && (
                      <span className="active-marker" />
                    )}
                  </button>
                ))}
              </div>
            );
          })}

          {!actor && sessionState.status !== "loading" && (
            <div className="nav-group">
              <p className="nav-heading">PROTECTED WORKSPACES</p>
              <div className="locked-nav-note" data-testid="locked-nav-notice">
                <Icon name="lock" />
                <span>
                  Tenants, subscriptions, organizations, audit and support unlock
                  after PlatformOperator MFA sign-in.
                </span>
              </div>
            </div>
          )}
        </nav>

        <div className="sidebar-footer">
          <div className="security-note">
            <Icon name="shield" />
            <span>
              Platform identities are isolated from customer accounts.
            </span>
          </div>
          <div className="build-label">
            <span>NUWERAA SMIST</span>
            <span>CONTROL CONSOLE · DEMO 01 LIVE HEALTH</span>
          </div>
        </div>
      </aside>

      <section className="main-panel">
        <header className="topbar">
          <button
            type="button"
            className="icon-button menu-toggle"
            aria-label="Open navigation"
            onClick={() => setMobileNavOpen(true)}
            data-testid="mobile-nav-toggle"
          >
            ☰
          </button>
          <div className="breadcrumb">
            <span>Control Console</span>
            <Icon name="chevron" />
            <strong>{current.label}</strong>
          </div>
          <div className="topbar-right">
            <TopbarHealthBadge
              health={health}
              isRefreshing={isHealthRefreshing}
              onClick={handleTopbarHealthClick}
            />
            <div className="topbar-divider" />
            {authenticatedSession ? (
              <div className="operator-session-actions">
                <span
                  className="operator-role-chip"
                  data-testid="topbar-session-status"
                >
                  {formatPlatformRoleLabel(authenticatedSession.actor.role)}
                </span>
                <button
                  type="button"
                  className="secondary-button topbar-logout-button"
                  onClick={() => void handleSignOut()}
                  disabled={isSigningOut}
                  data-testid="platform-logout-button"
                >
                  <Icon name="logout" />
                  <span>{isSigningOut ? "Signing out…" : "Sign out"}</span>
                </button>
              </div>
            ) : (
              <div className="user-chip" data-testid="topbar-session-status">
                <span className="user-avatar">OP</span>
                <span>
                  {sessionState.status === "loading"
                    ? "Checking session…"
                    : "Not signed in"}
                </span>
              </div>
            )}
          </div>
        </header>

        <div className="page-content">
          <div className="page-heading">
            <div>
              <p className="eyebrow">{current.eyebrow}</p>
              <h1>{current.title}</h1>
              <p className="page-description">{current.description}</p>
            </div>
            {resolvedSection === "tenants" &&
              actor?.role === "PLATFORM_SUPER_ADMIN" && (
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => {
                    setCreateOpen(true);
                    setNotice("");
                  }}
                >
                  <Icon name="plus" /> Create tenant
                </button>
              )}
          </div>

          {logoutError && (
            <div className="api-error-banner" role="alert">
              <div className="api-error-header">
                <Icon name="error" />
                <strong>Platform sign-out failed</strong>
              </div>
              <p>{logoutError}</p>
            </div>
          )}

          {notice && (
            <div className="inline-notice" role="status">
              {notice}
            </div>
          )}

          {resolvedSection === "overview" && (
            <Overview
              health={health}
              isHealthRefreshing={isHealthRefreshing}
              sessionState={sessionState}
              visibleNavItems={visibleNavItems}
              onNavigate={setActive}
              onRefreshHealth={() => void refreshHealth()}
              onRefreshSession={refreshSession}
            />
          )}

          {resolvedSection === "tenants" && actor && (
            <section className="surface tenant-surface">
              <div className="surface-toolbar">
                <div>
                  <h2>Tenant directory</h2>
                  <p>Lifecycle overview across authorized platform scope</p>
                </div>
                <span className="count-label">PHASE B API PENDING</span>
              </div>
              <div className="filter-row">
                <label className="search-field">
                  <Icon name="search" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search tenant name or reference"
                  />
                </label>
                <label className="select-wrap">
                  <span className="sr-only">Filter by lifecycle status</span>
                  <select
                    value={tenantStatus}
                    onChange={(event) =>
                      setTenantStatus(event.target.value as TenantStatus)
                    }
                  >
                    <option value="ALL">All lifecycle states</option>
                    <option value="PENDING">Pending</option>
                    <option value="PROVISIONING">Provisioning</option>
                    <option value="ACTIVE">Active</option>
                    <option value="SUSPENDED">Suspended</option>
                    <option value="DEACTIVATED">Deactivated</option>
                  </select>
                </label>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>TENANT</th>
                      <th>REFERENCE</th>
                      <th>LIFECYCLE</th>
                      <th>CREATED</th>
                      <th aria-label="Actions" />
                    </tr>
                  </thead>
                </table>
                <div className="empty-state">
                  <div className="empty-icon">
                    <Icon name="tenants" />
                  </div>
                  <h3>No tenant data available</h3>
                  <p>{filteredPlaceholder}</p>
                  <span>
                    Tenant list/lifecycle endpoints land in Phase B (Demo 04 &amp;
                    Demo 14) after handover gates close.
                  </span>
                </div>
              </div>
              <div className="surface-foot">
                <span>
                  Tenant lifecycle: PENDING → PROVISIONING → ACTIVE → SUSPENDED →
                  DEACTIVATED
                </span>
                <span>Authenticated role: {actor.role}</span>
              </div>
            </section>
          )}

          {resolvedSection === "subscriptions" && actor && (
            <SubscriptionPlaceholder />
          )}

          {resolvedSection === "organizations" && actor && (
            <Placeholder
              title="Organization records are not connected"
              description="The organization directory will use tenant-owned organization records and the server-resolved platform scope after Phase B APIs are wired. No organization data is fabricated in this UI."
            />
          )}

          {resolvedSection === "operators" && actor && (
            <PlatformOperatorsPanel
              actor={actor}
              onSessionInvalidated={handleSessionInvalidated}
            />
          )}

          {resolvedSection === "audit" && actor && (
            <Placeholder
              title="Audit events are not connected"
              description="Platform audit records will be displayed only after the shared AuditEvent read endpoint (Member 04 / Demo 13 & Demo 14) is connected."
            />
          )}

          {resolvedSection === "health" && (
            <div className="health-page-stack">
              <RuntimeHealthPanel
                health={health}
                isRefreshing={isHealthRefreshing}
                onRefresh={() => void refreshHealth()}
              />
              {actor && (
                <PlatformOperationsPanel
                  actor={actor}
                  onSessionInvalidated={handleSessionInvalidated}
                  onAfterAction={refreshHealth}
                />
              )}
              <PlatformIncidentsPanel
                actor={actor}
                onSessionInvalidated={handleSessionInvalidated}
              />
            </div>
          )}

          {resolvedSection === "support" && actor && (
            <Placeholder
              title="Support workflows are not connected"
              description="Support case search, ownership verification and recovery actions require the approved Phase B support API and platform permission checks."
            />
          )}
        </div>
      </section>

      {createOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setCreateOpen(false);
          }}
        >
          <section
            className="create-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-title"
          >
            <div className="panel-heading">
              <div>
                <p className="eyebrow">TENANT MANAGEMENT</p>
                <h2 id="create-title">Create tenant</h2>
                <p>Prepare a tenant onboarding request.</p>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Close create tenant panel"
                onClick={() => setCreateOpen(false)}
              >
                <Icon name="close" />
              </button>
            </div>
            <div className="form-contract-note">
              <Icon name="shield" />
              <span>
                Form preview only. Submission remains disabled until the Phase B
                tenant-provisioning API contract is connected.
              </span>
            </div>
            <form onSubmit={submitCreate}>
              <label className="form-field">
                Tenant name
                <input
                  name="tenantName"
                  placeholder="Enter tenant name"
                  required
                />
              </label>
              <label className="form-field">
                Unique tenant code
                <input
                  name="tenantCode"
                  placeholder="Enter unique tenant code"
                  required
                />
              </label>
              <label className="form-field">
                Tenant contact email
                <input
                  name="contactEmail"
                  type="email"
                  placeholder="contact@organization.com"
                  required
                />
              </label>
              <label className="form-field">
                Primary organization name
                <input
                  name="organizationName"
                  placeholder="Enter organization name"
                  required
                />
              </label>
              <div className="form-section-heading">
                Initial customer administrator
              </div>
              <label className="form-field">
                Customer Super Admin email
                <input
                  name="initialSuperAdminEmail"
                  type="email"
                  placeholder="admin@organization.com"
                  required
                />
                <small className="field-help">
                  A single-use invitation will be issued to this address. The
                  invitee completes password setup and MFA in the Customer Web
                  before privileged access is granted.
                </small>
              </label>
              <div className="form-section-heading">Initial subscription</div>
              <label className="form-field">
                Selected plan
                <select name="planId" defaultValue="" required disabled>
                  <option value="">
                    Configured plans will load from the approved API
                  </option>
                </select>
                <small className="field-help">
                  Plan options and feature limits are managed separately by an
                  authorized Platform Super Admin.
                </small>
              </label>
              <label className="form-field">
                Billing frequency
                <select name="billingFrequency" defaultValue="MONTHLY" disabled>
                  <option value="MONTHLY">Monthly</option>
                  <option value="ANNUAL">Annual</option>
                </select>
              </label>
              <label className="form-field">
                Initial lifecycle state
                <select name="lifecycle" defaultValue="PENDING" disabled>
                  <option value="PENDING">PENDING</option>
                </select>
              </label>
              <div className="form-contract-note secondary-contract-note">
                <Icon name="clock" />
                <span>
                  Invitation delivery, subscription creation and tenant
                  provisioning must be coordinated server-side. No invitation,
                  subscription or tenant record is created by this preview.
                </span>
              </div>
              <div className="form-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setCreateOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="primary-button" disabled>
                  Submit onboarding request
                </button>
              </div>
            </form>
            <p className="panel-footnote">
              No tenant, organization, customer account, invitation or
              subscription record will be created by this preview.
            </p>
          </section>
        </div>
      )}

      <footer className="mobile-footer">NUWERAA · PLATFORM CONTROL</footer>
    </main>
  );
}

function Overview({
  health,
  isHealthRefreshing,
  sessionState,
  visibleNavItems,
  onNavigate,
  onRefreshHealth,
  onRefreshSession,
}: {
  readonly health: RuntimeHealthSnapshot;
  readonly isHealthRefreshing: boolean;
  readonly sessionState: SessionProbeUiState;
  readonly visibleNavItems: readonly typeof ALL_PLATFORM_NAV[number][];
  readonly onNavigate: (section: Section) => void;
  readonly onRefreshHealth: () => void;
  readonly onRefreshSession: () => Promise<void>;
}): JSX.Element {
  const healthBadge = overallHealthBadgeMeta(health.state);
  const authenticatedSession =
    sessionState.status === "authenticated" ? sessionState.session : null;

  return (
    <>
      <div className="overview-grid">
        <article className="metric-card">
          <div className="metric-top">
            <span>RUNTIME HEALTH</span>
            <span className="metric-icon">
              <Icon name="health" />
            </span>
          </div>
          <strong className="metric-text" data-testid="overview-health-summary">
            {healthBadge.label}
          </strong>
          <p>
            API: {health.apiLive ? "Live" : "Unreachable"} · DB:{" "}
            {health.checks.database} · Worker: {health.checks.worker} · Scheduler:{" "}
            {health.checks.scheduler}
          </p>
        </article>

        <article className="metric-card">
          <div className="metric-top">
            <span>PLATFORM SESSION</span>
            <span className="metric-icon">
              <Icon name="shield" />
            </span>
          </div>
          <strong className="metric-text" data-testid="overview-session-summary">
            {authenticatedSession
              ? formatPlatformRoleLabel(authenticatedSession.actor.role)
              : sessionState.status === "loading"
                ? "Checking…"
                : "Not signed in"}
          </strong>
          <p>
            {authenticatedSession
              ? `${authenticatedSession.actor.permissionCodes.length} server permissions (${authenticatedSession.actor.scopeType} scope)`
              : `${PLATFORM_ROLES.length} isolated PlatformOperator roles · MFA required`}
          </p>
        </article>

        <article className="metric-card">
          <div className="metric-top">
            <span>AUTHORIZATION BOUNDARY</span>
            <span className="metric-icon">
              <Icon name="lock" />
            </span>
          </div>
          <strong className="metric-text">Default Deny</strong>
          <p>
            Server-derived Role + Scope + Permission enforced via Member 02
            PlatformAuthGuard
          </p>
        </article>
      </div>

      {sessionState.status === "unreachable" && (
        <div
          className="api-error-banner"
          role="alert"
          data-testid="platform-session-unreachable"
        >
          <div className="api-error-header">
            <Icon name="error" />
            <strong>{sessionState.error.code}</strong>
          </div>
          <p>{sessionState.error.message}</p>
          <button
            type="button"
            className="secondary-button"
            onClick={() => void onRefreshSession()}
          >
            Retry session check
          </button>
        </div>
      )}

      <div className="overview-stack">
        {authenticatedSession ? (
          <section
            className="surface actor-context-surface"
            data-testid="platform-actor-summary"
          >
            <div className="surface-toolbar">
              <div>
                <h2>Server-Resolved Platform Operator Context</h2>
                <p>
                  Derived strictly from{" "}
                  <code>GET /api/v1/auth/platform/session</code> · Session
                  expires{" "}
                  <strong data-testid="platform-session-expires">
                    {new Date(
                      authenticatedSession.sessionExpiresAt,
                    ).toLocaleString()}
                  </strong>
                </p>
              </div>
              <div className="toolbar-actions">
                <span className="status-pill tone-ready">MFA VERIFIED</span>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => void onRefreshSession()}
                  data-testid="verify-platform-session-button"
                >
                  <Icon name="refresh" />
                  <span>Verify session</span>
                </button>
              </div>
            </div>
            <div className="health-grid">
              <article className="health-tile">
                <span>OPERATOR</span>
                <strong>
                  {authenticatedSession.actor.fullName ??
                    authenticatedSession.actor.actorId}
                </strong>
                <small>
                  ID: <code>{authenticatedSession.actor.actorId}</code>
                </small>
              </article>
              <article className="health-tile">
                <span>PLATFORM ROLE</span>
                <strong>
                  {formatPlatformRoleLabel(authenticatedSession.actor.role)}
                </strong>
                <small>
                  Code: <code>{authenticatedSession.actor.role}</code>
                </small>
              </article>
              <article className="health-tile">
                <span>SCOPE</span>
                <strong>{authenticatedSession.actor.scopeType}</strong>
                <small>
                  {authenticatedSession.actor.scopeType === "TENANT"
                    ? `Tenants: ${authenticatedSession.actor.tenantScopeIds.join(", ") || "none"}`
                    : "Platform-wide scope"}
                </small>
              </article>
              <article className="health-tile">
                <span>PERMISSIONS</span>
                <strong>
                  {authenticatedSession.actor.permissionCodes.join(", ")}
                </strong>
                <small>Server-enforced verbs</small>
              </article>
            </div>
          </section>
        ) : (
          sessionState.status !== "loading" && (
            <PlatformAuthPanel
              initialSessionNotice={
                sessionState.status === "unauthenticated"
                  ? sessionState.error
                  : null
              }
              onAuthenticated={onRefreshSession}
            />
          )
        )}

        <RuntimeHealthPanel
          health={health}
          isRefreshing={isHealthRefreshing}
          onRefresh={onRefreshHealth}
        />
      </div>

      <div className="overview-lower">
        <section className="surface quick-actions">
          <div className="surface-toolbar">
            <div>
              <h2>Platform workspaces</h2>
              <p>
                Visible workspaces reflect your authenticated server
                capabilities (backend still enforces every API route)
              </p>
            </div>
          </div>
          {visibleNavItems
            .filter((item) => item.id !== "overview")
            .map((item) => (
              <button
                type="button"
                className="workspace-link"
                key={item.id}
                onClick={() => onNavigate(item.id)}
              >
                <span className="workspace-icon">
                  <Icon name={item.id} />
                </span>
                <span>
                  <strong>{item.label}</strong>
                  <small>{item.description}</small>
                </span>
                <Icon name="chevron" />
              </button>
            ))}
        </section>

        <section className="surface readiness-card">
          <div className="surface-toolbar">
            <div>
              <h2>Integration status</h2>
              <p>Live Demo 01 + Phase B checkpoints</p>
            </div>
          </div>
          <div className="readiness-item">
            <span
              className={`readiness-dot ${
                health.apiLive ? "dot-ready" : "dot-unavailable"
              }`}
            />
            <span>API liveness &amp; readiness endpoints</span>
            <b>{health.apiLive ? "Connected" : "Unreachable"}</b>
          </div>
          <div className="readiness-item">
            <span
              className={`readiness-dot ${
                sessionState.status !== "unreachable" ? "dot-ready" : "dot-pending"
              }`}
            />
            <span>Platform auth &amp; MFA (/api/v1/auth/platform/*)</span>
            <b>
              {authenticatedSession
                ? "Signed in"
                : sessionState.status === "unreachable"
                  ? "Unavailable"
                  : "Connected"}
            </b>
          </div>
          <div className="readiness-item">
            <span className="readiness-dot dot-pending" />
            <span>Tenant management API contract</span>
            <b>Phase B</b>
          </div>
          <div className="readiness-item">
            <span className="readiness-dot dot-pending" />
            <span>Subscription / payment integration</span>
            <b>Phase B</b>
          </div>
          <div className="readiness-item">
            <span className="readiness-dot dot-pending" />
            <span>Audit &amp; incident operational actions</span>
            <b>Phase B</b>
          </div>
          <p className="readiness-note">
            Runtime health comes from live API checks; Phase B items remain
            disabled until handover gates close.
          </p>
        </section>
      </div>
    </>
  );
}

function SubscriptionPlaceholder(): JSX.Element {
  return (
    <>
      <div className="subscription-summary-grid">
        <article className="metric-card">
          <div className="metric-top">
            <span>TENANT SUBSCRIPTIONS</span>
            <span className="metric-icon">
              <Icon name="subscriptions" />
            </span>
          </div>
          <strong className="metric-text">Unavailable</strong>
          <p>Live subscription records require the Member 03 API contract.</p>
        </article>
        <article className="metric-card">
          <div className="metric-top">
            <span>CONFIGURED PLANS</span>
            <span className="metric-icon">
              <Icon name="overview" />
            </span>
          </div>
          <strong className="metric-text">Unavailable</strong>
          <p>Plan catalogue and feature limits are not connected.</p>
        </article>
        <article className="metric-card">
          <div className="metric-top">
            <span>PAYMENT PROVIDER</span>
            <span className="metric-icon">
              <Icon name="shield" />
            </span>
          </div>
          <strong className="metric-text">PayHere</strong>
          <p>
            Provider selected in the Control Layer baseline; runtime integration
            is unverified.
          </p>
        </article>
      </div>
      <section className="surface subscription-surface">
        <div className="surface-toolbar">
          <div>
            <h2>Tenant subscriptions</h2>
            <p>Effective-dated commercial terms and access eligibility</p>
          </div>
          <span className="count-label">LIVE DATA UNAVAILABLE</span>
        </div>
        <div className="subscription-guidance">
          <strong>Platform subscription operations</strong>
          <p>
            Authorized operators will be able to review a tenant&apos;s plan,
            billing frequency, trial/payment state, current billing period and
            subscription history. Changes must be recorded as effective-dated
            actions; historical terms must not be overwritten.
          </p>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>TENANT</th>
                <th>PLAN</th>
                <th>BILLING</th>
                <th>SUBSCRIPTION STATE</th>
                <th>NEXT PERIOD EVENT</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
          </table>
          <div className="empty-state">
            <div className="empty-icon">
              <Icon name="subscriptions" />
            </div>
            <h3>No subscription records available</h3>
            <p>
              Subscription records, trial status, verified payment status and
              billing dates will appear when the authorized Member 03
              subscription API is integrated.
            </p>
            <span>No sample subscriptions or payment statuses are fabricated.</span>
          </div>
        </div>
      </section>
      <section className="surface plan-config-surface">
        <div className="surface-toolbar">
          <div>
            <h2>Plan configuration</h2>
            <p>Platform Super Admin · plans, feature limits and usage limits</p>
          </div>
          <span className="pending-pill">CONTRACT PENDING</span>
        </div>
        <div className="plan-config-copy">
          <p>
            Plan creation, updates and effective-dated pricing require an
            approved plan-management contract. Pricing amounts, tax, refund and
            chargeback rules are intentionally not assumed.
          </p>
          <button type="button" className="secondary-button" disabled>
            Configure plans · Not connected
          </button>
        </div>
      </section>
    </>
  );
}

function Placeholder({
  title,
  description,
}: {
  readonly title: string;
  readonly description: string;
}): JSX.Element {
  return (
    <section className="surface placeholder-surface">
      <div className="empty-icon">
        <Icon name="clock" />
      </div>
      <h2>{title}</h2>
      <p>{description}</p>
      <span className="count-label">CONTRACT FIRST · INTEGRATION PENDING</span>
    </section>
  );
}

export default App;
