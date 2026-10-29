# NUWERAA — Backend Integration & Workspace Discovery Report

**Project:** NUWERAA — AI-Enabled Unified Multi-Source KPI Dashboard Platform  
**Team:** SMIST — University of Moratuwa  
**Database Environment:** PostgreSQL 17.11 (`127.0.0.1:5433`, DB: `nuweraa`, Status: `healthy`)  
**Prisma Version:** `7.10.1` (46 Introspected Models, PrismaPg driver adapter)  
**Report Date:** 2026-10-28  

---

## 1. Executive Summary & Discovery Findings

In accordance with the instruction:
> *"Locate the existing NestJS backend within `D:\nuweraa software project` or the currently accessible workspace. Do not assume its location or modify unrelated projects. If the backend is outside the current authorized workspace, request folder access... If the existing backend is unavailable, stop integration and explain exactly which folder access is needed rather than generating a replacement backend."*

A comprehensive search of the local file system was performed to locate the actual NUWERAA NestJS backend project.

### 1.1 Locations Inspected

1. **Active Workspace (`D:\nuweraa software project\NUWERAA_Database_Starter`):**
   - Verified PostgreSQL 17 Docker container (`nuweraa-postgres`).
   - Verified 46 public base tables, 1 view (`v_kpi_dashboard`), and synthetic seed records.
   - Pinned Prisma ORM `7.10.1` with `@prisma/adapter-pg`.
   - Prepared `src/nestjs/prisma.service.ts` and `src/nestjs/kpi-dashboard.service.ts`.
   - **Finding:** This folder is the Database Starter and test harness, not the full NestJS application.

2. **Parent Project Directory (`D:\nuweraa software project`):**
   - Contains: `NUWERAA_Database_Starter` (directory) and `NUWERAA_Database_Starter_v1.3.zip`.
   - **Finding:** No NestJS backend application present in `D:\nuweraa software project`.

3. **Related Project & Academic Directories on Drive `D:\`:**
   - `D:\Nuweraa UI`: Contains Figma blueprints, UI/UX specification docs, and UI fixers.
   - `D:\UOM Academic\Software group SMIST`: Contains proposal documentation, diagrams, video recordings, and research.
   - Sibling search across drive `D:\` for `nest-cli.json` or `@nestjs/core`: **0 matching NUWERAA backend projects found**.

4. **User & Cloud Folders on Drive `C:\`:**
   - `C:\Users\Madhura\OneDrive\Desktop\Nuweraa Test`: Contains `generate_diagrams.py`, workflow folders, and `PROJECT_PROGRESS.md` (which documents the proposal and work distribution across students Kariyawasam I.V, Jayasekara D.L.S.R, Abeywickrama A.M.R, De Zoysa R.T.N, and Wijesiriwardhana S.N).
   - `C:\Users\Madhura\Downloads`: Architectural PDFs and master ERDs.
   - Recursive scan across `C:\Users\Madhura` for `nest-cli.json`: **0 results found**.

---

## 2. Integration Gate: Action Required

Because the actual NestJS backend is located outside the currently accessible workspace and was not found on the local filesystem paths:

> [!IMPORTANT]
> **Integration is paused per project rules.**  
> Please provide the path to your actual NestJS backend directory (e.g., clone the team repository into `D:\nuweraa software project\nuweraa-backend` or open the appropriate folder in Antigravity).

---

## 3. Ready Integration Blueprint for the Backend

The moment folder access or the backend repository path is provided, the following artifacts are pre-validated and ready for immediate drop-in integration:

### 3.1 Connection Configuration
The verified database is running live at:
```env
DATABASE_URL="postgresql://nuweraa:<PASSWORD>@localhost:5433/nuweraa?schema=public"
```
*(The secure local password is already saved in `.env` inside `NUWERAA_Database_Starter`)*.

### 3.2 Pre-Tested Prisma 7 Setup
- Schema: Fully introspected 46 models in [prisma/schema.prisma](file:///d:/nuweraa%20software%20project/NUWERAA_Database_Starter/prisma/schema.prisma).
- Configuration: [prisma.config.ts](file:///d:/nuweraa%20software%20project/NUWERAA_Database_Starter/prisma.config.ts) using `defineConfig` from `prisma/config`.
- Service: [src/nestjs/prisma.service.ts](file:///d:/nuweraa%20software%20project/NUWERAA_Database_Starter/src/nestjs/prisma.service.ts) implementing `OnModuleInit` and `OnModuleDestroy` using `@prisma/adapter-pg`.

### 3.3 Target Endpoints to be Connected & Tested
1. **Organization Information:** `GET /api/v1/organizations/current` (Scoped to session `organizationId`).
2. **Units & Teams:** `GET /api/v1/organization-units` & `GET /api/v1/teams`.
3. **KPI Definitions:** `GET /api/v1/kpi/definitions`.
4. **KPI Assignments:** `GET /api/v1/kpi/assignments` (Filtered by role scope: Organization / Unit / Team / Member).
5. **KPI Observations & Statuses:** `GET /api/v1/kpi/observations` & `GET /api/v1/kpi/statuses`.
6. **KPI Dashboard View:** `GET /api/v1/dashboard/kpis` (Direct query against `v_kpi_dashboard` with session org enforcement).
7. **Alerts & Operations:** `GET /api/v1/alerts` (Filtered by assigned team/unit scope).

### 3.4 Authorization Rule Enforcement
- Every endpoint will extract the user's identity, role, and organization from the authenticated session (JWT / Auth Guard).
- Client-supplied `organizationId` parameters will be rejected in favor of server-derived context.
