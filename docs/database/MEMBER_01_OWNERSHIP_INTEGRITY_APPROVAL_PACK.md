# NUWERAA — Member 01 Ownership Integrity Approval Pack

**Status:** READY FOR MEMBER 01 TECHNICAL REVIEW — NOT YET APPROVED, NOT IMPLEMENTED, NOT DATABASE-VERIFIED, NOT MIGRATION-APPROVED  
**Base:** current `main` at `ceba822916d9cc5ec0f89521b050e1f709dfa910`  
**Canonical inputs:** `docs/database/61_OWNERSHIP_CHAIN_ENFORCEMENT_AND_TEST_SPEC.md`, `docs/database/MEMBER_01_TENANT_INTEGRITY_CORRECTION_PLAN_v1.0.md`, `docs/database/TENANT_ISOLATION_CORRECTION_REGISTER_v1.0.md`, `docs/database/AUDITEVENT_ACTOR_SCOPE_DECISIONS_v1.6.1.md`, `docs/database/SCHEMA_REVIEW_AND_OPEN_ITEMS.md`, and `prisma/schema.prisma`.  
**Scope:** Member 01-owned 24 of the 61 ownership-chain edges, six additional organization-scoped composite relations, two AdminCoverageAssignment-to-RoleAssignment ownership checks, SupportTicket creator/tenant consistency, and the Member 01 side of AuditEvent actor/scope integrity.

## 1. Decision and approval boundary

This pack converts the existing Member 01 inventory into explicit, reviewable invariants and proposed enforcement dispositions. It does not claim that Member 01 or any other owner has approved it. The document author cannot submit an approval on behalf of the Member 01 owner.

The 24 Member 01 rows are a subset of the 61 ownership-chain edges, not 24 confirmed vulnerabilities. A single-parent FK ownership path does not automatically require a trigger. Use the narrowest adequate control:

1. Existing FK for parent existence and delete behavior.
2. Server-side parent lookup scoped to trusted actor context, with Role + Scope + Permission authorization and default deny.
3. Composite FK where the canonical model already has the required child and parent key tuple.
4. A narrowly scoped, table-specific database invariant only where independent parent references must be proven to belong to the same Organization/Tenant and the existing FK design cannot prove that equality.
5. Domain-specific service authorization for role, lifecycle, temporal and approval rules. Referential integrity is not authorization.

No child `tenantId`/`organizationId` columns, generic triggers, RLS, schema changes, migration generation or SQL execution are authorized by this pack. No approved Version 1.2 decision or canonical model is changed.

## 2. Authoritative identity and tenant rules

- Customer identity is `User`; platform identity is `PlatformOperator`. They are separate identity domains, authorization contexts, sessions and MFA boundaries.
- For a customer User, authoritative organization ownership is `User.organizationId → Organization.id`; tenant ownership is then `Organization.tenantId → Tenant.id`.
- Never compare a Tenant UUID directly with an Organization UUID.
- The authenticated server principal supplies trusted actor, tenant and organization context. Caller-supplied tenant IDs, organization IDs, roles, permissions and scopes are never authoritative.
- All protected API, query, worker, export and notification paths must enforce Role + Scope + Permission (VIEW, CREATE, UPDATE, DELETE, EXPORT, ASSIGN, APPROVE, ADMINISTER), default deny.
- A valid FK proves existence, not that the caller is authorized or that two independently referenced parents share an Organization.

## 3. Member 01 — 24 ownership-chain edge dispositions

The edge IDs and source allocation below follow the 61-edge register. The proposed database disposition deliberately distinguishes single-parent ownership inheritance from cross-parent equality checks.

