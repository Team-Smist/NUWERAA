import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import { Onboarding } from './Onboarding';

type Role = 'super-admin' | 'admin' | 'team-leader' | 'member';
type NavItem = { slug: string; label: string };
const roles: Record<Role, { label: string; subtitle: string; navigation: NavItem[]; metrics: [string, string, string][] }> = {
  'super-admin': {
    label: 'Super Admin', subtitle: 'Organization-wide governance and source health',
    navigation: ['Overview Dashboard', 'Organization Profile', 'Organization Structure', 'Admins & Invitations', 'KPI Library / Definitions', 'KPI Assignments & Targets', 'Data Sources', 'Semantic Mappings', 'Data Quality / Source Health', 'Access & Security', 'Alerts & Escalation', 'Root-Cause Categories', 'Reports & Exports', 'Audit Log', 'Profile / Session'].map((label, i) => ({ slug: String(i), label })),
    metrics: [['Total KPI assignments', '128', 'Across assigned scopes'], ['On-track KPIs', '96', 'Status not target-missed'], ['Active sources', '08', 'Source health governed'], ['Open alerts', '06', 'Requires oversight']],
  },
  admin: {
    label: 'Admin', subtitle: 'Your assigned operational performance',
    navigation: ['Overview Dashboard', 'Organization Scope', 'Team Management', 'User Management', 'Invite Users', 'KPI Monitoring', 'KPI Assignments & Targets', 'Data Sources', 'Semantic Mapping', 'Data Quality', 'Alerts & Escalations', 'Root-Cause Management', 'Team Transfers', 'Reports & Exports', 'AI Insights', 'Notifications', 'Profile & Security'].map((label, i) => ({ slug: String(i), label })),
    metrics: [['Assigned Teams', '08', 'Authorized scope'], ['On-track KPIs', '24', 'Deterministic'], ['Critical KPIs', '03', 'Requires review'], ['Open Alerts', '06', 'Awaiting action']],
  },
  'team-leader': {
    label: 'Team Leader', subtitle: 'Team performance and priority follow-up',
    navigation: ['My Team Workspace', 'Team Performance', 'Members', 'Team Activities', 'Alerts', 'Root Cause & Follow-Up', 'Transfer Requests', 'Reports', 'Notifications', 'Profile & Security'].map((label, i) => ({ slug: String(i), label })),
    metrics: [['Assigned KPIs', '12', 'Assigned team only'], ['On-track KPIs', '07', 'Observed'], ['Warning KPIs', '02', 'Needs review'], ['Open Alerts', '04', '2 need acknowledgement']],
  },
  member: {
    label: 'Member', subtitle: 'Personal KPI performance · own/authorized data only',
    navigation: ['My Dashboard', 'My KPIs', 'My Alerts', 'Root Cause & Follow-Up', 'My Context & Evidence', 'My Activities', 'Notifications', 'Reports', 'Profile & Security', 'My History', 'AI Explanation'].map((label, i) => ({ slug: String(i), label })),
    metrics: [['My KPIs', '04', 'Direct assignments'], ['On Track', '02', 'Deterministic'], ['Warning', '01', 'Review needed'], ['No Data / Stale', '01', 'Data availability']],
  },
};


