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


## Current smoke-test evidence — 19 November 2026

The current executable suite contains three shared-contract smoke tests: API contract version, customer/platform role separation and the approved permission vocabulary. The contributor supplied local output with 3 passed and 0 failed. GitHub Actions PR #33 run #6 also passed the shared-contract test step after successful workspace builds.

These tests do not yet test login/MFA, backend permissions, tenant isolation, tenant lifecycle, database constraints, migration replay or domain workflows. Add those as their owned modules are implemented.
