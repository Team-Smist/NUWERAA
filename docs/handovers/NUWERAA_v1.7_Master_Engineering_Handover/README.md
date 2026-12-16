# NUWERAA v1.7 — Master Engineering Handover Package

**Package revision:** 1.7  
**Prepared:** 06 December 2026  
**Project:** NUWERAA — AI-Enabled Unified Multi-Source KPI Dashboard Platform  
**Team:** SMIST, University of Moratuwa  
**Target:** Integrated, demonstrable MVP by 02 January 2027  
**Package type:** Full documentation/design/engineering handover; application source code remains in the private GitHub monorepo.

## What changed in v1.7

The principal update is the work distribution and delivery sequence:

- Member 01 is the sole implementation owner for database-definition/database-change artifacts.
- Member 02 owns shared Authentication & Authorization for customer `User` and platform `PlatformOperator`.
- After the Database and Authentication Handover Gates are accepted, five integrated interface workstreams begin:
  - M01 — Customer Super Admin.
  - M02 — Customer Admin.
  - M03 — Customer Team Leader.
  - M04 — Customer Member.
  - M05 — Control Console.
- Existing domain accountability remains with the approved domain owner.
- The 33-day plan is replaced by a remaining 27-day roadmap from 07 December 2026 to 02 January 2027.
- Current live GitHub evidence and open PR/issue disposition are included as a dated snapshot.

## Start here

1. `00_START_HERE/NUWERAA_v1.7_EXECUTION_ADDENDUM.md`
2. `00_START_HERE/CURRENT_PROJECT_STATE.md`
3. `00_START_HERE/SOURCE_PRECEDENCE_AND_TERMS.md`
4. `00_START_HERE/MASTER_PROJECT_RULES_v1.6.md` — approved baseline; retained unchanged.
5. `01_GOVERNANCE/DECISION_LOG_D032_D052_APPROVED.md` — do not reopen closed decisions without change control.
6. `05_MEMBER_WORK_PACKS/` — revised member responsibilities and interface assignments.
7. `06_SHARED_WORKFLOW/ENGINEERING_OPERATING_MODEL_DATABASE_FIRST_FIVE_INTERFACES_v1.7.md`
8. `06_SHARED_WORKFLOW/CROSS_MEMBER_DEPENDENCY_REGISTER_v1.7.md`
9. `06_SHARED_WORKFLOW/EXISTING_PR_AND_BRANCH_DISPOSITION_v1.7.md`
10. `10_EXECUTION_PLAN_2027_01_02/` — revised execution charter, 27-day roadmap and MVP scope.

## Live status and repository authority

- Private repository: https://github.com/Team-Smist/NUWERAA
- Snapshot main SHA: `128e764b44e3ccfa142475949cddd285bafd8fd8`
- Snapshot generated: `2026-12-06T11:48:37.410Z`
- Main CI run #144: completed / success.
- Maintainer-verified release gates: 1/5.
- PR #74 (database-first/five-interface operating model): OPEN / not merged in the snapshot.

The status files in this ZIP are static. Refresh live `main`, Issues, PRs, reviews and CI before implementation decisions. A PR, closed issue, green CI or static UI alone does not prove a feature is accepted.

## Architecture preserved

- Existing monorepo.
- `apps/customer-web`: four customer role experiences.
- `apps/control-console`: platform operator experience.
- `apps/api`: NestJS modular-monolith REST API.
- `packages/shared`: shared TypeScript contracts.
- One canonical Prisma schema and one ordered migration history.
- PostgreSQL.
- Separate customer `User` and platform `PlatformOperator`.
- Server-side Role + Scope + Permission, default deny, MFA, tenant isolation and audit.

## Safety

- Member 01 alone implements database-definition artifacts under v1.7.
- Members 02–05 submit DB change requests; they do not independently edit schema/migrations/invariant SQL/shared DB fixtures.
- Do not generate/apply migrations before blockers and ownership enforcement are reviewed and approved.
- Preserve existing `nuweraa`; disposable PostgreSQL only for migration replay and integration tests.
- Preserve approved v1.2 decisions and canonical model.
- AI remains advisory only.
- Do not claim production readiness unless all release gates are verified.

## Package contents

| Folder | Purpose |
|---|---|
| `00_START_HERE` | v1.7 execution addendum, dated project snapshot, source precedence and baseline rules |
| `01_GOVERNANCE` | Approved decisions, change control and release gates |
| `02_APPROVED_REQUIREMENTS` | Searchable approved requirements and preserved source text |
| `03_CANONICAL_DESIGN` | Approved ERD, canonical design and historical Prisma status |
| `04_CURRENT_IMPLEMENTATION` | v1.7 GitHub baseline and implementation matrix |
| `05_MEMBER_WORK_PACKS` | Updated phased work allocation for Members 01–05 |
| `06_SHARED_WORKFLOW` | v1.7 operating model, dependencies, PR disposition and existing workflow docs |
| `07_TEST_AND_RELEASE_EVIDENCE` | Historical evidence and release gates |
| `08_ORIGINAL_SOURCE_ARCHIVES` | Preserved original uploads and source documents |
| `09_MANIFEST_AND_CHANGELOG` | Changelog, preservation notes, package audit, inventory and SHA-256 |
| `10_EXECUTION_PLAN_2027_01_02` | Updated execution charter, 27-day roadmap, integrated scope and team workflow |
| `11_FIFTEEN_MVP_DEMOS` | 15 full-detail demo build guides, dependency flow, ownership matrix, tests and browser acceptance steps |

## Important limitation

This ZIP updates the engineering handover and execution plan only. It does not modify GitHub, create/update Issues, merge PR #74, change repository permissions, change application source code, alter the Prisma schema, generate/apply migrations, or touch any database.


## Detailed 15-demo build plan

The v1.7.1 supplement adds `11_FIFTEEN_MVP_DEMOS/`. Start with its README index. Each of the 15 demos has its own full implementation guide; these guides describe what to build and how to verify it, not what has already been built. The guides preserve the v1.7 database/Auth gates and Member 01/02 ownership boundaries.
