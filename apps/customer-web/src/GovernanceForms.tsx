import { useState, type FormEvent } from 'react';
import './GovernanceForms.css';
export type GovernanceForm =
  | 'definition'
  | 'target'
  | 'source'
  | 'mapping'
  | 'quality'
  | 'scope';
const specs: Record<
  GovernanceForm,
  {
    title: string;
    subtitle: string;
    action: string;
    notice: string;
    fields: {
      label: string;
      kind?: 'select' | 'date' | 'textarea';
      options?: string[];
      placeholder?: string;
      required?: boolean;
    }[];
  }
> = {
  definition: {
    title: 'KPI Definition',
    subtitle: 'Organization-wide governance · versioned configuration',
    action: 'Validate Formula',
    notice:
      'Only Super Admin governs definitions and formulas. Restricted parser/DSL validation must run on the backend; never execute arbitrary expressions.',
    fields: [
      { label: 'KPI name', required: true, placeholder: 'Ticket resolution rate' },
      {
        label: 'Semantic variable(s)',
        required: true,
        placeholder: 'resolved_tickets, total_tickets',
      },
      {
        label: 'Restricted formula DSL',
        kind: 'textarea',
        required: true,
        placeholder: '(SUM(resolved_tickets) / COUNT(total_tickets)) * 100',
      },
      {
        label: 'Unit and aggregation',
        kind: 'select',
        required: true,
        options: [
          'Percentage · reporting period',
          'Count · reporting period',
          'Hours · reporting period',
        ],
      },
      { label: 'Effective from', kind: 'date', required: true },
    ],
  },
  target: {
    title: 'Edit KPI Assignment Target',
    subtitle: 'Propose effective-dated target in assigned scope',
    action: 'Review Target',
    notice:
      'Admin may manage permitted targets and thresholds, never KPI definitions or formulas. Each assignment needs an explicit effective-dated target.',
    fields: [
      { label: 'KPI definition', kind: 'select', options: ['Ticket resolution rate'] },
      {
        label: 'Assigned Team',
        kind: 'select',
        required: true,
        options: ['Customer Support', 'Field Operations'],
      },
      { label: 'Explicit target', required: true, placeholder: 'At least 90%' },
      { label: 'Effective from', kind: 'date', required: true },
    ],
  },
  source: {
    title: 'Configure Data Source',
    subtitle: 'Draft and test organization-owned connection',
    action: 'Test Source',
    notice:
      'Authorized Admins may configure and test sources and request activation. Super Admin governs connector policies, secrets and activation; no secrets entered into this preview.',
    fields: [
      { label: 'Source name', required: true, placeholder: 'Support Tickets' },
      {
        label: 'Connector type',
        kind: 'select',
        required: true,
        options: [
          'Approved API connector',
          'Approved database connector',
          'Approved file source',
        ],
      },
      {
        label: 'Source scope',
        kind: 'select',
        required: true,
        options: ['Operations / Support', 'Operations / Field Services'],
      },
      {
        label: 'Managed secret reference',
        required: true,
        placeholder: 'Vault-managed reference ID (not a credential)',
      },
    ],
  },
  mapping: {
    title: 'Semantic Variable Mapping',
    subtitle: 'Connect physical fields to governed semantic variables',
    action: 'Review Mapping',
    notice:
      'Physical Field → Semantic Variable → KPI Formula. Mapping is scoped to an authorized organization-owned source; formulas remain Super Admin governed.',
    fields: [
      { label: 'Source field', required: true, placeholder: 'ticket_closed_at' },
      { label: 'Semantic variable', required: true, placeholder: 'resolution_timestamp' },
      {
        label: 'Transformation',
        kind: 'select',
        options: ['Approved conversion', 'No transformation'],
      },
      {
        label: 'Validation',
        kind: 'select',
        options: ['Type + required mapping', 'Type only'],
      },
    ],
  },
  quality: {
    title: 'Raw Data Quality Rules',
    subtitle: 'Configure required profiling and source validation',
    action: 'Test Validation',
    notice:
      'Use OpenMetadata checks for completeness, validity/type, uniqueness, freshness and range. Quality failures are not poor KPI performance.',
    fields: [
      {
        label: 'Profile check',
        kind: 'select',
        options: ['Completeness + validity', 'Uniqueness', 'Freshness', 'Range'],
      },
      {
        label: 'Freshness limit',
        required: true,
        placeholder: 'Policy-derived timeframe',
      },
      { label: 'Uniqueness key', placeholder: 'ticket_id' },
      { label: 'Range check', placeholder: 'Allowed values' },
    ],
  },
  scope: {
    title: 'Assigned Scope Detail',
    subtitle: 'Inspect grant; authorization is managed by Super Admin',
    action: 'Close Details',
    notice:
      'Scope is issued by Super Admin, not editable by Admin. Child-scope inheritance applies only to authorized descendants.',
    fields: [
      {
        label: 'OrganizationUnit',
        kind: 'select',
        options: ['Operations / Field Services'],
      },
      {
        label: 'Child inheritance',
        kind: 'select',
        options: ['Enabled (authorized descendants)'],
      },
      { label: 'Permission', kind: 'select', options: ['VIEW / permitted actions'] },
      { label: 'Out-of-scope units', kind: 'select', options: ['Not accessible'] },
    ],
  },
};
export function GovernanceForms({
  kind,
  onClose,
}: {
  kind: GovernanceForm;
  onClose: () => void;
}) {
  const spec = specs[kind];
  const [values, setValues] = useState<Record<string, string>>({});
  const [review, setReview] = useState(false);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setReview(true);
  };
  return (
    <div className="gf-shell">
      <header>
        <div>
          <p>
            {kind === 'definition'
              ? 'SUPER ADMIN / GOVERNANCE'
              : 'ADMIN / ASSIGNED SCOPE'}{' '}
            · DEMO
          </p>
          <span>{spec.subtitle}</span>
        </div>
        <button className="gf-secondary" type="button" onClick={onClose}>
          Back to section
        </button>
      </header>
      <div className="gf-layout">
        <section className="gf-card">
          <h3>Configuration / review details</h3>
          <form onSubmit={submit}>
            {spec.fields.map((f) => (
              <label key={f.label}>
                {f.label}
                {f.required ? ' *' : ''}
                {f.kind === 'select' ? (
                  <select
                    disabled={kind === 'scope'}
                    required={f.required}
                    value={values[f.label] ?? ''}
                    onChange={(e) =>
                      setValues((p) => ({ ...p, [f.label]: e.target.value }))
                    }
                  >
                    <option value="">Select</option>
                    {f.options?.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                ) : f.kind === 'textarea' ? (
                  <textarea
                    required={f.required}
                    rows={4}
                    value={values[f.label] ?? ''}
                    onChange={(e) =>
                      setValues((p) => ({ ...p, [f.label]: e.target.value }))
                    }
                    placeholder={f.placeholder}
                  />
                ) : (
                  <input
                    disabled={kind === 'scope'}
                    required={f.required}
                    type={f.kind === 'date' ? 'date' : 'text'}
                    value={values[f.label] ?? ''}
                    onChange={(e) =>
                      setValues((p) => ({ ...p, [f.label]: e.target.value }))
                    }
                    placeholder={f.placeholder}
                  />
                )}
              </label>
            ))}
            <div className="gf-actions">
              <button className="gf-secondary" type="button" onClick={onClose}>
                Cancel
              </button>
              <button type="submit">{spec.action} · Preview</button>
            </div>
          </form>
          {review && (
            <p role="status" className="gf-status">
              Local review only. No formula was executed, connection tested, validation
              processed, or configuration saved. Backend authorization and audited
              processing are required.
            </p>
          )}
        </section>
        <aside className="gf-card">
          <h3>Authorization / validation</h3>
          <p className="gf-policy">{spec.notice}</p>
          <div className="gf-details">
            <p>Role + Scope + Permission</p>
            <p>Server-side authorization required</p>
            <p>Effective-dated changes audited</p>
            <p>Sample values only</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
