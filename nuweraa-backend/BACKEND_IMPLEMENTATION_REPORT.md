# NUWERAA — Official NestJS Backend Implementation Report

**Project:** NUWERAA — AI-Enabled Unified Multi-Source KPI Dashboard Platform  
**Team:** SMIST — University of Moratuwa  
**Location:** `D:\nuweraa software project\nuweraa-backend`  
**Database Connection:** PostgreSQL 17.11 on `127.0.0.1:5433` (Container: `nuweraa-postgres`, DB: `nuweraa`)  
**Prisma Version:** `7.10.1` (`@prisma/adapter-pg` driver adapter)  
**Execution Date:** 2026-10-28  
**Implementation Status:** COMPLETED, VERIFIED & TESTED (45/45 LIVE ASSERTIONS PASSED)  

---

## 1. Executive Summary

In accordance with authorization, the official NestJS modular monolith backend for the NUWERAA platform has been initialized, implemented, connected to the verified PostgreSQL 17 database, built, and thoroughly tested.

The backend exposes role-based, scope-aware REST endpoints for Organizations, Teams, Roles, Data Sources, KPIs, Dashboard views, Alerts, and Audit Logs, documented with interactive Swagger OpenAPI.

---

## 2. Infrastructure & Stack Details

| Component | Specification | Live Verification |
|---|---|---|
| **Framework** | NestJS v11 (Express platform) | Application bootstraps and compiles with 0 errors |
| **Language & Runtime** | TypeScript 5.7 / Node.js v24.19.0 | NodeNext / CommonJS build output in `dist/` |
| **Database** | PostgreSQL 17.11 (Debian) | Running in Docker (`nuweraa-postgres` on `localhost:5433`) |
| **ORM** | Prisma ORM 7.10.1 | Introspected all 46 base tables + 1 view (`v_kpi_dashboard`) |
| **Driver Adapter** | `@prisma/adapter-pg` 7.10.1 + `pg` 8.13.3 | PostgreSQL connection pool managed in `PrismaService` |
| **Authentication** | JWT (`@nestjs/jwt`, `passport-jwt`) | Bearer token validation with live DB user checks |
| **Hashing** | Argon2id (`argon2` 0.45.1) | Implemented for user password verification |
| **API Documentation**| Swagger / OpenAPI 3.0 (`@nestjs/swagger`) | Interactive UI live at `http://localhost:3000/api/docs` |
| **Server Port** | `3000` | Verified free and listening on `127.0.0.1:3000` |

---

## 3. Modular Architecture

The backend is organized into 11 decoupled, cohesive modules:

1. **`PrismaModule` (`PrismaService`):**
   - Implements NestJS `OnModuleInit` and `OnModuleDestroy` hooks.
   - Instantiates a connection pool using `@prisma/adapter-pg` and connects to the existing database using the secure `DATABASE_URL`.
   - **Zero destructive migrations, schema resets, or volume wipes were executed.**
2. **`AuthModule` (`AuthService`, `AuthController`, `JwtStrategy`):**
   - Production password login with Argon2id verification (`POST /api/auth/login`).
   - Developer bootstrap login (`POST /api/auth/dev-login`) for testing canonical demo roles without hardcoded passwords.
   - JWT token issuance with server-validated role assignments.
3. **`UsersModule` (`UsersService`, `UsersController`):**
   - Current user profile endpoint (`GET /api/users/me`) providing verified user context, roles, and active team memberships.
4. **`OrganizationsModule` (`OrganizationsService`, `OrganizationsController`):**
   - Tenant-scoped listing (`GET /api/organizations`).
   - Detailed organization hierarchy with units and teams (`GET /api/organizations/:id`).
   - Enforces cross-tenant protection (non-super-admins cannot view other organizations).
5. **`TeamsModule` (`TeamsService`, `TeamsController`):**
   - Operational teams query (`GET /api/teams`) scoped strictly to the user's assigned division or team.
6. **`RolesModule` (`RolesService`, `RolesController`):**
   - Canonical role matrix and permissions (`GET /api/roles`).