| OWN ID | Child / FK | Required invariant | Proposed database disposition | Required service/API control |
|---|---|---|---|---|
| OWN-004 | RoleAssignment.userId → User | The assigned customer User is the authoritative owner of the RoleAssignment. | Retain FK; no additional cross-parent trigger for this edge alone. Restrict referenced User deletion/identity rewrite. | Derive subject User under trusted Organization; authorize role assignment separately. |
| OWN-005 | RoleAssignment.assignedByUserId → User (optional) | If present, assigner User.organizationId equals the assigned subject User.organizationId. | Cross-parent invariant. Prefer a narrowly scoped RoleAssignment-specific deferred check unless an approved FK design can prove equality without changing the canonical model. | Resolve subject and assigner within the trusted Organization; verify assigner's ASSIGN/ADMINISTER authority and effective-time authority. |
| OWN-006 | RoleAssignmentScope.organizationUnitId → OrganizationUnit | OrganizationUnit.organizationId equals the Organization of RoleAssignment.userId → User. | Cross-parent invariant. RoleAssignmentScope-specific check must resolve the parent RoleAssignment's subject User and the OrganizationUnit. | Scope assignment must be within the trusted Organization and permitted unit hierarchy; enforce ASSIGN/ADMINISTER. |
| OWN-007 | CustomerInvitationScope.invitationId → CustomerInvitation | Scope row inherits the invitation's Organization. | Retain FK for ownership inheritance; no extra cross-parent trigger for this edge alone. | Load invitation only within trusted Organization; enforce invitation lifecycle and scope mutation permissions. |
| OWN-008 | CustomerInvitationScope.organizationUnitId → OrganizationUnit | OrganizationUnit.organizationId equals CustomerInvitation.organizationId. | CustomerInvitationScope-specific cross-parent check. | Resolve invitation and unit under trusted Organization; validate unit is allowed by invitation scope. |
| OWN-009 | CustomerMFAFactor.userId → User | MFA factor belongs only to its customer User. | Retain FK; no extra tenant trigger for this single-parent edge. Keep encrypted TOTP secret handling separate. | Only the authenticated customer identity flow may enroll/replace/disable its factor subject to MFA policy; never expose secret material. |
| OWN-010 | CustomerMFARecoveryCode.userId → User | Recovery code belongs only to its customer User; only one-way hashes are stored. | Retain FK; no extra tenant trigger for this single-parent edge. | Generate single-use codes, store hashes only, consume atomically, audit without logging code values. |
| OWN-011 | CustomerAuthSession.userId → User | Session belongs to its customer User and cannot cross customer/platform identity domains. | Retain FK; no extra tenant trigger for this single-parent edge. | Resolve session to customer User server-side; enforce MFA verification, expiry, revocation and session policy on every request. |
| OWN-012 | AdminCoverageScope.coverageAssignmentId → AdminCoverageAssignment | Scope row inherits the coverage assignment Organization. | Retain FK; no extra cross-parent trigger for this edge alone. | Resolve coverage assignment within trusted Organization; enforce coverage lifecycle. |
| OWN-013 | AdminCoverageScope.organizationUnitId → OrganizationUnit | OrganizationUnit.organizationId equals AdminCoverageAssignment.organizationId. | AdminCoverageScope-specific cross-parent check. | Enforce permitted coverage hierarchy and scope; no caller-selected Organization. |
| OWN-014 | AdminCoveragePermission.coverageAssignmentId → AdminCoverageAssignment | Permission row inherits the coverage assignment Organization. | Retain FK; no extra cross-parent trigger for this edge alone. | Enforce permission allowlist and coverage assignment status/effective dates; permissions cannot exceed approved absent-admin coverage. |
| OWN-048 | TeamLeaderAssignment.teamId → Team | Assignment is attached to the referenced Team. | Retain FK; no extra cross-parent trigger for this edge alone. | Resolve Team in trusted Organization; enforce one active Team Leader assignment according to approved temporal rules. |
| OWN-049 | TeamLeaderAssignment.teamLeaderUserId → User | TeamLeader User.organizationId equals Team.organizationId. | TeamLeaderAssignment-specific cross-parent check across Team and User. | Verify target is eligible Team Leader and scope/action permission is valid. |
| OWN-050 | TeamLeaderAssignment.assignedByUserId → User (optional) | If present, assigning User.organizationId equals Team.organizationId. | Same TeamLeaderAssignment-specific check validates optional assigner when non-NULL. | Independently authorize assigning actor; FK consistency does not prove authority. |
| OWN-051 | TeamMembership.teamId → Team | Membership is attached to the referenced Team. | Retain FK; no extra cross-parent trigger for this edge alone. | Resolve Team within trusted Organization; preserve membership history. |
| OWN-052 | TeamMembership.memberUserId → User | Member User.organizationId equals Team.organizationId. | TeamMembership-specific cross-parent check across Team and member User. | Enforce one primary active Team per Member and allowed membership lifecycle; no member self-assignment. |
| OWN-053 | TeamMembership.createdByUserId → User (optional) | If present, creator User.organizationId equals Team.organizationId. | Same TeamMembership-specific check validates optional creator when non-NULL. | Independently authorize creator; preserve actor/effective-time evidence. |
| OWN-054 | TransferRequest.memberUserId → User | Transfer subject is a customer User in the owning Organization. | FK establishes the subject's ownership path; no extra trigger for this edge alone. | Load member under trusted Organization; validate transfer eligibility and current membership. |
| OWN-055 | TransferRequest.sourceTeamId → Team (optional) | If present, source Team.organizationId equals member User.organizationId. | TransferRequest-specific cross-parent check validates optional source Team. | Validate source Team is the member's applicable current Team; do not infer from caller input. |
| OWN-056 | TransferRequest.destinationTeamId → Team | Destination Team.organizationId equals member User.organizationId. | Same TransferRequest-specific check validates destination Team. | Validate destination Team belongs to same Organization and is eligible; preserve approval workflow. |
| OWN-057 | TransferRequest.requesterUserId → User | Requester User.organizationId equals member User.organizationId. | Same TransferRequest-specific check validates requester User. | Verify requester has permission to request transfer; record actor and decision evidence. |
| OWN-058 | TransferRequest.decidedByUserId → User (optional) | If present, decision User.organizationId equals member User.organizationId. | Same TransferRequest-specific check validates optional decision User. | Verify decision-maker's role/scope/APPROVE permission and valid state transition. |
| OWN-060 | RecoveryCase.targetUserId → User (optional) | If present, target User.Organization.tenantId equals linked SupportTicket.tenantId. | RecoveryCase-specific cross-parent tenant check; resolve User → Organization → Tenant and SupportTicket → Tenant. Never compare Tenant ID to Organization ID. | Validate target identity domain, ticket scope and recovery procedure; customer User and PlatformOperator paths remain distinct. |
| OWN-061 | RecoveryCase.approvedByCustomerSuperAdminUserId → User (optional) | If present, approver User.Organization.tenantId equals linked SupportTicket.tenantId. | Same RecoveryCase-specific check validates optional customer approver. | Verify customer Super Admin role and role-dependent approval policy in server-side workflow; a matching tenant does not grant approval authority. |

