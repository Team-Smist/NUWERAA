# D-037 Platform Super Admin Recovery — Engineering Blocker

**Status:** BLOCKED — independent recovery approval path unavailable for the current single-operator state  
**Severity:** High — privileged platform administration access is unavailable  
**Affected identity:** Platform identity domain (`PlatformOperator`)  
**Decision reference:** D-037 (30-minute, single-use, audited recovery)  
**Implementation owner:** Member 02 — shared Authentication & Authorization  
**Coordination:** Member 01 / Project Owner; Member 05 — Control Console integration; security reviewer  
**Recorded:** 2026-12-23  
**Target:** Resolve before the 02 January 2027 MVP demonstration

## 1. Observed state

The project owner reported that the existing Platform Super Admin password is no longer known and cannot complete Operator Sign-In.

The following local-runtime/database observations were supplied during the investigation:

- The Control Console became reachable after the API was started on port 18080 and Vite was configured to proxy to that port.
- The API readiness endpoint returned `status: ready`, with database, worker and scheduler checks reported as up.
- A read-only Prisma query returned exactly one `PlatformOperator`.
- A read-only projection for that record reported `accountStatus: ACTIVE` and `mfaStatus: VERIFIED`.
- Login with the remembered/attempted password returned HTTP 401 `INVALID_CREDENTIALS`.

These are operator-supplied local observations, not independently reproduced CI or production evidence. No password, password hash, MFA secret, recovery code, session token or recovery token is recorded here.

## 2. Code-path findings

The reviewed local source paths and reported contents show:

- `apps/api/src/auth/platform-auth.controller.ts` exposes platform recovery redemption at `POST /api/v1/auth/platform/recovery/redeem`.
- `apps/api/src/auth/platform-auth.service.ts` contains `approveAndIssuePlatformRecoveryToken()`.
- That method requires the approver role to be `PLATFORM_SUPER_ADMIN`.
- It rejects self-approval when the approver actor ID equals the target PlatformOperator ID.
- It creates a recovery case/action, records an audit event, enqueues a recovery outbox message and issues a 30-minute token.
- Redemption consumes the action once, revokes existing platform MFA factors/recovery codes and active sessions, optionally updates the password, moves the operator to `MFA_ENROLLMENT_PENDING` / `RECOVERY_REQUIRED`, and returns an MFA-enrollment challenge.
- A repository-wide source search reported no production caller of `approveAndIssuePlatformRecoveryToken()` outside its own declaration. The only other match was generated declaration output.
- The platform controller search reported no dedicated platform recovery-approval route. The existing recovery UI provides token redemption, not a demonstrated approval path.

The source search and local database observations require confirmation against the current integrated branch before implementation decisions are finalized.

## 3. Blocker

The only existing PlatformOperator is the target account. D-037 implementation explicitly prohibits that operator from approving its own recovery. No second independent Platform Super Admin has been established, and no reachable, documented out-of-band approval workflow or exposed approval API has been demonstrated.

Consequently, the existing account cannot currently obtain a recovery token through the demonstrated application flow. This is an access-recovery and governance workflow gap, not a reason to weaken authentication.

## 4. Required resolution

Member 02, as shared AuthN/AuthZ owner, must propose and implement a reviewed recovery-approval workflow consistent with approved D-037 and Version 1.2 protections. Member 01 / Project Owner must coordinate governance approval and cross-member acceptance. Member 05 must integrate only the approved API contract into Control Console.

The resolution must:

1. Preserve the separation of customer `User` and platform `PlatformOperator` identity domains.
2. Preserve server-side authorization, default deny, least privilege, MFA, tenant/scope isolation and append-only audit.
3. Define an independently verifiable identity/authority approval path for the single-Platform-Super-Admin bootstrap/recovery scenario. Project ownership alone must not silently grant runtime authentication authority.
4. Define separation of duties and prevent an operator from self-approving. Any exceptional emergency mechanism must have explicit governance approval, narrowly scoped authority, strong independent verification, expiry, one-time use, audit evidence and post-recovery review.
5. Expose an authenticated/authorized approval operation only after the contract, guards, DTO validation, audit events, outbox handling and negative tests are reviewed.
6. Ensure redemption invalidates prior sessions and MFA factors/codes as specified, requires a new password where appropriate, and enforces fresh TOTP enrollment/verification.
7. Add positive and negative tests covering unauthorized approvers, self-approval, wrong identity domain, expired/replayed tokens, concurrent redemption, audit/outbox behavior and MFA re-enrollment.
8. Verify the complete browser workflow against a disposable PostgreSQL database. Do not use or mutate the existing `nuweraa` database for migration experiments.
9. Update D-037 decision/evidence documentation and the authentication handover gate only after implementation and verification evidence exists.

## 5. Explicitly prohibited workarounds

Until the approved resolution is implemented, do not:

- Attempt to retrieve or reverse a plaintext password from the stored password hash.
- Directly update `passwordHash` or MFA records in the database.
- Create a second Super Admin or alter role assignments merely to bypass the approval restriction.
- Invoke the service method through an ad hoc script, bypass guards, fabricate a recovery token, or disable self-approval checks.
- Re-bootstrap the existing platform identity or delete/recreate the existing operator.
- Claim recovery is complete based only on a successful build, unit test, static screen or database status.

## 6. Acceptance evidence

This blocker may be moved to **Verified** only when all of the following are attached to the implementation PR:

- Approved D-037 governance decision/change-control reference.
- Reviewed API contract and authorization matrix.
- Code review and security review for the approval and redemption paths.
- Passing positive and negative automated tests.
- Disposable-PostgreSQL integration evidence.
- Browser evidence showing approval, token redemption, password reset, fresh MFA enrollment/verification and successful subsequent login.
- Audit evidence demonstrating approver identity, target identity, reason, outcome, correlation and single-use expiry without exposing secrets.

## 7. Current tracking

| Item | Status | Evidence / next action |
|---|---|---|
| Existing PlatformOperator | Verified (operator-supplied local DB read) | One record; ACTIVE; MFA VERIFIED |
| API readiness | Verified (operator-supplied local check) | API ready; database/worker/scheduler up |
| Password login | Blocked | Password unknown; HTTP 401 reported |
| D-037 service method | Found | Source inspection reported |
| Independent approver | Blocked | Only one PlatformOperator reported |
| Approval API/UI path | Not demonstrated | Member 02 to inspect/implement approved route |
| Recovery and fresh MFA browser E2E | Not started | Requires approved workflow |

**No recovery action has been performed and no credentials or tokens have been generated by this record.**
