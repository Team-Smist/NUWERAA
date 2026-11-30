import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { PLATFORM_ROLES } from "@nuweraa/shared";
import "./style.css";

type Section = "overview" | "tenants" | "organizations" | "audit" | "health" | "support";
type TenantStatus = "ALL" | "PENDING" | "PROVISIONING" | "ACTIVE" | "SUSPENDED" | "DEACTIVATED";

const navigation: { id: Section; label: string; group: string }[] = [
  { id: "overview", label: "Overview", group: "WORKSPACE" },
  { id: "tenants", label: "Tenant operations", group: "MANAGEMENT" },
  { id: "organizations", label: "Organizations", group: "MANAGEMENT" },
  { id: "audit", label: "Platform audit", group: "GOVERNANCE" },
  { id: "health", label: "Health & incidents", group: "OPERATIONS" },
  { id: "support", label: "Support & recovery", group: "OPERATIONS" },
];

const sectionCopy: Record<Section, { eyebrow: string; title: string; description: string }> = {
  overview: {
    eyebrow: "PLATFORM WORKSPACE",
    title: "Operational clarity starts here.",
    description: "A central workspace for platform administration, tenant lifecycle oversight and operational health.",
  },
  tenants: {
    eyebrow: "PLATFORM MANAGEMENT / TENANTS",
    title: "Tenant operations",
    description: "Review tenant lifecycle state and manage platform onboarding within your authorized scope.",
  },
  organizations: {
    eyebrow: "PLATFORM MANAGEMENT / ORGANIZATIONS",
    title: "Organization directory",
    description: "Explore organizations provisioned under platform tenants. Organization access will follow the approved platform scope contract.",
  },
  audit: {
    eyebrow: "GOVERNANCE / AUDIT",
    title: "Platform audit",
    description: "A traceable view of platform-operator actions, outcomes and security-sensitive events.",
  },
  health: {
    eyebrow: "OPERATIONS / SERVICE HEALTH",
    title: "Health & incidents",
    description: "Monitor API, database, worker and scheduler readiness, then review operational incidents.",
  },
  support: {
    eyebrow: "OPERATIONS / SUPPORT",
    title: "Support & recovery",
    description: "Handle support workflows through verified platform access and auditable actions.",
  },
};

function Icon({ name }: { name: string }): React.JSX.Element {
  const paths: Record<string, string> = {
    overview: "M3 3h7v7H3z M14 3h7v7h-7z M14 14h7v7h-7z M3 14h7v7H3z",
    tenants: "M3 21h18 M5 21V7l7-4 7 4v14 M9 10h.01 M15 10h.01 M9 14h.01 M15 14h.01 M10 21v-4h4v4",
    organizations: "M3 21h18 M5 21V5h14v16 M9 9h2 M13 9h2 M9 13h2 M13 13h2 M10 21v-4h4v4",
    audit: "M4 4h16v16H4z M8 8h8 M8 12h8 M8 16h5",
    health: "M3 12h4l3-8 4 16 3-8h4",
    support: "M4 5h16v12H8l-4 4z M8 9h8 M8 13h5",
    search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M21 21l-4.35-4.35",
    plus: "M12 5v14 M5 12h14",
    chevron: "m9 18 6-6-6-6",
    close: "M18 6 6 18 M6 6l12 12",
    shield: "M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z M9 12l2 2 4-4",
    clock: "M12 8v4l3 2 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
    arrow: "M5 12h14 M13 6l6 6-6 6",
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name] ?? paths.overview} /></svg>;
}

