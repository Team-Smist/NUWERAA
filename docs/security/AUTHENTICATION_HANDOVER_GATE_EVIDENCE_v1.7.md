# NUWERAA v1.7 — Phase A2 Authentication Handover Gate Evidence (`D-02`, `D-08`, `D-055`)

**Document ID:** `NWR-SEC-AUTH-GATE-EVIDENCE-v1.7`  
**Date Recorded:** `08 December 2026`  
**Branch:** `feat/phase-a2-auth-and-demos-01-03`  
**Accountable Implementation Owner:** **Member 02** (`agent-08-identity-access-security-engineer`)  
**Database Persistence Owner:** **Member 01** (`agent-07`, canonical 81-model `prisma/schema.prisma` & `202612080001_phase_a1_handover_gate` unchanged)  
**Shared Contract Reference:** [SHARED_AUTH_CONTRACTS_v1.7.md](../api/SHARED_AUTH_CONTRACTS_v1.7.md) & `@nuweraa/shared` (`packages/shared/src/auth/index.ts`)  
**Governance Scope:** `D-01`–`D-05` (`v1.2`), `MFA v1.3` (`MFA-T-01..11`), `D-032`–`D-037`, `D-042`–`D-044` (`v1.4`), `v1.6.1` `AuditEvent` Addendum, `D-055` (`v1.8`), Issue `#45` reconciliation, `DEMO_02`, `DEMO_03`

---

## 1. Delivered Shared AuthN/AuthZ Implementation (`apps/api/src/auth/`)

| Module File | Responsibility & Enforced Security Controls |
|---|---|
| `apps/api/src/auth/crypto.util.ts` | Node 24 `node:crypto` password strength validation (`>=12` chars, uppercase, lowercase, digit, symbol), `scryptSync` (`N=16384, r=8, p=1, keylen=64`) hashing & `timingSafeEqual` verification; AES-256-GCM TOTP seed encryption (`NUWERAA_MFA_ENCRYPTION_KEY`); 8 single-use `XXXX-XXXX` recovery codes (SHA-256 hashed at rest); 256-bit CSPRNG opaque session/workflow tokens (`cst_`, `plt_`, `cinv_`, `pinv_`, `rec_`) stored strictly as SHA-256 hashes; 5-minute HMAC-SHA256 pre-MFA `challengeToken` (`mfa_cst.` / `mfa_plt.`); `HttpOnly; SameSite=Lax; Path=/api/v1` cookie helpers (`nwr_cust_sid` vs `nwr_plat_sid`); in-memory sliding-window rate limiter (`429 RATE_LIMITED` after 5 failures). |
| `apps/api/src/auth/totp.util.ts` | RFC 4648 Base32 & RFC 6238 HMAC-SHA1 6-digit 30-second TOTP (`generateTotpSecret`, `buildOtpAuthUri`, `generateTotpCode`, `verifyTotpCode`) with `+/-1` step skew tolerance and monotonic per-actor `(actorDomain, actorId, matchedStep)` replay guard (`MFA-T-05`). |
| `apps/api/src/auth/auth.exception.ts` | `AuthHttpException` formatting every authentication/authorization failure into canonical `ApiErrorResponse` (`{ error: { code, message, traceId?, details? } }`) mapped to `AUTH_ERROR_CODES` without leaking email existence, password hashes, or cross-tenant resource existence. |
| `apps/api/src/auth/auth-audit.service.ts` | Transactional append-only `v1.6.1` `AuditEvent` emitter validating actor-domain exclusivity and `[tenantId, organizationId]` coherence via `validateAuditEventEnvelope()` and sanitizing metadata via `redactSensitiveValue()` (`D-044`). |
| `apps/api/src/auth/auth-outbox.service.ts` | Non-logged out-of-band delivery sink for single-use invitation and recovery tokens (disabled in `NODE_ENV === "production"`), ensuring HTTP responses and logs never contain raw tokens (`DEMO_02` §9). |
| `apps/api/src/auth/decorators.ts` | `@Public()` (`PUBLIC_ROUTE_METADATA_KEY = "nuweraa:isPublic"`, shared with `HealthController`), `@CustomerAuthenticated()`, `@RequireCustomerPermission()`, `@RequireCustomerRoles()`, `@PlatformAuthenticated()`, `@RequirePlatformPermission()`, `@RequirePlatformRoles()`, `@AllowWhenTenantSuspended()`, `@CurrentCustomerActor()`, `@CurrentPlatformActor()`. |
| `apps/api/src/auth/actor-context.service.ts` | Server-derived `ResolvedCustomerActorContext` (`CustomerAuthSession -> User -> Organization -> Tenant` `1:1` `D-032`, active `RoleAssignment`, `RoleAssignmentScope` + active `AdminCoverageAssignment` transitive descendant OU closure via `resolveDescendantOrganizationUnitIds` `D-043`, active `TeamLeaderAssignment` / primary `TeamMembership` `D-05`) and `ResolvedPlatformActorContext` (`PlatformAuthSession -> PlatformOperator -> PlatformRoleAssignment -> PlatformRoleAssignmentScope` `D-034`). Never trusts caller-supplied `tenantId`, `organizationId`, `role`, `permissionCodes`, or `scope`. |
| `apps/api/src/auth/nuweraa-auth.guard.ts` | Global default-deny `NuweraaGlobalAuthGuard` (`APP_GUARD`) enforcing `@Public()` allowlist, unannotated-route default-deny (`403 PERMISSION_DENIED`), pre-MFA token isolation (`403 MFA_ENROLLMENT_REQUIRED` / `MFA_CHALLENGE_REQUIRED`), bidirectional `User` ↔ `PlatformOperator` token confusion rejection (`403 IDENTITY_DOMAIN_MISMATCH` + `DENIED` `AuditEvent`), `D-042` `PENDING`/`PROVISIONING`/`DEACTIVATED` blocks, `D-033` `SUSPENDED` read-only enforcement, and Role + Scope + Permission checks. |
| `apps/api/src/auth/customer-auth.service.ts` & `customer-auth.controller.ts` | `/api/v1/auth/customer` (`DEMO_02`, `DEMO_05`): `POST /bootstrap`, `POST /login`, `POST /mfa/enroll`, `POST /mfa/verify`, `POST /mfa/challenge`, `GET /session`, `POST /logout`, `POST /invitations`, `POST /invitations/redeem`, `POST /recovery/initiate`, `POST /recovery/redeem`, plus `createInitialSuperAdminInvitationByPlatformOperator` (`DEMO_01`/`DEMO_04`) and `approveAndIssueCustomerRecoveryToken` (`D-037`). |
| `apps/api/src/auth/platform-auth.service.ts` & `platform-auth.controller.ts` | `/api/v1/auth/platform` (`DEMO_03`, `D-08`, Issue `#45` reconciled): `POST /bootstrap`, `POST /login`, `POST /mfa/enroll`, `POST /mfa/verify`, `POST /mfa/challenge`, `GET /session`, `POST /logout`, `POST /invitations`, `POST /invitations/redeem`, `POST /recovery/redeem`, plus `approveAndIssuePlatformRecoveryToken` (`D-037`). |
| `apps/api/src/auth/auth.module.ts` & `index.ts` | Exports `@Global()` `AuthModule` registering `{ provide: APP_GUARD, useClass: NuweraaGlobalAuthGuard }` and all shared AuthN/AuthZ services, guards, and decorators. |

