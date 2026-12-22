# NUWERAA Database Operations, Development & Handover Guide

**Scope:** Database Layer (`Member 01` sole DB ownership under `v1.7` / `D-053` / `D-054`)  
**Canonical Baseline:** `81` models/tables, `29` enums, `16` row-local `CHECK` constraints, `181` `onDelete: Restrict` foreign keys, `293` indexes, `13` PostgreSQL triggers, `2` forward-only migrations (`202612030001_init`, `202612080001_phase_a1_handover_gate`).

---

## 1. Safe Developer Commands

Never use `prisma migrate reset`, `prisma db push`, or `prisma migrate dev` against `nuweraa_dev` or any protected database (`nuweraa`, `nuweraa_mvp`, `nuweraa_audit_test_20261203`).

```powershell
# 1. Validate canonical schema and generate Prisma Client (prisma7.config.ts)
npm run db:validate
npm run db:generate

# 2. Check Docker PostgreSQL readiness
docker ps -a --filter "name=nuweraa-postgres-dev"

# 3. Deploy approved forward-only migrations to local nuweraa_dev
npx prisma migrate deploy --config prisma7.config.ts

# 4. Verify zero schema drift against nuweraa_dev
npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code --config prisma7.config.ts

# 5. Seed local nuweraa_dev idempotently (hard-allowlists only nuweraa_dev)
node prisma/seeds/dev-seed.mjs

# 6. Run full disposable PostgreSQL 18 migration + 8-file integration suite (port 54330)
node scripts/disposable-db-runner.mjs
```

- **Separation of Seed vs. CI Fixture:**
  - `prisma/seeds/retail-d051-fixture.mjs` — **CI / disposable-test only** (`NUWERAA_TEST_DATABASE_URL`, allowlists `nuweraa_migration_test` / `nuweraa_*_test`, refuses `nuweraa_dev` and `nuweraa`).
  - `prisma/seeds/dev-seed.mjs` — **Local development only** (`DATABASE_URL`, allowlists only `127.0.0.1`/`localhost` + `nuweraa_dev`, refuses `nuweraa`, `nuweraa_mvp`, `nuweraa_audit_test_20261203`, and `nuweraa_migration_test`).

---

## 2. Test Data Catalogue (`prisma/seeds/dev-seed.mjs`)

Reuses `RETAIL_D051_FIXTURE_IDS` (`d0510000-0000-4000-8000-...`) with real `scrypt` password hashes (`N=16384, r=8, p=1, keylen=64`) and `mfaStatus: 'NOT_ENROLLED'` so developers can test real `CustomerAuthService` and `PlatformAuthService` login + TOTP MFA enrollment:

- **Tenant 1 (`RETAIL_LK_DEMO` — Lanka Retail Mart Pvt Ltd):** `Plan` + `PlanVersion` (`D-040` `priceAmount: NULL`, `trialDays: 7`, `{}` limits), `Subscription`, `3` `OrganizationUnit`s (`Head Office`, `Colombo Flagship Store`, `Kandy Regional Store`), `2` `Team`s (`POS Sales Team`, `Fresh Produce Team`), `4` `User`s (`SUPER_ADMIN`, `ADMIN`, `TEAM_LEADER`, `MEMBER`), `RoleAssignmentScope`, `TeamLeaderAssignment`, `TeamMembership`.
- **M02 Data Integration (Tenant 1):** `DataSource` (`Colombo POS Daily CSV`), `DataSourceAccessGrant`, `PhysicalField` (`net_sales_lkr`), `SemanticVariable` (`DAILY_NET_SALES`), `FieldMapping`, `IngestionRun`, `DataQualityRule`.
- **M03 KPI Engine (Tenant 1):** `KPIDefinition` (`POS_DAILY_REV`), `KPIDefinitionVersion`, `KPIFormulaVariable`, `KPIAssignment`, `KPITarget`, `KPIObservation`, `KPIStatus` (`CRITICAL`), `KPIBreach`.
- **M04 Alerts & Reporting (Tenant 1):** `RootCauseCategory`, `Alert` (`ACKNOWLEDGED`), `AlertEscalation`, `FollowUpRecord` (`IN_PROGRESS`), `Notification`, `ExportJob` (`CSV`, `COMPLETED`).
- **M05 Platform Operations & Advisory AI:** `PlatformOperator` (`platform.superadmin@nuweraa.local`, `PLATFORM_SUPER_ADMIN`, `PLATFORM` scope), `OperationalIncident`, `AnomalyDetectionResult` (`ROLLING_MEDIAN_MAD`), `AIInsight` (`ANOMALY_EXPLANATION`, strictly advisory per `D-049`).
- **Tenant 2 (`GROCERY_KANDY_DEV` — Kandy Fresh Grocers Pvt Ltd):** Isolated `Tenant`, `Organization`, `Subscription`, `OrganizationUnit`, `Team`, `User` (`ADMIN`), `RoleAssignment`, `RoleAssignmentScope` for cross-tenant negative testing.

