# NUWERAA — Member 01 Ownership Integrity Approval Specification v1.1

**Status:** PROJECT DESIGN BASELINE APPROVED for the Member 01 ownership-integrity scope and the cross-owner design dispositions recorded in `CROSS_OWNER_DESIGN_DISPOSITION_PR54_v1.0.md`. Member 04 and Member 05 review findings have been dispositioned by explicit project-level decisions; this is not a claim that those members submitted formal GitHub APPROVE reviews. Implementation, schema, SQL, migration and runtime gates remain separate and unapproved.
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

**Identity-record ownership:** Member 01 owns the PlatformOperator identity records and provisioning boundary, including the identity-record lifecycle and provisioning/bootstrap boundary, as allocated in the audited individual work distribution. **Platform security enforcement:** Member 05 owns platform authentication mechanisms, MFA/session enforcement, runtime platform authorization and execution of platform recovery. Member 05 consumes Member 01-owned PlatformOperator identity records and must not create a competing identity store or take over identity-record provisioning. Member 01 also owns customer User → Organization → Tenant consistency for OWN-060/061. The SupportTicket tenant and customer creator are validated independently from PlatformOperator authorization. The canonical Prisma model keeps the customer and platform references separate and nullable; this document does not add a schema-level target/approver XOR or alter field nullability.

### 8.1 Recovery policy and responsibility contract (D-034 / D-037)

This section records the cross-owner workflow contract requested by the Member 05 review. It does not transfer platform identity ownership to Member 01 and does not approve implementation.

**Approved policy inputs:**
- D-034: Support Agents may intake, triage, assign, update and close authorized support cases and coordinate authorized recovery only. They cannot read passwords/TOTP secrets or bypass Member 01 identity/recovery enforcement. Platform Super Admin has platform-wide governance and platform-operator management authority. All platform actions are default-deny, scope-checked and audited.
- D-037: recovery actions are single-use, time-limited and audited; the recovery action expires after 30 minutes. Platform Super Admin recovery is operator-assisted. Support Agent workflow coordinates evidence/cases only; identity verification and credential/session changes remain with the responsible identity/recovery enforcement owner.
- The customer recovery rules in D-037 remain separate: Member/Team Leader use verified registered email plus an authorized recovery case; Admin additionally requires Customer Super Admin approval; Customer Super Admin uses independently verified organization contact plus a Platform Super Admin/operator-assisted process.

**PlatformOperator recovery workflow — required allocation:**

| Stage | Responsible actor/service | Allowed responsibility | Prohibited responsibility |
|---|---|---|---|
| Initiate / intake | Target PlatformOperator requests assistance; Support Agent may receive the request and open/triage/assign/update the authorized SupportTicket/recovery case | Capture the request, link the support case, coordinate evidence and route it to the platform identity owner | Support Agent cannot verify platform identity, approve recovery, reset credentials, change MFA, revoke sessions or view secrets |
| Verify | Member 05-owned platform authentication/recovery service, consuming the Member 01-owned PlatformOperator identity record and using the approved operator-assisted proofing procedure; any human verifier must be a separately authenticated PlatformOperator with the specific effective permission | Validate target PlatformOperator status and proofing evidence; record the verifier in `verifiedByOperatorId` only after successful verification | A Support Agent or caller-supplied identity/role/scope claim cannot act as verifier; a database FK alone is not verification |
| Approve | An authorized Platform Super Admin, resolved from trusted platform actor context and holding an active/effective PlatformRoleAssignment plus the explicit recovery-approval permission | Approve the specific verified target and recovery action within PLATFORM scope; record `approvedByPlatformOperatorId` | Support Agent, Operations Agent, customer Super Admin, the target's customer User identity, or an unscoped/caller-asserted platform role cannot approve |
| Complete | Member 05-owned platform authentication/recovery service | Execute only after verification and approval; apply the approved credential/MFA recovery and session-security actions; issue/consume a single-use recovery action that expires within 30 minutes; audit the result | Support Agent or Member 01 customer-auth service cannot directly mutate PlatformOperator credentials, MFA factors or platform sessions |

The Platform Super Admin approval is the approved operational mapping of D-037 operator-assisted PlatformOperator recovery to the D-034 Platform Super Admin capability to manage platform operators. The authorization contract uses three explicit **logical policy action identifiers**: `PLATFORM_OPERATOR_RECOVERY:VERIFY`, `PLATFORM_OPERATOR_RECOVERY:APPROVE` and `PLATFORM_OPERATOR_RECOVERY:COMPLETE`. These are policy-level action keys, not new Prisma `PermissionCode` enum values or a request to alter the canonical schema. The evaluator must bind VERIFY and COMPLETE to the existing least-privilege `PermissionCode.UPDATE` action on the `PLATFORM_OPERATOR_RECOVERY` resource, and APPROVE to `PermissionCode.APPROVE` on that resource, while requiring an active/effective `PLATFORM_SUPER_ADMIN` assignment and PLATFORM scope. If the current authorization implementation cannot represent this resource/action tuple without widening permissions, it must deny and be separately brought through contract/schema change control; do not silently add enum values or grant broad ADMINISTER. Initiation/intake is a support-case coordination action only and does not authorize verification, approval or completion. No independent second approver is introduced. **Approved separation-of-duties rule:** the target PlatformOperator cannot verify or approve their own recovery; the verifier and approver must be distinct PlatformOperators. The target, verifier and approver must be distinct identities. If no eligible independent verifier/approver is available, fail closed and escalate through platform governance; no Support Agent or Operations Agent bypass is permitted.

