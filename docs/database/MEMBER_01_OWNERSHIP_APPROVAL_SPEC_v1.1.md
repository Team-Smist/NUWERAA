# NUWERAA — Member 01 Ownership Integrity Approval Specification v1.1

**Status:** Revised approval package — **APPROVAL REQUESTED; NOT YET APPROVED**. Documentation-only change.
**Supersedes:** Member 01 enforcement wording in OWN-004–014, OWN-048–058 and OWN-060–061 of `61_OWNERSHIP_CHAIN_ENFORCEMENT_AND_TEST_SPEC.md`.
**Inputs reconciled:** Current `prisma/schema.prisma`, `MEMBER_01_TENANT_INTEGRITY_CORRECTION_PLAN_v1.0.md`, `TENANT_ISOLATION_CORRECTION_REGISTER_v1.0.md`, `TENANT_ISOLATION_INTEGRITY_REVIEW.md`, and `AUDITEVENT_ACTOR_SCOPE_DECISIONS_v1.6.1.md`.
**Change boundary:** No Prisma schema, SQL, migration, API, runtime configuration or database changed by this specification.

## 1. Decision requested from Member 01

Approve or request changes to the *design and ownership classifications* below. Approval of this document does not approve implementation SQL, migrations, runtime behavior, or production release. Those require separate reviewed evidence and change gates.

The revised design rejects the earlier blanket proposal to create a dedicated deferred trigger for every child table. It selects enforcement by invariant type and keeps referential consistency separate from action authorization.

## 2. Non-negotiable invariants

1. A customer-owned record resolves through its authoritative parent to one Organization; Tenant is derived only through `Organization.tenantId`.
2. Never compare a Tenant UUID directly with an Organization UUID.
3. Preserve distinct customer `User` and platform `PlatformOperator` identity domains, authorization contexts, sessions and MFA.
4. Every API, query, worker and export path derives tenant/organization from trusted server-side identity and enforces Role + Scope + Permission with default deny. Caller-supplied tenant IDs, roles, scopes and permissions are not authority.
5. FK existence or same-organization integrity does not prove the actor was authorized to create, assign, request, decide, approve, export or administer.
6. No new tenant/organization columns, generic triggers, RLS, schema abstraction or migration is authorized by this document.
7. All migration replay and DB integration tests use a disposable PostgreSQL database. The existing `nuweraa` database must remain untouched.

## 3. Enforcement vocabulary and selection rules

| Classification | Meaning | Default enforcement disposition |
|---|---|---|
| `FK_OWNERSHIP_INHERITANCE` | Child has one authoritative tenant-owned parent; the FK establishes its ownership path | Existing FK + server-side scoped lookup + explicit parent ownership/lifecycle protection. No trigger solely for inheritance. |
| `CROSS_PARENT_CONSISTENCY` | Two or more independently referenced customer parents must resolve to the same Organization | Transactional service validation is mandatory; review a database equality constraint where independent FKs cannot prove it. A narrowly scoped deferred constraint trigger is a candidate, not an automatic decision. |
| `CROSS_PARENT_TENANT_CONSISTENCY` | Customer User → Organization → Tenant must match a Tenant-linked record | Compare Tenant to Tenant through the Organization path; service validation plus a reviewed database constraint candidate. |
| `PLATFORM_SCOPE_VALIDATION` | PlatformOperator identity/scope path | Separate platform authorization and identity rules; never force the operator into a customer Organization. |

**Parent ownership immutability correction:** `ON UPDATE RESTRICT` on a referenced parent key does not prevent changing a child FK to another valid parent. Therefore, it is not by itself an ownership-immutability control. Before migration approval, select and review an explicit strategy that prevents or safely validates changes to ownership-bearing parent fields (for example, database permissions/immutable-field enforcement, or coordinated parent-and-dependent-row validation). Include concurrent reassignment tests. Do not implement a generic trigger by assumption.

