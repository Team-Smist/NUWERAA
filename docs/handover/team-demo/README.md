# NUWERAA — Database Architecture & Team Handover Package

**Project:** NUWERAA — AI-Enabled Unified Multi-Source KPI Dashboard Platform  
**Team:** SMIST — Department of Computer Science & Engineering, University of Moratuwa  
**Technology Stack:** PostgreSQL 17.11 • Prisma ORM 7.10.1 • NestJS • TypeScript • Docker • Windows 11  
**Generated On:** October 2026  

---

## 1. Executive Summary

This package provides a complete, working, visual, and documented demonstration of the **NUWERAA PostgreSQL 17 database architecture** and its integration with the official **NestJS modular backend API**.

The database implements an enterprise multi-tenant model with strict organization scoping, declarative data validation, semantic variable mapping, deterministic mathematical KPI calculations, automated multi-threshold breach detection, and stateful alert lifecycles.

### Verified Architecture Metrics
- **46 Relational Base Tables** across 10 functional domain groups
- **98 Foreign Key Constraints** maintaining strict referential integrity
- **311 CHECK Constraints** enforcing domain-level data guarantees
- **21 Unique Constraints** preventing duplicate records and tenant collisions
- **1 Unified Dashboard View** (`v_kpi_dashboard`) optimized for instant KPI rendering
- **4 Canonical Roles:** `SUPER_ADMIN`, `ADMIN`, `TEAM_LEADER`, `MEMBER`
- **45 E2E API Assertions Passed** (100% pass rate across public, auth, and protected routes)

---

## 2. Quick Start: One-Command Launch

To start all services, verify health, and open the interactive demonstration dashboard and Swagger documentation, run in PowerShell:

```powershell
Set-Location "/path/to/NUWERAA/docs/handover/team-demo"
.\start-nuweraa-demo.ps1
```

*(The launcher is kept with the handover package so the demo assets and its script remain together.)*

### What the Script Does:
1. Verifies Docker Desktop is running and starts container `nuweraa-postgres` on port `5433`.
2. Validates PostgreSQL connectivity, schemas, and `v_kpi_dashboard` view.
3. Checks if the NestJS backend daemon is running on port `3000` (starts it if stopped).
4. Verifies the backend health probe (`GET http://localhost:3000/api/health`).
5. Opens your default web browser directly to:
   - **Visual Demo Page:** `docs/handover/team-demo/demo/index.html`
   - **Interactive Swagger UI:** `http://localhost:3000/api/docs`

---

## 3. Package Structure & Folder Map

```
NUWERAA_TEAM_DEMO/
│
├── README.md                            # Main team handover orientation (this document)
├── start-nuweraa-demo.ps1               # Automated one-command launch & verification script
├── DBEAVER_SETUP_GUIDE.md               # Guide to connect and visualize via DBeaver Community
├── DATABASE_SUMMARY.md                  # Comprehensive Data Dictionary of all 46 tables
├── DATABASE_VERIFICATION_REPORT.md      # Live verification audit, constraint checks & queries
├── BACKEND_API_SUMMARY.md               # NestJS API endpoints, JWT auth, guards & Swagger
├── TEAM_PRESENTATION_SCRIPT.md          # 3–5 minute oral walkthrough for team/evaluator demo
│
├── demo/                                # Interactive Demonstration Dashboard
│   └── index.html                       # Executive UI showcasing metrics, tables, workflow & records
│
├── diagrams/                            # High-Definition ER Diagrams Suite
│   ├── index.html                       # Unified interactive tabbed diagram viewer with zoom/pan
│   ├── diagram_1_core_erd.html          # Core architecture (18 essential tables)
│   ├── diagram_2_super_admin_view.html  # Super Admin governance & security perspective
│   ├── diagram_3_admin_view.html        # Admin sources, validation & target setting
│   ├── diagram_4_team_leader_view.html  # Team Leader operational & alert perspective
│   ├── diagram_5_member_view.html       # Member performance & evidence perspective
│   ├── diagram_6_full_database_erd.html # Complete 46-table master ERD
│   ├── *.mmd                            # Raw Mermaid diagram source definitions
│
└── screenshots/                         # Verification artifacts & diagram references
```

---

## 4. Local Service Ports & Endpoints

| Service | Protocol / Host / Port | Credentials / Notes |
|---|---|---|
| **PostgreSQL 17** | `postgresql://127.0.0.1:5433/nuweraa` | User: `nuweraa` • Pass: See `.env` |
| **NestJS Backend** | `http://localhost:3000/api` | Running Node.js daemon (PID managed) |
| **Swagger UI** | `http://localhost:3000/api/docs` | Interactive OpenAPI documentation |
| **Backend Health** | `http://localhost:3000/api/health` | Public probe returning DB connectivity status |
| **Interactive Demo** | `docs/handover/team-demo/demo/index.html` | Client-side visual demonstration app |
| **ERD Visualizer** | `docs/handover/team-demo/diagrams/index.html` | Tabbed vector ERD viewer with pan & zoom |

---

## 5. Security & Credentials Notice

- **Database Credentials:** Stored securely in `D:\nuweraa software project\NUWERAA_Database_Starter\.env`.
- **Backend Configuration:** Stored securely in `D:\nuweraa software project\nuweraa-backend\.env`.
- Credentials are **never** hard-coded into documentation, scripts, or presentation slides.
- Password hashes use **Argon2id** algorithm (`$argon2id$...`).
- All tenant queries enforce server-derived `organization_id` filters extracted from cryptographically verified JWT tokens.

---

## 6. Team Handover Checklist

- [x] PostgreSQL 17 container verified healthy on port 5433.
- [x] All 46 base tables, 98 foreign keys, and 311 check constraints deployed and verified.
- [x] `v_kpi_dashboard` view tested with live query execution.
- [x] DBeaver Community Edition installed and pre-configured.
- [x] NestJS backend compiled, verified, and running as background daemon.
- [x] 45/45 automated E2E tests passing.
- [x] 6 specialized ER diagrams generated in Mermaid and standalone interactive HTML.
- [x] Executive visual demonstration page built and tested.
- [x] One-command PowerShell starter script deployed.
- [x] Full technical documentation pack prepared.

---

**Team SMIST — University of Moratuwa**  
*AI-Enabled Unified Multi-Source KPI Dashboard Platform*
