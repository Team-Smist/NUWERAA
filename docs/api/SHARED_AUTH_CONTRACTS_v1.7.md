# NUWERAA v1.7 — Shared Authentication & Authorization Integration Contracts (`D-02` & `D-08`)

**Document ID:** `NWR-API-AUTH-CONTRACTS-v1.7`  
**Effective Date:** `08 December 2026`  
**Contract Architect:** `agent-03-technical-integration-lead`  
**Accountable Implementation Owner:** **Member 02** (`agent-08`, shared `User` + `PlatformOperator` AuthN/AuthZ)  
**Database Persistence Owner:** **Member 01** (`agent-07`, sole `prisma/**` & migration owner)  
**Platform Auth Consumer:** **Member 05** (`Control Console` / `apps/control-console` & platform operational endpoints)  
**Customer Auth Consumers:** **Members 01–04** (`Customer Web` / `apps/customer-web` & customer domain endpoints)  
**Audit Convention Owner:** **Member 04** (`v1.6.1` / `D-044` `AuditEvent` envelope)  
**Governance References:** `D-01`–`D-05` (`v1.2`), `MFA v1.3`, `D-032`–`D-037`, `D-042`–`D-044` (`v1.4`), `v1.6.1` `AuditEvent` Addendum, `ENGINEERING_OPERATING_MODEL_DATABASE_FIRST_FIVE_INTERFACES.md` §4, `D-055` (`v1.8`), Issue `#45`

---

## 1. Formal Reconciliation of Issue `#45` (`M01 ↔ M05` → `M02` Shared AuthN/AuthZ)

Issue `#45` was originally opened under the pre-v1.7 allocation naming `Member 01 ↔ Member 05` for the platform-operator authentication boundary. Under the project-owner-directed **v1.7 Database-First, Five-Interface Operating Model** ([ENGINEERING_OPERATING_MODEL_DATABASE_FIRST_FIVE_INTERFACES.md](../architecture/ENGINEERING_OPERATING_MODEL_DATABASE_FIRST_FIVE_INTERFACES.md) §3–§5) and Project Owner-approved **`D-055`** ([DECISION_LOG_v1.8_AUTONOMOUS_GOVERNANCE_2026-12-08.md](../architecture/DECISION_LOG_v1.8_AUTONOMOUS_GOVERNANCE_2026-12-08.md), historically recorded under Sponsor terminology), Issue `#45` is formally reconciled as follows:

1. **Member 02 (`agent-08`) is the sole shared AuthN/AuthZ implementation owner** across both strictly separated identity domains:
   - **Customer Identity Domain (`User`):** bootstrap, 24-hour single-use email invitations, Argon2id/scrypt password lifecycle, mandatory authenticator-app TOTP MFA enrollment/verification/challenge, single-use hashed recovery codes, `D-037` 30-minute recovery workflow enforcement, opaque DB-backed sessions, server-derived `ResolvedCustomerActorContext`, and customer Role + Scope + Permission (`R+S+P`) default-deny guards.
   - **Platform Identity Domain (`PlatformOperator`):** non-public operator bootstrap, operator invitations, Argon2id/scrypt password lifecycle, mandatory TOTP MFA enrollment/verification/challenge, single-use hashed recovery codes, `D-037` operator-assisted recovery, opaque DB-backed sessions, server-derived `ResolvedPlatformActorContext`, and platform `R+S+P` (`D-034`) default-deny guards.
2. **Member 01 (`agent-07`) retains sole database implementation ownership:**
   - Member 01 alone edits `prisma/schema.prisma`, constraints, triggers, `prisma/migrations/`, and shared DB fixtures (`D-01`, `D-053`, `D-054`), implementing approved persistence change requests (`DB-CR-01` for initial `DEMO_04` `CustomerInvitation` XOR inviter integrity, etc.) on behalf of Member 02.
3. **Member 05 (`Control Console`) is strictly a consumer (`D-08`):**
   - `apps/control-console` and Member 05 platform controllers consume `/api/v1/auth/platform/*`, `PlatformAuthGuard`, `@PlatformAuthenticated()`, `@RequirePlatformPermission()`, and `ResolvedPlatformActorContext` from `@nuweraa/shared`.
   - Member 05 **must not** implement a second platform auth service, local mock/dev auth bypass, polymorphic `User`/`PlatformOperator` table shortcut, or client-supplied role/scope header.
