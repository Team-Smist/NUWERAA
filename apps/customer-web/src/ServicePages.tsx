import { PageActionPortal } from './PageActionPortal';
import { useMemo, useState } from 'react';
import './ServicePages.css';
type Role = 'super-admin' | 'admin' | 'team-leader' | 'member';
type Kind = 'alerts' | 'causes' | 'notifications' | 'security' | 'reports';
type Spec = {
  title: string;
  subtitle: string;
  stats: [string, string][];
  headings: [string, string];
  records: [string, string, string][];
  checks: string[];
  actions?: string[];
};
const settings: Record<Kind, Spec> = {
  alerts: {
    title: 'Alerts & Escalations',
    subtitle: 'Role-scoped alerts, escalation and resolution readiness',
    stats: [
      ['Open', '06'],
      ['Acknowledged', '04'],
      ['Escalated', '02'],
      ['Resolved', '21'],
    ],
    headings: ['Alert case queue', 'Resolution checklist'],
    records: [
      ['ALT-104 · Resolution rate', 'OPEN', 'CRITICAL'],
      ['ALT-099 · Cycle time', 'ACKNOWLEDGED', 'WARNING'],
      ['ALT-214 · Response time', 'OPEN', 'CRITICAL'],
    ],
    checks: [
      'Notify assigned Team Leader immediately',
      'After 60 minutes without acknowledgement → Admin',
      'After another 4 hours → Super Admin',
      'Resolution reason and completed follow-up required',
      'Elapsed-time checks use UTC timestamps',
    ],
    actions: ['Open details'],
  },
  causes: {
    title: 'Root-Cause Management',
    subtitle: 'Human-led root-cause categories and investigations',
    stats: [
      ['Categories', '12'],
      ['Active', '10'],
      ['Deactivated', '02'],
      ['Open cases', '06'],
    ],
    headings: ['Root-cause categories', 'Investigation rules'],
    records: [
      ['Capacity / workload', 'ACTIVE', 'CATEGORY'],
      ['Process variation', 'ACTIVE', 'CATEGORY'],
      ['Data availability', 'ACTIVE', 'CATEGORY'],
      ['External dependency', 'INACTIVE', 'CATEGORY'],
    ],
    checks: [
      'Referenced categories must never be hard-deleted',
      'Team Leaders edit authorized notes until resolution',
      'Members can submit authorized context, not change KPI truth',
      'AI suggestions remain unverified hypotheses',
      'Every category and case change is audited',
    ],
    actions: ['Manage categories'],
  },
  notifications: {
    title: 'Notifications',
    subtitle: 'In-app and email notifications within authorized scope',
    stats: [
      ['All', '08'],
      ['Alerts', '04'],
      ['Invitations', '02'],
      ['Reports', '02'],
    ],
    headings: ['Inbox categories', 'Delivery and records'],
    records: [
      ['Alert escalation requires review', 'UNREAD', 'ALERT'],
      ['Invitation pending activation', 'PENDING', 'INVITATION'],
      ['Export completed · link expired', 'EXPIRED', 'REPORT'],
      ['Source test failed · review', 'UNREAD', 'SOURCE'],
    ],
    checks: [
      'In-app and email supported in MVP',
      'Up to three delivery retries',
      'No unauthorized details in messages',
      'Delivery failures do not change KPI or alert truth',
      'Changes and acknowledgements are audited',
    ],
  },
  security: {
    title: 'Profile & Security',
    subtitle: 'Account security, MFA and authorized session information',
    stats: [
      ['MFA', 'ENROLLED'],
      ['Sessions', '02'],
      ['Recovery', 'READY'],
      ['Scope', 'ASSIGNED'],
    ],
    headings: ['Account security', 'Session & scope safeguards'],
    records: [
      ['Authenticator TOTP', 'REQUIRED', 'SECURITY'],
      ['Recovery process', 'VERIFIED', 'SECURITY'],
      ['Authorized sessions', 'PREVIEW', 'SESSION'],
      ['Assigned access scope', 'READ ONLY', 'SCOPE'],
    ],
    checks: [
      'MFA required for every account',
      'Recovery verification and changes audited',
      'Super Admin recovery is operator-assisted',
      'Scope and role are never self-selected',
      'Never expose secrets or reusable recovery codes',
    ],
  },
  reports: {
    title: 'Reports & Exports',
    subtitle: 'KPI, alert and team performance reports within permitted scope',
    stats: [
      ['Reports', '26'],
      ['PDF', 'SUMMARY'],
      ['CSV', 'TABLE'],
      ['Queued', '01'],
    ],
    headings: ['Report templates', 'Export requirements'],
    records: [
      ['Team performance summary', 'PDF', 'REPORT'],
      ['KPI observation table', 'CSV', 'REPORT'],
      ['Alert resolution summary', 'PDF', 'REPORT'],
    ],
    checks: [
      'Every export requires Role + Scope + EXPORT',
      'Up to 10,000 rows may export synchronously',
      'Larger exports require an asynchronous job',
      'Signed download links expire after 15 minutes',
      'Sensitive fields masked and exports audited',
    ],
  },
};
export function ServicePage({
  kind,
  role,
  onNavigate,
}: {
  kind: Kind;
  role: Role;
  onNavigate: (slug: string) => void;
}) {
  const spec = settings[kind];
  const [query, setQuery] = useState('');
  const [state, setState] = useState('ALL');
  const [selected, setSelected] = useState<string[] | null>(null);
  const [notice, setNotice] = useState('');
  const rows = useMemo(
    () =>
      spec.records.filter(
        (x) =>
          x.join(' ').toLowerCase().includes(query.toLowerCase()) &&
          (state === 'ALL' || x[1] === state),
      ),
    [spec, query, state],
  );
  const states = [...new Set(spec.records.map((r) => r[1]))];
  const navigate = () => {
    if (kind === 'causes' && (role === 'admin' || role === 'super-admin'))
      onNavigate('root-category');
    else if (kind === 'alerts') {
      if (role === 'member') onNavigate('alert-detail');
      else if (role === 'team-leader') onNavigate('alert-detail');
      else
        setNotice(
          'Scoped alert details require an authenticated backend. Preview is read-only.',
        );
    } else
      setNotice(
        'Preview only. No notifications, sessions, reports or exports have been changed.',
      );
  };
  return (
    <div className="svc">
      <header className="svc-header">
        <div>
          <p>AUTHORIZED {role.toUpperCase().replace('-', ' ')} SCOPE · DEMO</p>
          <span>{spec.subtitle}</span>
        </div>
        <PageActionPortal>
          <button type="button" className="secondary-action" onClick={navigate}>
            {kind === 'reports'
              ? 'Preview report'
              : kind === 'causes'
                ? 'Manage categories'
                : kind === 'alerts'
                  ? 'View alert'
                  : 'Review settings'}
          </button>
        </PageActionPortal>
      </header>
      <div className="svc-stats">
        {spec.stats.map(([title, value]) => (
          <article key={title}>
            <span>{title}</span>
            <strong>{value}</strong>
            <small>Sample only</small>
          </article>
        ))}
      </div>
      <div className="svc-layout">
        <section className="svc-panel">
          <h3>{spec.headings[0]}</h3>
          <div className="svc-filter">
            <label>
              Search
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search authorized records"
              />
            </label>
            <label>
              Status
              <select value={state} onChange={(e) => setState(e.target.value)}>
                <option>ALL</option>
                {states.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="svc-list">
            {rows.map((r, i) => (
              <button type="button" key={i} onClick={() => setSelected(r)}>
                <strong>{r[0]}</strong>
                <span>{r[1]}</span>
                <small>{r[2]}</small>
              </button>
            ))}
          </div>
          {rows.length === 0 && <p>No matching records.</p>}
          {selected && (
            <div className="svc-selected">
              <strong>{selected[0]}</strong>
              <p>{selected.slice(1).join(' · ')}</p>
              <p>
                Illustrative information only. Backend authorization and auditing are
                still required.
              </p>
              <button type="button" onClick={() => setSelected(null)}>
                Close
              </button>
            </div>
          )}
        </section>
        <section className="svc-panel">
          <h3>{spec.headings[1]}</h3>
          <div className="svc-checks">
            {spec.checks.map((x) => (
              <p key={x}>{x}</p>
            ))}
          </div>
          <div className="svc-advisory">
            Role + Scope + Permission must be checked at API and query layers. UI controls
            do not grant access.
          </div>
        </section>
      </div>
      {notice && (
        <p className="svc-notice" role="status">
          {notice}
        </p>
      )}
    </div>
  );
}