**Server-side authorization contract for every platform recovery transition:**
1. Resolve the acting principal as a trusted PlatformOperator context; never accept caller-supplied operator ID, role, scope, permission or tenant as authority.
2. Check PlatformOperator account status and the actor's PlatformRoleAssignment status and effective interval at action time.
3. Resolve and validate the PlatformRoleAssignmentScope; platform recovery approval requires PLATFORM scope. A TENANT scope or customer Organization scope does not grant platform recovery authority.
4. Enforce the exact Role + Scope + Permission for initiate/verify/approve/complete, with default deny when any element is absent, expired, revoked, mismatched or ambiguous.
5. Require a valid, non-revoked PlatformAuthSession and the required MFA assurance/step-up for privileged verification, approval and completion.
6. Re-check authorization at each transition and immediately before executing the recovery action; do not rely on a prior UI decision or stale approval.
7. Record verification, approval, execution, denial, expiry and session-revocation outcomes in the audit trail. Do not log passwords, TOTP secrets, recovery-code plaintext, access tokens or raw proofing evidence.

**Identity-domain and SupportTicket rules:**
- Customer fields `targetUserId` and `approvedByCustomerSuperAdminUserId` resolve only to customer `User`. Their tenant check is OWN-060/061 through User → Organization → Tenant and is separate from role/approval authorization.
- Platform fields `targetPlatformOperatorId`, `verifiedByOperatorId` and `approvedByPlatformOperatorId` resolve only to `PlatformOperator`. Their authorization is evaluated only in the platform identity domain; do not compare a PlatformOperator to a customer Organization or use a SupportTicket tenant as a platform authorization scope.
- The SupportTicket's tenant and its customer creator are validated independently through the approved User → Organization → Tenant path. A platform actor's authority is independently checked through PlatformRoleAssignment and PlatformRoleAssignmentScope. Neither context can substitute for the other.
- Do not add a schema-level XOR/cardinality constraint between nullable customer and platform target/approver fields in this documentation change; the canonical Prisma model does not declare that rule. At execution time, the workflow must identify one explicit target identity domain and use only the matching domain's verifier/approver path. If the target or actor-domain combination is ambiguous or mixes customer and platform authorities, block the transition and require an explicit canonical-model decision rather than guessing.

**Audit domain:** platform actions must use the approved CUSTOMER / PLATFORM / SYSTEM actor-domain conventions in `AUDITEVENT_ACTOR_SCOPE_DECISIONS_v1.6.1.md`. A PlatformOperator must never be written into a customer `actorUserId`. SYSTEM execution must follow the existing SYSTEM actor rules; this addendum does not invent a new actor-domain combination.

### 8.2 Acceptance tests for the RecoveryCase contract

Before this contract can be marked VERIFIED, tests must cover:
- Support Agent can intake/triage/coordinate an authorized case but cannot verify, approve, reset credentials, change MFA or revoke PlatformOperator sessions.
- Operations Agent cannot access platform recovery or credentials through operational permissions alone.
- Valid Platform Super Admin with active/effective assignment, PLATFORM scope, explicit permission, valid session and required MFA can approve; missing, revoked, inactive, future-effective, expired, wrong-scope or insufficient-permission actors are denied.
- Caller-supplied PlatformOperator ID, role, scope, permission or tenant cannot widen authority.
- Customer Super Admin / customer User cannot be substituted for a PlatformOperator verifier or approver; PlatformOperator cannot be substituted for a customer User.
- Customer target/approver tenant mismatch through User → Organization → Tenant is rejected independently of platform authorization.
- SupportTicket creator/tenant mismatch is rejected independently of PlatformOperator scope.
- The target PlatformOperator cannot verify or approve their own recovery; verifier and approver must be distinct PlatformOperators. Missing eligible independent actors means fail closed and escalate.
- Verification and approval are re-checked before execution; stale approval, expired session, revoked assignment or missing MFA blocks completion.
- Recovery action is single-use, expires after 30 minutes, and cannot be replayed; completion and session revocation are audited.
- All transitions are atomic; failure leaves no partially applied credential/session changes.
- Audit actor-domain fields comply with v1.6.1 for CUSTOMER, PLATFORM and SYSTEM; no cross-domain actor substitution.
- No test uses or modifies the existing `nuweraa` database; database tests use a disposable PostgreSQL database.

