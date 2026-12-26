<div align="center">

<!-- Animated Header -->
<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0f172a,50:1e3a5f,100:0ea5e9&height=220&section=header&text=NUWERAA&fontSize=64&fontColor=ffffff&animation=fadeIn&fontAlignY=38&desc=Team%20SMIST%20%7C%20Group%2043%20%E2%80%A2%20Faculty%20of%20IT%2C%20University%20of%20Moratuwa&descAlignY=62&descSize=16" width="100%" alt="NUWERAA - Team SMIST | Group 43 Banner" />

<!-- Dynamic Typing Animation -->
<a href="https://github.com/Team-Smist/NUWERAA">
  <img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=600&size=20&duration=3000&pause=1000&color=38BDF8&center=true&vCenter=true&width=780&lines=AI-Enabled+Unified+Multi-Source+KPI+Dashboard+Platform;Multi-Tenant+NestJS+Monolith+%2B+Neon+PostgreSQL+%2B+Prisma+7;Live+on+Vercel+%2B+Render+with+Isolated+Identity+%26+MFA;Built+by+Group+43+%40+Faculty+of+Information+Technology%2C+UoM" alt="Typing SVG" />
</a>

<br />

<img src="https://img.shields.io/badge/University%20of%20Moratuwa-Faculty%20of%20IT-0f172a?style=flat-square&logo=academia&logoColor=38bdf8" alt="University of Moratuwa - Faculty of IT" />
<img src="https://img.shields.io/badge/Team%20SMIST-Group%2043-1e3a5f?style=flat-square&logo=github&logoColor=ffffff" alt="Team SMIST Group 43" />
<img src="https://img.shields.io/badge/Architecture-Modular%20Monolith-0ea5e9?style=flat-square" alt="Modular Monolith" />
<img src="https://img.shields.io/badge/Frontend-Vercel-000000?style=flat-square&logo=vercel&logoColor=white" alt="Vercel" />
<img src="https://img.shields.io/badge/API-Render-46E3B7?style=flat-square&logo=render&logoColor=0f172a" alt="Render" />
<img src="https://img.shields.io/badge/DB-Neon%20PostgreSQL-00E599?style=flat-square&logo=postgresql&logoColor=0f172a" alt="Neon PostgreSQL" />
<img src="https://img.shields.io/badge/Status-Live%20Deployments-16a34a?style=flat-square" alt="Live Deployments" />

</div>

---

## Live Deployments & Quick Links

