# Local PostgreSQL Environment Readiness Handover — 2 December 2026

## Purpose

Preserve the current local Docker/PostgreSQL setup state so the next engineering session can continue from verified evidence rather than repeat discovery. This is an operational handover, not approval to install the application schema or generate/apply migrations.

## Repository baseline and existing database gates

The repository's existing database guidance remains authoritative:

- [Local PostgreSQL development database](LOCAL_POSTGRESQL_SETUP.md)
- [Database engineering baseline](README.md)
- [Prisma schema review and open items](SCHEMA_REVIEW_AND_OPEN_ITEMS.md)
- [Prisma database notes](../../prisma/README.md)

The intended local development database is `nuweraa_dev`, using PostgreSQL on host port `54329` and the named Docker volume `nuweraa_postgres_data`, as defined by the repository's root Compose configuration and local setup guide.

The canonical Prisma schema is still an implementation draft. The initial migration has not been approved. Do not run `prisma migrate dev`, `prisma migrate reset`, `prisma db push`, or candidate SQL against the existing/shared `nuweraa` database. Migration work must wait for the documented schema/ownership review gates and use a separately disposable PostgreSQL database for migration replay and integration tests.

## Current workstation observations

Evidence supplied by the contributor on 2 December 2026:

| Item | Observed state | Evidence / qualification |
|---|---|---|
| Docker CLI | Installed, version `29.10.1` | `docker version` showed the client version. |
| Docker Desktop service | Running | `Get-Service com.docker.service` returned `Running`. |
| Docker Desktop UI | Open | Contributor subsequently supplied a Docker Desktop Containers screenshot. |
| Compose project entry | `nuweraa` visible | Screenshot shows a green status indicator and an expanded project row. |
| PostgreSQL container display name | `postgres-dev` | Visible as a child row in the screenshot. |
| Container ID prefix | `e0e202c5e21f` | Visible in the screenshot; treat as a visual identifier, not a substitute for fresh CLI inspection. |
| Published port | `54329:5432` | Visible in the screenshot. |
| Image | `postgres:1…` | The image tag is truncated in the screenshot; exact version is not established by this evidence. |
| Container health | Not verified | Green UI indicator is not a recorded Docker healthcheck result. |
| Persistent volume attachment | Not verified | No successful `docker inspect` output has yet been recorded after Docker Desktop was opened. |
| PostgreSQL readiness / SQL connectivity | Not verified | No successful post-start `docker compose ps`, healthcheck, `pg_isready`, or SQL connection result has yet been recorded. |
| Local `.env` file | Present | `Test-Path .env` returned `True`; its contents were not inspected or disclosed. Never commit it or paste secrets into issues/PRs. |
| Root `docker-compose.yml` | Present | `Test-Path docker-compose.yml` returned `True`. |
| Local `prisma/migrations` directory | Absent at the time checked | `Test-Path prisma/migrations` returned `False`; re-check before future migration work. |

### Docker connection sequence

Before Docker Desktop was opened, the Docker CLI could not connect to the selected `desktop-linux` endpoint:

`npipe:////./pipe/dockerDesktopLinuxEngine`

The error reported that the named pipe could not be found. At that time:

- `docker version` showed a client but no server version.
- `docker ps`, `docker volume ls`, and `docker inspect` failed because the Engine endpoint was unavailable.
- The Docker Desktop Windows service was running, but no `Docker Desktop` process was found by the supplied PowerShell check.

The contributor then opened Docker Desktop. Its Containers screen displayed the `nuweraa` project and `postgres-dev` child container with the port mapping above. **The Docker CLI/Engine connection has not yet been re-tested after the UI was opened.** Therefore container, volume and database health remain pending CLI verification.

## Verification update — Docker Engine and container — 2 December 2026

The contributor subsequently ran the Docker CLI successfully after opening Docker Desktop. These are contributor-supplied command results:

| Item | Verified result |
|---|---|
| Docker context | `desktop-linux` |
| Docker Desktop | `4.101.0 (247714)` |
| Docker Engine | `29.10.1`, Linux/amd64 |
| PostgreSQL container | `nuweraa-postgres-dev` |
| Container ID | `e0e202c5e21f` |
| Image | `postgres:16.6` |
| Container state | `Up 6 minutes (healthy)` at the time of the command |
| Published port | `127.0.0.1:54329->5432/tcp` |
| Docker volume present | `nuweraa_nuweraa_postgres_data` |

This confirms the Docker CLI can reach the Engine and Docker reports the PostgreSQL container as healthy. It also confirms a named volume with the Compose-generated name exists. It does **not yet** prove that this volume is mounted by this container, identify the mount destination, verify a SQL connection, or establish the application database's schema/data state.

## Verification update — volume mount and PostgreSQL readiness — 2 December 2026

The contributor supplied the following successful read-only/runtime checks:

| Check | Result |
|---|---|
| Container state | `running` |
| Docker healthcheck | `healthy` |
| Persistent volume mount | Confirmed: volume `nuweraa_nuweraa_postgres_data` mounted read/write at `/var/lib/postgresql/data` |
| PostgreSQL readiness | `pg_isready -U nuweraa_app -d nuweraa_dev` returned `/var/run/postgresql:5432 - accepting connections` |

### Log observations

