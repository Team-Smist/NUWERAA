import { PageActionPortal } from './PageActionPortal';
import { useState } from 'react';
import './OperationsPages.css';
type Kind = 'sources' | 'mapping' | 'quality' | 'invites' | 'reports';
type Page = {
  label: string;
  heading: string;
  subtitle: string;
  metrics: [string, string][];
  groups: [string, string[], string][];
  cta: string;
};
const pages: Record<Kind, Page> = {
  sources: {
    label: 'CONNECTOR GOVERNANCE',
    heading: 'Data Sources',
    subtitle: 'Organization-owned source inventory and lifecycle controls',
    metrics: [
      ['Active sources', '08'],
      ['Testing sources', '03'],
      ['Failed sources', '01'],
      ['Disabled sources', '02'],
    ],
    groups: [
      [
        'Source inventory',
        [
          'Customer operations source · ACTIVE',
          'Worklog source · DRAFT',
          'Quality feed · TESTING',
        ],
        'Only ACTIVE sources feed KPI processing.',
      ],
      [
        'Connection settings',
        [
          'Connector type and owner',
          'Vault-managed secret reference',
          'Source scope is separately authorized',
        ],
        'Never display credentials or log secrets.',
      ],
      [
        'Test results and lifecycle',
        [
          'Connection test status',
          'DRAFT → TESTING → ACTIVE',
          'Activation checks: mapping, quality, authorization',
        ],
        'Super Admin governs activation/deactivation.',
      ],
    ],
    cta: 'Review source configuration',
  },
  mapping: {
    label: 'PHYSICAL FIELD TO KPI',
    heading: 'Semantic Mappings',
    subtitle: 'Physical fields mapped to governed semantic variables',
    metrics: [
      ['Mapped variables', '128'],
      ['Required fields', '24'],
      ['Missing mappings', '07'],
      ['Multi-source KPIs', '03'],
    ],
    groups: [
      [
        'Physical fields',
        [
          'Source field → Semantic variable',
          'Mapped input · activity_count',
          'Mapped input · elapsed_minutes',
        ],
        'Mapping is separate from formula governance.',
      ],
      [
        'Semantic variables',
        [
          'Data type and unit checks',
          'Required mapping completeness',
          'Formula source dependencies',
        ],
        'Required missing input leads to NO_DATA.',
      ],
      [
        'Mapping configuration',
        [
          'Multi-source KPI supported',
          'Field version and source lineage',
          'Audit mapping changes',
        ],
        'AI cannot determine KPI truth.',
      ],
    ],
    cta: 'Review semantic mapping',
  },
  quality: {
    label: 'TRUSTED INPUT MONITORING',
    heading: 'Data Quality / Source Health',
    subtitle: 'OpenMetadata profiling, freshness and source readiness',
    metrics: [
      ['Completeness', '98%'],
      ['Validity', '97%'],
      ['Freshness', '24h'],
      ['Uniqueness', '99%'],
    ],
    groups: [
      [
        'Profiling checks',
        [
          'Completeness against policy minimum',
          'Type / validity profiling',
          'Duplicates / uniqueness',
        ],
        'Profile source input before activation.',
      ],
      [
        'Range and freshness',
        ['Source freshness checks', 'Range validation results', 'Invalid rows isolated'],
        'Outdated data → STALE; missing required input → NO_DATA.',
      ],
      [
        'Activation quality gates',
        [
          'Quality state is not KPI performance',
          'OpenMetadata profiling',
          'Authorized acceptance of quality',
        ],
        'Failing input is not automatically poor KPI performance.',
      ],
    ],
    cta: 'Review validation rules',
  },
  invites: {
    label: 'ASSIGNED SCOPE INVITATIONS',
    heading: 'Invite Users',
    subtitle: 'Issue authorized Team Leader and Member invitations',
    metrics: [
      ['Invites Sent', '03'],
      ['Pending', '02'],
      ['Accepted', '01'],
      ['Expired', '00'],
    ],
    groups: [
      [
        'Invite details',
        [
          'Invitee email address *',
          'Role: Team Leader or Member *',
          'Assigned Unit / Team *',
        ],
        'Only roles and Teams within authorized Admin scope.',
      ],
      [
        'Invitation checks',
        [
          'Single-use token valid 24 hours',
          'Activation includes password and TOTP',
          'Role cannot be Admin',
        ],
        'No public registration.',
      ],
      [
        'Delivery and audit',
        [
          'Validate assigned Team authority',
          'Prevent duplicate / reused tokens',
          'Audit sent and resent invitations',
        ],
        'Rate-limit invitation resends.',
      ],
    ],
    cta: 'New Invitation',
  },
  reports: {
    label: 'AUTHORIZED REPORTING',
    heading: 'Reports & Exports',
    subtitle: 'Create scoped PDF summaries and CSV tables',
    metrics: [
      ['Reports', '26'],
      ['Scheduled', '04'],
      ['Exports', '18'],
      ['Queued', '01'],
    ],
    groups: [
      [
        'Report templates',
        [
          'Team performance summary · PDF',
          'KPI observation table · CSV',
          'Alert resolution summary · PDF',
        ],
        'All content follows Role + Scope + EXPORT.',
      ],
      [
        'Export limits',
        [
          'Up to 10,000 rows synchronous',
          'Larger exports asynchronous',
          'Download links expire after 15 minutes',
        ],
        'Audit every export.',
      ],
      [
        'Sensitive-data controls',
        [
          'Scope-filtered rows',
          'Sensitive fields masked',
          'Backend-generated authorized download',
        ],
        'UI preview does not create actual reports.',
      ],
    ],
    cta: 'Export Report',
  },
};
export function OperationsPage({ kind, onAction }: { kind: Kind; onAction: () => void }) {
  const p = pages[kind];
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState('');
  return (
    <div className="ops-root">
      <div className="ops-heading">
        <div>
          <p>{p.label} · DEMONSTRATION</p>
          <span>{p.subtitle}</span>
        </div>
        <PageActionPortal>
          <button className="secondary-action" onClick={onAction}>
            {p.cta}
          </button>
        </PageActionPortal>
      </div>
      <div className="ops-metrics">
        {p.metrics.map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
            <small>Illustrative only</small>
          </div>
        ))}
      </div>
      <label className="ops-search">
        Search entries
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter displayed items"
        />
      </label>
      <div className="ops-columns">
        {p.groups.map(([title, items, note]) => (
          <section className="ops-card" key={title}>
            <h3>{title}</h3>
            {items
              .filter((x) => x.toLowerCase().includes(search.toLowerCase()))
              .map((x) => (
                <button className="ops-item" key={x} onClick={() => setSelected(x)}>
                  {x}
                  <span>View</span>
                </button>
              ))}
            <p>{note}</p>
          </section>
        ))}
      </div>
      {selected && (
        <div role="status" className="ops-detail">
          <strong>{selected}</strong>
          <p>
            Frontend preview only; details and mutations require authenticated backend
            data.
          </p>
          <button onClick={() => setSelected('')}>Close</button>
        </div>
      )}
      <p className="ops-footer">
        Figma-informed layout · Sample data · No connector tests, invitations or report
        exports performed.
      </p>
    </div>
  );
}
