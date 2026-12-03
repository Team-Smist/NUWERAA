# NUWERAA — AuditEvent Disposable PostgreSQL Installation Evidence (2026-12-03)

**Evidence date:** 2026-12-03 (Asia/Colombo)  
**Repository baseline:** `main` at `ee0114866900f49b33d75423067755b11530f6fe`  
**Database:** `nuweraa_audit_test_20261203` (disposable; PostgreSQL 18.7)  
**Evidence provenance:** project-lead supplied local PowerShell output. This document records those results; the GitHub authoring environment did not connect to the local PostgreSQL instance or independently rerun the commands.

## 1. Scope

This increment continued the database verification after the earlier local schema replay and row-local CHECK installation documented in [LOCAL_DATABASE_VERIFICATION_EVIDENCE_2026-12-03](./LOCAL_DATABASE_VERIFICATION_EVIDENCE_2026-12-03.md).

The disposable database was used to install and inspect the AuditEvent-specific enforcement fragment. Neither the existing `nuweraa` database nor `nuweraa_mvp` was targeted.

## 2. Observed installation results

The project lead supplied successful output for the following commands against `nuweraa_audit_test_20261203`:

```powershell
psql -v ON_ERROR_STOP=1 -U postgres -d nuweraa_audit_test_20261203 -f <initial-migration.sql>
psql -v ON_ERROR_STOP=1 -U postgres -d nuweraa_audit_test_20261203 -f prisma/invariants/001_row_local_checks.sql
psql -v ON_ERROR_STOP=1 -U postgres -d nuweraa_audit_test_20261203 -f prisma/invariants/002_audit_event_integrity.sql
```

Observed results:
- Initial schema SQL replay completed without a reported SQL error.
- The 14 row-local CHECK constraint statements completed.
- The AuditEvent integrity SQL created four functions and five non-internal triggers.
- PostgreSQL catalog inspection reported 81 tables, 180 foreign keys and 286 indexes.
- A focused `pg_constraint` query identified exactly the 14 named project CHECK constraints from `001_row_local_checks.sql`.
- AuditEvent inspection returned the expected actor-domain CHECK, actor/tenant/organization foreign keys, and composite User-to-Organization foreign key.
- AuditEvent has the expected actor/scope fields: `actorDomain`, `actorUserId`, `actorPlatformOperatorId`, `systemActorKey`, `tenantId`, `organizationId`, plus event metadata fields.
- The five installed non-internal triggers were:
  - `AuditEvent.trg_audit_event_validate_scope`
  - `AuditEvent.trg_audit_event_append_only_row`
  - `AuditEvent.trg_audit_event_append_only_truncate`
  - `Organization.trg_audit_event_protect_organization_tenant`
  - `User.trg_audit_event_protect_user_organization`

The output also showed the expected PostgreSQL notices for `CREATE SCHEMA IF NOT EXISTS` and `DROP TRIGGER IF EXISTS` when those objects were not present before installation. These notices were not SQL failures.

## 3. AuditEvent contract inspected

The installed actor-domain CHECK expression preserves the approved v1.6.1 matrix:
- CUSTOMER requires `actorUserId`, `tenantId` and `organizationId`; platform/system identity fields are NULL.
- PLATFORM requires `actorPlatformOperatorId`; global events have both scope fields NULL, and tenant-specific events have both populated.
- SYSTEM requires `systemActorKey`; global SYSTEM events may have no initiating user or tenant/organization scope; a SYSTEM event with `actorUserId` requires tenant and organization context. `actorPlatformOperatorId` remains NULL.

The inspected foreign keys include the PlatformOperator actor reference, the composite User/Organization reference, and Organization/Tenant references. The composite User foreign key alone is not sufficient to validate the optional User pair under PostgreSQL MATCH SIMPLE when one component is NULL; the AuditEvent-specific trigger is intended to enforce the conditional cross-table relationship.

## 4. What this evidence proves — and does not prove

