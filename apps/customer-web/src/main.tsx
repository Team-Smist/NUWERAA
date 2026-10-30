import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import { Onboarding } from './Onboarding';
import { RoleScreen } from './RoleScreens';
import { roles, type Role } from './roleConfig';
import { MockKpiScreen, TeamAlertScreen } from './KpiAlertScreens';
import { SuperAdminSetup } from './SuperAdminSetup';
import { SuperAdminConfiguration } from './SuperAdminConfiguration';
import { FirstTimeSetup } from './FirstTimeSetup';
import { TeamLeaderPerformance, MemberHistory } from './PersonalPages';
import { WorkflowDetails } from './WorkflowDetails';
import { CaseAdminFlows } from './CaseAdminFlows';
import { GovernanceForms, type GovernanceForm } from './GovernanceForms';
import { ManagementFlows, type ManagementPage } from './ManagementFlows';
import { allowedPreviewRoute, dedicatedTitles } from './routeAccess';
import { GovernancePage } from './GovernancePages';
import { OperationsPage } from './OperationsPages';
import { ServicePage } from './ServicePages';
import { AppShell } from './AppShell';
import { AiExplanation } from './AiExplanation';
import { KpiStatusChart, adminStatus, superStatus } from './KpiCharts';
import { TeamTrendChart } from './TeamTrendChart';

