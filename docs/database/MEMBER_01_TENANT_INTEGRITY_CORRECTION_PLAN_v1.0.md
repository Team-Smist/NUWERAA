# Member 01 — Tenant Integrity Correction Plan v1.0

**Status:** Documentation correction proposal; not implementation evidence.  
**Initial review baseline:** GitHub main commit `43a3aaa4d7944a2f5ae115d44da0d9c529ee5a21`. **Final correction re-check:** current `main` commit `ca956e8532e619bc5ed8a67920d9f34de5808d73`, including the current `prisma/schema.prisma`, tenant-isolation review, correction register, and NUWERAA v1.6.1 Master Engineering Handover.  
**Owner:** Member 01 / Team Lead.  
**Scope:** Identity, Access, Organization & Tenant Lifecycle, Shared Foundation, Tenant Integrity.  
**Safety:** No Prisma schema, SQL, migration, database, API code, or runtime configuration is changed by this document.

## 1. Purpose and governing constraints

This plan corrects the analysis and work allocation gaps identified in the tenant-isolation review. It does not reopen closed Version 1.2 decisions or authorize new tenant columns, generic triggers, RLS, schema changes, or candidate SQL execution.

The Member 01 work pack requires reconciliation of all 156 canonical ERD relationship pairs against the current Prisma schema. The 61-edge inventory is a focused subset of 86 direct relations to parents carrying `organizationId`; it is not the complete system-wide relationship inventory and must not be presented as such.

The 24 Member 01 rows below are the Member 01-owned subset of those 61 edges, based on the model/module ownership boundaries. They are not 24 confirmed vulnerabilities. Each row requires the stated ownership and consistency review.

## 2. Corrected interpretation of the tenant-isolation inventory

| Inventory | Count | Correct interpretation |
|---|---:|---|
| Canonical ERD parent-child pairs | 156 | Full reconciliation baseline required by Member 01 work pack |
| Direct relation edges to parents carrying `organizationId` | 86 | Focused static inspection performed by tenant review |
| Child rows already carrying `organizationId` and using composite relation candidates | 24 | Prisma declarations only; PostgreSQL installation remains unverified |
| Child rows carrying neither `organizationId` nor `tenantId` | 61 | Require per-edge ownership-path and enforcement disposition; not all need triggers |
| Child rows carrying `tenantId` but not `organizationId` | 1 | SupportTicket creator consistency via User → Organization → Tenant |

Do not add these counts together as if they were disjoint relationship universes. Reconcile each canonical ERD pair to the current Prisma relation and record whether it is tenant-sensitive, which ownership path applies, and whether the edge is already represented in the 86-edge review.

## 3. Member 01 ownership allocation — 24 edges from the 61-edge subset

The following rows belong to Member 01's Identity, Access, Organization and Tenant Lifecycle responsibility. The owner field identifies the module owner, not a claim that a vulnerability or fix has already been proven.

