# NUWERAA Prisma Database

## Canonical schema location

- schema.prisma — initial physical-schema draft derived from the user-approved NUWERAA v1.5 Canonical Master ERD.
- manual-invariants.candidate.sql — candidate PostgreSQL CHECK constraints, partial unique indexes and audit immutability notes. This is NOT an approved migration and must not be run directly.
- migrations/ — the single ordered migration history will be created only after schema review and PostgreSQL validation gates pass.

## Toolchain baseline

The root workspace pins Prisma ORM, Prisma Client and the PostgreSQL adapter to 7.10.1. The repository includes package-lock.json and uses the root prisma7.config.ts configuration.

Run the following commands for a fresh local setup:

    npm ci
    npm run db:format
    npm run db:validate
    npm run db:generate

For migration development, configure a local DATABASE_URL in an untracked .env file (start from the safe root .env.example), provision a disposable PostgreSQL database and then run:

    npm run db:migrate:dev

Never point schema experiments at shared or production databases. Do not commit .env, credentials, database dumps or generated client output. Use the committed lockfile with npm ci for reproducible dependency installation.

## Current status — 19 November 2026

The ERD-to-schema static reconciliation passes (81/81 models, 180/180 foreign-key mappings and 156/156 distinct relationship pairs). PR #22 is merged and the current Prisma schema contains 24 organization-scoped composite relation fields across 13 child models.

Prisma CLI format, validate and generate passed in a contributor-reported local environment on 19 November 2026 using Node.js 24.22.0, npm 11.19.1 and Prisma 7.10.1. npm ci and git diff --check also passed; npm audit reported zero vulnerabilities. This is not a CI result.

No PostgreSQL migration has been generated or applied. Ownership-chain enforcement, SupportTicket tenant consistency, candidate invariant approval, disposable-database replay and two-tenant negative/positive tests remain pending. The contributor inspected the existing local `nuweraa` database read-only on 19 November 2026: zero application tables, no Prisma migration table, and the local Prisma SELECT connection succeeded. Preserve this database; migration replay must use a separate disposable database.

See the schema review register, schema status, tenant integrity review and database engineering baseline in docs/database.

## Required validation before the first migration

1. Resolve or explicitly disposition the items in docs/database/SCHEMA_REVIEW_AND_OPEN_ITEMS.md, including provisional composite unique constraints, tenant consistency, temporal rules, alert escalation recipient semantics, recovery, evidence and audit invariants.
2. Confirm the existing local database's contents/data status without dropping or resetting it; provision a separate disposable PostgreSQL database for migration replay.
3. Record the local Prisma format/validate/generate checks. The GitHub Actions workflow is now implemented; PR #33 CI run #6 passed Prisma validation. Continue running the checks in CI for every schema change.
4. Review and select candidate statements in manual-invariants.candidate.sql; do not apply the whole file blindly.
5. Approve an enforcement design for the remaining ownership-chain relations and SupportTicket creator/tenant consistency.
6. Generate the initial migration and replay it against the disposable PostgreSQL database. Verify constraints, indexes, same-tenant allowed writes and cross-tenant rejected writes.
7. Commit the initial migration and test evidence through a pull request. Keep one ordered migration stream for the whole team.

## Shared ownership

There is one canonical schema.prisma and one ordered migration history for all five feature owners. Domain-specific migration contributions must go through reviewed PRs. Shared tenant-boundary changes require review by affected owners (including Member 01 and the corresponding domain owner) and must be integrated into the one ordered stream.


## Migration generation note — Prisma ORM 7

After the schema and selected manual invariants are reviewed/approved, generate an initial SQL draft from the schema without connecting to the existing local database:

```powershell
New-Item -ItemType Directory -Force prisma/migrations/202611190001_init | Out-Null
npx prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script --output prisma/migrations/202611190001_init/migration.sql
```