type KPIStatus = 'ON_TRACK' | 'WARNING' | 'CRITICAL' | 'NO_DATA' | 'STALE';
type DemoKpi = { name: string; observation: string; status: KPIStatus; target: string };
const adminKpis: DemoKpi[] = [
  {name:'Ticket resolution',observation:'96.8%',status:'ON_TRACK',target:'≥95%'},
  {name:'Cycle time',observation:'21.4h',status:'WARNING',target:'≤20h'},
  {name:'Accuracy',observation:'91.0%',status:'CRITICAL',target:'≥97%'},
  {name:'Activity review freshness',observation:'—',status:'STALE',target:'≤24h'},
  {name:'Documentation completeness',observation:'—',status:'NO_DATA',target:'≥98%'},
];
const memberKpis: DemoKpi[] = [
  {name:'Escalation timeliness',observation:'96.8% · v3',status:'ON_TRACK',target:'≥95%'},
  {name:'Follow-up closure',observation:'88.0% · v2',status:'WARNING',target:'≥90%'},
  {name:'Documentation accuracy',observation:'98.2% · v1',status:'ON_TRACK',target:'≥97%'},
  {name:'Activity review freshness',observation:'— · v2',status:'STALE',target:'≤24h'},
];
const teamAlerts = [
  {id:'ALT-214',kpi:'Response time',severity:'Critical',status:'OPEN',age:'47 min',action:'Acknowledge'},
  {id:'ALT-209',kpi:'Quality rate',severity:'Warning',status:'ACKNOWLEDGED',age:'3 h',action:'Investigate'},
  {id:'ALT-201',kpi:'Freshness',severity:'Data quality',status:'OPEN',age:'18 min',action:'View context'},
  {id:'ALT-196',kpi:'Response time',severity:'Critical',status:'RESOLVED',age:'Archived',action:'View details'},
];
function MockKpiScreen({role}:{role:'admin'|'member'}){
  const [search,setSearch]=useState('');
  const [status,setStatus]=useState('ALL');
  const [selected,setSelected]=useState<DemoKpi|null>(null);
  const records=role==='admin'?adminKpis:memberKpis;
  const shown=records.filter(k=>k.name.toLowerCase().includes(search.toLowerCase()) && (status==='ALL'||k.status===status));
  return <div className="screen-stack">
    <section className="metrics screen-metrics" aria-label="KPI summary">{(role==='admin'?[['Monitored KPIs','38'],['ON_TRACK','24'],['WARNING','08'],['CRITICAL','03']]:[['ASSIGNED','04'],['CURRENT DATA','03'],['STALE','01'],['NO DATA','00']]).map(([title,value])=><article key={title} className="metric-card"><div className="metric-label">{title}</div><div className="metric-value">{value}</div><div className="metric-underline"/></article>)}</section>
    <section className="surface"><div className="surface-header"><h2>{role==='admin'?'Scoped KPI observations':'Assigned KPIs'}</h2><span>{role==='admin'?'Deterministic results · assigned scope':'Member account · authorized data only'}</span></div>
      <div className="screen-filters"><label>Search KPI<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="KPI name" /></label><label>Status<select value={status} onChange={e=>setStatus(e.target.value)}>{['ALL','ON_TRACK','WARNING','CRITICAL','NO_DATA','STALE'].map(x=><option key={x} value={x}>{x}</option>)}</select></label><span className="filter-count">{shown.length} matching demo records</span></div>
      <div className="table-scroll"><table className="data-table"><thead><tr><th>KPI</th><th>Observation</th><th>Target</th><th>Status</th><th>Action</th></tr></thead><tbody>{shown.map(k=><tr key={k.name}><td><strong>{k.name}</strong></td><td>{k.observation}</td><td>{k.target}</td><td><span className={'status-pill status-'+k.status.toLowerCase()}>{k.status}</span></td><td><button type="button" className="text-action" onClick={()=>setSelected(k)}>View detail</button></td></tr>)}</tbody></table></div>
      {shown.length===0&&<p className="empty-result">No results for the selected filters.</p>}
      {selected&&<div className="detail-panel"><div><strong>{selected.name}</strong><p>Observation: {selected.observation} · Target: {selected.target} · Status: {selected.status}</p><p>Preview only. Formula version, observation history and provenance require backend integration.</p></div><button type="button" className="secondary-action" onClick={()=>setSelected(null)}>Close detail</button></div>}
    </section>
    <section className="surface note-surface"><h2>{role==='admin'?'Observation history and calculation policy':'Data scope and freshness'}</h2><p>Formula calculation is deterministic. Missing required inputs → NO_DATA; outdated inputs → STALE. AI explanations cannot change KPI truth. Values shown are illustrative.</p></section>
  </div>;
}
function TeamAlertScreen(){
  const [search,setSearch]=useState('');
  const [state,setState]=useState('ALL');
  const [selected,setSelected]=useState<(typeof teamAlerts)[number]|null>(null);
  const shown=teamAlerts.filter(a=>(a.id+' '+a.kpi+' '+a.severity).toLowerCase().includes(search.toLowerCase())&&(state==='ALL'||a.status===state));
  return <div className="screen-stack">
    <section className="metrics screen-metrics">{[['OPEN','04'],['ACKNOWLEDGED','06'],['RESOLVED','12']].map(([name,value])=><article className="metric-card" key={name}><div className="metric-label">{name}</div><div className="metric-value">{value}</div><div className="metric-underline"/></article>)}</section>
    <section className="surface"><div className="surface-header"><h2>Assigned Team alerts</h2><span>Open → Acknowledged → Resolved</span></div><p className="screen-description">Acknowledge, investigate and resolve within authorization. This is a read-only workflow preview.</p>
      <div className="screen-filters"><label>Search alerts<input type="search" placeholder="KPI, severity or alert ID" value={search} onChange={e=>setSearch(e.target.value)}/></label><label>State<select value={state} onChange={e=>setState(e.target.value)}>{['ALL','OPEN','ACKNOWLEDGED','RESOLVED'].map(x=><option key={x}>{x}</option>)}</select></label><span className="filter-count">{shown.length} matching demo alerts</span></div>
      <div className="table-scroll"><table className="data-table"><thead><tr><th>Alert / KPI</th><th>Severity</th><th>State</th><th>Age / timer</th><th>Action</th></tr></thead><tbody>{shown.map(a=><tr key={a.id}><td><strong>{a.id}</strong><div className="subtle-text">{a.kpi}</div></td><td>{a.severity}</td><td><span className={'status-pill alert-'+a.status.toLowerCase()}>{a.status}</span></td><td>{a.age}</td><td><button type="button" className="text-action" onClick={()=>setSelected(a)}>{a.action} →</button></td></tr>)}</tbody></table></div>
      {shown.length===0&&<p className="empty-result">No matching alerts.</p>}
      {selected&&<div className="detail-panel"><div><strong>{selected.id} · {selected.kpi}</strong><p>{selected.severity} · {selected.status} · {selected.age}</p><p>Demo detail only: acknowledgment, escalation and resolution require backend authorization, mandatory follow-up and audit.</p></div><button type="button" className="secondary-action" onClick={()=>setSelected(null)}>Close detail</button></div>}
    </section><section className="surface note-surface"><h2>Escalation policy</h2><p>Notify Team Leader immediately. Escalate after 60 minutes without acknowledgement to the assigned Admin, then after another 4 hours to Super Admin. Backend UTC timers and authorization required.</p></section>
  </div>;
}