**Ownership and status:** Member 01 owns PlatformOperator identity records and provisioning, as well as the customer User → Organization → Tenant and SupportTicket customer-context contract. Member 05 owns platform authentication, MFA/session enforcement, runtime authorization and platform recovery execution, consuming Member 01-owned identity records. The project-level design decisions for logical recovery action keys, least-privilege mapping and separation of duties are approved in `CROSS_OWNER_DESIGN_DISPOSITION_PR54_v1.0.md`; Member 05 retains implementation ownership. This does not approve schema, SQL, migration, API/runtime changes or credential operations.

## 9. Shared Member 01 gates outside the 24 OWN edges

### 9.1 SupportTicket creator/tenant bridge — Member 01 + Member 02

Required invariant:

`SupportTicket.tenantId = Organization.tenantId`, where `Organization.id = User.organizationId` for `SupportTicket.createdByUserId`.

**Approved project design disposition:** derive customer tenant context only through the trusted creator User → Organization → Tenant path. On create and every update, validate creator, Organization and ticket Tenant within the same transaction; reject cross-tenant combinations before persistence. Ticket tenant is immutable through ordinary update APIs; any exceptional tenant transfer requires a separately authorized, explicit, audited workflow and is not an ordinary SupportTicket edit. Creator reassignment within the same tenant is permitted only through an authorized, audited operation and must revalidate the complete path. Reads, updates and exports are scoped to ticket tenant using server-derived context, never caller-supplied tenant IDs. Member 01 owns the identity/tenant integrity invariant; Member 02 retains SupportTicket workflow/API implementation ownership. Tests: same-tenant positive; foreign-tenant creator on create and update; tenant mutation attempt; authorized same-tenant creator reassignment; unauthorized reassignment; transaction rollback/no partial write; cross-tenant read/update denial. This project-level disposition resolves the design gate without claiming Member 02 has submitted a formal approval or that implementation is complete.

### 9.2 AuditEvent actor/scope integrity — Member 01 + Member 04

The user-confirmed `AUDITEVENT_ACTOR_SCOPE_DECISIONS_v1.6.1.md` is authoritative and is not reopened here.

| Actor domain | Required identity and scope |
|---|---|
| CUSTOMER | actorUserId, organizationId and tenantId required; User.organizationId equals event.organizationId; Organization.tenantId equals event.tenantId. |
| PLATFORM | actorPlatformOperatorId required; global event has tenantId and organizationId both NULL; tenant-specific event has both populated and Organization belongs to Tenant. Platform authorization scope is checked independently. |
| SYSTEM | systemActorKey required; actorUserId optional only as initiating customer-user context. If present, tenantId and organizationId are required and User → Organization → Tenant must match. Global SYSTEM event has actorUserId, tenantId and organizationId all NULL. |

**Producer and envelope contract (Member 04-owned; all feature owners are producers):**
- Each feature-owning member emits audit facts for that member's own domain mutations; Member 04 owns the shared event envelope/conventions, producer guidance, queries and views, not every domain-specific producer.
- Every producer uses the canonical D-044 AuditEvent envelope and the v1.6.1 actor-domain matrix.
- Actor identity and affected-resource tenant/organization scope are derived from trusted server-side context. Caller-supplied actor IDs, tenant IDs, organization IDs, roles, scopes or permissions are never authorization authority.
- SYSTEM producers provide a stable `systemActorKey` and preserve optional initiating-customer-user context when applicable, with matching tenant/organization scope.
- Metadata is minimized/masked and must not contain passwords, access/refresh tokens, TOTP/MFA secrets, recovery codes, raw evidence or unnecessary sensitive payloads.

**Append-only contract:** normal application roles must not UPDATE or DELETE historical AuditEvent rows. Enforce this through reviewed database privileges/controls and Member 04's append-only application/service policy together. Corrections are represented by new events, not rewriting historical records.

**Audit read/export authorization:** audit viewing and export are independently authorized operations. Each must derive tenant/organization and actor context server-side; enforce Role + Scope + Permission with default deny and tenant/organization isolation; require an explicit EXPORT permission for exports; ignore caller-supplied scope/permission claims; and emit auditable events for audit-read and export activity. Member 04 owns the audit query/view/read/export policy and Member 01 owns actor/tenant integrity. These are design requirements, not implementation evidence.

Required enforcement split:
- row-local actor-domain and all-or-none scope combinations: reviewed CHECK constraints;
- referenced actor/Tenant/Organization existence and delete behavior: FKs;
- conditional User → Organization and Organization → Tenant coherence: AuditEvent-specific database validation plus backend server-derived actor/scope validation;
- append-only event behavior and authorized audit reads/exports: database permissions/controls plus Member 04 service policy.

PostgreSQL nullable composite-FK MATCH SIMPLE behavior does not prove the conditional User-to-Organization match when a component is NULL. Keep explicit conditional validation. Parent ownership changes must be addressed; insert-only validation is insufficient. Member 01 owns tenant/actor integrity; Member 04 owns event conventions, producer contract, audit views/read/export policy. The Member 04 review conditions are accepted as project design requirements; exact SQL/API implementation remains subject to separate schema and migration gates. See `CROSS_OWNER_DESIGN_DISPOSITION_PR54_v1.0.md`.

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
