export type Role = 'super-admin' | 'admin' | 'team-leader' | 'member';
export type NavItem = { slug: string; label: string };
export const roles: Record<
  Role,
  {
    label: string;
    subtitle: string;
    navigation: NavItem[];
    metrics: [string, string, string][];
  }
> = {
  'super-admin': {
    label: 'Super Admin',
    subtitle: 'Organization-wide governance and source health',
    navigation: [
      'Overview Dashboard',
      'Organization Profile',
      'Organization Structure',
      'Admins & Invitations',
      'KPI Library / Definitions',
      'KPI Assignments & Targets',
      'Data Sources',
      'Semantic Mappings',
      'Data Quality / Source Health',
      'Access & Security',
      'Alerts & Escalation',
      'Root-Cause Categories',
      'Reports & Exports',
      'Audit Log',
      'Profile / Session',
      'Setup Overview',
      'Monitoring Areas',
      'Review & Launch',
    ].map((label, i) => ({ slug: String(i), label })),
    metrics: [
      ['Total KPI assignments', '128', 'Across assigned scopes'],
      ['On-track KPIs', '96', 'Status not target-missed'],
      ['Active sources', '08', 'Source health governed'],
      ['Open alerts', '06', 'Requires oversight'],
    ],
  },
  admin: {
    label: 'Admin',
    subtitle: 'Your assigned operational performance',
    navigation: [
      'Overview Dashboard',
      'Organization Scope',
      'Team Management',
      'User Management',
      'Invite Users',
      'KPI Monitoring',
      'KPI Assignments & Targets',
      'Data Sources',
      'Semantic Mapping',
      'Data Quality',
      'Alerts & Escalations',
      'Root-Cause Management',
      'Team Transfers',
      'Reports & Exports',
      'AI Insights',
      'Notifications',
      'Profile & Security',
    ].map((label, i) => ({ slug: String(i), label })),
    metrics: [
      ['Assigned Teams', '08', 'Authorized scope'],
      ['On-track KPIs', '24', 'Deterministic'],
      ['Critical KPIs', '03', 'Requires review'],
      ['Open Alerts', '06', 'Awaiting action'],
    ],
  },
  'team-leader': {
    label: 'Team Leader',
    subtitle: 'Team performance and priority follow-up',
    navigation: [
      'My Team Workspace',
      'Team Performance',
      'Members',
      'Team Activities',
      'Alerts',
      'Root Cause & Follow-Up',
      'Transfer Requests',
      'Reports',
      'Notifications',
      'Profile & Security',
      'My Performance',
    ].map((label, i) => ({ slug: String(i), label })),
    metrics: [
      ['Assigned KPIs', '12', 'Assigned team only'],
      ['On-track KPIs', '07', 'Observed'],
      ['Warning KPIs', '02', 'Needs review'],
      ['Open Alerts', '04', '2 need acknowledgement'],
    ],
  },
  member: {
    label: 'Member',
    subtitle: 'Personal KPI performance · own/authorized data only',
    navigation: [
      'My Dashboard',
      'My KPIs',
      'My Alerts',
      'Root Cause & Follow-Up',
      'My Context & Evidence',
      'My Activities',
      'Notifications',
      'Reports',
      'Profile & Security',
      'My History',
      'AI Explanation',
    ].map((label, i) => ({ slug: String(i), label })),
    metrics: [
      ['My KPIs', '04', 'Direct assignments'],
      ['On Track', '02', 'Deterministic'],
      ['Warning', '01', 'Review needed'],
      ['No Data / Stale', '01', 'Data availability'],
    ],
  },
};
