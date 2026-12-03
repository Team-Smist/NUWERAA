# NUWERAA — Member 04 Ownership Integrity Approval Specification v1.1

**Status:** REVISED FOR MEMBER 04 RE-REVIEW — DESIGN-ONLY; NOT IMPLEMENTATION OR MIGRATION APPROVAL.
**Source baseline:** Canonical logical ERD `docs/database/erd/MODEL_INVENTORY.json` (NUWERAA v1.5 Canonical Master ERD); current `prisma/schema.prisma` relation declarations; 61-edge ownership-chain specification; approved Member 04 work allocation and AuditEvent actor/scope addendum.
**Scope:** Member 04 ownership rows OWN-034–OWN-047 and the cross-owner boundaries stated below.
**Change boundary:** Documentation only. No Prisma schema, SQL, migration, API, runtime configuration or database changed.

## 1. Decision requested and approval boundary

This specification records the Member 04 design disposition for OWN-034–OWN-047. It does not claim that database constraints, service authorization, tests, CI, runtime tenant isolation or production release gates have been implemented or verified.

- **APPROVED** means the documented ownership design is accepted for this Member 04 review only; implementation and migration remain separately gated.
- **APPROVED WITH CONDITIONS** means the Member 04 design is accepted subject to explicitly named cross-owner decisions or implementation gates.
- **CHANGES REQUIRED** means the ownership design itself remains unresolved.
- **BLOCKED** means a named dependency prevents this review; identify owner, impact, next action and due date.

Member 01 retains ownership of tenant/actor integrity and delegated-coverage foundations. The Member 01 cross-owner design disposition for OWN-038 is recorded in ADMIN_COVERAGE_DELEGATION_DECISION_v1.0.md; the decision is design-only and does not approve implementation, SQL, migration or runtime verification.

## 2. Enforcement principles

- `FK_OWNERSHIP_INHERITANCE`: retain ordinary FKs and validate the authoritative parent chain; enforce server-side scoped access and reviewed parent-ownership immutability. No trigger solely for simple ownership inheritance.
- `CROSS_PARENT_CONSISTENCY`: all organization-bearing references on a child must resolve to the same Organization. Validate the complete row transactionally on create and update; review a narrowly scoped database constraint only where FKs cannot express equality.
- `CROSS_PARENT_TENANT_CONSISTENCY`: compare Tenant to Tenant through the Organization relationship. Never compare Tenant UUID directly with Organization UUID.
- `PLATFORM_SCOPE_VALIDATION`: preserve separate customer `User` and platform `PlatformOperator` identity/authorization domains. Do not attach a customer Organization to a platform-only identity.
- `ON UPDATE RESTRICT` on a parent key alone does not prevent changing a child FK to another valid parent. Parent ownership immutability and child reassignment validation are separate requirements.
- Database consistency is not action authorization. API/query/worker/export/notification paths must derive trusted tenant and scope server-side and enforce Role + Scope + Permission, default deny. Never trust caller-supplied tenant, role, permission or scope.
- No generic triggers, RLS, denormalized tenant columns or schema changes are authorized by this document.

## 3. OWN-level disposition