- PostgreSQL 16.6 reports that the data directory already contains a database and skips initialization. This is evidence of existing database files; it is not proof of which application tables or records are present.
- Logs show at least one earlier fast shutdown and at least one subsequent interrupted-startup recovery. PostgreSQL completed WAL redo/checkpoint recovery and reported that the database system was ready to accept connections.
- The latest supplied log tail ends with PostgreSQL ready to accept connections. The container healthcheck is currently reported healthy.
- The logs alone do not establish whether the earlier shutdown was caused by a host restart, Docker Desktop lifecycle, or another event. Do not infer corruption from the recovery messages; continue to preserve the volume and inspect database contents read-only.

**Remaining verification:** run a read-only SQL inventory against `nuweraa_dev` to confirm database identity, schemas, tables and Prisma migration metadata. Do not disclose credentials or print the full `DATABASE_URL`.

## Verification update — read-only database inventory — 2 December 2026

The contributor executed these read-only SQL checks inside `nuweraa-postgres-dev`:

1. `SELECT current_database(), current_user, version();`
   - Database: `nuweraa_dev`
   - Connected database role: `nuweraa_app`
   - Server: PostgreSQL 16.6 (Debian build).

2. Queried `pg_catalog.pg_tables` excluding `pg_catalog` and `information_schema`.
   - Result: **0 rows**. No user/application tables were listed in the queried database.

3. Queried `to_regclass('public."_prisma_migrations"')`.
   - Result: NULL (displayed as an empty value). The Prisma migration metadata table is not present in the `public` schema.

These results establish that the selected `nuweraa_dev` database is reachable and currently has no tables in the non-system schemas visible through `pg_tables`, and no `public._prisma_migrations` relation. They do not prove that every schema/object category is absent, nor do they inspect another database such as `nuweraa`. No schema or data was changed.

## Verification update — schema, extensions and database size — 2 December 2026

The contributor ran three additional read-only SQL inventory queries against `nuweraa_dev`:

| Check | Result |
|---|---|
| Schemas | `information_schema`, `pg_catalog`, `pg_toast`, `public` (4 rows) |
| Installed extensions | `plpgsql` version `1.0` only |
| Current database size | `7484 kB` |

Combined with the earlier inventory, the observed `nuweraa_dev` state is: PostgreSQL 16.6 is accepting connections; only the standard schemas were listed; no non-system tables were returned by the `pg_tables` query; `public._prisma_migrations` was absent; and only the built-in `plpgsql` extension was listed. These are query-scoped observations, not a claim that every possible PostgreSQL object type has been exhaustively inspected.

No database objects or data were changed by these checks.

## Verification outcome and continuation point — 2 December 2026

The Docker Engine, container, persistent volume, PostgreSQL readiness and read-only SQL inventory checks listed above have now been completed using contributor-supplied PowerShell/SQL output.

**Do not repeat the completed Docker/SQL discovery sequence unless the environment changes or new contradictory evidence appears.** The verified continuation point is:

- Docker context: `desktop-linux`; Docker Desktop 4.101.0; Engine 29.10.1.
- Container: `nuweraa-postgres-dev`, image `postgres:16.6`, healthy at the time checked.
- Published endpoint: `127.0.0.1:54329`.
- Persistent volume: `nuweraa_nuweraa_postgres_data`, mounted read/write at `/var/lib/postgresql/data`.
- `nuweraa_dev`: PostgreSQL 16.6, connected as `nuweraa_app`; `pg_isready` accepted connections.
- Read-only inventory: no rows from the non-system `pg_tables` query; `public._prisma_migrations` absent; standard four schemas; `plpgsql` 1.0 only; database size 7484 kB.
- No schema or data changes were made.

These are scoped observations of `nuweraa_dev`; they do not establish the state of the separate `nuweraa` database or exhaustively enumerate every PostgreSQL object category.

The next engineering activity is **not another Docker setup check and not a repeat of the ownership-design approval exercise**. Continue from the canonical project decision register and the current implementation evidence. Any migration work remains subject to the explicit implementation/migration gates in that register and must use a disposable database for replay.

## Strict safety boundaries

- Do not click Delete in Docker Desktop for the project, container or volume.
- Do not run `docker compose down -v`, `docker volume rm`, `docker system prune`, or any command that removes persistent data.
- Do not run `docker compose up` until the current container/volume state has been inspected and reconciled with the Compose configuration.
- Do not run `prisma migrate reset`, `prisma db push`, `prisma migrate dev`, or candidate SQL against the existing `nuweraa` database.
- Do not generate or apply the first migration until schema blockers, ownership enforcement and required approvals/reviews are closed.
- Use a separately disposable PostgreSQL database/instance for migration replay and positive same-tenant / negative cross-tenant integration tests.
- Never commit `.env`, credentials, database dumps or secret values.

## Handover status

- Docker Desktop UI opened: **Observed** (contributor screenshot).
- PostgreSQL container visible in Docker Desktop: **Observed** (contributor screenshot).
- Docker Engine CLI connection after opening Desktop: **Verified by contributor-supplied CLI output**.
- Container health, PostgreSQL readiness and volume persistence: **Verified by contributor-supplied Docker inspect / pg_isready output**.
- Read-only `nuweraa_dev` inventory: **Completed; empty application-table inventory and no public Prisma migration table observed**.
- Application schema installation and initial migration: **Not started; still gated by implementation/migration approval and disposable-database replay requirements**.

Update this document only when new command output or other direct evidence changes one of these statuses. Keep the evidence date and distinguish contributor-reported results from CI/runtime verification.