**Trigger selection:** A constraint trigger may be selected only for a named invariant that cannot be adequately expressed with reviewed FKs/constraints. Its exact table, event coverage, optional-field semantics, deferred/immediate behavior, locking/isolation and update/delete behavior must be reviewed. A trigger never replaces backend authorization.

## 4. OWN-level disposition — Member 01's 24 assigned edges

The 24 rows below are the Member 01 subset of the canonical 61-edge register. The classifications are the corrected design disposition; they are not claims that database enforcement or runtime tests already exist.

| OWN ID | Child / FK | Classification | Required invariant and approved design direction |
|---|---|---|---|
| OWN-004 | RoleAssignment.userId → User | FK_OWNERSHIP_INHERITANCE | Subject User is the authoritative customer owner. Retain FK; scope RoleAssignment operations to the authenticated organization. Role/effective-date policy is separate. |
| OWN-005 | RoleAssignment.assignedByUserId → User (optional) | CROSS_PARENT_CONSISTENCY | If populated, assigner User.organizationId equals subject User.organizationId. Assignment authority is a separate Role + Scope + Permission check. |
| OWN-006 | RoleAssignmentScope.organizationUnitId → OrganizationUnit | CROSS_PARENT_CONSISTENCY | Resolve RoleAssignment.userId → User.organizationId and require equality with OrganizationUnit.organizationId. |
| OWN-007 | CustomerInvitationScope.invitationId → CustomerInvitation | FK_OWNERSHIP_INHERITANCE | Scope row inherits invitation ownership through the invitation FK. Token/lifecycle rules remain service controls. |
| OWN-008 | CustomerInvitationScope.organizationUnitId → OrganizationUnit | CROSS_PARENT_CONSISTENCY | OrganizationUnit.organizationId equals the referenced CustomerInvitation.organizationId. |
| OWN-009 | CustomerMFAFactor.userId → User | FK_OWNERSHIP_INHERITANCE | Factor belongs only to its customer User; access and mutation are scoped to the authenticated customer identity. |
| OWN-010 | CustomerMFARecoveryCode.userId → User | FK_OWNERSHIP_INHERITANCE | Recovery code belongs only to its customer User; store one-way hashes only and enforce single-use semantics. |
| OWN-011 | CustomerAuthSession.userId → User | FK_OWNERSHIP_INHERITANCE | Session belongs only to its customer User; enforce MFA, expiry and revocation in the auth/session service. |
| OWN-012 | AdminCoverageScope.coverageAssignmentId → AdminCoverageAssignment | FK_OWNERSHIP_INHERITANCE | Scope row inherits the assignment's organization through its FK. |
| OWN-013 | AdminCoverageScope.organizationUnitId → OrganizationUnit | CROSS_PARENT_CONSISTENCY | OrganizationUnit.organizationId equals AdminCoverageAssignment.organizationId. |
| OWN-014 | AdminCoveragePermission.coverageAssignmentId → AdminCoverageAssignment | FK_OWNERSHIP_INHERITANCE | Permission row inherits coverage assignment ownership. Validate delegated permissions and assignment eligibility separately. |
| OWN-048 | TeamLeaderAssignment.teamId → Team | FK_OWNERSHIP_INHERITANCE | Assignment is attached to its Team. Active-assignment cardinality/history is a separate temporal invariant. |
| OWN-049 | TeamLeaderAssignment.teamLeaderUserId → User | CROSS_PARENT_CONSISTENCY | Team Leader User.organizationId equals Team.organizationId; Team Leader role and active eligibility are separately authorized. |
| OWN-050 | TeamLeaderAssignment.assignedByUserId → User (optional) | CROSS_PARENT_CONSISTENCY | If populated, assigner User.organizationId equals Team.organizationId; assigner authority is a separate check. |
| OWN-051 | TeamMembership.teamId → Team | FK_OWNERSHIP_INHERITANCE | Membership is attached to the referenced Team; preserve membership history. |
| OWN-052 | TeamMembership.memberUserId → User | CROSS_PARENT_CONSISTENCY | Member User.organizationId equals Team.organizationId. |
| OWN-053 | TeamMembership.createdByUserId → User (optional) | CROSS_PARENT_CONSISTENCY | If populated, creator User.organizationId equals Team.organizationId; permission to create membership is separate. |
| OWN-054 | TransferRequest.memberUserId → User | FK_OWNERSHIP_INHERITANCE | Subject customer User is the authoritative organization path for the transfer request. |
| OWN-055 | TransferRequest.sourceTeamId → Team (optional) | CROSS_PARENT_CONSISTENCY | If populated, source Team.organizationId equals subject User.organizationId. Preserve NULL as a valid optional path only where the canonical lifecycle permits it. |
| OWN-056 | TransferRequest.destinationTeamId → Team | CROSS_PARENT_CONSISTENCY | Destination Team.organizationId equals subject User.organizationId. |
| OWN-057 | TransferRequest.requesterUserId → User | CROSS_PARENT_CONSISTENCY | Requester User.organizationId equals subject User.organizationId; requester action permission is separately checked. |
| OWN-058 | TransferRequest.decidedByUserId → User (optional) | CROSS_PARENT_CONSISTENCY | If populated, decision actor User.organizationId equals subject User.organizationId; decision authority is separately checked. |
| OWN-060 | RecoveryCase.targetUserId → User (optional) | CROSS_PARENT_TENANT_CONSISTENCY | Target User.Organization.tenantId equals linked SupportTicket.tenantId. Platform target remains a separate PlatformOperator identity path. |
| OWN-061 | RecoveryCase.approvedByCustomerSuperAdminUserId → User (optional) | CROSS_PARENT_TENANT_CONSISTENCY | Approver User.Organization.tenantId equals linked SupportTicket.tenantId. Customer Super Admin role and approval authority are separately checked. |

