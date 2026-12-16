# DEMO 10 — Role/Scope-aware KPI Dashboard

**Primary owner:** Member 03 KPI/dashboard; all four customer interface owners; Member 02 auth; Member 01 tenant DB  
**Target milestone:** 10/15  
**Status at v1.7 package creation:** Not Started as an accepted demo unless separate evidence is linked. This guide is a build specification, not implementation evidence.

## 1. Objective

Demonstrate one real KPI data set rendered differently by authorized customer roles according to server-enforced organization, unit and Team scopes.

## 2. Actors and permissions

Customer Super Admin, Admin, Team Leader and Member, each with approved role powers and server-derived scope.

## 3. Prerequisites and dependencies

Customer auth/MFA; tenant/org/team model; deterministic KPI observations; database and auth gates; canonical role blueprints.

## 4. Frontend — screens, components and states

- Super Admin dashboard: organization-level authorized overview and governance summaries.
- Admin dashboard: only assigned OrganizationUnit and permitted descendants.
- Team Leader dashboard: assigned active Team only; Team Leader does not gain Admin/definition-edit powers.
- Member dashboard: own/assigned KPI view and authorized alerts only.
- Shared components may render charts/cards/tables, but data queries and capabilities must be server-scoped; loading, empty, NO_DATA, STALE, error and unauthorized states are explicit.

## 5. Backend/API — logical contract examples

- Logical example: GET /customer/dashboard/summary; GET /customer/teams/{teamId}/kpis; GET /customer/me/kpis.
- Server resolves allowed scope from authenticated actor and membership; any requested teamId is checked against actor's allowed set.
- Never return organization-wide data then filter it in frontend.

## 6. Persistence and data ownership

Read models/queries over canonical KPI assignment, observation, target, Team/OrganizationUnit and tenant relations. Do not add a duplicate dashboard data store unless approved; Member 01 owns any DB change.

## 7. Step-by-step implementation guide

1. Build a role-capability matrix from approved Super Admin/Admin/Team Leader/Member blueprints.
2. Agree shared response contract with M02 AuthN/AuthZ and M03 KPI owner.
3. Implement dashboard endpoints with server-side scope predicates in every query.
4. Add positive and negative tests for each role and adjacent tenant/team boundaries.
5. Build role-specific landing pages in existing Customer Web using the real API.
6. Add explicit data-state rendering: ON_TRACK/WARNING/CRITICAL; NO_DATA/STALE/PROCESSING_ERROR must not be shown as poor performance.
7. Test deep links and tampered IDs; hidden UI controls must not be treated as security.
8. Run four browser sessions and compare returned data/scope.

## 8. Security and data-integrity controls

- Enforce authorization in NestJS/service/query layers, not only in React route guards.
- Derive tenant, organization, Team, actor and scope from authenticated server context.
- Use default-deny Role + Scope + Permission; reject unknown actions and missing context.
- Validate all identifiers and state transitions; protect against IDOR and cross-tenant access.
- Emit audit facts for sensitive mutations using the agreed shared event contract.
- Do not leak secrets, raw credentials, MFA seeds, invitation tokens or sensitive data in logs/errors.
- Follow the exact role powers and lifecycle rules in the approved blueprints; no UI affordance creates authority.

## 9. Automated verification — required tests

- [ ] Super Admin only sees its tenant organization; never another tenant.
- [ ] Admin cannot query outside assigned OrganizationUnit scope.
- [ ] Team Leader cannot query another Team or change KPI definitions/targets.
- [ ] Member cannot query other Members' restricted KPI data.
- [ ] Tampered IDs and direct API calls are denied.
- [ ] NO_DATA/STALE/PROCESSING_ERROR render accurately.
- [ ] Frontend hidden menu does not replace backend enforcement.

## 10. Browser demonstration script

Use four accounts in the same test tenant plus one account in another tenant. Show the same KPI domain rendered at four different authorized scopes, then alter a team ID in the API request and prove server denial.

## 11. Evidence checklist

- [ ] Role-scope matrix and traceability
- [ ] API integration tests for all roles
- [ ] Cross-tenant and cross-team negative tests
- [ ] Browser evidence for four roles
- [ ] Real DB query/persistence evidence

## 12. Definition of Done

All four customer roles see only server-authorized KPI data; the dashboard is real, state-aware and tested against direct API misuse.

## 13. Owner boundaries and handoff

Member 03 KPI/dashboard; all four customer interface owners; Member 02 auth; Member 01 tenant DB. Cross-member dependencies must be recorded in `06_SHARED_WORKFLOW/CROSS_MEMBER_DEPENDENCY_REGISTER_v1.7.md`. Any database change request goes to Member 01; any shared AuthN/AuthZ change is coordinated with Member 02; AuditEvent convention changes go through Member 04.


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
