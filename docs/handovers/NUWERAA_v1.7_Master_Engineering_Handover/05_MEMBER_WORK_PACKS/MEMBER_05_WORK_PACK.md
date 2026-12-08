# Member 05 Work Pack — Control Console, AI Adapter & Platform Operations

**Execution model:** NUWERAA v1.7  
**Tracking issue:** [#24](https://github.com/Team-Smist/NUWERAA/issues/24)  
**Primary owner:** Member 05

## Phase A — bounded platform/AI work

- Continue the approved AI adapter/provider abstraction, response validation, timeout and safe fallback.
- Define advisory use cases with Members 01–04; enforce authorization before invocation and minimize context.
- AI cannot grant permissions, alter KPI truth, approve transfers, resolve alerts, mutate tenant lifecycle or perform unapproved business actions.
- Continue Control Console navigation and operational UI on the existing `apps/control-console`.
- Define worker/scheduler health contracts, operational aggregation and allowlisted incident actions with the Team Lead and affected domain owners.

## Authentication boundary under v1.7

Member 02 owns the shared Authentication & Authorization implementation for both customer `User` and platform `PlatformOperator` identity domains. Member 05 consumes the approved platform auth contract in Control Console and must not build a second platform authentication stack.

Issue #45 currently records the earlier M01↔M05 platform-auth integration assumption. Reconcile it with Member 01 and Member 02 before dependent implementation. Member 05 owns Control Console experience and platform operational domain behavior, not the shared AuthN/AuthZ implementation.

## Phase B — Control Console interface (after both gates)

Build on the existing Control Console:

- Platform operator sign-in integration using Member 02's platform identity boundary.
- Platform Super Admin, Support Agent and Operations Agent experiences with separate scopes.
- Tenant lifecycle/operations views and approved controls.
- Platform API/database/worker/scheduler health and incident views.
- Allowlisted, authorized and audited operational actions.
- AI-advisory administration/status where approved.

Do not create a new frontend, API, shared package, schema or migration stream.

## Existing PR position

- PR #39: AI adapter foundation; not complete provider/use-case integration.
- PR #42: API/Prisma connectivity and health infrastructure; worker remains not integrated.
- PR #71: draft current-main integration; verify CI and local runtime before treating it as ready.
- PR #47: draft Control Console UI foundation; UI-only and operations remain disabled until backend contracts are approved.
- PR #74: documentation-only operating model proposal; open/unmerged in the 06 Dec snapshot.

## Acceptance

- Platform auth uses `PlatformOperator` and is distinct from Customer Super Admin.
- Platform role scopes remain separate (Platform Super Admin / Support Agent / Operations Agent).
- Health/readiness reflects actual API, DB, worker and scheduler dependencies; fail closed while missing.
- Incident actions are allowlisted, authorized and audited.
- AI timeout/malformed output/provider failure has safe fallback.
- No secrets or unnecessary raw/evidence data sent to AI.
- Real browser-visible Control Console flows use real API/persistence and pass positive/negative authorization tests.