| OWN ID | Child relation | Classification | Required invariant / design direction |
|---|---|---|---|
| OWN-034 | Alert.assignmentId → KPIAssignment | `CROSS_PARENT_CONSISTENCY` | Alert.assignmentId is required and kpiBreachId is required/unique. KPIBreach.observationId and targetId are required. The KPIBreach observation is the authoritative observation: its KPIObservation.assignmentId must equal Alert.assignmentId; KPIBreach.targetId must equal that KPIObservation.targetId; and KPIObservation.targetId must belong to the same assignment as KPIObservation.assignmentId. Alert.observationId is optional: NULL is valid; when populated it must equal the KPIObservation reached through Alert.kpiBreachId. Reject any create or update/reassignment that breaks these equalities. |
| OWN-035 | Alert.acknowledgedByUserId → User (optional) | `CROSS_PARENT_CONSISTENCY` | When populated, acknowledging User.organizationId must equal the Organization reached through Alert.assignmentId → KPIAssignment.organizationId. Acknowledgement permission and Team/scope restrictions are separate server-side authorization checks. |
| OWN-036 | Alert.resolvedByUserId → User (optional) | `CROSS_PARENT_CONSISTENCY` | When populated, resolving User.organizationId must equal the Organization reached through Alert.assignmentId → KPIAssignment.organizationId. Role-specific resolve authority, the prohibition on Member resolution, resolution reason and required completed follow-up are separate lifecycle/authorization invariants. |
| OWN-037 | AlertEscalation.recipientUserId → User (optional) | `CROSS_PARENT_CONSISTENCY` | When populated, recipient User.organizationId must equal the Organization reached through AlertEscalation.alertId → Alert.assignmentId → KPIAssignment.organizationId. If coverageAssignmentId is also populated, its Organization must be the same. |
| OWN-038 | AlertEscalation.coverageAssignmentId → AdminCoverageAssignment (optional) | `CROSS_PARENT_CONSISTENCY` | When populated, `AdminCoverageAssignment.organizationId` must equal the Organization reached through `Alert → KPIAssignment`. Both `absentAdminRoleAssignmentId` and `coveringAdminRoleAssignmentId` must be distinct and independently resolve through `RoleAssignment.userId → User.organizationId` to that same Organization; both RoleAssignments must have `role = ADMIN`. The creator User is already tied to `organizationId` by the declared composite relation. Every AdminCoverageScope unit must belong to the coverage Organization and be within both Admins' effective scopes. Coverage must have at least one scope and one permission; delegated permissions must be a subset of the absent Admin's and covering Admin's current effective permissions. At creation and every escalation use, require coverage `startsAt <= now < endsAt`, `revokedAt IS NULL`, and a lifecycle status recognized as active by the canonical policy. Re-check both RoleAssignments' role, recognized active status, `effectiveFrom <= now` and (`effectiveTo IS NULL OR now < effectiveTo`). The Prisma status columns are strings; this decision invents no status enum or token, and unknown/unsupported values fail closed. Effective authorization is the intersection of coverage permissions, absent Admin entitlements and covering Admin entitlements, further limited to the requested action and scoped OrganizationUnits. Member 01 owns identity/tenant/RoleAssignment/scope integrity; Member 04 owns Alert escalation integration and consumes the trusted authorization decision. Organization equality alone never authorizes delegated access. See `ADMIN_COVERAGE_DELEGATION_DECISION_v1.0.md` (NWR-OWN-002). |
| OWN-039 | RootCauseRecord.categoryId → RootCauseCategory | `CROSS_PARENT_CONSISTENCY` | RootCauseCategory is Organization-scoped, not global: the canonical logical ERD and Prisma model define a required organizationId and an Organization relation. RootCauseCategory.organizationId must equal the Organization reached through RootCauseRecord.alertId → Alert.assignmentId → KPIAssignment.organizationId. A category from another Organization is invalid. |
| OWN-040 | RootCauseRecord.createdByUserId → User | `CROSS_PARENT_CONSISTENCY` | Creator User.organizationId must equal the Organization reached through RootCauseRecord.alertId → Alert.assignmentId → KPIAssignment.organizationId. |
| OWN-041 | RootCauseRecord.updatedByUserId → User (optional) | `CROSS_PARENT_CONSISTENCY` | When populated, updater User.organizationId must equal the Organization reached through RootCauseRecord.alertId → Alert.assignmentId → KPIAssignment.organizationId. |
| OWN-042 | FollowUpRecord.updatedByUserId → User | `CROSS_PARENT_CONSISTENCY` | Updater User.organizationId must equal the Organization reached through FollowUpRecord.alertId → Alert.assignmentId → KPIAssignment.organizationId. |
| OWN-043 | Comment.authorUserId → User | `CROSS_PARENT_CONSISTENCY` | The canonical logical ERD requires exactly one of Comment.alertId, observationId and teamActivityId to be non-NULL. Reject zero-parent and multiple-parent rows. The author's User.organizationId must equal the Organization of that one selected parent: Alert → KPIAssignment.organizationId; KPIObservation → KPIAssignment.organizationId; or TeamActivity.organizationId. |
| OWN-044 | Comment.teamActivityId → TeamActivity (optional) | `CROSS_PARENT_CONSISTENCY` | When populated, teamActivityId is the sole populated resource-parent FK; alertId and observationId must both be NULL. TeamActivity.organizationId must equal Comment.authorUserId → User.organizationId. NULL is valid only when exactly one of the other two parent FKs is populated. |
| OWN-045 | Evidence.uploadedByUserId → User | `CROSS_PARENT_CONSISTENCY` | The canonical logical ERD requires exactly one of Evidence.alertId, observationId and teamActivityId to be non-NULL. Reject zero-parent and multiple-parent rows. The uploader's User.organizationId must equal the Organization of that one selected parent using the same explicit parent paths as OWN-043. Evidence remains private; access, download and export require independent server-side authorization. |
| OWN-046 | Evidence.teamActivityId → TeamActivity (optional) | `CROSS_PARENT_CONSISTENCY` | When populated, teamActivityId is the sole populated resource-parent FK; alertId and observationId must both be NULL. TeamActivity.organizationId must equal Evidence.uploadedByUserId → User.organizationId. NULL is valid only when exactly one of the other two parent FKs is populated. |
| OWN-047 | Notification.recipientUserId → User (optional) | `CROSS_PARENT_CONSISTENCY / IDENTITY_DOMAIN` | The canonical logical ERD requires exactly one recipient FK: recipientUserId XOR recipientPlatformOperatorId. Both NULL and both populated are invalid. A customer notification resolves only to User; a platform notification resolves only to PlatformOperator. Never co-populate or substitute one identity domain for the other. Customer tenant/resource context and platform scope must be derived and authorized server-side by the producer; Notification recipient identity is not itself proof of authorization. |