| Surface | URL / Target | Notes |
|---|---|---|
| **Customer Web** | [nuweraa-customer-web-two.vercel.app](https://nuweraa-customer-web-two.vercel.app) | Role-scoped workspace (`SUPER_ADMIN`, `ADMIN`, `TEAM_LEADER`, `MEMBER`) + NUWERAA `N` favicon set |
| **Platform Control Console** | [nuweraa-control-console.vercel.app](https://nuweraa-control-console.vercel.app) | Operator-only console with mandatory TOTP MFA + NUWERAA `N` favicon set |
| **Backend API** | Render (`/api/v1`) | NestJS modular monolith with liveness/readiness probes and domain-isolated cookies |
| **Database** | Neon PostgreSQL | Managed Postgres hosting the canonical 81-model Prisma schema |

> **Session Isolation Note:** Customer (`User`) and Platform (`PlatformOperator`) identities are strictly isolated to prevent `IDENTITY_DOMAIN_MISMATCH` (`HTTP 403`) errors. Sign out or use a separate Incognito window/profile when switching between Customer Web and Control Console.

---

## Approved Engineering Baseline & Live Status

The approved NUWERAA v1.5 Canonical Master ERD and 81-model Prisma schema remain the design baseline. The engineering handover ZIP records a dated snapshot at `75b686815e742a65d5e516df9c5057ab2fa557bf`; that SHA is a reproducible package reference, not a claim that it remains the latest `main` commit.

**Live project status:** the GitHub-backed status pages are generated from the current repository records:

- [Current Project State](docs/project-control/CURRENT_PROJECT_STATE.md)
- [Member Progress](docs/project-control/MEMBER_PROGRESS.md)
- [Milestone / Release-Gate Status](docs/project-control/MILESTONE_STATUS.md)
- [Status Update Rules](docs/project-control/STATUS_UPDATE_RULES.md)
- [Project-Control Automation Guide](docs/project-control/README.md)

The generator reads the latest `main` commit, member tracking issues #24–#28 and #30, recent PR metadata, CI runs and the maintainer-reviewed release-gate evidence ledger. It never infers implementation progress from issue state, commit counts or activity. If the generated state is missing, stale or the workflow has failed, inspect the underlying GitHub evidence rather than assuming the old ZIP snapshot is current.

---

## Shared Development Foundation & Branding

The shared development workspace was merged and verified through PR #32 (initial scaffold), PR #33 (Vite linked-package fix) and PR #34 (post-foundation documentation update). The package snapshot's CI evidence records successful dependency installation, Prisma validation, workspace typecheck, API/frontend builds and three shared-contract tests.

The current codebase includes:
- React + Vite + TypeScript **Customer Web** and **Platform Control Console**, both wired with NUWERAA `N` favicon sets (`favicon.png`, `favicon-32x32.png`, `favicon-16x16.png`, `apple-touch-icon.png`).
- NestJS modular-monolith REST API (`/api/v1`) with liveness and fail-closed readiness endpoints deployed on Render.
- One canonical Prisma schema (81 models, 29 enums) and Prisma 7.10.1 toolchain backed by Neon PostgreSQL.
- Shared TypeScript contracts (`@nuweraa/shared`) for customer/platform role vocabularies, permission verbs, actor-context shapes, `D-033` masking, API errors, pagination and audit events.
- Root npm workspace scripts, locked dependency installation, shared-contract tests and GitHub Actions CI.

---

## Tech Stack & Tools

<div align="center">

![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=0f172a)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-10-E0234E?style=for-the-badge&logo=nestjs&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-7.10-2D3748?style=for-the-badge&logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/Neon%20PostgreSQL-18-00E599?style=for-the-badge&logo=postgresql&logoColor=0f172a)
![Vercel](https://img.shields.io/badge/Vercel-Frontend-000000?style=for-the-badge&logo=vercel&logoColor=white)
![Render](https://img.shields.io/badge/Render-API-46E3B7?style=for-the-badge&logo=render&logoColor=0f172a)
![Jest](https://img.shields.io/badge/Jest-30-C21325?style=for-the-badge&logo=jest&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub%20Actions-CI%2FCD-2088FF?style=for-the-badge&logo=githubactions&logoColor=white)

</div>

---

## Install and Run

Requirements: Node.js 24 or later and npm 10 or later.

From the repository root, run: `npm ci`, `npm run db:validate`, `npm run db:generate`, `npm run typecheck`, `npm run build` and `npm test`.

Start each application in a separate terminal:
- API: `npm run dev:api`
- Customer Web: `npm run dev:customer`
- Control Console: `npm run dev:control`

Default local URLs:
- API liveness: http://127.0.0.1:3000/api/v1/health/live
- API readiness: http://127.0.0.1:3000/api/v1/health/ready
- Customer Web: http://127.0.0.1:5173
- Control Console: http://127.0.0.1:5174

See [Local Development Guide](docs/development/LOCAL_DEVELOPMENT_GUIDE.md) and [Shared Foundation Verification Record](docs/development/SHARED_FOUNDATION_VERIFICATION_2026-11-19.md).

---

## Database Safety & Deployment Notes

- **Auto-deploy behavior:** Code/asset changes pushed to `main` roll out through configured Vercel and Render pipelines; docs/README edits, Neon schema migrations, and environment variables still require explicit manual steps.
- **Database safety:** Inspect existing databases read-only before running migrations. Replay forward-only migrations against a dedicated/disposable Neon or PostgreSQL target after schema invariants and tenant-ownership checks are reviewed.
- **Known security backlog:** Track and triage repository `Dependabot` alerts in the security ledger prior to final sign-off.

---

## Architecture and Governance

- [Master Architecture Baseline](docs/architecture/MASTER_ARCHITECTURE_BASELINE.md)
- [Implementation Sequence](docs/architecture/IMPLEMENTATION_SEQUENCE.md)
- [Accelerated Development Start Pack](docs/architecture/ACCELERATED_DEVELOPMENT_START_PACK_2026-11-19.md)
- [Implementation Readiness](docs/architecture/IMPLEMENTATION_READINESS_AND_PARALLELIZATION_2026-11-19.md)
- [Repository and Specification Gap Register](docs/architecture/REPOSITORY_AND_SPEC_GAP_REGISTER.md)
- [Canonical ERD / Database Baseline](docs/database/README.md)
- [Prisma Schema and Migration Gate](prisma/README.md)
- [Five-Member Work Distribution](docs/work-distribution/README.md)
- [Official Role Mapping (`Member 01 = Team Leader = Project Owner`)](docs/governance/ROLE_MAPPING_MEMBER_01_TEAM_LEADER_PROJECT_OWNER.md)

**Governance role alignment (`2026-12-16`):** **Member 01**, **Team Leader**, and **Project Owner** are three responsibilities held by the same individual, and **NUWERAA has no separate Project Sponsor role** (preserving Members 02–05 technical ownership and keeping GitHub repository administration, Ring-0 controls, and independent reviewer/security authorities separate).

All feature changes enter `main` through reviewed pull requests. Customer and platform identities remain separate. Derive tenant context on the backend and enforce Role + Scope + Permission at API/query level.

---

<div align="center">

*Faculty of Information Technology · University of Moratuwa · Sri Lanka*

<!-- Animated Footer -->
<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0ea5e9,50:1e3a5f,100:0f172a&height=120&section=footer" width="100%" alt="NUWERAA Footer Wave" />

</div>
