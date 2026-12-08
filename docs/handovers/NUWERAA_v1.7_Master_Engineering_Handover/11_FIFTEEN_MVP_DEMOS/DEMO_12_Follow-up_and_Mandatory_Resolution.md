# DEMO 12 — Follow-up & Mandatory Resolution

**Primary owner:** Member 04 Alert/follow-up; M02 auth; M01 DB owner; M05 worker/scheduler dependency  
**Target milestone:** 12/15  
**Status at v1.7 package creation:** Not Started as an accepted demo unless separate evidence is linked. This guide is a build specification, not implementation evidence.

## 1. Objective

Demonstrate mandatory root-cause/follow-up completion and authorized resolution of an acknowledged Alert, with escalation based on real elapsed time and idempotent scheduling.

## 2. Actors and permissions

Team Leader/Admin/Super Admin may resolve within approved scope; Member may contribute evidence/comments but cannot resolve; Operations Agent may monitor worker health, not bypass customer workflow.

## 3. Prerequisites and dependencies

Demo 11 acknowledged Alert; follow-up contract; audit; worker/scheduler readiness; approved UTC timing/escalation rules.

## 4. Frontend — screens, components and states

- Alert detail with root-cause category/description and follow-up tasks/evidence.
- Progress state showing required follow-up incomplete/complete and validation errors.
- Resolve action enabled only when role, scope, reason and mandatory follow-up conditions are satisfied.
- Timeline showing acknowledgement, follow-up, escalation and resolution UTC timestamps.
- Member sees allowed contribution controls only; no resolve action.

## 5. Backend/API — logical contract examples

- Logical examples: POST /customer/alerts/{id}/follow-ups, PATCH /customer/follow-ups/{id}, POST /customer/alerts/{id}/resolve, GET /customer/alerts/{id}/timeline.
- Server enforces current Alert state, allowed actor, non-empty resolution reason and completed mandatory follow-up.
- Worker endpoints are internal/secured; client cannot trigger arbitrary escalation or mark a job complete.

## 6. Persistence and data ownership

FollowUpRecord, AlertEscalation, Alert transition and AuditEvent relations as canonical. M01 owns DB changes; M04 owns domain behavior; M05 owns worker/scheduler operational health.

## 7. Step-by-step implementation guide

1. Agree required follow-up fields and completion rules from approved blueprint/decision log.
2. Implement create/update/comment/evidence workflow within role scope.
3. Implement server-side resolution guard: Alert must be ACKNOWLEDGED, actor authorized, reason non-empty and mandatory follow-up complete.
4. Persist state transition and audit record atomically.
5. Implement escalation job using UTC elapsed time and idempotency; do not rely on browser timers.
6. Expose retry/last-run/failed job health to Control Console without exposing customer content beyond scope.
7. Test concurrent resolve attempts, incomplete follow-up, duplicate job runs, clock boundaries and tenant isolation.
8. Verify Member cannot resolve by direct API even if UI hides action.

## 8. Security and data-integrity controls

- Enforce authorization in NestJS/service/query layers, not only in React route guards.
- Derive tenant, organization, Team, actor and scope from authenticated server context.
- Use default-deny Role + Scope + Permission; reject unknown actions and missing context.
- Validate all identifiers and state transitions; protect against IDOR and cross-tenant access.
- Emit audit facts for sensitive mutations using the agreed shared event contract.
- Do not leak secrets, raw credentials, MFA seeds, invitation tokens or sensitive data in logs/errors.
- Follow the exact role powers and lifecycle rules in the approved blueprints; no UI affordance creates authority.

## 9. Automated verification — required tests

- [ ] OPEN alert cannot be resolved directly.
- [ ] ACKNOWLEDGED alert with incomplete follow-up cannot resolve.
- [ ] Empty resolution reason rejected.
- [ ] Member cannot resolve; Team Leader/Admin can only within assigned scope.
- [ ] Concurrent resolve requests produce one valid transition/audit outcome.
- [ ] Escalation uses UTC elapsed time and duplicate job execution is idempotent.
- [ ] Worker unavailable is reflected as not ready; no fake successful escalation.

## 10. Browser demonstration script

Acknowledge Alert, try to resolve without follow-up (denied), complete root cause and required actions, resolve with reason, and show UTC timeline. Demonstrate a scheduled escalation in a controlled test using persisted due time, not a frontend timer.

## 11. Evidence checklist

- [ ] Lifecycle acceptance tests
- [ ] Concurrent DB transaction tests
- [ ] Worker/scheduler execution logs and idempotency evidence
- [ ] Role negative tests
- [ ] Browser follow-up and resolution flow

## 12. Definition of Done

Mandatory follow-up and resolution rules are enforced server-side and transactionally; real worker timing is observable and idempotent.

## 13. Owner boundaries and handoff

Member 04 Alert/follow-up; M02 auth; M01 DB owner; M05 worker/scheduler dependency. Cross-member dependencies must be recorded in `06_SHARED_WORKFLOW/CROSS_MEMBER_DEPENDENCY_REGISTER_v1.7.md`. Any database change request goes to Member 01; any shared AuthN/AuthZ change is coordinated with Member 02; AuditEvent convention changes go through Member 04.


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