| # | Child model | Relation / FK | Parent | Required ownership or consistency check | Initial classification |
|---:|---|---|---|---|---|
| 1 | RoleAssignment | userByUserId / userId | User | The RoleAssignment belongs to the referenced customer User; the User.organizationId is the authoritative organization ownership path for this role assignment. No second organization-bearing parent exists on this relation to compare. | FK_OWNERSHIP_INHERITANCE |
| 2 | RoleAssignment | userByAssignedByUserId / assignedByUserId | User | Optional assigner belongs to the subject user's organization | CROSS_PARENT_CONSISTENCY |
| 3 | RoleAssignmentScope | organizationUnitByOrganizationUnitId / organizationUnitId | OrganizationUnit | Scope unit organization equals the organization of the RoleAssignment's subject user | CROSS_PARENT_CONSISTENCY |
| 4 | CustomerInvitationScope | customerInvitationByInvitationId / invitationId | CustomerInvitation | Scope row inherits the invitation's organization | FK_OWNERSHIP_INHERITANCE |
| 5 | CustomerInvitationScope | organizationUnitByOrganizationUnitId / organizationUnitId | OrganizationUnit | Scope unit organization equals invitation organization | CROSS_PARENT_CONSISTENCY |
| 6 | CustomerMFAFactor | userByUserId / userId | User | Factor belongs to its customer user; customer identity domain only | FK_OWNERSHIP_INHERITANCE |
| 7 | CustomerMFARecoveryCode | userByUserId / userId | User | Recovery code belongs to its customer user; store hash only | FK_OWNERSHIP_INHERITANCE |
| 8 | CustomerAuthSession | userByUserId / userId | User | Session belongs to its customer user and must satisfy MFA/session policy | FK_OWNERSHIP_INHERITANCE |
| 9 | AdminCoverageScope | adminCoverageAssignmentByCoverageAssignmentId / coverageAssignmentId | AdminCoverageAssignment | Scope row inherits the coverage assignment's organization | FK_OWNERSHIP_INHERITANCE |
| 10 | AdminCoverageScope | organizationUnitByOrganizationUnitId / organizationUnitId | OrganizationUnit | Scope unit organization equals coverage assignment organization | CROSS_PARENT_CONSISTENCY |
| 11 | AdminCoveragePermission | adminCoverageAssignmentByCoverageAssignmentId / coverageAssignmentId | AdminCoverageAssignment | Permission row inherits coverage assignment ownership | FK_OWNERSHIP_INHERITANCE |
| 12 | TeamLeaderAssignment | teamByTeamId / teamId | Team | Assignment is attached to the owning Team | FK_OWNERSHIP_INHERITANCE |
| 13 | TeamLeaderAssignment | userByTeamLeaderUserId / teamLeaderUserId | User | Team Leader user organization equals Team organization | CROSS_PARENT_CONSISTENCY |
| 14 | TeamLeaderAssignment | userByAssignedByUserId / assignedByUserId | User | Optional assigning user belongs to Team organization; authorization to assign is a separate backend check | CROSS_PARENT_CONSISTENCY |
| 15 | TeamMembership | teamByTeamId / teamId | Team | Membership is attached to the owning Team | FK_OWNERSHIP_INHERITANCE |
| 16 | TeamMembership | userByMemberUserId / memberUserId | User | Member organization equals Team organization | CROSS_PARENT_CONSISTENCY |
| 17 | TeamMembership | userByCreatedByUserId / createdByUserId | User | Optional creator belongs to Team organization; authorization to create membership is a separate backend check | CROSS_PARENT_CONSISTENCY |
| 18 | TransferRequest | userByMemberUserId / memberUserId | User | Transfer subject is a customer user in the owning organization | FK_OWNERSHIP_INHERITANCE |
| 19 | TransferRequest | teamBySourceTeamId / sourceTeamId | Team | Optional source Team belongs to the subject member's organization | CROSS_PARENT_CONSISTENCY |
| 20 | TransferRequest | teamByDestinationTeamId / destinationTeamId | Team | Destination Team belongs to the subject member's organization | CROSS_PARENT_CONSISTENCY |
| 21 | TransferRequest | userByRequesterUserId / requesterUserId | User | Requester belongs to the member's organization; authorization to request the transfer is a separate backend check | CROSS_PARENT_CONSISTENCY |
| 22 | TransferRequest | userByDecidedByUserId / decidedByUserId | User | Optional decision actor belongs to the member's organization; authorization to decide is a separate backend check | CROSS_PARENT_CONSISTENCY |
| 23 | RecoveryCase | userByTargetUserId / targetUserId | User | Optional customer target's Organization.tenantId must equal the linked SupportTicket.tenantId | CROSS_PARENT_TENANT_CONSISTENCY |
| 24 | RecoveryCase | userByApprovedByCustomerSuperAdminUserId / approvedByCustomerSuperAdminUserId | User | Optional customer approver's Organization.tenantId must equal the linked SupportTicket.tenantId; Super Admin role/approval authority is checked separately | CROSS_PARENT_TENANT_CONSISTENCY |

