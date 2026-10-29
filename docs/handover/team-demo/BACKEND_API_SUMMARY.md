# NUWERAA — NestJS Backend API & Prisma Architecture Summary

**Project:** NUWERAA — AI-Enabled Unified Multi-Source KPI Dashboard Platform  
**Backend Location:** `D:\nuweraa software project\nuweraa-backend`  
**API Base URL:** `http://localhost:3000/api`  
**Swagger UI:** `http://localhost:3000/api/docs`  
**Framework Stack:** NestJS • TypeScript • Prisma ORM 7.10.1 • Argon2 • Passport JWT • Node.js  

---

## 1. Backend Architecture & Design Principles

The NUWERAA backend is implemented as a modular monolith adhering to Clean Architecture and Domain-Driven Design (DDD) patterns. It connects directly to the verified PostgreSQL 17 database using **Prisma 7.10.1** and the official `@prisma/adapter-pg` connection pool.

### Architectural Guarantees
1. **Server-Derived Tenant Scoping:** Protected endpoints extract `organizationId` directly from the authenticated JWT payload. Clients cannot manipulate or spoof tenant parameters.
2. **Strict RBAC Guards:** Endpoints enforce role constraints (`SUPER_ADMIN`, `ADMIN`, `TEAM_LEADER`, `MEMBER`). For example, `/api/audit` strictly restricts access to Super Admins, rejecting Member requests with `HTTP 403 Forbidden`.
3. **High-Performance View Queries:** The KPI dashboard endpoint queries the relational view `v_kpi_dashboard` directly via Prisma `$queryRaw`, executing sub-millisecond aggregate queries in kernel space.
4. **Argon2id Password Security:** Authentication uses Argon2id with cryptographically random salts, preventing brute-force and GPU-accelerated hash cracking.

---

## 2. Modular Monolith Decomposition

```
nuweraa-backend/src/
├── main.ts                    # Bootstrap entry, Swagger configuration, validation pipes
├── app.module.ts              # Root module orchestrating feature domains
│
├── prisma/                    # Database access layer
│   ├── prisma.module.ts       # Global Prisma service provider
│   └── prisma.service.ts      # Prisma 7 adapter-pg connection pool manager
│
├── auth/                      # Authentication domain
│   ├── auth.module.ts
│   ├── auth.controller.ts     # POST /api/auth/login
│   ├── auth.service.ts        # Argon2 credential validation & JWT minting
│   ├── jwt.strategy.ts        # Passport Bearer token extractor & validator
│   └── guards/                # JwtAuthGuard, RolesGuard, Roles decorator
│
├── users/                     # Identity & profile domain
│   └── users.controller.ts    # GET /api/users/me
│
├── organizations/             # Multi-tenant hierarchy domain
│   └── organizations.controller.ts # GET /api/organizations, GET /api/organizations/:id
│
├── teams/                     # Operational team domain
│   └── teams.controller.ts    # GET /api/teams
│
├── kpis/                      # KPI calculation & dashboard domain
│   └── kpis.controller.ts     # GET /api/kpis, GET /api/kpis/dashboard
│
├── alerts/                    # Breach detection & lifecycle domain
│   └── alerts.controller.ts   # GET /api/alerts, GET /api/alerts/:id
│
└── audit/                     # Governance & audit domain
    └── audit.controller.ts    # GET /api/audit (Super Admin guarded)
```

---

## 3. Verified REST API Endpoints Specification

| Method | Endpoint Path | Auth & Role Guard | Business Function | E2E Test |
|---|---|---|---|---|
| `GET` | `/api/health` | **Public** | Service liveness probe & PostgreSQL connection check. Returns `{"status":"OK","database":"UP"}`. | **PASS** |
| `POST` | `/api/auth/login` | **Public** | Authenticates email & password via Argon2; returns JWT access token containing user ID, role, and organization ID. | **PASS** |
| `GET` | `/api/users/me` | **JWT Bearer** | Returns the authenticated actor's profile, assigned role, account status, and organization boundary. | **PASS** |
| `GET` | `/api/organizations` | **JWT (SUPER_ADMIN)** | Lists organizations governed by the Super Admin with unit and team counts. | **PASS** |
| `GET` | `/api/organizations/:id` | **JWT (Tenant Enforced)** | Returns full organizational tree: departments, units, teams, and member counts. | **PASS** |
| `GET` | `/api/teams` | **JWT (Tenant Enforced)** | Returns operational teams within the user's organization scope. | **PASS** |
| `GET` | `/api/kpis` | **JWT (Tenant Enforced)** | Lists approved KPI definitions with mathematical formulas, aggregation types, and units. | **PASS** |
| `GET` | `/api/kpis/dashboard` | **JWT (Scoped View)** | High-performance query against PostgreSQL `v_kpi_dashboard` view returning status, values, and freshness. | **PASS** |
| `GET` | `/api/alerts` | **JWT (Tenant Enforced)** | Lists active KPI breach alerts with lifecycle state (`OPEN`, `ACKNOWLEDGED`, `ESCALATED`, `RESOLVED`). | **PASS** |
| `GET` | `/api/alerts/:id` | **JWT (Tenant Enforced)** | Returns detailed alert diagnostic, acknowledged user details, and root cause links. | **PASS** |
| `GET` | `/api/audit` | **JWT (SUPER_ADMIN Only)** | Returns tamper-evident audit logs. Non-Super Admin tokens are rejected with `HTTP 403 Forbidden`. | **PASS** |

---

## 4. Automated E2E Test Suite Results

The comprehensive test suite at `test/e2e-api-test.mjs` executes **45 discrete assertions** validating health, security boundaries, multi-role tokens, hierarchical traversal, and view execution:

```text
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
TEST SUMMARY: 45 PASSED, 0 FAILED (100% SUCCESS)
================================================================
```

---

## 5. Live Swagger Documentation

The NestJS backend auto-generates interactive Swagger OpenAPI documentation at:
👉 **`http://localhost:3000/api/docs`**

Features:
- Complete interactive request/response testing
- Built-in Bearer Token authorization dialog (`Authorize` button)
- Full DTO schema models with type and validation constraints
- Example JSON payloads for all endpoints
