# Local PostgreSQL Inspection — 19 November 2026

This record summarizes read-only checks performed by the project owner in pgAdmin 4 and a Prisma SELECT connection test.

| Check | Observed result |
|---|---|
| Database | `nuweraa` |
| Server | PostgreSQL 18.7 on Windows |
| Application tables | Zero rows from the user-table inventory query |
| `public._prisma_migrations` | Not found |
| Application role | `nuweraa_app` exists; LOGIN true; SUPERUSER/CREATEDB/CREATEROLE false |
| Database CONNECT | true |
| `public` USAGE | true |
| `public` CREATE | true |
| Prisma SELECT connection | Successful |
| `.env` Git status | `!! .env` (ignored) |

No table, migration or data mutation was performed by these checks. Existing database must be preserved. Initial migration replay must target a distinct disposable database.

Credential warning: a screenshot appeared to show a weak literal-looking password value in a local `.env` file. If that represented a real credential rather than a placeholder, rotate it. This package excludes `.env` and all secrets.