---

## 3. PostgreSQL 16.6 → 18 Standardization Plan (Non-Destructive)

Current local `nuweraa-postgres-dev` runs `postgres:16.6` (`nuweraa_nuweraa_postgres_data`, `nuweraa_dev` = `12 MB`), whereas `docker-compose.yml` targets `postgres:18` (`nuweraa_postgres18_data`).

1. **Pre-Upgrade Backup (Verified):**
   ```powershell
   docker exec nuweraa-postgres-dev pg_dump -U nuweraa_app -d nuweraa_dev -f /tmp/nuweraa_dev_full.sql
   ```
2. **Safe Cutover (Requires Explicit Approval Before Stopping PG 16):**
   - Stop `nuweraa-postgres-dev` (`docker stop nuweraa-postgres-dev`) — **do not** remove `nuweraa_nuweraa_postgres_data`.
   - Start PostgreSQL 18 on `127.0.0.1:54329` using `docker-compose.yml` (`nuweraa_postgres18_data`), deploy migrations via `npx prisma migrate deploy --config prisma7.config.ts`, and re-run `node prisma/seeds/dev-seed.mjs`.
3. **Rollback:** Stop the PG 18 container and `docker start nuweraa-postgres-dev` to restore PG 16.6 immediately with `nuweraa_nuweraa_postgres_data` intact.

---

## 4. Windows `verify-migration-policy.mjs` Line-Ending Finding

- `scripts/verify-migration-policy.mjs` hashes raw working-tree bytes against raw Git blob bytes (`git show origin/main:...`), assuming LF line endings (as on CI `ubuntu-latest`).
- On Windows with `core.autocrlf=true`, `git` checks out `prisma/migrations/**/migration.sql` with CRLF, causing a local SHA-256 mismatch even with a clean working tree.
- **Resolution:** Do not modify historical migrations or weaken `verify-migration-policy.mjs`. Enforce LF checkout for `*.sql` via `.gitattributes` in a reviewed PR or run `git config core.autocrlf input` locally.

---

## 5. Security, Lifecycle & Performance Findings

- **Database Security:**
  - `nuweraa_app` in Docker dev currently has `SUPERUSER`, `CREATEROLE`, `CREATEDB`, `BYPASSRLS`, and `SSL=off` because Docker's `postgres` image creates `POSTGRES_USER` as bootstrap superuser.
  - **Recommendation:** Before staging/production (`D-050`), separate a `nuweraa_migrator` schema owner from a least-privilege `nuweraa_runtime` role (`NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`, `SELECT/INSERT/UPDATE/DELETE` only—no `TRUNCATE`/`TRIGGER`), enable TLS (`ssl=on`), and keep `AuditEvent` append-only triggers (`SQLSTATE 55000`, verified in `tests/database/identity-security-and-isolation.test.mjs`).
- **Data Lifecycle & Retention Gaps:**
  - All 181 FKs use `onDelete: Restrict`; `DEACTIVATED` is terminal (`D-042`); permanent tenant deletion (`D-035`) remains disabled.
  - **Pending Business Rules:** Automated expiry/cleanup policies for expired `CustomerAuthSession`/`PlatformAuthSession`, expired `CustomerInvitation`/`PlatformInvitation`, `RecoveryCase`/`RecoveryAction`, `ExportJob` downloads, `OperationalIncident` retention, and `AuditEvent` archival windows require explicit Product Owner / `D-035` approval.
- **Performance & Index Coverage:**
  - `EXPLAIN` on disposable PostgreSQL 18 confirms index usage for `User(organizationId, email)`, `CustomerAuthSession(sessionTokenHash)`, and `AuditEvent(tenantId, occurredAt)`.
  - High-growth tables (`AuditEvent`, `KPIObservation`, `Notification`, `IngestionRun`) should be monitored with `log_min_duration_statement` in staging and evaluated for composite `(tenantId, occurredAt DESC)` / `(assignmentId, periodStart DESC)` indexes via reviewed M01 migrations if query volume warrants.

---

## 6. Release-Gate Checklist (`Phase 2 — Database Foundation`)

Per `docs/project-control/RELEASE_GATE_EVIDENCE.json`, `database-foundation` remains `OPEN` until formal PR promotion:

- [x] 81 models, 29 enums, 16 `CHECK`s, 181 `Restrict` FKs, 13 triggers, 2 forward-only migrations verified on disposable PG 18.7 (`node scripts/disposable-db-runner.mjs`).
- [x] Zero schema drift verified (`prisma migrate diff --exit-code`).
- [x] Local `nuweraa_dev` deployed, seeded idempotently across M01–M05, and verified with live `@nuweraa/api` auth separation.
- [ ] Formal `RELEASE_GATE_EVIDENCE.json` promotion PR merged after CI `disposable-postgres-isolation` + `disposable-postgres-auth-integration` workflow run IDs are recorded.
