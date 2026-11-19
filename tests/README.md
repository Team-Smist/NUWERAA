# NUWERAA Test Workspace

## Current executable test

A Node.js test checks the shared API version, customer/platform role separation
and the approved permission-code vocabulary. Run `npm test`.

## Required next test layers

- Unit: formula parser/calculator, authorization policy helpers, lifecycle transitions, alert transitions, validation rules and adapters.
- Integration/database: Prisma migrations, PostgreSQL constraints, tenant ownership consistency and transactional behavior.
- API/security: Role + Scope + Permission, default deny, object-level access, tenant-context spoofing, IDOR/BOLA and customer/platform identity separation.
- End-to-end: invitation/MFA, tenant lifecycle, data-source activation, KPI calculation, alert resolution, reports/exports, support/recovery and Control Console workflows.

Use a disposable database for tenant-integrity migration tests. Preserve the
existing local `nuweraa` database; its read-only inspection found zero
application tables and no Prisma migration table, but that does not make it a
disposable target.