function App(): React.JSX.Element {
  const [active, setActive] = useState<Section>("overview");
  const [tenantStatus, setTenantStatus] = useState<TenantStatus>("ALL");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const current = sectionCopy[active];

  const filteredPlaceholder = useMemo(() => {
    const term = search.trim();
    if (term) return `Search is ready for “${term}”. Tenant records will appear when the approved API is connected.`;
    if (tenantStatus !== "ALL") return `The ${tenantStatus.toLowerCase()} filter is selected. Live filtering will be enabled with the tenant-list API.`;
    return "Tenant records will appear here when the authorized tenant-list API is connected.";
  }, [search, tenantStatus]);

  function submitCreate(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setNotice("Tenant creation is not submitted. The API contract and server-side authorization integration are pending.");
  }

  return (
    <main className="app-shell">
      {mobileNavOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}
      <aside className={`sidebar ${mobileNavOpen ? "sidebar-open" : ""}`}>
        <div className="brand-lockup">
          <span className="brand-mark">N</span>
          <span className="brand-name">NUWERAA<small>PLATFORM CONTROL</small></span>
          <button className="icon-button mobile-close" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)}><Icon name="close" /></button>
        </div>
        <div className="operator-card">
          <div className="operator-avatar">PO</div>
          <div><strong>Platform workspace</strong><span>Authentication pending</span></div>
          <span className="status-dot" />
        </div>
        <nav className="side-nav" aria-label="Platform navigation">
          {(["WORKSPACE", "MANAGEMENT", "GOVERNANCE", "OPERATIONS"] as const).map((group) => (
            <div className="nav-group" key={group}>
              <p className="nav-heading">{group}</p>
              {navigation.filter((item) => item.group === group).map((item) => (
                <button key={item.id} className={`nav-link ${active === item.id ? "nav-link-active" : ""}`} onClick={() => { setActive(item.id); setMobileNavOpen(false); setNotice(""); }}>
                  <Icon name={item.id} /><span>{item.label}</span>{active === item.id && <span className="active-marker" />}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="security-note"><Icon name="shield" /><span>Platform identities are isolated from customer accounts.</span></div>
          <div className="build-label"><span>NUWERAA SMIST</span><span>CONTROL CONSOLE · UI FOUNDATION</span></div>
        </div>
      </aside>

      <section className="main-panel">
        <header className="topbar">
          <button className="icon-button menu-toggle" aria-label="Open navigation" onClick={() => setMobileNavOpen(true)}>☰</button>
          <div className="breadcrumb"><span>Control Console</span><Icon name="chevron" /><strong>{navigation.find((item) => item.id === active)?.label}</strong></div>
          <div className="topbar-right"><span className="environment"><i /> DEVELOPMENT</span><div className="topbar-divider" /><div className="user-chip"><span className="user-avatar">OP</span><span>Operator session unavailable</span></div></div>
        </header>

        <div className="page-content">
          <div className="page-heading">
            <div><p className="eyebrow">{current.eyebrow}</p><h1>{current.title}</h1><p className="page-description">{current.description}</p></div>
            {active === "tenants" && <button className="primary-button" onClick={() => { setCreateOpen(true); setNotice(""); }}><Icon name="plus" /> Create tenant</button>}
          </div>

          <div className="integration-banner">
            <span className="banner-icon"><Icon name="clock" /></span>
            <div><strong>UI foundation · API integration pending</strong><p>This screen does not yet load or change live platform data. API contracts, platform authentication and authorization must be approved before operational actions are enabled.</p></div>
            <span className="pending-pill">NOT CONNECTED</span>
          </div>

          {notice && <div className="inline-notice" role="status">{notice}</div>}

          {active === "overview" && <Overview onNavigate={setActive} />}
          {active === "tenants" && <section className="surface tenant-surface">
            <div className="surface-toolbar">
              <div><h2>Tenant directory</h2><p>Lifecycle overview across authorized platform scope</p></div>
              <span className="count-label">LIVE DATA UNAVAILABLE</span>
            </div>
            <div className="filter-row">
              <label className="search-field"><Icon name="search" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search tenant name or reference" /></label>
              <label className="select-wrap"><span className="sr-only">Filter by lifecycle status</span><select value={tenantStatus} onChange={(event) => setTenantStatus(event.target.value as TenantStatus)}><option value="ALL">All lifecycle states</option><option value="PENDING">Pending</option><option value="PROVISIONING">Provisioning</option><option value="ACTIVE">Active</option><option value="SUSPENDED">Suspended</option><option value="DEACTIVATED">Deactivated</option></select></label>
            </div>
            <div className="table-wrap"><table><thead><tr><th>TENANT</th><th>REFERENCE</th><th>LIFECYCLE</th><th>CREATED</th><th aria-label="Actions" /></tr></thead></table>
              <div className="empty-state"><div className="empty-icon"><Icon name="tenants" /></div><h3>No tenant data available</h3><p>{filteredPlaceholder}</p><span>Connect the approved API to load tenant records.</span></div>
            </div>
            <div className="surface-foot"><span>Tenant lifecycle: PENDING → PROVISIONING → ACTIVE → SUSPENDED → DEACTIVATED</span><span>Read-only UI preview</span></div>
          </section>}

          {active === "organizations" && <Placeholder title="Organization records are not connected" description="The organization directory will use tenant-owned organization records and the server-resolved platform scope. No organization data is fabricated in this UI." />}
          {active === "audit" && <Placeholder title="Audit events are not connected" description="Platform audit records will be displayed only after the shared AuditEvent contract and authorized read endpoint are confirmed." />}
          {active === "health" && <HealthPlaceholder />}
          {active === "support" && <Placeholder title="Support workflows are not connected" description="Support case search, ownership verification and recovery actions require the approved support API and platform permission checks." />}
        </div>
      </section>

      {createOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCreateOpen(false); }}>
        <section className="create-panel" role="dialog" aria-modal="true" aria-labelledby="create-title">
          <div className="panel-heading"><div><p className="eyebrow">TENANT MANAGEMENT</p><h2 id="create-title">Create tenant</h2><p>Prepare a tenant onboarding request.</p></div><button className="icon-button" aria-label="Close create tenant panel" onClick={() => setCreateOpen(false)}><Icon name="close" /></button></div>
          <div className="form-contract-note"><Icon name="shield" /><span>Form preview only. Submission remains disabled until the platform authorization and tenant-provisioning API contracts are approved.</span></div>
          <form onSubmit={submitCreate}>
            <label className="form-field">Tenant name<input name="tenantName" placeholder="Enter tenant name" required /></label>
            <label className="form-field">Tenant reference<input name="tenantReference" placeholder="Generated by the platform" disabled /></label>
            <label className="form-field">Primary organization name<input name="organizationName" placeholder="Enter organization name" required /></label>
            <label className="form-field">Initial lifecycle state<select name="lifecycle" defaultValue="PENDING" disabled><option value="PENDING">PENDING</option></select></label>
            <div className="form-actions"><button type="button" className="secondary-button" onClick={() => setCreateOpen(false)}>Cancel</button><button type="submit" className="primary-button" disabled>Submit onboarding request</button></div>
          </form>
          <p className="panel-footnote">No tenant or organization record will be created by this preview.</p>
        </section>
      </div>}
      <footer className="mobile-footer">NUWERAA · PLATFORM CONTROL</footer>
    </main>
  );
}

function Overview({ onNavigate }: { onNavigate: (section: Section) => void }): React.JSX.Element {
  return <>
    <div className="overview-grid">
      <article className="metric-card"><div className="metric-top"><span>PLATFORM ROLES</span><span className="metric-icon"><Icon name="shield" /></span></div><strong>{PLATFORM_ROLES.length}</strong><p>Defined in shared compile-time contracts</p></article>
      <article className="metric-card"><div className="metric-top"><span>TENANT LIFECYCLE</span><span className="metric-icon"><Icon name="tenants" /></span></div><strong className="metric-text">5 states</strong><p>Canonical lifecycle states represented in the UI</p></article>
      <article className="metric-card"><div className="metric-top"><span>AUTHORIZATION</span><span className="metric-icon"><Icon name="shield" /></span></div><strong className="metric-text">Not connected</strong><p>Role + Scope + Permission · default deny</p></article>
    </div>
    <div className="overview-lower">
      <section className="surface quick-actions"><div className="surface-toolbar"><div><h2>Platform workspaces</h2><p>Navigate to the operational area you need</p></div></div>
        {navigation.filter((item) => item.id !== "overview").map((item) => <button className="workspace-link" key={item.id} onClick={() => onNavigate(item.id)}><span className="workspace-icon"><Icon name={item.id} /></span><span><strong>{item.label}</strong><small>{sectionCopy[item.id].description}</small></span><Icon name="chevron" /></button>)}
      </section>
      <section className="surface readiness-card"><div className="surface-toolbar"><div><h2>Integration readiness</h2><p>Dependencies for live operations</p></div></div>
        <div className="readiness-item"><span className="readiness-dot dot-pending" /><span>Platform authentication & MFA</span><b>Pending</b></div>
        <div className="readiness-item"><span className="readiness-dot dot-pending" /><span>Role / Scope / Permission guard</span><b>Pending</b></div>
        <div className="readiness-item"><span className="readiness-dot dot-pending" /><span>Tenant management API contract</span><b>Pending</b></div>
        <div className="readiness-item"><span className="readiness-dot dot-pending" /><span>Audit event integration</span><b>Pending</b></div>
        <p className="readiness-note">These are integration checkpoints, not runtime health results.</p>
      </section>
    </div>
  </>;
}

function Placeholder({ title, description }: { title: string; description: string }): React.JSX.Element {
  return <section className="surface placeholder-surface"><div className="empty-icon"><Icon name="clock" /></div><h2>{title}</h2><p>{description}</p><span className="count-label">CONTRACT FIRST · INTEGRATION PENDING</span></section>;
}

function HealthPlaceholder(): React.JSX.Element {
  return <section className="surface health-surface"><div className="surface-toolbar"><div><h2>Service readiness</h2><p>Live health checks are not connected to this UI.</p></div><span className="pending-pill">NO LIVE SIGNAL</span></div>
    <div className="health-grid">{["API", "Database", "Worker", "Scheduler"].map((service) => <article className="health-tile" key={service}><span>{service}</span><strong>Not connected</strong><small>Runtime status unavailable</small></article>)}</div>
    <div className="empty-state compact-empty"><div className="empty-icon"><Icon name="health" /></div><h3>No runtime health data</h3><p>Connect the approved health aggregation endpoint to display live service readiness.</p></div>
  </section>;
}

createRoot(document.getElementById("root")!).render(<App />);
