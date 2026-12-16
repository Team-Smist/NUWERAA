# DEMO 02 — Customer Identity, Session & MFA

**Primary owner:** Member 02 (shared AuthN/AuthZ owner); Member 01 owns all required DB schema changes; Member 04 audit convention input  
**Target milestone:** 02/15  
**Status at v1.7 package creation:** Not Started as an accepted demo unless separate evidence is linked. This guide is a build specification, not implementation evidence.

## 1. Objective

Demonstrate secure customer `User` bootstrap/invitation, activation, password setup, mandatory TOTP MFA, session lifecycle and recovery in the customer identity domain.

## 2. Actors and permissions

Customer Super Admin and invited customer Admin, Team Leader and Member. No public Super Admin self-registration.

## 3. Prerequisites and dependencies

Database Handover Gate; agreed M01/M02 actor, credential, invitation, MFA and session persistence contract; approved MFA v1.3 contract; audit boundary.

## 4. Frontend — screens, components and states

- Customer login screen with email/identifier and password, rate-limit/locked/error states.
- One-time first Super Admin bootstrap flow restricted to deployment/operator-controlled non-public process; no public signup.
- Invitation redemption screen with organization/role context confirmed by server, password creation and pending state.
- TOTP enrollment screen showing protected QR/otpauth setup only once through short-lived authorized state; six-digit verification.
- Recovery-code display once after successful MFA enrollment; clear warning that codes cannot be re-viewed.
- MFA challenge, recovery flow, session-expired and logout screens; accessible validation and no token/secret in URL or logs.

## 5. Backend/API — logical contract examples

- Logical examples only: POST /auth/customer/login, POST /auth/customer/logout, POST /auth/customer/invitations/redeem, POST /auth/customer/mfa/enroll, POST /auth/customer/mfa/verify, POST /auth/customer/mfa/challenge, POST /auth/customer/recovery/redeem, GET /auth/customer/session.
- M02 confirms exact route names, DTOs, cookie/token transport and error semantics with M01 before frontend integration.
- Server verifies invitation expiry, single-use, role/scope assignment, password policy, TOTP time window, recovery-code hash and session revocation.

## 6. Persistence and data ownership

Persistence requirements may include customer User credential state, invitation token hash/expiry/redeemed state, MFA secret material protected at rest, MFA enabled timestamp, recovery-code hashes, session/refresh token hashes and audit facts. These are requirements only: M02 submits DB change requests; M01 alone designs/implements schema and migrations after review.

## 7. Step-by-step implementation guide

1. Read MFA Activation and Recovery v1.3 plus approved decision log. Extract stable acceptance rules and trace them to tests.
2. Agree customer identity actor contract and persistence shape with M01; do not reuse PlatformOperator records.
3. Implement password hashing using approved secure library/configuration; never store plaintext passwords.
4. Implement one-time non-public bootstrap with expiring secret and replay prevention; ensure account has no operational access before password + TOTP verification.
5. Implement opaque random invitation tokens; store hashes only, 24-hour expiry, single use, resend/redeem rate limits, server-assigned role/scope.
6. Implement TOTP enrollment and verify-before-enable; protect setup secret; issue single-use recovery codes and store hashes only.
7. Implement session issue/rotation/expiry/revocation and logout; protect cookies/tokens against CSRF/XSS according to selected transport.
8. Add audit events for invitation, activation, MFA changes, recovery and sensitive credential events without logging secrets.
9. Integrate login, invitation, enrollment, MFA challenge and recovery UI with real endpoints.
10. Run positive/negative auth tests and browser workflow in disposable environment.

## 8. Security and data-integrity controls

- Enforce authorization in NestJS/service/query layers, not only in React route guards.
- Derive tenant, organization, Team, actor and scope from authenticated server context.
- Use default-deny Role + Scope + Permission; reject unknown actions and missing context.
- Validate all identifiers and state transitions; protect against IDOR and cross-tenant access.
- Emit audit facts for sensitive mutations using the agreed shared event contract.
- Do not leak secrets, raw credentials, MFA seeds, invitation tokens or sensitive data in logs/errors.
- Follow the exact role powers and lifecycle rules in the approved blueprints; no UI affordance creates authority.