### 4.1 Edge test obligations

For each OWN row, the implementation test suite must include:
- a valid same-organization positive case;
- a cross-organization or cross-tenant negative case appropriate to the classification;
- update/reassignment attempts (not only insert tests);
- optional FK NULL and populated cases where the field is nullable;
- atomic rollback/no-partial-write behavior;
- non-enumerating API behavior for foreign-scope identifiers;
- a disposable-PostgreSQL test plus API/service authorization test.

For FK ownership-inheritance rows, tests must prove user-scoped access and parent ownership immutability; do not manufacture a peer-parent mismatch test where no peer parent exists. For cross-parent rows, independently vary each parent to prove that every referenced parent is checked.

## 5. Six existing composite relation fields — separate from the 24 OWN edges

The current correction plan identifies six additional composite relation fields on organization-bearing models. These are not part of the 61-edge no-tenant-key subset and must not be counted as OWN rows.

| Child | Composite relation fields | Required invariant | Verification requirement |
|---|---|---|---|
| CustomerInvitation | invitedByUserId + organizationId | Inviter belongs to invitation organization | Inspect generated SQL; test matching and mismatching User, including nullable accepted-user/initial-Team behavior where applicable. |
| CustomerInvitation | acceptedUserId + organizationId (nullable) | Accepted User belongs to invitation organization when non-NULL | Confirm PostgreSQL NULL semantics; explicitly test populated mismatch. |
| CustomerInvitation | initialTeamId + organizationId (nullable) | Initial Team belongs to invitation organization when non-NULL | Confirm generated FK and NULL semantics; test populated mismatch. |
| AdminCoverageAssignment | createdByUserId + organizationId | Creator belongs to coverage organization | Inspect generated SQL and test mismatch. |
| OrganizationUnit | parentUnitId + organizationId (nullable self relation) | Parent unit belongs to same organization | Test root NULL, valid parent, cross-org parent and subtree reassignment. |
| Team | organizationUnitId + organizationId | Team's unit belongs to Team organization | Inspect generated SQL and test matching/mismatching unit. |

Prisma relation declarations alone do not prove that the intended PostgreSQL constraints exist. Review generated SQL only after the design and schema blockers are approved; replay only on a disposable database.

