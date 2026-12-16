# Member 03 Work Pack — KPI Domain & Customer Team Leader Interface

**Execution model:** NUWERAA v1.7  
**Original issue:** [#27](https://github.com/Team-Smist/NUWERAA/issues/27) — CLOSED  
**Current follow-up:** [#46](https://github.com/Team-Smist/NUWERAA/issues/46) — OPEN  
**Primary owner:** Member 03

## Existing domain accountability

Member 03 retains ownership of:

- Restricted KPI formula DSL/parser and deterministic calculation.
- KPI assignment, explicit effective-dated targets, observations, statuses and immutable KPIBreach facts.
- Customer KPI dashboard data/service behavior.
- Subscription/payment eligibility and provider workflows under approved decisions.

PR #36 is merged as the KPI backend foundation. The closed state of #27 does not establish that the Customer Web dashboard, scoped API, persistence workflow or subscription integration is complete. Issue #46 is the active follow-up.

## Work before handover gates

- Audit merged PR #36 against approved v1.2 KPI semantics and the canonical model.
- Preserve restricted grammar; never use `eval`, `Function`, dynamic code or arbitrary functions.
- Verify deterministic behavior and explicit target selection.
- Preserve NO_DATA, STALE and PROCESSING_ERROR distinctions; none is poor performance.
- Coordinate source/semantic input contracts with Member 02.
- Coordinate KPIBreach detection output with Member 04; Member 03 does not own Alert lifecycle.
- Add pure logic tests and agree API contracts while DB/Auth gates are pending.
- Do not use mocked dashboard data as completion evidence.

## Phase B — Customer Team Leader interface (after both gates)

Build inside existing `apps/customer-web`:

- Assigned-Team overview.
- Team-scoped KPI summary, status and trends.
- Assignment/target/observation detail only within approved Team Leader powers.
- Team performance and alert context.
- Scoped reports/views permitted by approved blueprint.
- Real API-backed UI, persistence, authorization and browser evidence.

Team Leader must not receive Customer Admin powers: do not allow editing KPI definitions/formulas/targets/thresholds or creating users/Teams unless explicitly permitted by the approved requirements.

## Issue #46 acceptance focus

- API operations for definitions, assignments, effective-dated targets, observations, statuses and breach summaries.
- Server-side R+S+P and tenant/organization/Team scope.
- Real dashboard with loading, empty, NO_DATA, STALE and error states.
- No hardcoded KPI values or mock endpoints for acceptance.
- Idempotent evaluation and breach creation.
- Disposable-PostgreSQL integration tests after schema gate.
- Browser verification of populated, empty, stale, unauthorized and API-failure states.
- Subscription facts remain separate from Tenant lifecycle.
- PayHere live integration remains blocked until approved configuration, credentials and provider verification are available; mocks/sandbox tests are not live integration.

## Boundaries

Do not edit database-definition artifacts. Do not duplicate source ingestion/mapping, alert lifecycle or authorization. AI cannot set KPI values/status/targets/breaches.
