# GitHub Main Baseline — v1.7 Snapshot

**Verified snapshot:** 06 December 2026  
**Main SHA:** `128e764b44e3ccfa142475949cddd285bafd8fd8`  
**Generated project-control status timestamp:** `2026-12-06T11:48:37.410Z`  
**Repository:** https://github.com/Team-Smist/NUWERAA

This is a static snapshot. Always refresh `main`, issues, PRs, reviews and CI before acting.

## Main and CI

- `main`: `128e764b44e3ccfa142475949cddd285bafd8fd8`
- Latest main CI: run #144 (`46971882943`), completed / success, 02 December 2026 21:13:51 UTC.
- Project-control summary: 1 of 5 release gates maintainer-verified.

## Existing architecture remains

- `apps/customer-web`: React + Vite + TypeScript customer interface for Customer Super Admin, Admin, Team Leader and Member.
- `apps/control-console`: separate React + Vite + TypeScript platform interface.
- `apps/api`: NestJS modular-monolith REST API.
- `packages/shared`: shared TypeScript contracts and pure domain helpers.
- `prisma/schema.prisma`: one canonical schema; Member 01 is the sole implementation owner for database-definition artifacts under v1.7.
- PostgreSQL: one ordered migration history; disposable DB only for migration replay and integration tests.

Do not create new frontends, APIs, shared packages, schemas or migration streams.

## Database-related merged PRs in the snapshot

PRs #61, #62, #63, #64, #65, #67 and #68 are recorded as merged. Their scopes include canonical schema baseline declaration, approved ownership decisions, ownership-decision corrections, row-local invariant SQL/disposable checks, first-migration blocker dispositions, AuditEvent scope/append-only enforcement and disposable PostgreSQL verification evidence.

The database release gate remains OPEN. PR #69 is OPEN and contains further AuditEvent global-scope behavior/test work; the two-session concurrency test still requires execution against a disposable PostgreSQL database. Merged documentation or invariant work is not itself approval to generate/apply an initial migration.

## Relevant open/unmerged PRs

- #37 — shared Alert lifecycle foundation; open, not merged; Changes Requested review remains.
- #39 — AI adapter foundation; open.
- #40 — shared data-source validation/mapping; open, not merged; prior Changes Requested review remains; fresh review/current-head CI required.
- #42 — Member 05 API/Prisma health infrastructure; open.
- #47 — Control Console tenant/subscription UI foundation; draft, UI-only.
- #48 — Alert/FollowUpRecord Prisma delegate exposure; open, not merged; approved review but infrastructure-only.
- #69 — AuditEvent global-scope behavior and tests; open.
- #71 — Member 05 current-main integration; draft.
- #74 — database-first/five-interface operating model documentation; open, not merged.

PR #72 and #73 were closed without merge in the snapshot; do not treat their proposed database CI jobs as active.

## Follow-up issues

- #45 — platform AuthN/AuthZ integration contract originally names Member 05 as platform auth implementer. This conflicts with v1.7's Member 02 shared AuthN/AuthZ ownership and must be reconciled with Member 01, Member 02 and Member 05.
- #46 — Member 03 API-backed KPI dashboard and subscription integration.
- #50 — Member 02 database-backed data-source runtime after shared security foundation.

## Interpretation

Open PR ≠ merged delivery. Merged PR ≠ verified feature. CI success applies only to checks actually executed. The current project-control generated files and release-gate ledger are the status summary; inspect underlying evidence for each gate.
