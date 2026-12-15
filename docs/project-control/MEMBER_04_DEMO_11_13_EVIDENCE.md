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
3. `POST /api/v1/customer/alerts/exports` supports `format: "CSV" | "PDF"`, enforces `D-033` `SUSPENDED` tenant denial (`403 TENANT_SUSPENDED`), CSV formula-injection escaping, the 10,000-row `SYNC`/`ASYNC` boundary, and 15-minute `ExportJob` expiry.
4. Generated PDF exports are valid `%PDF-1.4` (`%%EOF`) documents containing scoped alert rows, role, and expiry timestamp.

---

## 3. Genuine Chrome Browser Evidence (`docs/project-control/evidence/member-04/`)

1. `01-login-and-health.png` — Public Customer Sign-In & live `/health/ready` (`All dependencies ready`)
2. `02-authenticated-overview.png` — Authenticated `Customer Super Admin` workspace after TOTP MFA
3. `03-demo11-alerts-inbox-open.png` — Demo 11: Scoped `OPEN` `CRITICAL` alert & unread notification
4. `04-demo11-acknowledged-persisted.png` — Demo 11: `ACKNOWLEDGED` persisted across browser reload (`Resolve` disabled)
5. `05-demo12-followup-rootcause.png` — Demo 12: Mandatory Follow-Up `COMPLETED` & Root Cause `Process delay` saved
6. `06-demo12-resolved-audit.png` — Demo 12: `RESOLVED` + 5-entry Append-Only Audit Trail
7. `07-demo13-exports.png` — Demo 13: Live CSV & PDF export confirmation (`CHROME_CONSOLE_ERRORS: []`)

---

## 4. Verification Commands & Limitations

```powershell
npm run typecheck
npm run build
npm test
node scripts/verify-security-policy.mjs
node scripts/disposable-db-runner.mjs
$env:NUWERAA_TEST_DATABASE_URL="postgresql://postgres@127.0.0.1:54330/nuweraa_migration_test"
npm run test --workspace @nuweraa/api -- alerts.disposable-db.spec.ts
```

> **Media & CI Limitations:**
> - **MP4 Recordings:** `ffmpeg` is not installed on this host, so MP4 video files could not be generated; the 7 genuine Chrome PNG screenshots above and reproducible browser verification scripts are retained instead.
> - **PR `#77` CI `validate`:** All Member 04 checks (`alerts.service.spec.ts`, `alert-escalation.service.spec.ts`, `multi-agent-attestation-gate`, `policy-and-static-checks`, `disposable-postgres-isolation`) pass on PR `#77`. The `validate` job fails only on Member 02's `auth.disposable-db.spec.ts` when `NUWERAA_TEST_DATABASE_URL` is unset, which is fixed by Member 02's open PR `#84` (awaiting `PR-84.json` attestation).
