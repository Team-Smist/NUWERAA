# NUWERAA Clean Rebuild – Repository and Specification Gap Register

**Latest status review:** 19 November 2026  
**Repository:** Team-Smist/NUWERAA  
**Verified main before this documentation PR:** 48d646036f2c5b3e4296dabba9e84cc691a2435e (PR #23 merge)  
**Review type:** Read-only GitHub repository audit plus contributor-reported local Prisma command results. No PostgreSQL migration, application runtime, API/security test, CI run or PlantUML compile is claimed.

## 1. Current repository state

- Private repository; default branch main.
- Latest verified main commit is 0cf9ef8, the merge commit for PR #33. PR #32 and PR #33 are merged; PR #32 introduced the shared workspace and PR #33 fixed Vite development loading of the shared package.
- The main branch contains the initial shared application scaffold and CI workflow. Branch-protection configuration was not re-audited in this status update.
- The v1.4 Blueprint Pack is preserved under docs/source-of-truth.
- The v1.5 Canonical Master ERD is present: 81 entities, 156 relationship pairs and 10 draw.io pages.
- The initial Prisma schema is present: 81 models, 180 FK relation definitions and 29 enums. PR #22 adds 24 organization-scoped composite relation fields in 13 child models.
- Prisma 7.10.1 format, validate and generate were successfully run in a contributor-reported local environment on 19 November 2026 with Node.js 24.22.0 and npm 11.19.1. npm ci and git diff --check also passed; npm audit reported zero vulnerabilities. These are not CI results.
- The apps/api, apps/customer-web, apps/control-console and packages/shared directories now contain initial workspace packages and starter application code; these were added by PR #32. The Vite development pre-bundling fix for the linked CommonJS shared package was added by PR #33.
- A GitHub Actions workflow and three shared-contract smoke tests are present. CI run #6 passed locked install, Prisma validation, workspace typecheck/build and all three tests.
- No initial Prisma migration has been generated/replayed. No full database integration, authorization/security test suite, background worker, or production local-service orchestration stack is established yet.
- Contributor-reported and screenshot-verified local inspection on 19 November 2026: database `nuweraa`, zero application tables, no `public._prisma_migrations`, PostgreSQL 18.7, `nuweraa_app` role present with non-superuser privileges, database CONNECT and public-schema USAGE/CREATE true, and Prisma SELECT connection successful. This does not authorize destructive use of that database; migration replay must use a separate disposable database.

## 2. Current priority gaps and gates

| Priority | Finding | Required action / exit gate |
|---|---|---|
| P0 | PostgreSQL migration baseline is absent. | Review schema/open items; generate the first migration; replay it on a disposable PostgreSQL database; record exact versions and evidence. Do not reset an existing/shared database. |
| P0 | Tenant isolation is only partially represented in Prisma relations. | PR #22 covers 24 composite relations. Review the remaining 61 ownership-chain edges and the SupportTicket tenant-to-organization creator consistency rule; approve the database-side enforcement strategy and run two-tenant negative plus same-tenant positive tests. |
| P0 | No runnable customer identity/tenant security implementation. | Member 01 and affected owners must implement server-derived tenant context, Role + Scope + Permission, default deny and tenant lifecycle/access gates; prove API/query behavior with negative tests. |
| P1 | Shared application foundation — initial scaffold now complete. | PR #32 provides the NestJS API shell, React/Vite/TypeScript apps, shared contracts, environment example, health/readiness routes, workspace scripts and local guide; PR #33 fixes Vite dev loading. CI and local smoke checks passed. Remaining work is authentication, runtime authorization, domain modules, worker/scheduler and real dependency checks. |
| P1 | Detailed API and cross-member contracts remain incomplete. | Define actor/tenant context, errors/validation, pagination, audit/event envelopes, notification, subscription eligibility and AI adapter contracts before dependent feature integrations. |
| P1 | CI/test baseline exists; integration/security coverage is still incomplete. | GitHub Actions CI now runs install, Prisma validation, typecheck/build and three shared-contract smoke tests (latest run #6 passed). Add unit, database integration, API authorization, tenant-isolation and end-to-end tests as feature modules are implemented. |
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

Full five-member database-dependent feature implementation is **not yet unblocked**. The shared application scaffold and its initial CI/runtime checks are now complete, so members can build on one common workspace. However, the initial PostgreSQL migration/tenant ownership review and Member 01 Phase 3 security/tenancy acceptance gate remain open. Members may continue bounded independent logic, fixtures, tests and non-conflicting module preparation; integration that relies on database schema, authenticated tenant context or authorization must wait for the relevant exit gates.

See [Implementation Readiness and Parallelization](IMPLEMENTATION_READINESS_AND_PARALLELIZATION_2026-11-19.md) and [Dependency-Ordered Implementation Plan](IMPLEMENTATION_SEQUENCE.md).


## 7. Local database inspection update — 19 November 2026

The local `nuweraa` database is now classified as empty of application tables and without a Prisma migration history, based on read-only pgAdmin checks and a successful Prisma SELECT test reported by the contributor. This closes only the inspection prerequisite; initial migration generation/replay and two-tenant database tests remain open. Preserve the existing database and use a separate disposable database for replay.

See [Accelerated Development Start Pack](ACCELERATED_DEVELOPMENT_START_PACK_2026-11-19.md) for the five-member action breakdown and safe migration procedure.


## 8. Post-PR #32/#33 status update — 19 November 2026

The original repository snapshot above predates the shared scaffold merges. This update is authoritative for the current main branch:

- Current main is 0cf9ef887214c81f8e74e8c38894e6355a4fbe38 (PR #33 merge).
- PR #32 merged the initial NestJS API, Customer Web, Control Console, shared TypeScript package, workspace scripts, smoke tests, local guide and CI workflow.
- PR #33 merged the Vite development dependency optimization fix into both frontend Vite configs, resolving the blank-page named-export error in development.
- [CI run #6](https://github.com/Team-Smist/NUWERAA/actions/runs/44474159002) passed install, Prisma validation, workspace typecheck, all app builds and three shared-contract tests.
- Contributor screenshots confirm local npm test 3/3, NestJS API startup, API liveness JSON response, and both frontend starter screens rendering at ports 5173 and 5174.
- These results close the initial shared-workspace scaffold/CI/smoke-check gap only. They do not close the PostgreSQL migration, tenant ownership, authentication/MFA, API authorization, Phase 3 security/tenancy or full Phase 4 implementation gates.
- The local nuweraa database remains empty of application tables and without Prisma migration history based on read-only inspection. Preserve it; use a separate disposable database for migration replay.

See [Shared Foundation Verification Record](../development/SHARED_FOUNDATION_VERIFICATION_2026-11-19.md) for exact evidence and limits.