### Classification meaning

- `FK_OWNERSHIP_INHERITANCE`: the child has one authoritative tenant-owned parent; the FK establishes its ownership path. Review parent immutability, delete behavior and API scoping; do not automatically add a trigger.
- `CROSS_PARENT_CONSISTENCY`: two or more independently referenced customer parents must resolve to the same organization. A normal independent FK per parent does not prove this equality.
- `CROSS_PARENT_TENANT_CONSISTENCY`: a customer User's Organization must resolve to the same Tenant as the linked SupportTicket. Never compare Tenant UUID directly with Organization UUID.
- `PLATFORM_SCOPE_VALIDATION`: applies to the separate `PlatformOperator` references (for example, `targetPlatformOperatorId`, `verifiedByOperatorId` and `approvedByPlatformOperatorId`). Validate those identities under platform authorization rules; do not use this classification for customer `User` references.
- These are initial classifications from the current model and must be confirmed in the complete matrix before any database enforcement is approved.

### Referential consistency versus authorization

A foreign key or database ownership check establishes referential existence/consistency; it does not prove that an actor was authorized to perform an action. For creator, assigner, requester and decision-actor references (including TeamLeaderAssignment row 14, TeamMembership row 17 and TransferRequest rows 21–22), record two separate controls:

1. **Identity/ownership consistency:** the referenced customer User belongs to the same Organization as the affected Team, member or assignment, as applicable.
2. **Action authorization:** the backend validates the authenticated actor's trusted Role + Scope + Permission at the time of the action. Do not treat an FK as proof of authorization. Where historical authority must be demonstrated, retain the relevant assignment/decision audit evidence and effective-time context.

The same distinction applies to the customer Super Admin approver in RecoveryCase row 24: tenant consistency is a cross-parent integrity check; role and approval authority are backend authorization checks.

## 4. Member 01 composite-relation review — six additional rows

These are outside the 61 no-tenant-key subset. They must be included in Member 01's work because the child already has `organizationId` and the Prisma schema declares composite relations.

| Child model | Relation / FK | Parent | Required check | Current schema interpretation |
|---|---|---|---|---|
| CustomerInvitation | userByInvitedByUserId / invitedByUserId + organizationId | User | Inviter belongs to invitation organization | Composite Prisma relation declared |
| CustomerInvitation | userByAcceptedUserId / acceptedUserId + organizationId | User | Accepted user belongs to invitation organization | Nullable composite relation declared; verify null behavior |
| CustomerInvitation | teamByInitialTeamId / initialTeamId + organizationId | Team | Initial Team belongs to invitation organization | Nullable composite relation declared |
| AdminCoverageAssignment | userByCreatedByUserId / createdByUserId + organizationId | User | Creator belongs to coverage organization | Composite Prisma relation declared |
| OrganizationUnit | parentUnit / parentUnitId + organizationId | OrganizationUnit | Parent unit belongs to same organization | Nullable self composite relation declared |
| Team | organizationUnitByOrganizationUnitId / organizationUnitId + organizationId | OrganizationUnit | Team's unit belongs to Team organization | Composite Prisma relation declared |

### 4.1 Additional AdminCoverageAssignment ownership-chain checks (two rows; not composite relations)

The following two independent single-field relations are also present in the current Prisma schema. They are additional ownership-chain reviews and must not be counted as part of the six composite relations above.

| Child model | Relation / FK | Parent | Required consistency check | Initial classification |
|---|---|---|---|---|
| AdminCoverageAssignment | roleAssignmentByAbsentAdminRoleAssignmentId / absentAdminRoleAssignmentId | RoleAssignment | Resolve RoleAssignment.userId → User.organizationId and require it to equal AdminCoverageAssignment.organizationId | CROSS_PARENT_CONSISTENCY |
| AdminCoverageAssignment | roleAssignmentByCoveringAdminRoleAssignmentId / coveringAdminRoleAssignmentId | RoleAssignment | Resolve RoleAssignment.userId → User.organizationId and require it to equal AdminCoverageAssignment.organizationId | CROSS_PARENT_CONSISTENCY |

