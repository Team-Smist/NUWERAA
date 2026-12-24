import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { JSX } from "react";
import { API_VERSION } from "@nuweraa/shared";
import {
  fetchRuntimeHealth,
  logoutCustomer,
  probeCustomerSession,
  type CustomerSessionProbeResult,
  type RuntimeHealthSnapshot,
} from "./api";
import { AuthenticatedViews } from "./components/AuthenticatedViews";
import {
  CustomerAuthPanel,
  type CustomerAuthEntryMode,
} from "./components/CustomerAuthPanel";
import { Icon } from "./components/Icons";
import {
  RuntimeHealthPanel,
  TopbarHealthBadge,
} from "./components/RuntimeHealthPanel";
import {
  deriveCustomerNavigation,
  formatCustomerRoleLabel,
  getCustomerNavItem,
  type CustomerSectionId,
} from "./navigation";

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

type SessionProbeUiState =
  | { readonly status: "loading" }
  | CustomerSessionProbeResult;

const NAV_GROUPS = [
  "WORKSPACE",
  "GOVERNANCE & SETUP",
  "OPERATIONS & ANALYTICS",
] as const;

export function App(): JSX.Element {
  const [sessionState, setSessionState] = useState<SessionProbeUiState>({
    status: "loading",
  });
  const [health, setHealth] = useState<RuntimeHealthSnapshot>(
    INITIAL_HEALTH_SNAPSHOT,
  );
  const [isHealthRefreshing, setIsHealthRefreshing] = useState<boolean>(true);
  const [activeSection, setActiveSection] =
    useState<CustomerSectionId>("overview");
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [isSigningOut, setIsSigningOut] = useState<boolean>(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<CustomerAuthEntryMode>("SIGN_IN");
  const bootstrapModeEnabled =
    import.meta.env.VITE_ENABLE_CUSTOMER_BOOTSTRAP === "true";

  const lastSuccessfulCheckRef = useRef<string | null>(null);
  const healthSectionRef = useRef<HTMLDivElement | null>(null);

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
    const probe = await probeCustomerSession();
    setSessionState(probe);
  }, []);

  useEffect(() => {
    void refreshSession();
    void refreshHealth();
  }, [refreshSession, refreshHealth]);

  const authenticatedSession =
    sessionState.status === "authenticated" ? sessionState.session : null;

  const visibleNavItems = useMemo(() => {
    if (!authenticatedSession) return [];
    return deriveCustomerNavigation(authenticatedSession.actor);
  }, [authenticatedSession]);

  const resolvedSection: CustomerSectionId = useMemo(() => {
    if (!authenticatedSession) return "overview";
    return visibleNavItems.some((item) => item.id === activeSection)
      ? activeSection
      : "overview";
  }, [authenticatedSession, visibleNavItems, activeSection]);

  const currentNavMeta = getCustomerNavItem(resolvedSection);

  async function handleSignOut(): Promise<void> {
    setIsSigningOut(true);
    setLogoutError(null);
    try {
      await logoutCustomer();
      setActiveSection("overview");
      setMobileNavOpen(false);
      await refreshSession();
    } catch (err: unknown) {
      setLogoutError(
        err instanceof Error
          ? err.message
          : "Unable to sign out cleanly. Try refreshing your session.",
      );
    } finally {
      setIsSigningOut(false);
    }
  }

  function handleTopbarHealthClick(): void {
    if (authenticatedSession) {
      setActiveSection("overview");
    }
    void refreshHealth();
    healthSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  return (
    <div className="app-shell">
      {mobileNavOpen && (
        <button
          type="button"
          className="mobile-scrim"
          aria-label="Close navigation menu"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      <aside
        className={`sidebar ${mobileNavOpen ? "sidebar-open" : ""}`}
        aria-label="Primary customer navigation"
      >
        <div className="brand-lockup">
          <span className="brand-mark" aria-hidden="true">
            N
          </span>
          <span className="brand-name">
            NUWERAA
            <small>CUSTOMER APPLICATION</small>
          </span>
          <button
            type="button"
            className="icon-button mobile-close"
            aria-label="Close navigation menu"
            onClick={() => setMobileNavOpen(false)}
          >
            <Icon name="close" />
          </button>
        </div>

        {authenticatedSession ? (
          <div className="actor-sidebar-card" data-testid="sidebar-actor-card">
            <div className="actor-avatar" aria-hidden="true">
              {authenticatedSession.actor.role.slice(0, 2)}
            </div>
            <div className="actor-sidebar-meta">
              <strong>
                {authenticatedSession.actor.fullName ??
                  formatCustomerRoleLabel(authenticatedSession.actor.role)}
              </strong>
              <span>
                {authenticatedSession.actor.role} ·{" "}
                {authenticatedSession.actor.tenantLifecycleState ?? "ACTIVE"}
              </span>
            </div>
          </div>
        ) : (
          <div className="actor-sidebar-card actor-sidebar-guest">
            <div className="actor-avatar" aria-hidden="true">
              <Icon name="lock" />
            </div>
            <div className="actor-sidebar-meta">
              <strong>Public / Sign-In Shell</strong>
              <span>
                {sessionState.status === "loading"
                  ? "Checking session…"
                  : "Unauthenticated visitor"}
              </span>
            </div>
          </div>
        )}

        <nav className="side-nav" aria-label="Customer workspace navigation">
          {authenticatedSession ? (
            NAV_GROUPS.map((group) => {
              const items = visibleNavItems.filter((item) => item.group === group);
              if (items.length === 0) return null;
              return (
                <div className="nav-group" key={group}>
                  <p className="nav-heading">{group}</p>
                  {items.map((item) => {
                    const isActive = resolvedSection === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`nav-link ${isActive ? "nav-link-active" : ""}`}
                        onClick={() => {
                          setActiveSection(item.id);
                          setMobileNavOpen(false);
                        }}
                        data-testid={`nav-item-${item.id}`}
                      >
                        <Icon name={item.id} />
                        <span>{item.label}</span>
                        {isActive && <span className="active-marker" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              );
            })
          ) : (
            <div className="nav-group">
              <p className="nav-heading">PUBLIC SHELL</p>
              <a
                href="#customer-sign-in"
                className="nav-link nav-link-active"
                onClick={() => setMobileNavOpen(false)}
              >
                <Icon name="login" />
                <span>Customer Sign-In</span>
                <span className="active-marker" aria-hidden="true" />
              </a>
              <a
                href="#runtime-health-section"
                className="nav-link"
                onClick={() => setMobileNavOpen(false)}
              >
                <Icon name="health" />
                <span>Runtime Health</span>
              </a>
            </div>
          )}
        </nav>

        <div className="sidebar-footer">
          <div className="security-note">
            <Icon name="shield" />
            <span>
              Customer accounts are isolated from Platform Control Console operators.
            </span>
          </div>
          <div className="build-label">
            <span>TEAM SMIST</span>
            <span>API {API_VERSION.toUpperCase()} · DEMO 01</span>
          </div>
        </div>
      </aside>

      <div className="main-panel">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-button menu-toggle"
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(true)}
              data-testid="mobile-nav-toggle"
            >
              <Icon name="menu" />
            </button>
            <div className="breadcrumb">
              <span>Customer Web</span>
              <Icon name="chevron" />
              <strong>
                {authenticatedSession
                  ? currentNavMeta.label
                  : "Sign-In & Runtime Health"}
              </strong>
            </div>
          </div>

          <div className="topbar-right">
            <TopbarHealthBadge
              health={health}
              isRefreshing={isHealthRefreshing}
              onClick={handleTopbarHealthClick}
            />

            {authenticatedSession ? (
              <div className="session-controls">
                <span className="session-role-chip" data-testid="topbar-session-status">
                  {formatCustomerRoleLabel(authenticatedSession.actor.role)}
                </span>
                <button
                  type="button"
                  className="topbar-signout-button"
                  onClick={() => void handleSignOut()}
                  disabled={isSigningOut}
                  data-testid="logout-button"
                >
                  <Icon name="logout" />
                  <span>{isSigningOut ? "Signing out…" : "Sign out"}</span>
                </button>
              </div>
            ) : (
              <span className="session-guest-chip" data-testid="topbar-session-status">
                {sessionState.status === "loading"
                  ? "Checking session…"
                  : "Not signed in"}
              </span>
            )}
          </div>
        </header>

        <main className="page-content">
          {logoutError && (
            <div className="api-error-banner" role="alert">
              <div className="api-error-header">
                <Icon name="error" />
                <strong>Sign-out failed</strong>
              </div>
              <p>{logoutError}</p>
            </div>
          )}

          {sessionState.status === "loading" && (
            <section
              className="surface session-loading-card"
              aria-busy="true"
              data-testid="session-loading-state"
            >
              <div className="loading-pulse-row">
                <Icon name="clock" />
                <div>
                  <h2>Checking customer session…</h2>
                  <p>
                    Probing <code>GET /api/v1/auth/customer/session</code> to verify
                    server-derived identity and permissions.
                  </p>
                </div>
              </div>
            </section>
          )}

          {sessionState.status !== "loading" && authenticatedSession && (
            <>
              <div className="page-heading">
                <div>
                  <p className="eyebrow">{currentNavMeta.eyebrow}</p>
                  <h1>{currentNavMeta.title}</h1>
                  <p className="page-description">{currentNavMeta.description}</p>
                </div>
              </div>
              <div ref={healthSectionRef}>
                <AuthenticatedViews
                  activeSection={resolvedSection}
                  session={authenticatedSession}
                  visibleNavItems={visibleNavItems}
                  health={health}
                  isHealthRefreshing={isHealthRefreshing}
                  onRefreshHealth={() => void refreshHealth()}
                  onSelectSection={(section) => setActiveSection(section)}
                />
              </div>
            </>
          )}

          {sessionState.status !== "loading" && !authenticatedSession && (
            <div className="content-stack">
              <div className="page-heading">
                <div>
                  <p className="eyebrow">TEAM SMIST · UNIFIED KPI PLATFORM</p>
                  <h1>Customer Workspace & Runtime Health</h1>
                  <p className="page-description">
                    Sign in with your organization credentials and mandatory TOTP MFA to
                    unlock role- and scope-derived navigation. Runtime health below
                    reflects live API, database, worker, and scheduler checks.
                  </p>
                </div>
              </div>

              {sessionState.status === "unreachable" && (
                <div
                  className="api-error-banner"
                  role="alert"
                  data-testid="session-unreachable-banner"
                >
                  <div className="api-error-header">
                    <Icon name="error" />
                    <strong>{sessionState.error.code}</strong>
                  </div>
                  <p>{sessionState.error.message}</p>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => void refreshSession()}
                  >
                    Retry session check
                  </button>
                </div>
              )}

              <div className="public-shell-grid">
                <div id="customer-sign-in">
                  <nav
                    className="auth-mode-tabs"
                    aria-label="Customer identity options"
                    data-testid="auth-mode-tabs"
                  >
                    <button
                      type="button"
                      className={
                        authMode === "SIGN_IN"
                          ? "auth-mode-tab is-active"
                          : "auth-mode-tab"
                      }
                      aria-pressed={authMode === "SIGN_IN"}
                      onClick={() => setAuthMode("SIGN_IN")}
                      data-testid="auth-mode-sign-in"
                    >
                      Sign in
                    </button>
                    <button
                      type="button"
                      className={
                        authMode === "REDEEM_INVITATION"
                          ? "auth-mode-tab is-active"
                          : "auth-mode-tab"
                      }
                      aria-pressed={authMode === "REDEEM_INVITATION"}
                      onClick={() => setAuthMode("REDEEM_INVITATION")}
                      data-testid="auth-mode-redeem-invitation"
                    >
                      Redeem invitation
                    </button>
                    <button
                      type="button"
                      className={
                        authMode === "ACCOUNT_RECOVERY"
                          ? "auth-mode-tab is-active"
                          : "auth-mode-tab"
                      }
                      aria-pressed={authMode === "ACCOUNT_RECOVERY"}
                      onClick={() => setAuthMode("ACCOUNT_RECOVERY")}
                      data-testid="auth-mode-account-recovery"
                    >
                      Account recovery
                    </button>
                    {bootstrapModeEnabled && (
                      <button
                        type="button"
                        className={
                          authMode === "BOOTSTRAP"
                            ? "auth-mode-tab is-active"
                            : "auth-mode-tab"
                        }
                        aria-pressed={authMode === "BOOTSTRAP"}
                        onClick={() => setAuthMode("BOOTSTRAP")}
                        data-testid="auth-mode-bootstrap"
                      >
                        Operator bootstrap
                      </button>
                    )}
                  </nav>
                  <CustomerAuthPanel
                    key={authMode}
                    mode={authMode}
                    initialSessionNotice={
                      sessionState.status === "unauthenticated"
                        ? sessionState.error
                        : null
                    }
                    onAuthenticated={refreshSession}
                  />
                </div>

                <section className="surface capability-preview-card">
                  <div className="surface-toolbar">
                    <div>
                      <h2>Capability-Derived Access Model</h2>
                      <p>No client-supplied roles, scopes, or permissions</p>
                    </div>
                    <span className="count-label">DEFAULT DENY</span>
                  </div>
                  <ul className="capability-list">
                    <li>
                      <strong>Customer Super Admin</strong>
                      <span>
                        Organization governance, tenant structure, data sources, KPIs, and
                        alerts.
                      </span>
                    </li>
                    <li>
                      <strong>Customer Admin</strong>
                      <span>
                        OU-scoped data sources, connector mapping, quality profiling, and
                        team setup.
                      </span>
                    </li>
                    <li>
                      <strong>Team Leader & Member</strong>
                      <span>
                        Team-scoped KPI monitoring, target status, alerts, and follow-up
                        workflows.
                      </span>
                    </li>
                  </ul>
                  <div className="ergonomics-notice">
                    <Icon name="shield" />
                    <span>
                      Protected domain routes remain gated until authentication succeeds and
                      backend R+S+P guards authorize every request.
                    </span>
                  </div>
                </section>
              </div>

              <div id="runtime-health-section" ref={healthSectionRef}>
                <RuntimeHealthPanel
                  health={health}
                  isRefreshing={isHealthRefreshing}
                  onRefresh={() => void refreshHealth()}
                />
              </div>
            </div>
          )}
        </main>

        <footer className="app-footer">
          <span>
            NUWERAA · AI-Enabled Unified Multi-Source KPI Dashboard Platform
          </span>
          <span>Contract: {API_VERSION} · Customer Web (Port 5173)</span>
        </footer>
      </div>
    </div>
  );
}

export default App;
