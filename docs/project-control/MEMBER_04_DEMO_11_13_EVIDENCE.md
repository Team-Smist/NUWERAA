# Member 04 — Demos 11, 12 & 13 Evidence and Disposable DB Inspection Guide

**Issue:** `#28` (`[Member 04][P1] Deliver database-backed Alerts, Follow-up, Audit, Notifications & Exports`)  
**Pull Request:** `#77` (`feat/member-04-alert-api-foundation`)  
**Owned Demos:** Demo 11 (Alert Creation & Acknowledgement), Demo 12 (Follow-up & Mandatory Resolution), Demo 13 (Reports & Audit Evidence)

---

## 1. Reproducible Disposable PostgreSQL Inspection (`nuweraa_migration_test`)

> Never target the preserved local `nuweraa` database or expose passwords, TOTP secrets, or session tokens.

### Start & Migrate Disposable DB
```powershell
node scripts/disposable-db-runner.mjs
```

### Safe Read-Only SQL Inspection Queries (Zero Secrets)
Run against `postgresql://postgres@127.0.0.1:54330/nuweraa_migration_test` in `pgAdmin` or `psql`:

```sql
-- 1. Canonical table count (expected: 81 models + _prisma_migrations = 82)
SELECT count(*) AS table_count
FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE';

-- 2. Tenants & Organizations
SELECT t.id AS tenant_id, t."tenantCode", t."lifecycleState", o.id AS org_id, o.name, o.timezone
FROM "Tenant" t
JOIN "Organization" o ON o."tenantId" = t.id
ORDER BY t."createdAt" DESC;

-- 3. Customer Users (non-secret columns only)
SELECT id, "organizationId", "displayName", email, "accountStatus", "mfaStatus", "createdAt"
FROM "User"
ORDER BY "createdAt" DESC;

-- 4. KPI Breaches -> Alerts -> Follow-Ups -> Root Causes
SELECT a.id AS alert_id,
       a."lifecycleState",
       a."escalationLevel",
       a."followUpRequired",
       b."breachType",
       b."detectedAt",
       f.status AS follow_up_status,
       f.summary AS follow_up_summary,
       rc.note AS root_cause_note,
       a."acknowledgedAt",
       a."resolvedAt",
       a."resolutionReason"
FROM "Alert" a
JOIN "KPIBreach" b ON b.id = a."kpiBreachId"
LEFT JOIN "FollowUpRecord" f ON f."alertId" = a.id
LEFT JOIN "RootCauseRecord" rc ON rc."alertId" = a.id
ORDER BY a."createdAt" DESC;

-- 5. Escalations & In-App Notifications
SELECT ae."alertId", ae."escalationLevel", ae."escalatedAt", ae.reason,
       n."notificationType", n.title, n."readAt"
FROM "AlertEscalation" ae
LEFT JOIN "Notification" n ON n."recipientUserId" = ae."recipientUserId"
ORDER BY ae."escalatedAt" DESC;

-- 6. Append-Only AuditEvent Trail
SELECT id, "actorDomain", action, "resourceType", "resourceId", outcome, reason, "occurredAt"
FROM "AuditEvent"
ORDER BY "occurredAt" DESC
LIMIT 25;

-- 7. Export Jobs (15-minute expiry & row count)
SELECT id, "organizationId", format, status, "requestedRowLimit", "actualRowCount", "createdAt", "expiresAt"
FROM "ExportJob"
ORDER BY "createdAt" DESC;
```

---

## 2. Demo 11–13 Verification Workflows

### Demo 11 — Alert Creation & Acknowledgement
1. `KpiEvaluationLifecycleService.evaluateAssignment(...)` creates an immutable `KPIBreach` and idempotently invokes `AlertsService.createAlertFromBreach(...)` inside the same Prisma `$transaction`, creating `Alert` (`OPEN`, `escalationLevel: 0`, `followUpRequired: true`), `AuditEvent` (`SYSTEM` / `ALERT_CREATED`), and Level-0 `AlertEscalation` + `Notification`.
2. Authenticated customer actors query `GET /api/v1/customer/alerts` (server-derived Role + Scope + Permission).
3. `POST /api/v1/customer/alerts/:alertId/acknowledge` transitions `OPEN -> ACKNOWLEDGED` with optimistic concurrency (`updateMany` on `lifecycleState`) and transactional `AuditEvent` (`ALERT_ACKNOWLEDGED`).

### Demo 12 — Follow-Up & Mandatory Resolution
1. `GET /api/v1/customer/alerts/root-cause-categories` returns organization-scoped active categories (or seeded defaults).
2. `PUT /api/v1/customer/alerts/:alertId/root-cause` persists `RootCauseRecord` and `AuditEvent` (`ALERT_ROOT_CAUSE_UPDATED`).
3. `PUT /api/v1/customer/alerts/:alertId/follow-up` supports `NOT_STARTED`, `IN_PROGRESS`, `BLOCKED`, `COMPLETED` with `AuditEvent` (`ALERT_FOLLOW_UP_UPDATED`).
4. `POST /api/v1/customer/alerts/:alertId/resolve` rejects incomplete follow-ups with `422 FOLLOW_UP_INCOMPLETE` (and writes `ALERT_RESOLUTION_DENIED`), denies `MEMBER` resolution (`403 SCOPE_DENIED`), and resolves only after `COMPLETED` follow-up + non-empty `resolutionReason`.
5. `AlertEscalationService.evaluatePendingEscalations(now)` enforces UTC 60-minute (Admin) and +4-hour/300-minute (Super Admin) escalations idempotently, and `deliverEmailWithRetry` caps email retries at initial + 3 retries.

### Demo 13 — Reports & Audit Evidence
1. `GET /api/v1/customer/alerts?state=&breachType=&page=&pageSize=` provides tenant- and scope-filtered pagination.
2. `GET /api/v1/customer/alerts/:alertId/audit` returns tenant/organization-scoped append-only `AuditEvent` history for in-scope alerts.
3. `POST /api/v1/customer/alerts/exports` enforces `D-033` `SUSPENDED` tenant denial (`403 TENANT_SUSPENDED`), CSV formula-injection escaping, the 10,000-row `SYNC`/`ASYNC` boundary, and 15-minute `ExportJob` expiry.

---

## 3. Verification Commands

```powershell
npm run typecheck
npm run build
npm test
node scripts/verify-security-policy.mjs
node scripts/disposable-db-runner.mjs
$env:NUWERAA_TEST_DATABASE_URL="postgresql://postgres@127.0.0.1:54330/nuweraa_migration_test"
npm run test --workspace @nuweraa/api -- alerts.disposable-db.spec.ts
```

> **Media Note:** MP4 recordings (`ffmpeg`) and interactive Chrome DevTools screenshots (`DevToolsActivePort`) were not captured on this host because those tools were unavailable locally. All backend, security, disposable PostgreSQL, and live Vite-proxy HTTP E2E workflows were executed and verified.