A valid FK to either RoleAssignment proves only that the referenced role-assignment row exists. It does not prove that its subject User belongs to the AdminCoverageAssignment organization. Review both paths independently; do not infer that checking one role assignment validates the other. The relevant role, status, effective dates and coverage eligibility remain separate business-rule/backend authorization checks.

The presence of these Prisma declarations is not evidence that PostgreSQL constraints have been installed. Inspect generated migration SQL only after the migration design is approved and only replay against a disposable database.

## 5. Shared boundary findings

### 5.1 SupportTicket — Member 01 + Member 02

The child has `tenantId`, while its creator is a customer `User` with `organizationId`.

Required invariant:

`SupportTicket.tenantId = Organization.tenantId`, where `Organization.id = User.organizationId` for `SupportTicket.createdByUserId`.

Never compare `SupportTicket.tenantId` directly to `User.organizationId`; they are different identifier domains. Preserve the already documented SupportTicket trigger/design requirement and coordinate the support workflow with Member 02.

### 5.2 AuditEvent — Member 01 + Member 04

The v1.6.1 AuditEvent actor/scope addendum is authoritative. Do not reopen its decisions.

Implementation must preserve:
- CUSTOMER: actorUserId, tenantId and organizationId required and mutually consistent.
- PLATFORM: actorPlatformOperatorId required; global events have tenantId and organizationId both NULL; tenant-specific events have both populated and consistent.
- SYSTEM: systemActorKey required; actorUserId optional only as initiating-user context with matching organization/tenant; global events have actorUserId/tenantId/organizationId NULL.
- Actor-domain exclusivity with the explicit SYSTEM initiating-user exception.
- CHECK constraints for row-local rules; FK existence/restrict-delete behavior; AuditEvent-specific trigger/backend checks for cross-table consistency; append-only and authorized-read controls.

PostgreSQL nullable composite-FK MATCH SIMPLE behavior does not prove a conditional User-to-Organization match when a component is NULL. Keep the explicit conditional check. Parent-side ownership changes must also be controlled; an insert-only AuditEvent trigger is not enough to prevent later ownership reassignment.

### 5.3 RecoveryCase — Member 01 + Member 05

Customer User references and PlatformOperator references are different identity domains. Member 01 owns customer identity consistency; Member 05 owns platform identity/operations. A RecoveryCase must not allow cross-domain identity confusion. Validate ticket tenant, target identity domain, approver domain and role-dependent approval policy.

## 6. Corrected enforcement decision framework

Do not apply one generic enforcement method to all 61 edges.

For every canonical relationship pair, record:

1. Child model/table and FK field(s).
2. Parent model/table and relation name.
3. Whether child has `organizationId`, `tenantId`, neither, or a platform scope key.
4. Full ownership path to Organization and Tenant (or platform identity domain).
5. Whether there are multiple independent parents requiring same-organization equality.
6. Insert, update, reassignment, soft-delete and historical-record behavior.
7. Backend service/controller/query authorization path (actual repository path only; never invent).
8. Database enforcement candidate and its reason.
9. Same-tenant positive test.
10. Cross-tenant negative test.
11. Responsible member and reviewers.
12. Evidence URL/commit/CI run and status.

Permitted provisional dispositions (the classification prefix must match the corresponding row classification above):
- `EXISTING_COMPOSITE_FK — DB_UNVERIFIED`
- `FK_OWNERSHIP_INHERITANCE — REVIEW_REQUIRED`
- `SERVICE_SCOPE_CHECK — CODE_UNVERIFIED`
- `CROSS_PARENT_CONSISTENCY — DESIGN_REQUIRED`
- `CROSS_PARENT_TENANT_CONSISTENCY — DESIGN_REQUIRED`
- `SUPPORT_TICKET_TENANT_BRIDGE — DESIGN_RECORDED / IMPLEMENTATION_PENDING`
- `AUDIT_EVENT_ACTOR_SCOPE — DECISION_RECORDED / IMPLEMENTATION_PENDING`
- `PLATFORM_SCOPE_VALIDATION — OWNER_REVIEW_REQUIRED`
- `NOT_TENANT_SENSITIVE — JUSTIFICATION_REQUIRED`

