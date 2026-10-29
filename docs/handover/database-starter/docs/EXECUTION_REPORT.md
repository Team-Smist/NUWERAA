# NUWERAA Database Implementation — Senior Architect Execution Report

**Project:** NUWERAA — AI-Enabled Unified Multi-Source KPI Dashboard Platform  
**Team:** SMIST — University of Moratuwa  
**Target Environment:** Windows 11 / Docker Desktop / PostgreSQL 17 / Prisma ORM 7 / TypeScript / Node.js  
**Execution Date:** 2026-10-28  
**Status:** ALL 13 SUCCESS CRITERIA PASSED  

---

## 1. Executive Summary

The relational database architecture for the NUWERAA KPI Dashboard Platform has been successfully initialized, validated, tested, and integrated with Prisma ORM 7.

The database operates as a **single shared relational database** supporting all four canonical platform roles (`SUPER_ADMIN`, `ADMIN`, `TEAM_LEADER`, `MEMBER`) through scope-based and permission-based data modeling.

---

## 2. Infrastructure & Connection Details

| Property | Value | Notes |
|---|---|---|
| **PostgreSQL Version** | `17.11` (Debian 17.11-1.pgdg13+2) | Running inside Docker container `nuweraa-postgres` |
| **Container Engine** | Docker Desktop 29.6.1 / Compose v5.2.0 | WSL2 Linux kernel backend |
| **Database Name** | `nuweraa` | Configured in `docker-compose.yml` |
| **Database User** | `nuweraa` | Configured in `docker-compose.yml` |
| **Host & Port** | `localhost:5433` (mapped to `5432`) | Port 5433 confirmed conflict-free |
| **Credentials** | Generated cryptographically secure random password | Stored in `.env` (excluded by `.gitignore`) |
| **Prisma ORM** | `7.10.1` (Pinned stable Prisma 7) | Introspected and client generated |
| **Driver Adapter** | `@prisma/adapter-pg` `7.10.1` + `pg` `8.13.3` | Native Node-pg pool adapter |

---

## 3. Database Schema Verification

### 3.1 Table & Constraint Counts
- **Total Public Base Tables:** 46 (Matches architecture specification exactly)
- **Database Views:** 1 (`v_kpi_dashboard`)
- **Database Extensions:** 1 (`pgcrypto`)
- **Primary Keys:** 46 (Every table has a designated PK)
- **Foreign Keys:** 98 (Strict relational integrity between organizations, scopes, sources, KPIs, alerts)
- **Unique Constraints:** 21 (Preventing duplicate roles, emails, scopes, and mapping versions)
- **Check Constraints:** 311 (Domain constraints on statuses, scope types, hierarchies, and freshness)

### 3.2 Verified Entity Groups (46 Base Tables)
1. **Organization Hierarchy (7 tables):**
   `organizations`, `organization_units`, `teams`, `users`, `team_memberships`, `team_leader_assignments`, `transfer_requests`
2. **Security & Authentication (7 tables):**
   `roles`, `permissions`, `role_permissions`, `role_assignments`, `invitations`, `mfa_credentials`, `mfa_recovery_codes`
3. **Data Integration & Mapping (9 tables):**
   `connector_policies`, `data_sources`, `data_source_access_grants`, `data_quality_rules`, `source_validation_runs`, `source_validation_results`, `ingestion_runs`, `semantic_variables`, `field_mappings`
4. **Canonical KPI Engine (8 tables):**
   `kpi_definitions`, `kpi_formula_versions`, `kpi_formula_variables`, `kpi_assignments`, `kpi_targets`, `kpi_observations`, `kpi_statuses`, `kpi_breaches`
5. **Alerts & Operations (7 tables):**
   `alerts`, `alert_escalations`, `root_cause_categories`, `root_cause_records`, `follow_up_records`, `notifications`, `audit_events`
6. **Additional Features & Governance (8 tables):**
   `admin_coverage_assignments`, `ai_insights`, `member_contexts`, `evidence`, `team_activities`, `activity_comments`, `report_exports`, `organization_structure_proposals`

---

## 4. Seed Data & Query Verification Results

All synthetic baseline demonstration records were loaded via `sql/02_demo_seed.sql` and verified via `sql/03_verify.sql`, `scripts/verify-db.ps1`, and Prisma:

