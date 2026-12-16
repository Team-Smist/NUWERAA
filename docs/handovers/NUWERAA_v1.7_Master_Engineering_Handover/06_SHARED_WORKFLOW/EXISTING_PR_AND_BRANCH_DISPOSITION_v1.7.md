# Existing PR and Branch Disposition Register — v1.7

**Snapshot:** 06 December 2026, generated project-control data at main `128e764b44e3ccfa142475949cddd285bafd8fd8`.

This register is a decision aid, not permission to close, delete, rewrite or reassign any branch/PR. Inspect current head, review threads, CI and worktree before acting.

| PR | Owner / area | Snapshot | v1.7 treatment |
|---|---|---|---|
| #37 | M04 shared Alert lifecycle | OPEN; Changes Requested | Retain; address review findings; do not treat as API completion |
| #39 | M05 AI adapter | OPEN | Retain; finish bounded adapter foundation and tests |
| #40 | M02 data-source shared domain | OPEN; not merged; earlier Changes Requested | Retain; finish fresh review/current-head CI; no API/runtime scope creep |
| #42 | M05 API/Prisma health | OPEN | Retain; review against current main and coordinate with #71 |
| #47 | M05 Control Console UI | DRAFT | Retain as UI-only foundation; keep live actions disabled until contracts/API ready |
| #48 | M04 Prisma delegates | OPEN; approved review | Retain; infrastructure increment only; proceed through required checks/review/merge |
| #69 | DB/AuditEvent | OPEN | Retain; finish global-scope and concurrency evidence; M01 owns DB implementation |
| #71 | M05 current-main integration | DRAFT | Retain pending CI/local runtime and worker/scheduler contract; reconcile duplicate design docs with #39 |
| #72 | Disposable PostgreSQL workflow | CLOSED, not merged | Do not assume active workflow; inspect if a replacement is required |
| #73 | Isolated PostgreSQL smoke | CLOSED, not merged | Do not assume active CI coverage |
| #74 | Operating model docs | OPEN, not merged | v1.7 package incorporates the direction; normal repository review/merge remains outstanding |

Merged DB-related PRs #61–68 are retained as history and must not be reimplemented without a verified defect.

## Follow-up issues

- #45: reconcile previous M01↔M05 platform-auth contract with v1.7 M02 shared AuthN/AuthZ ownership.
- #46: M03 API-backed KPI dashboard/subscription integration.
- #50: M02 database-backed data-source runtime.

## Required disposition process

1. Refresh latest `main` and PR head.
2. Inspect full diff, reviews, inline comments, CI and dependent branches.
3. Identify which parts remain valid under v1.7.
4. Retain valid pure logic/contracts/tests; do not discard them merely because ownership phases changed.
5. Split only when necessary to avoid duplicate ownership or oversized PRs.
6. Record owner, next action and due date.
7. Do not merge unapproved schema/migration changes or any PR with unresolved security/data-integrity findings.