---

## 2. Issue `#45` Reconciliation Verification (`M01 ↔ M05` → `M02` Shared Owner)

- Member 02 (`apps/api/src/auth/*`) implements the sole shared authentication, mandatory TOTP MFA, session lifecycle, and default-deny `APP_GUARD` across both separate `User` and `PlatformOperator` tables.
- Member 05 (`apps/control-console` and platform operational controllers) consumes `/api/v1/auth/platform/*`, `@PlatformAuthenticated()`, `@RequirePlatformPermission()`, and `ResolvedPlatformActorContext` with zero duplicate platform auth stack and zero polymorphic `User`/`PlatformOperator` table merging.
- Member 01 (`prisma/schema.prisma` and `prisma/migrations/`) remains untouched by Member 02.

---

## 3. Requirement & Adversarial Test Traceability Matrix (`MFA-T-01..11`, `DEMO_02`, `DEMO_03`)

| Requirement / Gate ID | Security Invariant Tested | Automated Test Location | Observed Result |
|---|---|---|---|
| `MFA-T-01` | One-time customer & platform bootstrap replay rejected (`409 BOOTSTRAP_ALREADY_COMPLETED`) + `DENIED` `AuditEvent`; invalid secret rejected (`400 BOOTSTRAP_TOKEN_INVALID`) | `auth.disposable-db.spec.ts` | **PASS** |
| `MFA-T-02` | No public customer or platform self-registration endpoint (`404`); unannotated routes default-denied (`403 PERMISSION_DENIED`) | `auth.disposable-db.spec.ts`, `auth.spec.ts` | **PASS** |
| `MFA-T-03` | 24h opaque SHA-256 hashed single-use invitations; expired (`>24h`) or reused invitation tokens rejected (`400 INVITATION_INVALID_OR_EXPIRED`) | `auth.disposable-db.spec.ts` | **PASS** |
| `MFA-T-04` | Password-only pre-MFA `challengeToken` rejected on `GET /session` and all protected routes (`403 MFA_ENROLLMENT_REQUIRED` / `MFA_CHALLENGE_REQUIRED`) | `auth.disposable-db.spec.ts`, `auth.spec.ts` | **PASS** |
| `MFA-T-05` | Invalid TOTP rejected before MFA enablement (`401 MFA_CODE_INVALID`); replayed TOTP code rejected; 5 rapid failures trigger `429 RATE_LIMITED` | `auth.disposable-db.spec.ts`, `auth.spec.ts` | **PASS** |
| `MFA-T-06` | 8 `XXXX-XXXX` recovery codes returned once, stored as SHA-256 hashes only; single-use consumption succeeds once and replay fails (`401 MFA_CODE_INVALID`) | `auth.disposable-db.spec.ts`, `auth.spec.ts` | **PASS** |
| `MFA-T-07` & `D-037` | Customer `SUPER_ADMIN` self-service recovery blocked (`403 RECOVERY_APPROVAL_REQUIRED`); approved recovery tokens enforce 30-min TTL, single-use, old factor/session revocation, and mandatory `MFA_ENROLL` | `auth.disposable-db.spec.ts` | **PASS** |
| `MFA-T-08` | Authenticated `SUPER_ADMIN` can invite Co-Super Admin post-launch (`201`) requiring 24h hashed token + password + TOTP verification | `auth.disposable-db.spec.ts` | **PASS** |
| `MFA-T-09` | `ADMIN` inviting `SUPER_ADMIN` rejected (`403 INVITATION_ROLE_CEILING_EXCEEDED`); `MEMBER` & `SUPPORT_AGENT` inviting rejected (`403 PERMISSION_DENIED`) | `auth.disposable-db.spec.ts` | **PASS** |
| `MFA-T-10` & `D-043` | Transitive descendant OU scope (`resolveDescendantOrganizationUnitIds`) + `AdminCoverageAssignment` + cross-OU & cross-tenant IDOR/BOLA rejection (`403 SCOPE_DENIED`); spoofed `x-tenant-id`/body `tenantId` ignored | `auth.disposable-db.spec.ts`, `auth.spec.ts` | **PASS** |
| `MFA-T-11` | `POST /logout` and recovery immediately revoke persisted sessions; subsequent requests with cached cookie/token fail (`401 SESSION_REVOKED`) | `auth.disposable-db.spec.ts` | **PASS** |
| `DEMO_02` §9 & `DEMO_03` §9 | Bidirectional `User` ↔ `PlatformOperator` login isolation (`401 INVALID_CREDENTIALS`) and cross-domain cookie/Bearer rejection (`403 IDENTITY_DOMAIN_MISMATCH` + `DENIED` `AuditEvent`) | `auth.disposable-db.spec.ts`, `auth.spec.ts` | **PASS** |
| `D-034` | `SUPPORT_AGENT` restricted to assigned `tenantScopeIds` (`403 SCOPE_DENIED` on unassigned tenant, `403 PERMISSION_DENIED` on `ADMINISTER`); `OPERATIONS_AGENT` blocked from customer tenant business-data scope (`403 PERMISSION_DENIED`) | `auth.disposable-db.spec.ts` | **PASS** |
| `D-033` & `D-042` | `SUSPENDED` tenant blocks mutations/invitations (`403 TENANT_SUSPENDED_READ_ONLY`) while allowing `@AllowWhenTenantSuspended("KPI_VALUES")` `GET` summary reads; `DEACTIVATED` tenant blocks operational access (`403 TENANT_DEACTIVATED`) | `auth.disposable-db.spec.ts`, `auth.spec.ts` | **PASS** |
| `v1.6.1` / `D-044` | Append-only `AuditEvent` rows persisted across `CUSTOMER`, `PLATFORM`, and `SYSTEM` with zero plaintext passwords, TOTP seeds, `otpauth://` URIs, recovery codes, or raw session/invitation/recovery tokens | `auth.disposable-db.spec.ts` | **PASS** |