## 6. Additional AdminCoverageAssignment parent invariants

These two single-field relations are separate from both the six composite relations and the 24 OWN rows:

| Parent reference | Required consistency |
|---|---|
| AdminCoverageAssignment.absentAdminRoleAssignmentId → RoleAssignment | Resolve RoleAssignment.userId → User.organizationId and require equality with AdminCoverageAssignment.organizationId. |
| AdminCoverageAssignment.coveringAdminRoleAssignmentId → RoleAssignment | Independently resolve RoleAssignment.userId → User.organizationId and require equality with AdminCoverageAssignment.organizationId. |

Both references must be checked independently. Also review that absent and covering role assignments are distinct where required, have the correct Admin role, are active/effective at the relevant time, and satisfy the approved coverage policy. These role/eligibility rules are business authorization, not merely ownership consistency.

## 7. Temporal and lifecycle invariants — keep separate from ownership

The following policy requirements must be confirmed against the approved canonical model before selecting DB constraints:
- TeamLeaderAssignment: preserve assignment history and enforce the canonical one-active-Team-Leader assignment cardinality.
- TeamMembership: preserve history and enforce one active primary Team per Member.
- TransferRequest: validate state transitions, source/destination requirements and decision actor authority; do not rewrite historical membership ownership as a side effect.
- RoleAssignment: validate role, status and effective interval; FK consistency does not prove the assigned role is permitted.
- RecoveryCase: preserve the approved target identity-domain and approval workflow rules. Do not infer an XOR rule for target/approver fields unless the canonical model explicitly specifies it.

For cardinality under concurrency, a service-only pre-check is insufficient. Review a concurrency-safe database mechanism (such as a suitable partial unique index where supported by the canonical schema) and test concurrent writes before approval. Do not generate a migration until reviewed.

## 8. RecoveryCase identity-domain boundary — Member 01 + Member 05

Current model fields distinguish:
- customer target/approver: `targetUserId`, `approvedByCustomerSuperAdminUserId`;
- platform target/verifier/approver: `targetPlatformOperatorId`, `verifiedByOperatorId`, `approvedByPlatformOperatorId`.

Member 01 owns customer User → Organization → Tenant consistency for OWN-060/061. Member 05 owns PlatformOperator identity and platform authorization. Member 01 must not conflate the two identity domains or silently impose a target/approver XOR not confirmed by the canonical model. The linked SupportTicket tenant, target domain, verifier domain and approval policy must be validated as distinct conditions. Cross-domain recovery actions remain blocked until the Member 05 contract is reviewed.

## 9. Shared Member 01 gates outside the 24 OWN edges

### 9.1 SupportTicket creator/tenant bridge — Member 01 + Member 02

Required invariant:

`SupportTicket.tenantId = Organization.tenantId`, where `Organization.id = User.organizationId` for `SupportTicket.createdByUserId`.

Never compare `SupportTicket.tenantId` directly to `User.organizationId`. The path is User → Organization → Tenant. Review the existing SupportTicket-specific database candidate and backend create/read/update authorization with Member 02. Tests must include same-tenant positive, foreign-tenant creator negative, creator reassignment/update, and transaction rollback. This remains a separate gate and is not silently folded into the 61 OWN rows.

### 9.2 AuditEvent actor/scope integrity — Member 01 + Member 04

The user-confirmed `AUDITEVENT_ACTOR_SCOPE_DECISIONS_v1.6.1.md` is authoritative and is not reopened here.

| Actor domain | Required identity and scope |
|---|---|
| CUSTOMER | actorUserId, organizationId and tenantId required; User.organizationId equals event.organizationId; Organization.tenantId equals event.tenantId. |
| PLATFORM | actorPlatformOperatorId required; global event has tenantId and organizationId both NULL; tenant-specific event has both populated and Organization belongs to Tenant. Platform authorization scope is checked independently. |
| SYSTEM | systemActorKey required; actorUserId optional only as initiating customer-user context. If present, tenantId and organizationId are required and User → Organization → Tenant must match. Global SYSTEM event has actorUserId, tenantId and organizationId all NULL. |

