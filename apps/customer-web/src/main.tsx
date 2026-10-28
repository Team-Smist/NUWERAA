import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

type Role = 'super-admin' | 'admin' | 'team-leader' | 'member';
type NavItem = { slug: string; label: string };
const roles: Record<Role, { label: string; subtitle: string; navigation: NavItem[]; metrics: [string, string, string][] }> = {
  'super-admin': {
    label: 'Super Admin', subtitle: 'Organization-wide governance and source health',
    navigation: ['Overview Dashboard', 'Organization Profile', 'Organization Structure', 'Admins & Invitations', 'KPI Library / Definitions', 'KPI Assignments & Targets', 'Data Sources', 'Semantic Mappings', 'Data Quality / Source Health', 'Access & Security', 'Alerts & Escalation', 'Root-Cause Categories', 'Reports & Exports', 'Audit Log', 'Profile / Session'].map((label, i) => ({ slug: String(i), label })),
    metrics: [['Organization Units', '12', 'Governed units'], ['Active Data Sources', '08', 'Organization-owned'], ['Critical KPIs', '03', 'Requires review'], ['Open Alerts', '06', 'Tracked cases']],
  },
  admin: {
    label: 'Admin', subtitle: 'Your assigned operational performance',
    navigation: ['Overview Dashboard', 'Organization Scope', 'Team Management', 'User Management', 'Invite Users', 'KPI Monitoring', 'KPI Assignments & Targets', 'Data Sources', 'Semantic Mapping', 'Data Quality', 'Alerts & Escalations', 'Root-Cause Management', 'Team Transfers', 'Reports & Exports', 'AI Insights', 'Notifications', 'Profile & Security'].map((label, i) => ({ slug: String(i), label })),
    metrics: [['Assigned Teams', '08', 'Authorized scope'], ['On-track KPIs', '24', 'Deterministic'], ['Critical KPIs', '03', 'Requires review'], ['Open Alerts', '06', 'Awaiting action']],
  },
  'team-leader': {
    label: 'Team Leader', subtitle: 'Team performance and priority follow-up',
    navigation: ['Overview Dashboard', 'Team KPI Monitoring', 'Team Activities', 'Alerts & Acknowledgements', 'Root Cause & Follow-Up', 'Team Transfers', 'Reports', 'AI Insights', 'Notifications', 'Profile & Security'].map((label, i) => ({ slug: String(i), label })),
    metrics: [['Assigned Members', '12', 'One active team'], ['On-track KPIs', '18', 'Observed'], ['Needs Investigation', '03', 'Warning or critical'], ['Open Alerts', '04', '2 need acknowledgement']],
  },
  member: {
    label: 'Member', subtitle: 'Personal KPI performance · own/authorized data only',
    navigation: ['My Dashboard', 'My KPIs', 'My Activities', 'My Alerts', 'Root Cause & Follow-Up', 'My Evidence', 'My Reports', 'AI Insights', 'Notifications', 'Improvement Actions', 'Profile & Security'].map((label, i) => ({ slug: String(i), label })),
    metrics: [['My KPIs', '04', 'Direct assignments'], ['On Track', '02', 'Deterministic'], ['Warning', '01', 'Review needed'], ['No Data / Stale', '01', 'Data availability']],
  },
};

