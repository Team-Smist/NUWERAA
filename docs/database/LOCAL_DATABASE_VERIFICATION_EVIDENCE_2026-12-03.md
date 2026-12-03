# NUWERAA — Local Database Verification Evidence (2026-12-03)

**Evidence date:** 2026-12-03 (Asia/Colombo; local PowerShell output supplied by project lead)  
**Repository baseline:** `main` at `ebcf455a725b876d9d0269416e87a52b405c501e`  
**Scope:** Prisma validation/client generation, existing automated tests, disposable PostgreSQL base-DDL replay, row-local CHECK installation and catalog/test verification.  
**Evidence classification:** USER-SUPPLIED LOCAL EXECUTION OUTPUT, transcribed and assessed; not independently executed by this documentation change.  
**Overall result:** PARTIAL DATABASE VERIFICATION — row-local constraints verified on one disposable PostgreSQL database; ownership integrity, AuditEvent integrity, rollback, concurrency and browser/runtime gates remain open.

## 1. Repository state observed

The supplied terminal output reports:

```text
## main...origin/main
?? artifacts/
?? prisma/migrations/
HEAD: ebcf455
```

No tracked modifications were reported. The local `artifacts/` and `prisma/migrations/` directories were untracked at the time. Their contents were not committed or modified by this evidence record. The initial SQL migration draft is a local artifact and is not asserted to exist in GitHub main.

## 2. Commands and observed results

| Step | Command/action | Observed result | Assessment |
|---|---|---|---|
| Repository state | `git status --short --branch`; `git rev-parse --short HEAD` | Clean tracked tree; two untracked directories; HEAD `ebcf455` | PASS (state capture) |
| Prisma schema | `npm run db:validate` | Prisma schema valid | PASS |
| Client generation | `npm run db:generate` | Prisma Client v7.10.1 generated to `generated/prisma` | PASS |
| Shared/API/root tests | `npm test` | Shared TypeScript build passed; API Jest: 3 suites, 57 tests passed; root node tests: 10 passed, 0 failed, 1 skipped | PASS with documented skip |
| Disposable database | Docker container `nuweraa-postgres-dev`; created `nuweraa_migration_test_20261203_015327` | `CREATE DATABASE` succeeded | PASS |
| Initial schema SQL replay | `Get-Content prisma/migrations/202612030001_init/migration.sql -Raw | docker exec -i ... psql ... -v ON_ERROR_STOP=1` | PostgreSQL accepted the entire SQL stream; CREATE SCHEMA/TYPE/TABLE/INDEX and ALTER TABLE statements completed | PASS for direct SQL replay |
| Row-local CHECK installation | `Get-Content prisma/invariants/001_row_local_checks.sql -Raw | docker exec -i ... psql ... -v ON_ERROR_STOP=1` | 14 ALTER TABLE statements completed | PASS |
| PostgreSQL catalog | Query against `information_schema.tables`, `pg_constraint`, `pg_indexes` | 81 tables; 180 foreign keys; 14 CHECK constraints; 286 indexes | PASS for catalog counts |
| Row-invariant test | `node --test tests/database/row-invariant-checks.test.mjs` with `NUWERAA_TEST_DATABASE_URL` pointing to disposable DB | 1 test passed; 0 failed; 0 skipped | PASS for the test's installed-constraint assertions |

### 2.1 Full test summary

API Jest:
- Test suites: 3 passed, 3 total.
- Tests: 57 passed, 57 total.
- The PrismaService unit test logs a connection-refused error during its deliberate failure-path exercise and nevertheless passes. This is not evidence of a live database-backed API integration test.

Root Node test runner:
- Tests: 11 total; 10 passed; 0 failed; 1 skipped.
- The skipped test was the canonical row-local invariant installation test because `NUWERAA_TEST_DATABASE_URL` was explicitly removed before `npm test`. It was subsequently run separately against the disposable database and passed.

### 2.2 PostgreSQL catalog result

```text
 tables | foreign_keys | check_constraints | indexes
--------+--------------+-------------------+---------
     81 |          180 |                14 |     286
```

The 14 CHECK constraints correspond to installation of `prisma/invariants/001_row_local_checks.sql` after the generated initial schema SQL. The catalog count is not a behavioral test of every constraint expression.

## 3. Safety boundary observed

The disposable database name was `nuweraa_migration_test_20261203_015327`.

The supplied script explicitly reports:
- Existing `nuweraa_dev` database was not targeted.
- Existing `nuweraa` database was not targeted.
- Disposable test database was intentionally not dropped.

No evidence in the supplied output indicates any mutation to either protected database. The disposable database remains present unless separately cleaned up by its owner.

## 4. Important limitations — not verified

The successful run does **not** establish the following:

