# DEMO 03 — Platform Operator Identity & MFA

**Primary owner:** Member 02 (shared AuthN/AuthZ owner); Member 05 Control Console consumer; Member 01 DB owner  
**Target milestone:** 03/15  
**Status at v1.7 package creation:** Not Started as an accepted demo unless separate evidence is linked. This guide is a build specification, not implementation evidence.

## 1. Objective

Demonstrate a separate platform-operator authentication boundary with MFA and platform-specific scopes, consumed by the existing Control Console.

## 2. Actors and permissions

Platform Super Admin, Support Agent, Operations Agent as approved platform roles; no customer User account may be elevated into this domain.

## 3. Prerequisites and dependencies

Database and Auth handover contracts; #45 ownership reconciliation (v1.7 M02 owns shared AuthN/AuthZ, M05 consumes); platform Control Layer requirements v1.4; audit boundary.

## 4. Frontend — screens, components and states

- Control Console sign-in and MFA challenge distinct from Customer Web.
- Platform operator session/profile and role/scope-aware navigation.
- Platform Super Admin, Support Agent and Operations Agent see distinct authorized capabilities.
- Recovery and session-expiry screens; no customer self-service registration.

## 5. Backend/API — logical contract examples

- Logical examples: POST /auth/platform/login, POST /auth/platform/logout, POST /auth/platform/mfa/challenge, GET /auth/platform/session.
- M02 defines exact route/DTO/claims; M05 consumes only approved contract.
- Every platform operation checks PlatformOperator actor, platform role, scope and permission server-side.

## 6. Persistence and data ownership

Separate PlatformOperator identity, credentials, MFA/session/recovery persistence and audit facts. No shared customer User row or polymorphic shortcut that collapses identity boundaries. M01 implements approved DB changes.

## 7. Step-by-step implementation guide

1. Resolve #45 so Member 02 owns shared AuthN/AuthZ and Member 05 consumes the platform contract.
2. Agree distinct actor type, claims/session namespace, permission catalog and audit actor representation.
3. Implement platform bootstrap/credential lifecycle according to approved platform policy; no public signup.
4. Implement mandatory MFA and session revocation for platform operators.
5. Wire Control Console login/session to M02 endpoints; do not add local fake auth or second auth service.
6. Enforce platform role scopes server-side for each Control Console API.
7. Add tests proving cross-domain login/session/token confusion is rejected.
8. Verify recovery/support access cannot silently bypass MFA or create an unlogged privilege escalation.

## 8. Security and data-integrity controls

- Enforce authorization in NestJS/service/query layers, not only in React route guards.
- Derive tenant, organization, Team, actor and scope from authenticated server context.
- Use default-deny Role + Scope + Permission; reject unknown actions and missing context.
- Validate all identifiers and state transitions; protect against IDOR and cross-tenant access.
- Emit audit facts for sensitive mutations using the agreed shared event contract.
- Do not leak secrets, raw credentials, MFA seeds, invitation tokens or sensitive data in logs/errors.
- Follow the exact role powers and lifecycle rules in the approved blueprints; no UI affordance creates authority.

## 9. Automated verification — required tests

- [ ] Customer User token rejected by platform endpoints.
- [ ] PlatformOperator token rejected by customer endpoints unless explicit approved integration exists (none assumed).
- [ ] Support Agent cannot perform Platform Super Admin-only actions.
- [ ] Operations Agent is limited to operational scopes/actions.
- [ ] MFA required for every platform operator.
- [ ] Session revocation immediately blocks protected operations.
- [ ] All sensitive operator actions are audited.

## 10. Browser demonstration script

Sign in as Platform Super Admin and show platform operations. Sign in as Support Agent and show limited support functions. Attempt a prohibited platform action and a customer-domain endpoint; both must be denied.

## 11. Evidence checklist

- [ ] #45 resolution/contract reference
- [ ] Separate actor-type tests
- [ ] Role/scope negative tests
- [ ] MFA/session browser evidence
- [ ] Audit events for platform operations

## 12. Definition of Done

Control Console uses a real PlatformOperator identity with mandatory MFA, strict platform scopes and no identity-domain crossover.

## 13. Owner boundaries and handoff

Member 02 (shared AuthN/AuthZ owner); Member 05 Control Console consumer; Member 01 DB owner. Cross-member dependencies must be recorded in `06_SHARED_WORKFLOW/CROSS_MEMBER_DEPENDENCY_REGISTER_v1.7.md`. Any database change request goes to Member 01; any shared AuthN/AuthZ change is coordinated with Member 02; AuditEvent convention changes go through Member 04.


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
