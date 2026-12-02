# Database invariant review package

## Scope

This package contains row-local PostgreSQL CHECK constraints selected from the approved
NUWERAA ownership/integrity decisions. It is a review fragment, not a migration and not
approved for execution until the generated canonical schema DDL has been replayed on a
disposable PostgreSQL database and the cross-table trigger set is reviewed.

## Included row-local rules

- exactly-one scope / target / parent / recipient / author / route shapes;
- KPI target discriminator shape;
- platform scope type/tenant shape;
- Admin coverage distinct assignments and valid time interval;
- payment grace period and KPI observation/status period ordering;
- AuditEvent actor-domain shape, preserving SYSTEM's optional initiating customer User.

## Explicit exclusions

- No generic trigger framework, RLS, new tenant columns or Prisma schema changes.
- No unproven temporal partial unique indexes.
- No simplistic AuditEvent rule that forces SYSTEM.actorUserId to NULL.
- Cross-table ownership consistency is not encoded as CHECK. It requires named table-specific
  constraint triggers where approved, plus server-derived transactional service validation.
- The fragment must be integrated into the single ordered Prisma migration stream only after
  generated DDL inspection. Do not execute this file directly against an existing database.

## Integration test

Run the database test only against a disposable database whose name ends in `_test` or
contains `disposable` / `migration_test`:

```powershell
$env:NUWERAA_TEST_DATABASE_URL = "postgresql://.../nuweraa_migration_test"
node --test tests/database/row-invariant-checks.test.mjs
```

The test suite intentionally refuses database names outside that allow-list. It verifies
that all named constraints are installed. Further positive/negative row fixtures and
cross-table ownership/concurrency tests are separate required gates; this test alone does
not establish complete database integrity.
