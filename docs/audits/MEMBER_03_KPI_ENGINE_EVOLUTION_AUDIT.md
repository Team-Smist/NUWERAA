# Member 03 — KPI Engine & Lifecycle Persistence Review

**PR:** [#36](https://github.com/Team-Smist/NUWERAA/pull/36)  
**Branch:** `feature/member-03-kpi-engine-lifecycle`  
**Latest synchronized head:** `a921b1fe77648a0acc683bd3e0ffe4a5b4f8e6c9`  
**Synchronization base:** `c74de237fb718dfd8db886d39a505db7edbe73e6`  
**Previous feature head:** `db0920a0fb3820c204c8236eb7bb988afa5325a5`  
**Review date:** 2026-11-30  
**Review status:** **POST-SYNCHRONIZATION CI PENDING**

## 1. Current review summary

The KPI engine correction cycle validates threshold direction/operator consistency, rejects invalid and future-dated observations, preserves transactional persistence, and enforces the shared server-resolved customer actor contract with permission and assignment-scope checks.

The feature branch was synchronized with `main` through successive two-parent merge commits. The latest synchronization commit `a921b1fe77648a0acc683bd3e0ffe4a5b4f8e6c9` has `c74de237fb718dfd8db886d39a505db7edbe73e6` as its first parent and the previous feature head as its second parent. The synchronization checks found no overlapping changed paths: the main-side changes were limited to generated `docs/project-control/*` status documents, while the KPI feature changes remained in their own paths.

GitHub Actions CI run #52 passed on synchronized head `a921b1fe77648a0acc683bd3e0ffe4a5b4f8e6c9`, including Prisma validation, workspace typecheck, workspace build and tests. The run used PR base `ac4eb1630e448698cf8f97bcdca431be3cf72d78`. Since that run, `main` has received only generated project-status document updates; GitHub reports the PR merge state as `clean` and mergeable. A fresh CI run will be required if this audit document itself is updated.

## 2. Findings and remediation status

| Finding | Current status | Evidence / disposition |
|---|---|---|
| F-01 — Role + Scope + Permission | **Service-layer enforcement implemented; no HTTP endpoint exposed** | Lifecycle methods require the shared `ResolvedCustomerActorContext`, `ADMINISTER` for evaluation and `VIEW` for history, organization membership and role-specific assignment scope. This PR adds no KPI controller or HTTP route, so these methods are not exposed as an unauthenticated API. When the identity/authentication module is integrated, any controller must inject only the server-resolved context and must never accept actor, tenant, organization, role or scope from request input. |
| F-02 — KPIBreach immutability | **Service path verified** | `KpiBreachService` creates new breach rows only; no update/upsert/delete mutation was found in the changed implementation paths. Alert lifecycle remains separate. This is application-path verification, not a database trigger guarantee. |
| F-03 — Direction/operator and threshold consistency | **Corrected; prior CI passed** | Direction is authoritative; operator/inclusivity must match direction. Unsupported modes, non-finite values, invalid percentage bounds and contradictory threshold ordering become `PROCESSING_ERROR`, not a KPI performance status. |
| F-04 — Future-dated observations | **Corrected; prior CI passed** | Invalid timestamps and observations later than `evaluationTime` are rejected before freshness and formula processing; regression tests are included. |
| F-05 — Canonical schema / physical schema boundary | **Header accurately marks an implementation draft; no migration added** | Repository database records identify the user-approved v1.5 Canonical Master ERD as the Prisma derivation baseline and report 81/81 models, 180/180 FK mappings and 156/156 relationship-pair reconciliation. The Prisma file remains an initial physical-schema draft; migration generation/replay and PostgreSQL tenant-integrity tests are separate database-foundation gates. This PR does not change the schema model or generate/apply a migration. |
| F-06 — Transactional persistence | **Implemented** | Observation, status, breach and audit persistence remain within one Prisma transaction; persistence failures propagate. |
| F-07 — Trusted actor identity | **Service contract enforced; HTTP authentication integration remains downstream** | Customer actor identity and scopes come from the shared resolved context; membership is checked against the organization. No HTTP endpoint is exposed by this PR. The future identity module must construct the context from verified authentication and authorization state. |
| F-08 — Payment mock production isolation | **Production guard retained; prior CI passed** | Production guards remain in the mock provider and module registration. No claim is made that this mock is a production payment implementation. |

## 3. Code changes made in this correction cycle

- `apps/api/src/kpi/kpi-engine.service.ts`
  - Rejects malformed and future-dated observation timestamps.
  - Validates KPI direction, comparison operator, inclusivity, threshold mode, finite values, percentage bounds and threshold ordering.
  - Converts invalid threshold configuration into `PROCESSING_ERROR`.
- `apps/api/src/kpi/kpi-engine.service.spec.ts`
  - Adds regression coverage for future observations, direction/operator conflicts, invalid threshold ordering and invalid percentage thresholds.
  - Aligns exclusive boundary fixtures with configured comparison operators.
- `apps/api/src/kpi/kpi-evaluation-lifecycle.service.ts`
  - Uses the shared `ResolvedCustomerActorContext`.
  - Requires `ADMINISTER` for user-triggered evaluation and `VIEW` for evaluation-history retrieval.
  - Enforces assignment scope for Super Admin, Admin, Team Leader and Member contexts.
  - Restricts tenant batch evaluation and audit-history retrieval to authorized assignments for customer actors.
  - Requires the exact allowlisted system actor key for internal system execution.
- `apps/api/src/kpi/kpi-evaluation-lifecycle.spec.ts`
  - Adds missing-permission and out-of-scope regression tests for evaluation and history access.
- `prisma/schema.prisma`
  - Keeps the physical schema explicitly labelled as an implementation draft; no schema model or migration change is introduced by this PR.
- `docs/audits/MEMBER_03_KPI_ENGINE_EVOLUTION_AUDIT.md`
  - Records the final correction and branch-synchronization evidence without claiming unverified approval.

## 4. Branch synchronization and final verification

**Completed synchronization:**
- Latest `main`: `91f07e2eb900bf1df4c06c0292e63092b033958f`
- Previous feature head: `008cd0589bedb4218288ef4019b4ff562ae33c09`
- New merge commit: `75e9ecb1a1c6314f1b38fc85154620bc5e6ab6ff`
- Compare status: **ahead**
- Ahead / behind: **19 / 0**
- The merge commit was created with both parent commits and the feature branch reference was advanced with an expected-head check; no force update was used.

**Current verification:** GitHub Actions CI run #52 passed on synchronized head `a921b1fe77648a0acc683bd3e0ffe4a5b4f8e6c9`. The current PR compare shows the feature branch ahead of `main` with only generated project-status documents on the base side; GitHub's pull-request merge state is `clean`. The full workflow must be rerun if any subsequent commit changes the PR head.

## 5. Merge decision

The KPI implementation corrections and service-layer authorization are retained. The KPI lifecycle remains internal to the NestJS module in this PR; no HTTP route exposes it before the authentication module supplies a trusted context. The Prisma schema remains a draft derived from the approved ERD, and this PR does not introduce a migration.

**Final approval is pending review of the latest PR head and its successful CI evidence.** The KPI code was verified by CI run #52 on synchronized head `a921b1fe77648a0acc683bd3e0ffe4a5b4f8e6c9`; the remaining base-side differences are generated project-status documents only. If the audit document is changed again, rerun CI on the new head before merging.
