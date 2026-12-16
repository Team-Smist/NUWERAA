# DEMO 05 — User Invitation & Team Membership

**Primary owner:** Member 02 identity/invitation; Member 01 DB owner; Member 01/02 customer Super Admin/Admin interfaces; M04 audit  
**Target milestone:** 05/15  
**Status at v1.7 package creation:** Not Started as an accepted demo unless separate evidence is linked. This guide is a build specification, not implementation evidence.

## 1. Objective

Demonstrate controlled customer account invitation, role/scope assignment and membership in the correct organization unit/team.

## 2. Actors and permissions

Customer Super Admin and Admin may invite only roles/scopes allowed by their approved authority; invitees include Admin, Team Leader and Member. Team Leader/Member cannot grant roles.

## 3. Prerequisites and dependencies

Customer identity + MFA; tenant/org structure; DB/Auth handover gates; role/scope matrix; invitation v1.3 contract.

## 4. Frontend — screens, components and states

- User directory with scope-aware filtering and status.
- Invite user form with role, OrganizationUnit and Team assignment options filtered by inviter authority.
- Pending invitation status, expiry/resend/revoke controls where allowed.
- Invitee activation: token validation, password setup, MFA enrollment and success state.
- Membership view showing active Team and organization unit; no client-authoritative role assignment.

## 5. Backend/API — logical contract examples

- Logical examples: POST /customer/invitations, GET /customer/users, POST /customer/invitations/{id}/resend, POST /customer/invitations/{id}/revoke, POST /customer/invitations/redeem, GET /customer/memberships.
- Server computes assignable roles and scopes from authenticated inviter; ignores or rejects over-broad caller-supplied scope.
- M02 owns auth/invitation APIs; M01 owns persistence; exact routes to be agreed.

## 6. Persistence and data ownership

User, Invitation, OrganizationUnit/Team membership and role/scope assignment according to canonical ERD. Invitation token hash and expiry; no plaintext invitation secret persistence. M01 owns schema and fixtures.

## 7. Step-by-step implementation guide

1. Read the approved role blueprints and MFA invitation contract; list who may invite which roles/scopes.
2. Agree API and membership contract between M01/M02 and consuming role interface owners.
3. Build scope-aware user directory and invite form; never trust role/scope options from browser.
4. Validate invitation on server: opaque token, expiry, one-time use, tenant, role and scope assignment.
5. On redemption, create/activate account in pending state, require password and MFA before access.
6. Persist membership using canonical relationships; prevent cross-tenant team assignment.
7. Implement resend/revoke rate limits and audit events.
8. Test overprivileged invitation attempts and cross-tenant object references.

## 8. Security and data-integrity controls

- Enforce authorization in NestJS/service/query layers, not only in React route guards.
- Derive tenant, organization, Team, actor and scope from authenticated server context.
- Use default-deny Role + Scope + Permission; reject unknown actions and missing context.
- Validate all identifiers and state transitions; protect against IDOR and cross-tenant access.
- Emit audit facts for sensitive mutations using the agreed shared event contract.
- Do not leak secrets, raw credentials, MFA seeds, invitation tokens or sensitive data in logs/errors.
- Follow the exact role powers and lifecycle rules in the approved blueprints; no UI affordance creates authority.

## 9. Automated verification — required tests

- [ ] Member and Team Leader cannot invite users unless explicitly approved (baseline: no).
- [ ] Admin cannot invite Super Admin or grant a broader scope.
- [ ] Inviter cannot assign user to another tenant's Team.
- [ ] Expired/redeemed/revoked invitation rejected.
- [ ] Invitee has no operational access before activation and MFA.
- [ ] Membership changes are audited and scoped.

## 10. Browser demonstration script

As authorized Admin, invite a Member into a specific Team. Redeem invitation, set password, enroll MFA, then sign in and verify that the Member sees only assigned scope. Attempt to change invitation role/scope in the browser request and prove server rejection.

## 11. Evidence checklist

- [ ] Role/invitation matrix
- [ ] API validation and negative tests
- [ ] Disposable DB membership tests
- [ ] Browser invitation-to-first-login flow
- [ ] Audit events

## 12. Definition of Done

Invitation and team membership are real, scoped, auditable and enforce password/MFA activation before access.

## 13. Owner boundaries and handoff

Member 02 identity/invitation; Member 01 DB owner; Member 01/02 customer Super Admin/Admin interfaces; M04 audit. Cross-member dependencies must be recorded in `06_SHARED_WORKFLOW/CROSS_MEMBER_DEPENDENCY_REGISTER_v1.7.md`. Any database change request goes to Member 01; any shared AuthN/AuthZ change is coordinated with Member 02; AuditEvent convention changes go through Member 04.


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