Do not mark any item APPROVED, IMPLEMENTED or VERIFIED without explicit decision/evidence. Do not prescribe a trigger for a simple ownership-inheritance edge without demonstrating why service checks/FKs are insufficient. Do not add tenant columns, generic triggers, RLS or a new abstraction without an explicit approved design change.

## 7. Complete 156-pair reconciliation — required owner allocation

Member 01 remains accountable for the complete reconciliation matrix and cross-module consistency. Module-specific technical review belongs to the relevant owner:

| Domain/model family | Technical owner | Member 01 role |
|---|---|---|
| Tenant, Organization, OrganizationUnit, Team, User, RoleAssignment, invitations, MFA, sessions, membership, transfers, Admin coverage | Member 01 | Direct implementation and review |
| Support workflow and DataSource / mapping / quality | Member 02 | Tenant contract and cross-boundary review |
| KPI definition, assignment, target, observation, status and formula | Member 03 | Tenant contract and cross-boundary review |
| Alert, root cause, follow-up, reports, export and AuditEvent | Member 04 | Tenant contract; joint AuditEvent consistency |
| PlatformOperator, platform roles/scope, platform auth and recovery operations, AIInsight | Member 05 | Identity-domain boundary and tenant contract review |

The exact row-to-owner assignment must be made by matching each of the 156 ERD pairs to the current Prisma model and the approved work packs. The table above is a domain allocation guide, not a substitute for the row-by-row matrix.

## 8. Mandatory Member 01 test cases

### Organization and hierarchy
- OrganizationUnit cannot reference a parent unit from another organization.
- Team cannot reference an OrganizationUnit from another organization.
- OrganizationUnit parent reassignment cannot move a subtree across organizations.
- Admin scope inheritance cannot expand beyond assigned units and child units.

### Identity and role
- RoleAssignment subject and optional assigner cannot cross organizations.
- RoleAssignmentScope unit must belong to the subject user's organization.
- Invitation scope unit must belong to the invitation organization.
- Accepted invitation user and initial Team must belong to invitation organization.
- MFA factors, recovery codes and sessions cannot be accessed or mutated through another user's context.
- Customer User IDs cannot be substituted with PlatformOperator IDs.

### Membership and transfers
- TeamMembership cannot link Team A to User B in another organization.
- TeamLeaderAssignment cannot link Team A to a Team Leader or assigner from another organization.
- TransferRequest cannot mix member, source Team, destination Team, requester or decision actor across organizations.
- TeamMembership creator, TeamLeaderAssignment assigner, TransferRequest requester and decision actor must pass backend Role + Scope + Permission checks for the relevant action; FK success alone is insufficient.
- RecoveryCase customer approver must pass the required Super Admin role/approval authorization independently of tenant-consistency validation.
- Nullable source Team and decision actor paths must be tested for both NULL and populated cases.
- Membership/assignment history must be preserved; transfer must not silently rewrite historical ownership.

### Admin coverage
- Coverage assignment scope units must belong to the coverage assignment organization.
- Absent and covering Admin role assignments must belong to the coverage assignment organization and satisfy the approved role rules.
- Delegated permissions cannot exceed the approved coverage permissions or scope.

### Recovery and shared boundaries
- Customer RecoveryCase target/approver must match SupportTicket tenant through User → Organization → Tenant.
- Platform recovery identities remain PlatformOperator-only and follow Member 05 rules.
- SupportTicket creator from another tenant is rejected.
- AuditEvent actor-domain/scope matrix passes all CUSTOMER, PLATFORM and SYSTEM cases, including SYSTEM optional initiating-user cases.

