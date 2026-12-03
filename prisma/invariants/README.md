# Database invariant review package

## Scope

This package contains row-local PostgreSQL CHECK constraints selected from the approved
NUWERAA ownership/integrity decisions. It is a review fragment, not a migration and not
approved for execution until the generated canonical schema DDL has been replayed on a
disposable PostgreSQL database and the cross-table trigger set is reviewed.

## Included row-local rules

- exactly-one scope / parent / recipient / author / route shapes;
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

The test suite validates the URL and database-name allow-list before connecting, then verifies
that all named constraints are installed. Behavioral positive/negative row fixtures and
cross-table ownership/concurrency tests are separate required gates; this test alone does
not establish complete database integrity.


## AuditEvent-specific SQL implementation fragment

`002_audit_event_integrity.sql` adds named AuditEvent-only triggers for:
- Organization-to-Tenant consistency and optional initiating User-to-Organization consistency on AuditEvent insert/update;
- preventing Organization.tenantId and User.organizationId reassignment when it would invalidate an existing AuditEvent;
- rejecting AuditEvent UPDATE, DELETE and TRUNCATE.

The actor-domain row CHECK remains in `001_row_local_checks.sql` and preserves the v1.6.1 SYSTEM initiating-user exception. Existing foreign keys remain responsible for actor/tenant/organization existence and delete restriction.

**Important limitations:** This is an implementation fragment, not yet part of an ordered Prisma migration. It has not yet been replayed or behavior-tested in PostgreSQL. Trigger enforcement does not protect against the table owner/superuser disabling triggers. Before application use, establish a distinct least-privilege runtime role that does not own the schema/table and has no DDL/trigger privileges; the current local `nuweraa_app` role was previously observed to have elevated privileges and must not be assumed to be the runtime role. Backend actor/scope authorization remains mandatory.

The catalog smoke test is:

```powershell
node --test tests/database/audit-event-integrity.test.mjs
```

Run only after applying this fragment to a disposable database. This checks trigger installation only; positive/negative actor fixtures, parent-reassignment, append-only mutation attempts, concurrent races, rollback and API authorization remain required.
