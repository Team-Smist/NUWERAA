/**
 * Shared Authentication & Authorization contracts (`D-02`, `D-08`, Issue `#45` reconciled).
 * Member 02 owns shared customer `User` and platform `PlatformOperator` AuthN/AuthZ.
 * Clients must never choose their own tenant, organization, role, scope, or permissions.
 */
import type { TenantLifecycleState } from "../tenancy";

export const CUSTOMER_ROLES = ["SUPER_ADMIN", "ADMIN", "TEAM_LEADER", "MEMBER"] as const;
export type CustomerRole = (typeof CUSTOMER_ROLES)[number];

export const PLATFORM_ROLES = ["PLATFORM_SUPER_ADMIN", "SUPPORT_AGENT", "OPERATIONS_AGENT"] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export const PERMISSION_CODES = [
  "VIEW",
  "CREATE",
  "UPDATE",
  "DELETE",
  "EXPORT",
  "ASSIGN",
  "APPROVE",
  "ADMINISTER",
] as const;
export type PermissionCode = (typeof PERMISSION_CODES)[number];

export const ACTOR_DOMAINS = ["CUSTOMER", "PLATFORM", "SYSTEM"] as const;
export type ActorDomain = (typeof ACTOR_DOMAINS)[number];

export const ACCOUNT_LIFECYCLE_STATES = [
  "INVITED",
  "PASSWORD_SETUP",
  "MFA_ENROLLMENT_PENDING",
  "MFA_VERIFIED",
  "ACTIVE",
  "LOCKED",
  "DEACTIVATED",
] as const;
export type AccountLifecycleState = (typeof ACCOUNT_LIFECYCLE_STATES)[number];

export const AUTH_UI_STATES = [
  "INVITED",
  "PASSWORD_SETUP",
  "MFA_ENROLLMENT_PENDING",
  "MFA_VERIFIED",
  "ACTIVE",
  "PASSWORD_ACCEPTED_MFA_PENDING",
  "MFA_FAILED",
  "MFA_EXPIRED",
  "RECOVERY_VERIFICATION",
  "SESSION_ACTIVE",
  "SESSION_EXPIRED",
  "SESSION_REVOKED",
] as const;
export type AuthUiState = (typeof AUTH_UI_STATES)[number];

export const MFA_ENROLLMENT_STATES = [
  "NOT_ENROLLED",
  "PENDING_VERIFICATION",
  "VERIFIED",
  "RECOVERY_REQUIRED",
] as const;
export type MfaEnrollmentState = (typeof MFA_ENROLLMENT_STATES)[number];

export const SESSION_STATUSES = [
  "MFA_PENDING",
  "ACTIVE",
  "EXPIRED",
  "REVOKED",
] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

/** v1.2 D-02 & MFA v1.3: single-use opaque invitation tokens expire after 24 hours. */
export const INVITATION_TTL_HOURS = 24 as const;

/** v1.4 D-037: single-use audited account/MFA recovery actions expire after 30 minutes. */
export const RECOVERY_ACTION_TTL_MINUTES = 30 as const;

export const CUSTOMER_SESSION_COOKIE_NAME = "nwr_cust_sid" as const;
export const PLATFORM_SESSION_COOKIE_NAME = "nwr_plat_sid" as const;

export interface ResolvedCustomerActorContext {
  readonly domain: "CUSTOMER";
  readonly actorId: string;
  readonly tenantId: string;
  readonly organizationId: string;
  readonly role: CustomerRole;
  readonly permissionCodes: readonly PermissionCode[];
  readonly organizationUnitScopeIds: readonly string[];
  readonly teamScopeIds: readonly string[];
  readonly sessionId?: string;
  readonly mfaVerified?: boolean;
  readonly tenantLifecycleState?: TenantLifecycleState;
}

export interface ResolvedPlatformActorContext {
  readonly domain: "PLATFORM";
  readonly actorId: string;
  readonly role: PlatformRole;
  readonly scopeType: "PLATFORM" | "TENANT";
  readonly tenantScopeIds: readonly string[];
  readonly permissionCodes: readonly PermissionCode[];
  readonly sessionId?: string;
  readonly mfaVerified?: boolean;
}