Each test suite must include valid same-organization positive cases and cross-organization/tenant negative cases against a disposable PostgreSQL database and API integration tests. Existing `nuweraa` remains untouched.

## 9. Exact repository files and correction actions

| File | Required correction | Change boundary |
|---|---|---|
| `docs/database/TENANT_ISOLATION_INTEGRITY_REVIEW.md` | Add explicit scope/count interpretation; link the complete 156-pair matrix; distinguish simple ownership inheritance from multi-parent consistency | Documentation |
| `docs/database/TENANT_ISOLATION_CORRECTION_REGISTER_v1.0.md` | Split TEN-01 by module owner; add Member 01 subset, shared boundaries and enforcement classification | Documentation |
| `docs/database/SCHEMA_REVIEW_AND_OPEN_ITEMS.md` | Reflect per-edge dispositions and keep migration blockers explicit | Documentation |
| `docs/database/MEMBER_01_TENANT_INTEGRITY_CORRECTION_PLAN_v1.0.md` | This plan; maintain evidence/status as work progresses | Documentation |
| `prisma/schema.prisma` | No change until approved disposition and owner review | No change in this PR |
| `prisma/manual-invariants.candidate.sql` | Review only; do not execute/promote wholesale | No change in this PR |
| `apps/api/**` | Discover real module/controller/service paths and implement only after code review and ownership agreement | Not changed in this PR |

## 10. Migration and database safety gate

- Do not connect to or modify the existing `nuweraa` database for this work.
- Do not run `prisma migrate reset`, `prisma db push`, candidate SQL, or schema experiments against it.
- Do not generate or apply an initial migration until every invariant is reviewed and approved by affected owners.
- Migration replay and DB positive/negative tests must use a separate disposable PostgreSQL database.
- Do not claim Prisma declarations prove deployed PostgreSQL constraints.
- Do not claim runtime tenant isolation until API and database negative tests pass.

## 11. Completion criteria

This plan is complete only when:
- All 156 canonical ERD relationship pairs are mapped to current Prisma relations.
- Every tenant-sensitive edge has a complete ownership path and justified enforcement disposition.
- Member 01's 24 edges, six composite relations, and two additional AdminCoverageAssignment-to-RoleAssignment ownership-chain checks have owner-reviewed rows.
- SupportTicket and AuditEvent shared boundaries are implemented and tested by the relevant owners.
- Backend Role + Scope + Permission checks are proven at API/query level.
- Two-tenant positive and negative database/API tests pass on a disposable database.
- Evidence is linked to exact commits, CI runs and reviewed migration SQL.
- The existing `nuweraa` database remains unchanged.

**Current status after this document:** findings have been clarified and allocated on paper only. No implementation finding is marked fixed, and migration/release gates remain OPEN.


## 12. Revised Member 01 approval specification — v1.1

The Member 01 OWN-edge enforcement design has been revised following the review findings. The approval-ready design package is now maintained in [`MEMBER_01_OWNERSHIP_APPROVAL_SPEC_v1.1.md`](MEMBER_01_OWNERSHIP_APPROVAL_SPEC_v1.1.md). That document supersedes the blanket per-child-table trigger proposal for Member 01's OWN-004–014, OWN-048–058 and OWN-060–061 rows and sets out the corrected FK-inheritance, cross-parent and cross-parent-tenant classifications.

The revision also makes explicit: (a) why `ON UPDATE RESTRICT` alone does not prevent child-FK reassignment; (b) the two additional AdminCoverageAssignment → RoleAssignment → User → Organization checks; (c) temporal/cardinality review for TeamLeaderAssignment and TeamMembership; (d) RecoveryCase customer/platform identity separation; and (e) SupportTicket and AuditEvent as separate shared gates. No schema, SQL, migration, API or database change is authorized by the documentation revision. All implementation and verification gates remain open until owners approve and evidence is produced.


## 13. RecoveryCase cross-owner contract — Member 01 + Member 05