4. **Member 04 owns shared `AuditEvent` conventions (`D-04`):**
   - Member 02 emits append-only `AuditEvent` records for all authentication, invitation, MFA, session, recovery, and authorization-denial facts conforming to `AuditEventWriteInput` (`@nuweraa/shared`).

---

## 2. Shared TypeScript Contracts & Package Import Paths (`@nuweraa/shared`)

All compile-time types, constants, and pure policy helpers are exported from `@nuweraa/shared` (`packages/shared/src/auth/index.ts`, re-exported at `packages/shared/src/index.ts`):

| Category | Exact Exported Symbols (`import { ... } from "@nuweraa/shared"`) |
|---|---|
| **Roles & Verbs** | `CUSTOMER_ROLES`, `CustomerRole`, `PLATFORM_ROLES`, `PlatformRole`, `PERMISSION_CODES`, `PermissionCode`, `ACTOR_DOMAINS`, `ActorDomain` |
| **Resolved Contexts** | `ResolvedCustomerActorContext`, `ResolvedPlatformActorContext`, `SystemActorContext`, `ResolvedHumanActorContext`, `ResolvedActorContext` |
| **Lifecycle & MFA States** | `ACCOUNT_LIFECYCLE_STATES`, `AccountLifecycleState`, `AUTH_UI_STATES`, `AuthUiState`, `MFA_ENROLLMENT_STATES`, `MfaEnrollmentState`, `SESSION_STATUSES`, `SessionStatus`, `INVITATION_TTL_HOURS` (`24`), `RECOVERY_ACTION_TTL_MINUTES` (`30`) |
| **Auth Error Catalog** | `AUTH_ERROR_CODES`, `AuthErrorCode` |
| **Bootstrap & Login DTOs** | `CustomerBootstrapRequestDto`, `PlatformBootstrapRequestDto`, `BootstrapResponseDto`, `CustomerLoginRequestDto`, `PlatformLoginRequestDto`, `AuthLoginResponseDto`, `LogoutResponseDto` |
| **Invitation DTOs** | `CreateCustomerInvitationRequestDto`, `CreatePlatformInvitationRequestDto`, `InvitationCreatedResponseDto`, `RedeemInvitationRequestDto`, `RedeemInvitationResponseDto` |
| **TOTP MFA & Recovery DTOs** | `MfaEnrollRequestDto`, `MfaEnrollResponseDto`, `MfaVerifyEnrollmentRequestDto`, `MfaVerifyEnrollmentResponseDto`, `MfaChallengeRequestDto`, `MfaChallengeResponseDto`, `InitiateAccountRecoveryRequestDto`, `RedeemAccountRecoveryRequestDto`, `AccountRecoveryStatusResponseDto` |
| **Session DTOs** | `CustomerSessionResponseDto`, `PlatformSessionResponseDto` |
| **Policy Helpers** | `CUSTOMER_INVITABLE_ROLES_BY_ACTOR`, `PLATFORM_INVITABLE_ROLES_BY_ACTOR`, `canCustomerRoleInviteTarget()`, `canPlatformRoleInviteTarget()`, `getDefaultPermissionsForCustomerRole()`, `getDefaultPermissionsForPlatformRole()` |

---

## 3. Identity Separation & Session Transport Rules

1. **Zero Cross-Domain Identity Conversion:**
   - Customer endpoints accept only `User`-backed sessions (`domain === "CUSTOMER"`).
   - Platform endpoints accept only `PlatformOperator`-backed sessions (`domain === "PLATFORM"`).
   - Presenting a customer session cookie/token to `/api/v1/platform/*` (or a platform session cookie/token to `/api/v1/customer/*`) fails closed with HTTP `403` and `error.code = "IDENTITY_DOMAIN_MISMATCH"` plus a `DENIED` `AuditEvent`.
2. **Opaque Server-Validated Sessions & Distinct Cookie Namespaces:**
   - Customer cookie name: `nwr_cust_sid` (`HttpOnly; SameSite=Lax; Path=/api/v1`; `Secure` in non-localhost environments) or `Authorization: Bearer <opaque-customer-token>`.
   - Platform cookie name: `nwr_plat_sid` (`HttpOnly; SameSite=Lax; Path=/api/v1`; `Secure` in non-localhost environments) or `Authorization: Bearer <opaque-platform-token>`.
   - Raw session tokens are ≥256 bits of CSPRNG entropy; PostgreSQL stores **SHA-256 token hashes only**, never plaintext tokens.
   - Revoking or expiring a session row in PostgreSQL invalidates access immediately on the next request (`MFA-T-11`).
