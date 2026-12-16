# DEMO 04 — Tenant / Organization Onboarding

**Primary owner:** Member 01 (tenant/org domain and DB owner); Member 05 platform operations consumer; Member 02 auth  
**Target milestone:** 04/15  
**Status at v1.7 package creation:** Not Started as an accepted demo unless separate evidence is linked. This guide is a build specification, not implementation evidence.

## 1. Objective

Demonstrate platform-authorized creation and provisioning of a tenant and its customer organization without allowing customer-side users to perform platform provisioning.

## 2. Actors and permissions

Platform Super Admin initiates/approves; Operations Agent may execute only explicitly allowed operational steps; customer Super Admin receives initial invitation after provisioning policy permits.

## 3. Prerequisites and dependencies

Database Handover Gate; PlatformOperator AuthN/AuthZ; Tenant lifecycle and Organization canonical rules; provisioning idempotency; subscription eligibility contract.

## 4. Frontend — screens, components and states

- Control Console tenant list with status, safe metadata and filters.
- Tenant onboarding wizard: approved plan/trial details, organization identity and initial Super Admin invitation target.
- Provisioning progress with PENDING/PROVISIONING/ACTIVE/FAILED states and retry/error reason.
- Tenant detail: lifecycle, organization link, provisioning history and audit events, restricted by platform scope.
- Customer Super Admin sees only their own organization after invitation/activation.

## 5. Backend/API — logical contract examples

- Logical examples: POST /platform/tenants, GET /platform/tenants, GET /platform/tenants/{id}, POST /platform/tenants/{id}/provision, POST /platform/tenants/{id}/retry-provisioning.
- Server checks PlatformOperator role/scope and plan eligibility; tenant ID in URL is an object reference, not proof of access.
- Provisioning operation must be idempotent and must not create duplicate Organization/initial admin on retry.

## 6. Persistence and data ownership

Canonical Tenant, Organization, OrganizationUnit, Team and provisioning attempt records as approved in ERD/schema. Tenant lifecycle remains distinct from subscription/payment state. Member 01 owns schema/migration changes and tenant/organization persistence.

## 7. Step-by-step implementation guide

1. Trace tenant and organization lifecycle rules to approved Control Layer and Super Admin blueprint; do not invent new states.
2. Agree tenant creation/provisioning API contract, initial admin invitation and subscription eligibility with M02/M03/M05.
3. Implement platform authorization for create/view/provision/retry actions.
4. Persist PENDING tenant, provisioning attempt and safe error outcome; apply approved lifecycle transition only.
5. Provision organization and approved initial structure idempotently; ensure one-to-one/ownership constraints as canonical model requires.
6. Create initial customer Super Admin invitation through M02 customer identity service; never create password or bypass MFA.
7. Enforce tenant suspension/access behavior across all protected API queries.
8. Test retry, duplicate request, failure compensation and audit.

## 8. Security and data-integrity controls

- Enforce authorization in NestJS/service/query layers, not only in React route guards.
- Derive tenant, organization, Team, actor and scope from authenticated server context.
- Use default-deny Role + Scope + Permission; reject unknown actions and missing context.
- Validate all identifiers and state transitions; protect against IDOR and cross-tenant access.
- Emit audit facts for sensitive mutations using the agreed shared event contract.
- Do not leak secrets, raw credentials, MFA seeds, invitation tokens or sensitive data in logs/errors.
- Follow the exact role powers and lifecycle rules in the approved blueprints; no UI affordance creates authority.

## 9. Automated verification — required tests

- [ ] Only authorized PlatformOperator can create/provision tenant.
- [ ] Customer Super Admin cannot provision or view another tenant.
- [ ] Retry is idempotent; no duplicate Organization or initial admin.
- [ ] Tenant and Organization linkage obeys canonical constraints.
- [ ] Subscription state does not silently mutate Tenant lifecycle.
- [ ] Suspended tenant is denied access to protected operations.
- [ ] Provisioning and lifecycle changes are audited.

## 10. Browser demonstration script

Platform Super Admin creates a tenant, initiates provisioning, observes persisted status, retries a simulated safe failure idempotently, and verifies that the initial customer Super Admin receives an invitation rather than a pre-created password.

## 11. Evidence checklist

- [ ] Disposable DB persistence and uniqueness tests
- [ ] Authorization and cross-tenant tests
- [ ] Idempotency/retry tests
- [ ] Control Console and Customer Web browser evidence
- [ ] Audit trail and lifecycle state transitions

## 12. Definition of Done

A platform-authorized, persisted, idempotent tenant-to-organization onboarding flow works end-to-end with separate customer invitation/MFA.

## 13. Owner boundaries and handoff

Member 01 (tenant/org domain and DB owner); Member 05 platform operations consumer; Member 02 auth. Cross-member dependencies must be recorded in `06_SHARED_WORKFLOW/CROSS_MEMBER_DEPENDENCY_REGISTER_v1.7.md`. Any database change request goes to Member 01; any shared AuthN/AuthZ change is coordinated with Member 02; AuditEvent convention changes go through Member 04.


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