The Member 05 review condition on PR #54 is addressed by the detailed D-034/D-037 workflow contract in Section 8.1–8.2 of `MEMBER_01_OWNERSHIP_APPROVAL_SPEC_v1.1.md`, with a summary in Section 9 of `61_OWNERSHIP_CHAIN_ENFORCEMENT_AND_TEST_SPEC.md`.

The design explicitly allocates Support Agent intake/triage/coordination; Member 05-owned PlatformOperator identity proofing, authorization, MFA/session enforcement and recovery execution; and Platform Super Admin approval under active/effective assignment, PLATFORM scope and explicit permission. It applies the D-037 single-use 30-minute recovery-action expiry and audit requirements. It separately preserves Member 01's customer User → Organization → Tenant and SupportTicket customer-context responsibility, and the v1.6.1 audit actor-domain boundary. Ambiguous or mixed identity-domain workflows fail closed; no unapproved schema-level XOR/cardinality rule is introduced.

This is a documentation/design correction only. No Prisma schema, SQL, migration, API, runtime configuration, credential operation, database change or browser verification is claimed. Member 05 review of the platform-owned contract and all implementation/verification gates remain pending.


## 14. Cross-owner review corrections — PR #54 follow-up

The Member 05 follow-up review and Member 04 AuditEvent review have been addressed in the approval package and the 61-edge specification.

- **Member 01:** owns PlatformOperator identity records and provisioning, alongside customer identity, organization and tenant integrity. This follows the audited individual work distribution's Member 01 Control Layer allocation.
- **Member 05:** owns platform authentication, MFA/session enforcement, runtime platform authorization and execution of platform recovery, consuming Member 01-owned PlatformOperator identity records. Member 05 must confirm exact permission identifiers for verification, approval and completion. No permission codes are invented or approved by this documentation update.
- **Separation of duties:** preventing a target PlatformOperator from approving their own recovery remains a proposed safeguard only. It is not approved policy or an implementation/test requirement until Member 05 explicitly confirms or rejects it.
- **Member 04:** owns the shared AuditEvent envelope/conventions, producer guidance, audit queries/views, append-only application behavior and audit read/export authorization. Each feature owner emits its own domain mutation events. Producers use trusted server-derived actor/scope context; audit read and export are independently authorized and audited.
- The CUSTOMER / PLATFORM / SYSTEM matrix and SYSTEM initiating-user exception remain exactly as specified in `AUDITEVENT_ACTOR_SCOPE_DECISIONS_v1.6.1.md`.

**Status:** documentation corrections prepared; both cross-owner reviews remain APPROVED WITH CHANGES — DESIGN ONLY until Member 05 confirms the permission mapping and self-approval safeguard and Member 04 confirms the added producer/append-only/read-export clauses. No schema, SQL, migration, API, runtime or database implementation is claimed. Existing `nuweraa` remains untouched.


## 15. Project-level cross-owner design disposition — 02 December 2026

The project-level decisions are recorded in `CROSS_OWNER_DESIGN_DISPOSITION_PR54_v1.0.md` and are approved as documentation/design baseline only.

- Member 04 AuditEvent review conditions are incorporated: canonical v1.6.1 actor matrix, SYSTEM initiating-user exception, per-domain producer ownership, trusted server-derived actor/resource scope, metadata minimization, append-only behavior and independently authorized/audited read/export.
- Member 05 RecoveryCase review conditions are resolved by explicit logical policy action keys, least-privilege mapping to existing generic PermissionCode values, PLATFORM scope, active/effective Platform Super Admin assignment, session/MFA assurance, revalidation at every transition, single-use 30-minute action and separation of duties. Member 01 identity-record/provisioning ownership and Member 05 enforcement ownership remain distinct.
- SupportTicket creator/tenant bridge is dispositioned at project level: User → Organization → Tenant derivation, transactional validation, immutable ticket tenant for ordinary updates, controlled same-tenant creator reassignment, and cross-tenant access denial. Member 02 retains SupportTicket workflow implementation ownership.
- These are project design approvals, not claims of formal Member 02/04/05 GitHub approval and not implementation/migration authorization.
