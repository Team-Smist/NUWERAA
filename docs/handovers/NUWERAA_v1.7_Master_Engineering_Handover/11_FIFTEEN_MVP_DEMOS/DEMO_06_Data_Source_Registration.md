# DEMO 06 — Data Source Registration

**Primary owner:** Member 02 data-source domain and Customer Admin interface; Member 01 DB owner; M04 audit  
**Target milestone:** 06/15  
**Status at v1.7 package creation:** Not Started as an accepted demo unless separate evidence is linked. This guide is a build specification, not implementation evidence.

## 1. Objective

Demonstrate an Admin registering an organization-owned data source with secure metadata, supported source type and controlled credential handling.

## 2. Actors and permissions

Customer Admin within assigned OrganizationUnit scope; Super Admin may have broader oversight as approved; platform operators do not use customer data-source UI for normal customer configuration.

## 3. Prerequisites and dependencies

Database/Auth gates; #40 shared data-source contract disposition; #50 runtime follow-up; source grants/secrets/audit contract.

## 4. Frontend — screens, components and states

- Data source list with source type, owner scope, status, last validation and last sync.
- Registration wizard with supported type, display name, source location/configuration and credential entry through secure flow.
- Credential status indicator (configured/not configured/rotation required) but never reveal stored secret.
- Connection test/validation action and safe error display.
- Status badges distinguish DRAFT, PENDING, ACTIVE, FAILED/disabled according to approved source lifecycle; exact states must be confirmed from canonical decisions.

## 5. Backend/API — logical contract examples

- Logical examples: POST /customer/data-sources, GET /customer/data-sources, POST /customer/data-sources/{id}/validate, POST /customer/data-sources/{id}/credentials, POST /customer/data-sources/{id}/activation-request.
- M02 confirms route and source-type contracts; #40 is shared logic, #50 operational runtime.
- Server enforces source ownership scope and secret access permissions; never return credential values.

## 6. Persistence and data ownership

Canonical DataSource, source configuration, SourceAccessGrant/secret reference and audit metadata as approved. M01 owns schema; secret material uses approved secret-management boundary, not plaintext DB fields/logs.

## 7. Step-by-step implementation guide

1. Inspect current source models/contracts and #40/#50 scope; separate pure validation/mapping from real connector execution.
2. Agree supported MVP source types and credential/secret storage boundary before UI.
3. Implement Admin list and registration form using real API.
4. Validate URL/file/source config server-side; protect against SSRF/path traversal and unsafe file references where applicable.
5. Store credential through approved secret boundary; persist only reference/metadata as approved.
6. Implement connection/format validation with clear TESTING/SUCCESS/FAILED semantics; do not report success without actual execution.
7. Implement activation request; only approved validated sources may become ACTIVE.
8. Add audit events and tenant/scope negative tests.

## 8. Security and data-integrity controls

- Enforce authorization in NestJS/service/query layers, not only in React route guards.
- Derive tenant, organization, Team, actor and scope from authenticated server context.
- Use default-deny Role + Scope + Permission; reject unknown actions and missing context.
- Validate all identifiers and state transitions; protect against IDOR and cross-tenant access.
- Emit audit facts for sensitive mutations using the agreed shared event contract.
- Do not leak secrets, raw credentials, MFA seeds, invitation tokens or sensitive data in logs/errors.
- Follow the exact role powers and lifecycle rules in the approved blueprints; no UI affordance creates authority.

## 9. Automated verification — required tests

- [ ] Out-of-scope Admin cannot read/create/update source.
- [ ] Credential never appears in API response, logs, error details or UI.
- [ ] Invalid config and unreachable source produce truthful failure state.
- [ ] No arbitrary URL fetch/SSRF; connector allowlist and network restrictions enforced.
- [ ] Activation denied if validation or mapping prerequisites fail.
- [ ] Cross-tenant source IDs rejected.

## 10. Browser demonstration script

Admin registers a supported source, configures credentials, runs a real validation, sees a truthful result, and requests activation. Show that a Member cannot access the source settings and that secret material is never displayed again.

## 11. Evidence checklist

- [ ] #40/#50 PR/issue links and current acceptance
- [ ] Source contract and secret boundary
- [ ] Actual connector/validation logs redacted
- [ ] Security tests (scope, SSRF, secret leakage)
- [ ] Browser flow and audit events

## 12. Definition of Done

A real source configuration is persisted and validated using an approved connector/secret boundary; no fake TESTING/SUCCESS state.

## 13. Owner boundaries and handoff

Member 02 data-source domain and Customer Admin interface; Member 01 DB owner; M04 audit. Cross-member dependencies must be recorded in `06_SHARED_WORKFLOW/CROSS_MEMBER_DEPENDENCY_REGISTER_v1.7.md`. Any database change request goes to Member 01; any shared AuthN/AuthZ change is coordinated with Member 02; AuditEvent convention changes go through Member 04.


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