3. **Pre-MFA Session Isolation (`MFA-T-04`):**
   - Password verification without completed TOTP enrollment/challenge issues only a short-lived pre-MFA challenge state (`PASSWORD_ACCEPTED_MFA_PENDING` / `MFA_ENROLLMENT_PENDING`).
   - Pre-MFA tokens are valid **exclusively** on `/api/v1/auth/{customer|platform}/mfa/*` and `/logout`; every operational endpoint rejects pre-MFA tokens with HTTP `403` (`MFA_ENROLLMENT_REQUIRED` or `MFA_CHALLENGE_REQUIRED`).

---

## 4. API Endpoints & DTO Contract

### 4.1 Customer Auth Controller (`apps/api/src/auth/customer-auth.controller.ts`)

Base route: `/api/v1/auth/customer`

| Method & Path | Auth Decorator | Request DTO | Response DTO | Notes & Invariants |
|---|---|---|---|---|
| `POST /bootstrap` | `@Public()` | `CustomerBootstrapRequestDto` | `BootstrapResponseDto` | One-time non-public deployment secret; replay rejected (`409 BOOTSTRAP_ALREADY_COMPLETED`, `MFA-T-01`). Requires password + TOTP verification before operational access. |
| `POST /login` | `@Public()` | `CustomerLoginRequestDto` | `AuthLoginResponseDto` | Verifies email + password against `User`; returns `nextStep: "MFA_ENROLL" \| "MFA_CHALLENGE"` and pre-MFA `challengeToken` (never grants operational session directly). |
| `POST /mfa/enroll` | `@Public()` *(pre-MFA token)* | `MfaEnrollRequestDto` | `MfaEnrollResponseDto` | Generates AES-256-GCM encrypted TOTP seed; returns `otpauthUri` + `manualEntryKey` **once** over short-lived pre-MFA state. |
| `POST /mfa/verify` | `@Public()` *(pre-MFA token)* | `MfaVerifyEnrollmentRequestDto` | `MfaVerifyEnrollmentResponseDto` | Validates 6-digit TOTP before enabling MFA; returns single-use `recoveryCodes` **once** (stored hashed only) and upgrades to active session. |
| `POST /mfa/challenge` | `@Public()` *(pre-MFA token)* | `MfaChallengeRequestDto` | `MfaChallengeResponseDto` | Verifies live 6-digit TOTP or single-use recovery code; issues active `nwr_cust_sid` session. |
| `GET /session` | `@CustomerAuthenticated()` | — | `CustomerSessionResponseDto` | Returns server-derived `ResolvedCustomerActorContext`, `tenantLifecycleState`, and session expiry. |
| `POST /logout` | `@CustomerAuthenticated()` | — | `LogoutResponseDto` | Revokes persisted session and clears `nwr_cust_sid`. |
| `POST /invitations` | `@RequireCustomerPermission("ADMINISTER")` | `CreateCustomerInvitationRequestDto` | `InvitationCreatedResponseDto` | Enforces `canCustomerRoleInviteTarget()` (`MFA-T-08`, `MFA-T-09`) and inviter OU/Team scope; stores SHA-256 hash only, 24h expiry. |
| `POST /invitations/redeem` | `@Public()` | `RedeemInvitationRequestDto` | `RedeemInvitationResponseDto` | Single-use 24h token check (`MFA-T-03`); sets password hash and transitions user to `MFA_ENROLLMENT_PENDING`. |
| `POST /recovery/initiate` | `@Public()` | `InitiateAccountRecoveryRequestDto` | `AccountRecoveryStatusResponseDto` | Initiates `D-037` recovery workflow (30-min TTL; `ADMIN` requires `SUPER_ADMIN` approval; `SUPER_ADMIN` requires operator-assisted process, `MFA-T-07`). |
| `POST /recovery/redeem` | `@Public()` | `RedeemAccountRecoveryRequestDto` | `AuthLoginResponseDto` | Single-use within 30 minutes (`D-037`); triggers mandatory TOTP re-enrollment (`MFA_ENROLL`), never disables MFA. |

### 4.2 Platform Auth Controller (`apps/api/src/auth/platform-auth.controller.ts`)

Base route: `/api/v1/auth/platform` (Consumed by Member 05 `apps/control-console`)