| Item | Expected | Actual Live Count | Status |
|---|---|---|---|
| Organizations | 1 | 1 (`NUWERAA Demo Organization`) | PASS |
| Canonical Roles | 4 | 4 (`SUPER_ADMIN`, `ADMIN`, `TEAM_LEADER`, `MEMBER`) | PASS |
| Users | 4 | 4 (Super Admin, Admin, Team Leader, Member) | PASS |
| Organization Units | 1 | 1 (`Operations`) | PASS |
| Teams | 1 | 1 (`Service Team A`) | PASS |
| Permissions | 6 | 6 (`KPI_VIEW`, `KPI_CONFIGURE`, `ALERT_ACKNOWLEDGE`, `ALERT_RESOLVE`, `SOURCE_CONFIGURE`, `ORG_GOVERN`) | PASS |
| Role Permissions | 16 | 16 mappings | PASS |
| Role Assignments | 4 | 4 (2 Organization scope, 2 Team scope) | PASS |
| Data Sources | 1 | 1 (`Example CSV Source`, type `CSV`) | PASS |
| Data Quality Rules | 1 | 1 (`COMPLETENESS` rule on `completed_orders`) | PASS |
| Semantic Variables | 1 | 1 (`completed_orders`, type `NUMERIC`) | PASS |
| Field Mappings | 1 | 1 physical-to-semantic mapping | PASS |
| KPI Definitions | 1 | 1 (`Completed Orders`, formula: `SUM(completed_orders)`) | PASS |
| KPI Formula Versions | 1 | 1 (v1 approved by Super Admin) | PASS |
| KPI Assignments | 1 | 1 (`TEAM` scope, Team A) | PASS |
| KPI Targets | 1 | 1 (Target: `100`, Warning: `90`, Critical: `75`, `HIGHER_BETTER`) | PASS |
| KPI Observations | 1 | 1 (Period: `2026-10`, Value: `85`, Freshness: `FRESH`) | PASS |
| KPI Statuses | 1 | 1 (Period: `2026-10`, Status: `WARNING`) | PASS |
| KPI Breaches | 1 | 1 (Type: `BELOW_WARNING`) | PASS |
| Alerts | 1 | 1 (Lifecycle: `OPEN`, Level: `0`) | PASS |
| Notifications | 1 | 1 (`KPI_WARNING` to Team Leader) | PASS |
| Audit Events | 1 | 1 (`DEMO_SEED` action recorded) | PASS |
| Unsafe Demo Accounts | 0 | 0 (No active passwords or verified MFA in seed) | PASS |

### 4.1 KPI Lifecycle Integrity Test
The following full chain join query was executed against PostgreSQL:
```sql
SELECT kd.name AS kpi_def, ka.scope_type, kt.target, kt.warning_threshold, 
       kt.critical_threshold, ko.period, ko.value, ks.status, 
       kb.breach_type, a.lifecycle_state AS alert_state 
FROM kpi_definitions kd 
JOIN kpi_assignments ka ON ka.kpi_definition_id = kd.id 
JOIN kpi_targets kt ON kt.assignment_id = ka.id 
JOIN kpi_observations ko ON ko.assignment_id = ka.id 
JOIN kpi_statuses ks ON ks.assignment_id = ka.id AND ks.observation_id = ko.id 
JOIN kpi_breaches kb ON kb.observation_id = ko.id 
JOIN alerts a ON a.kpi_breach_id = kb.id;
```
**Result:** Successfully returned 1 row linking definition -> assignment -> target -> observation -> status -> breach -> alert.

### 4.2 Foreign Key Enforcement Test
An invalid insertion referencing a non-existent UUID `00000000-0000-0000-0000-000000000000` was executed inside a rolled-back transaction:
```sql
BEGIN; 
INSERT INTO team_memberships(team_id, member_id) 
VALUES ('00000000-0000-0000-0000-000000000000', '44444444-4444-4444-8444-444444444444'); 
ROLLBACK;
```
**Result:** PostgreSQL threw `ERROR: insert or update on table "team_memberships" violates foreign key constraint "team_memberships_team_id_fkey"`. Rolled back cleanly.

### 4.3 View Verification (`v_kpi_dashboard`)
```sql
SELECT * FROM v_kpi_dashboard;
```
**Result:** Returned the joined KPI assignment, status (`WARNING`), value (`85.000000`), freshness (`FRESH`), and calculated timestamp.

---

## 5. Prisma ORM 7 Integration

### 5.1 Version Selection & Pinned Packages
The npm `latest` tag currently resolves to Prisma 8 RC (`8.0.0-rc.28`). To maintain architectural stability and avoid experimental breaking changes, dependencies were strictly pinned to Prisma 7:
- `prisma`: `7.10.1`
- `@prisma/client`: `7.10.1`
- `@prisma/adapter-pg`: `7.10.1`
- `pg`: `^8.13.3`
- `tsx`: `^4.19.3`
- `typescript`: `^5.7.3`

### 5.2 Introspection & Client Generation
- `npx prisma db pull`: Introspected all 46 models into `prisma/schema.prisma` in 2.34s.
- `npx prisma generate`: Generated TypeScript Prisma Client v7.10.1 into `generated/prisma` in 698ms.