## 4. Member 04 domain and cross-owner boundaries

Member 04 owns Alert lifecycle, escalation, root-cause/follow-up, notification contracts, report/export workflows and audit views/shared event conventions. Member 03 emits KPIBreach detection facts; Member 04 owns Alert lifecycle and must not rewrite KPI truth.

- Alert lifecycle follows the approved state machine: OPEN cannot transition directly to RESOLVED; Member cannot resolve; resolution requires a reason and any required FollowUpRecord to be COMPLETED.
- Member 04 must preserve the canonical audit event envelope and emit auditable domain facts. AuditEvent actor/scope semantics in `AUDITEVENT_ACTOR_SCOPE_DECISIONS_v1.6.1.md` are authoritative.
- Member 01 owns tenant/actor identity integrity, customer organization boundaries, RoleAssignment and delegated-coverage authorization foundations. Member 04 owns event envelope/producer guidance, audit-facing workflows and Alert escalation behavior. The Member 01 design disposition for the OWN-038 cross-owner boundary is APPROVED — DESIGN ONLY under NWR-OWN-002; Member 04 must consume the shared trusted authorization result and must not duplicate identity/scope authority.
- AuditEvent CUSTOMER, PLATFORM and SYSTEM actor-domain rules remain separate. The SYSTEM initiating-customer-user exception must not be collapsed into a simplistic one-of-three actor check.
- No change to canonical ownership allocation, identity domain, role policy or schema is proposed here.

## 5. Required acceptance tests

The following are design/test obligations, not claims that tests have run.

### OWN-034 — Alert / observation / breach

1. Valid Alert with required assignment and breach; breach observation belongs to that assignment and breach target equals observation target → accept.
2. Alert.observationId NULL while required breach and its observation are valid → accept.
3. Alert.observationId populated with the exact breach observation → accept; populated with a different observation → reject.
4. Breach observation from a different assignment, breach target different from observation target, or observation target assigned to another KPIAssignment → reject.
5. Update assignmentId, observationId or kpiBreachId to a mismatching row → reject atomically; no partial Alert update.
6. kpiBreachId NULL or reuse of a breach already linked to another Alert → reject.

### OWN-038 — delegated coverage

1. Two distinct ADMIN RoleAssignments whose subject Users both belong to the coverage Organization and whose effective windows include coverage start → accept.
2. Reusing the same RoleAssignment ID for absent and covering Admin → reject on create and update.
3. Either RoleAssignment subject User belongs to another Organization → reject; test each reference independently.
4. Either assignment is not ADMIN, is inactive under the canonical lifecycle policy, is not yet effective, or has expired → reject/deny.
5. Coverage startsAt >= endsAt, not-yet-started, ended, revoked, or not active under the canonical lifecycle policy → reject/deny; test exact start/end boundaries.
6. Any AdminCoverageScope unit belongs to another Organization or falls outside either Admin's current effective scope → reject/deny.
7. Delegated permission exceeds either Admin's current effective permissions, or does not include the requested action → deny; unknown status values and missing policy evidence fail closed.
8. Revoke or expire either RoleAssignment after coverage creation → subsequent escalation is denied immediately.
9. Update/reassign either RoleAssignment, coverage dates/status, scope or permission to invalid values → reject atomically with no partial write.
10. Concurrent revocation/reassignment and escalation must serialize or revalidate within the same transaction so stale entitlements cannot authorize the action.
11. Valid same-Organization, in-window, unrevoked coverage with scope/permission intersection containing the requested action → allow only after the shared server-side Role + Scope + Permission evaluator approves.

