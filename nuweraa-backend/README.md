# NUWERAA — Official NestJS Backend

**AI-Enabled Unified Multi-Source KPI Dashboard Platform**  
**Team:** SMIST — University of Moratuwa  

---

## 1. Overview

This is the official modular monolith backend for the **NUWERAA** platform. It provides role-based and scope-based REST APIs connecting to the single shared PostgreSQL 17 database through Prisma ORM 7.

### Technology Stack
- **Framework:** NestJS 11 (Express platform)
- **Language & Runtime:** TypeScript / Node.js v24+
- **Database:** PostgreSQL 17 (via Docker container `nuweraa-postgres` on port `5433`)
- **ORM:** Prisma ORM 7.10.1 (`@prisma/adapter-pg` driver adapter)
- **Authentication & Security:** JWT (`@nestjs/jwt`, `passport-jwt`), Argon2id hashing, Role/Scope guards
- **API Documentation:** Swagger / OpenAPI UI at `/api/docs`

---

## 2. Architecture & Modules

The application follows a clean modular monolith architecture:

```
src/
├── app.module.ts             # Root application module orchestrating submodules
├── main.ts                   # Bootstrap entry point, CORS, validation, Swagger
├── common/
│   ├── decorators/           # @CurrentUser(), @Roles()
│   └── guards/               # JwtAuthGuard, RolesGuard
├── prisma/                   # PrismaModule & PrismaService with @prisma/adapter-pg
├── auth/                     # JWT authentication, Argon2 verification, dev-login
├── users/                    # Profile & team membership management
├── organizations/            # Tenant organization & unit hierarchy queries
├── teams/                    # Operational teams filtered by user scope
├── roles/                    # Canonical role matrix (SUPER_ADMIN, ADMIN, etc.)
├── data-sources/             # Configured sources & data quality validation rules
├── kpis/                     # Definitions, assignments, observations & live dashboard view
├── alerts/                   # Alert lifecycles, root causes, follow-ups, and acknowledgement
├── audit/                    # Administrative audit event logs
└── health/                   # Database & application health probes
```

---

## 3. Getting Started (For Team SMIST)

### Prerequisites
1. **Node.js:** v24.x or v22.x LTS installed.
2. **PostgreSQL 17 Database:** Ensure the `nuweraa-postgres` container is running in `NUWERAA_Database_Starter`:
   ```powershell
   cd "D:\nuweraa software project\NUWERAA_Database_Starter"
   docker compose up -d
   ```
   Verify database is accessible on `localhost:5433`.

### Installation & Configuration
1. Navigate to the backend directory:
   ```bash
   cd "D:\nuweraa software project\nuweraa-backend"
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Generate the typed Prisma 7 client:
   ```bash
   npm run prisma:generate
   ```
4. Verify your `.env` file (copy from `.env.example` if initializing on a new machine):
   ```env
   PORT=3000
   NODE_ENV=development
   DATABASE_URL="postgresql://nuweraa:<PASSWORD>@localhost:5433/nuweraa?schema=public"
   JWT_SECRET=your-secure-random-secret
   JWT_EXPIRES_IN=24h
   ```

---

## 4. Running the Application

- **Development Mode (with auto-reload):**
  ```bash
  npm run start:dev
  ```
- **Production Build & Start:**
  ```bash
  npm run build
  npm run start:prod
  ```
- **Live Endpoint Verification Test:**
  ```bash
  npm test
  ```

---

## 5. API Documentation & Interactive Explorer

Once running, access the interactive Swagger OpenAPI UI at:
👉 **[http://localhost:3000/api/docs](http://localhost:3000/api/docs)**

You can execute queries, inspect DTO schemas, and authenticate using the "Authorize" button with any JWT token generated from `/api/auth/dev-login`.

---

## 6. Endpoints & Access Control Matrix

| Method | Endpoint | Access Control | Purpose |
|---|---|---|---|
| `GET` | `/api/health` | **Public** | Database probe and uptime check |
| `POST` | `/api/auth/login` | **Public** | Email + Argon2 password authentication |
| `POST` | `/api/auth/dev-login` | **Dev Only** | Developer bootstrap login for canonical demo roles |
| `GET` | `/api/users/me` | **Authenticated** | Current authenticated user profile, roles, and scopes |
| `GET` | `/api/organizations` | **Authenticated** | List authorized organizations (Super Admin: all; others: tenant org) |
| `GET` | `/api/organizations/:id`| **Authenticated** | Detailed organization units and teams |
| `GET` | `/api/teams` | **Authenticated** | Operational teams scoped to user's assigned division/unit |
| `GET` | `/api/roles` | **Authenticated** | Canonical role and permission matrix |
| `GET` | `/api/data-sources` | **Authenticated** | Organization data sources & validation rules |
| `GET` | `/api/kpis` | **Authenticated** | KPI definitions & formulas |
| `GET` | `/api/kpis/dashboard` | **Authenticated** | **Live role-scoped dashboard view (`v_kpi_dashboard`)** |
| `GET` | `/api/kpis/assignments`| **Authenticated** | Active KPI assignment targets |
| `GET` | `/api/kpis/observations`| **Authenticated**| Evaluated observations with breach metadata |
| `GET` | `/api/alerts` | **Authenticated** | Operational alerts scoped to user organization |
| `GET` | `/api/alerts/:id` | **Authenticated** | Single alert details with root cause & follow-up |
| `POST`| `/api/alerts/:id/acknowledge` | **Authenticated** | Transition open alert to ACKNOWLEDGED |
| `GET` | `/api/audit` | **SUPER_ADMIN / ADMIN** | Audit events log |

---

## 7. Canonical Demo Accounts (Development Only)

In development mode, use `/api/auth/dev-login` with these seed accounts:
- **Super Admin:** `demo-super@nuweraa.local` (Organization-wide governance)
- **Admin:** `demo-admin@nuweraa.local` (Division and team administration)
- **Team Leader:** `demo-leader@nuweraa.local` (Team operational monitoring)
- **Member:** `demo-member@nuweraa.local` (Individual KPI observation visibility)

---

## 8. Security & Production Guardrails
- **Client parameters are NEVER trusted** for scope isolation; all queries enforce server-derived `req.user.organizationId` and assigned role scopes.
- In production, set `NODE_ENV=production` to automatically disable `/api/auth/dev-login`.
- Frontend applications must **never** receive direct database credentials; all communication must go through these REST endpoints.