## 9. Automated verification — required tests

- [ ] No public customer Super Admin signup.
- [ ] Bootstrap is one-time, expiring and replay rejected.
- [ ] Invitation is opaque, hash-only, single-use and expires after 24 hours.
- [ ] Pending account has no normal access before password and MFA verified.
- [ ] TOTP invalid/expired/replayed/too-many-attempts rejected; MFA mandatory.
- [ ] Recovery codes displayed once, hashed at rest, single-use.
- [ ] Session expires/revokes correctly; logout invalidates session.
- [ ] Customer credentials cannot authenticate as PlatformOperator.
- [ ] No secret/token/password in logs, responses or analytics.

## 10. Browser demonstration script

Create the first customer Super Admin through the approved one-time bootstrap. Complete password and TOTP enrollment. Invite an Admin, redeem invitation, set password, enroll MFA, sign in, then revoke/expire the session and prove protected access is denied.

## 11. Evidence checklist

- [ ] MFA contract-to-test traceability
- [ ] Disposable DB test output
- [ ] Positive/negative auth tests
- [ ] Browser recording/screenshots of bootstrap/invite/MFA/session
- [ ] Audit evidence with secrets redacted

## 12. Definition of Done

A real customer identity lifecycle is persisted, MFA enforced, sessions controlled, secrets protected and browser/security tests pass.

## 13. Owner boundaries and handoff

Member 02 (shared AuthN/AuthZ owner); Member 01 owns all required DB schema changes; Member 04 audit convention input. Cross-member dependencies must be recorded in `06_SHARED_WORKFLOW/CROSS_MEMBER_DEPENDENCY_REGISTER_v1.7.md`. Any database change request goes to Member 01; any shared AuthN/AuthZ change is coordinated with Member 02; AuditEvent convention changes go through Member 04.


## Common implementation rules (apply to every demo)

- Use the existing monorepo and the existing `apps/customer-web`, `apps/control-console`, `apps/api`, `packages/shared`, and canonical Prisma schema. Do not create a duplicate frontend, backend, shared package, schema or migration stream.
- Before editing, refresh `main`, inspect the current branch/worktree, relevant modules, package scripts, open PRs, CI and approved contracts. Verify every proposed path and route against the live repository. Paths/routes below are implementation targets and logical contract examples, not claims that they already exist.
- Follow the v1.7 gate sequence: Member 01 is the sole database-definition implementation owner; Member 02 owns shared Authentication & Authorization for customer `User` and platform `PlatformOperator`. Full database-dependent role interface work starts only after both handover gates are accepted.
- Every real feature slice includes browser UI, real API, persistence where required, server-side authorization, positive and negative tests, and browser verification. Mock/static work may support exploration but never counts as acceptance.
- The backend derives actor, tenant, organization, team and scope context from the authenticated server-side session/claims and database relations. Never trust caller-supplied tenant IDs, roles, permissions or scopes.
- Enforce default-deny Role + Scope + Permission, MFA, tenant isolation, audit and approved lifecycle transitions. Keep customer `User` and platform `PlatformOperator` identity domains separate.
- Member 01 alone implements schema/migration/invariant SQL/shared DB fixture changes. Other members submit a documented database change request; do not edit those artifacts directly.
- Never run destructive commands or experimental migrations against the existing `nuweraa` database. Use a disposable PostgreSQL database for migration replay and integration tests. Do not generate/apply migrations until schema blockers and ownership enforcement are reviewed and approved.
- Use restricted deterministic logic for business truth. No unrestricted `eval`, `Function`, arbitrary code execution or unapproved AI authority.
- Record changed paths, commit/PR, commands actually run, pass/fail outputs, DB/environment identity, browser evidence and limitations. A PR merge or green CI alone is not feature completion.