### 3.1 Table-level validation groups

The 24 edges map to these table-level validators / FK-only dispositions:

- `RoleAssignment`: OWN-004 FK ownership; OWN-005 optional assigner-to-subject Organization equality.
- `RoleAssignmentScope`: OWN-006 subject User Organization equals scoped OrganizationUnit Organization.
- `CustomerInvitationScope`: OWN-007 FK ownership; OWN-008 invitation-to-unit Organization equality.
- `CustomerMFAFactor`, `CustomerMFARecoveryCode`, `CustomerAuthSession`: single-parent FK ownership and customer identity/session policy; no redundant ownership trigger proposed.
- `AdminCoverageScope`: OWN-012 FK ownership; OWN-013 coverage-to-unit Organization equality.
- `AdminCoveragePermission`: OWN-014 FK ownership; permission semantics remain service policy.
- `TeamLeaderAssignment`: OWN-048 FK ownership; OWN-049/050 Team, leader and optional assigner must share Organization.
- `TeamMembership`: OWN-051 FK ownership; OWN-052/053 Team, member and optional creator must share Organization.
- `TransferRequest`: OWN-054 FK ownership; OWN-055–058 all non-NULL Teams and Users must share the member's Organization.
- `RecoveryCase`: OWN-060/061 conditional customer User-to-SupportTicket Tenant consistency. PlatformOperator FKs are a separate Member 05 identity-domain review.