Review the SQL before replay. Use a separate disposable database such as `nuweraa_migration_test`; never point the migration experiment at the existing `nuweraa` database. Prisma ORM 7 uses `--to-schema`; the older `--to-schema-datamodel` option is not the v7 syntax. See the [Prisma CLI v7 migrate diff reference](https://www.prisma.io/docs/cli/v7/migrate/diff).

See [Accelerated Development Start Pack](../architecture/ACCELERATED_DEVELOPMENT_START_PACK_2026-11-19.md) for the complete gate and member hand-off plan.


## Shared workspace CI update — 19 November 2026

The shared npm workspace and GitHub Actions workflow were merged through PR #32, with the Vite development fix in PR #33. [CI run #6](https://github.com/Team-Smist/NUWERAA/actions/runs/44474159002) passed locked dependency installation, Prisma validation, workspace typecheck, API/frontend builds and the three shared-contract smoke tests. This is not evidence of a PostgreSQL migration: no migration has been generated or applied, and no database tenant-integrity tests have run. Preserve the existing local nuweraa database; use a separate disposable database for migration replay.

## AuditEvent decision clarification — 27 November 2026

The user-confirmed actor-domain and scope rules are recorded in [docs/database/AUDITEVENT_ACTOR_SCOPE_DECISIONS_v1.6.1.md](../docs/database/AUDITEVENT_ACTOR_SCOPE_DECISIONS_v1.6.1.md). The existing Prisma AuditEvent fields/relations are sufficient; no schema field/model change is required by the decisions.

The AuditEvent design-choice gap is clarified, but PostgreSQL CHECK/FK/trigger enforcement, backend validation/authorization, generated SQL review and positive/negative disposable-database tests remain pending. No migration has been generated or applied as part of this documentation update.


## First-migration decision register — 03 December 2026

The project-level design dispositions for the open items in this README and `docs/database/SCHEMA_REVIEW_AND_OPEN_ITEMS.md` are consolidated in [NWR-DB-MIG-001 — First Migration Blocker Disposition Register](../docs/database/FIRST_MIGRATION_BLOCKER_DISPOSITIONS_NWR-DB-MIG-001.md). Treat that register as the single source for settled design choices; do not reopen them or repeat approval requests. It explicitly dispositions all 17 existing composite unique constraints, the four candidate temporal partial indexes, row-local CHECK rules, ownership chains, KPI/Alert/Recovery/PayHere/Evidence/Audit/retention rules, and first-migration exclusions.

**Status remains gated:** design dispositions are APPROVED — DESIGN only. No initial migration is approved/generated/applied by this documentation change. Before generating it, implement and review the exact ownership enforcement, correct candidate SQL, run current-main Prisma 7.10.1 checks, replay on a newly provisioned disposable PostgreSQL database, and pass positive/negative two-tenant tests. Preserve the existing `nuweraa` database. PR #64 remains a draft review artifact and must not be copied wholesale or treated as migration approval.


## Local database verification update — 03 December 2026

The earlier status narrative above is historical and is superseded for the checks listed here by [LOCAL_DATABASE_VERIFICATION_EVIDENCE_2026-12-03](../docs/database/LOCAL_DATABASE_VERIFICATION_EVIDENCE_2026-12-03.md).

The project lead supplied a local PowerShell run against main commit `ebcf455` with these observed results:

- `npm run db:validate`: PASS.
- `npm run db:generate`: PASS; Prisma Client 7.10.1 generated.
- `npm test`: shared build PASS; API Jest 57/57 PASS; root Node tests 10 PASS, 0 FAIL, 1 SKIP (database URL intentionally unset for that run).
- Generated initial SQL replayed directly with `psql` into disposable database `nuweraa_migration_test_20261203_015327`: PASS.
- `prisma/invariants/001_row_local_checks.sql` installed into that disposable database: 14 ALTER TABLE statements PASS.
- Catalog: 81 tables, 180 foreign keys, 14 CHECK constraints, 286 indexes.
- `node --test tests/database/row-invariant-checks.test.mjs` against that disposable database: 1/1 PASS.

These are user-supplied local results, documented as such; they were not independently rerun by the GitHub documentation change. The direct `psql` replay is not Prisma migration-history verification. The existing `nuweraa` and `nuweraa_dev` databases were not targeted according to the supplied transcript.

**Current gate:** row-local CHECK installation is VERIFIED ON DISPOSABLE DB. Behavioral positive/negative fixtures for every CHECK, 61-edge ownership enforcement, AuditEvent actor/scope and append-only protections, rollback/concurrency, Prisma migration-history replay, database-backed two-tenant API authorization, browser/runtime verification and production readiness remain NOT VERIFIED / BLOCKED. Do not apply this draft to the existing databases.
