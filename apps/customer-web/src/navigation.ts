import type { CustomerRole, PermissionCode } from "@nuweraa/shared";
import type { CustomerActorView } from "./api";

export type CustomerSectionId =
  | "overview"
  | "organization"
  | "sources"
  | "kpis"
  | "alerts";

export interface CustomerNavItem {
  readonly id: CustomerSectionId;
  readonly label: string;
  readonly group: "WORKSPACE" | "GOVERNANCE & SETUP" | "OPERATIONS & ANALYTICS";
  readonly eyebrow: string;
  readonly title: string;
  readonly description: string;
  readonly requiredCapabilityHint: string;
  readonly phaseStatus:
    | "LIVE_IN_DEMO_01"
    | "LIVE_DEMO_06"
    | "LIVE_DEMO_09_10"
    | "LIVE_DEMOS_11_13"
    | "PHASE_B_GATED";
}

const ALL_CUSTOMER_NAV_ITEMS: readonly CustomerNavItem[] = [
  {
    id: "overview",
    label: "Overview & Runtime Health",
    group: "WORKSPACE",
    eyebrow: "CUSTOMER WORKSPACE / OVERVIEW",
    title: "Customer workspace & runtime health",
    description:
      "Server-resolved actor summary, tenant lifecycle posture, and live API/dependency readiness.",
    requiredCapabilityHint: "Authenticated customer session",
    phaseStatus: "LIVE_IN_DEMO_01",
  },
  {
    id: "organization",
    label: "Organization & Governance",
    group: "GOVERNANCE & SETUP",
    eyebrow: "GOVERNANCE / ORGANIZATION",
    title: "Organization & governance",
    description:
      "Tenant organization structure, organization units, teams, and delegated administration within your authorized scope.",
    requiredCapabilityHint: "Role SUPER_ADMIN or ADMINISTER permission",
    phaseStatus: "PHASE_B_GATED",
  },
  {
    id: "sources",
    label: "Data Sources & Team Setup",
    group: "GOVERNANCE & SETUP",
    eyebrow: "DATA & TEAMS / SETUP",
    title: "Data sources & team setup",
    description:
      "Connector onboarding, semantic mapping, data quality profiling, and team setup across authorized scopes.",
    requiredCapabilityHint: "Role SUPER_ADMIN or ADMIN",
    phaseStatus: "LIVE_DEMO_06",
  },
  {
    id: "kpis",
    label: "KPI Monitoring & Team Performance",
    group: "OPERATIONS & ANALYTICS",
    eyebrow: "ANALYTICS / KPI MONITORING",
    title: "KPI monitoring & team performance",
    description:
      "Deterministic KPI evaluations, effective-dated targets, breach history, and role/scope-enforced dashboards (Demo 09 & Demo 10).",
    requiredCapabilityHint: "VIEW permission",
    phaseStatus: "LIVE_DEMO_09_10",
  },
  {
    id: "alerts",
    label: "Alerts, Follow-up & Reports",
    group: "OPERATIONS & ANALYTICS",
    eyebrow: "OPERATIONS / ALERTS & REPORTS",
    title: "Alerts, follow-up & reports",
    description:
      "Alert lifecycle management, mandatory follow-up workflows, notifications, and governed CSV/PDF exports.",
    requiredCapabilityHint: "VIEW or EXPORT permission",
    phaseStatus: "LIVE_DEMOS_11_13",
  },
];

export function hasPermission(
  permissionCodes: readonly PermissionCode[],
  code: PermissionCode,
): boolean {
  return permissionCodes.includes(code);
}

export function isSectionVisibleForActor(
  sectionId: CustomerSectionId,
  actor: CustomerActorView,
): boolean {
  const perms = actor.permissionCodes;
  switch (sectionId) {
    case "overview":
      return true;
    case "organization":
      return actor.role === "SUPER_ADMIN" || hasPermission(perms, "ADMINISTER");
    case "sources":
      return actor.role === "SUPER_ADMIN" || actor.role === "ADMIN";
    case "kpis":
      return hasPermission(perms, "VIEW");
    case "alerts":
      return hasPermission(perms, "VIEW") || hasPermission(perms, "EXPORT");
    default:
      return false;
  }
}

export function deriveCustomerNavigation(
  actor: CustomerActorView,
): readonly CustomerNavItem[] {
  return ALL_CUSTOMER_NAV_ITEMS.filter((item) =>
    isSectionVisibleForActor(item.id, actor),
  );
}

export function getCustomerNavItem(sectionId: CustomerSectionId): CustomerNavItem {
  return (
    ALL_CUSTOMER_NAV_ITEMS.find((item) => item.id === sectionId) ??
    ALL_CUSTOMER_NAV_ITEMS[0]
  );
}

export function formatCustomerRoleLabel(role: CustomerRole): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "Customer Super Admin";
    case "ADMIN":
      return "Customer Admin";
    case "TEAM_LEADER":
      return "Team Leader";
    case "MEMBER":
      return "Member";
    default:
      return role;
  }
}

export function isTenantSuspended(actor: CustomerActorView | null): boolean {
  return actor?.tenantLifecycleState === "SUSPENDED";
}