A table-level validator must check the complete row and every relevant non-NULL peer reference, not one partial check per FK. Whether the database layer uses a deferred constraint trigger or a different approved mechanism remains subject to exact SQL, locking, FK-action and migration review.

## 4. Six additional Member 01 organization-scoped composite relations

These six rows are outside the 61-edge subset. The current Prisma draft declares composite relations; generated PostgreSQL SQL has not been inspected in this pack.

| Child / fields | Parent key | Required invariant | Review disposition |
|---|---|---|---|
| CustomerInvitation.invitedByUserId + organizationId | User(id, organizationId) | Inviter belongs to invitation Organization. | Confirm generated composite FK and RESTRICT actions; service still authorizes inviter. |
| CustomerInvitation.acceptedUserId + organizationId (acceptedUserId optional) | User(id, organizationId) | If acceptedUserId is non-NULL, accepted User belongs to invitation Organization. | Confirm generated nullable composite FK; test NULL acceptedUserId and same-/cross-Organization non-NULL values. |
| CustomerInvitation.initialTeamId + organizationId (initialTeamId optional) | Team(id, organizationId) | If initialTeamId is non-NULL, Team belongs to invitation Organization. | Confirm generated nullable composite FK; test NULL and same-/cross-Organization values. |
| AdminCoverageAssignment.createdByUserId + organizationId | User(id, organizationId) | Creator belongs to coverage assignment Organization. | Confirm generated composite FK and RESTRICT actions; service separately authorizes coverage creation. |
| OrganizationUnit.parentUnitId + organizationId (parentUnitId optional) | OrganizationUnit(id, organizationId) | If parentUnitId is non-NULL, parent unit belongs to same Organization. | Confirm generated nullable self-composite FK; add transaction-safe cycle prevention separately; test NULL, cross-Organization parent and cycle attempts. |
| Team.organizationUnitId + organizationId | OrganizationUnit(id, organizationId) | Team's OrganizationUnit belongs to Team Organization. | Confirm generated composite FK and RESTRICT actions; service checks unit scope. |

Do not infer database enforcement merely from Prisma syntax. Inspect actual generated SQL after the schema/migration gate is approved. PostgreSQL MATCH SIMPLE nullable behavior is acceptable only for the intended optional relation: a NULL optional FK is allowed; a non-NULL FK must still match the non-NULL Organization key.

## 5. Two additional AdminCoverageAssignment ownership-chain checks

These are not part of the 24 edges or six composite relations, but the Member 01 correction plan explicitly identifies them.

| Child / FK | Parent path | Required invariant | Required controls |
|---|---|---|---|
| AdminCoverageAssignment.absentAdminRoleAssignmentId | RoleAssignment.userId → User.organizationId | Absent Admin RoleAssignment subject User belongs to AdminCoverageAssignment.organizationId. | Independently validate role is Admin, status/effective dates and eligibility. |
| AdminCoverageAssignment.coveringAdminRoleAssignmentId | RoleAssignment.userId → User.organizationId | Covering Admin RoleAssignment subject User belongs to AdminCoverageAssignment.organizationId. | Independently validate role is Admin, status/effective dates and eligibility; covering and absent RoleAssignment IDs must be distinct. |

Both RoleAssignment paths must be checked independently. A valid FK proves only that the RoleAssignment exists. It does not prove the subject User belongs to the coverage Organization or has the required Admin role. Candidate CHECK/unique/temporal rules remain open for review; no unreviewed SQL is approved here.

## 6. Shared Member 01 boundary — SupportTicket creator / tenant

**Joint owner:** Member 01 (tenant/identity integrity) + Member 02 (Support domain).

Required invariant:

`SupportTicket.tenantId = Organization.tenantId`

where `Organization.id = User.organizationId` for `SupportTicket.createdByUserId`.

