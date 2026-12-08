# NUWERAA — Current Project State Snapshot (v1.7)

**Snapshot date:** 06 December 2026  
**Repository:** https://github.com/Team-Smist/NUWERAA  
**Default branch:** `main`  
**Latest verified main commit in this snapshot:** `128e764b44e3ccfa142475949cddd285bafd8fd8`  
**Project target:** Integrated, demonstrable MVP by 02 January 2027  
**Package status:** Documentation / engineering handover update only. No repository code, GitHub record, database, schema or migration was changed by creating this ZIP.

> **Static snapshot:** This document records the GitHub evidence retrieved for this v1.7 package. It is not a live status service. Refresh `main`, issues, PRs, reviews and CI before making a new implementation decision.

## 1. Executive position

The shared development foundation is merged and the live project-status generator is present on `main`. The generated status snapshot reports:

- Main CI run #144: completed / success on commit `128e764b44e3ccfa142475949cddd285bafd8fd8`.
- Maintainer-verified release gates: **1 of 5**.
- Shared Development Foundation: COMPLETED / VERIFIED.
- Phase 2 — Database Foundation: OPEN.
- Phase 3 — Security and Tenancy: OPEN.
- Phase 4 — Domain Implementation and Integration: OPEN.
- Phase 5 — Release Assurance: OPEN.

A green CI run proves only the checks actually executed. It does not close database, authentication, authorization, tenant-isolation or browser acceptance gates.

## 2. v1.7 execution allocation

This package incorporates the project-owner-directed database-first / five-interface delivery model:

### Phase A — shared foundations

1. **Member 01 is the sole implementation owner for database-definition and database-change artifacts**: canonical Prisma schema, constraints, indexes, invariant SQL, the single migration history, database fixtures and migration/database test infrastructure.
2. **Member 02 owns the shared Authentication & Authorization implementation** for both separate identity domains: customer `User` and platform `PlatformOperator`. Member 02 consumes Member 01's database contract and submits database change requests to Member 01.
3. Both the Database Handover Gate and Authentication Handover Gate must be accepted before the five role-based interface workstreams enter full database-dependent delivery.
4. Members 03–05 continue bounded pure logic, contract, test and review work while those gates are being closed. Such work is not represented as a completed integrated feature.

### Phase B — five full-stack interface workstreams

| Member | Interface assignment | Existing domain accountability retained |
|---|---|---|
| 01 | Customer Super Admin experience | Database sole owner; tenant/organization foundation |
| 02 | Customer Admin experience | Authentication & Authorization owner; data sources, semantic mapping and data quality |
| 03 | Customer Team Leader experience | KPI engine, KPI lifecycle, dashboards and subscription/billing facts |
| 04 | Customer Member experience | Alerts, root cause/follow-up, reports/exports and audit conventions/views |
| 05 | Control Console | AI adapter, platform operations, health/incident operations |

The five workstreams use the existing Customer Web, Control Console, NestJS API, shared packages and one canonical database. They are not five new frontends or five separate backends.

**Identity clarification:** Customer Super Admin is a customer `User` role. Platform Super Admin is a `PlatformOperator` role used through the Control Console. They are not the same identity or permission domain.

## 3. Current live issue and PR evidence

The repository's generated project-control snapshot was generated at `2026-12-06T11:48:37.410Z` from main commit `128e764b44e3ccfa142475949cddd285bafd8fd8`.

### Tracking issues

