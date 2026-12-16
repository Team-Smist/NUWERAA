---
trigger: glob
globs: "**/prisma/**, **/docs/database/**, **/*.sql, **/apps/api/**, **/artifacts/**"
description: Database, Prisma canonical schema, Member 01 sole DB ownership (v1.7), tenant isolation, and PostgreSQL safety rules.
---
# Database & Prisma Security Rules

## Preserved Database & Disposable Replay
- **NEVER** drop, reset (`prisma migrate reset`), push (`prisma db push`), or run experimental/destructive SQL against the existing local `nuweraa` database.
- All migration replays and PostgreSQL integration tests must target a separate disposable database (e.g., `nuweraa_migration_test`).

## v1.7 Sole Database Implementation Ownership (Member 01)
- Per v1.7 (`05_MEMBER_WORK_PACKS/MEMBER_01_WORK_PACK.md`), **Member 01 (`agent-07`) is the sole implementation owner** for all database-definition and database-change artifacts: `prisma/schema.prisma`, models/enums/relations/indexes/constraints, approved invariant SQL, `prisma/migrations/`, shared DB fixtures, and DB test infrastructure.
- Members 02–05 must **NOT** independently edit schema, migrations, invariant SQL, or shared DB fixtures; submit a database change request to Member 01 with rationale, shape, ownership path, compatibility, and tests.
- Database Handover Gate (`06_SHARED_WORKFLOW/ENGINEERING_OPERATING_MODEL_DATABASE_FIRST_FIVE_INTERFACES_v1.7.md`) must pass before database-dependent Phase B delivery.

## Canonical Schema & Single Migration Stream
- Maintain **one** canonical `prisma/schema.prisma` (81 models, 29 enums, Prisma 7.10.1 via `prisma7.config.ts`) and **one** ordered migration stream in `prisma/migrations/`.
- **NEVER** create a second Prisma schema, revive the obsolete 46-model draft, or execute `prisma/manual-invariants.candidate.sql` wholesale.
- Under `D-053` & `D-054` (`docs/architecture/DECISION_LOG_v1.8_AUTONOMOUS_GOVERNANCE_2026-12-08.md`), Member 01 (`agent-07`) may generate forward-only migrations in `prisma/migrations/` and replay them **exclusively** via `node scripts/run-disposable-db-tests.mjs` against disposable `nuweraa_migration_test`, provided `scripts/verify-migration-policy.mjs` passes (zero destructive DDL, SHA-256 merged migration immutability, 61 ownership edges + `SupportTicket` creator-to-tenant bridge + `v1.6.1` `AuditEvent` actor/scope consistency enforced) and `agent-02` + `agent-09` attest. Never run `prisma migrate dev`, `prisma db push`, `prisma db execute`, or `prisma migrate reset`.
- Every tenant-owned query must filter by server-derived `tenantId` / `organizationId` and never store plaintext secrets or raw private evidence in DB or audit metadata.
