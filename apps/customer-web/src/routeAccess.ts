import { roles, type Role } from './roleConfig';

/** Development preview navigation only; the backend must enforce all access controls. */
export const dedicatedRoutes: Record<Role, readonly string[]> = {
  'super-admin': [
    'first-time-setup',
    'configure-structure',
    'configure-source',
    'kpi-definition',
    'root-category',
    'ai-explanation',
  ],
  admin: [
    'ai-explanation',
    'team-create',
    'user-invite',
    'target-edit',
    'source-config',
    'mapping-config',
    'quality-config',
    'scope-detail',
    'transfer-review',
    'root-category',
  ],
  'team-leader': [
    'ai-explanation',
    'activity-create',
    'investigate',
    'alert-detail',
    'followup',
    'resolve',
    'transfer-request',
  ],
  member: [
    'ai-explanation',
    'kpi-detail',
    'kpi-history',
    'evidence-upload',
    'alert-detail',
    'alert-ack',
    'member-comment',
    'member-kpi-context',
  ],
};
export const dedicatedTitles: Record<string, string> = {
  'first-time-setup': 'First-Time Organization Configuration',
  'configure-structure': 'Configure Organization Structure',
  'configure-source': 'Configure Data Sources',
  'ai-explanation': 'AI Explanation',
  'kpi-definition': 'KPI Definition',
  'root-category': 'Manage Root-Cause Categories',
  'team-create': 'Create Team',
  'user-invite': 'Invite User',
  'target-edit': 'Edit KPI Assignment Target',
  'source-config': 'Configure Data Source',
  'mapping-config': 'Semantic Variable Mapping',
  'quality-config': 'Raw Data Quality Rules',
  'scope-detail': 'Assigned Scope Detail',
  'transfer-review': 'Review Transfer Request',
  'activity-create': 'Create / Edit Activity',
  investigate: 'Root-Cause Investigation',
  'alert-detail': 'Alert Detail',
  followup: 'Follow-Up Detail',
  resolve: 'Resolve Alert',
  'transfer-request': 'Request Member Transfer',
  'kpi-detail': 'KPI Detail',
  'kpi-history': 'KPI History & Trend',
  'evidence-upload': 'Upload Evidence',
  'alert-ack': 'Acknowledge Alert',
  'member-comment': 'Add Contextual Comment',
  'member-kpi-context': 'KPI Context Form',
};
export function allowedPreviewRoute(role: Role, slug: string): boolean {
  return (
    roles[role].navigation.some((item) => item.slug === slug) ||
    dedicatedRoutes[role].includes(slug)
  );
}
