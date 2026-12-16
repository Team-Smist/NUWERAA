# DEMO 07 — Data Upload & Quality Validation

**Primary owner:** Member 02 data ingestion/quality; Member 01 DB owner; M04 audit  
**Target milestone:** 07/15  
**Status at v1.7 package creation:** Not Started as an accepted demo unless separate evidence is linked. This guide is a build specification, not implementation evidence.

## 1. Objective

Demonstrate a controlled file upload/import and quality validation pipeline that records source data quality outcomes before data is eligible for mapping/KPI processing.

## 2. Actors and permissions

Customer Admin uploads within authorized organization scope; Team Leader/Member may only view approved resulting KPI data, not administer imports unless explicitly specified.

## 3. Prerequisites and dependencies

Data Source Registration; approved file types/size limits; data retention and staging contract; DB/Auth gates; M01 schema ownership.

## 4. Frontend — screens, components and states

- Upload/import wizard with accepted file types, size guidance, source selector and preview.
- Upload progress and explicit processing states (received, validating, accepted/rejected/failed).
- Quality report: row counts, rejected rows, duplicate keys, missing required fields, type/format issues, timestamp anomalies and safe downloadable error report if approved.
- No raw sensitive data in broad logs; preview is masked/scoped according to role.
- Retry/re-upload behavior with idempotency or explicit new batch identity.

## 5. Backend/API — logical contract examples

- Logical examples: POST /customer/data-sources/{id}/uploads, GET /customer/import-batches/{batchId}, GET /customer/import-batches/{batchId}/quality-report.
- Use multipart/streaming only after repository conventions and upload security are confirmed.
- Server validates MIME by content, size, extension policy, encoding, CSV/Excel parser limits and ownership.

## 6. Persistence and data ownership

ImportBatch/staging/quality issue persistence only as supported by canonical model or an approved M01 schema change. Store batch metadata and quality outcomes; raw file storage must use an approved storage boundary and retention policy.

## 7. Step-by-step implementation guide

1. Confirm approved file formats and parser libraries already present; do not add unnecessary duplicate parser packages.
2. Define upload limits, retention, malware scanning/validation and safe storage with security review.
3. Implement authenticated scoped upload; stream to approved storage and create batch record.
4. Parse file safely with bounded memory/row/cell limits; reject malformed or dangerous content.
5. Validate required columns, data types, keys, duplicates, nulls, ranges and timestamps against source contract.
6. Persist validation summary and row-level issue references without exposing sensitive row data.
7. Ensure only accepted/approved batch can proceed to semantic mapping.
8. Implement retry/cancel/idempotency and audit trail.

## 8. Security and data-integrity controls

- Enforce authorization in NestJS/service/query layers, not only in React route guards.
- Derive tenant, organization, Team, actor and scope from authenticated server context.
- Use default-deny Role + Scope + Permission; reject unknown actions and missing context.
- Validate all identifiers and state transitions; protect against IDOR and cross-tenant access.
- Emit audit facts for sensitive mutations using the agreed shared event contract.
- Do not leak secrets, raw credentials, MFA seeds, invitation tokens or sensitive data in logs/errors.
- Follow the exact role powers and lifecycle rules in the approved blueprints; no UI affordance creates authority.

## 9. Automated verification — required tests

- [ ] Oversized/malformed/unsupported files rejected safely.
- [ ] MIME spoofing and path traversal rejected.
- [ ] Duplicate upload/idempotency behavior deterministic.
- [ ] Required fields/types/duplicates/nulls/ranges validated.
- [ ] Rejected batch cannot feed KPI engine.
- [ ] Cross-tenant upload/read/download denied.
- [ ] Quality report is masked and scoped.

## 10. Browser demonstration script

Admin uploads a valid sample file and reviews accepted quality summary. Upload a malformed/duplicate sample and show rejected rows and reasons. Verify neither batch is available to KPI calculation until accepted.

## 11. Evidence checklist

- [ ] Upload security test results
- [ ] Sample fixture and parser test outputs
- [ ] Disposable DB batch/quality persistence tests
- [ ] Redacted quality report browser evidence
- [ ] Storage/retention configuration evidence

## 12. Definition of Done

A real bounded import/quality pipeline persists batch outcomes, blocks invalid data from KPI processing and passes security tests.

## 13. Owner boundaries and handoff

Member 02 data ingestion/quality; Member 01 DB owner; M04 audit. Cross-member dependencies must be recorded in `06_SHARED_WORKFLOW/CROSS_MEMBER_DEPENDENCY_REGISTER_v1.7.md`. Any database change request goes to Member 01; any shared AuthN/AuthZ change is coordinated with Member 02; AuditEvent convention changes go through Member 04.


## Common implementation rules (apply to every demo)

- Use the existing monorepo and the existing `apps/customer-web`, `apps/control-console`, `apps/api`, `packages/shared`, and canonical Prisma schema. Do not create a duplicate frontend, backend, shared package, schema or migration stream.
- Before editing, refresh `main`, inspect the current branch/worktree, relevant modules, package scripts, open PRs, CI and approved contracts. Verify every proposed path and route against the live repository. Paths/routes below are implementation targets and logical contract examples, not claims that they already exist.
- Follow the v1.7 gate sequence: Member 01 is the sole database-definition implementation owner; Member 02 owns shared Authentication & Authorization for customer `User` and platform `PlatformOperator`. Full database-dependent role interface work starts only after both handover gates are accepted.
- Every real feature slice includes browser UI, real API, persistence where required, server-side authorization, positive and negative tests, and browser verification. Mock/static work may support exploration but never counts as acceptance.
- The backend derives actor, tenant, organization, team and scope context from the authenticated server-side session/claims and database relations. Never trust caller-supplied tenant IDs, roles, permissions or scopes.
- Enforce default-deny Role + Scope + Permission, MFA, tenant isolation, audit and approved lifecycle transitions. Keep customer `User` and platform `PlatformOperator` identity domains separate.
- Member 01 alone implements schema/migration/invariant SQL/shared DB fixture changes. Other members submit a documented database change request; do not edit those artifacts directly.
- Never run destructive commands or experimental migrations against the existing `nuweraa` database. Use a disposable PostgreSQL database for migration replay and integration tests. Do not generate/apply migrations until schema blockers and ownership enforcement are reviewed and approved.
- Use restricted deterministic logic for business truth. No unrestricted `eval`, `Function`, arbitrary code execution or unapproved AI authority.
- Record changed paths, commit/PR, commands actually run, pass/fail outputs, DB/environment identity, browser evidence and limitations. A PR merge or green CI alone is not feature completion.
