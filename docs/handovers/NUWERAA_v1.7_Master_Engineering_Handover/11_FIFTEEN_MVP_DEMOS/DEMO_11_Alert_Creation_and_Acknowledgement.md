# DEMO 11 — Alert Creation & Acknowledgement

**Primary owner:** Member 04 Alert domain; Member 03 KPIBreach producer; Member 02 Auth; Member 01 DB owner  
**Target milestone:** 11/15  
**Status at v1.7 package creation:** Not Started as an accepted demo unless separate evidence is linked. This guide is a build specification, not implementation evidence.

## 1. Objective

Demonstrate that a persisted KPIBreach fact creates or drives a distinct Alert lifecycle and that an authorized user can acknowledge an alert.

## 2. Actors and permissions

System creates Alert from approved breach event; Team Leader/Admin/Super Admin acknowledge within scope as approved; Member acknowledgement only if explicitly permitted by approved blueprint.

## 3. Prerequisites and dependencies

KPIBreach from Demo 09; role/scope auth; Alert lifecycle contract; #37 review corrections; #48 delegate increment; audit boundary.

## 4. Frontend — screens, components and states

- Alert inbox with status, severity, KPI/team context, age and scope.
- Alert detail with source breach facts, timeline, acknowledgement action only if permitted.
- Acknowledgement confirmation and actor/time; duplicate click/idempotency state.
- Member UI must not display unauthorized acknowledgement action.

## 5. Backend/API — logical contract examples

- Logical examples: GET /customer/alerts, GET /customer/alerts/{id}, POST /customer/alerts/{id}/acknowledge.
- M04 owns lifecycle/API contract; M03 supplies KPIBreach facts; M02 supplies actor context; M01 owns persistence schema.
- Server enforces tenant/team scope and allowed transition; API must not accept caller-supplied actor ID.

## 6. Persistence and data ownership

Canonical Alert, AlertEscalation, FollowUpRecord and KPIBreach relations as approved. M01 owns DB definitions; M04 owns lifecycle service and event semantics.

## 7. Step-by-step implementation guide

1. Resolve #37 review comments before relying on shared lifecycle helper; preserve review evidence.
2. Confirm #48 current status and approved delegate changes; do not confuse delegate exposure with API completion.
3. Agree KPIBreach-to-Alert idempotency key and event contract with M03.
4. Persist Alert creation transactionally or through approved outbox/job pattern; avoid duplicate alerts for same breach policy.
5. Implement list/detail endpoints with server-side tenant/team scope.
6. Implement acknowledgement transition only for allowed roles and valid current state.
7. Persist actor ID and UTC timestamp; emit required audit event transactionally.
8. Add tests for cross-tenant IDs, duplicate acknowledgement, invalid state and unauthorized role.

## 8. Security and data-integrity controls

- Enforce authorization in NestJS/service/query layers, not only in React route guards.
- Derive tenant, organization, Team, actor and scope from authenticated server context.
- Use default-deny Role + Scope + Permission; reject unknown actions and missing context.
- Validate all identifiers and state transitions; protect against IDOR and cross-tenant access.
- Emit audit facts for sensitive mutations using the agreed shared event contract.
- Do not leak secrets, raw credentials, MFA seeds, invitation tokens or sensitive data in logs/errors.
- Follow the exact role powers and lifecycle rules in the approved blueprints; no UI affordance creates authority.

## 9. Automated verification — required tests

- [ ] KPIBreach event creates one Alert under idempotent replay.
- [ ] Alert state follows approved transition; no direct OPEN→RESOLVED.
- [ ] Only permitted role/scope can acknowledge.
- [ ] Member cannot acknowledge if blueprint disallows.
- [ ] Actor ID comes from server session, not request body.
- [ ] Cross-tenant/team alert lookup denied.
- [ ] Audit event is persisted with transition.

## 10. Browser demonstration script

Create a CRITICAL KPI breach fixture, show one Alert appear in the correct Team inbox, acknowledge it as Team Leader, then attempt acknowledgement as an unauthorized Member and show denial.

## 11. Evidence checklist

- [ ] #37 review resolution and #48 merge/test status
- [ ] Breach-to-alert contract
- [ ] Disposable DB lifecycle/idempotency tests
- [ ] Role/scope negative tests
- [ ] Browser inbox/detail/acknowledgement evidence

## 12. Definition of Done

A real breach-driven Alert is persisted once, scoped correctly, acknowledged through an authorized transition and audited.

## 13. Owner boundaries and handoff

Member 04 Alert domain; Member 03 KPIBreach producer; Member 02 Auth; Member 01 DB owner. Cross-member dependencies must be recorded in `06_SHARED_WORKFLOW/CROSS_MEMBER_DEPENDENCY_REGISTER_v1.7.md`. Any database change request goes to Member 01; any shared AuthN/AuthZ change is coordinated with Member 02; AuditEvent convention changes go through Member 04.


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
