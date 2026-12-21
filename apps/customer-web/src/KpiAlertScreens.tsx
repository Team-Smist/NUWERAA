import { useState } from 'react';
type KPIStatus = 'ON_TRACK' | 'WARNING' | 'CRITICAL' | 'NO_DATA' | 'STALE';
type DemoKpi = { name: string; observation: string; status: KPIStatus; target: string };
const adminKpis: DemoKpi[] = [
  { name: 'Ticket resolution', observation: '96.8%', status: 'ON_TRACK', target: '≥95%' },
  { name: 'Cycle time', observation: '21.4h', status: 'WARNING', target: '≤20h' },
  { name: 'Accuracy', observation: '91.0%', status: 'CRITICAL', target: '≥97%' },
  {
    name: 'Activity review freshness',
    observation: '—',
    status: 'STALE',
    target: '≤24h',
  },
  {
    name: 'Documentation completeness',
    observation: '—',
    status: 'NO_DATA',
    target: '≥98%',
  },
];
const memberKpis: DemoKpi[] = [
  {
    name: 'Escalation timeliness',
    observation: '96.8% · v3',
    status: 'ON_TRACK',
    target: '≥95%',
  },
  {
    name: 'Follow-up closure',
    observation: '88.0% · v2',
    status: 'WARNING',
    target: '≥90%',
  },
  {
    name: 'Documentation accuracy',
    observation: '98.2% · v1',
    status: 'ON_TRACK',
    target: '≥97%',
  },
  {
    name: 'Activity review freshness',
    observation: '— · v2',
    status: 'STALE',
    target: '≤24h',
  },
];
const teamAlerts = [
  {
    id: 'ALT-214',
    kpi: 'Response time',
    severity: 'Critical',
    status: 'OPEN',
    age: '47 min',
    action: 'Acknowledge',
  },
  {
    id: 'ALT-209',
    kpi: 'Quality rate',
    severity: 'Warning',
    status: 'ACKNOWLEDGED',
    age: '3 h',
    action: 'Investigate',
  },
  {
    id: 'ALT-201',
    kpi: 'Freshness',
    severity: 'Data quality',
    status: 'OPEN',
    age: '18 min',
    action: 'View context',
  },
  {
    id: 'ALT-196',
    kpi: 'Response time',
    severity: 'Critical',
    status: 'RESOLVED',
    age: 'Archived',
    action: 'View details',
  },
];
export function MockKpiScreen({ role }: { role: 'admin' | 'member' }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [selected, setSelected] = useState<DemoKpi | null>(null);
  const records = role === 'admin' ? adminKpis : memberKpis;
  const shown = records.filter(
    (k) =>
      k.name.toLowerCase().includes(search.toLowerCase()) &&
      (status === 'ALL' || k.status === status),
  );
  return (
    <div className="screen-stack">
      <section className="metrics screen-metrics" aria-label="KPI summary">
        {(role === 'admin'
          ? [
              ['Monitored KPIs', '38'],
              ['ON_TRACK', '24'],
              ['WARNING', '08'],
              ['CRITICAL', '03'],
            ]
          : [
              ['ASSIGNED', '04'],
              ['CURRENT DATA', '03'],
              ['STALE', '01'],
              ['NO DATA', '00'],
            ]
        ).map(([title, value]) => (
          <article key={title} className="metric-card">
            <div className="metric-label">{title}</div>
            <div className="metric-value">{value}</div>
            <div className="metric-underline" />
          </article>
        ))}
      </section>
      <section className="surface">
        <div className="surface-header">
          <h2>{role === 'admin' ? 'Scoped KPI observations' : 'Assigned KPIs'}</h2>
          <span>
            {role === 'admin'
              ? 'Deterministic results · assigned scope'
              : 'Member account · authorized data only'}
          </span>
        </div>
        <div className="screen-filters">
          <label>
            Search KPI
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="KPI name"
            />
          </label>
          <label>
            Status
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              {['ALL', 'ON_TRACK', 'WARNING', 'CRITICAL', 'NO_DATA', 'STALE'].map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </label>
          <span className="filter-count">{shown.length} matching demo records</span>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>KPI</th>
                <th>Observation</th>
                <th>Target</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((k) => (
                <tr key={k.name}>
                  <td>
                    <strong>{k.name}</strong>
                  </td>
                  <td>{k.observation}</td>
                  <td>{k.target}</td>
                  <td>
                    <span className={'status-pill status-' + k.status.toLowerCase()}>
                      {k.status}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="text-action"
                      onClick={() => setSelected(k)}
                    >
                      View detail
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {shown.length === 0 && (
          <p className="empty-result">No results for the selected filters.</p>
        )}
        {selected && (
          <div className="detail-panel">
            <div>
              <strong>{selected.name}</strong>
              <p>
                Observation: {selected.observation} · Target: {selected.target} · Status:{' '}
                {selected.status}
              </p>
              <p>
                Preview only. Formula version, observation history and provenance require
                backend integration.
              </p>
            </div>
            <button
              type="button"
              className="secondary-action"
              onClick={() => setSelected(null)}
            >
              Close detail
            </button>
          </div>
        )}
      </section>
      <section className="surface note-surface">
        <h2>
          {role === 'admin'
            ? 'Observation history and calculation policy'
            : 'Data scope and freshness'}
        </h2>
        <p>
          Formula calculation is deterministic. Missing required inputs → NO_DATA;
          outdated inputs → STALE. AI explanations cannot change KPI truth. Values shown
          are illustrative.
        </p>
      </section>
    </div>
  );
}
export function TeamAlertScreen() {
  const [search, setSearch] = useState('');
  const [state, setState] = useState('ALL');
  const [selected, setSelected] = useState<(typeof teamAlerts)[number] | null>(null);
  const shown = teamAlerts.filter(
    (a) =>
      (a.id + ' ' + a.kpi + ' ' + a.severity)
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (state === 'ALL' || a.status === state),
  );
  return (
    <div className="screen-stack">
      <section className="metrics screen-metrics">
        {[
          ['OPEN', '04'],
          ['ACKNOWLEDGED', '06'],
          ['RESOLVED', '12'],
        ].map(([name, value]) => (
          <article className="metric-card" key={name}>
            <div className="metric-label">{name}</div>
            <div className="metric-value">{value}</div>
            <div className="metric-underline" />
          </article>
        ))}
      </section>
      <section className="surface">
        <div className="surface-header">
          <h2>Assigned Team alerts</h2>
          <span>Open → Acknowledged → Resolved</span>
        </div>
        <p className="screen-description">
          Acknowledge, investigate and resolve within authorization. This is a read-only
          workflow preview.
        </p>
        <div className="screen-filters">
          <label>
            Search alerts
            <input
              type="search"
              placeholder="KPI, severity or alert ID"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <label>
            State
            <select value={state} onChange={(e) => setState(e.target.value)}>
              {['ALL', 'OPEN', 'ACKNOWLEDGED', 'RESOLVED'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <span className="filter-count">{shown.length} matching demo alerts</span>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Alert / KPI</th>
                <th>Severity</th>
                <th>State</th>
                <th>Age / timer</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((a) => (
                <tr key={a.id}>
                  <td>
                    <strong>{a.id}</strong>
                    <div className="subtle-text">{a.kpi}</div>
                  </td>
                  <td>{a.severity}</td>
                  <td>
                    <span className={'status-pill alert-' + a.status.toLowerCase()}>
                      {a.status}
                    </span>
                  </td>
                  <td>{a.age}</td>
                  <td>
                    <button
                      type="button"
                      className="text-action"
                      onClick={() => setSelected(a)}
                    >
                      {a.action} →
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {shown.length === 0 && <p className="empty-result">No matching alerts.</p>}
        {selected && (
          <div className="detail-panel">
            <div>
              <strong>
                {selected.id} · {selected.kpi}
              </strong>
              <p>
                {selected.severity} · {selected.status} · {selected.age}
              </p>
              <p>
                Demo detail only: acknowledgment, escalation and resolution require
                backend authorization, mandatory follow-up and audit.
              </p>
            </div>
            <button
              type="button"
              className="secondary-action"
              onClick={() => setSelected(null)}
            >
              Close detail
            </button>
          </div>
        )}
      </section>
      <section className="surface note-surface">
        <h2>Escalation policy</h2>
        <p>
          Notify Team Leader immediately. Escalate after 60 minutes without
          acknowledgement to the assigned Admin, then after another 4 hours to Super
          Admin. Backend UTC timers and authorization required.
        </p>
      </section>
    </div>
  );
}
