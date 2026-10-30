import { useState } from 'react';
import './SuperAdminSetup.css';
type Kind = 'setup' | 'monitoring' | 'launch';
const configs: Record<
  Kind,
  {
    eyebrow: string;
    title: string;
    subtitle: string;
    cards: string[];
    first: string[];
    second: string[];
    third: string[];
    action: string;
  }
> = {
  setup: {
    eyebrow: 'INITIAL CONFIGURATION',
    title: 'Setup Overview',
    subtitle: 'Review prerequisites before operational launch',
    cards: [
      'Organization profile',
      'KPI governance',
      'Readiness checks',
      'Launch blockers',
    ],
    first: [
      'Organization profile readiness',
      'Structure and team configuration',
      'KPI definition prerequisites',
      'Resume incomplete stages',
    ],
    second: [
      'Required mappings validated',
      'Quality checks before ACTIVE',
      'Activation requires authorized approval',
    ],
    third: [
      'MFA requirement for every role',
      'Scoped Admin invitations',
      'Role + Scope + Permission',
    ],
    action: 'Continue Setup',
  },
  monitoring: {
    eyebrow: 'BUSINESS PRIORITIES',
    title: 'Monitoring Areas',
    subtitle:
      'Choose relevant organization monitoring areas, without automatic KPI approval',
    cards: ['Operations', 'Finance', 'Quality', 'Productivity'],
    first: [
      'Operations monitoring area',
      'Service performance monitoring',
      'Quality and reliability area',
    ],
    second: [
      'User-selected areas, not fixed',
      'Suggestions are optional',
      'Remove irrelevant recommendations',
    ],
    third: [
      'Definitions reviewed by Super Admin',
      'No automatic formula approval',
      'Area changes require audit',
    ],
    action: 'Edit Monitoring Areas',
  },
  launch: {
    eyebrow: 'RELEASE READINESS',
    title: 'Review & Launch',
    subtitle: 'Review system readiness and unresolved blockers before release',
    cards: [
      'Checks passed',
      'Configuration blockers',
      'Source readiness',
      'Permission readiness',
    ],
    first: [
      'Organization structure review',
      'KPI definition validity',
      'Explicit target readiness',
    ],
    second: [
      'ACTIVE sources only',
      'Required mapping and quality',
      'Permission checks before launch',
    ],
    third: [
      'MFA enrollment completeness',
      'Alert escalation reviewed',
      'Report policies reviewed',
    ],
    action: 'Review Readiness',
  },
};
export function SuperAdminSetup({
  kind,
  navigate,
}: {
  kind: Kind;
  navigate: (slug: string) => void;
}) {
  const c = configs[kind];
  const [checked, setChecked] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const checklist = kind === 'setup' ? c.first : c.first;
  return (
    <div className="sa-setup">
      <header className="sa-setup-heading">
        <div>
          <p>{c.eyebrow} · DEMO DATA</p>
          <span>{c.subtitle}</span>
        </div>
        <button
          type="button"
          onClick={() =>
            setMessage(
              'Prototype only: launch and configuration require an authenticated Super Admin and backend validation.',
            )
          }
        >
          {c.action}
        </button>
      </header>
      <section className="sa-summary">
        {c.cards.map((x, i) => (
          <article key={x}>
            <i />
            <span>{x}</span>
            <strong>{i === 0 ? '128' : i === 1 ? '24' : i === 2 ? '07' : '03'}</strong>
            <small>Illustrative figure</small>
          </article>
        ))}
      </section>
      <div className="sa-setup-grid">
        <section className="sa-setup-panel">
          <h3>
            {kind === 'launch'
              ? 'Readiness checklist'
              : kind === 'setup'
                ? 'Onboarding checklist'
                : 'Recommended monitoring areas'}
          </h3>
          <p>Review the following configuration items.</p>
          <div className="sa-checklist">
            {checklist.map((x) => (
              <label key={x}>
                <input
                  type="checkbox"
                  checked={checked.includes(x)}
                  onChange={(e) =>
                    setChecked((p) =>
                      e.target.checked ? [...p, x] : p.filter((y) => y !== x),
                    )
                  }
                />
                {x}
              </label>
            ))}
          </div>
          <p className="sa-help">
            Selections are local UI previews and are not persisted or approved.
          </p>
        </section>
        <section className="sa-setup-panel">
          <h3>
            {kind === 'setup'
              ? 'Source activation gate summary'
              : kind === 'launch'
                ? 'Blocker remediation'
                : 'Selected scopes'}
          </h3>
          <div className="sa-facts">
            {c.second.map((x) => (
              <div key={x}>{x}</div>
            ))}
          </div>
          <h3>
            {kind === 'launch'
              ? 'Approval summary'
              : kind === 'monitoring'
                ? 'KPI suggestions'
                : 'Launch blockers'}
          </h3>
          <div className="sa-facts">
            {c.third.map((x) => (
              <div key={x}>{x}</div>
            ))}
          </div>
        </section>
      </div>
      {kind === 'setup' && (
        <section className="sa-setup-panel">
          <h3>Continue the original 16-step first-time configuration</h3>
          <p>
            Configure your organization hierarchy and organization-owned data sources
            before reviewing launch readiness.
          </p>
          <div className="sa-setup-footer">
            <span>
              Organization profile → Monitoring areas → Units → Teams → Admin scopes →
              KPIs → Sources → Readiness
            </span>
            <div>
              <button type="button" onClick={() => navigate('first-time-setup')}>
                Start Guided 16-Step Setup
              </button>
              <button type="button" onClick={() => navigate('configure-structure')}>
                Manual Structure Editor
              </button>
              <button type="button" onClick={() => navigate('configure-source')}>
                Configure Data Sources
              </button>
            </div>
          </div>
        </section>
      )}
      <footer className="sa-setup-footer">
        <span>
          Super Admin authority only · No AI auto-approval · All mutations audited
        </span>
        <div>
          <button type="button" className="sa-muted" onClick={() => navigate('0')}>
            Overview
          </button>
          <button
            type="button"
            onClick={() =>
              navigate(kind === 'setup' ? '16' : kind === 'monitoring' ? '17' : '15')
            }
          >
            {kind === 'setup'
              ? 'Monitoring Areas →'
              : kind === 'monitoring'
                ? 'Review & Launch →'
                : 'Back to Setup Overview'}
          </button>
        </div>
      </footer>
      {message && (
        <p role="status" className="sa-preview-note">
          {message}
        </p>
      )}
    </div>
  );
}