| Workstream | Tracking | Observed state | Interpretation |
|---|---|---|---|
| Member 01 / database + tenant foundation | [#25](https://github.com/Team-Smist/NUWERAA/issues/25) | OPEN | Database and security/tenancy gates remain open |
| Member 02 / data-source domain | [#26](https://github.com/Team-Smist/NUWERAA/issues/26) | OPEN | Pure-domain and runtime work must be distinguished |
| Member 02 / data-source runtime | [#50](https://github.com/Team-Smist/NUWERAA/issues/50) | OPEN, Not Started in issue body | Blocked by #25 and Member 04 audit/persistence boundary |
| Member 02 ↔ Member 01 / platform auth contract | [#45](https://github.com/Team-Smist/NUWERAA/issues/45) | OPEN | Must be reconciled with v1.7 assignment of shared AuthN/AuthZ to Member 02 |
| Member 03 / original KPI issue | [#27](https://github.com/Team-Smist/NUWERAA/issues/27) | CLOSED | Closure does not establish dashboard/browser acceptance |
| Member 03 / KPI dashboard + subscription integration | [#46](https://github.com/Team-Smist/NUWERAA/issues/46) | OPEN | Current follow-up for API-backed dashboard and subscription integration |
| Member 04 / alerts, follow-up, audit, exports | [#28](https://github.com/Team-Smist/NUWERAA/issues/28) | OPEN | Shared helper/delegate PRs are not the complete vertical slice |
| Member 05 / AI + Control Console + operations | [#24](https://github.com/Team-Smist/NUWERAA/issues/24) | OPEN | Existing scaffold must be reused |

### Relevant PRs and evidence boundaries

| PR | Snapshot state | What it represents / what remains |
|---|---|---|
| #61, #62, #63, #64, #65, #67, #68 | MERGED | Canonical schema baseline, ownership decisions, invariant SQL/disposable checks and AuditEvent scope/append-only work. These do not alone close the database handover gate. |
| #69 | OPEN | AuditEvent global-scope behavior and tests; two-session concurrency test execution remains a separate evidence requirement. |
| #40 | OPEN, not merged | Member 02 shared data-source contracts/validation/mapping/redaction and synthetic fixtures. It is not the database-backed source runtime. Earlier CHANGES_REQUESTED review remains recorded; a fresh review/current-head CI is required. |
| #50 | OPEN | Database-backed source runtime: grants, secrets, real connectors, persisted activation, OpenMetadata adapter and audit integration. |
| #37 | OPEN, not merged | Shared Alert lifecycle helper; review requested corrections for export, tenant isolation, inherited scope, authorization tests and API integration boundary. |
| #48 | OPEN, not merged | Prisma delegate exposure for Alert/FollowUpRecord; approved review, but no alert API, persistence workflow or complete feature acceptance. |
| #39 | OPEN | AI adapter foundation; not full authorized AI feature integration. |
| #42 | OPEN | Member 05 API/Prisma health infrastructure increment; worker/scheduler readiness remains not integrated. |
| #71 | OPEN draft | Member 05 integration with current main; CI/local runtime evidence and worker/scheduler contracts remain. |
| #47 | OPEN draft | Control Console UI foundation only; live operations remain disabled pending contracts and backend. |
| #72 | CLOSED, not merged | Disposable PostgreSQL invariant smoke workflow proposal; do not treat as adopted CI. |
| #73 | CLOSED, not merged | Isolated PostgreSQL CI smoke proposal; do not treat as active CI coverage. |
| #74 | OPEN, not merged | Documentation PR for database-first/five-interface operating model. This v1.7 package records the model as the current package execution direction; repository-level adoption still requires normal PR review/merge. |

Links: [Current Project State](https://github.com/Team-Smist/NUWERAA/blob/main/docs/project-control/CURRENT_PROJECT_STATE.md), [Member Progress](https://github.com/Team-Smist/NUWERAA/blob/main/docs/project-control/MEMBER_PROGRESS.md), [Milestone Status](https://github.com/Team-Smist/NUWERAA/blob/main/docs/project-control/MILESTONE_STATUS.md), [PR #74](https://github.com/Team-Smist/NUWERAA/pull/74).

## 4. Main blockers and accountable owners

| Blocker | Owner | Impact | Next action | Target checkpoint |
|---|---|---|---|---|
| Database handover gate remains OPEN | Member 01, with affected owners | Blocks database-dependent integration across all interfaces | Reconcile canonical schema, approved ownership/invariants, migration and disposable-DB evidence; record handover review | 13 Dec 2026 |
| Shared Authentication & Authorization gate not yet verified under new allocation | Member 02; Member 01 database dependency | Blocks secure role-based interfaces and protected APIs | Agree actor/session/MFA/permission contracts; implement separate customer/platform flows and default-deny enforcement | 13 Dec 2026 |
| #45 still describes the earlier M01↔M05 platform-auth boundary | Member 01 + Member 02 + Member 05 | Conflicting ownership could create duplicate platform authentication | Reconcile issue/contract: Member 02 implements shared AuthN/AuthZ; Member 05 consumes platform auth in Control Console | 08 Dec 2026 |
| #40 is open and not merged; #50 is blocked | Member 02 | Admin source-management path is not a completed runtime feature | Finish review/disposition of #40; implement #50 only against approved shared auth/database/audit contracts | Re-plan after gates |
| #37 has Changes Requested; #48 is only an infrastructure increment | Member 04 | Alert lifecycle API and audit-integrated persistence are not demonstrated | Address #37 findings; progress #48 through required review; implement alert/follow-up API vertical slice | Re-plan after gates |
| #46 is open | Member 03 | Customer KPI dashboard and subscription integration not demonstrated | Verify merged KPI foundation against canonical rules; deliver real API-backed dashboard and scoped KPI workflow | Re-plan after gates |
| Worker/scheduler readiness is not integrated | Member 05 with affected owners | Readiness remains incomplete; escalation/evaluation jobs cannot be accepted | Agree worker/scheduler contract, idempotency, health and ownership; do not fake readiness | 24 Dec 2026 |
| Release assurance gate remains OPEN | All owners; Team Lead coordinates | MVP may be demo-limited or not ready | Execute integrated security/E2E/browser/deployment evidence and report limitations | 01 Jan 2027 |

Dates above are planning checkpoints, not claims that work will be complete. Re-plan from evidence daily.

## 5. Database and security safeguards

- Preserve the existing developer database `nuweraa`. Do not reset, drop, overwrite, `db push`, or run experimental migrations against it.
- Member 01 alone implements database-definition artifacts. Other members submit reviewed database change requests; they do not edit schema/migrations/invariant SQL or shared DB fixtures independently.
- Do not generate/apply migrations until schema blockers and ownership enforcement are reviewed and approved.
- Use a disposable PostgreSQL database for migration replay and integration tests.
- Preserve separate `User` and `PlatformOperator` identity domains.
- Enforce server-side Role + Scope + Permission, default deny, MFA, tenant isolation and audit. Never trust caller-supplied tenant IDs, roles, permissions or scopes.
- Do not use unrestricted `eval`, arbitrary code execution or unapproved AI authority.
- Preserve approved v1.2 decisions and canonical model unless formally reopened through change control.

## 6. Status interpretation

Use: Not Started, In Progress, Code Complete, Verified, Demo Ready, Blocked. GitHub open/closed state is tracking metadata, not task acceptance. A branch, merged PR, passing CI or static UI alone is not completion evidence.
