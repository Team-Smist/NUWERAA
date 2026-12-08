# DEMO 13 — Reports & Audit Evidence

**Primary owner:** Member 04 reports/exports/audit views; M01 DB; M02 auth; all domain owners emit audit events  
**Target milestone:** 13/15  
**Status at v1.7 package creation:** Not Started as an accepted demo unless separate evidence is linked. This guide is a build specification, not implementation evidence.

## 1. Objective

Demonstrate scoped report generation/export and an inspectable audit trail with masking, expiry and tenant isolation.

## 2. Actors and permissions

Customer Super Admin/Admin/Team Leader/Member see only reports/audit information permitted by approved role blueprints; platform audit oversight is a separate Control Console permission.

## 3. Prerequisites and dependencies

Real KPI/source/alert data; audit event conventions; role/scope; storage/download boundary; export policy (including sync/async threshold and link expiry) from approved blueprint.

## 4. Frontend — screens, components and states

- Report builder/list with permitted filters and preview.
- Export progress: queued/running/completed/failed; no fake completed link.
- Audit explorer with event type, actor, time, resource and safe summary; sensitive fields masked.
- Download page/link with explicit expiry and access-denied/expired states.
- Platform audit oversight is separate and must not expose customer payloads to unauthorized support roles.

## 5. Backend/API — logical contract examples

- Logical examples: GET /customer/reports, POST /customer/exports, GET /customer/exports/{id}, GET /customer/audit-events.
- Server applies tenant and scope filters before report aggregation/export; output masks sensitive fields.
- Follow approved synchronous row limit (10,000) and async behavior above limit; download link expires after 15 minutes where specified.

## 6. Persistence and data ownership

AuditEvent canonical model; export/report job metadata and safe storage reference only if approved by canonical model. Member 04 owns event convention/views; each domain emits its own mutation facts; Member 01 owns schema/invariants.

## 7. Step-by-step implementation guide

1. Agree audit envelope and event taxonomy with M01/M02 and domain owners; no competing AuditEvent schema.
2. Implement domain mutation event emission at transaction boundaries in each owning service.
3. Build role-scoped audit query and masking policy; filter in database/service before serialization.
4. Implement report preview and export request; enforce row limit and async workflow where approved.
5. Generate short-lived download access (15 minutes where blueprint specifies); re-check actor/scope at download time.
6. Ensure suspended tenant blocks private exports/evidence according to approved lifecycle policy.
7. Add tampering, expiry, masking, cross-tenant and export-size tests.
8. Run browser flow for report creation, audit inspection and expired link.

## 8. Security and data-integrity controls

- Enforce authorization in NestJS/service/query layers, not only in React route guards.
- Derive tenant, organization, Team, actor and scope from authenticated server context.
- Use default-deny Role + Scope + Permission; reject unknown actions and missing context.
- Validate all identifiers and state transitions; protect against IDOR and cross-tenant access.
- Emit audit facts for sensitive mutations using the agreed shared event contract.
- Do not leak secrets, raw credentials, MFA seeds, invitation tokens or sensitive data in logs/errors.
- Follow the exact role powers and lifecycle rules in the approved blueprints; no UI affordance creates authority.

## 9. Automated verification — required tests

- [ ] Audit actor/resource/tenant/scope fields are consistent.
- [ ] No secret/password/MFA token or prohibited raw personal data appears in audit output.
- [ ] Cross-tenant and out-of-scope audit queries denied.
- [ ] Sensitive columns masked by role.
- [ ] At/under 10,000 row sync boundary and above-boundary async behavior correct.
- [ ] Expired link and revoked permission deny download.
- [ ] Suspended tenant cannot access private export/evidence.

## 10. Browser demonstration script

As Admin, generate a scoped report and inspect audit events. Attempt to access another Team's export and reuse an expired download link; both are denied. Show masked fields and a platform audit view with only approved metadata.

## 11. Evidence checklist

- [ ] Audit schema/contract and producer matrix
- [ ] Masking/scope tests
- [ ] Export threshold/expiry tests
- [ ] Disposable DB and worker job evidence
- [ ] Browser report/audit/download evidence

## 12. Definition of Done

Reports and audit are persisted, scoped, masked and expiring according to approved requirements; no unauthorized export path remains.

## 13. Owner boundaries and handoff

Member 04 reports/exports/audit views; M01 DB; M02 auth; all domain owners emit audit events. Cross-member dependencies must be recorded in `06_SHARED_WORKFLOW/CROSS_MEMBER_DEPENDENCY_REGISTER_v1.7.md`. Any database change request goes to Member 01; any shared AuthN/AuthZ change is coordinated with Member 02; AuditEvent convention changes go through Member 04.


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