export interface SystemActorContext {
  readonly domain: "SYSTEM";
  readonly systemActorKey: string;
  readonly initiatingCustomerUserId?: string | null;
  readonly tenantId?: string | null;
  readonly organizationId?: string | null;
  readonly correlationId?: string;
}

export type ResolvedHumanActorContext =
  | ResolvedCustomerActorContext
  | ResolvedPlatformActorContext;

export type ResolvedActorContext =
  | ResolvedCustomerActorContext
  | ResolvedPlatformActorContext
  | SystemActorContext;

export const AUTH_ERROR_CODES = [
  "AUTH_REQUIRED",
  "INVALID_CREDENTIALS",
  "IDENTITY_DOMAIN_MISMATCH",
  "MFA_ENROLLMENT_REQUIRED",
  "MFA_CHALLENGE_REQUIRED",
  "MFA_CODE_INVALID",
  "SESSION_EXPIRED",
  "SESSION_REVOKED",
  "ACCOUNT_LOCKED",
  "ACCOUNT_DEACTIVATED",
  "INVITATION_INVALID_OR_EXPIRED",
  "INVITATION_ROLE_CEILING_EXCEEDED",
  "BOOTSTRAP_ALREADY_COMPLETED",
  "BOOTSTRAP_TOKEN_INVALID",
  "RECOVERY_EXPIRED_OR_USED",
  "RECOVERY_APPROVAL_REQUIRED",
  "TENANT_SUSPENDED_READ_ONLY",
  "TENANT_DEACTIVATED",
  "PERMISSION_DENIED",
  "SCOPE_DENIED",
  "RATE_LIMITED",
] as const;
export type AuthErrorCode = (typeof AUTH_ERROR_CODES)[number];

/**
 * Approved customer role invitation ceiling (`MFA-T-08`, `MFA-T-09`, `DEMO_05`):
 * - SUPER_ADMIN may invite Co-Super Admin (post-launch) and Admin / Team Leader / Member.
 * - ADMIN may invite Admin / Team Leader / Member strictly within assigned OU scope, never SUPER_ADMIN.
 * - TEAM_LEADER and MEMBER cannot invite users or grant roles.
 */
export const CUSTOMER_INVITABLE_ROLES_BY_ACTOR: Readonly<
  Record<CustomerRole, readonly CustomerRole[]>
> = {
  SUPER_ADMIN: ["SUPER_ADMIN", "ADMIN", "TEAM_LEADER", "MEMBER"],
  ADMIN: ["ADMIN", "TEAM_LEADER", "MEMBER"],
  TEAM_LEADER: [],
  MEMBER: [],
};

export const PLATFORM_INVITABLE_ROLES_BY_ACTOR: Readonly<
  Record<PlatformRole, readonly PlatformRole[]>
> = {
  PLATFORM_SUPER_ADMIN: ["PLATFORM_SUPER_ADMIN", "SUPPORT_AGENT", "OPERATIONS_AGENT"],
  SUPPORT_AGENT: [],
  OPERATIONS_AGENT: [],
};

export function canCustomerRoleInviteTarget(
  inviterRole: CustomerRole,
  targetRole: CustomerRole,
): boolean {
  const allowed = CUSTOMER_INVITABLE_ROLES_BY_ACTOR[inviterRole];
  return Array.isArray(allowed) && allowed.includes(targetRole);
}

export function canPlatformRoleInviteTarget(
  inviterRole: PlatformRole,
  targetRole: PlatformRole,
): boolean {
  const allowed = PLATFORM_INVITABLE_ROLES_BY_ACTOR[inviterRole];
  return Array.isArray(allowed) && allowed.includes(targetRole);
}

export const DEFAULT_CUSTOMER_ROLE_PERMISSIONS: Readonly<
  Record<CustomerRole, readonly PermissionCode[]>