| Method & Path | Auth Decorator | Request DTO | Response DTO | Notes & Invariants |
|---|---|---|---|---|
| `POST /bootstrap` | `@Public()` | `PlatformBootstrapRequestDto` | `BootstrapResponseDto` | One-time non-public initial `PLATFORM_SUPER_ADMIN` bootstrap; replay rejected (`409`). |
| `POST /login` | `@Public()` | `PlatformLoginRequestDto` | `AuthLoginResponseDto` | Verifies `PlatformOperator` credentials; returns `nextStep: "MFA_ENROLL" \| "MFA_CHALLENGE"`. Rejects customer `User` accounts. |
| `POST /mfa/enroll` | `@Public()` *(pre-MFA token)* | `MfaEnrollRequestDto` | `MfaEnrollResponseDto` | Issues protected TOTP enrollment secret once for `PlatformOperator`. |
| `POST /mfa/verify` | `@Public()` *(pre-MFA token)* | `MfaVerifyEnrollmentRequestDto` | `MfaVerifyEnrollmentResponseDto` | Enables `PlatformOperator` TOTP after live 6-digit verification; returns single-use recovery codes once. |
| `POST /mfa/challenge` | `@Public()` *(pre-MFA token)* | `MfaChallengeRequestDto` | `MfaChallengeResponseDto` | Completes mandatory second factor and issues `nwr_plat_sid` session. |
| `GET /session` | `@PlatformAuthenticated()` | — | `PlatformSessionResponseDto` | Returns server-derived `ResolvedPlatformActorContext` (`role`, `scopeType`, `tenantScopeIds`, `permissionCodes`). |
| `POST /logout` | `@PlatformAuthenticated()` | — | `LogoutResponseDto` | Revokes `PlatformOperator` session and clears `nwr_plat_sid`. |
| `POST /invitations` | `@RequirePlatformPermission("ADMINISTER")` | `CreatePlatformInvitationRequestDto` | `InvitationCreatedResponseDto` | Restricted to `PLATFORM_SUPER_ADMIN` (`canPlatformRoleInviteTarget()`); 24h single-use hashed token. |
| `POST /invitations/redeem` | `@Public()` | `RedeemInvitationRequestDto` | `RedeemInvitationResponseDto` | Redeems operator invitation, sets password hash, requires TOTP enrollment before access. |
| `POST /recovery/redeem` | `@Public()` | `RedeemAccountRecoveryRequestDto` | `AuthLoginResponseDto` | Operator-assisted audited recovery (`D-037`, 30-min single-use TTL); requires TOTP re-enrollment. |

---

## 5. Guard, Decorator & Scope Derivation Architecture (`D-055`)

Per Ring-0 policy (`scripts/verify-security-policy.mjs`), `AuthModule` registers a global default-deny `APP_GUARD` in `AppModule`:

1. **Pinned `@Public()` Controller Allowlist (`D-055`):**
   - `@Public()` is permitted **only** in:
     - `apps/api/src/health/health.controller.ts`
     - `apps/api/src/auth/customer-auth.controller.ts`
     - `apps/api/src/auth/platform-auth.controller.ts`
     - `apps/api/src/billing/payhere-webhook.controller.ts`
   - Any other controller using `@Public()` or omitting an explicit auth decorator fails `node scripts/verify-security-policy.mjs`.
2. **Required Controller/Handler Decorators:**
   - `@CustomerAuthenticated()` — requires active MFA-verified `User` session and attaches server-derived `ResolvedCustomerActorContext`.
   - `@RequireCustomerPermission(...permissions: PermissionCode[])` — enforces `CustomerAuthGuard` + `R+S+P` permission check + tenant lifecycle gate (`D-033` blocks mutations/exports/uploads/evidence/AI when `Tenant` is `SUSPENDED`; `D-042` blocks all customer access when `DEACTIVATED`).
   - `@PlatformAuthenticated()` — requires active MFA-verified `PlatformOperator` session (`PlatformAuthGuard`) and attaches server-derived `ResolvedPlatformActorContext`.
   - `@RequirePlatformPermission(...permissions: PermissionCode[])` — enforces `PlatformAuthGuard` + `D-034` platform role/scope/permission matrix (`PLATFORM` vs `TENANT` `tenantScopeIds`).
3. **Server-Side Scope Derivation (`D-032`, `D-034`, `D-043`):**
   - `SUPER_ADMIN`: organization-wide within their single `1:1` `Organization` ↔ `Tenant` (`D-032`).
   - `ADMIN`: union of assigned `RoleAssignmentScope` `OrganizationUnit` IDs **plus transitive descendant units** (`D-04`, `D-043`).
   - `TEAM_LEADER`: active `TeamLeaderAssignment` (`teamScopeIds` has at most 1 active `Team`, `D-05`).
   - `MEMBER`: active primary `TeamMembership` (`teamScopeIds` has at most 1 active `Team`, `D-05`) and own/assigned records.
   - Caller-supplied `tenantId`, `organizationId`, `role`, `scope`, or `permissionCodes` in headers, query params, or JSON bodies are **never** treated as authorization evidence.

