# Local PostgreSQL development database

This repository uses one PostgreSQL database model, one Prisma schema and one ordered migration history.

## Safe local database

The root `docker-compose.yml` starts an isolated PostgreSQL 18 development instance named `nuweraa_dev`. It binds only to loopback on port `54329` by default and stores data in the separate PostgreSQL 18 named Docker volume `nuweraa_postgres18_data` (mounted at `/var/lib/postgresql`, leaving any prior PostgreSQL 16 `nuweraa_postgres_data` volume untouched).

1. Copy `.env.example` to an untracked `.env`.
2. Replace the placeholder password in `.env`. Use a long random local-only password.
3. Start PostgreSQL with `docker compose up -d postgres`.
4. Confirm readiness with `docker compose ps`; the PostgreSQL health status must be `healthy`.
5. Keep `DATABASE_URL` pointed at `nuweraa_dev` on port `54329`.

Do not change the database name to `nuweraa` for schema experiments. Do not run `prisma migrate reset`, `prisma db push`, or candidate SQL against any existing/shared database.

## Schema and migration gate

The current Prisma schema is an implementation draft. No initial migration is committed yet. The schema review blockers, ownership-chain decisions, SupportTicket tenant bridge, AuditEvent actor/scope enforcement and selected candidate invariants must be reviewed and approved before migration generation.

Until that gate closes, the PostgreSQL container is a real, persistent development database server but its application schema is intentionally not installed. Do not manually create application tables or run `prisma migrate dev` yet.

After approval, the initial migration must be generated from the single canonical `prisma/schema.prisma`, reviewed as SQL, replayed against a separately disposable PostgreSQL database, and tested with valid same-tenant and rejected cross-tenant writes. Keep the local `nuweraa_dev` database separate from any existing `nuweraa` database.

## Operational notes

- `.env` is local-only and must never be committed.
- The named volume persists database files across container restarts.
- Do not remove the named volume as a troubleshooting shortcut; it contains local development data.
- For destructive migration replay, provision a separate disposable database/instance with an explicit test-only connection string.