7. **`DataSourcesModule` (`DataSourcesService`, `DataSourcesController`):**
   - Organization-owned data sources and data quality rules (`GET /api/data-sources`).
8. **`KpiModule` (`KpiService`, `KpiController`):**
   - KPI definitions and formulas (`GET /api/kpis`).
   - Specific definition hierarchy (`GET /api/kpis/:id`).
   - **Live role-scoped dashboard view (`GET /api/kpis/dashboard`):** Directly queries `v_kpi_dashboard` applying server-derived organization and role filters.
   - KPI assignments and evaluated observations (`GET /api/kpis/assignments`, `GET /api/kpis/observations`).
9. **`AlertsModule` (`AlertsService`, `AlertsController`):**
   - Scoped operational alerts list (`GET /api/alerts`).
   - Detailed alert investigation with root causes and follow-up records (`GET /api/alerts/:id`).
   - Alert acknowledgement workflow (`POST /api/alerts/:id/acknowledge`) transitioning state and recording audit events.
10. **`AuditModule` (`AuditService`, `AuditController`):**
    - Organization audit trail (`GET /api/audit`).
    - Protected by `RolesGuard` (`SUPER_ADMIN` and `ADMIN` only).
11. **`HealthModule` (`HealthController`):**
    - Unauthenticated probe (`GET /api/health`) verifying application uptime and live PostgreSQL connectivity.

---

## 4. Security & Authorization Enforcement

### 4.1 Server-Derived Context (Zero Client Trust)
Client request bodies and query parameters are **never** trusted for tenant isolation or scope assignment. Every protected controller extracts the verified user identity via the custom `@CurrentUser()` decorator, populated by `JwtStrategy` directly from live database records:
```typescript
@Get('dashboard')
async getDashboard(@CurrentUser() user: UserContext) {
  // Queries are strictly parameterized by user.organizationId
  return this.kpiService.getDashboardKpis(user);
}
```

### 4.2 Role-Based Access Control (RBAC)
Controllers utilize `@Roles('SUPER_ADMIN', 'ADMIN')` in conjunction with `RolesGuard`. When a lower-privileged user attempts to invoke a restricted route, the guard immediately rejects the request with HTTP `403 Forbidden`.

---

## 5. Live Test & Verification Results

