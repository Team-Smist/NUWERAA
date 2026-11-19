# NUWERAA

**AI-Enabled Unified Multi-Source KPI Dashboard Platform**  
**Team:** SMIST · University of Moratuwa

## Engineering foundation

The approved NUWERAA v1.5 Canonical Master ERD and 81-model Prisma schema
remain the design baseline. The shared workspace is being implemented as:

- React + Vite + TypeScript Customer Web and Platform Control Console.
- NestJS modular-monolith REST API.
- One PostgreSQL database, one canonical Prisma schema and one ordered migration stream.
- Shared TypeScript contracts for role vocabularies, permission verbs, actor context, API errors and audit events.
- Background worker/scheduler and approved external adapters as later integration work.

The scaffold does not yet implement authentication/MFA, authorization guards,
tenant lifecycle, ingestion, deterministic KPI calculation, alerts, AI, worker
or platform incident operations. API readiness remains fail-closed until
dependency checks are integrated.

## Install and run

Requirements: Node.js 24 or later and npm 10 or later.

```powershell
npm ci
npm run db:validate
npm run db:generate
npm run typecheck
npm run build
npm test
```

Start each application in a separate terminal:

```powershell
npm run dev:api
npm run dev:customer
npm run dev:control
```

Default local URLs:
- API liveness: http://127.0.0.1:3000/api/v1/health/live
- API readiness: http://127.0.0.1:3000/api/v1/health/ready (HTTP 503 until dependencies are integrated)
- Customer Web: http://127.0.0.1:5173
- Control Console: http://127.0.0.1:5174

See [Local Development Guide](docs/development/LOCAL_DEVELOPMENT_GUIDE.md).

## Database safety

The contributor inspected the local `nuweraa` database read-only: zero
application tables, no `public._prisma_migrations`, PostgreSQL 18.7, and
Prisma SELECT connectivity succeeded. Preserve it. Replay the initial migration
only against a separate disposable PostgreSQL database after schema invariants
and tenant-ownership checks are reviewed.

## Architecture and governance

- [Master Architecture Baseline](docs/architecture/MASTER_ARCHITECTURE_BASELINE.md)
- [Implementation Sequence](docs/architecture/IMPLEMENTATION_SEQUENCE.md)
- [Accelerated Development Start Pack](docs/architecture/ACCELERATED_DEVELOPMENT_START_PACK_2026-11-19.md)
- [Implementation Readiness](docs/architecture/IMPLEMENTATION_READINESS_AND_PARALLELIZATION_2026-11-19.md)
- [Repository and Specification Gap Register](docs/architecture/REPOSITORY_AND_SPEC_GAP_REGISTER.md)
- [Canonical ERD / Database Baseline](docs/database/README.md)
- [Prisma Schema and Migration Gate](prisma/README.md)
- [Five-Member Work Distribution](docs/work-distribution/README.md)

All feature changes enter main through reviewed pull requests. Customer and
platform identities remain separate. Derive tenant context on the backend and
enforce Role + Scope + Permission at API/query level.
