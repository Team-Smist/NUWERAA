# NUWERAA

**AI-Enabled Unified Multi-Source KPI Dashboard Platform**  
**Team:** SMIST · University of Moratuwa

## Current engineering status

The approved NUWERAA v1.5 Canonical Master ERD and 81-model Prisma schema remain the design baseline.

The first shared development workspace has been merged and CI-verified through [PR #32](https://github.com/Team-Smist/NUWERAA/pull/32). The Vite linked-workspace development fix was merged through [PR #33](https://github.com/Team-Smist/NUWERAA/pull/33). The current verified main commit is 0cf9ef887214c81f8e74e8c38894e6355a4fbe38.

The current scaffold includes:
- React + Vite + TypeScript Customer Web and Platform Control Console.
- NestJS modular-monolith REST API with liveness and fail-closed readiness endpoints.
- One canonical Prisma schema and the existing Prisma 7.10.1 toolchain.
- Shared TypeScript contracts for customer/platform role vocabularies, permission verbs, actor-context shapes, API errors, pagination and audit events.
- Root npm workspace scripts, locked dependency installation, a basic shared-contract test suite and GitHub Actions CI.

CI on PR #33 passed dependency installation, Prisma validation, workspace typecheck, API/frontend builds and all three shared-contract smoke tests. The contributor also supplied local screenshots confirming the API liveness endpoint and both frontend starter screens render.

This is a working development scaffold, not a completed product. Authentication/MFA, backend authorization enforcement, tenant isolation/lifecycle, domain modules, background worker/scheduler, real database readiness checks and PostgreSQL migrations remain implementation work.

## Install and run

Requirements: Node.js 24 or later and npm 10 or later.

From the repository root, run: npm ci, npm run db:validate, npm run db:generate, npm run typecheck, npm run build and npm test.

Start each application in a separate terminal:
- API: npm run dev:api
- Customer Web: npm run dev:customer
- Control Console: npm run dev:control

Default local URLs:
- API liveness: http://127.0.0.1:3000/api/v1/health/live
- API readiness: http://127.0.0.1:3000/api/v1/health/ready (currently returns HTTP 503 until database and worker dependency checks are integrated)
- Customer Web: http://127.0.0.1:5173
- Control Console: http://127.0.0.1:5174

See [Local Development Guide](docs/development/LOCAL_DEVELOPMENT_GUIDE.md) and [Shared Foundation Verification Record](docs/development/SHARED_FOUNDATION_VERIFICATION_2026-11-19.md).

## Database safety

The contributor inspected the local nuweraa database read-only: zero application tables, no public._prisma_migrations, PostgreSQL 18.7, and Prisma SELECT connectivity succeeded. Preserve it. Replay the initial migration only against a separate disposable PostgreSQL database after schema invariants and tenant-ownership checks are reviewed.

## Architecture and governance

- [Master Architecture Baseline](docs/architecture/MASTER_ARCHITECTURE_BASELINE.md)
- [Implementation Sequence](docs/architecture/IMPLEMENTATION_SEQUENCE.md)
- [Accelerated Development Start Pack](docs/architecture/ACCELERATED_DEVELOPMENT_START_PACK_2026-11-19.md)
- [Implementation Readiness](docs/architecture/IMPLEMENTATION_READINESS_AND_PARALLELIZATION_2026-11-19.md)
- [Repository and Specification Gap Register](docs/architecture/REPOSITORY_AND_SPEC_GAP_REGISTER.md)
- [Canonical ERD / Database Baseline](docs/database/README.md)
- [Prisma Schema and Migration Gate](prisma/README.md)
- [Five-Member Work Distribution](docs/work-distribution/README.md)

All feature changes enter main through reviewed pull requests. Customer and platform identities remain separate. Derive tenant context on the backend and enforce Role + Scope + Permission at API/query level.
