# NUWERAA

**AI-Enabled Unified Multi-Source KPI Dashboard Platform**  
**Team:** SMIST · University of Moratuwa

## Approved engineering baseline and live status

The approved NUWERAA v1.5 Canonical Master ERD and 81-model Prisma schema remain the design baseline. The engineering handover ZIP records a dated snapshot at `75b686815e742a65d5e516df9c5057ab2fa557bf`; that SHA is a reproducible package reference, not a claim that it remains the latest `main` commit.

**Live project status:** the GitHub-backed status pages are generated from the current repository records:

- [Current Project State](docs/project-control/CURRENT_PROJECT_STATE.md)
- [Member Progress](docs/project-control/MEMBER_PROGRESS.md)
- [Milestone / Release-Gate Status](docs/project-control/MILESTONE_STATUS.md)
- [Status Update Rules](docs/project-control/STATUS_UPDATE_RULES.md)
- [Project-Control Automation Guide](docs/project-control/README.md)

The generator reads the latest `main` commit, member tracking issues #24–#28 and #30, recent PR metadata, CI runs and the maintainer-reviewed release-gate evidence ledger. It never infers implementation progress from issue state, commit counts or activity. If the generated state is missing, stale or the workflow has failed, inspect the underlying GitHub evidence rather than assuming the old ZIP snapshot is current.

## Shared development foundation

The shared development workspace was merged and verified through PR #32 (initial scaffold), PR #33 (Vite linked-package fix) and PR #34 (post-foundation documentation update). The package snapshot's CI evidence records successful dependency installation, Prisma validation, workspace typecheck, API/frontend builds and three shared-contract tests.

The current scaffold includes:
- React + Vite + TypeScript Customer Web and Platform Control Console.
- NestJS modular-monolith REST API with liveness and fail-closed readiness endpoints.
- One canonical Prisma schema and the existing Prisma 7.10.1 toolchain.
- Shared TypeScript contracts for customer/platform role vocabularies, permission verbs, actor-context shapes, API errors, pagination and audit events.
- Root npm workspace scripts, locked dependency installation, a basic shared-contract test suite and GitHub Actions CI.

This is a working development scaffold, not a completed product. Authentication/MFA, backend authorization enforcement, tenant isolation/lifecycle, domain modules, background worker/scheduler, real database readiness checks and PostgreSQL migrations remain separate implementation and acceptance work. See the live status pages and the relevant GitHub issues before making current progress claims.

## Install and run

Requirements: Node.js 24 or later and npm 10 or later.

From the repository root, run: `npm ci`, `npm run db:validate`, `npm run db:generate`, `npm run typecheck`, `npm run build` and `npm test`.

Start each application in a separate terminal:
- API: `npm run dev:api`
- Customer Web: `npm run dev:customer`
- Control Console: `npm run dev:control`

Default local URLs:
- API liveness: http://127.0.0.1:3000/api/v1/health/live
- API readiness: http://127.0.0.1:3000/api/v1/health/ready (currently returns HTTP 503 until database and worker dependency checks are integrated)
- Customer Web: http://127.0.0.1:5173
- Control Console: http://127.0.0.1:5174

See [Local Development Guide](docs/development/LOCAL_DEVELOPMENT_GUIDE.md) and [Shared Foundation Verification Record](docs/development/SHARED_FOUNDATION_VERIFICATION_2026-11-19.md).

## Database safety

The project owner inspected the existing local `nuweraa` database read-only. Preserve it. Replay the initial migration only against a separate disposable PostgreSQL database after schema invariants and tenant-ownership checks are reviewed.

## Architecture and governance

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
