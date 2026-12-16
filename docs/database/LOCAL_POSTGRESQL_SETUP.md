# Local PostgreSQL Development Setup

NUWERAA standardizes local Docker development, disposable integration testing, and GitHub Actions PostgreSQL services on **PostgreSQL 18**.

## Local development database

The root `docker-compose.yml` starts an isolated PostgreSQL 18 development instance:

- Container: `nuweraa-postgres-dev`
- Database: `nuweraa_dev` by default
- Loopback port: `54329` by default
- Docker volume: `nuweraa_postgres18_data`
- Container mount: `/var/lib/postgresql`
- PostgreSQL 18 default `PGDATA`: `/var/lib/postgresql/18/docker`

The volume mount path follows the PostgreSQL Official Image convention for PostgreSQL 18 and later. Do not change it to the pre-18 `/var/lib/postgresql/data` mount target.

## Start the local database

1. Copy `.env.example` to an untracked `.env`.
2. Replace the placeholder password in `.env` with a long, random, local-only password.
3. Start the service with `docker compose up -d postgres`.
4. Confirm readiness with `docker compose ps`; the PostgreSQL health status must be `healthy`.
5. Keep local `DATABASE_URL` pointed at `nuweraa_dev` on port `54329`.

Do not commit `.env` or place credentials in source files.

## Version and volume transition

PostgreSQL 18 is the approved project standard because the GitHub Actions disposable PostgreSQL service and the verified local disposable runner already use PostgreSQL 18 / 18.7.

The previous PostgreSQL 16 development volume, `nuweraa_postgres_data`, is intentionally not reused by PostgreSQL 18. The Compose configuration now uses the separate `nuweraa_postgres18_data` volume and the PostgreSQL 18 mount layout.

- Do not delete, rename, or mount the legacy PostgreSQL 16 volume into PostgreSQL 18.
- Do not assume data in the legacy volume has been migrated.
- If any local development data must be retained, request an explicit backup/restore or approved `pg_upgrade` procedure. Do not improvise a data-directory move.
- This local development volume is separate from the preserved `nuweraa` database. Never use the preserved `nuweraa` database for experiments.

## Canonical schema and migration status

The repository contains one canonical `prisma/schema.prisma` and an ordered forward-only migration stream:

1. `202612030001_init`
2. `202612080001_phase_a1_handover_gate`

The repository's Phase A1 database handover evidence records successful replay of both migrations, schema-drift verification, and database invariant/concurrency checks against a disposable PostgreSQL 18.7 database named `nuweraa_migration_test`. See `docs/database/DATABASE_HANDOVER_GATE_EVIDENCE_v1.7.md`.

That evidence does not, by itself, close every database, security/tenancy, domain-integration, or release gate. Check the current reviewed release-gate ledger and relevant issues before treating a gate as complete.

## Safe migration and integration testing

- Use an explicitly disposable PostgreSQL 18 database for migration replay and integration tests.
- Use the repository's approved disposable database runner and its safeguards; verify the target database name before execution.
- Keep disposable test connection strings separate from local development and shared database credentials.
- Do not run `prisma migrate reset`, `prisma db push`, candidate SQL, or experimental migrations against the existing/shared `nuweraa` database.
- Do not generate or apply new schema migrations until schema blockers, ownership enforcement, and required approvals have been reviewed and approved.
- Never use the persistent local `nuweraa_dev` database as a substitute for a disposable migration-replay database.

## Operational notes

- The named volume persists database files across container restarts.
- The PostgreSQL 18 data mount is `/var/lib/postgresql`; its default version-specific data directory is `/var/lib/postgresql/18/docker`.
- Do not remove named volumes as a troubleshooting shortcut.
- Keep local passwords and connection strings in untracked secret files only.
