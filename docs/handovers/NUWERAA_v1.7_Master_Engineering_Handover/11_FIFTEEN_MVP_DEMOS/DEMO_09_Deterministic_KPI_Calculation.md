# DEMO 09 — Deterministic KPI Calculation

**Primary owner:** Member 03 KPI domain; Member 02 source/mapping producer; Member 01 DB owner  
**Target milestone:** 09/15  
**Status at v1.7 package creation:** Not Started as an accepted demo unless separate evidence is linked. This guide is a build specification, not implementation evidence.

## 1. Objective

Demonstrate deterministic KPI calculation using approved semantic inputs, restricted formula grammar, explicit effective-dated target selection and persisted observation/status facts.

## 2. Actors and permissions

System calculation service; authorized Team Leader/Admin/Super Admin view resulting facts according to scope. No user can use AI to alter KPI truth.

## 3. Prerequisites and dependencies

Active validated source + accepted data batch + active semantic mapping; canonical KPI model; DB/Auth gates; #36 merged KPI foundation and #46 follow-up.

## 4. Frontend — screens, components and states

- KPI definition/detail view with approved formula DSL displayed read-only or editable only by roles explicitly allowed by blueprint.
- Calculation run status with input batch/mapping version, period, target version, computed value and NO_DATA/STALE/PROCESSING_ERROR states.
- History/trend view with reproducible run details and failure reason safe for the role.
- Team Leader cannot edit KPI definitions/formulas/targets/thresholds unless approved blueprint explicitly allows it (baseline says no).

## 5. Backend/API — logical contract examples

- Logical examples: POST /internal/kpi/evaluations or approved job trigger; GET /customer/kpis/{id}/observations; GET /customer/kpis/{id}/status.
- Do not expose arbitrary formula execution endpoint to clients. Formula parser is restricted; exact routes are confirmed by M03/API owner.
- Evaluation should be idempotent for the same KPI, period, source/mapping version and input identity.

## 6. Persistence and data ownership

KPIDefinition, KPIAssignment, effective-dated target, KPIObservation/status, KPIBreach as canonical entities. Member 01 owns persistence/schema changes; Member 03 owns domain calculations and invariants.

## 7. Step-by-step implementation guide

1. Audit merged #36 code against canonical KPI requirements and approved DSL; record gaps before adding features.
2. Confirm mapping output type/unit/quality contract with M02.
3. Implement parser/evaluator with explicit allowlisted grammar and bounded complexity; no eval/Function/arbitrary functions.
4. Select target explicitly by effective period; never silently pick latest target where overlap/absence exists.
5. Calculate from accepted inputs and persist result with input provenance, mapping/source version and target version.
6. Preserve distinct ON_TRACK/WARNING/CRITICAL and NO_DATA/STALE/PROCESSING_ERROR semantics.
7. Implement idempotent evaluation and safe error handling; do not convert missing input into zero.
8. Emit KPIBreach facts for M04; do not create Alert records from KPI engine.

## 8. Security and data-integrity controls

- Enforce authorization in NestJS/service/query layers, not only in React route guards.
- Derive tenant, organization, Team, actor and scope from authenticated server context.
- Use default-deny Role + Scope + Permission; reject unknown actions and missing context.
- Validate all identifiers and state transitions; protect against IDOR and cross-tenant access.
- Emit audit facts for sensitive mutations using the agreed shared event contract.
- Do not leak secrets, raw credentials, MFA seeds, invitation tokens or sensitive data in logs/errors.
- Follow the exact role powers and lifecycle rules in the approved blueprints; no UI affordance creates authority.

## 9. Automated verification — required tests

- [ ] Formula parser rejects unsupported syntax, function calls, property access, loops and arbitrary code.
- [ ] Same inputs and versions produce same result.
- [ ] Target selection respects effective dates and rejects ambiguous/missing target.
- [ ] NO_DATA/STALE/PROCESSING_ERROR remain distinct from performance status.
- [ ] Duplicate evaluation does not duplicate observations/breaches.
- [ ] Only active source + validated mapping + accepted batch feed calculation.
- [ ] Cross-tenant/team scope enforced on reads.

## 10. Browser demonstration script

Run a deterministic calculation against a known accepted fixture. Repeat the same evaluation and show identical persisted output/no duplicate. Remove required input and show NO_DATA rather than zero or CRITICAL; use stale input and show STALE.

## 11. Evidence checklist

- [ ] #36 review/traceability and #46 issue link
- [ ] Parser unit/property tests
- [ ] Disposable DB integration tests
- [ ] Calculation input/output provenance
- [ ] Browser KPI detail/history evidence

## 12. Definition of Done

KPI truth is deterministic, persisted, reproducible and sourced only from approved active inputs; missing/stale/error states are truthful.

## 13. Owner boundaries and handoff

Member 03 KPI domain; Member 02 source/mapping producer; Member 01 DB owner. Cross-member dependencies must be recorded in `06_SHARED_WORKFLOW/CROSS_MEMBER_DEPENDENCY_REGISTER_v1.7.md`. Any database change request goes to Member 01; any shared AuthN/AuthZ change is coordinated with Member 02; AuditEvent convention changes go through Member 04.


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
