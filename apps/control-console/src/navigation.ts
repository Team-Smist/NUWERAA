import type { PermissionCode, PlatformRole } from "@nuweraa/shared";
import type { PlatformActorView } from "./api";

export type Section =
  | "overview"
  | "tenants"
  | "subscriptions"
  | "organizations"
  | "operators"
  | "audit"
  | "health"
  | "support";

export interface PlatformNavItem {
  readonly id: Section;
  readonly label: string;
  readonly group: "WORKSPACE" | "MANAGEMENT" | "GOVERNANCE" | "OPERATIONS";
  readonly eyebrow: string;
  readonly title: string;
  readonly description: string;
  readonly requiresAuth: boolean;
}

export const ALL_PLATFORM_NAV: readonly PlatformNavItem[] = [
  {
    id: "overview",
    label: "Overview",
    group: "WORKSPACE",
    eyebrow: "PLATFORM WORKSPACE",
    title: "Operational clarity starts here.",
    description:
      "A central workspace for platform administration, tenant lifecycle oversight and live operational health.",
    requiresAuth: false,
  },
  {
    id: "tenants",
    label: "Tenant operations",
    group: "MANAGEMENT",
    eyebrow: "PLATFORM MANAGEMENT / TENANTS",
    title: "Tenant operations",
    description:
      "Review tenant lifecycle state and manage platform onboarding within your authorized scope.",
    requiresAuth: true,
  },
  {
    id: "subscriptions",
    label: "Subscriptions & plans",
    group: "MANAGEMENT",
    eyebrow: "PLATFORM MANAGEMENT / COMMERCIAL",
    title: "Subscriptions & plans",
    description:
      "Review tenant subscription status, billing terms and configured plans. Commercial actions require approved subscription APIs and platform permissions.",
    requiresAuth: true,
  },
  {
    id: "organizations",
    label: "Organizations",
    group: "MANAGEMENT",
    eyebrow: "PLATFORM MANAGEMENT / ORGANIZATIONS",
    title: "Organization directory",
    description:
      "Explore organizations provisioned under platform tenants. Organization access follows the approved platform scope contract.",
    requiresAuth: true,
  },
  {
    id: "operators",
    label: "Platform operators",
    group: "GOVERNANCE",
    eyebrow: "GOVERNANCE / IDENTITY & ACCESS",
    title: "Platform operators & invitations",
    description:
      "Issue 24-hour single-use invitations for Platform Super Admin, Support Agent, and Operations Agent accounts via Member 02's platform auth contract.",
    requiresAuth: true,
  },
  {
    id: "audit",
    label: "Platform audit",
    group: "GOVERNANCE",
    eyebrow: "GOVERNANCE / AUDIT",
    title: "Platform audit",
    description:
      "A traceable view of platform-operator actions, outcomes and security-sensitive events.",
    requiresAuth: true,
  },
  {
    id: "health",
    label: "Health & incidents",
    group: "OPERATIONS",
    eyebrow: "OPERATIONS / SERVICE HEALTH",
    title: "Health & incidents",
    description:
      "Monitor live API, database, worker and scheduler readiness, then review operational incidents.",
    requiresAuth: false,
  },
  {
    id: "support",
    label: "Support & recovery",
    group: "OPERATIONS",
    eyebrow: "OPERATIONS / SUPPORT",
    title: "Support & recovery",
    description:
      "Handle support workflows through verified platform access and auditable actions.",
    requiresAuth: true,
  },
];

function hasPermission(
  permissionCodes: readonly PermissionCode[],
  code: PermissionCode,
): boolean {
  return permissionCodes.includes(code);
}

export function isSectionAllowedForOperator(
  sectionId: Section,
  actor: PlatformActorView | null,
): boolean {
  if (!actor) {
    return sectionId === "overview" || sectionId === "health";
  }

  const perms = actor.permissionCodes;
  switch (sectionId) {
    case "overview":
      return true;
    case "health":
      return (
        actor.role === "PLATFORM_SUPER_ADMIN" ||
        actor.role === "OPERATIONS_AGENT" ||
        actor.role === "SUPPORT_AGENT"
      );
    case "tenants":
      return (
        (actor.role === "PLATFORM_SUPER_ADMIN" ||
          actor.role === "SUPPORT_AGENT") &&
        hasPermission(perms, "VIEW")
      );
    case "subscriptions":
      return (
        actor.role === "PLATFORM_SUPER_ADMIN" &&
        (hasPermission(perms, "VIEW") || hasPermission(perms, "ADMINISTER"))
      );
    case "organizations":
      return (
        actor.role === "PLATFORM_SUPER_ADMIN" && hasPermission(perms, "VIEW")
      );
    case "operators":
      return (
        actor.role === "PLATFORM_SUPER_ADMIN" &&
        hasPermission(perms, "ADMINISTER")
      );
    case "audit":
      return (
        (actor.role === "PLATFORM_SUPER_ADMIN" ||
          actor.role === "OPERATIONS_AGENT") &&
        hasPermission(perms, "VIEW")
      );
    case "support":
      return (
        (actor.role === "PLATFORM_SUPER_ADMIN" ||
          actor.role === "SUPPORT_AGENT") &&
        hasPermission(perms, "VIEW")
      );
    default:
      return false;
  }
}

export function derivePlatformNavigation(
  actor: PlatformActorView | null,
): readonly PlatformNavItem[] {
  return ALL_PLATFORM_NAV.filter((item) =>
    isSectionAllowedForOperator(item.id, actor),
  );
}

export function getPlatformNavItem(sectionId: Section): PlatformNavItem {
  return (
    ALL_PLATFORM_NAV.find((item) => item.id === sectionId) ?? ALL_PLATFORM_NAV[0]
  );
}

export function formatPlatformRoleLabel(role: PlatformRole): string {
  switch (role) {
    case "PLATFORM_SUPER_ADMIN":
      return "Platform Super Admin";
    case "SUPPORT_AGENT":
      return "Support Agent";
    case "OPERATIONS_AGENT":
      return "Operations Agent";
    default:
      return role;
  }
}
