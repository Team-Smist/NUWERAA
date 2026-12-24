import type { JSX } from "react";
import {
  isCustomerInvitationDeliveryEnabled,
  type CustomerSessionView,
  type RuntimeHealthSnapshot,
} from "../api";
import {
  formatCustomerRoleLabel,
  getCustomerNavItem,
  isTenantSuspended,
  type CustomerNavItem,
  type CustomerSectionId,
} from "../navigation";
import { AlertsWorkspacePanel } from "./AlertsWorkspacePanel";
import { CustomerInvitationsPanel } from "./CustomerInvitationsPanel";
import { DataSourcesPanel } from "./DataSourcesPanel";
import { Icon } from "./Icons";
import { KpiDashboardPanel } from "./KpiDashboardPanel";
import { OrganizationGovernancePanel } from "./OrganizationGovernancePanel";
import { RuntimeHealthPanel } from "./RuntimeHealthPanel";

function formatExpiry(iso: string): string {
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return iso;
  return new Date(parsed).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function lifecycleBadgeClass(state: string | undefined): string {
  switch (state) {
    case "ACTIVE":
      return "tone-ready";
    case "SUSPENDED":
      return "tone-degraded";
    case "DEACTIVATED":
      return "tone-unavailable";
    default:
      return "tone-neutral";
  }
}

export function SuspendedTenantBanner(): JSX.Element {
  return (
    <div
      className="suspended-banner"
      role="status"
      data-testid="d033-suspended-banner"
    >
      <Icon name="warning" />
      <div>
        <strong>Tenant Suspended · Read-Only KPI Mode (D-033)</strong>
        <p>
          Your tenant lifecycle state is <code>SUSPENDED</code>. KPI values, statuses,
          targets, trend history, and data quality summaries remain readable, while all
          mutations, exports, raw source reads, file uploads, and AI actions are blocked
          by server-side policy.
        </p>
      </div>
    </div>
  );
}

export function AuthenticatedViews({
  activeSection,
  session,
  visibleNavItems,
  health,
  isHealthRefreshing,
  onRefreshHealth,
  onSelectSection,
}: {
  readonly activeSection: CustomerSectionId;
  readonly session: CustomerSessionView;
  readonly visibleNavItems: readonly CustomerNavItem[];
  readonly health: RuntimeHealthSnapshot;
  readonly isHealthRefreshing: boolean;
  readonly onRefreshHealth: () => void;
  readonly onSelectSection: (section: CustomerSectionId) => void;
}): JSX.Element {
  const { actor } = session;
  const suspended = isTenantSuspended(actor);
  const currentMeta = getCustomerNavItem(activeSection);

  if (activeSection === "overview") {
    return (
      <div className="content-stack">
        {suspended && <SuspendedTenantBanner />}

        <section
          className="surface actor-summary-surface"
          aria-labelledby="actor-context-heading"
          data-testid="customer-actor-summary"
        >
          <div className="surface-toolbar">
            <div className="toolbar-title-group">
              <span className="section-icon-box">
                <Icon name="shield" />
              </span>
              <div>
                <h2 id="actor-context-heading">Server-Resolved Customer Actor Context</h2>
                <p>
                  Derived strictly from <code>GET /api/v1/auth/customer/session</code>; never
                  trusted from client input.
                </p>
              </div>
            </div>
            <span
              className={`status-pill ${lifecycleBadgeClass(actor.tenantLifecycleState)}`}
              data-testid="tenant-lifecycle-badge"
            >
              Tenant: {actor.tenantLifecycleState ?? "UNKNOWN"}
            </span>
          </div>

          <div className="actor-detail-grid">
            <article className="detail-tile">
              <span className="detail-label">Actor</span>
              <strong data-testid="actor-display-name">
                {actor.fullName ?? actor.actorId}
              </strong>
              <small>
                Actor ID: <code>{actor.actorId}</code>
              </small>
            </article>

            <article className="detail-tile">
              <span className="detail-label">Assigned Role</span>
              <strong data-testid="actor-role-label">
                {formatCustomerRoleLabel(actor.role)}
              </strong>
              <small>
                Role code: <code>{actor.role}</code> · MFA:{" "}
                <code>{actor.mfaVerified ? "verified" : "pending"}</code>
              </small>
            </article>

            <article className="detail-tile">
              <span className="detail-label">Organization & Tenant</span>
              <strong>{actor.organizationName ?? actor.organizationId}</strong>
              <small>
                Org: <code>{actor.organizationId}</code> · Tenant: <code>{actor.tenantId}</code>
              </small>
            </article>

            <article className="detail-tile">
              <span className="detail-label">Scoped Boundaries & Session</span>
              <strong>
                {actor.organizationUnitScopeIds.length} OU(s) · {actor.teamScopeIds.length}{" "}
                Team(s)
              </strong>
              <small>Expires: {formatExpiry(session.sessionExpiresAt)}</small>
            </article>
          </div>

          <div className="permissions-row">
            <span className="detail-label">Server-granted permission codes</span>
            <div className="permission-chip-list" data-testid="actor-permission-codes">
              {actor.permissionCodes.map((perm) => (
                <code key={perm} className="permission-chip">
                  {perm}
                </code>
              ))}
            </div>
          </div>

          <div className="ergonomics-notice">
            <Icon name="lock" />
            <span>
              Menu visibility is UI ergonomics only. All protected data and mutations are
              enforced server-side by Member 02 Role + Scope + Permission (R+S+P) default-deny
              guards.
            </span>
          </div>
        </section>

        <RuntimeHealthPanel
          health={health}
          isRefreshing={isHealthRefreshing}
          onRefresh={onRefreshHealth}
        />

        <section className="surface" aria-labelledby="workspace-modules-heading">
          <div className="surface-toolbar">
            <div>
              <h2 id="workspace-modules-heading">Capability-Derived Workspace Modules</h2>
              <p>
                Visible sections derived from your active role (<code>{actor.role}</code>)
                and server permissions.
              </p>
            </div>
            <span className="count-label">
              {visibleNavItems.length} authorized view{visibleNavItems.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="module-directory-grid">
            {visibleNavItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className="module-directory-card"
                onClick={() => onSelectSection(item.id)}
              >
                <div className="module-card-head">
                  <span className="module-icon">
                    <Icon name={item.id} />
                  </span>
                  <span
                    className={`phase-pill ${
                      item.phaseStatus === "PHASE_B_GATED"
                        ? "tone-neutral"
                        : "tone-ready"
                    }`}
                  >
                    {item.phaseStatus === "LIVE_IN_DEMO_01"
                      ? "Live · Demo 01"
                      : item.phaseStatus === "LIVE_DEMO_06"
                        ? "Live · Demo 06"
                        : item.phaseStatus === "LIVE_DEMO_09_10"
                          ? "Live · Demo 09/10"
                          : item.phaseStatus === "LIVE_DEMOS_11_13"
                            ? "Live · Demos 11–13"
                            : "Phase B Gated"}
                  </span>
                </div>
                <strong>{item.label}</strong>
                <p>{item.description}</p>
                <span className="module-card-foot">
                  <small>{item.requiredCapabilityHint}</small>
                  <Icon name="chevron" />
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  }

  if (activeSection === "alerts") {
    return (
      <div className="content-stack">
        {suspended && <SuspendedTenantBanner />}
        <AlertsWorkspacePanel session={session} />
      </div>
    );
  }

  if (activeSection === "kpis") {
    return (
      <div className="content-stack" data-testid="section-kpis">
        {suspended && <SuspendedTenantBanner />}
        <KpiDashboardPanel actor={actor} />
      </div>
    );
  }

  if (activeSection === "sources") {
    return (
      <div className="content-stack" data-testid="section-sources">
        {suspended && <SuspendedTenantBanner />}
        <DataSourcesPanel actor={actor} />
      </div>
    );
  }

  if (activeSection === "organization") {
    return (
      <div className="content-stack">
        {suspended && <SuspendedTenantBanner />}
        <OrganizationGovernancePanel actor={actor} />
        <CustomerInvitationsPanel
          actor={actor}
          deliveryEnabled={isCustomerInvitationDeliveryEnabled()}
        />
      </div>
    );
  }

  return (
    <div className="content-stack">
      {suspended && <SuspendedTenantBanner />}

      <section
        className="surface gated-module-surface"
        aria-labelledby="gated-module-heading"
        data-testid={`gated-section-${activeSection}`}
      >
        <div className="surface-toolbar">
          <div className="toolbar-title-group">
            <span className="section-icon-box">
              <Icon name={activeSection} />
            </span>
            <div>
              <h2 id="gated-module-heading">{currentMeta.title}</h2>
              <p>{currentMeta.description}</p>
            </div>
          </div>
          <span className="status-pill tone-neutral">Awaiting Phase A/B Domain API</span>
        </div>

        <div className="gated-notice-box">
          <Icon name="clock" />
          <div>
            <strong>Demo 01 Shell · Domain endpoints not yet connected</strong>
            <p>
              This navigation item is authorized for your session (
              <code>{currentMeta.requiredCapabilityHint}</code>), but no KPI values, data
              sources, organization hierarchies, or alert records are fabricated in Demo 01.
              Real persistence and domain endpoints activate in their respective Phase B
              vertical slices.
            </p>
          </div>
        </div>

        <div className="scope-preview-row">
          <div>
            <span className="detail-label">Authorized OU Scopes</span>
            <p>
              {actor.organizationUnitScopeIds.length > 0
                ? actor.organizationUnitScopeIds.join(", ")
                : "None assigned"}
            </p>
          </div>
          <div>
            <span className="detail-label">Authorized Team Scopes</span>
            <p>
              {actor.teamScopeIds.length > 0
                ? actor.teamScopeIds.join(", ")
                : "None assigned"}
            </p>
          </div>
          <div>
            <span className="detail-label">Active Permissions</span>
            <p>{actor.permissionCodes.join(", ")}</p>
          </div>
        </div>
      </section>
    </div>
  );
}