> = {
  SUPER_ADMIN: [
    "VIEW",
    "CREATE",
    "UPDATE",
    "DELETE",
    "EXPORT",
    "ASSIGN",
    "APPROVE",
    "ADMINISTER",
  ],
  ADMIN: ["VIEW", "CREATE", "UPDATE", "DELETE", "EXPORT", "ASSIGN", "ADMINISTER"],
  TEAM_LEADER: ["VIEW", "CREATE", "UPDATE", "EXPORT", "ASSIGN"],
  MEMBER: ["VIEW", "CREATE", "UPDATE", "EXPORT"],
};

export const DEFAULT_PLATFORM_ROLE_PERMISSIONS: Readonly<
  Record<PlatformRole, readonly PermissionCode[]>
> = {
  PLATFORM_SUPER_ADMIN: [
    "VIEW",
    "CREATE",
    "UPDATE",
    "DELETE",
    "EXPORT",
    "ASSIGN",
    "APPROVE",
    "ADMINISTER",
  ],
  SUPPORT_AGENT: ["VIEW", "CREATE", "UPDATE", "ASSIGN"],
  OPERATIONS_AGENT: ["VIEW", "UPDATE"],
};

export function getDefaultPermissionsForCustomerRole(
  role: CustomerRole,
): readonly PermissionCode[] {
  return DEFAULT_CUSTOMER_ROLE_PERMISSIONS[role] ?? [];
}

export function getDefaultPermissionsForPlatformRole(
  role: PlatformRole,
): readonly PermissionCode[] {
  return DEFAULT_PLATFORM_ROLE_PERMISSIONS[role] ?? [];
}

/* -------------------------------------------------------------------------- */
/* Auth API Request & Response DTOs (`/api/v1/auth/customer/*` & `platform/*`) */
/* -------------------------------------------------------------------------- */

export interface CustomerBootstrapRequestDto {
  readonly bootstrapSecret: string;
  readonly tenantCode: string;
  readonly email: string;
  readonly fullName: string;
  readonly password: string;
}

export interface PlatformBootstrapRequestDto {
  readonly bootstrapSecret: string;
  readonly email: string;
  readonly fullName: string;
  readonly password: string;
}

export interface BootstrapResponseDto {
  readonly actorDomain: "CUSTOMER" | "PLATFORM";
  readonly actorId: string;
  readonly accountState: "MFA_ENROLLMENT_PENDING";
  readonly nextStep: "MFA_ENROLL";
  readonly challengeToken: string;
  readonly challengeExpiresAt: string;
}

export interface CustomerLoginRequestDto {
  readonly email: string;
  readonly password: string;
}

export interface PlatformLoginRequestDto {
  readonly email: string;
  readonly password: string;
}

export interface AuthLoginResponseDto {
  readonly actorDomain: "CUSTOMER" | "PLATFORM";
  readonly nextStep: "MFA_ENROLL" | "MFA_CHALLENGE";
  readonly challengeToken: string;
  readonly challengeExpiresAt: string;
}

export interface CreateCustomerInvitationRequestDto {
  readonly email: string;
  readonly fullName?: string;
  readonly targetRole: CustomerRole;
  readonly organizationUnitScopeIds?: readonly string[];
  readonly teamId?: string;
}

export interface CreatePlatformInvitationRequestDto {
  readonly email: string;
  readonly fullName?: string;
  readonly targetRole: PlatformRole;
  readonly scopeType: "PLATFORM" | "TENANT";
  readonly tenantScopeIds?: readonly string[];
}

export interface InvitationCreatedResponseDto {
  readonly invitationId: string;
  readonly actorDomain: "CUSTOMER" | "PLATFORM";
  readonly email: string;
  readonly targetRole: CustomerRole | PlatformRole;
  readonly expiresAt: string;
}

export interface CustomerInvitationSummaryDto {
  readonly invitationId: string;
  readonly email: string;
  readonly intendedRole: CustomerRole;
  readonly status: "PENDING" | "ACCEPTED" | "EXPIRED" | "REVOKED";
  readonly expiresAt: string;
  readonly consumedAt: string | null;
  readonly createdByUserId: string | null;
  readonly createdByPlatformOperatorId: string | null;
  readonly teamId: string | null;
  readonly organizationUnitScopeIds: readonly string[];
}

