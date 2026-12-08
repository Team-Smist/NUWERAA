# NUWERAA — Mandatory MFA Enrollment and Recovery Contract (v1.3)

**Source:** preserved v1.2 D-01/D-02/D-03 with v1.3 Co-Super Admin invitation clarification. **No role may bypass MFA.**

## Step-by-step enrollment

1. **First Super Admin (one time):** deployment operator runs a non-public, one-time, auditable bootstrap with an expiring secret; there is no public Super Admin signup and no possibility of replay. Bootstrap account cannot access operational data until a strong password and TOTP are enrolled and verified.
2. **Other accounts (including Co-Super Admin):** an authorized inviter chooses the role and scope on the server. The user receives an opaque random, single-use invitation link that expires after **24 hours**; only a token hash is stored. Rate-limit resend/redeem. Co-Super Admin invitation is authorized only for a currently authenticated Super Admin after initial organization onboarding/launch.
3. **Password:** invited user opens the link, token is verified for organization/role/expiry/unredeemed status and user creates a password; never send or log the password/token. A pending account is **not** granted normal app access yet.
4. **TOTP enroll:** backend generates a per-user authenticator secret and a QR/otpauth URI shown only through an authorized, short-lived protected setup screen. User scans it in an authenticator app (for example any standards-compatible TOTP app). Never place secret in source code, logs, exports or AI payload.
5. **Verify before enable:** user enters a live six-digit rotating TOTP; server validates within a tightly bounded skew window and protects attempts with rate limiting. Mark MFA enrolled only after verification. Issue single-use recovery codes; show once and store **hashes only**, securely. Sensitive changes are audited.
6. **Sign in:** user enters account credentials, then a separate mandatory TOTP step (or a verified permitted unused recovery code); protected session/role-scope access is issued **only after** second factor success. A password-only session has no KPI/administrative privileges.
7. **Recovery:** use a previously issued unused recovery code plus verified recovery requirements, or a verified/audited identity recovery process. A recovery code is consumed once. **Super Admin/Co-Super Admin recovery is operator-assisted**; self-service recovery that bypasses this is not allowed.
8. **Changes and enforcement:** changing device/TOTP uses verified re-authentication/recovery and full audit; no user-available "disable MFA" toggle. Revoking/expiring roles, coverage or sessions invalidates privileges on the backend without trusting UI cache. Prevent lockout by blocking removal of the last active Super Admin and providing the audited operator recovery runbook.

## UI states to implement for every role

`INVITED` → `PASSWORD_SETUP` → `MFA_ENROLLMENT_PENDING` → `MFA_VERIFIED` → `ACTIVE`; sign-in has `PASSWORD_ACCEPTED_MFA_PENDING` (no protected access), `MFA_FAILED/EXPIRED`, `RECOVERY_VERIFICATION`, `SESSION_ACTIVE`, `SESSION_REVOKED`. These are **auth-account UI states**, not a change to the Alert or DataSource lifecycle. Do not claim an invitation/account is active solely because a password was set.

## Required tests

| ID | Test | Expected result |
|---|---|---|
| `MFA-T-01` | First bootstrap token replay | Denied; audit |
| `MFA-T-02` | Uninvited/public sign up as any role | Denied |
| `MFA-T-03` | Invitation token expired >24h or reused | Denied, rate-limited |
| `MFA-T-04` | Correct password without enrolled/verified TOTP | No operational privileges |
| `MFA-T-05` | Invalid, expired, replayed or brute-forced TOTP | Denied, attempt throttled |
| `MFA-T-06` | One-time recovery code reused | Denied |
| `MFA-T-07` | Super Admin self-service MFA bypass or recovery | Denied; operator-assisted audited path only |
| `MFA-T-08` | Co-Super Admin invited after launch | Requires authorized Super Admin, 24h token, password, TOTP verification |
| `MFA-T-09` | Admin attempts to invite Super Admin or Co-Super Admin | Denied at API and DB layer |
| `MFA-T-10` | MFA enrolled user accesses scoped endpoints | Enforce Role + Scope + Permission on **every** request |
| `MFA-T-11` | MFA/session revoked mid-session | No access via previously cached token |

**Implementation note:** MFA uses standard authenticator-app **TOTP** and one-time recovery codes, not email-only OTP. The exact approved authenticator app is not fixed. For code use proven libraries, hashed secrets/codes as appropriate with secrets protected by an approved secrets/encryption mechanism; never invent crypto or use insecure QR payload logs. A TOTP shared seed must be recoverable securely for server verification, unlike one-way hashed recovery codes.

## Canonical shared MFA activation and sign-in sequence diagram

```plantuml
@startuml NUWERAA_Shared_MFA_Activation_And_Login
actor "Invited User (any role)" as U
participant "Invitation Service" as INV
participant "Authentication / MFA Service" as MFA
database PostgreSQL as DB
participant "Scope Authorization" as ACL
U -> INV: Open single-use 24h invitation
INV -> DB: Verify token hash, expiry, role and organization
alt Valid invitation
  INV --> U: Password setup and TOTP enrollment screen
  U -> MFA: Set password, scan authenticator QR, enter first TOTP
  MFA -> MFA: Verify TOTP; issue one-time recovery codes
  MFA -> DB: Mark account ACTIVE + MFA enrolled; audit
  U -> MFA: Sign in: password
  MFA --> U: MFA challenge (no protected session yet)
  U -> MFA: Enter current TOTP or allowed verified recovery code
  MFA -> ACL: Verified MFA plus session, Role + Scope + Permission
  alt Second factor valid and access allowed
    ACL --> U: Issue authenticated role-scoped session
  else Invalid or missing factor
    ACL --> U: Denied; no protected resources
  end
else Expired, reused, forged or role-ineligible invitation
  INV --> U: Safe denial and audit
end
note bottom
First Super Admin account is created once by deployment operator bootstrap,
not public invite; every Super Admin/Co-Super Admin recovery is operator-assisted.
end note
@enduml
```

