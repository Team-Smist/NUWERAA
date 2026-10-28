import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import { Onboarding } from './Onboarding';
import { RoleScreen } from './RoleScreens';
import { roles, type Role } from './roleConfig';
import { MockKpiScreen, TeamAlertScreen } from './KpiAlertScreens';
import { SuperAdminSetup } from './SuperAdminSetup';
import { TeamLeaderPerformance, MemberHistory } from './PersonalPages';
import { WorkflowDetails } from './WorkflowDetails';
import { CaseAdminFlows } from './CaseAdminFlows';
import { GovernanceForms, type GovernanceForm } from './GovernanceForms';
import { ManagementFlows, type ManagementPage } from './ManagementFlows';
import { allowedPreviewRoute, dedicatedTitles } from './routeAccess';
import { GovernancePage } from './GovernancePages';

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
  const routeAllowed = allowedPreviewRoute(route.role, route.page);
  const page = details.navigation.find(n => n.slug === route.page) ?? { slug: route.page, label: dedicatedTitles[route.page] ?? 'Access Denied' };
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
          <div className="page-heading"><div><div className="eyebrow">ROLE-SCOPED PREVIEW · MOCK DATA</div><h1>{page.label}</h1><p>{isDashboard ? details.subtitle : "Frontend demonstration · backend integration and verification pending."}</p></div><div className="heading-actions"><span className="scope-badge">{details.label} · Demo</span>{route.role==='team-leader'&&route.page==='6'&&<button className="secondary-action" onClick={()=>navigate('team-leader','transfer-request')}>Request Transfer</button>}{route.role==='admin'&&route.page==='12'&&<button className="secondary-action" onClick={()=>navigate('admin','transfer-review')}>Review Transfer</button>}{route.role==='member'&&route.page==='4'&&<button className="secondary-action" onClick={()=>navigate('member','member-comment')}>Add Comment</button>}{route.role==='member'&&route.page==='1'&&<button className="secondary-action" onClick={()=>navigate('member','member-kpi-context')}>Add KPI Context</button>}{((route.role==='admin'&&route.page==='11')||(route.role==='super-admin'&&route.page==='11'))&&<button className="secondary-action" onClick={()=>navigate(route.role,'root-category')}>Manage Categories</button>}{route.role==='super-admin'&&route.page==='4'&&<button className="secondary-action" onClick={()=>navigate('super-admin','kpi-definition')}>Define KPI</button>}{route.role==='admin'&&(['1','6','7','8','9'].includes(route.page))&&<button className="secondary-action" onClick={()=>navigate('admin',({'1':'scope-detail','6':'target-edit','7':'source-config','8':'mapping-config','9':'quality-config'} as Record<string,string>)[route.page])}>{({'1':'Scope details','6':'Edit assignment target','7':'Configure source','8':'Configure mapping','9':'Quality rules'} as Record<string,string>)[route.page]}</button>}{route.role==='member'&&route.page==='2'&&<button className="secondary-action" onClick={()=>navigate('member','alert-detail')}>View alert detail</button>}{route.role==='team-leader'&&route.page==='4'&&<button className="secondary-action" onClick={()=>navigate('team-leader','alert-detail')}>View alert detail</button>}{route.role==='team-leader'&&route.page==='5'&&<button className="secondary-action" onClick={()=>navigate('team-leader','followup')}>Follow-up detail</button>}{route.role==='admin'&&route.page==='2'&&<button className="secondary-action" onClick={()=>navigate('admin','team-create')}>Create Team</button>}{route.role==='admin'&&route.page==='4'&&<button className="secondary-action" onClick={()=>navigate('admin','user-invite')}>Invite User</button>}{route.role==='member'&&route.page==='1'&&<button className="secondary-action" onClick={()=>navigate('member','kpi-detail')}>Open KPI detail</button>}{route.role==='member'&&route.page==='4'&&<button className="secondary-action" onClick={()=>navigate('member','evidence-upload')}>Upload evidence</button>}{route.role==='team-leader'&&route.page==='3'&&<button className="secondary-action" onClick={()=>navigate('team-leader','activity-create')}>Create activity</button>}{route.role==='team-leader'&&route.page==='5'&&<button className="secondary-action" onClick={()=>navigate('team-leader','investigate')}>Open investigation</button>}{route.role === "admin" && isDashboard && <button type="button" className="primary-action" onClick={() => navigate("admin","2")}>Manage teams</button>}</div></div>
          {routeAllowed && ((route.role==='super-admin' && ['1','2','4'].includes(route.page)) || (route.role==='admin' && ['2','3'].includes(route.page))) ? <GovernancePage kind={route.role==='super-admin'?(route.page==='1'?'org':route.page==='2'?'structure':'kpi'):(route.page==='2'?'teams':'users')} onAction={()=>navigate(route.role,route.role==='super-admin'?(route.page==='4'?'kpi-definition':route.page==='2'?'15':'1'):(route.page==='2'?'team-create':'user-invite'))} /> : !routeAllowed ? <section className="surface" role="alert"><h2>Access Denied</h2><p>This page is not available to the selected role preview. No data was revealed or changed.</p><button type="button" className="secondary-action" onClick={()=>navigate(route.role,'0')}>Back to dashboard</button></section> : (['transfer-request','transfer-review','member-comment','member-kpi-context','root-category'].includes(route.page) && ((route.role==='team-leader'&&route.page==='transfer-request')||(route.role==='admin'&&['transfer-review','root-category'].includes(route.page))||(route.role==='member'&&['member-comment','member-kpi-context'].includes(route.page))||(route.role==='super-admin'&&route.page==='root-category'))) ? <ManagementFlows kind={route.page as ManagementPage} onBack={()=>navigate(route.role,route.role==='team-leader'?'6':route.role==='admin'?(route.page==='root-category'?'11':'12'):route.role==='super-admin'?'11':'4')} /> : ((route.role==='super-admin'&&route.page==='kpi-definition')||(route.role==='admin'&&['target-edit','source-config','mapping-config','quality-config','scope-detail'].includes(route.page))) ? <GovernanceForms kind={(route.page==='kpi-definition'?'definition':route.page==='target-edit'?'target':route.page==='source-config'?'source':route.page==='mapping-config'?'mapping':route.page==='quality-config'?'quality':'scope') as GovernanceForm} onClose={()=>navigate(route.role,route.role==='super-admin'?'4':route.page==='target-edit'?'6':route.page==='source-config'?'7':route.page==='mapping-config'?'8':route.page==='quality-config'?'9':'1')} /> : ((route.role==='member'&&['alert-detail','alert-ack'].includes(route.page))||(route.role==='team-leader'&&['alert-detail','followup','resolve'].includes(route.page))||(route.role==='admin'&&['team-create','user-invite'].includes(route.page))) ? <CaseAdminFlows screen={route.role==='member'?(route.page==='alert-ack'?'member-ack':'member-alert'):route.role==='team-leader'?(route.page==='followup'?'tl-followup':route.page==='resolve'?'tl-resolve':'tl-alert'):(route.page==='team-create'?'admin-team':'admin-invite')} navigate={slug=>navigate(route.role,slug)} /> : route.role === 'member' && ['kpi-detail','kpi-history','evidence-upload'].includes(route.page) ? <WorkflowDetails page={route.page==='kpi-history'?'history':route.page==='evidence-upload'?'evidence':'kpi'} navigate={slug=>navigate('member',slug)} /> : route.role === 'team-leader' && ['activity-create','investigate'].includes(route.page) ? <WorkflowDetails page={route.page==='activity-create'?'activity':'investigation'} navigate={slug=>navigate('team-leader',slug)} /> : route.role === 'team-leader' && route.page === '10' ? <TeamLeaderPerformance /> : route.role === 'member' && route.page === '9' ? <MemberHistory /> : route.role === 'super-admin' && ['15','16','17'].includes(route.page) ? <SuperAdminSetup kind={route.page === '15' ? 'setup' : route.page === '16' ? 'monitoring' : 'launch'} navigate={slug => navigate('super-admin',slug)} /> : route.role === 'admin' && route.page === '5' ? <MockKpiScreen role="admin" /> : route.role === 'member' && route.page === '1' ? <MockKpiScreen role="member" /> : route.role === 'team-leader' && route.page === '4' ? <TeamAlertScreen /> : isDashboard ? <>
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
          </> : <RoleScreen role={route.role} title={page.label} />}
          <p className="demo-note">Design implementation preview only. Role switching does not grant access. The backend must enforce Role + Scope + Permission, tenant isolation and MFA.</p>
        </div>
      </main>
    </div>
  );
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