export interface CustomerUserSummaryDto {
  readonly userId: string;
  readonly displayName: string;
  readonly email: string;
  readonly accountStatus: string;
  readonly mfaStatus: string;
  readonly role: CustomerRole | null;
  readonly createdAt: string;
}

export interface CustomerMembershipViewDto {
  readonly userId: string;
  readonly role: CustomerRole | null;
  readonly organizationUnitIds: readonly string[];
  readonly teams: readonly {
    readonly teamId: string;
    readonly teamName: string;
    readonly organizationUnitId: string;
    readonly relationship: "TEAM_LEADER" | "MEMBER";
    readonly isPrimary: boolean | null;
  }[];
}

export interface RedeemInvitationRequestDto {
  readonly invitationToken: string;
  readonly fullName?: string;
  readonly password: string;
}

export interface RedeemInvitationResponseDto {
  readonly actorDomain: "CUSTOMER" | "PLATFORM";
  readonly actorId: string;
  readonly accountState: "MFA_ENROLLMENT_PENDING";
  readonly nextStep: "MFA_ENROLL";
  readonly challengeToken: string;
  readonly challengeExpiresAt: string;
}

export interface MfaEnrollRequestDto {
  readonly challengeToken: string;
}

export interface MfaEnrollResponseDto {
  readonly enrollmentId: string;
  readonly otpauthUri: string;
  readonly manualEntryKey: string;
  readonly expiresAt: string;
}

export interface MfaVerifyEnrollmentRequestDto {
  readonly challengeToken: string;
  readonly enrollmentId: string;
  readonly totpCode: string;
}

export interface MfaVerifyEnrollmentResponseDto {
  readonly actorDomain: "CUSTOMER" | "PLATFORM";
  readonly mfaVerified: true;
  /** Displayed once at MFA enrollment completion; persisted hashed only. */
  readonly recoveryCodes: readonly string[];
  readonly sessionExpiresAt: string;
}

export interface MfaChallengeRequestDto {
  readonly challengeToken: string;
  readonly totpCode?: string;
  readonly recoveryCode?: string;
}

export interface MfaChallengeResponseDto {
  readonly actorDomain: "CUSTOMER" | "PLATFORM";
  readonly mfaVerified: true;
  readonly usedRecoveryCode: boolean;
  readonly sessionExpiresAt: string;
}

export interface InitiateAccountRecoveryRequestDto {
  readonly email: string;
  readonly reason: string;
  readonly supportCaseId?: string;
}

export interface AccountRecoveryStatusResponseDto {
  readonly recoveryCaseId: string;
  readonly status: "PENDING_APPROVAL" | "APPROVED_TOKEN_ISSUED" | "REDEEMED" | "EXPIRED" | "REJECTED";
  readonly expiresAt: string;
  readonly requiresOperatorOrSuperAdminApproval: boolean;
}

export interface RedeemAccountRecoveryRequestDto {
  readonly recoveryToken: string;
  readonly newPassword?: string;
}

export interface ApprovePlatformRecoveryRequestDto {
  readonly recoveryCaseId?: string;
  readonly targetPlatformOperatorId?: string;
  readonly reason?: string;
}

export interface PlatformRecoveryCaseSummaryDto {
  readonly recoveryCaseId: string;
  readonly targetPlatformOperatorId: string;
  readonly targetEmail: string;
  readonly targetDisplayName: string;
  readonly caseStatus: string;
  readonly verificationStatus: string;
  readonly openedAt: string;
}

export interface ListPlatformRecoveryCasesResponseDto {
  readonly cases: readonly PlatformRecoveryCaseSummaryDto[];
}

export interface CustomerSessionResponseDto {
  readonly authenticated: true;
  readonly actor: ResolvedCustomerActorContext;
  readonly sessionExpiresAt: string;
}

export interface PlatformSessionResponseDto {
  readonly authenticated: true;
  readonly actor: ResolvedPlatformActorContext;
  readonly sessionExpiresAt: string;
}

export interface LogoutResponseDto {
  readonly revoked: true;
  readonly revokedAt: string;
}
