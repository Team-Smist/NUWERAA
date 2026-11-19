# NUWERAA

**AI-Enabled Unified Multi-Source KPI Dashboard Platform**  
**Team:** SMIST · University of Moratuwa

## Project status — 19 November 2026

The repository has an approved NUWERAA v1.5 Canonical Master ERD and an initial ERD-derived Prisma schema on main. PR #22 is merged at commit 11a6860 and adds the first organization-scoped composite relation slice.

The Prisma toolchain was successfully run in a project contributor's local environment on 19 November 2026 using Node.js 24.22.0, npm 11.19.1 and Prisma 7.10.1: npm ci, db:format, db:validate, db:generate and git diff --check passed. This is local validation evidence, not a GitHub Actions/CI result.

This is **not yet a runnable application or migration-approved database release**. No initial PostgreSQL migration has been generated or replayed. Ownership-chain database enforcement and two-tenant negative tests remain pending. The customer-web, control-console, API, shared package and tests directories are still README placeholders; no CI workflow is present.

**Parallel development verdict:** bounded preparation work can proceed in parallel, but full five-member feature implementation is not yet unblocked. Complete the database foundation, shared development foundation and Phase 3 security/tenancy exit gate before Phase 4 domain implementation. See [Implementation Readiness and Parallelization](docs/architecture/IMPLEMENTATION_READINESS_AND_PARALLELIZATION_2026-11-19.md).

## System direction

- Customer Application and Platform Control Console are separate frontend entry points.
- Both use one modular-monolith REST backend.
- One PostgreSQL database with one canonical Prisma schema/migration stream.
- Background worker/scheduler within the same solution boundary.
- OpenMetadata profiling, approved configurable AI adapter, PayHere server-side payment flow, in-app/email notifications and private evidence storage are integrated where required.
- Customer and platform identity/authorization boundaries remain separate.

## Requirements source

See [Source of Truth](docs/source-of-truth/README.md) and the preserved v1.4 ZIP. The v1.2 15 decision groups are the approved customer baseline; v1.3 and v1.4 decision/status distinctions and open items remain explicit. Follow the v1.5 package source precedence and decision log. Do not silently resolve deferred or open decisions.

## Engineering documentation

- [Master Architecture Baseline](docs/architecture/MASTER_ARCHITECTURE_BASELINE.md)
- [Implementation Readiness and Parallelization](docs/architecture/IMPLEMENTATION_READINESS_AND_PARALLELIZATION_2026-11-19.md)
- [Repository and Specification Gap Register](docs/architecture/REPOSITORY_AND_SPEC_GAP_REGISTER.md)
- [Open Decisions Register](docs/architecture/OPEN_DECISIONS_v1.4.md)
- [Dependency-Ordered Implementation Plan](docs/architecture/IMPLEMENTATION_SEQUENCE.md)
- [Canonical ERD and Database Engineering Baseline](docs/database/README.md)
- [Prisma Schema Draft and Migration Gate](prisma/README.md)
- [API Design](docs/api/README.md)
- [UML Inventory and Validation](docs/uml/README.md)
- [Five-Member Work Distribution](docs/work-distribution/README.md)

## Development policy

Create new member branches from current main, use pull requests, enforce backend/query authorization, keep migrations reviewed, and attach tests/evidence to each feature. Maintain one canonical schema and one ordered migration stream. Never commit .env files or production secrets.
