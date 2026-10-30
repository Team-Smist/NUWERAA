import { useState } from 'react';
import './PersonalPages.css';
import { KpiHistoryChart } from './KpiCharts';
export function TeamLeaderPerformance() {
  const [period, setPeriod] = useState('Current period');
  const kpis = [
    ['Escalation timeliness', '96.8%', 'ON_TRACK'],
    ['Follow-up closure', '88.0%', 'WARNING'],
    ['Activity review freshness', '—', 'STALE'],
  ];
  return (
    <div className="personal-page">
      <header>
        <div>
          <p>ASSIGNED TEAM · MY PERFORMANCE</p>
          <span>Team Leader's authorized KPI assignments and responsibilities</span>
        </div>
        <label>
          Reporting period
          <select value={period} onChange={(e) => setPeriod(e.target.value)}>
            <option>Current period</option>
            <option>Previous period</option>
          </select>
        </label>
      </header>
      <section className="personal-card">
        <KpiHistoryChart
          title="My Performance trend"
          values={[87, 90, 92, 89, 94, 96]}
          target={95}
        />
      </section>
      <section className="personal-card">
        <h3>My KPI observations</h3>
        <p>
          Read-only, deterministic KPI results · sample data for {period.toLowerCase()}
        </p>
        <div className="personal-records">
          {kpis.map(([label, value, status]) => (
            <div key={label}>
              <strong>{label}</strong>
              <span>{value}</span>
              <em>{status}</em>
            </div>
          ))}
        </div>
        <p>
          Unavailable required data is NO_DATA; outdated data is STALE. Neither means poor
          performance.
        </p>
      </section>
      <section className="personal-card">
        <h3>Authorized team responsibilities</h3>
        <p>
          Assigned team only. Acknowledgement and resolution require permission checks and
          audited backend transitions.
        </p>
        <div className="personal-records">
          <div>
            <strong>Open alerts to review</strong>
            <span>04</span>
            <em>OPEN</em>
          </div>
          <div>
            <strong>Follow-ups awaiting completion</strong>
            <span>02</span>
            <em>IN_PROGRESS</em>
          </div>
        </div>
      </section>
    </div>
  );
}
export function MemberHistory() {
  const [category, setCategory] = useState('All');
  const entries = [
    ['2026-10-20', 'My KPI observation', 'Escalation timeliness', 'ON_TRACK'],
    ['2026-10-21', 'My alert', 'ALT-214', 'OPEN'],
    ['2026-10-22', 'My context', 'Follow-up note', 'RECORDED'],
  ];
  const records = entries.filter((x) => category === 'All' || x[1] === category);
  return (
    <div className="personal-page">
      <header>
        <div>
          <p>OWN / AUTHORIZED SCOPE</p>
          <span>Personal KPI, alert and context history only</span>
        </div>
        <label>
          Event type
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option>All</option>
            <option>My KPI observation</option>
            <option>My alert</option>
            <option>My context</option>
          </select>
        </label>
      </header>
      <section className="personal-card">
        <h3>My recent events</h3>
        <p>Illustrative history; not an organization-wide audit log</p>
        <div className="personal-records">
          {records.map(([date, type, subject, state]) => (
            <div key={date}>
              <strong>
                {date} · {type}
              </strong>
              <span>{subject}</span>
              <em>{state}</em>
            </div>
          ))}
        </div>
      </section>
      <section className="personal-card">
        <h3>Privacy and visibility</h3>
        <p>
          Members may view only their own or expressly authorized information.
          Organization audit records and other members' data are excluded. Backend queries
          must enforce this scope.
        </p>
      </section>
    </div>
  );
}
