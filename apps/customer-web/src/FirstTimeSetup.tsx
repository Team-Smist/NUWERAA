import { useState, type FormEvent } from 'react';
import './FirstTimeSetup.css';
const steps = [
  [
    'Organization identity',
    'Organization',
    'Organization legal/display name',
    'Industry/domain',
    'Description and permitted metadata',
    'Timezone for local display',
  ],
  [
    'Monitoring-area suggestions',
    'Organization',
    'Accept, edit or remove suggested areas',
    'Review selected monitoring areas',
  ],
  [
    'Create organization units',
    'Structure & Users',
    'OrganizationUnit name',
    'Optional parent unit',
    'Preview dynamic hierarchy and descendants',
  ],
  [
    'Create teams',
    'Structure & Users',
    'Team name',
    'Parent OrganizationUnit',
    'Operational scope and team status',
  ],
  [
    'Invite and scope Admins',
    'Structure & Users',
    'Admin email / invitee details',
    'One or more authorized unit scopes',
    'Inherited child-scope preview',
  ],
  [
    'Select relevant KPI definitions',
    'KPIs',
    'Filtered KPI library',
    'Explicit KPI selection',
  ],
  ['Configure KPI formula', 'KPIs', 'Semantic variables', 'Restricted formula DSL'],
  [
    'Assign KPIs and targets',
    'KPIs',
    'KPI assignment',
    'Explicit effective-dated target',
  ],
  [
    'Register organization source',
    'Data Connections',
    'Organization-owned source name',
    'Approved connector / endpoint',
    'Managed secret reference (not secret)',
  ],
  [
    'Map and validate fields',
    'Data Connections',
    'Physical field to semantic variable mapping',
    'Validation configuration',
  ],
  [
    'Review source activation',
    'Data Connections',
    'Connection test',
    'Required mappings',
    'Data-quality gates',
  ],
  ['Review permissions', 'Access & Security', 'Role + Scope + Permission', 'MFA review'],
  [
    'Review data and KPI access',
    'Access & Security',
    'Source scope review',
    'KPI access and masking',
  ],
  [
    'Alert escalation and root causes',
    'Alerts & Reports',
    'Escalation recipients',
    'Acknowledgement and follow-up policy',
  ],
  [
    'Reports and AI policy',
    'Alerts & Reports',
    'Scoped PDF and CSV reporting',
    'Advisory AI policy',
  ],
  [
    'Final readiness review',
    'Review & Launch',
    'Organization and scope readiness',
    'KPI and source readiness',
    'Security and alert readiness',
  ],
] as const;
export function FirstTimeSetup({ navigate }: { navigate: (slug: string) => void }) {
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<Record<number, Record<string, string>>>({});
  const [reviewed, setReviewed] = useState<number[]>([]);
  const [message, setMessage] = useState('');
  const current = steps[step];
  const fields = current.slice(2);
  const state = values[step] || {};
  const change = (key: string, value: string) =>
    setValues((v) => ({ ...v, [step]: { ...(v[step] || {}), [key]: value } }));
  const next = (e: FormEvent) => {
    e.preventDefault();
    setReviewed((v) => (v.includes(step) ? v : [...v, step]));
    setMessage('Local review only; no data saved or confirmed by the backend.');
    if (step < 15) setStep((s) => s + 1);
  };
  return (
    <div className="fts-root">
      <p className="fts-kicker">FIRST-TIME CONFIGURATION · {current[1]}</p>
      <div className="fts-overview">
        <span>Setup detail {String(step + 1).padStart(2, '0')} / 16</span>
        <h2>{current[0]}</h2>
        <progress value={step + 1} max={16} />
      </div>
      <nav className="fts-index" aria-label="First-time setup steps">
        {steps.map((s, i) => (
          <button
            type="button"
            key={s[0]}
            aria-current={step === i ? 'step' : undefined}
            onClick={() => {
              setStep(i);
              setMessage('');
            }}
            title={s[0]}
          >
            {i + 1}
          </button>
        ))}
      </nav>
      <div className="fts-layout">
        <section className="fts-panel">
          <h3>Required information and actions</h3>
          <p>
            Guided configuration — changes saved with audit and explicit confirmation only
            after backend integration.
          </p>
          <form key={step} onSubmit={next}>
            {step === 1 && (
              <p className="fts-notice">
                Suggested monitoring areas (examples): Operations, Quality, Productivity.
                Edit or remove before confirmation.
              </p>
            )}
            {fields.map((name, i) => (
              <label key={name}>
                {name}
                {step < 10 && i === 0 ? ' *' : ''}
                {/Description|mapping|formula|areas|policy/i.test(name) ? (
                  <textarea
                    rows={3}
                    required={step < 10 && i === 0}
                    value={state[name] || ''}
                    onChange={(e) => change(name, e.target.value)}
                  />
                ) : (
                  <input
                    required={step < 10 && i === 0}
                    type={/email/i.test(name) ? 'email' : 'text'}
                    value={state[name] || ''}
                    onChange={(e) => change(name, e.target.value)}
                    placeholder={name}
                  />
                )}
              </label>
            ))}
            {step === 2 || step === 3 ? (
              <button
                type="button"
                className="fts-muted"
                onClick={() => navigate('configure-structure')}
              >
                Open manual structure/Team editor
              </button>
            ) : null}
            {step === 8 ? (
              <button
                type="button"
                className="fts-muted"
                onClick={() => navigate('configure-source')}
              >
                Open data source editor
              </button>
            ) : null}
            {step === 10 || step === 15 ? (
              <p className="fts-warning">
                Cannot activate or launch until authorized backend checks, validation and
                audit pass. UI review does not override these gates.
              </p>
            ) : null}
            <div className="fts-actions">
              <button
                type="button"
                className="fts-muted"
                onClick={() => (step ? setStep(step - 1) : navigate('15'))}
              >
                Back
              </button>
              <button type="submit">
                {step === 15 ? 'Complete UI review' : 'Review and continue'} · Preview
              </button>
            </div>
          </form>
        </section>
        <aside className="fts-panel">
          <h3>Governance and validation</h3>
          <p>
            Organization → OrganizationUnit → Team. Every change requires scope
            validation, authorized confirmation and audit.
          </p>
          <p>
            Sources: DRAFT → TESTING → ACTIVE only after connection, mappings, validation
            and quality pass.
          </p>
          <p>
            Monitoring suggestions and AI drafts are advisory and never automatically
            approved.
          </p>
          <p className="fts-notice">Reviewed locally: {reviewed.length} / 16</p>
          <button type="button" className="fts-muted" onClick={() => navigate('15')}>
            Setup Overview
          </button>
        </aside>
      </div>
      {message && (
        <p role="status" className="fts-notice">
          {message}
        </p>
      )}
      <p className="fts-warning">
        Frontend simulation only. Inputs are not saved or authenticated. Do not enter real
        credentials, secrets or personal information.
      </p>
    </div>
  );
}