---

## 6. Error Semantics (`ApiErrorResponse`)

All authentication and authorization failures return `ApiErrorResponse` (`{ error: { code, message, traceId?, details? } }`) without leaking whether an email exists, password vs MFA hashes, or cross-tenant object existence:

| HTTP Status | `AUTH_ERROR_CODES` | Trigger |
|---:|---|---|
| `400` | `INVITATION_INVALID_OR_EXPIRED`, `RECOVERY_EXPIRED_OR_USED`, `BOOTSTRAP_TOKEN_INVALID` | Malformed, expired (>24h invite / >30m recovery), or already-redeemed single-use token. |
| `401` | `AUTH_REQUIRED`, `INVALID_CREDENTIALS`, `MFA_CODE_INVALID`, `SESSION_EXPIRED`, `SESSION_REVOKED` | Missing/invalid credentials, invalid TOTP/recovery code, or expired/revoked session. |
| `403` | `IDENTITY_DOMAIN_MISMATCH`, `MFA_ENROLLMENT_REQUIRED`, `MFA_CHALLENGE_REQUIRED`, `INVITATION_ROLE_CEILING_EXCEEDED`, `RECOVERY_APPROVAL_REQUIRED`, `TENANT_SUSPENDED_READ_ONLY`, `TENANT_DEACTIVATED`, `PERMISSION_DENIED`, `SCOPE_DENIED` | Cross-domain token, pre-MFA token on protected route, over-privileged invite (`MFA-T-09`), `D-033`/`D-042` lifecycle block, or R+S+P denial. |
| `409` | `BOOTSTRAP_ALREADY_COMPLETED` | Attempted replay of one-time customer or platform bootstrap (`MFA-T-01`). |
| `423` | `ACCOUNT_LOCKED`, `ACCOUNT_DEACTIVATED` | Locked or deactivated user/operator account. |
| `429` | `RATE_LIMITED` | Login, TOTP verification, invitation resend/redeem, or recovery brute-force throttling (`MFA-T-03`, `MFA-T-05`). |

---

## 7. Audit Boundary (`v1.6.1` / `D-044`) & Required Verification Suites

- **Transactional Audit Emission:** Every bootstrap, invitation creation/redemption/revocation, login failure/success, MFA enrollment/verification/failure, recovery initiation/redemption, session revocation, and authorization denial emits an append-only `AuditEvent` validated via `validateAuditEventEnvelope()`:
  - Customer auth events: `actorDomain: "CUSTOMER"`, `actorUserId`, `tenantId`, `organizationId`, `correlationId`. (Pre-authentication unknown-actor login denials emit `actorDomain: "SYSTEM"`, `systemActorKey: "auth.customer.guard"` with scoped `[tenantId, organizationId]` when tenant-resolved or `[null, null]` when global.)
  - Platform auth events: `actorDomain: "PLATFORM"`, `actorPlatformOperatorId`, `[null, null]` for global operator login/MFA or `[tenantId, organizationId]` for tenant-targeted actions (e.g., `DEMO_04` initial customer `SUPER_ADMIN` invitation).
  - Never write plaintext passwords, raw tokens, `otpauthUri`, TOTP seeds, or recovery codes to `AuditEvent.metadata`; pass metadata through `redactSensitiveValue()`.
- **Mandatory Automated Verification (`D-055` & `MFA-T-01..11`):**
  1. `MFA-T-01..11` positive and negative unit/integration tests on disposable `nuweraa_migration_test`.
  2. Cross-domain token confusion negative suite (`User` session against `/api/v1/platform/*` and `PlatformOperator` session against `/api/v1/customer/*` → `403 IDENTITY_DOMAIN_MISMATCH`).
  3. Over-privileged invitation negative suite (`ADMIN` inviting `SUPER_ADMIN`, `TEAM_LEADER`/`MEMBER` inviting any role, `SUPPORT_AGENT`/`OPERATIONS_AGENT` inviting any operator → `403 INVITATION_ROLE_CEILING_EXCEEDED`).
  4. Cross-tenant BOLA/IDOR & `D-033` suspended-tenant mutation block negative suite.
  5. Browser E2E verification across `apps/customer-web` (`5173`) and `apps/control-console` (`5174`) against real `apps/api` (`3000`).
