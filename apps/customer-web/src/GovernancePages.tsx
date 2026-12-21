import { PageActionPortal } from './PageActionPortal';
import { useState } from 'react';
import './GovernancePages.css';
type Page = 'org' | 'structure' | 'kpi' | 'teams' | 'users';
type Config = {
  eyebrow: string;
  description: string;
  metrics: [string, string][];
  sections: { title: string; rows: string[]; note: string }[];
  cta: string;
};
const configs: Record<Page, Config> = {
  org: {
    eyebrow: 'FOUNDATION',
    description: 'Govern organization identity, policy and reporting configuration.',
    metrics: [
      ['Organization name', '128'],
      ['Industry / domain', '24'],
      ['Description', '07'],
      ['Timezone', '03'],
    ],
    sections: [
      {
        title: 'Company details',
        rows: [
          'Organization name and legal context',
          'Primary timezone and reporting',
          'Industry and monitoring areas',
        ],
        note: 'Profile changes are audited and governed.',
      },
      {
        title: 'Configuration summary',
        rows: [
          'Organization owner and policy',
          'Unit hierarchy preview',
          'Teams inherit parent-unit scope',
        ],
        note: 'Bootstrap is required for first Super Admin. Public signup is disabled.',
      },
      {
        title: 'Profile change history',
        rows: [
          'MFA required on activation',
          'Last updated (sample)',
          'Allowed organization domains',
        ],
        note: 'All entries are representative only.',
      },
    ],
    cta: 'Edit Organization',
  },
  structure: {
    eyebrow: 'DYNAMIC UNIT HIERARCHY',
    description: 'Dynamic OrganizationUnits, authorized scopes and Team memberships.',
    metrics: [
      ['Organization units', '128'],
      ['Child units', '24'],
      ['Active teams', '07'],
      ['Admin scopes', '03'],
    ],
    sections: [
      {
        title: 'Hierarchy navigator',
        rows: [
          'Organization → Unit → Team',
          'Child-unit inheritance in scope',
          'No fixed Branch / Department',
        ],
        note: 'Units can have parent/child relationships.',
      },
      {
        title: 'Unit details',
        rows: [
          'Unit name and parent selection',
          'Assigned Admin scope access',
          'Archived unit references kept',
        ],
        note: 'Changes must respect descendant scope rules.',
      },
      {
        title: 'Team management and transfers',
        rows: [
          'Team Leader · one active Team',
          'Member · one primary Team',
          'Transfer preserves membership history',
        ],
        note: 'Transfer approval is human-governed and audited.',
      },
    ],
    cta: 'Manage Structure',
  },
  kpi: {
    eyebrow: 'KPI GOVERNANCE',
    description:
      'Super Admin-governed definitions, versioned formulas and semantic input requirements.',
    metrics: [
      ['Approved definitions', '128'],
      ['Formula validations', '24'],
      ['Versioned changes', '07'],
      ['Active categories', '03'],
    ],
    sections: [
      {
        title: 'Search KPI definitions',
        rows: [
          'Cycle time KPI definition',
          'Accuracy rate KPI definition',
          'Resolution rate KPI definition',
        ],
        note: 'Definitions are organization governed.',
      },
      {
        title: 'Selected KPI detail',
        rows: [
          'Versioned description and unit',
          'Semantic variable requirements',
          'Approved restricted DSL parser',
        ],
        note: 'Formula changes require effective-dated versions.',
      },
      {
        title: 'Validation and formula policy',
        rows: [
          'AVG(duration_minutes) example',
          'SUM(valid_items) example',
          'Formula errors → processing issue',
        ],
        note: 'No unrestricted eval or arbitrary code. AI cannot change KPI truth.',
      },
    ],
    cta: 'Manage KPIs',
  },
  teams: {
    eyebrow: 'ASSIGNED ADMIN SCOPE',
    description: 'Create, assign and manage authorized Teams only.',
    metrics: [
      ['Active Teams', '08'],
      ['Team Leaders', '08'],
      ['Members', '42'],
      ['Pending Transfers', '02'],
    ],
    sections: [
      {
        title: 'Team registry',
        rows: [
          'Customer Support · Active',
          'Field Operations · Active',
          'Data Review · Active',
        ],
        note: 'Teams belong to an authorized OrganizationUnit.',
      },
      {
        title: 'Team actions',
        rows: [
          'Each Team has scoped assignment',
          'Membership history retained',
          'Create Team under authorized Unit',
        ],
        note: 'Only authorized Admins can create Teams.',
      },
      {
        title: 'Membership controls',
        rows: [
          'Assign one active Team Leader',
          'Manage Members and status',
          'Review pending transfer requests',
        ],
        note: 'One primary active Team per Member in MVP.',
      },
    ],
    cta: 'Create Team',
  },
  users: {
    eyebrow: 'ASSIGNED ADMIN SCOPE',
    description: 'Manage Team Leaders and Members within authorized units.',
    metrics: [
      ['Authorized users', '50'],
      ['Team Leaders', '08'],
      ['Members', '42'],
      ['Invitations', '03'],
    ],
    sections: [
      {
        title: 'User registry',
        rows: [
          'R. Perera · Team Leader · Active',
          'K. Silva · Member · Active',
          'A. Fernando · Member · Pending',
        ],
        note: 'Users remain within assigned scope.',
      },
      {
        title: 'User controls',
        rows: [
          'Search by Team and role',
          'Scope prevents cross-unit edits',
          'Invite Team Leaders and Members',
        ],
        note: 'Admin cannot create or invite Admins.',
      },
      {
        title: 'Activation and security',
        rows: [
          'Deactivate authorized accounts',
          'View MFA enrollment and status',
          'Invitations expire after 24 hours',
        ],
        note: 'Role and scope are assigned by Admin, not chosen by the user.',
      },
    ],
    cta: 'Invite User',
  },
};
export function GovernancePage({ kind, onAction }: { kind: Page; onAction: () => void }) {
  const c = configs[kind];
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState('');
  return (
    <div className="gp-root">
      <header>
        <div>
          <p>{c.eyebrow} · ROLE-SCOPED PREVIEW</p>
          <span>{c.description}</span>
        </div>
        <PageActionPortal>
          <button className="secondary-action" onClick={onAction}>
            {c.cta}
          </button>
        </PageActionPortal>
      </header>
      <div className="gp-metrics">
        {c.metrics.map(([label, value]) => (
          <article key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
            <small>Illustrative</small>
          </article>
        ))}
      </div>
      <div className="gp-filter">
        <label htmlFor="gp-search">Search this page</label>
        <input
          id="gp-search"
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter preview entries"
        />
      </div>
      <div className="gp-grid">
        {c.sections.map((section) => (
          <section className="gp-card" key={section.title}>
            <h3>{section.title}</h3>
            <div>
              {section.rows
                .filter((x) => x.toLowerCase().includes(filter.toLowerCase()))
                .map((x) => (
                  <button
                    className="gp-line"
                    type="button"
                    key={x}
                    onClick={() => setSelected(x)}
                  >
                    {x}
                    <span>View</span>
                  </button>
                ))}
            </div>
            <p>{section.note}</p>
          </section>
        ))}
      </div>
      {selected && (
        <div role="status" className="gp-detail">
          <strong>{selected}</strong>
          <p>
            Frontend-only detail preview. Backend records, authorization and audit have
            not been connected.
          </p>
          <button onClick={() => setSelected('')}>Close</button>
        </div>
      )}
      <p className="gp-disclaimer">
        Representative Figma-aligned content; no live organizational data, actions or
        permissions.
      </p>
    </div>
  );
}
