import { useState, type FormEvent } from 'react';
import './WorkflowDetails.css';
import { KpiHistoryChart } from './KpiCharts';
type Page = 'kpi' | 'history' | 'activity' | 'investigation' | 'evidence';
const observations = [
  ['P8 · Oct 17', '96.8%', 'v3', 'ON_TRACK'],
  ['P7 · Oct 10', '94.0%', 'v3', 'WARNING'],
  ['P6 · Oct 03', '97.0%', 'v3', 'ON_TRACK'],
  ['P5 · Sep 26', '96.0%', 'v3', 'ON_TRACK'],
  ['P4 · Sep 19', '93.0%', 'v2', 'WARNING'],
  ['P3 · Sep 12', '—', 'v2', 'STALE'],
];
export function WorkflowDetails({
  page,
  navigate,
}: {
  page: Page;
  navigate: (slug: string) => void;
}) {
  const [period, setPeriod] = useState('Last 8 periods');
  const [activityTitle, setActivityTitle] = useState('');
  const [owner, setOwner] = useState('');
  const [due, setDue] = useState('');
  const [category, setCategory] = useState('');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState('');
  const [preview, setPreview] = useState('');
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPreview(
      'Preview validated locally. No data was submitted, saved, acknowledged, or audited; an authorized backend is required.',
    );
  };
  const isKpi = page === 'kpi' || page === 'history';
  const isTl = page === 'activity' || page === 'investigation';
  return (
    <div className="wd-root">
      <div className="wd-heading">
        <div>
          <p className="wd-kicker">
            {isTl ? 'ASSIGNED TEAM' : 'MY AUTHORIZED SCOPE'} · DEMONSTRATION
          </p>
          <p>
            {isKpi
              ? 'Escalation timeliness · deterministic KPI observations'
              : page === 'activity'
                ? 'Activity creation is scoped to the active assigned Team'
                : page === 'investigation'
                  ? 'Case ALT-214 · human investigation; AI hypotheses are separate'
                  : 'Alert ALT-214 · private contextual evidence'}
          </p>
        </div>
        <button className="wd-back" onClick={() => navigate(isTl ? '0' : '1')}>
          Back to {isTl ? 'workspace' : 'My KPIs'}
        </button>
      </div>
      {isKpi ? (
        <>
          <div className="wd-metrics">
            <div>
              <small>OBSERVATION</small>
              <strong>96.8%</strong>
              <span>Oct 17, 2026</span>
            </div>
            <div>
              <small>TARGET</small>
              <strong>≥95%</strong>
              <span>Effective version 3</span>
            </div>
            <div>
              <small>STATUS</small>
              <strong>ON_TRACK</strong>
              <span>Calculation is read-only</span>
            </div>
            <div>
              <small>FRESHNESS</small>
              <strong>Current</strong>
              <span>Sample UTC timestamp</span>
            </div>
          </div>
          {page === 'history' && (
            <section className="wd-panel">
              <KpiHistoryChart
                title="KPI observation history"
                values={[93, 96, 97, 94, 96.8, null]}
                target={95}
              />
            </section>
          )}
          <div className="wd-columns">
            <section className="wd-panel">
              <h3>
                {page === 'kpi'
                  ? 'Escalation timeliness · detail'
                  : 'KPI observations · past periods'}
              </h3>
              {page === 'kpi' ? (
                <div className="wd-rows">
                  {[
                    ['Observation period', 'Oct 01–17, 2026'],
                    ['Effective configuration', 'Read only'],
                    ['Validation results', 'Completeness / validity passed'],
                    ['Physical field → Semantic variable', 'Governed mapping'],
                    ['Formula / threshold', 'Governed, not editable'],
                    ['Quality guidance', 'NO_DATA / STALE ≠ poor performance'],
                  ].map(([a, b]) => (
                    <div key={a}>
                      <span>{a}</span>
                      <strong>{b}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  <label className="wd-field">
                    Period selector
                    <select value={period} onChange={(e) => setPeriod(e.target.value)}>
                      <option>Last 8 periods</option>
                      <option>Current period</option>
                    </select>
                  </label>
                  <div className="wd-rows">
                    {observations
                      .filter((_, i) => period === 'Last 8 periods' || i === 0)
                      .map(([p, value, v, status]) => (
                        <div key={p}>
                          <span>
                            {p} · target {v}
                          </span>
                          <strong>
                            {value} · {status}
                          </strong>
                        </div>
                      ))}
                  </div>
                </>
              )}
              <div className="wd-actions">
                <button onClick={() => navigate(page === 'kpi' ? 'history' : 'kpi')}>
                  {page === 'kpi' ? 'View history →' : 'Back to KPI detail →'}
                </button>
              </div>
            </section>
            <section className="wd-panel">
              <h3>{page === 'kpi' ? 'Related information' : 'Trend interpretation'}</h3>
              <div className="wd-list">
                <p>Historical observations and target versions remain immutable.</p>
                <p>Data-quality gaps remain distinguishable from performance breaches.</p>
                <p>AI may explain patterns but cannot determine or change KPI truth.</p>
              </div>
            </section>
          </div>
        </>
      ) : page === 'activity' ? (
        <div className="wd-columns">
          <section className="wd-panel">
            <h3>Activity details</h3>
            <p>Complete required fields · review before submission</p>
            <form onSubmit={submit} className="wd-form">
              <label>
                Activity title *
                <input
                  required
                  value={activityTitle}
                  onChange={(e) => setActivityTitle(e.target.value)}
                  placeholder="Quality verification meeting"
                />
              </label>
              <label>
                Description
                <textarea
                  rows={4}
                  placeholder="Review missing intake validation issues"
                />
              </label>
              <label>
                Owner — eligible Member only *
                <select required value={owner} onChange={(e) => setOwner(e.target.value)}>
                  <option value="">Select eligible member</option>
                  <option>Amaya Silva</option>
                  <option>Sahan Perera</option>
                  <option>Nuwan Fernando</option>
                </select>
              </label>
              <label>
                Due date *
                <input
                  required
                  type="date"
                  value={due}
                  onChange={(e) => setDue(e.target.value)}
                />
              </label>
              <label>
                Progress status
                <select>
                  <option>NOT_STARTED</option>
                  <option>IN_PROGRESS</option>
                  <option>BLOCKED</option>
                </select>
              </label>
              <label>
                Related KPI (optional)
                <select>
                  <option>None</option>
                  <option>First Response Time</option>
                </select>
              </label>
              <button type="submit">Review and save · preview</button>
            </form>
          </section>
          <section className="wd-panel">
            <h3>Security requirements</h3>
            <div className="wd-list">
              <p>Only assigned Team Members are eligible owners.</p>
              <p>Validate title, owner, due date, and status transitions.</p>
              <p>Mutations require scoped authorization and auditing.</p>
              <p>Team Leaders cannot edit KPI targets or formulas.</p>
            </div>
          </section>
        </div>
      ) : page === 'investigation' ? (
        <div className="wd-columns">
          <section className="wd-panel">
            <h3>Guided investigation</h3>
            <div className="wd-stages">
              STEP 1 · ROOT CAUSE → STEP 2 · FOLLOW-UP → STEP 3 · RESOLUTION
            </div>
            <form className="wd-form" onSubmit={submit}>
              <label>
                Approved root-cause category *
                <select
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  <option value="">Select category</option>
                  <option>Operational process delay</option>
                  <option>Data quality issue</option>
                  <option>Resource availability</option>
                </select>
              </label>
              <label>
                Human investigation note *
                <textarea
                  required
                  rows={5}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Record verified factual context; AI suggestions are unverified."
                />
              </label>
              <div className="wd-readonly">
                Member-provided context (read only): Staffing gap during intake period;
                evidence scan passed.
              </div>
              <button type="submit">Save investigation · preview</button>
            </form>
          </section>
          <section className="wd-panel">
            <h3>AI possible causes</h3>
            <div className="wd-list">
              <p>Hypothesis 01 · Intake workload rise — NOT VERIFIED.</p>
              <p>Hypothesis 02 · Handoff delay — NOT VERIFIED.</p>
            </div>
            <h3>Resolution readiness</h3>
            <div className="wd-list">
              <p>
                Acknowledgement, mandatory follow-up and resolution reason are required.
              </p>
              <p>Resolution is unavailable without backend checks and audit.</p>
            </div>
          </section>
        </div>
      ) : (
        <div className="wd-columns">
          <section className="wd-panel">
            <h3>Upload evidence for ALT-214</h3>
            <p>Own/authorized case only · private storage required</p>
            <form className="wd-form" onSubmit={submit}>
              <div className="wd-readonly">
                Authorized linked case: Alert ALT-214 / my context
              </div>
              <label>
                Select evidence file *
                <input
                  required
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.csv,.txt"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
              </label>
              <div className="wd-readonly">
                {file
                  ? file.size > 10 * 1024 * 1024
                    ? 'File exceeds 10 MB'
                    : file.name + ' · valid size; no upload performed'
                  : 'PDF / PNG / JPG / CSV / TXT · 10 MB maximum'}
              </div>
              <label>
                Description / caption
                <textarea
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  rows={3}
                  placeholder="Operational handoff screenshot"
                />
              </label>
              <button type="submit" disabled={!file || file.size > 10 * 1024 * 1024}>
                Submit for scanning · preview
              </button>
            </form>
          </section>
          <section className="wd-panel">
            <h3>Evidence security</h3>
            <div className="wd-list">
              <p>Private storage; never expose permanent public URLs.</p>
              <p>File must remain in QUARANTINE until malware scan PASSED.</p>
              <p>Failed scans require a safe rejection and retry flow.</p>
              <p>Replacing evidence creates a new version and audit entry.</p>
              <p>Default retention: 12 months after case resolution.</p>
            </div>
          </section>
        </div>
      )}
      {preview && (
        <div role="status" className="wd-notice">
          {preview}
        </div>
      )}
      <p className="wd-disclaimer">
        Frontend demonstration only. No API-backed data, file uploads, KPI changes or case
        mutations.
      </p>
    </div>
  );
}
