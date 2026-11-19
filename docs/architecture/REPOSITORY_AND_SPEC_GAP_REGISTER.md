# NUWERAA Clean Rebuild – Repository and Specification Gap Register

**Latest status review:** 19 November 2026  
**Repository:** Team-Smist/NUWERAA  
**Verified main before this documentation PR:** 48d646036f2c5b3e4296dabba9e84cc691a2435e (PR #23 merge)  
**Review type:** Read-only GitHub repository audit plus contributor-reported local Prisma command results. No PostgreSQL migration, application runtime, API/security test, CI run or PlantUML compile is claimed.

## 1. Current repository state

- Private repository; default branch main.
- Latest verified main commit is 11a6860, the merge commit for PR #22.
- Pull requests #1–#22 are closed/merged; no open PR returned by the repository listing at this review.
- Main tree has 58 entries. Twenty remote branches were listed; none was marked protected. Main branch protection/required checks are not enabled.
- The v1.4 Blueprint Pack is preserved under docs/source-of-truth.
- The v1.5 Canonical Master ERD is present: 81 entities, 156 relationship pairs and 10 draw.io pages.
- The initial Prisma schema is present: 81 models, 180 FK relation definitions and 29 enums. PR #22 adds 24 organization-scoped composite relation fields in 13 child models.
- Prisma 7.10.1 format, validate and generate were successfully run in a contributor-reported local environment on 19 November 2026 with Node.js 24.22.0 and npm 11.19.1. npm ci and git diff --check also passed; npm audit reported zero vulnerabilities. These are not CI results.
- The apps/api, apps/customer-web, apps/control-console, packages/shared and tests directories contain README placeholders only. There are no application manifests in those directories and no runnable application implementation in the current main tree.
- No prisma/migrations directory, generated initial migration, docker-compose/local-service orchestration file, GitHub Actions workflow or automated test files are present in the current main tree.
- Contributor-reported and screenshot-verified local inspection on 19 November 2026: database `nuweraa`, zero application tables, no `public._prisma_migrations`, PostgreSQL 18.7, `nuweraa_app` role present with non-superuser privileges, database CONNECT and public-schema USAGE/CREATE true, and Prisma SELECT connection successful. This does not authorize destructive use of that database; migration replay must use a separate disposable database.

## 2. Current priority gaps and gates

| Priority | Finding | Required action / exit gate |
|---|---|---|
| P0 | PostgreSQL migration baseline is absent. | Review schema/open items; generate the first migration; replay it on a disposable PostgreSQL database; record exact versions and evidence. Do not reset an existing/shared database. |
| P0 | Tenant isolation is only partially represented in Prisma relations. | PR #22 covers 24 composite relations. Review the remaining 61 ownership-chain edges and the SupportTicket tenant-to-organization creator consistency rule; approve the database-side enforcement strategy and run two-tenant negative plus same-tenant positive tests. |
| P0 | No runnable customer identity/tenant security implementation. | Member 01 and affected owners must implement server-derived tenant context, Role + Scope + Permission, default deny and tenant lifecycle/access gates; prove API/query behavior with negative tests. |
| P1 | Shared application foundation is absent. | Create React/Vite/TypeScript customer-web and control-console packages, NestJS modular-monolith API, shared contracts, environment handling, health/readiness and reproducible workspace scripts. |
| P1 | Detailed API and cross-member contracts remain incomplete. | Define actor/tenant context, errors/validation, pagination, audit/event envelopes, notification, subscription eligibility and AI adapter contracts before dependent feature integrations. |
| P1 | No automated CI/test harness. | Add CI for install, Prisma validation, typecheck/build, unit and integration/security tests once runnable package commands exist. |
| P1 | Main/feature branches are unprotected. | Configure PR review and required checks once CI is stable; create implementation branches from current main. |
| P1 | Candidate SQL contains unapproved invariants. | Review each CHECK/partial unique index against ERD clarifications and SCHEMA_REVIEW_AND_OPEN_ITEMS.md. Do not execute the candidate file wholesale. |
| P1 | Current implementation roadmap gates are not met. | Complete Phase 2 database/infrastructure exit criteria and Phase 3 security/tenancy exit criteria before Phase 4 parallel domain implementation. |
| P2 | 42 PlantUML diagrams are statically inventoried but not compiler-rendered/visually inspected. | Compile/render and review all 42 diagrams; update evidence only after completion. |
| P2 | Detailed Control Layer workflows and complete RTM are incomplete. | Add versioned derived documents after implementing the resolved decisions; preserve the archived source ZIP byte-for-byte. |
| P2 | Production configuration remains deferred. | Keep hosting, production email, managed secrets, monitoring/runbook, full retention schedule and exact commercial values as explicit gates per the open-decision register. |

## 3. Database status

- Canonical logical ERD: static model and PDF render checks recorded as PASS in the ERD reports.
- Prisma source reconciliation: 81/81 models, 180/180 FK mappings and 156/156 relationship pairs recorded as PASS.
- PR #22: merged; Prisma schema contains the first 24 organization-scoped composite relation changes.
- Prisma CLI: local contributor-reported PASS for format, validate and generate on 19 November 2026.
- PostgreSQL migration generation/replay: NOT RUN.
- Remaining tenant ownership-chain design: pending review/approval.
- Candidate SQL invariants: not approved for execution.
- Two-tenant database negative/positive tests: NOT RUN.

A Prisma schema relation and a PostgreSQL constraint installed by migration are different validation layers. Local Prisma validate/generate does not prove that the actual database rejects cross-tenant writes.

## 4. UML and source integrity

- Source ZIP audit records 59/59 manifest-listed payload files matching recorded byte counts and SHA-256 hashes.
- 42 standalone PlantUML files; 40 embedded v1.3 blocks match standalone files exactly.
- Static marker/typo/duplicate-content checks are recorded in the source audit.
- Actual PlantUML compilation/rendering and full visual inspection remain open.
- The v1.5 Master ERD has a separate 10-page PDF render/visual-inspection verification record. This does not validate the 42 PlantUML diagrams.

## 5. Decision and approval provenance

- The 15 v1.2 decision groups remain closed; do not reopen them without an explicit project-owner request.
- D-032–D-052 are recorded in the 18 November 2026 finalization decision log.
- CL-OPEN-01 and CL-OPEN-02 are closed as policy decisions by D-033 and D-034; implementation/tests remain required.
- CL-OPEN-03, CL-OPEN-09 and CL-OPEN-10 remain partially deferred; CL-OPEN-12 remains a verification gate.
- D-052 records supervisor/team approval as user-reported. Supporting minutes, approval email or signed evidence are not attached to the repository; do not describe it as independently evidenced.
- This gap register is a derived engineering status document and does not alter the approved source pack or project decisions.

## 6. Implementation and parallelization conclusion

Full five-member feature implementation is **not yet unblocked**. Bounded preparation work (contracts, interface design, synthetic fixtures, test matrices and non-conflicting scaffold preparation) may proceed in parallel. Domain implementation that depends on the shared database, API, authorization or tenant context must wait for the Phase 2 and Phase 3 exit gates.

See [Implementation Readiness and Parallelization](IMPLEMENTATION_READINESS_AND_PARALLELIZATION_2026-11-19.md) and [Dependency-Ordered Implementation Plan](IMPLEMENTATION_SEQUENCE.md).


## 7. Local database inspection update — 19 November 2026

The local `nuweraa` database is now classified as empty of application tables and without a Prisma migration history, based on read-only pgAdmin checks and a successful Prisma SELECT test reported by the contributor. This closes only the inspection prerequisite; initial migration generation/replay and two-tenant database tests remain open. Preserve the existing database and use a separate disposable database for replay.

See [Accelerated Development Start Pack](ACCELERATED_DEVELOPMENT_START_PACK_2026-11-19.md) for the five-member action breakdown and safe migration procedure.
