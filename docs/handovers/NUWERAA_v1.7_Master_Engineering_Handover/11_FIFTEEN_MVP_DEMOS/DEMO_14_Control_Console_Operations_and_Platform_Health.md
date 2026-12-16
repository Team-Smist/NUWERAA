# DEMO 14 — Control Console Operations & Platform Health

**Primary owner:** Member 05 platform operations; Member 02 platform AuthN/AuthZ; Member 01 tenant DB; M04 audit  
**Target milestone:** 14/15  
**Status at v1.7 package creation:** Not Started as an accepted demo unless separate evidence is linked. This guide is a build specification, not implementation evidence.

## 1. Objective

Demonstrate platform-side operational oversight for tenants, health, incidents and allowlisted actions through the existing Control Console.

## 2. Actors and permissions

Platform Super Admin, Support Agent, Operations Agent; each role has separate platform scopes and allowed actions.

## 3. Prerequisites and dependencies

PlatformOperator identity/MFA; tenant lifecycle and provisioning; real API/DB/worker/scheduler health; audit; approved Control Layer v1.4 requirements.

## 4. Frontend — screens, components and states

- Platform overview with tenant counts/lifecycle states and truthful service health.
- Tenant detail with lifecycle/provisioning status, plan/subscription eligibility metadata and audit history within platform scope.
- Health panel for API, DB, worker, scheduler, queue/backlog and last successful check.
- Incident list/detail with severity, status, owner and action history.
- Allowlisted operational actions with confirmation, reason and audit; no arbitrary SQL, shell or code execution.
- Support Agent views only support scope; Operations Agent only operational scope; Platform Super Admin has approved platform governance scope.

## 5. Backend/API — logical contract examples

- Logical examples: GET /platform/overview, GET /platform/health, GET /platform/incidents, POST /platform/incidents/{id}/actions, GET /platform/tenants/{id}.
- Every endpoint uses PlatformOperator auth and platform R+S+P; actions are allowlisted and validated server-side.
- Health is based on actual dependency checks; no hardcoded healthy state.

## 6. Persistence and data ownership

Use canonical Tenant, Subscription/Payment, Incident/health, AuditEvent and worker/job models only as approved. Member 01 owns schema; Member 05 owns platform operations behavior; Member 04 owns audit conventions.

## 7. Step-by-step implementation guide

1. Read Control Layer requirements v1.4 and identify which controls are MVP vs later phase/open decision.
2. Agree platform permission catalog with M02; ensure Support Agent and Operations Agent cannot inherit Platform Super Admin powers.
3. Build Control Console pages against real platform API.
4. Implement health aggregation from real API/DB/worker/scheduler checks; fail closed when dependency is unavailable.
5. Implement incident workflow and allowlisted actions only; require reason/confirmation where specified.
6. Ensure every sensitive operation is audited and actor identity is PlatformOperator.
7. Keep support tooling read-only or narrowly actioned; no unrestricted impersonation, SQL, shell or code execution.
8. Test platform role separation, tenant object access, health failures and audit.

## 8. Security and data-integrity controls

- Enforce authorization in NestJS/service/query layers, not only in React route guards.
- Derive tenant, organization, Team, actor and scope from authenticated server context.
- Use default-deny Role + Scope + Permission; reject unknown actions and missing context.
- Validate all identifiers and state transitions; protect against IDOR and cross-tenant access.
- Emit audit facts for sensitive mutations using the agreed shared event contract.
- Do not leak secrets, raw credentials, MFA seeds, invitation tokens or sensitive data in logs/errors.
- Follow the exact role powers and lifecycle rules in the approved blueprints; no UI affordance creates authority.

## 9. Automated verification — required tests

- [ ] Customer User cannot call platform endpoints.
- [ ] Support Agent cannot perform tenant lifecycle/financial/platform-admin actions outside approved powers.
- [ ] Operations Agent cannot access customer content beyond explicit approved support boundary.
- [ ] Health reports actual dependency failure.
- [ ] No arbitrary operational command endpoint exists.
- [ ] Every action is allowlisted, authorized and audited.
- [ ] Cross-tenant platform visibility is limited by platform permission/scope.

## 10. Browser demonstration script

Sign in as Platform Super Admin, inspect tenant and service health, create or update an incident using an allowlisted action, then sign in as Support Agent and show that the restricted operation is denied.

## 11. Evidence checklist

- [ ] Control Layer requirement traceability
- [ ] Platform auth and role/scope tests
- [ ] Health failure injection evidence
- [ ] Audit events for operator actions
- [ ] Control Console browser walkthrough

## 12. Definition of Done

Control Console provides real, role-scoped operational visibility and audited allowlisted actions with truthful health state.

## 13. Owner boundaries and handoff

Member 05 platform operations; Member 02 platform AuthN/AuthZ; Member 01 tenant DB; M04 audit. Cross-member dependencies must be recorded in `06_SHARED_WORKFLOW/CROSS_MEMBER_DEPENDENCY_REGISTER_v1.7.md`. Any database change request goes to Member 01; any shared AuthN/AuthZ change is coordinated with Member 02; AuditEvent convention changes go through Member 04.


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