### OWN-039 — RootCauseCategory

1. Category and Alert in the same Organization → accept.
2. Category from another Organization → reject on create and on category reassignment.
3. Creator/updater User from another Organization → reject under OWN-040/041.

### OWN-043–046 — Comment and Evidence resource parent

1. Exactly one populated parent FK (Alert OR KPIObservation OR TeamActivity) with same-Organization author/uploader → accept.
2. All three parent FKs NULL → reject.
3. Any two or all three parent FKs populated → reject; do not add a different XOR/cardinality rule.
4. Selected parent from another Organization than author/uploader → reject.
5. Update parent FK from one valid resource to another valid same-Organization resource → allow only if exactly-one-parent invariant remains true and the caller is authorized; cross-Organization reassignment → reject.
6. Evidence download/replacement remains inaccessible until the relevant EvidenceVersion scan status is CLEAN and the caller passes resource authorization.

### OWN-047 — Notification recipient

1. User-only recipient → accept for customer-domain notification after server-side customer scope validation.
2. PlatformOperator-only recipient → accept for platform-domain notification after platform role/scope validation.
3. Both recipient FKs NULL or both populated → reject.
4. Cross-domain substitution or caller-supplied tenant/scope escalation → reject.
5. Retry attempts must remain attached to the same Notification; delivery retry does not change recipient identity.

### Common tests for all applicable OWN rows

- Same-Organization positive case and cross-Organization/tenant negative case, varying each independent parent separately.
- Update/reassignment negative case, not only create-time validation.
- Optional FK NULL and populated cases where nullable, preserving the explicit rules above.
- Atomic rollback/no-partial-write case.
- API/service authorization tests using authenticated principals; caller-supplied tenant/role/scope must not widen access.
- Worker, scheduled job and background execution must preserve source/KPI/Alert/customer-or-platform scope.
- Disposable PostgreSQL constraint tests only where a database constraint is selected.
- Preserve temporal history and effective-date semantics; do not silently rewrite historical ownership.

## 6. Evidence and migration gate

No row may be marked VERIFIED without the exact test command, observed result, commit and CI evidence. Prisma declarations and the logical ERD establish intended relationships, not installed PostgreSQL constraints or runtime isolation. Review generated SQL only after the relevant design and cross-owner decisions are approved, and replay only against a disposable PostgreSQL database. Never run destructive or experimental migrations against the existing `nuweraa` database.

This PR is documentation-only. It does not authorize schema edits, migration generation/application, SQL execution, RLS, generic triggers, production deployment or a production-ready claim.

## 7. Review record

**Author revision:** v1.1 — incorporates canonical cardinality and identity-domain rules and resolves OWN-034, OWN-038, OWN-039, OWN-043–047 clarifications.
**Member 04 reviewer decision:** Pending re-review of this revision.
**OWN IDs covered:** OWN-034–OWN-047.
**Member 01 cross-owner disposition:** APPROVED — DESIGN ONLY for tenant/actor integrity, RoleAssignment subject-Organization equality, distinct ADMIN assignments, delegated scope/permission intersection and shared AuditEvent consistency. OWN-038 is recorded in ADMIN_COVERAGE_DELEGATION_DECISION_v1.0.md (NWR-OWN-002).
**Member 04 review:** APPROVED for OWN-034–OWN-047, submitted 2026-12-02T00:21:11Z; scope and limits remain design-only.
**Design-only boundary:** No schema change, SQL execution, migration generation/application, database constraint installation, API implementation, tests, CI, runtime tenant-isolation verification or release gate is claimed or authorized by this record.

**Current status:** APPROVED — DESIGN ONLY for OWN-034–OWN-047 and the Member 01 cross-owner OWN-038 boundary. No implementation finding is marked implemented or verified.