function initialRoute(): { role: Role; page: string } {
  const parts = window.location.hash.replace(/^#\/?/, '').split('/');
  const role = (parts[0] === 'preview' ? parts[1] : 'admin') as Role;
  return { role: Object.hasOwn(roles, role) ? role : 'admin', page: (parts[0] === 'preview' ? parts[2] : '0') || '0' };
}
function App() {
  const [route, setRoute] = useState(initialRoute);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    const sync = () => { setRoute(initialRoute()); setMenuOpen(false); };
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  const previewMode = import.meta.env.DEV && window.location.hash.startsWith('#/preview/');
  const details = roles[route.role];
  const page = details.navigation.find(n => n.slug === route.page) ?? details.navigation[0];
  const isDashboard = page.slug === '0';
  const navigate = (role: Role, slug = '0') => { window.location.hash = '/preview/' + role + '/' + slug; setRoute({ role, page: slug }); setMenuOpen(false); };
  if (!previewMode) return <Onboarding />;
  return (
    <div className={"app-shell role-" + route.role}>
      <aside className={'sidebar ' + (menuOpen ? 'sidebar-open' : '')} aria-label={details.label + ' navigation'}>
        <div className="brand"><div className="brand-mark">N</div><div><strong>NUWERAA</strong><small>{details.label.toUpperCase()} WORKSPACE</small></div></div>
        <div className="scope-label">{route.role === "admin" ? "Assigned scope · 3 Units" : route.role === "team-leader" ? "ASSIGNED TEAM" : route.role === "member" ? "MY AUTHORIZED SCOPE" : "ORGANIZATION-WIDE SCOPE"} <span>Preview data · not authenticated</span></div>
        <nav className="nav-list">
          {details.navigation.map(item => <a key={item.slug} href={'#/preview/' + route.role + '/' + item.slug} onClick={() => setMenuOpen(false)} aria-current={page.slug === item.slug ? 'page' : undefined}>{item.label}</a>)}
        </nav>
        <div className="sidebar-footer">TEAM SMIST · UI IMPLEMENTATION<br />Sample data only · No live permissions</div>
      </aside>
      {menuOpen && <button type="button" className="mobile-scrim" onClick={() => setMenuOpen(false)} aria-label="Close navigation" />}
      <main className="workspace">
        <header className="topbar">
          <button type="button" className="menu-toggle" onClick={() => setMenuOpen(x => !x)} aria-label="Toggle navigation">☰</button>
          <div className="breadcrumbs">NUWERAA / {details.label} / {page.label}</div>
          <div className="preview-nav"><a href="#/welcome">Back to onboarding</a>{(Object.keys(roles) as Role[]).map(r => <a key={r} className={r === route.role ? "preview-active" : ""} href={"#/preview/" + r + "/0"}>{roles[r].label}</a>)}</div>
        </header>
        <div className="main-content">
          <div className="page-heading"><div><div className="eyebrow">ROLE-SCOPED PREVIEW · MOCK DATA</div><h1>{page.label}</h1><p>{isDashboard ? details.subtitle : "UI placeholder: this workflow will follow the approved role blueprint."}</p></div><div className="heading-actions"><span className="scope-badge">{details.label} · Demo</span>{route.role === "admin" && isDashboard && <button type="button" className="primary-action" onClick={() => navigate("admin","2")}>Manage teams</button>}</div></div>
          {route.role === 'admin' && route.page === '5' ? <MockKpiScreen role="admin" /> : route.role === 'member' && route.page === '1' ? <MockKpiScreen role="member" /> : route.role === 'team-leader' && route.page === '4' ? <TeamAlertScreen /> : isDashboard ? <>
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
              </> : route.role === "super-admin" ? <>
                <section className="surface"><div className="surface-header"><h2>KPI status distribution</h2><span>Governance overview</span></div><div className="distribution">{([["ON_TRACK","96","green"],["WARNING","16","amber"],["CRITICAL","06","red"],["NO_DATA","07","gray"],["STALE","03","gray"]] as const).map(([label,value,tone]) => <div className="distribution-row" key={label}><span><i className={"dot "+tone}/>{label}</span><strong>{value}</strong></div>)}</div><p className="data-quality-note">Status is independent of TARGET_MISSED. Values illustrative.</p></section>
                <section className="surface"><div className="surface-header"><h2>Organization governance</h2><span>Source quality is separate</span></div><div className="priority-list"><button onClick={() => navigate("super-admin","8")}>Data quality and source health <span>Review sources</span></button><button onClick={() => navigate("super-admin","4")}>KPI definitions and formulas <span>Open library</span></button><button onClick={() => navigate("super-admin","10")}>Alerts and escalation <span>Open alerts</span></button><button onClick={() => navigate("super-admin","13")}>Audit activity <span>Audit log</span></button></div></section>
              </> : route.role === "team-leader" ? <>
                <section className="surface"><div className="surface-header"><h2>Team performance trend</h2><span>Last 12 reporting periods · demo</span></div><div className="trend-bars" aria-label="Illustrative team KPI trend">{[45,52,56,48,64,60,68,72,70,79,83,90].map((value,i)=><div key={i} className="trend-bar"><div style={{height:value+"%"}}/><small>{i+1}</small></div>)}</div><div className="surface-header inner-header"><h2>Team activities</h2><button className="text-action" onClick={() => navigate("team-leader","3")}>View activities</button></div><div className="queue-item">Recent assignments · team-scoped demonstration</div></section>
                <section className="surface"><div className="surface-header"><h2>My priority work queue</h2><span>Due / owner / action</span></div><div className="priority-list"><button onClick={() => navigate("team-leader","4")}>ACKNOWLEDGE <span>Open alerts</span></button><button onClick={() => navigate("team-leader","4")}>ESCALATION DUE <span>Review</span></button><button onClick={() => navigate("team-leader","5")}>BLOCKED FOLLOW-UP <span>Root cause</span></button><button onClick={() => navigate("team-leader","6")}>TRANSFER RESPONSE <span>Transfers</span></button></div><div className="ai-advisory">AI team summary · advisory only. AI does not determine KPI truth.</div></section>
              </> : route.role === "member" ? <>
                <section className="surface"><div className="surface-header"><h2>My KPI performance</h2><span>Own / authorized observations</span></div><div className="distribution">{([["ON_TRACK","02","green"],["WARNING","01","amber"],["STALE","01","gray"]] as const).map(([label,value,tone]) => <div className="distribution-row" key={label}><span><i className={"dot "+tone}/>{label}</span><strong>{value}</strong></div>)}</div><p className="data-quality-note">Activity review freshness · sample source timestamp</p><button className="secondary-action" onClick={() => navigate("member","1")}>My KPI details →</button></section>
                <section className="surface"><div className="surface-header"><h2>My next actions</h2><span>Authorized scope only</span></div><div className="queue-item"><strong>Alert ALT-214</strong><p>OPEN · acknowledge only if permitted</p><button className="text-action" onClick={() => navigate("member","2")}>View alert →</button></div><div className="queue-item"><strong>Activity ACT-1048</strong><p>Own activity · demo only</p><button className="text-action" onClick={() => navigate("member","5")}>View activity →</button></div><div className="ai-advisory">Own KPI insights · advisory only</div></section>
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