1. **Behavioral CHECK fixtures:** The database test confirms that named constraints are installed. The supplied run does not show positive and negative INSERT/UPDATE fixtures for all 14 rules.
2. **61-edge ownership enforcement:** No full ownership matrix replay, cross-organization/cross-tenant negative fixtures, parent-drift tests, concurrency tests or rollback tests were run.
3. **Composite relationship behavior:** Catalog counts alone do not prove all intended cross-parent ownership semantics.
4. **AuditEvent integrity:** No actor-domain positive/negative matrix, SYSTEM initiating-user exception test, actor/scope FK or trigger test, append-only UPDATE/DELETE denial, or audit read/export authorization test was run.
5. **Migration history:** The generated initial SQL and invariant fragment were piped directly to `psql`. This is not a `prisma migrate deploy` / `migrate dev` execution and does not prove `_prisma_migrations` history correctness or repeatability from a clean migration directory.
6. **Rollback:** No rollback SQL or rollback/replay cycle was run.
7. **Concurrency:** No concurrent insert/reassignment/locking test was run.
8. **API authorization:** The Jest suite passed, but this run did not demonstrate database-backed two-tenant API authorization with trusted actor context.
9. **Browser/runtime:** No browser-visible workflow or deployed runtime verification was supplied.
10. **Production readiness:** No production release gate is established by this local run.

## 5. Decisions and status

The approved design decisions remain governed by:
- `docs/database/FIRST_MIGRATION_BLOCKER_DISPOSITIONS_NWR-DB-MIG-001.md`
- `docs/database/MEMBER_01_OWNERSHIP_APPROVAL_SPEC_v1.1.md`
- `docs/database/AUDITEVENT_ACTOR_SCOPE_DECISIONS_v1.6.1.md`
- `docs/database/61_OWNERSHIP_CHAIN_ENFORCEMENT_AND_TEST_SPEC.md`

This evidence record does not approve a new schema design, authorize destructive operations, or authorize applying migrations to `nuweraa` / `nuweraa_dev`.

| Increment | Status after supplied run | Evidence / remaining gate |
|---|---|---|
| Prisma schema validation | VERIFIED (local command) | `npm run db:validate` succeeded |
| Prisma Client generation | VERIFIED (local command) | Prisma Client v7.10.1 generated |
| Existing automated suite | VERIFIED WITH ONE SKIP | 57 API + 10 root tests passed; one DB test skipped in `npm test` due to unset URL |
| Initial generated SQL replay | VERIFIED ON DISPOSABLE DB | Direct `psql` replay succeeded; not Prisma migration-history verification |
| Installation of 14 row-local CHECK constraints | VERIFIED ON DISPOSABLE DB | 14 ALTER statements; catalog shows 14 CHECKs; named-constraint test passed |
| Positive/negative behavioral CHECK fixtures | NOT VERIFIED | Add fixtures for every invariant, INSERT and UPDATE |
| 61-edge ownership integrity | NOT VERIFIED | Implement/review selected mechanisms; two-tenant, parent-drift, concurrency and rollback tests |
| AuditEvent actor/scope integrity | NOT VERIFIED | Implement/test actor matrix, SYSTEM exception, FK/trigger and append-only privileges |
| Migration history and rollback | NOT VERIFIED | Establish ordered migration directory, clean replay and rollback/replay evidence |
| API two-tenant authorization | NOT VERIFIED | Database-backed tests using trusted server-side actor context |
| Browser/runtime | NOT VERIFIED | Browser-visible end-to-end evidence required |
| Production readiness | BLOCKED | All applicable production release gates remain |

## 6. Follow-up execution contract

The remaining work is implementation and evidence, not reopening already approved design decisions.

1. Keep the generated initial SQL as a local draft until the migration directory and selected invariant SQL are reviewed as one ordered migration stream.
2. Add positive and negative PostgreSQL fixtures for all 14 row-local CHECKs, including relevant UPDATE paths.
3. Implement the exact approved ownership mechanisms from the ownership approval specification. Do not create generic triggers or tenant/organization columns.
4. Implement AuditEvent-specific actor/scope enforcement while preserving the v1.6.1 SYSTEM initiating-user exception and separate customer/platform identity domains.
5. Add append-only database permissions for the runtime role; keep migration ownership separate from runtime credentials.
6. Add deterministic locking/concurrency, parent reassignment, transaction rollback and two-tenant tests.
7. Replay the complete ordered migration history from an empty disposable PostgreSQL database and verify catalog plus behavior.
8. Run database-backed API authorization tests and browser-visible end-to-end workflows.
9. Record exact commands, test counts, database version, commit, CI run and browser evidence before promoting each item to VERIFIED.
10. Preserve the existing `nuweraa` and `nuweraa_dev` databases. Do not run destructive/reset commands against them.

## 7. Evidence provenance

This record is based on the PowerShell transcript uploaded by the project lead on 2026-12-03. It captures local execution results; it is not a claim that the GitHub connector or this assistant executed those local commands. No source code, schema, migration or database was changed by creating this document.
