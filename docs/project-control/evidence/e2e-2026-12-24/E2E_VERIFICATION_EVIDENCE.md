# NUWERAA — Integrated Browser & Demo 15 E2E Verification Evidence

**Date:** `2026-12-24`  
**Verified `main` Commit:** `74b6bd3` (PR `#124`)  
**Environment:** Local NestJS API (`127.0.0.1:3000`), Customer Web (`127.0.0.1:5173`), Control Console (`127.0.0.1:5174`), Disposable PostgreSQL 18.7 (`127.0.0.1:54332`, `nuweraa_migration_test` seeded with `D-051` Retail & Supermarket fixture), Headless Chrome (`playwright-core` + `chrome.exe`).

---

## 1. Genuine Headless Chrome Browser E2E Verification
- **Zero uncaught `pageerror` exceptions** and **zero HTTP 5xx responses** observed across both `control-console` and `customer-web`.
- **Archived Screenshots (`docs/project-control/evidence/e2e-2026-12-24/`):**
  1. `01-control-console-auth-and-health.png` — Control Console `/health/live` & `/health/ready` (`All dependencies ready`) + PlatformOperator sign-in shell (Demo 01, Demo 03).
  2. `02-control-console-authenticated-overview.png` — Platform Super Admin TOTP MFA verified + Control Console workspace overview (Demo 03, Demo 14).
  3. `03-demo04-tenant-onboarded.png` — Tenant `NEGOMBO_UI_862281` (`Negombo Fresh Mart Pvt Ltd`) provisioned via Control Console UI with `DISPATCHED_DEV_OUTBOX` (Demo 04).
  4. `04-customer-web-auth-and-health.png` — Customer Web `/health/live` & `/health/ready` + Customer auth shell (Demo 01, Demo 02).
  5. `05-demo02-customer-authenticated-overview.png` — Customer Super Admin invitation redeemed from `AuthOutbox` + TOTP MFA verified (Demo 02).
  6. `06-demo05-organization-and-invitations.png` — Organization Governance & Customer Invitations panel (Demo 05).
  7. `07-demo06-data-sources-panel.png` — Data Sources & Team Setup panel (Demos 06–08).
  8. `08-demo09-10-kpi-dashboard.png` — Scoped KPI Monitoring & Team Performance dashboard (Demos 09–10).
  9. `09-demo11-13-alerts-workspace.png` — Alerts, Follow-up, Audit Explorer & Exports workspace (Demos 11–13).

---

## 2. Complete Demo 15 Integrated HTTP E2E Verification (`http://127.0.0.1:3000`)
All steps executed against real NestJS API + disposable PostgreSQL 18.7 (`nuweraa_migration_test`):
- **Demo 01:** `GET /api/v1/health/live` (`200`), `GET /api/v1/health/ready` (`200`, `database: up`, `worker: up`, `scheduler: up`), unauthenticated `GET /api/v1/data-sources` (`401` default-deny).
- **Demo 03 & 14:** PlatformOperator bootstrap + TOTP MFA verification (`200`), `GET /api/v1/platform/operations/runtime` (`200`), `GET /api/v1/platform/operations/incidents` (`200`).
- **Demo 04:** `POST /api/v1/platform/tenants` (`201`) provisioned tenant, organization, OU, team, subscription, and `AuthOutbox` token.
- **Demo 02 & 05:** `POST /api/v1/auth/customer/invitations/redeem` (`200`) + TOTP MFA enrollment/verify (`200`).
- **Demo 06:** `POST /api/v1/data-sources` (`201`), `POST /api/v1/data-sources/:id/credentials` (`201`, Windows `path.sep` AES-256-GCM sealing), `POST /api/v1/data-sources/:id/testing` (`201`).
- **Demo 07:** `POST /api/v1/data-sources/:id/uploads` (`201`, valid `D-051` golden CSV `ACCEPTED`; malformed CSV `REJECTED`).
- **Demo 08 & Quality Rules:** `POST /fields/discover` (`201`), `POST /semantic-variables` (`201`), `POST /mappings` + `approve` (`201`), 5-dimension `DataQualityRule` configuration (`COMPLETENESS`, `VALIDITY`, `DUPLICATE`, `FRESHNESS`, `RANGE` via `POST /quality-rules`), `POST /quality-runs` (`PASSED`), `POST /activation-requests` + `review` (`APPROVED` -> `ACTIVE`), `POST /ingest` (`PASSED`, `SemanticVariableValueBatch` persisted).
- **Demo 11–13:** `GET /api/v1/customer/alerts/summary` (`200`), `POST /api/v1/customer/alerts/exports` (`201`), `GET /api/v1/customer/audit-events` (`200`).

---

## 3. Phase 5 Release Assurance Checks Observed (`2026-12-24`)
- `node scripts/verify-migration-policy.mjs` → **PASSED** (`81` models, `29` enums, `5` SQL files).
- `node scripts/verify-security-policy.mjs` → **PASSED** (`145` source files, `11` controllers).
- `node scripts/verify-handover-gate.mjs` → **PASSED**.
- `npm test --workspace @nuweraa/api -- --runInBand --runTestsByPath src/auth/auth.disposable-db.spec.ts` → **PASSED 8/8** on ephemeral PostgreSQL 18.7.
- PostgreSQL 18.7 `pg_dump -Fc` + `pg_restore` into `nuweraa_restore_test` → **PASSED** (`82` public tables restored: `81` canonical models + `_prisma_migrations`).
