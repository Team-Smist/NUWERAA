# NUWERAA

**AI-Enabled Unified Multi-Source KPI Dashboard Platform**  
**Team:** SMIST · University of Moratuwa

## Project status

The repository is at the architecture-baseline and initial implementation-preparation stage. The original `NUWERAA_Blueprint_Pack_v1.4.zip` remains preserved under `docs/source-of-truth/`. The integrated NUWERAA v1.5 Canonical Master ERD has been approved as the baseline for Prisma schema development. An initial ERD-derived Prisma schema draft is now maintained under `prisma/`.

This is **not yet a runnable application or migration-approved database release**. Prisma CLI validation, PostgreSQL migration generation/replay, frontend/backend package setup, CI and implementation tests remain pending.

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
- [Repository and Specification Gap Register](docs/architecture/REPOSITORY_AND_SPEC_GAP_REGISTER.md)
- [Open Decisions Register](docs/architecture/OPEN_DECISIONS_v1.4.md)
- [Dependency-Ordered Implementation Plan](docs/architecture/IMPLEMENTATION_SEQUENCE.md)
- [Canonical ERD and Database Engineering Baseline](docs/database/README.md)
- [Prisma Schema Draft and Migration Gate](prisma/README.md)
- [API Design](docs/api/README.md)
- [UML Inventory and Validation](docs/uml/README.md)
- [Five-Member Work Distribution](docs/work-distribution/README.md)

## Development policy

Create new member branches from current `main`, use pull requests, enforce backend/query authorization, keep migrations reviewed, and attach tests/evidence to each feature. Maintain one canonical Prisma schema and one ordered migration stream. Never commit `.env` files or production secrets.
