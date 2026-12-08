# DEMO 01 — Application Shell & Runtime Health

**Primary owner:** Member 05 (shell/operations) with all interface owners; M01 DB health dependency; M02 auth health dependency  
**Target milestone:** 01/15  
**Status at v1.7 package creation:** Not Started as an accepted demo unless separate evidence is linked. This guide is a build specification, not implementation evidence.

## 1. Objective

Prove that the existing Customer Web, Control Console and NestJS API start as one integrated application, show truthful service health, and expose role-appropriate navigation without pretending an unavailable dependency is healthy.

## 2. Actors and permissions

Unauthenticated visitor (limited public/login shell), authenticated customer User, authenticated PlatformOperator; operational status is not exposed beyond approved safe details.

## 3. Prerequisites and dependencies

Existing monorepo setup; current package scripts; API health/readiness contract; actual PostgreSQL connectivity; worker/scheduler contract. Database/Auth handover may be incomplete, so distinguish liveness from readiness and keep protected routes disabled until gates pass.

## 4. Frontend — screens, components and states

- Customer Web application frame: brand/header, login entry, responsive navigation region, content outlet, loading/error/empty states.
- Control Console frame: visually distinct platform workspace, platform login entry, service-status summary and operator navigation.
- Runtime status panel: API liveness, DB readiness, worker readiness, scheduler readiness, last successful check, safe failure reason; never expose secrets/connection strings.
- Navigation is derived from authenticated identity and server-provided capabilities; hiding a menu item is not authorization.

## 5. Backend/API — logical contract examples

- GET /health/live — process liveness only; no DB claim.
- GET /health/ready — readiness based on actual required dependencies; return 503 when DB/worker/scheduler required for the declared readiness profile is unavailable.
- GET /api/session or equivalent — authenticated actor summary and capability claims, once AuthN/AuthZ contract is approved.
- No endpoint should accept a role or tenant in request body to choose navigation.

## 6. Persistence and data ownership

No new business tables should be introduced for a shell. Health checks must query actual dependencies using existing infrastructure. If persisted health/incident history is required, submit a DB change request to M01 and agree the owner with M05.

## 7. Step-by-step implementation guide

1. Inspect repository README, workspace package scripts, existing app routes, API bootstrap and health modules. Confirm the actual start commands and ports from current code.
2. Run existing lint/typecheck/test/build commands for the relevant workspaces; capture baseline failures before changing anything.
3. Start API and both existing frontends using documented scripts. Confirm browser routes load and proxy/API origins are correct.
4. Separate liveness from readiness. Liveness must not depend on DB; readiness must reflect the real required dependency checks.
5. Add truthful service status and safe error states. Avoid hardcoded green badges or fabricated timestamps.
6. Integrate auth-derived navigation after M02 supplies the approved session/capability contract. Keep platform and customer app identity boundaries separate.
7. Add tests for DB unavailable, worker unavailable, API live but not ready, timeout, and healthy dependencies.
8. Run browser checks in both frontends and record exact environment, URLs and screenshots/log evidence.

## 8. Security and data-integrity controls

- Enforce authorization in NestJS/service/query layers, not only in React route guards.
- Derive tenant, organization, Team, actor and scope from authenticated server context.
- Use default-deny Role + Scope + Permission; reject unknown actions and missing context.
- Validate all identifiers and state transitions; protect against IDOR and cross-tenant access.
- Emit audit facts for sensitive mutations using the agreed shared event contract.
- Do not leak secrets, raw credentials, MFA seeds, invitation tokens or sensitive data in logs/errors.
- Follow the exact role powers and lifecycle rules in the approved blueprints; no UI affordance creates authority.

## 9. Automated verification — required tests

- [ ] Liveness returns success while process is running even if DB is down.
- [ ] Readiness returns non-success/503 when a required dependency is unavailable.
- [ ] Readiness succeeds only after actual required dependencies pass.
- [ ] Health output contains no credentials, raw connection strings or sensitive tenant data.
- [ ] Unauthenticated users cannot access protected pages/API.
- [ ] Customer User cannot enter Control Console; PlatformOperator cannot be treated as customer User.
- [ ] Navigation visibility does not bypass API authorization.

## 10. Browser demonstration script

Start the API with PostgreSQL available, then stop the disposable DB and reload readiness. Show liveness still up while readiness becomes unavailable. Restart DB, sign in separately to Customer Web and Control Console, and show only the navigation allowed by the server session.

## 11. Evidence checklist

- [ ] Actual workspace commands and outputs
- [ ] API health responses for healthy and failed dependency states
- [ ] Browser evidence for both existing frontends
- [ ] Identity-separation tests
- [ ] CI run and known limitations

## 12. Definition of Done

Both existing apps run against the real API; health states are based on real checks; protected navigation and APIs are secure; automated and browser evidence is attached.

## 13. Owner boundaries and handoff

Member 05 (shell/operations) with all interface owners; M01 DB health dependency; M02 auth health dependency. Cross-member dependencies must be recorded in `06_SHARED_WORKFLOW/CROSS_MEMBER_DEPENDENCY_REGISTER_v1.7.md`. Any database change request goes to Member 01; any shared AuthN/AuthZ change is coordinated with Member 02; AuditEvent convention changes go through Member 04.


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
