# DEMO 15 — Integrated End-to-End MVP Demonstration

**Primary owner:** Team Lead coordinates; all Members 01–05 deliver their domain/interface slices  
**Target milestone:** 15/15  
**Status at v1.7 package creation:** Not Started as an accepted demo unless separate evidence is linked. This guide is a build specification, not implementation evidence.

## 1. Objective

Prove one coherent, secure customer lifecycle from platform onboarding through data ingestion, KPI calculation, role-scoped dashboard, alert/follow-up, reporting and platform operations.

## 2. Actors and permissions

Platform Super Admin/Operations Agent; customer Super Admin/Admin/Team Leader/Member; system workers. Each identity remains in its own domain.

## 3. Prerequisites and dependencies

Demos 01–14 accepted to the extent included in agreed MVP scope; Database and Auth gates accepted; integrated environment reproducible; no critical security/data-integrity blockers.

## 4. Frontend — screens, components and states

- One scripted journey spanning Control Console and Customer Web with visible role transitions and state changes.
- Each screen uses real API/persistence; no seeded fake business outcomes unless explicitly labelled test fixtures.
- Show loading, empty, error, unauthorized and normal states at appropriate points.
- Show audit trail and health evidence as part of the journey.

## 5. Backend/API — logical contract examples

- No new broad API should be created solely for the demo. Use the approved endpoints and event contracts delivered by Demos 01–14.
- A small read-only demo status/diagnostic endpoint is allowed only if reviewed and genuinely useful; it must not bypass domain APIs.

## 6. Persistence and data ownership

Use a disposable demo database seeded with synthetic, non-sensitive records through approved fixtures. Never point the demonstration at the existing developer `nuweraa` database unless explicitly authorized for normal non-destructive local use; do not run migration experiments there.

## 7. Step-by-step implementation guide

1. Freeze demo scope and list exact requirements/acceptance evidence. Mark optional external-provider functions as limitations if credentials/approval are unavailable.
2. Create repeatable environment setup with versioned configuration and secrets supplied out-of-band; never commit secrets.
3. Run migration replay and integration tests against disposable PostgreSQL; record DB identity and commands.
4. Create platform operator and customer users through approved bootstrap/invitation flows; complete MFA.
5. Create tenant and organization through Control Console; invite customer Super Admin/Admin and establish Team membership.
6. Register and validate a supported source; upload a synthetic dataset; review quality report; activate mapping/source only after approval.
7. Run deterministic KPI calculation with known inputs and effective-dated target; verify persisted output and status.
8. Sign in as Super Admin, Admin, Team Leader and Member; demonstrate scope differences and direct API negative tests.
9. Trigger KPIBreach, show Alert creation, acknowledge, complete mandatory follow-up and resolve with reason as authorized role.
10. Generate scoped report/export, inspect audit and verify expired/cross-scope access denied.
11. Inspect Control Console health; demonstrate real DB/worker failure handling and recovery where safe.
12. Run full automated suite and browser smoke; capture exact pass/fail and open defects.
13. Rehearse from clean disposable environment and produce final limitations/release decision.

## 8. Security and data-integrity controls

- Enforce authorization in NestJS/service/query layers, not only in React route guards.
- Derive tenant, organization, Team, actor and scope from authenticated server context.
- Use default-deny Role + Scope + Permission; reject unknown actions and missing context.
- Validate all identifiers and state transitions; protect against IDOR and cross-tenant access.
- Emit audit facts for sensitive mutations using the agreed shared event contract.
- Do not leak secrets, raw credentials, MFA seeds, invitation tokens or sensitive data in logs/errors.
- Follow the exact role powers and lifecycle rules in the approved blueprints; no UI affordance creates authority.

## 9. Automated verification — required tests

- [ ] All mandatory release gates applicable to MVP are reviewed; no critical/high security or data-integrity defect is waived silently.
- [ ] Customer/platform identity separation and MFA verified.
- [ ] Role/scope/default-deny and cross-tenant tests pass.
- [ ] Source/quality/mapping gates prevent invalid data reaching KPI.
- [ ] KPI determinism, target selection, NO_DATA/STALE/error semantics verified.
- [ ] Alert transition/follow-up/resolution and audit transaction verified.
- [ ] Worker/scheduler idempotency and health verified or limitation explicitly stated.
- [ ] Reports/exports scope/masking/expiry verified.
- [ ] Browser E2E journey passes from clean setup.
- [ ] Backup/restore and deployment evidence included if production readiness is claimed; otherwise explicitly state not production-ready.

## 10. Browser demonstration script

Perform the complete scripted journey with separate platform and customer sessions. At each boundary show persisted state, the responsible role, one negative authorization attempt and the relevant audit evidence. Finish with health status, CI/test summary and explicit known limitations.

## 11. Evidence checklist

- [ ] Versioned demo script and synthetic fixture set
- [ ] Fresh setup and disposable DB replay logs
- [ ] All relevant CI/test reports
- [ ] Browser recording/screenshots and URLs
- [ ] Authorization/security negative-test report
- [ ] Audit/health evidence
- [ ] Known limitations and final readiness decision

## 12. Definition of Done

A repeatable integrated journey works from clean setup with real UI/API/persistence/security/tests/browser evidence. If a gate or workflow is incomplete, report Demonstration Ready with Explicit Limitations or Not Ready; never overstate.

## 13. Owner boundaries and handoff

Team Lead coordinates; all Members 01–05 deliver their domain/interface slices. Cross-member dependencies must be recorded in `06_SHARED_WORKFLOW/CROSS_MEMBER_DEPENDENCY_REGISTER_v1.7.md`. Any database change request goes to Member 01; any shared AuthN/AuthZ change is coordinated with Member 02; AuditEvent convention changes go through Member 04.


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
