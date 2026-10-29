import { PageActionPortal } from './PageActionPortal';
import { useMemo, useState } from 'react';
import './RoleScreens.css';
export type CustomerRole = 'super-admin' | 'admin' | 'team-leader' | 'member';
type Spec = {
  summary: string;
  summaryCards: string[];
  columns: string[];
  records: string[][];
  guidance: string[];
  action?: string;
  type?: 'evidence' | 'report' | 'insights' | 'profile';
};
const dataset: Record<string, Spec> = {
  organization: {
    summary:
      'Organization profile, unit hierarchy, monitoring areas, and governance readiness',
    summaryCards: ['Organization profile', 'Structure and teams', 'Setup readiness'],
    columns: ['Configuration', 'Status', 'Owner'],
    records: [
      ['Organization profile', 'Configured', 'Super Admin'],
      ['Dynamic organization units', 'Review required', 'Governance'],
      ['Monitoring areas', 'Active', 'Governance'],
    ],
    guidance: [
      'Organization → OrganizationUnit → Team',
      'Child-scope inheritance requires explicit authorization',
      'All changes require backend audit',
    ],
    action: 'Review configuration',
  },
  teams: {
    summary: 'Teams and memberships within assigned organization scope',
    summaryCards: ['Active Teams · 08', 'Team Leaders · 08', 'Members · 42'],
    columns: ['Team', 'State', 'Assigned leader'],
    records: [
      ['Customer Support', 'ACTIVE', 'Team Leader'],
      ['Field Operations', 'ACTIVE', 'Team Leader'],
      ['Data Review', 'ACTIVE', 'Team Leader'],
    ],
    guidance: [
      'Only authorized Admins create Teams',
      'One active Team per Team Leader in MVP',
      'Transfer and membership history must be preserved',
    ],
    action: 'Create Team',
  },
  users: {
    summary: 'Role- and scope-governed user directory and invitations',
    summaryCards: ['Active accounts', 'Pending invitations', 'MFA required'],
    columns: ['User / invitation', 'Role', 'Status'],
    records: [
      ['Invited team leader', 'TEAM_LEADER', 'PENDING'],
      ['Team member', 'MEMBER', 'ACTIVE'],
      ['Scoped administrator', 'ADMIN', 'ACTIVE'],
    ],
    guidance: [
      'Admin cannot invite or create Admins',
      'Invitation tokens expire in 24 hours',
      'No self-registration or role selection',
    ],
    action: 'Invite authorized user',
  },
  kpis: {
    summary: 'Deterministic KPI definitions, assignments, targets and observations',
    summaryCards: ['Assigned KPIs', 'Effective-dated targets', 'Observation history'],
    columns: ['KPI', 'Status', 'Target'],
    records: [
      ['Escalation timeliness', 'ON_TRACK', '≥95%'],
      ['Follow-up closure', 'WARNING', '≥90%'],
      ['Activity review freshness', 'STALE', '≤24h'],
    ],
    guidance: [
      'Physical Field → Semantic Variable → KPI Formula',
      'No target inheritance in MVP',
      'AI cannot calculate or change KPI truth',
    ],
    action: 'View KPI details',
  },
  sources: {
    summary:
      'Organization-owned sources, connection tests, semantic mappings and validation',
    summaryCards: ['ACTIVE', 'TESTING', 'FAILED'],
    columns: ['Data source', 'Lifecycle', 'Quality'],
    records: [
      ['Customer operations', 'ACTIVE', 'Acceptable'],
      ['Quality feed', 'TESTING', 'Pending checks'],
      ['Worklog source', 'DRAFT', 'Not validated'],
    ],
    guidance: [
      'DRAFT → TESTING → ACTIVE; FAILED or DISABLED',
      'Only ACTIVE sources feed KPI processing',
      'Activation requires validation, mappings, quality and authorization',
    ],
    action: 'Configure source',
  },
  alerts: {
    summary: 'Scoped alert monitoring, acknowledgement and escalation',
    summaryCards: ['OPEN · 04', 'ACKNOWLEDGED · 06', 'RESOLVED · 12'],
    columns: ['Alert', 'State', 'Severity'],
    records: [
      ['ALT-214 · Response time', 'OPEN', 'CRITICAL'],
      ['ALT-209 · Quality rate', 'ACKNOWLEDGED', 'WARNING'],
      ['ALT-196 · Response time', 'RESOLVED', 'CRITICAL'],
    ],
    guidance: [
      'OPEN → ACKNOWLEDGED → RESOLVED',
      'A resolution reason and complete follow-up are mandatory',
      'Escalation requires UTC elapsed-time processing',
    ],
    action: 'View alert detail',
  },
  causes: {
    summary: 'Root-cause categories, investigations, context and required follow-up',
    summaryCards: ['Open investigations', 'Follow-up required', 'Resolved cases'],
    columns: ['Case', 'State', 'Follow-up'],
    records: [
      ['ALT-214', 'Investigation open', 'Not complete'],
      ['ALT-209', 'ACKNOWLEDGED', 'In progress'],
      ['ALT-196', 'RESOLVED', 'Completed'],
    ],
    guidance: [
      'Member context does not change KPI truth',
      'Team Leaders may edit authorized case notes until resolution',
      'Referenced categories must be deactivated rather than hard-deleted',
    ],
    action: 'Open investigation',
  },
  activities: {
    summary: 'Team activities, assignments, owners and completion tracking',
    summaryCards: ['In progress', 'Blocked', 'Completed'],
    columns: ['Activity', 'Owner', 'Status'],
    records: [
      ['Follow-up session', 'Assigned member', 'IN_PROGRESS'],
      ['Response audit', 'Assigned member', 'BLOCKED'],
      ['Incident summary', 'Assigned member', 'COMPLETED'],
    ],
    guidance: [
      'Activities are restricted to assigned Team',
      'Member evidence never changes KPI status',
      'Actions and edits require backend authorization',
    ],
    action: 'Create activity',
  },
  transfers: {
    summary: 'Requested membership transfers with approval and history',
    summaryCards: ['Pending', 'Reviewed', 'Completed'],
    columns: ['Transfer', 'Requested by', 'Status'],
    records: [
      ['Team transfer request', 'Team Leader', 'PENDING'],
      ['Member reassignment', 'Team Leader', 'REVIEWED'],
    ],
    guidance: [
      'Team Leader may request but not approve transfers',
      'Only authorized Admins manage scoped transfers',
      'Preserve prior membership history',
    ],
    action: 'Request transfer',
  },
  evidence: {
    summary: 'Own/authorized contextual evidence and upload readiness',
    summaryCards: ['Files · PDF PNG JPG CSV TXT', '10 MB max per file', 'Scan required'],
    columns: ['Evidence', 'Version', 'Access'],
    records: [
      ['Operational handoff screenshot', 'v1', 'QUARANTINE'],
      ['Follow-up context', 'v2', 'SCAN PASSED'],
    ],
    guidance: [
      'Files remain private until malware scan passes',
      'Replacement must create a new version',
      '12-month post-resolution retention by default',
    ],
    action: 'Submit for scanning',
    type: 'evidence',
  },
  reports: {
    summary: 'Scope-restricted reports and export availability',
    summaryCards: ['PDF summary', 'CSV tables', 'Audit exports'],
    columns: ['Report', 'Format', 'Scope'],
    records: [
      ['KPI performance', 'PDF', 'Authorized'],
      ['Observation table', 'CSV', 'Authorized'],
      ['Alert summary', 'PDF', 'Authorized'],
    ],
    guidance: [
      'Up to 10,000 rows synchronous',
      'Larger exports asynchronous',
      'Download links expire after 15 minutes',
    ],
    action: 'Prepare export',
    type: 'report',
  },
  insights: {
    summary:
      'Advisory AI explanations and hypotheses based on authorized KPI observations',
    summaryCards: ['Explanation', 'Possible causes', 'Anomaly summary'],
    columns: ['Insight', 'Interpretation', 'Authority'],
    records: [
      ['KPI explanation', 'Advisory', 'Human decision'],
      ['Possible root cause', 'Hypothesis', 'Human review'],
    ],
    guidance: [
      'AI cannot determine KPI truth',
      'AI cannot approve transfers or resolve alerts',
      'No credentials or unnecessary raw/evidence data sent',
    ],
    action: 'Review explanation',
    type: 'insights',
  },
  notifications: {
    summary: 'In-app and email notification center',
    summaryCards: ['Unread', 'Recent', 'Escalations'],
    columns: ['Notification', 'Channel', 'State'],
    records: [
      ['Alert acknowledgement required', 'In-app', 'UNREAD'],
      ['Invitation sent', 'Email', 'DELIVERED'],
    ],
    guidance: [
      'Up to three retries',
      'Escalations follow UTC time policy',
      'Delivery status must come from backend',
    ],
    action: 'View notification',
  },
  profile: {
    summary: 'Account profile, mandatory MFA and secure session management',
    summaryCards: ['MFA enrolled', 'Recovery verified', 'Session controls'],
    columns: ['Security control', 'State', 'Authority'],
    records: [
      ['Authenticator TOTP', 'Required', 'Self-service verified'],
      ['Recovery codes', 'One-time', 'Verified recovery'],
      ['Session termination', 'Pending backend', 'Authenticated user'],
    ],
    guidance: [
      'Never display stored passwords or secrets',
      'Super Admin recovery is operator-assisted',
      'Audit security mutations',
    ],
    action: 'View security settings',
    type: 'profile',
  },
  audit: {
    summary: 'Authorized audit events and immutable operational history',
    summaryCards: ['Scoped records', 'Export events', 'Status changes'],
    columns: ['Event', 'Resource', 'Outcome'],
    records: [
      ['ALERT_ACKNOWLEDGED', 'ALT-209', 'Recorded'],
      ['KPI_TARGET_UPDATED', 'KPI assignment', 'Recorded'],
    ],
    guidance: [
      'Audit changes, transfers, exports and security events',
      'Retention one year by default, configurable',
      'Never expose events beyond authorized scope',
    ],
  },
};
function groupFor(role: CustomerRole, label: string) {
  const s = label.toLowerCase();
  if (/audit|history/.test(s)) return 'audit';
  if (/organization|monitoring areas|setup|review & launch/.test(s))
    return 'organization';
  if (/team management|team coordination|members|team directory/.test(s)) return 'teams';
  if (/user management|invite|admins &/.test(s)) return 'users';
  if (/data source|semantic|quality|source health/.test(s)) return 'sources';
  if (/kpi|target|observation|performance/.test(s)) return 'kpis';
  if (/alert|escalation/.test(s)) return 'alerts';
  if (/root.cause|follow.up|improvement/.test(s)) return 'causes';
  if (/activit/.test(s)) return 'activities';
  if (/transfer/.test(s)) return 'transfers';
  if (/context|evidence/.test(s)) return 'evidence';
  if (/report|export/.test(s)) return 'reports';
  if (/ai insight|ai explanation/.test(s)) return 'insights';
  if (/notification/.test(s)) return 'notifications';
  if (/profile|session|security|access/.test(s)) return 'profile';
  return role === 'member' ? 'kpis' : 'organization';
}
export function RoleScreen({ role, title }: { role: CustomerRole; title: string }) {
  const spec = dataset[groupFor(role, title)];
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string[] | null>(null);
  const [dialog, setDialog] = useState(false);
  const [filter, setFilter] = useState('ALL');
  const [file, setFile] = useState<File | null>(null);
  const items = useMemo(
    () =>
      spec.records.filter(
        (row) =>
          row.join(' ').toLowerCase().includes(query.toLowerCase()) &&
          (filter === 'ALL' || row.some((x) => x === filter)),
      ),
    [spec, query, filter],
  );
  const states = [...new Set(spec.records.map((x) => x[1]))];
  const inputId = 'role-screen-search';
  return (
    <div className="rs-root">
      <div className="rs-top">
        <div>
          <p className="rs-eyebrow">AUTHORIZED-SCOPE PROTOTYPE</p>
          <p>{spec.summary}</p>
        </div>
        {spec.action && (
          <PageActionPortal>
            <button className="secondary-action" onClick={() => setDialog(true)}>
              {spec.action}
            </button>
          </PageActionPortal>
        )}
      </div>
      <div className="rs-metrics">
        {spec.summaryCards.map((x, i) => (
          <div key={x} className="rs-metric">
            <span>{x}</span>
            <strong>{String(i + 1).padStart(2, '0')}</strong>
            <small>Illustrative only</small>
          </div>
        ))}
      </div>
      <div className="rs-grid">
        <section className="rs-card">
          <div className="rs-card-head">
            <h3>{title} · Overview</h3>
            <span>{role === 'member' ? 'Own / authorized' : 'Assigned scope'}</span>
          </div>
          <div className="rs-toolbar">
            <label htmlFor={inputId}>Search</label>
            <input
              id={inputId}
              type="search"
              placeholder="Search records"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <label htmlFor="rs-filter">State</label>
            <select
              id="rs-filter"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option>ALL</option>
              {states.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </div>
          <div className="rs-scroll">
            <table>
              <thead>
                <tr>
                  {spec.columns.map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                  <th>View</th>
                </tr>
              </thead>
              <tbody>
                {items.map((row, i) => (
                  <tr key={i}>
                    {row.map((item, j) => (
                      <td key={j}>
                        {j === 1 ? <span className="rs-tag">{item}</span> : item}
                      </td>
                    ))}
                    <td>
                      <button className="rs-link" onClick={() => setSelected(row)}>
                        Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {items.length === 0 && <p className="rs-empty">No matching records.</p>}
          {selected && (
            <div className="rs-detail">
              <strong>{selected[0]}</strong>
              <p>{selected.slice(1).join(' · ')}</p>
              <p>
                This preview contains illustrative data only; mutations are not available.
              </p>
              <button onClick={() => setSelected(null)}>Close detail</button>
            </div>
          )}
        </section>
        <aside className="rs-card">
          <div className="rs-card-head">
            <h3>Requirements & controls</h3>
          </div>
          <div className="rs-guidance">
            {spec.guidance.map((x) => (
              <div key={x}>{x}</div>
            ))}
          </div>
          <div className="rs-advisory">
            Role + Scope + Permission enforced by backend/API/query. This screen does not
            grant authority.
          </div>
        </aside>
      </div>
      {dialog && (
        <div className="rs-backdrop" role="presentation" onClick={() => setDialog(false)}>
          <section
            className="rs-modal"
            role="dialog"
            aria-modal="true"
            aria-label={spec.action || 'Action preview'}
            onClick={(e) => e.stopPropagation()}
          >
            <h3>{spec.action}</h3>
            <p>
              This is a non-submitting UI preview. No live backend mutation will occur.
            </p>
            {spec.type === 'evidence' ? (
              <>
                <label htmlFor="rs-file">Choose evidence file</label>
                <input
                  id="rs-file"
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.csv,.txt"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
                {file && (
                  <p>
                    {file.name} ·{' '}
                    {file.size > 10 * 1024 * 1024 ? 'Exceeds 10 MB' : 'Within size limit'}{' '}
                    · Not uploaded
                  </p>
                )}
              </>
            ) : spec.type === 'report' ? (
              <p>
                PDF summaries and CSV tables require a scoped and audited server export.
              </p>
            ) : (
              <p>
                Backend validation, authorization and auditing are required before
                enabling this action.
              </p>
            )}
            <button
              className="rs-primary"
              onClick={() => {
                setDialog(false);
                setFile(null);
              }}
            >
              Close preview
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
