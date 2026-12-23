# D-037-E1 — Emergency Single-Platform-Super-Admin Recovery Addendum (PROPOSAL)

**Status:** PROPOSED — PENDING SECURITY REVIEW (`agent-09`) AND EXPLICIT PROJECT OWNER APPROVAL  
**Decision Parent:** `D-037` ([DECISION_LOG_v1.4_FINALIZATION_2026-11-18.md](../architecture/DECISION_LOG_v1.4_FINALIZATION_2026-11-18.md#L46-L52))  
**Blocker Reference:** [PLATFORM_SUPER_ADMIN_RECOVERY_BLOCKER_D037.md](./PLATFORM_SUPER_ADMIN_RECOVERY_BLOCKER_D037.md)  
**Owner:** Member 02 (Shared AuthN/AuthZ) with Member 01 / Project Owner governance sign-off and Member 05 (Control Console) UI integration  
**Date:** 2026-12-23

> **Important:** This document is a formal governance & security proposal. The exceptional break-glass endpoints defined below are **NOT** implemented until `agent-09` (Application Security) and the Project Owner explicitly approve this addendum.

---

## 1. Purpose & Strict Scope

When `>= 2` active `PLATFORM_SUPER_ADMIN` accounts exist, standard `D-037` peer-Super-Admin approval (`POST /api/v1/auth/platform/recovery/approve`) is mandatory and self-approval is strictly prohibited.

`D-037-E1` addresses **only** the deadlock where:
- `activePlatformSuperAdminCount === 1` (single-administrator state), AND
- That sole `PLATFORM_SUPER_ADMIN` cannot complete password or TOTP MFA sign-in.

**Fail-Closed Invariant:** Whenever `activePlatformSuperAdminCount !== 1`, all `D-037-E1` break-glass endpoints MUST fail closed with `HTTP 403` (`RECOVERY_APPROVAL_REQUIRED`).

---

## 2. Independently Verifiable Out-of-Band Identity Verification (No Single-Secret Auth)

A single static environment secret (`NUWERAA_PLATFORM_BREAKGLASS_SECRET` alone) is **explicitly rejected** as sole authorization. Instead, `D-037-E1` requires **dual independent out-of-band factors**:

1. **Factor 1 — Infrastructure-Provisioned Time-Bounded Secret (`Host/Env Custody`):**
   - `NUWERAA_PLATFORM_BREAKGLASS_SECRET` (minimum 32 high-entropy characters)
   - `NUWERAA_PLATFORM_BREAKGLASS_EXPIRES_AT` (ISO-8601 UTC; maximum 60-minute window from provisioning)
   - `NUWERAA_PLATFORM_BREAKGLASS_SPONSOR_REF` (non-empty accountable sponsor identifier, e.g. `"project-owner@smist"`, recorded in `AuditEvent.metadata` without secrets)
2. **Factor 2 — Independent Cryptographic Challenge-Response (`Out-of-Band Key Custody`):**
   - `NUWERAA_PLATFORM_BREAKGLASS_VERIFIER_PUBLIC_KEY` (Ed25519 public key configured separately from the runtime secret, held by the Project Owner / Governance Custodian outside the application DB).
   - The API issues a short-lived (5-minute), single-use random `challengeNonce` tied to the pending `recoveryCaseId` and target `PlatformOperator.id`.
   - The Project Owner signs the canonical payload (`nuweraa-d037-e1:${recoveryCaseId}:${targetOperatorId}:${challengeNonce}`) out-of-band with the Ed25519 private key and submits both the signature and Factor 1 secret.
   - Both factors are verified in constant time; neither factor alone can authorize recovery.

---

## 3. Secret Lifecycle, Expiry, Rotation & Abuse Protection

- **Window:** Maximum 60 minutes (`NUWERAA_PLATFORM_BREAKGLASS_EXPIRES_AT` required; missing or past expiry fails closed).
- **Single-Use / Automatic Invalidation:** Upon successful break-glass approval, the server marks the in-process break-glass nonce/window as consumed (`breakGlassConsumedAt`) and emits an `AuditEvent` (`auth.platform.recovery.break_glass_consumed`). Re-running break-glass requires rotating `NUWERAA_PLATFORM_BREAKGLASS_SECRET` and `NUWERAA_PLATFORM_BREAKGLASS_EXPIRES_AT` out-of-band.
- **Rate Limiting:** Dedicated strict bucket (`platform:recovery:break_glass`): max 3 failed attempts per 15 minutes per client/case -> `HTTP 429` (`RATE_LIMITED`) + `AuditEvent` (`auth.platform.recovery.break_glass_denied`).
- **Token Delivery:** Approval issues a standard 30-minute single-use `rec_` `RecoveryAction` token delivered **exclusively** via `AuthOutboxService` (`PLATFORM_RECOVERY`), never in HTTP JSON.
- **Mandatory Post-Approval Redemption Controls:**
  - `redeemRecovery()` MUST require `newPassword` (`assertStrongPassword`) when `verificationMethod === "BREAK_GLASS_DUAL_OOB_D037_E1"`.
  - Revokes all existing `PlatformMFAFactor`, `PlatformMFARecoveryCode`, and `PlatformAuthSession` rows.
  - Forces fresh TOTP MFA enrollment and verification before issuing a new session.
  - Requires post-recovery security review and immediate removal/rotation of `NUWERAA_PLATFORM_BREAKGLASS_*` environment variables.

---

## 4. Auditability & Actor Attribution

Every break-glass lifecycle step writes an append-only `AuditEvent`:
- `auth.platform.recovery.break_glass_challenged` (`actorDomain: "SYSTEM"`, `recoveryCaseId`, `targetPlatformOperatorId`, `sponsorRef`)
- `auth.platform.recovery.break_glass_approved` (`actorDomain: "SYSTEM"`, `verificationMethod: "BREAK_GLASS_DUAL_OOB_D037_E1"`, `sponsorRef`, `expiresAt`, `correlationId`)
- `auth.platform.recovery.break_glass_denied` (`outcome: "DENIED"`, `reason`)
- `auth.platform.recovery.redeemed` (`actorDomain: "PLATFORM"`, `actorPlatformOperatorId`, `passwordUpdated: true`, `nextStep: "MFA_ENROLL"`)

No plaintext secret, signature, password, TOTP seed, or `rec_` token is ever written to `AuditEvent` or HTTP responses.

---

## 5. Proposed API Contract (Pending Approval)

### A. `POST /api/v1/auth/platform/recovery/break-glass/challenge` (`@Public()`, rate-limited)
- **Request:** `{ recoveryCaseId: string, email: string }`
- **Preconditions:** `activePlatformSuperAdminCount === 1`, break-glass env configured & unexpired, case is `PENDING_APPROVAL` for that sole `PLATFORM_SUPER_ADMIN`.
- **Response (`200 OK`):** `{ recoveryCaseId, challengeNonce, challengePayload, expiresAt }` (5-minute nonce).

### B. `POST /api/v1/auth/platform/recovery/break-glass/approve` (`@Public()`, rate-limited)
- **Request:** `{ recoveryCaseId: string, challengeNonce: string, breakGlassSecret: string, ownerSignatureBase64: string }`
- **Response (`200 OK`):** `AccountRecoveryStatusResponseDto` (`status: "APPROVED_TOKEN_ISSUED"`, 30m `expiresAt`; raw `rec_` token dispatched via `AuthOutboxService`).

---

## 6. Explicit Approval Checklist Required Before Implementation

- [ ] `agent-09-application-security` security sign-off on dual-factor OOB verification, rate limits, and `redeemRecovery` mandatory password reset.
- [ ] Project Owner explicit approval of `D-037-E1` (including Ed25519 OOB key custody + env rotation procedure).
