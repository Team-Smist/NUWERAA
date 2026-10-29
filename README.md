# NUWERAA

## AI-Enabled Unified Multi-Source KPI Dashboard Platform

**Team SMIST** · **Faculty of Information Technology** · **University of Moratuwa**

[![Institution](https://img.shields.io/badge/University-University%20of%20Moratuwa-003B5C?style=for-the-badge&logo=academia&logoColor=white)](https://uom.lk)
[![Faculty](https://img.shields.io/badge/Faculty-Information%20Technology-007A78?style=for-the-badge)](https://fit.uom.lk)
[![Team](https://img.shields.io/badge/Team-SMIST-2E7D32?style=for-the-badge)](https://github.com/Team-Smist)
[![Status](https://img.shields.io/badge/Status-Active%20Development-6A1B9A?style=for-the-badge)](#project-status)
[![Database](https://img.shields.io/badge/Database-PostgreSQL%2017.11-336791?style=for-the-badge&logo=postgresql&logoColor=white)](#current-implementation)
[![Backend](https://img.shields.io/badge/Backend-NestJS-E0234E?style=for-the-badge&logo=nestjs&logoColor=white)](#current-implementation)
[![Frontend](https://img.shields.io/badge/Frontend-React%20%2B%20Vite-61DAFB?style=for-the-badge&logo=react&logoColor=111111)](#current-implementation)

> NUWERAA is an enterprise performance management platform that unifies governed data from multiple sources, transforms it into trusted KPIs, and delivers role-scoped dashboards with explainable AI advisory support.

---

## Overview

Organizations often manage performance information across disconnected systems, spreadsheets, and operational teams. NUWERAA addresses this problem through a governed, multi-source KPI platform that connects organization-owned data sources, validates incoming data, maps source fields to semantic business variables, calculates deterministic KPIs, and presents actionable insights through dashboards tailored to each user's responsibilities.

The platform is designed around three principles:

- **Trustworthy data:** quality checks, lineage, semantic mapping, referential integrity, and auditable transformations.
- **Controlled visibility:** a four-tier RBAC model with organization, division, team, and member scope boundaries.
- **Responsible intelligence:** a Python AI advisory layer that explains trends and recommends actions while leaving final decisions with authorized human users.

### Project Status

The current repository baseline includes a verified PostgreSQL database foundation, a NestJS modular-monolith backend foundation with JWT authentication and Swagger documentation, frontend scaffolding aligned with the enterprise Figma UI/UX prototype v1.2, and the supporting architecture and handover documentation.

---

## Core Functional Architecture

NUWERAA follows a governed 12-stage data-to-decision pipeline. Each stage preserves traceability from organizational ownership and source data through KPI evaluation, human action, and audit evidence.

```mermaid
flowchart TD
    A["1. Organization Structure"] --> B["2. Access Control<br/>4-tier RBAC"]
    B --> C["3. Organization-Owned<br/>Data Sources"]
    C --> D["4. Raw Data Validation<br/>Quality & freshness gates"]
    D --> E["5. Semantic Variable<br/>Mapping"]
    E --> F["6. Deterministic KPI<br/>Calculation"]
    F --> G["7. Role-Scoped<br/>Monitoring"]
    G --> H["8. Alerts &<br/>Acknowledgement"]
    H --> I["9. Root Cause &<br/>Follow-Up"]
    I --> J["10. AI Explanation<br/>Advisory analysis"]
    J --> K["11. Human Decision<br/>Approve or act"]
    K --> L["12. Audit Trail<br/>Evidence & accountability"]
```

| Stage | Capability | Outcome |
|---:|---|---|
| 1 | Organization Structure | Defines tenants, divisions, units, teams, and ownership boundaries. |
| 2 | Access Control | Applies Super Admin, Admin, Team Leader, and Member permissions. |
| 3 | Organization-Owned Data Sources | Registers and governs the sources that feed organizational KPIs. |
| 4 | Raw Data Validation | Checks schema, completeness, freshness, and quality before processing. |
| 5 | Semantic Variable Mapping | Maps source fields to canonical business variables. |
| 6 | Deterministic KPI Calculation | Evaluates documented formulas, targets, thresholds, and observations. |
| 7 | Role-Scoped Monitoring | Presents only the KPIs and evidence permitted by the user's scope. |
| 8 | Alerts & Acknowledgement | Detects threshold breaches and tracks acknowledgement state. |
| 9 | Root Cause & Follow-Up | Captures investigation notes, causes, owners, and corrective actions. |
| 10 | AI Explanation | Provides advisory explanations, forecasts, and what-if recommendations. |
| 11 | Human Decision | Keeps approval, escalation, and operational action under human control. |
| 12 | Audit Trail | Records administrative and operational evidence for accountability. |

---

## Current Implementation

### Database and ORM

- **PostgreSQL 17.11** as the primary relational data store.
- **Prisma ORM** for typed database access, schema management, and migrations.
- **46 relational tables** organized across the platform's governance, identity, data-source, KPI, alert, and audit domains.
- **98 foreign keys** for strict referential integrity.
- Declarative **CHECK constraints** and unique constraints for domain validation.
- `v_kpi_dashboard`, a unified database view used to support role-scoped KPI dashboard queries.

The database starter package is available in [`NUWERAA_Database_Starter/`](NUWERAA_Database_Starter/), including schema scripts, demo seed data, Docker configuration, and database documentation.

### Backend API

The backend is a **NestJS modular monolith** written in TypeScript. It provides:

- JWT-based authentication with Argon2 password hashing.
- RBAC and server-derived scope enforcement foundation.
- Modules for authentication, users, organizations, teams, roles, data sources, KPIs, alerts, audit, health, and Prisma access.
- OpenAPI/Swagger documentation at [`http://localhost:3000/api/docs`](http://localhost:3000/api/docs).
- Health verification at `GET /api/health`.

The backend source and implementation notes are in [`nuweraa-backend/`](nuweraa-backend/).

### Frontend Scaffolding

The frontend foundation uses:

- **React** and **TypeScript** for role-oriented application screens.
- **Vite** for development and build tooling.
- **Tailwind CSS** for the design system and responsive layout.
- Alignment with the enterprise **Figma UI/UX prototype v1.2**, including dedicated workspaces for all four canonical roles.

### Governance and AI

- **OpenMetadata** supports data cataloguing, quality governance, and lineage visibility.
- The **Python AI advisory layer** is intended for forecasting, anomaly detection, summarization, root-cause hypotheses, and multi-criteria decision support.
- AI output is advisory: it does not replace authorized human decisions or the audit trail.

---

## Role-Based Access Control

NUWERAA uses four canonical user tiers. Access is both role-based and scope-aware.

| Role | Primary responsibility | Typical visibility |
|---|---|---|
| **Super Admin** | Platform governance, organization configuration, KPI governance, AI policies, and audit oversight. | Organization-wide |
| **Admin** | Division administration, data-source management, team configuration, and KPI target assignment. | Assigned division or administrative scope |
| **Team Leader** | Team monitoring, member activity, alert handling, root-cause capture, and follow-up coordination. | Assigned team |
| **Member** | Personal KPI observation, assigned alerts, evidence review, and acknowledgement actions. | Assigned member scope |

Client-supplied scope parameters are not treated as authorization. The backend derives effective scope from the authenticated JWT identity and assigned permissions.

---

## Repository Layout

```text
NUWERAA/
├── NUWERAA_Database_Starter/   # PostgreSQL schema, seed data, Docker setup, DB guides
├── NUWERAA_TEAM_DEMO/          # ERDs, verification reports, demo assets, handover scripts
├── nuweraa-backend/            # NestJS modular-monolith API
├── prisma/                     # Prisma schema and database tooling
├── docs/                       # UI/UX and implementation audit documentation
├── Workflow*/                  # Role and workflow specifications
├── New folder/                 # Canonical v1.2 architecture and Figma-aligned specifications
├── docker-compose.yml          # Root development compose configuration
└── package.json                # Workspace scripts and shared tooling
```

---

## Local Setup and Quick Start

### Prerequisites

- Git
- Node.js 22.x LTS or newer
- npm
- Docker Desktop with Docker Compose
- Optional: DBeaver Community Edition for database inspection

### 1. Clone the repository

```bash
git clone https://github.com/Team-Smist/NUWERAA.git
cd NUWERAA
```

### 2. Configure the database

The supported demonstration database runs in the `nuweraa-postgres` container and is exposed on local port `5433`.

```bash
cd NUWERAA_Database_Starter
cp .env.example .env
```

Set a local value for `POSTGRES_PASSWORD` in `.env`, then start PostgreSQL:

```bash
docker compose up -d
docker compose ps
```

The database is available at:

```text
Host:     127.0.0.1
Port:     5433
Database: nuweraa
User:     nuweraa
Password: value configured in NUWERAA_Database_Starter/.env
```

Return to the repository root before starting the API:

```bash
cd ..
```

### 3. Configure and run the backend

```bash
cd nuweraa-backend
cp .env.example .env
npm install
npm run prisma:generate
npm run start:dev
```

Update `nuweraa-backend/.env` with the same database password used by Docker:

```env
PORT=3000
NODE_ENV=development
DATABASE_URL="postgresql://nuweraa:<PASSWORD>@localhost:5433/nuweraa?schema=public"
JWT_SECRET=replace-with-a-cryptographically-secure-random-secret
JWT_EXPIRES_IN=24h
```

### 4. Inspect the running API

- Health check: <http://localhost:3000/api/health>
- Swagger/OpenAPI: <http://localhost:3000/api/docs>

Swagger provides an interactive view of the available routes, DTOs, authentication scheme, and role-scoped API surface.

### 5. Inspect the database with DBeaver

Create a PostgreSQL connection using:

| Setting | Value |
|---|---|
| Host | `127.0.0.1` |
| Port | `5433` |
| Database | `nuweraa` |
| Username | `nuweraa` |
| Password | Your local `POSTGRES_PASSWORD` |

After connecting, inspect the relational tables, constraints, seed data, and `v_kpi_dashboard` view. For a guided setup, see [`NUWERAA_TEAM_DEMO/DBEAVER_SETUP_GUIDE.md`](NUWERAA_TEAM_DEMO/DBEAVER_SETUP_GUIDE.md).

### Useful commands

From the repository root:

```bash
npm run db:generate
npm run db:validate
npm run build
npm run typecheck
npm test
```

From `nuweraa-backend/`:

```bash
npm run start:dev
npm run build
npm test
```

---

## Team Handover and Documentation

The [`NUWERAA_TEAM_DEMO/`](NUWERAA_TEAM_DEMO/) folder is the primary team handover package. It contains:

- ER diagrams and database visualizations.
- Database summaries and verification reports.
- DBeaver connection and inspection guidance.
- Backend API summaries and endpoint notes.
- Supervisor and evaluator presentation scripts.
- Demonstration assets and the `start-nuweraa-demo.ps1` launch script.

Additional architecture, workflow, and UI/UX specifications are available in [`New folder/`](New%20folder/), [`Workflow/`](Workflow/), [`WorkflowV2/`](WorkflowV2/), [`WorkflowV3/`](WorkflowV3/), and [`docs/`](docs/).

---

## Academic Project Identity

| Field | Details |
|---|---|
| Project | NUWERAA — AI-Enabled Unified Multi-Source KPI Dashboard Platform |
| Institution | University of Moratuwa |
| Faculty | Faculty of Information Technology |
| Team | SMIST |
| Domain | Enterprise performance management, KPI governance, data integration, and AI-assisted decision support |

---

## License

This repository is an academic university software engineering project by Team SMIST. Unless otherwise stated in a subdirectory, project materials are intended for academic evaluation, team collaboration, and supervisor review.