Required enforcement split:
- row-local actor-domain and all-or-none scope combinations: reviewed CHECK constraints;
- referenced actor/Tenant/Organization existence and delete behavior: FKs;
- conditional User → Organization and Organization → Tenant coherence: AuditEvent-specific database validation plus backend server-derived actor/scope validation;
- append-only event behavior and authorized audit reads/exports: database permissions/controls plus Member 04 service policy.

PostgreSQL nullable composite-FK MATCH SIMPLE behavior does not prove the conditional User-to-Organization match when a component is NULL. Keep explicit conditional validation. Parent ownership changes must be addressed; insert-only validation is insufficient. Member 01 approves tenant/actor integrity; Member 04 owns event conventions, producer contract, audit views/read/export policy. Jointly review exact SQL and API contract before migration.

## 10. Backend authorization requirements

All customer-facing protected operations must:
1. resolve the authenticated customer User and trusted active RoleAssignments server-side;
2. resolve the Organization and permitted OrganizationUnit/Team scopes from persisted assignments;
3. enforce Role + Scope + Permission for the requested verb (VIEW, CREATE, UPDATE, DELETE, EXPORT, ASSIGN, APPROVE, ADMINISTER);
4. default deny when principal, role, scope, permission or tenant lifecycle is absent/invalid;
5. enforce the same policy at controller/service/query/worker/export boundaries;
6. reject caller-supplied tenant/org/role/scope claims as authorization inputs;
7. audit security-relevant denied attempts without logging credentials, MFA secrets, recovery codes, tokens or raw evidence.

This section is an acceptance contract, not evidence that current API guards or services implement it.

## 11. Test and evidence matrix

| Gate | Minimum evidence before marking VERIFIED |
|---|---|
| OWN-004–014, OWN-048–058, OWN-060–061 | Positive/negative/update tests per classification, disposable PostgreSQL + API/service tests, CI run link |
| Six composite relation fields | Generated SQL review and positive/negative/NULL tests on disposable PostgreSQL |
| AdminCoverageAssignment parent references | Two independent RoleAssignment→User→Organization mismatch tests plus role/effective-date tests |
| Temporal invariants | Concurrency-safe uniqueness/state tests with history preservation |
| SupportTicket | User→Organization→Tenant consistency DB/API tests and Member 02 integration |
| AuditEvent | Full CUSTOMER/PLATFORM/SYSTEM matrix including SYSTEM initiating-user exception, append-only and unauthorized-read tests; Member 04 joint review |
| Shared authZ | Server-derived principal/scope, Role + Scope + Permission default-deny tests across API/query/worker/export |
| Migration | Reviewed SQL, disposable DB replay, no destructive operation against existing `nuweraa` |

No row is VERIFIED until exact test command, result, commit and CI evidence are attached. A passing static checker or Prisma validation is not database/runtime proof.

## 12. Explicit non-goals and safety gates

- No schema or migration change in this documentation revision.
- No migration generation or application until affected owners approve the exact invariant and enforcement design.
- No `prisma db push`, `migrate reset`, candidate SQL execution or experimental migration against existing `nuweraa`.
- No generic trigger framework, RLS, denormalized tenant columns or cross-domain identity shortcut.
- No production-ready claim based on this specification.

## 13. Member 01 approval checklist

Please review and record one of:
- **APPROVED** — classifications and design direction accepted; implementation remains separately gated.
- **APPROVED WITH CHANGES** — list required OWN IDs/sections and exact corrections.
- **CHANGES REQUIRED** — design is not accepted; identify blockers.
- **BLOCKED** — identify dependency, owner, impact, next action and due date.

Approval record must identify the reviewer, date, OWN IDs covered, unresolved conditions and whether the decision is design-only. Until an explicit review is recorded, status remains **APPROVAL REQUESTED / PENDING**.