| Item | Status | Evidence |
|---|---|---|
| Initial SQL replay on this disposable DB | VERIFIED (direct psql replay) | Supplied successful command output |
| 14 named row-local CHECK constraints installed | VERIFIED (catalog inspection) | 14 named constraints identified |
| AuditEvent-specific functions/triggers installed | VERIFIED (catalog inspection) | Four functions and five triggers reported |
| AuditEvent actor/scope FK and CHECK declarations present | VERIFIED (catalog inspection) | Constraint query output |
| CUSTOMER / PLATFORM / SYSTEM positive and negative INSERT fixtures | NOT VERIFIED | Not executed |
| User/Organization/Tenant mismatch rejection | NOT VERIFIED | Not executed |
| UPDATE / DELETE / TRUNCATE append-only rejection | NOT VERIFIED | Not executed |
| Parent Organization.tenantId / User.organizationId reassignment protection | NOT VERIFIED | Not executed |
| Rollback and concurrent reassignment/insert behavior | NOT VERIFIED | Not executed |
| Runtime database role ownership and privilege separation | NOT VERIFIED | Not inspected/configured |
| Prisma migration history replay | NOT VERIFIED | Direct `psql` replay is not `prisma migrate deploy` |
| Database-backed API authorization / browser workflows | NOT VERIFIED | Not executed |
| Production readiness | BLOCKED | Release gates remain open |

Trigger presence is installation evidence only. It is not proof that the trigger logic rejects invalid data in all relevant paths or that its locking strategy is safe under concurrency.

## 5. Test harness issue discovered

The existing `tests/database/audit-event-integrity.test.mjs` disposable-database name guard currently accepts names matching:

```js
/(?:_test$|disposable|migration_test)/i
```

The observed database name `nuweraa_audit_test_20261203` does not match that expression because `_test` is not at the end and the name does not contain `migration_test` or `disposable`. Therefore, the existing smoke test would reject this otherwise disposable database before checking trigger presence.

This is a test-harness allowlist mismatch, not a database failure. Correct the guard narrowly to accept a clearly delimited `test` token (for example, `/(?:^|[_-])test(?:[_-]|$)|disposable|migration_test/i`) and keep the explicit PostgreSQL protocol and database-name checks. Do not weaken the guard to accept arbitrary database names.

## 6. Next execution increment

The next increment is behavioral verification on a disposable database:
1. Correct the disposable database name guard and add safe test setup/cleanup that never drops the database.
2. Add deterministic fixtures for valid and invalid CUSTOMER, PLATFORM-global, PLATFORM-tenant-scoped, SYSTEM-global and SYSTEM-with-initiating-user events.
3. Verify User/Organization and Organization/Tenant mismatch rejection.
4. Verify UPDATE, DELETE and TRUNCATE are rejected for AuditEvent.
5. Verify parent Organization/Tenant and User/Organization reassignment is rejected when it would invalidate existing audit rows.
6. Test transaction rollback and concurrent insert/reassignment behavior, including lock ordering and deadlock handling.
7. Separately inspect/configure a runtime database role that does not own protected tables/schema and has no DDL/trigger privileges; test with that role.
8. Record exact commands and observed pass/fail results before changing any status to VERIFIED.

## 7. Safety and migration status

- Keep `nuweraa` and `nuweraa_mvp` unchanged.
- Do not apply the draft initial migration to either protected database.
- Do not treat this evidence as approval of the initial migration.
- Keep database owner/migration credentials separate from runtime application credentials.
- Do not infer trigger protection against table owners or superusers; privilege separation is a separate required control.

The approved actor-domain decisions remain in [AUDITEVENT_ACTOR_SCOPE_DECISIONS_v1.6.1](./AUDITEVENT_ACTOR_SCOPE_DECISIONS_v1.6.1.md). The broader first-migration design dispositions remain in [FIRST_MIGRATION_BLOCKER_DISPOSITIONS_NWR-DB-MIG-001](./FIRST_MIGRATION_BLOCKER_DISPOSITIONS_NWR-DB-MIG-001.md).