### 5.3 Live TypeScript Smoke Test (`npm run test:prisma`)
A live test script ([src/smoke-test.ts](file:///d:/nuweraa%20software%20project/NUWERAA_Database_Starter/src/smoke-test.ts)) executed live queries against PostgreSQL 17:
```
=== NUWERAA Prisma Live Smoke Test ===
[PASS] Organizations retrieved: 1
  - Org ID: 11111111-1111-4111-8111-111111111111, Name: NUWERAA Demo Organization, Status: ACTIVE
[PASS] Canonical Roles retrieved: 4
  - Role: ADMIN (55555555-5555-4555-8555-555555555552)
  - Role: MEMBER (55555555-5555-4555-8555-555555555554)
  - Role: SUPER_ADMIN (55555555-5555-4555-8555-555555555551)
  - Role: TEAM_LEADER (55555555-5555-4555-8555-555555555553)
[PASS] All 4 canonical roles present: true
[PASS] KPI Definitions retrieved: 1
  - KPI: Completed Orders, Formula: SUM(completed_orders), Aggregation: SUM
[PASS] KPI Assignments retrieved: 1
  - Assignment ID: 99999999-9999-4999-8999-999999999999, Scope: TEAM, Status: ACTIVE
[PASS] KPI Observations retrieved: 1
  - Observation ID: aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa, Period: 2026-10, Value: 85, Freshness: FRESH
[PASS] KPI Statuses retrieved: 1
  - Status ID: 1dfc4e80-8995-40c9-a877-0a21476ae90f, Period: 2026-10, Status: WARNING
[PASS] Alerts retrieved: 1
  - Alert ID: cccccccc-cccc-4ccc-8ccc-cccccccccccc, Lifecycle: OPEN, Level: 0
[PASS] Dashboard view rows retrieved: 1
  - KPI: Completed Orders, Scope: TEAM, Status: WARNING, Value: 85, Freshness: FRESH

=== ALL PRISMA LIVE QUERIES COMPLETED SUCCESSFULLY ===
```

---

## 6. Files Created and Modified

| File | Status | Description |
|---|---|---|
| `.env` | Created | Local environment variables (`POSTGRES_PASSWORD`, `DATABASE_URL`); Git-ignored |
| `.gitignore` | Modified | Excluded `.env`, `node_modules/`, `generated/`, `dist/`, `backups/`, `*.log`, `*.dump` |
| `package.json` | Created | npm configuration with pinned Prisma 7.10.1 packages and test scripts |
| `tsconfig.json` | Created | TypeScript configuration with NodeNext module resolution |
| `prisma/schema.prisma` | Modified | Updated via `prisma db pull` containing 46 introspected models |
| `src/smoke-test.ts` | Created | Real TypeScript live query smoke test |
| `src/nestjs/prisma.service.ts` | Created | NestJS Prisma service template with `@prisma/adapter-pg` pool lifecycle |
| `src/nestjs/kpi-dashboard.service.ts` | Created | Scoped role-based authorization KPI dashboard service for NestJS |
| `scripts/verify-db.ps1` | Created | Repeatable PowerShell database verification suite |
| `backups/nuweraa_demo_backup.sql` | Created | SQL dump backup of the verified database (200 KB); Git-ignored |
| `docs/EXECUTION_REPORT.md` | Created | This architectural verification report |
| `docs/NEXT_STEPS.md` | Created | Roadmap for backend NestJS integration, security, and ingestion |

---

## 7. Problems Encountered & Resolutions

1. **Docker Daemon Inactive:** Docker Desktop was installed on the machine but not active.  
   *Resolution:* Executed `Start-Process "C:\Program Files\Docker\Docker\Docker Desktop.exe"` and confirmed the daemon established connectivity on WSL2.
2. **Docker Image Layer TLS Timeout:** Initial layer download for `postgres:17` encountered an intermittent network TLS handshake timeout.  
   *Resolution:* Retried `docker pull postgres:17`. Docker resumed from cached layers and pulled the image cleanly.
3. **npm `latest` Tag Pointing to Prisma 8 RC:** Running unversioned install would have fetched unstable Prisma 8 RC (`8.0.0-rc.28`).  
   *Resolution:* Explicitly pinned all Prisma packages to `7.10.1` in `package.json`.
4. **PowerShell Native Stderr Handling in Verification Script:** When checking foreign key violations, PowerShell treated docker stderr as a fatal exception due to `$ErrorActionPreference = "Stop"`.  
   *Resolution:* Scoped error handling in `scripts/verify-db.ps1` to intercept and assert the foreign key error message properly.

---

## 8. Explicit Limitations & Boundaries

> [!WARNING]
> This is a **development and demo database implementation**.
> 1. **No Automatic RBAC Enforcement:** The database contains roles, permissions, and role assignments, but SQL alone does not enforce API authorization. The NestJS backend must inspect JWT tokens and apply role/scope filters.
> 2. **No Row Level Security (RLS) Activated:** RLS is not currently enabled on PostgreSQL tables. All scope isolation relies on application-level queries (see `src/nestjs/kpi-dashboard.service.ts`).
> 3. **No Active MFA Verification:** Seed users have `NOT_ENROLLED` MFA status. MFA TOTP secrets and recovery code validation must be handled by backend authentication endpoints.
> 4. **Synthetic Data:** The demo KPI, observation, status, and alert records are synthetic test fixtures. No automated calculation or ingestion engine has executed against external APIs.
> 5. **Direct DB Access Restriction:** Frontend applications must **never** connect directly to PostgreSQL or receive database credentials.