The database/service validation must resolve the chain `SupportTicket.createdByUserId → User.organizationId → Organization.tenantId` and compare that Tenant ID to `SupportTicket.tenantId`. Never compare `SupportTicket.tenantId` directly to `User.organizationId`. Validate on INSERT and relevant UPDATEs, and prevent later parent ownership changes from invalidating existing rows. Member 02 must confirm SupportTicket workflow semantics; Member 01 confirms tenant-boundary correctness.

## 7. Shared Member 01 boundary — AuditEvent actor and scope

**Joint owner:** Member 01 (tenant/actor consistency) + Member 04 (event envelope, views, append-only application behavior and audit read/export authorization). The 27-Nov-2026 v1.6.1 addendum is authoritative; D-044 is not reopened.

| Actor domain | Required actor fields | Scope | Required consistency |
|---|---|---|---|
| CUSTOMER | actorUserId required; actorPlatformOperatorId NULL; systemActorKey NULL | tenantId + organizationId both required | User.organizationId = event.organizationId; Organization.tenantId = event.tenantId |
| PLATFORM | actorPlatformOperatorId required; actorUserId NULL; systemActorKey NULL | Global: tenantId and organizationId both NULL. Tenant-specific: both required. | If scoped, Organization.tenantId = event.tenantId. Platform authorization assignment/scope is checked separately from affected-resource scope. |
| SYSTEM | systemActorKey required; actorPlatformOperatorId NULL; actorUserId optional initiating-user context | Global: actorUserId/tenantId/organizationId all NULL. Tenant-specific with actorUserId: tenantId + organizationId required. | If actorUserId supplied, User.organizationId = event.organizationId and Organization.tenantId = event.tenantId. |

Enforcement disposition from the approved addendum:

- Row-local actor-domain combinations and all-or-none scope pairs: AuditEvent-specific CHECK constraints.
- Actor/Tenant/Organization existence and delete/update restrictions: FKs.
- Organization-to-Tenant and conditional User-to-Organization consistency: narrowly scoped AuditEvent-specific trigger and backend validation.
- Actor and resource authorization: server-derived context and Role + Scope + Permission checks.
- Append-only: normal application roles cannot UPDATE/DELETE historical AuditEvent rows; database permissions/trigger and application policy require joint review.
- Preserve the SYSTEM initiating-user exception; do not use a simplistic exactly-one-of-all-actor-columns check.
- PostgreSQL nullable composite-FK MATCH SIMPLE does not prove conditional User-to-Organization consistency when actorUserId is optional.

This is the Member 01/04 boundary only. Member 04 owns event producer conventions, views and audit read/export authorization. Feature owners emit their own domain facts.

## 8. Mandatory negative and positive verification

All database tests must use a disposable PostgreSQL database, never the existing `nuweraa` database.

### 8.1 Tenant fixtures

- Tenant A / Organization A and Tenant B / Organization B with different UUIDs.
- Customer Users, OrganizationUnits, Teams, RoleAssignments, invitations, AdminCoverageAssignments, SupportTickets and RecoveryCases in both Organizations.
- PlatformOperators as separate identities, never customer Users.
- Same-Organization valid fixtures for every cross-parent invariant and explicit NULL fixtures for every optional FK.

### 8.2 Member 01 edge tests

- OWN-004/007/009/010/011/012/014/048/051/054: valid FK ownership succeeds; missing parent fails; API access outside trusted Organization fails; identity delete/rewrite follows RESTRICT policy.
- OWN-005/006/008/013/049/050/052/053/055/056/057/058: same-Organization combinations succeed; each non-NULL peer reference substituted with Organization B fails; UPDATE from A parent to B parent fails; optional NULL is accepted only where schema/domain permits.
- OWN-060/061: customer User in same SupportTicket Tenant succeeds; User in another Tenant fails; optional NULL behavior is preserved; PlatformOperator references remain independent; role/approval authority is tested separately.
- AdminCoverageAssignment's two RoleAssignment links: each subject User must match coverage Organization; cross-Organization absent/covering assignment fails; equal RoleAssignment IDs fail; invalid role/status/effective-time is rejected by service policy.
- Team hierarchy: same-Organization parent unit succeeds; cross-Organization parent and cycle attempts fail.
- Parent ownership drift: changing a referenced User/Team/OrganizationUnit/Organization relationship must be rejected or prove all dependent rows remain coherent.
- Concurrency: simultaneous inserts/reassignments cannot race past ownership validation.
- Atomicity: rejected transaction leaves no partial link or state mutation.
- Authorization: same-tenant insufficient role/scope/permission fails; forged tenant/org/role/scope input does not alter resolved actor context.

