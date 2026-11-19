# NUWERAA — Accelerated Development Start Pack

**Prepared:** 19 November 2026  
**Repository baseline:** `Team-Smist/NUWERAA`  
**Base main commit:** `48d646036f2c5b3e4296dabba9e84cc691a2435e` (PR #23 merge)  
**Purpose:** Open parallel engineering work for all five members without bypassing the approved architecture, tenant isolation or database gates.

## 1. Current verified position

### Repository

The current repository contains the approved v1.5 ERD and the 81-model Prisma schema, but the runnable product foundation is still absent:

- `apps/api`, `apps/customer-web`, `apps/control-console`, `packages/shared` and `tests` are README placeholders.
- The root workspace currently has Prisma scripts only.
- There is no initial Prisma migration, CI workflow, local service orchestration or automated test harness.
- Prisma 7.10.1 `format`, `validate` and `generate` were reported as passing locally; these do not prove a PostgreSQL migration or runtime application is working.

### Existing local PostgreSQL database — inspected by the contributor on 19 November 2026

The contributor inspected the existing local database using read-only pgAdmin queries and provided screenshots in the engineering conversation:

| Check | Observed result |
|---|---|
| Database | `nuweraa` |
| PostgreSQL | 18.7 |
| Application tables | 0 |
| `public."_prisma_migrations"` | Not found |
| `nuweraa_app` role | Exists; LOGIN=true, SUPERUSER=false, CREATEDB=false, CREATEROLE=false |
| Database CONNECT | true |
| `public` schema USAGE | true |
| `public` schema CREATE | true |
| Prisma SELECT connection test | Successful |

**Interpretation:** the existing local `nuweraa` database is empty of application tables and has no Prisma migration history. The configured application role has the inspected basic privileges. This closes the earlier uncertainty about the local database contents, but it does **not** make this database the approved migration-replay target.

Keep `nuweraa` intact. Create a separate disposable database named `nuweraa_migration_test` for initial migration replay and automated database tests. Do not drop, reset or experiment against the inspected `nuweraa` database.

The contributor's screenshot showed a literal-looking password value in the local `.env`. If that value was a real credential and not a placeholder, rotate it. Never commit or post the password.

## 2. Remaining P0 blockers

1. **One migration baseline:** no reviewed initial migration has been generated or replayed.
2. **Tenant ownership integrity:** the Prisma draft has 24 organization-scoped composite relation fields from PR #22, while the static review still records 61 ownership-chain relation edges without a tenant key on the child and one SupportTicket creator/tenant consistency path.
3. **Shared app foundation:** no runnable NestJS API, React customer app, React Control Console, shared package or test harness.
4. **Security/tenancy acceptance:** no runnable server-derived tenant context, Role + Scope + Permission enforcement, default-deny guard or two-tenant negative/positive test evidence.
5. **Shared contracts and CI:** actor/tenant, error, pagination, audit/event, notification, subscription-eligibility and AI-adapter contracts and CI are not yet implemented.

These are the blockers to database-dependent full feature integration. They do not prevent all five members from starting the bounded work assigned below.

## 3. Fastest safe execution order

### Workstream A — shared development foundation (Team Lead / Member 01 accountable)

The Team Lead (who is also carrying Member 01) personally owns and implements the initial shared workspace foundation. Member 05 integrates against the contracts and scaffold produced here. Create the agreed workspace without changing the canonical ERD or duplicating domain tables:

- `apps/api`: NestJS modular-monolith REST API.
- `apps/customer-web`: React + Vite + TypeScript.
- `apps/control-console`: React + Vite + TypeScript.
- `packages/shared`: shared API types, validation/error envelope, actor/tenant context contracts and event contracts.
- `tests`: unit/integration test setup.
- Root scripts: install, lint/typecheck/build/test and existing Prisma commands.
- GitHub Actions CI: install from the committed lockfile, Prisma validate, typecheck/build and tests.
- Document exact local start commands and environment variables. Keep secrets in ignored `.env` files and provide only safe placeholders in `.env.example`.

Do not introduce Kafka, Redis, a warehouse or multiple microservices. Keep the backend a modular monolith.

### Workstream B — database and tenant integrity (Team Lead / Member 01 accountable; affected domain owners review)

1. Reconcile every tenant ownership path against the approved ERD and current Prisma schema.
2. Preserve the 24 composite relations already added by PR #22; verify they generate the intended PostgreSQL foreign keys.
3. Decide and document how the remaining ownership-chain relations are enforced. Use explicit service/query checks and database enforcement for critical links; do not add generic triggers, RLS or tenant columns without a reviewed design.
4. Define the SupportTicket check by resolving `User.organizationId` through `Organization.tenantId` and comparing with `SupportTicket.tenantId`. Never compare tenant UUID and organization UUID as though they were the same identifier.
5. Define the AuditEvent actor-domain / tenant / organization consistency rule with Member 04.
6. Review every candidate CHECK and partial unique index against the ERD clarifications and open-item register. Leave unsettled items out until approved.
7. Generate one initial migration from the canonical Prisma schema and reviewed invariants; replay it only on `nuweraa_migration_test`.
8. Add same-tenant positive and cross-tenant negative database tests. Keep one ordered migration history for all members.

### Workstream C — feature preparation and independent domain logic

Members 02–04 can start pure logic, interface proposals, synthetic fixtures and tests immediately. Their persistent modules and API integration must use the shared contracts, canonical `schema.prisma`, common authorization/tenant context and one migration stream.

## 4. Five-member work split and first deliverables

| Owner | Start now | First reviewable deliverable | Must not do |
|---|---|---|---|
| **Member 01 + Team Lead — Identity, Access, Organization & Tenant Lifecycle + Shared Foundation** | Personally implement the initial shared workspace: NestJS API shell, both React/Vite apps, shared package, root scripts, environment/configuration pattern, health endpoint and CI/test scaffold. In parallel own the ownership-chain matrix, server-derived actor/tenant contract, customer/platform identity boundaries, Role + Scope + Permission and default-deny acceptance matrix. Coordinate DB consistency design with Members 02–04. | Runnable shared workspace + common contract baseline + CI smoke checks; plus ownership-chain decision table, API authorization contract and tenant-scoping/security test matrix. | Do not add tenant columns, generic triggers or RLS by assumption; do not trust client tenant IDs. |
| **Member 02 — Data Sources, Semantic Mapping, Data Quality & Support** | Define connector and source lifecycle interfaces; create synthetic CSV/Excel fixtures; define Physical Field → Semantic Variable mapping and completeness/validity/duplicates/freshness/range test cases. Coordinate SupportTicket tenant path with Member 01. | Connector/mapping contract + fixtures + validation test suite; then implement owned source and support modules. | Do not let non-ACTIVE sources feed KPIs; do not own Member 01 identity/recovery enforcement. |
| **Member 03 — KPI Engine, Dashboards & Subscription/Billing** | Define the restricted formula DSL grammar and test vectors; write parser/evaluator design using allowlisted arithmetic and SUM/AVG/MIN/MAX/COUNT; prepare NO_DATA/STALE/target/breach cases and mocked PayHere webhook tests. | Formula DSL contract + parser test vectors + deterministic KPI acceptance matrix; then implement KPI and billing modules. | Never use `eval()`; AI must not determine KPI truth; do not mutate tenant lifecycle independently. |
| **Member 04 — Alerts, Root Cause, Follow-up, Reports & Audit** | Specify the OPEN → ACKNOWLEDGED → RESOLVED state-machine matrix, escalation timings, resolution invariants, canonical audit event envelope and export authorization tests. Coordinate AuditEvent tenant/actor coherence with Member 01. | Alert transition matrix + audit/event contract + notification/export test cases; then implement alert/report/audit modules. | Do not allow OPEN → RESOLVED; Members cannot resolve; do not make audit records mutable or omit other members' event facts. |
| **Member 05 — Shared AI Adapter, Control Console & Platform Operations** | Own the shared workspace scaffold and package scripts; define shared contracts with Members 01–04; create the Control Console shell, health/readiness interfaces and safe AI adapter contract. | Runnable API + both frontend shells + shared package + CI/test scaffold, with clean install/build evidence. | Do not duplicate Members 01–04 domain tables; AI cannot grant permissions, alter KPI truth or resolve alerts. |

Each member continues to own frontend, backend/API, bounded database changes, integration, tests, documentation and demo evidence inside their feature area. The table above defines the earliest unblocker deliverables, not a reduction of that ownership. The Team Lead carries both the Member 01 feature allocation and the shared-foundation implementation. Member 05 consumes that shared foundation rather than independently creating a competing scaffold.

## 5. Migration generation and replay — safe procedure

The root `.env` currently points to `nuweraa`. Do **not** use that connection for the replay.

After schema/invariant review is signed off in the PR, create the migration SQL from the schema without connecting to the existing database. With Prisma ORM 7, the documented CLI uses `--to-schema` (not the removed v6 `--to-schema-datamodel` flag):

```powershell
New-Item -ItemType Directory -Force prisma/migrations/202611190001_init | Out-Null
npx prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script --output prisma/migrations/202611190001_init/migration.sql
```

Then:

1. Review the generated SQL, relation names, indexes, FK actions, and the manually approved invariants.
2. Provision a separate empty database `nuweraa_migration_test`.
3. Point a temporary shell `DATABASE_URL` at that disposable database only; do not overwrite the saved `.env` pointing to `nuweraa`.
4. Run migration replay there and retain the command output.
5. Run positive same-tenant and negative cross-tenant tests, including SupportTicket and AuditEvent ownership paths.
6. Commit the migration and test evidence through a PR. Do not run `migrate reset`, `db push` or candidate SQL against the existing `nuweraa` database.

Prisma v7 command reference: [Prisma CLI migrate diff](https://www.prisma.io/docs/cli/v7/migrate/diff) and [Getting started with Prisma Migrate](https://www.prisma.io/docs/orm/v7/prisma-migrate/getting-started).

## 6. Phase 4 parallel-development opening criteria

Open database-dependent parallel feature implementation only when the repository contains evidence for all of the following:

- Shared workspace installs from the committed lockfile and API/customer-web/control-console build successfully.
- Shared actor/tenant, authorization, error/validation, audit/event and notification contracts are merged.
- Reviewed initial migration is replayed successfully on the separate disposable database.
- The ownership-chain and SupportTicket/AuditEvent enforcement strategy is implemented and tested.
- Member 01's API-level tests prove server-derived tenant scope, platform/customer identity separation, default-deny permissions and tenant lifecycle gates.
- CI runs Prisma validation, typecheck/build, unit tests and integration/security tests on PRs.

Members 02–05 may develop independent pure logic and tests while these gates close. Do not merge feature code that bypasses unresolved authorization or tenant context.

## 7. Repository workflow

- Create one feature branch per bounded member task from current `main`.
- All work enters `main` through reviewed PRs.
- Keep one canonical Prisma schema and one migration stream.
- One owner creates a migration; affected feature owners review it; all members pull the merged main before creating the next migration.
- PRs include requirement/decision references, tests, API/schema changes and demo evidence.
- Enable branch protection and required checks after the CI workflow is stable.
- Do not claim completion until commands/tests are run and evidence is attached.

## 8. Explicit non-actions

This pack does not approve new project decisions, reopen closed v1.2 decision groups, change the approved v1.5 ERD, approve the candidate SQL wholesale, create unapproved tenant columns/triggers/RLS, change role permissions, or claim runtime/migration/test success. Deferred CL-OPEN-03, CL-OPEN-09, CL-OPEN-10 and CL-OPEN-12 remain governed by the existing decision register.