function initialRoute(): { role: Role; page: string } {
  const parts = window.location.hash.replace(/^#\/?/, '').split('/');
  const role = parts[0] as Role;
  return { role: Object.hasOwn(roles, role) ? role : 'admin', page: parts[1] || '0' };
}
function App() {
  const [route, setRoute] = useState(initialRoute);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    const sync = () => { setRoute(initialRoute()); setMenuOpen(false); };
    window.addEventListener('hashchange', sync);
    if (!window.location.hash) window.location.hash = '/admin/0';
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  const details = roles[route.role];
  const page = details.navigation.find(n => n.slug === route.page) ?? details.navigation[0];
  const isDashboard = page.slug === '0';
  const navigate = (role: Role, slug = '0') => { window.location.hash = '/' + role + '/' + slug; setRoute({ role, page: slug }); setMenuOpen(false); };
  return (
    <div className="app-shell">
      <aside className={'sidebar ' + (menuOpen ? 'sidebar-open' : '')} aria-label={details.label + ' navigation'}>
        <div className="brand"><div className="brand-mark">N</div><div><strong>NUWERAA</strong><small>{details.label.toUpperCase()} WORKSPACE</small></div></div>
        <div className="scope-label">{route.role === "admin" ? "Assigned scope · 3 Units" : "DEMO WORKSPACE"} <span>{route.role === "admin" ? "Preview data · not authenticated" : "Not authenticated"}</span></div>
        <nav className="nav-list">
          {details.navigation.map(item => <a key={item.slug} href={'#/' + route.role + '/' + item.slug} onClick={() => setMenuOpen(false)} aria-current={page.slug === item.slug ? 'page' : undefined}>{item.label}</a>)}
        </nav>
        <div className="sidebar-footer">TEAM SMIST · UI IMPLEMENTATION<br />Sample data only · No live permissions</div>
      </aside>
      {menuOpen && <button type="button" className="mobile-scrim" onClick={() => setMenuOpen(false)} aria-label="Close navigation" />}
      <main className="workspace">
        <header className="topbar">
          <button type="button" className="menu-toggle" onClick={() => setMenuOpen(x => !x)} aria-label="Toggle navigation">☰</button>
          <div className="breadcrumbs">NUWERAA / {details.label} / {page.label}</div>
          <label className="role-select">Preview role <select aria-label="Preview role (demo only)" value={route.role} onChange={e => navigate(e.target.value as Role)}>{(Object.keys(roles) as Role[]).map(role => <option key={role} value={role}>{roles[role].label}</option>)}</select></label>
        </header>
        <div className="main-content">
          <div className="page-heading"><div><div className="eyebrow">ROLE-SCOPED PREVIEW · MOCK DATA</div><h1>{page.label}</h1><p>{isDashboard ? details.subtitle : "UI placeholder: this workflow will follow the approved role blueprint."}</p></div><div className="heading-actions"><span className="scope-badge">{details.label} · Demo</span>{route.role === "admin" && isDashboard && <button type="button" className="primary-action" onClick={() => navigate("admin","2")}>Manage teams</button>}</div></div>
          {isDashboard ? <>
            <section className="metrics" aria-label="KPI summary">{details.metrics.map(([label, value, note]) => <article className="metric-card" key={label}><div className="metric-label">{label}</div><div className="metric-value">{value}</div><div className="metric-note">{note}</div><div className={"metric-underline " + (label.toLowerCase().includes("critical") ? "metric-critical" : "")} /></article>)}</section>
            <div className="content-grid">
              {route.role === "admin" ? <>
                <section className="surface"><div className="surface-header"><h2>KPI status distribution</h2><span>Sample observations</span></div>
                  <div className="distribution">{([["ON_TRACK","24","green"],["WARNING","08","amber"],["CRITICAL","03","red"],["NO_DATA","02","gray"],["STALE","01","gray"]] as const).map(([label,value,tone]) => <div className="distribution-row" key={label}><span><i className={"dot "+tone}/>{label}</span><strong>{value}</strong></div>)}</div>
                  <p className="data-quality-note">NO_DATA and STALE reflect input availability, not poor performance.</p>
                </section>
                <section className="surface"><div className="surface-header"><h2>Management priorities</h2><span>Preview</span></div><div className="priority-list">
                  <button type="button" onClick={() => navigate("admin","10")}>2 alerts pending your acknowledgement <span>View alerts</span></button>
                  <button type="button" onClick={() => navigate("admin","4")}>3 pending user invitations <span>Invite users</span></button>
                  <button type="button" onClick={() => navigate("admin","12")}>Review team transfer requests <span>Team transfers</span></button>
                  <button type="button" onClick={() => navigate("admin","9")}>Review source quality and freshness <span>Data quality</span></button>
                </div></section>
              </> : <>
                <section className="surface"><div className="surface-header"><h2>{route.role === 'member' ? 'My KPI overview' : route.role === 'team-leader' ? 'Team performance trend' : 'KPI status overview'}</h2><span>Sample observations</span></div>
                  <div className="status-list"><div><span><i className="dot green" /> ON_TRACK</span><strong>Deterministic KPI result</strong></div><div><span><i className="dot amber" /> WARNING</span><strong>Review threshold</strong></div><div><span><i className="dot red" /> CRITICAL</span><strong>Needs attention</strong></div><div><span><i className="dot gray" /> NO_DATA / STALE</span><strong>Input availability issue</strong></div></div>
                </section>
                <section className="surface"><div className="surface-header"><h2>{route.role === 'member' ? 'My authorized alerts' : 'Priority work queue'}</h2><span>Preview</span></div><div className="queue-item"><strong>Alert acknowledgement</strong><p>Open · Awaiting authorized action</p></div><div className="queue-item"><strong>Data source freshness</strong><p>STALE is not poor performance</p></div><button type="button" className="secondary-action" onClick={() => navigate(route.role, route.role === 'member' ? '3' : route.role === 'super-admin' ? '10' : '3')}>View alerts</button></section>
              </>}
            </div>
          </> : <section className="surface placeholder"><h2>{page.label}</h2><p>Navigation is connected. Forms, domain interactions and API-backed data will be implemented against the matching Figma screen and approved authorization rules.</p><button type="button" className="secondary-action" onClick={() => navigate(route.role)}>Back to dashboard</button></section>}
          <p className="demo-note">Design implementation preview only. Role switching does not grant access. The backend must enforce Role + Scope + Permission, tenant isolation and MFA.</p>
        </div>
      </main>
    </div>
  );
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