### 8.3 Composite FK tests

For all six composite relations, inspect actual PostgreSQL DDL and verify:
- Correct child and parent columns, order and referenced unique key.
- FK exists with intended ON DELETE / ON UPDATE behavior.
- Valid same-Organization tuple succeeds.
- Cross-Organization tuple fails.
- Optional NULL tuple succeeds only where intended.
- Parent Organization reassignment cannot invalidate existing child rows.

### 8.4 AuditEvent tests

Test all CUSTOMER / PLATFORM / SYSTEM cases from the v1.6.1 addendum, including global vs tenant-specific PLATFORM/SYSTEM events, invalid actor-field combinations, missing/partial scopes, mismatched User/Organization/Tenant, hard-delete restrictions, append-only behavior and authorized audit read/export. Include the SYSTEM optional initiating-user exception.

## 9. Approval checklist — Member 01

Member 01 must explicitly confirm or request changes for each section. A blank checkbox is not approval.

- [ ] 24 ownership-chain edge invariants (OWN-004–014, OWN-048–058, OWN-060–061).
- [ ] Enforcement split: FK-only ownership inheritance vs table-specific cross-parent validation; no blanket trigger.
- [ ] Six composite relations and nullable FK semantics.
- [ ] Two AdminCoverageAssignment → RoleAssignment subject-Organization checks.
- [ ] SupportTicket creator/User/Organization/Tenant consistency (joint Member 01/02).
- [ ] AuditEvent actor/scope rules match the v1.6.1 addendum (joint Member 01/04).
- [ ] Role + Scope + Permission default-deny and trusted server-derived actor/tenant/org context.
- [ ] PlatformOperator remains separate from customer User.
- [ ] Test plan and disposable-database-only migration replay boundary.

**Suggested Member 01 decision comment:**

`MEMBER 01 DECISION — READY FOR IMPLEMENTATION DESIGN`

`I reviewed the Member 01 scope in this pack: OWN-004–014, OWN-048–058, OWN-060–061, the six composite relations, the two AdminCoverageAssignment RoleAssignment ownership paths, SupportTicket creator/tenant consistency, and the Member 01 side of AuditEvent v1.6.1. I approve the stated ownership invariants and enforcement split subject to the open SQL/API/test gates listed below: [list any open items]. This decision does not approve a migration or claim runtime verification.`

Only use that decision comment after the actual Member 01 owner has read and accepted every listed invariant. If any item is disputed, use `APPROVED WITH CHANGES`, `CHANGES REQUIRED` or `BLOCKED` and name exact IDs.

## 10. Remaining gates — not closed by this pack

1. Member 01's explicit decision on this pack.
2. Member 02 approval of SupportTicket creator/tenant workflow invariant.
3. Member 04 joint approval of AuditEvent producer/envelope/append-only boundaries.
4. Member 05 review of RecoveryCase PlatformOperator identity paths and platform recovery authorization.
5. Review exact SQL / FK actions / deferred timing / locking / concurrency behavior. Do not assume a trigger is the only or best mechanism.
6. Implement server-side trusted actor/scope resolution and domain service checks.
7. Implement positive, cross-tenant negative, UPDATE-negative, NULL, drift, concurrency and atomicity tests.
8. Inspect generated SQL and replay migration only on disposable PostgreSQL.
9. Do not run candidate SQL, generate/apply migration or alter the existing `nuweraa` database until the project migration gate is explicitly approved.

**No implementation, SQL execution, migration, test pass, browser verification or formal approval is claimed by this document.**
