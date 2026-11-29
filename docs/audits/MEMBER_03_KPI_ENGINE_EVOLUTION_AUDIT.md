# Member 03 — KPI Engine & Lifecycle Persistence Review

**PR:** [#36](https://github.com/Team-Smist/NUWERAA/pull/36)  
**Branch:** `feature/member-03-kpi-engine-lifecycle`  
**Code revision reviewed:** `755928a54fd249c1d7fc4e91aac24092deb21e68`  
**Review date:** 2026-11-30  
**Review status:** **CHANGES REQUIRED — NOT READY TO MERGE**

This report supersedes earlier merge-readiness statements in this file. Historical commit references below are retained only as implementation history; they are not evidence that the current PR head is approved.

## 1. Current review summary

The latest corrections add deterministic threshold configuration validation, reject invalid/future-dated observations, and enforce server-resolved customer actor permissions and assignment scopes at the KPI lifecycle service layer.

The current code revision completed **GitHub Actions CI run #46 successfully**. The run passed Prisma schema validation, workspace typecheck, workspace build and the full configured test step. This verification applies to commit `755928a54fd249c1d7fc4e91aac24092deb21e68`.

## 2. Findings and remediation status

| Finding | Current status | Evidence / remaining gate |
|---|---|---|
| F-01 — Role + Scope + Permission authorization | **Partially addressed** | Lifecycle service now requires `ResolvedCustomerActorContext`, checks `ADMINISTER` for evaluation and `VIEW` for history, validates organization membership, and enforces role-specific assignment scope. The PR still has no authenticated KPI controller/API boundary. Any future endpoint must receive this context only from the server-side authentication/authorization guard, never from request input. |
| F-02 — KPIBreach immutability | **Service path verified** | `KpiBreachService` creates new breach rows only; no update/upsert/delete mutation was found in the PR's changed implementation files. Alert lifecycle remains separate. This is application-path verification, not a database trigger guarantee. |
| F-03 — Direction/operator and threshold consistency | **Corrected; CI passed** | Direction is authoritative; supported comparison operators must match direction and inclusivity. Threshold values must be finite, percentage values must be within 0–100, and threshold ordering is validated. Invalid configuration is returned as a processing error rather than a KPI performance status. |
| F-04 — Future-dated observations | **Corrected; CI pending** | Invalid timestamps and observations later than `evaluationTime` are rejected as processing errors before freshness or formula evaluation. Regression tests were added. |
| F-05 — Canonical schema version | **Declaration corrected; model reconciliation open** | The unapproved v1.5 canonical-version claim was removed from the schema header. The physical schema still requires reconciliation against the project's approved canonical model before schema/migration approval. No migration was generated or applied. |
| F-06 — Transactional persistence | **Existing implementation retained** | Observation, status, breach and audit persistence remain inside one Prisma transaction; write failures propagate. |
| F-07 — Trusted actor identity | **Partially addressed** | Customer context is now the shared resolved actor contract; actor membership is checked against the organization and audit actor identity is taken from `actorId`. API guard construction and integration must still be verified when the identity module is integrated. |
| F-08 — Payment mock production isolation | **Existing implementation retained** | Production guards remain in the mock provider and module registration. Fresh CI verification is still required. |

## 3. Code changes made in this correction cycle

- `apps/api/src/kpi/kpi-engine.service.ts`
  - Rejects malformed and future-dated observation timestamps.
  - Validates KPI direction, comparison operator, inclusivity, threshold mode, finite values, percentage bounds and threshold ordering.
  - Converts invalid threshold configuration into `PROCESSING_ERROR`.
- `apps/api/src/kpi/kpi-engine.service.spec.ts`
  - Adds regression coverage for future observations, direction/operator conflicts, invalid threshold ordering and invalid percentage thresholds.
  - Aligns exclusive boundary fixtures with their configured comparison operators.
- `apps/api/src/kpi/kpi-evaluation-lifecycle.service.ts`
  - Uses the shared `ResolvedCustomerActorContext`.
  - Requires `ADMINISTER` for user-triggered evaluation and `VIEW` for evaluation-history retrieval.
  - Enforces assignment scope for Super Admin, Admin, Team Leader and Member contexts.
  - Restricts tenant batch evaluation and audit-history retrieval to authorized assignments for customer actors.
- `apps/api/src/kpi/kpi-evaluation-lifecycle.spec.ts`
  - Adds missing-permission and out-of-scope regression tests for evaluation and history access.
- `prisma/schema.prisma`
  - Removes the unsupported canonical-version declaration and explicitly marks the schema as an implementation draft pending reconciliation.
- `apps/api/src/kpi/kpi-evaluation-lifecycle.service.ts`
  - Requires the exact allowlisted system actor key before accepting an internal system execution context.
- `docs/audits/MEMBER_03_KPI_ENGINE_EVOLUTION_AUDIT.md`
  - Replaces stale merge-ready conclusions and machine-specific file links with this portable review record.

## 4. Branch synchronization and verification gates

The feature branch is still diverged from `main`. The latest comparison after the correction commits reports:

- **17 commits ahead**
- **28 commits behind**
- **Comparison status: diverged**

The branch must be synchronized with the latest `main` using the repository's agreed merge/rebase workflow. This review environment does not provide a safe branch-update operation that can resolve the package lockfile, Prisma schema, application module and other concurrent changes without a local conflict-resolution and test cycle. No force update or speculative merge was performed.

Before merge, the owner must:

1. Synchronize `feature/member-03-kpi-engine-lifecycle` with the latest `main`.
2. Resolve conflicts while preserving the reviewed KPI corrections and the approved canonical model.
3. Confirm the KPI lifecycle is invoked only with a server-resolved actor context; do not expose an unauthenticated controller.
4. Run workspace typecheck, build, API Jest tests, root tests, Prisma validation and the full GitHub Actions workflow on the final synchronized head.
5. Review the final commit and confirm all checks pass.

## 5. Final decision

**REQUEST CHANGES — DO NOT MERGE THIS REVISION YET.**

The threshold and observation corrections have been committed, and CI run #46 passed on the reviewed code revision. Service-layer permission/scope enforcement has been added. However, the authenticated API boundary is not present in this PR, canonical schema reconciliation remains open, and the branch is 28 commits behind `main`.

A green CI run from an earlier commit, or GitHub's mergeable flag alone, is not sufficient evidence for approval.
