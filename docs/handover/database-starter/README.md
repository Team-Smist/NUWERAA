# NUWERAA — Database Starter (v1.3-aware, PostgreSQL)

**What this is:** An executable **development/demo** relational schema for one shared NUWERAA database, aligned to the four role ERDs, v1.2 canonical data model, and the v1.3 blueprint addendum. The script has **46** tables (the number can be verified with `SELECT count(*) ...`), foreign keys, useful indexes, and a synthetic demonstration dataset. This is an implementation **starting point**, not a claim that the architecture is fully verified or supervisor-approved.

**Important:** The SQL has been checked by lightweight structural checks but **has not been executed against a live PostgreSQL server in the provided environment**. Run the verification instructions before integrating with your backend.

## Fastest path on Windows (Docker Desktop installed)

1. Unzip this folder, open a terminal inside `NUWERAA_Database_Starter`.
2. Copy `.env.example` to `.env`, and **replace the password** with a unique local password. PowerShell: `Copy-Item .env.example .env`.
3. Start Docker Desktop, then:

```powershell
docker compose up -d
docker compose ps
```

On first start, PostgreSQL creates database `nuweraa` and automatically executes `sql/01_schema.sql`, then `sql/02_demo_seed.sql`. **These initialization SQL files only run when the Docker volume is empty.**

4. Run the read-only validation queries:

```powershell
docker compose exec -T postgres psql -U nuweraa -d nuweraa -f /dev/stdin < sql/03_verify.sql
```

Windows PowerShell versions may not accept `<` redirection; use this cross-platform command instead:

```powershell
Get-Content -Raw sql/03_verify.sql | docker compose exec -T postgres psql -U nuweraa -d nuweraa
```

Expected demo counts: **1 organization, 4 roles, 4 users, 1 KPI definition, 1 KPI assignment, 1 alert**.

If a startup error occurred, check `docker compose logs postgres`. If the first initialization failed and this is truly disposable test data, you can start over with `docker compose down -v` followed by `docker compose up -d` (**DANGER: deletes this database's Docker volume and all its data**). Do not run that on data you need to keep.

### Connect using DBeaver / pgAdmin

- Host: `localhost`
- Port: `5433` (deliberately not `5432` to avoid many existing local PostgreSQL installations)
- Database: `nuweraa`
- Username: `nuweraa`
- Password: the `POSTGRES_PASSWORD` you set in `.env`.

Example test:

```sql
SELECT * FROM v_kpi_dashboard;
SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name;
```

## Alternative: existing PostgreSQL / pgAdmin without Docker

Create an empty database named `nuweraa` with UTF-8 encoding. Open the **Query Tool attached to `nuweraa`**, run `sql/01_schema.sql`, then `sql/02_demo_seed.sql`, then `sql/03_verify.sql`, **in that order**. Ensure your DB login has privilege to create tables and `pgcrypto`. Do not run the seed on a real organization database.

## Connect your NestJS backend through Prisma 7

In **your backend repo**, install Prisma according to its version (do not install into this folder if your app is already initialized). Example with Prisma 7:

```bash
npm install @prisma/client @prisma/adapter-pg pg dotenv
npm install -D prisma @types/pg
```

Copy `prisma.config.ts` and `prisma/schema.prisma` into the backend project **only if that project has no existing Prisma model changes**. Set a working `DATABASE_URL` in the backend `.env` (URL-encode any special password characters):

```text
DATABASE_URL="postgresql://nuweraa:YOUR_LOCAL_PASSWORD@localhost:5433/nuweraa?schema=public"
```

Then run:

```bash
npx prisma db pull
npx prisma generate
```

These commands reflect the **existing database tables into Prisma models**. `db pull` may overwrite changes to an existing Prisma schema: **back up or commit it before executing**. Don't run `prisma migrate dev` against an already SQL-created DB without first properly baselining migrations. Also remember: for Prisma 7, database connection URL belongs in `prisma.config.ts`, not `schema.prisma`.

Prisma documentation: https://www.prisma.io/docs/orm/v7/prisma-schema/introspection

## Schema coverage

| Feature | Core tables |
|---|---|
| Org & accounts | organizations, organization_units, teams, users, team_memberships, team_leader_assignments, transfer_requests |
| Auth & access | roles, permissions, role_permissions, role_assignments, invitations, mfa_credentials, mfa_recovery_codes |
| v1.3 extension | admin_coverage_assignments, organization_structure_proposals, individual Team Leader KPI via member_scope_id, co-Super Admin via ordinary SUPER_ADMIN role and invitation |
| Data integration | connector_policies, data_sources, data_source_access_grants, data_quality_rules, source_validation_runs/results, ingestion_runs, semantic_variables, field_mappings |
| KPI | kpi_definitions, kpi_formula_versions/variables, kpi_assignments, kpi_targets, kpi_observations, kpi_statuses, kpi_breaches |
| Cases | alerts, alert_escalations, root_cause_categories/records, follow_up_records, member_contexts, evidence |
| Advisory and operations | ai_insights, organization_structure_proposals, team_activities, activity_comments, notifications, report_exports, audit_events |

## Important limits — DO NOT present this as a secured production system

- **RBAC + organization scoping + live delegation authorization** require checked backend code. There is **no row-level security (RLS) policy in this demo schema**. Don't expose a database connection directly to the browser; do not rely on the dashboard view to filter tenant data.
- Org-consistent FK checks are enforced for some high-traffic relationships (org → unit → team, core scopes, KPI assignments, mappings). Cross-organization consistency for **all** other indirect links, hierarchical cycles, overlapping assignments/target periods, and delegated scope membership still require extra constraints/triggers and backend validation.
- **Super Admin bootstrap + last-active-Super-Admin protection** are not implemented here. Demo users have no password hashes and are intentionally **not login-ready**; they must never authenticate. MFA enrollment and verification require real TOTP logic, secrets reference storage, one-time recovery workflows, and protected audit trails.
- **Schema does not compute KPIs**: synthetic KPI values are inserted for demo purposes. A deterministic restricted expression parser and source validation pipeline remain application work.
- Evidence access requires clean malware scan status, authorization, object-store access controls, and secured download links. The DB scan flag alone does not grant safe download.
- AI insights are storage for **advisory** text only. AI never determines KPI values or performs writes to org/KPI/permissions/alert state.
- Data source activation must check mandatory validation rules, mappings, and approved policies before transitioning ACTIVE. Columns/checks are **not** a substitute for a state machine in the service layer.
- Backup, restore tests, TLS in transit, hardened credentials, logging/retention, operational monitoring, concurrency tests, performance checks, and CI migration review are required before deployment.
- The v1.3 blueprint pack was labeled a technical **review** baseline with supervisor/team sign-off pending.

## Four-hour execution order

1. **First 45 min:** run Docker/pgAdmin, confirm 46 tables and base seed counts.
2. **Next 45 min:** inspect FK joins in DBeaver/pgAdmin, verify dashboard view, change sample org/team names only if needed.
3. **Next 90 min:** connect NestJS/Prisma, implement a read-only `/dashboard` or `/kpis` query that filters by authenticated org/scope. Do **not** treat sample user IDs as authenticated identities.
4. **Last 60 min:** test invalid FK handling, empty/NO_DATA cases, sample ALERT lifecycle through backend, save database screenshots and backup the working schema/seed for review.

For a demo under this deadline, prioritize **working table creation + relationships + verifiable reads**, not implementation of every integration and security feature at once.