---

## 4. Observed Verification Command Output (Disposable PostgreSQL 18.7)

- **Disposable Database Target:** `postgresql://postgres@127.0.0.1:54330/nuweraa_migration_test` (ephemeral Windows PostgreSQL 18.7 cluster on port `54330`; preserved `nuweraa` untouched; full `202612030001_init` + `202612080001_phase_a1_handover_gate` migration stream replayed cleanly).
- **Commands Executed:**
  1. `npm run db:validate` → `The schema at prisma\schema.prisma is valid` (exit `0`).
  2. `npm run typecheck --workspace @nuweraa/api` → `tsc --noEmit -p tsconfig.json` (exit `0`, zero errors).
  3. `npm run build --workspace @nuweraa/api` → `tsc -p tsconfig.build.json` (exit `0`, zero errors).
  4. `npx jest --config apps/api/jest.config.js apps/api/src/auth` →
     - `PASS apps/api/src/auth/auth.spec.ts`
     - `PASS apps/api/src/auth/auth.disposable-db.spec.ts`
     - `Test Suites: 2 passed, 2 total | Tests: 15 passed, 15 total` (exit `0`).

---

## 5. Remaining Integration Step for Coordinator (`agent-00` / `agent-03`)

- Wire `AuthModule` into `apps/api/src/app.module.ts` alongside any Phase B controllers bearing explicit `@RequireCustomerPermission(...)` / `@RequirePlatformPermission(...)` decorators and run `node scripts/verify-security-policy.mjs` plus browser E2E flows across `apps/customer-web` (`5173`) and `apps/control-console` (`5174`).