function initialRoute(): { role: Role; page: string } {
  const parts = window.location.hash.replace(/^#\/?/, '').split('/');
  const role = (parts[0] === 'preview' ? parts[1] : 'admin') as Role;
  return {
    role: Object.hasOwn(roles, role) ? role : 'admin',
    page: (parts[0] === 'preview' ? parts[2] : '0') || '0',
  };
}
function App() {
  const [route, setRoute] = useState(initialRoute);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    const sync = () => {
      setRoute(initialRoute());
      setMenuOpen(false);
    };
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  const previewMode =
    import.meta.env.DEV && window.location.hash.startsWith('#/preview/');
  const details = roles[route.role];
  const routeAllowed = allowedPreviewRoute(route.role, route.page);
  const page = details.navigation.find((n) => n.slug === route.page) ?? {
    slug: route.page,
    label: dedicatedTitles[route.page] ?? 'Access Denied',
  };
  const isDashboard = page.slug === '0';
  const navigate = (role: Role, slug = '0') => {
    window.location.hash = '/preview/' + role + '/' + slug;
    setRoute({ role, page: slug });
    setMenuOpen(false);
  };
  if (!previewMode) return <Onboarding />;
  return (
    <AppShell
      route={route}
      details={details}
      page={page}
      menuOpen={menuOpen}
      setMenuOpen={setMenuOpen}
      navigate={navigate}
      isDashboard={isDashboard}
    >
      {routeAllowed &&
      (route.page === 'ai-explanation' ||
        (route.role === 'admin' && route.page === '14') ||
        (route.role === 'member' && route.page === '10')) ? (
        <AiExplanation role={route.role} onBack={() => navigate(route.role, '0')} />
      ) : routeAllowed &&
        ((route.role === 'super-admin' && ['10', '11', '14'].includes(route.page)) ||
          (route.role === 'admin' && ['10', '11', '15', '16'].includes(route.page)) ||
          (route.role === 'team-leader' && ['5', '7', '8', '9'].includes(route.page)) ||
          (route.role === 'member' && ['2', '3', '6', '7', '8'].includes(route.page))) ? (
        <ServicePage
          role={route.role}
          kind={
            (['11'].includes(route.page) && route.role === 'super-admin') ||
            (route.role === 'admin' && route.page === '11') ||
            (route.role === 'team-leader' && route.page === '5') ||
            (route.role === 'member' && route.page === '3')
              ? 'causes'
              : (route.role === 'super-admin' && route.page === '10') ||
                  (route.role === 'admin' && route.page === '10') ||
                  (route.role === 'member' && route.page === '2')
                ? 'alerts'
                : (route.role === 'admin' && route.page === '15') ||
                    (route.role === 'team-leader' && route.page === '8') ||
                    (route.role === 'member' && route.page === '6')
                  ? 'notifications'
                  : (route.role === 'admin' && route.page === '16') ||
                      (route.role === 'team-leader' && route.page === '9') ||
                      (route.role === 'member' && route.page === '8') ||
                      (route.role === 'super-admin' && route.page === '14')
                    ? 'security'
                    : 'reports'
          }
          onNavigate={(slug) => navigate(route.role, slug)}
        />
      ) : routeAllowed &&
        ((route.role === 'super-admin' && ['6', '7', '8', '12'].includes(route.page)) ||
          (route.role === 'admin' && ['4', '7', '8', '9', '13'].includes(route.page))) ? (
        <OperationsPage
          kind={
            route.role === 'super-admin'
              ? route.page === '6'
                ? 'sources'
                : route.page === '7'
                  ? 'mapping'
                  : route.page === '8'
                    ? 'quality'
                    : 'reports'
              : route.page === '4'
                ? 'invites'
                : route.page === '7'
                  ? 'sources'
                  : route.page === '8'
                    ? 'mapping'
                    : route.page === '9'
                      ? 'quality'
                      : 'reports'
          }
          onAction={() =>
            navigate(
              route.role,
              route.role === 'super-admin'
                ? route.page === '6'
                  ? 'configure-source'
                  : '15'
                : route.page === '4'
                  ? 'user-invite'
                  : route.page === '7'
                    ? 'source-config'
                    : route.page === '8'
                      ? 'mapping-config'
                      : route.page === '9'
                        ? 'quality-config'
                        : '13',
            )
          }
        />
      ) : routeAllowed &&
        ((route.role === 'super-admin' && ['1', '2', '4'].includes(route.page)) ||
          (route.role === 'admin' && ['2', '3'].includes(route.page))) ? (
        <GovernancePage
          kind={
            route.role === 'super-admin'
              ? route.page === '1'
                ? 'org'
                : route.page === '2'
                  ? 'structure'
                  : 'kpi'
              : route.page === '2'
                ? 'teams'
                : 'users'
          }
          onAction={() =>
            navigate(
              route.role,
              route.role === 'super-admin'
                ? route.page === '4'
                  ? 'kpi-definition'
                  : route.page === '2'
                    ? 'configure-structure'
                    : '15'
                : route.page === '2'
                  ? 'team-create'
                  : 'user-invite',
            )
          }
        />
      ) : !routeAllowed ? (
        <section className="surface" role="alert">
          <h2>Access Denied</h2>
          <p>
            This page is not available to the selected role preview. No data was revealed
            or changed.
          </p>
          <button
            type="button"
            className="secondary-action"
            onClick={() => navigate(route.role, '0')}
          >
            Back to dashboard
          </button>
        </section>
      ) : [
          'transfer-request',
          'transfer-review',
          'member-comment',
          'member-kpi-context',
          'root-category',
        ].includes(route.page) &&
        ((route.role === 'team-leader' && route.page === 'transfer-request') ||
          (route.role === 'admin' &&
            ['transfer-review', 'root-category'].includes(route.page)) ||
          (route.role === 'member' &&
            ['member-comment', 'member-kpi-context'].includes(route.page)) ||
          (route.role === 'super-admin' && route.page === 'root-category')) ? (
        <ManagementFlows
          kind={route.page as ManagementPage}
          onBack={() =>
            navigate(
              route.role,
              route.role === 'team-leader'
                ? '6'
                : route.role === 'admin'
                  ? route.page === 'root-category'
                    ? '11'
                    : '12'
                  : route.role === 'super-admin'
                    ? '11'
                    : '4',
            )
          }
        />
      ) : (route.role === 'super-admin' && route.page === 'kpi-definition') ||
        (route.role === 'admin' &&
          [
            'target-edit',
            'source-config',
            'mapping-config',
            'quality-config',
            'scope-detail',
          ].includes(route.page)) ? (
        <GovernanceForms
          kind={
            (route.page === 'kpi-definition'
              ? 'definition'
              : route.page === 'target-edit'
                ? 'target'
                : route.page === 'source-config'
                  ? 'source'
                  : route.page === 'mapping-config'
                    ? 'mapping'
                    : route.page === 'quality-config'
                      ? 'quality'
                      : 'scope') as GovernanceForm
          }
          onClose={() =>
            navigate(
              route.role,
              route.role === 'super-admin'
                ? '4'
                : route.page === 'target-edit'
                  ? '6'
                  : route.page === 'source-config'
                    ? '7'
                    : route.page === 'mapping-config'
                      ? '8'
                      : route.page === 'quality-config'
                        ? '9'
                        : '1',
            )
          }
        />
      ) : (route.role === 'member' &&
          ['alert-detail', 'alert-ack'].includes(route.page)) ||
        (route.role === 'team-leader' &&
          ['alert-detail', 'followup', 'resolve'].includes(route.page)) ||
        (route.role === 'admin' &&
          ['team-create', 'user-invite'].includes(route.page)) ? (
        <CaseAdminFlows
          screen={
            route.role === 'member'
              ? route.page === 'alert-ack'
                ? 'member-ack'
                : 'member-alert'
              : route.role === 'team-leader'
                ? route.page === 'followup'
                  ? 'tl-followup'
                  : route.page === 'resolve'
                    ? 'tl-resolve'
                    : 'tl-alert'
                : route.page === 'team-create'
                  ? 'admin-team'
                  : 'admin-invite'
          }
          navigate={(slug) => navigate(route.role, slug)}
        />
      ) : route.role === 'member' &&
        ['kpi-detail', 'kpi-history', 'evidence-upload'].includes(route.page) ? (
        <WorkflowDetails
          page={
            route.page === 'kpi-history'
              ? 'history'
              : route.page === 'evidence-upload'
                ? 'evidence'
                : 'kpi'
          }
          navigate={(slug) => navigate('member', slug)}
        />
      ) : route.role === 'team-leader' &&
        ['activity-create', 'investigate'].includes(route.page) ? (
        <WorkflowDetails
          page={route.page === 'activity-create' ? 'activity' : 'investigation'}
          navigate={(slug) => navigate('team-leader', slug)}
        />
      ) : route.role === 'team-leader' && route.page === '10' ? (
        <TeamLeaderPerformance />
      ) : route.role === 'member' && route.page === '9' ? (
        <MemberHistory />
      ) : route.role === 'super-admin' && route.page === 'first-time-setup' ? (
        <FirstTimeSetup navigate={(slug) => navigate('super-admin', slug)} />
      ) : route.role === 'super-admin' &&
        ['configure-structure', 'configure-source'].includes(route.page) ? (
        <SuperAdminConfiguration
          mode={route.page === 'configure-structure' ? 'structure' : 'source'}
          navigate={(slug) => navigate('super-admin', slug)}
        />
      ) : route.role === 'super-admin' && ['15', '16', '17'].includes(route.page) ? (
        <SuperAdminSetup
          kind={
            route.page === '15' ? 'setup' : route.page === '16' ? 'monitoring' : 'launch'
          }
          navigate={(slug) => navigate('super-admin', slug)}
        />
      ) : route.role === 'admin' && route.page === '5' ? (
        <MockKpiScreen role="admin" />
      ) : route.role === 'member' && route.page === '1' ? (
        <MockKpiScreen role="member" />
      ) : route.role === 'team-leader' && route.page === '4' ? (
        <TeamAlertScreen />
      ) : isDashboard ? (
        <>
          <section className="metrics" aria-label="KPI summary">
            {details.metrics.map(([label, value, note]) => (
              <article className="metric-card" key={label}>
                <div className="metric-label">{label}</div>
                <div className="metric-value">{value}</div>
                <div className="metric-note">{note}</div>
                <div
                  className={
                    'metric-underline ' +
                    (label.toLowerCase().includes('critical') ? 'metric-critical' : '')
                  }
                />
              </article>
            ))}
          </section>
          <div className="content-grid">
            {route.role === 'admin' ? (
              <>
                <section className="surface">
                  <div className="surface-header">
                    <h2>KPI status distribution</h2>
                    <span>Sample observations</span>
                  </div>
                  <KpiStatusChart
                    data={adminStatus}
                    defaultMode="donut"
                    showTitle={false}
                  />
                  <p className="data-quality-note">
                    NO_DATA and STALE reflect input availability, not poor performance.
                  </p>
                </section>
                <section className="surface">
                  <div className="surface-header">
                    <h2>Management priorities</h2>
                    <span>Preview</span>
                  </div>
                  <div className="priority-list">
                    <button type="button" onClick={() => navigate('admin', '10')}>
                      2 alerts pending your acknowledgement <span>View alerts</span>
                    </button>
                    <button type="button" onClick={() => navigate('admin', '4')}>
                      3 pending user invitations <span>Invite users</span>
                    </button>
                    <button type="button" onClick={() => navigate('admin', '7')}>
                      1 source requires connection retest <span>Data sources</span>
                    </button>
                    <button type="button" onClick={() => navigate('admin', '9')}>
                      Review source quality and freshness <span>Data quality</span>
                    </button>
                    <p className="data-quality-note">
                      KPI data is scoped to assigned units. Sample KPI counts are
                      illustrative, not live data.
                    </p>
                  </div>
                </section>
              </>
            ) : route.role === 'super-admin' ? (
              <>
                <section className="surface">
                  <div className="surface-header">
                    <h2>KPI status distribution</h2>
                    <span>Governance overview</span>
                  </div>
                  <KpiStatusChart
                    data={superStatus}
                    defaultMode="donut"
                    showTitle={false}
                  />
                  <p className="data-quality-note">
                    Status is independent of TARGET_MISSED. Values illustrative.
                  </p>
                </section>
                <section className="surface">
                  <div className="surface-header">
                    <h2>Organization governance</h2>
                    <span>Source quality is separate</span>
                  </div>
                  <div className="priority-list">
                    <button onClick={() => navigate('super-admin', '8')}>
                      Data quality and source health <span>Review sources</span>
                    </button>
                    <button onClick={() => navigate('super-admin', '4')}>
                      KPI definitions and formulas <span>Open library</span>
                    </button>
                    <button onClick={() => navigate('super-admin', '10')}>
                      Alerts and escalation <span>Open alerts</span>
                    </button>
                    <button onClick={() => navigate('super-admin', '13')}>
                      Audit activity <span>Audit log</span>
                    </button>
                  </div>
                </section>
              </>
            ) : route.role === 'team-leader' ? (
              <>
                <section className="surface">
                  <div className="surface-header">
                    <h2>Team performance trend</h2>
                    <span>Last 12 reporting periods · demo</span>
                  </div>
                  <TeamTrendChart />
                </section>

                <section className="surface">
                  <div className="surface-header">
                    <h2>My priority work queue</h2>
                    <span>Due / owner / action</span>
                  </div>
                  <div className="priority-list">
                    <button onClick={() => navigate('team-leader', '4')}>
                      ACKNOWLEDGE <span>Open alerts</span>
                    </button>
                    <button onClick={() => navigate('team-leader', '4')}>
                      ESCALATION DUE <span>Review</span>
                    </button>
                    <button onClick={() => navigate('team-leader', '5')}>
                      BLOCKED FOLLOW-UP <span>Root cause</span>
                    </button>
                    <button onClick={() => navigate('team-leader', '6')}>
                      TRANSFER RESPONSE <span>Transfers</span>
                    </button>
                  </div>
                  <div className="ai-advisory">
                    AI team summary · advisory only. AI does not determine KPI truth.
                  </div>
                </section>
                <div className="team-workspace-panels">
                  <section className="surface team-workspace-activities">
                    <div className="surface-header">
                      <h2>Team activities</h2>
                      <button
                        className="text-action"
                        onClick={() => navigate('team-leader', '3')}
                      >
                        View activities
                      </button>
                    </div>
                    <div className="role-data-table-wrap">
                      <table className="role-data-table">
                        <thead>
                          <tr>
                            <th>Activity</th>
                            <th>Owner</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td>Quality review</td>
                            <td>S. Perera</td>
                            <td>In progress</td>
                          </tr>
                          <tr>
                            <td>Weekly sync</td>
                            <td>A. Silva</td>
                            <td>Completed</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </section>
                  <section
                    className="surface team-workspace-followups"
                    aria-label="Pending follow-ups"
                  >
                    <div className="surface-header">
                      <h2>Pending follow-ups</h2>
                      <button
                        className="text-action"
                        onClick={() => navigate('team-leader', '5')}
                      >
                        View follow-ups
                      </button>
                    </div>
                    <div className="role-data-table-wrap">
                      <table className="role-data-table">
                        <thead>
                          <tr>
                            <th>Case</th>
                            <th>Owner</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td>Review escalation</td>
                            <td>A. Silva</td>
                            <td>Blocked</td>
                          </tr>
                          <tr>
                            <td>Validation checks</td>
                            <td>N. Fernando</td>
                            <td>In progress</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                    <p className="data-quality-note">
                      Mandatory remediation progress · assigned Team only. Follow-up
                      completion is verified before alert resolution.
                    </p>
                  </section>
                </div>
              </>
            ) : route.role === 'member' ? (
              <>
                <section className="surface">
                  <div className="surface-header">
                    <h2>My KPI performance</h2>
                    <span>Own / authorized observations</span>
                  </div>
                  <div className="member-kpi-summary">
                    {[
                      ['Escalation timeliness', '96.8% · target ≥95.0%', 'ON_TRACK'],
                      ['Follow-up closure', '88.0% · target ≥90.0%', 'WARNING'],
                      ['Documentation accuracy', '98.2% · target ≥97.0%', 'ON_TRACK'],
                      ['Activity review freshness', 'Last source Oct 12', 'STALE'],
                    ].map(([name, value, status]) => (
                      <div className="member-kpi-row" key={name}>
                        <div>
                          <strong>{name}</strong>
                          <small>{value}</small>
                        </div>
                        <span className={'status-pill status-' + status.toLowerCase()}>
                          {status}
                        </span>
                      </div>
                    ))}
                  </div>
                  <p className="data-quality-note">
                    Activity review freshness · sample source timestamp
                  </p>
                  <button
                    className="secondary-action"
                    onClick={() => navigate('member', '1')}
                  >
                    My KPI details →
                  </button>
                </section>
                <section className="surface">
                  <div className="surface-header">
                    <h2>My next actions</h2>
                    <span>Authorized scope only</span>
                  </div>
                  <div className="queue-item">
                    <strong>Alert ALT-214</strong>
                    <p>OPEN · acknowledge only if permitted</p>
                    <button
                      className="text-action"
                      onClick={() => navigate('member', '2')}
                    >
                      View alert →
                    </button>
                  </div>
                  <div className="queue-item">
                    <strong>Activity ACT-1048</strong>
                    <p>Own activity · demo only</p>
                    <button
                      className="text-action"
                      onClick={() => navigate('member', '5')}
                    >
                      View activity →
                    </button>
                  </div>
                  <div className="queue-item">
                    <strong>Follow-up FUP-062</strong>
                    <p>Read authorized improvement plan</p>
                    <button
                      className="text-action"
                      onClick={() => navigate('member', '3')}
                    >
                      View follow-up →
                    </button>
                  </div>
                  <div className="ai-advisory">Own KPI insights · advisory only</div>
                </section>
              </>
            ) : (
              <>
                <section className="surface">
                  <div className="surface-header">
                    <h2>
                      {route.role === 'member'
                        ? 'My KPI overview'
                        : route.role === 'team-leader'
                          ? 'Team performance trend'
                          : 'KPI status overview'}
                    </h2>
                    <span>Sample observations</span>
                  </div>
                  <div className="status-list">
                    <div>
                      <span>
                        <i className="dot green" /> ON_TRACK
                      </span>
                      <strong>Deterministic KPI result</strong>
                    </div>
                    <div>
                      <span>
                        <i className="dot amber" /> WARNING
                      </span>
                      <strong>Review threshold</strong>
                    </div>
                    <div>
                      <span>
                        <i className="dot red" /> CRITICAL
                      </span>
                      <strong>Needs attention</strong>
                    </div>
                    <div>
                      <span>
                        <i className="dot gray" /> NO_DATA / STALE
                      </span>
                      <strong>Input availability issue</strong>
                    </div>
                  </div>
                </section>
                <section className="surface">
                  <div className="surface-header">
                    <h2>
                      {route.role === 'member'
                        ? 'My authorized alerts'
                        : 'Priority work queue'}
                    </h2>
                    <span>Preview</span>
                  </div>
                  <div className="queue-item">
                    <strong>Alert acknowledgement</strong>
                    <p>Open · Awaiting authorized action</p>
                  </div>
                  <div className="queue-item">
                    <strong>Data source freshness</strong>
                    <p>STALE is not poor performance</p>
                  </div>
                  <button
                    type="button"
                    className="secondary-action"
                    onClick={() =>
                      navigate(
                        route.role,
                        route.role === 'member'
                          ? '3'
                          : route.role === 'super-admin'
                            ? '10'
                            : '3',
                      )
                    }
                  >
                    View alerts
                  </button>
                </section>
              </>
            )}
          </div>
        </>
      ) : (
        <RoleScreen role={route.role} title={page.label} />
      )}
    </AppShell>
  );
}
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
