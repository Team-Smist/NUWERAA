# DEMO 08 — Semantic Field Mapping

**Primary owner:** Member 02 semantic mapping; Member 01 DB owner; Member 03 consumes mapping  
**Target milestone:** 08/15  
**Status at v1.7 package creation:** Not Started as an accepted demo unless separate evidence is linked. This guide is a build specification, not implementation evidence.

## 1. Objective

Demonstrate explicit mapping from physical source fields to approved semantic variables, with validation and versioned approval before KPI use.

## 2. Actors and permissions

Customer Admin configures mapping within authorized scope; Team Leader can consume resulting KPI views but cannot change semantic mapping.

## 3. Prerequisites and dependencies

Validated active Data Source and accepted import batch; approved semantic variable catalog; DB/Auth gates; #40 shared mapping logic.

## 4. Frontend — screens, components and states

- Source schema/field discovery view with physical field name, detected type and sample masked values.
- Semantic variable catalog with approved names, descriptions, expected type/unit and required/optional status.
- Mapping editor with one-to-one/multiplicity constraints from approved model, type compatibility and required variable warnings.
- Validation preview and mapping version/status; explicit submit/approve activation workflow as specified by blueprint.
- Diff/history view for mapping changes; show downstream KPI impact.

## 5. Backend/API — logical contract examples

- Logical examples: GET /customer/semantic-variables, GET /customer/data-sources/{id}/fields, POST /customer/data-sources/{id}/mappings, POST /customer/mappings/{id}/validate, POST /customer/mappings/{id}/activate.
- Exact routes and lifecycle must be checked against current repository and approved mapping requirements.
- Server validates field ownership, type/unit compatibility, duplicate mappings and source activation eligibility.

## 6. Persistence and data ownership

Canonical SemanticVariable/PhysicalField/Mapping entities or approved equivalents. Mapping versions and approval/activation state must follow canonical ERD; Member 01 alone implements schema changes.

## 7. Step-by-step implementation guide

1. Read the canonical semantic variable list and data-source mapping requirements; do not invent KPI-specific semantic names.
2. Expose physical field discovery from accepted source/import batch with masked samples.
3. Build mapping editor and show required variables/type/unit compatibility.
4. Implement deterministic server-side validation and reject duplicate/incompatible mappings.
5. Persist mapping version and status using approved model; do not mutate a mapping version already used for KPI history if canonical model requires versioning.
6. Gate activation on source ACTIVE, accepted data quality and mapping validation.
7. Notify Member 03 of exact mapping output contract and version identifiers.
8. Test invalid type/unit, missing required field, duplicate mapping and cross-tenant access.

## 8. Security and data-integrity controls

- Enforce authorization in NestJS/service/query layers, not only in React route guards.
- Derive tenant, organization, Team, actor and scope from authenticated server context.
- Use default-deny Role + Scope + Permission; reject unknown actions and missing context.
- Validate all identifiers and state transitions; protect against IDOR and cross-tenant access.
- Emit audit facts for sensitive mutations using the agreed shared event contract.
- Do not leak secrets, raw credentials, MFA seeds, invitation tokens or sensitive data in logs/errors.
- Follow the exact role powers and lifecycle rules in the approved blueprints; no UI affordance creates authority.

## 9. Automated verification — required tests

- [ ] Unknown semantic variable rejected.
- [ ] Type/unit mismatch rejected unless approved conversion exists.
- [ ] Duplicate physical/semantic mapping constraints enforced.
- [ ] Unvalidated mapping cannot feed KPI calculation.
- [ ] Mapping change preserves historical traceability/version semantics.
- [ ] Out-of-scope Admin cannot read/update mapping.

## 10. Browser demonstration script

Admin selects an accepted source, maps physical columns to approved semantic variables, validates mapping, sees a deliberate type mismatch fail, corrects it and activates the mapping. Team Leader then sees the mapped source as eligible for KPI processing.

## 11. Evidence checklist

- [ ] Semantic catalog source/version
- [ ] Mapping contract and validation tests
- [ ] Persistence/version tests
- [ ] Cross-member contract acknowledgement by M03
- [ ] Browser screenshots/video and audit

## 12. Definition of Done

Mappings are explicit, validated, persisted/versioned and only approved active mappings feed KPI processing.

## 13. Owner boundaries and handoff

Member 02 semantic mapping; Member 01 DB owner; Member 03 consumes mapping. Cross-member dependencies must be recorded in `06_SHARED_WORKFLOW/CROSS_MEMBER_DEPENDENCY_REGISTER_v1.7.md`. Any database change request goes to Member 01; any shared AuthN/AuthZ change is coordinated with Member 02; AuditEvent convention changes go through Member 04.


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