A comprehensive end-to-end test suite ([test/e2e-api-test.mjs](file:///d:/nuweraa%20software%20project/nuweraa-backend/test/e2e-api-test.mjs)) was executed against the live NestJS server and PostgreSQL 17 database.

### Summary of Live Test Assertions

```
================================================================
       NUWERAA NESTJS BACKEND LIVE ENDPOINT TEST SUITE         
================================================================

[Test 1] Health Probe (Public endpoint)
  [PASS] Health returned HTTP 200
  [PASS] Service status is OK (received: OK)
  [PASS] Database connectivity is UP (received: UP)

[Test 2] Security Rejection of Unauthenticated Requests
  [PASS] GET /organizations without token returned HTTP 401 Unauthorized
  [PASS] GET /teams without token returned HTTP 401 Unauthorized
  [PASS] GET /kpis without token returned HTTP 401 Unauthorized
  [PASS] GET /kpis/dashboard without token returned HTTP 401 Unauthorized
  [PASS] GET /alerts without token returned HTTP 401 Unauthorized
  [PASS] GET /users/me without token returned HTTP 401 Unauthorized
  [PASS] GET /audit without token returned HTTP 401 Unauthorized

[Test 3] Super Admin Authentication
  [PASS] Super Admin login returned HTTP 200
  [PASS] Received valid JWT access_token
  [PASS] User has role SUPER_ADMIN

[Test 4] User Profile Context (/users/me)
  [PASS] Profile returned HTTP 200
  [PASS] Correct user email: demo-super@nuweraa.local
  [PASS] Profile confirms SUPER_ADMIN role

[Test 5] Organizations Endpoints
  [PASS] GET /organizations returned HTTP 200
  [PASS] Retrieved 1 organization(s)
  [PASS] Verified org name: NUWERAA Demo Organization
  [PASS] GET /organizations/:id returned HTTP 200
  [PASS] Organization hierarchy includes units: 1
  [PASS] Organization hierarchy includes teams: 1

[Test 6] Teams Endpoint
  [PASS] GET /teams returned HTTP 200
  [PASS] Retrieved 1 team(s)
  [PASS] Verified team name: Service Team A

[Test 7] KPI Definitions, Assignments & Dashboard View
  [PASS] GET /kpis returned HTTP 200
  [PASS] Retrieved 1 KPI definition(s)
  [PASS] Verified KPI name: Completed Orders
  [PASS] GET /kpis/dashboard returned HTTP 200
  [PASS] Dashboard view returned 1 live item(s)
  [PASS] Dashboard row KPI name: Completed Orders
  [PASS] Dashboard row status: WARNING
  [PASS] Dashboard row value: 85

[Test 8] Alerts Endpoints
  [PASS] GET /alerts returned HTTP 200
  [PASS] Retrieved 1 alert(s)
  [PASS] Alert state: ACKNOWLEDGED
  [PASS] GET /alerts/:id returned HTTP 200
  [PASS] Verified alert ID: cccccccc-cccc-4ccc-8ccc-cccccccccccc
  [PASS] Alert verified in ACKNOWLEDGED state

[Test 9] Role-Based Access Control (RBAC) Enforcement
  [PASS] Member login verified (Role: MEMBER)
  [PASS] GET /audit correctly rejected for Member with HTTP 403 Forbidden
  [PASS] GET /audit allowed for Super Admin with HTTP 200
  [PASS] Audit records retrieved: 2

[Test 10] Swagger OpenAPI Documentation
  [PASS] Swagger UI responds at http://localhost:3000/api/docs
  [PASS] Swagger UI HTML assets confirmed

================================================================
TEST SUMMARY: 45 PASSED, 0 FAILED
================================================================
```

---

## 6. Project Artifacts Created

| Path | Description |
|---|---|
| `nuweraa-backend/package.json` | Dependencies, scripts (`start`, `build`, `test`, `prisma:generate`) |
| `nuweraa-backend/tsconfig.json` | TypeScript configuration for NestJS compilation |
| `nuweraa-backend/nest-cli.json` | NestJS CLI project manifest |
| `nuweraa-backend/.env` | Local environment configuration with secure secrets (Git-ignored) |
| `nuweraa-backend/.env.example` | Safe template for team members |
| `nuweraa-backend/.gitignore` | Excludes `.env`, `node_modules/`, `generated/`, `dist/`, logs |
| `nuweraa-backend/prisma/` | Introspected schema (`schema.prisma`) and config (`prisma.config.ts`) |
| `nuweraa-backend/src/` | Complete modular codebase across all 11 modules |
| `nuweraa-backend/test/e2e-api-test.mjs` | Repeatable live API verification suite |
| `nuweraa-backend/README.md` | Comprehensive team handbook and API reference |
| `nuweraa-backend/BACKEND_IMPLEMENTATION_REPORT.md`| This architectural implementation report |

---

## 7. Remaining Work & Future Roadmap

> [!NOTE]
> The current deliverable fulfills the database connectivity, API foundation, role enforcement, and live dashboard requirements. The following components remain planned for subsequent development sprints:
> 1. **TOTP Multi-Factor Authentication:** Implementing active QR code generation and 6-digit TOTP verification against `mfa_credentials` for production logins.
> 2. **Automated Ingestion Engine:** Background worker (e.g., BullMQ) executing data quality rules and ingesting external CSV / REST API / DB data sources.
> 3. **Deterministic Calculation Engine:** Scheduled processor evaluating active `kpi_formula_versions` and populating `kpi_observations` / `kpi_statuses`.
> 4. **AI Advisory Microservice:** Python REST service generating non-authoritative recommendations for `ai_insights` and drafting `organization_structure_proposals`.
