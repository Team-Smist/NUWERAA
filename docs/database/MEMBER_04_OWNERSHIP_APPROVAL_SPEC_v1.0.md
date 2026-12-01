# NUWERAA — Member 04 Ownership Integrity Approval Specification v1.0

**Status:** APPROVAL REQUESTED — NOT APPROVED. Design review only.
**Source baseline:** Current `main` 61-edge ownership register and `prisma/schema.prisma`, reconciled with the approved Member 04 work pack.
**Scope:** Member 04 technical ownership rows and the cross-domain boundaries listed below.
**Change boundary:** Documentation only. No Prisma schema, SQL, migration, API, runtime configuration or database changed.

## 1. Decision requested

Review the assigned OWN rows and record one of:
- **APPROVED** — classifications and design direction accepted; implementation remains separately gated.
- **APPROVED WITH CHANGES** — list exact OWN IDs and required corrections.
- **CHANGES REQUIRED** — design is not accepted; identify blockers.
- **BLOCKED** — state dependency, owner, impact, next action and due date.

This is not implementation approval, migration approval or evidence of runtime tenant isolation.

## 2. Enforcement principles

- `FK_OWNERSHIP_INHERITANCE`: one authoritative tenant-owned parent. Retain ordinary FK, enforce server-side scoped access and explicit parent ownership immutability; no trigger solely for inheritance.
- `CROSS_PARENT_CONSISTENCY`: independent customer parents must resolve to the same Organization. Transactional service validation is mandatory; review a narrowly scoped DB constraint only where FKs cannot express equality.
- `CROSS_PARENT_TENANT_CONSISTENCY`: compare Tenant to Tenant via User → Organization → Tenant. Never compare Tenant UUID directly with Organization UUID.
- `PLATFORM_SCOPE_VALIDATION`: preserve separate PlatformOperator identity and authorization; do not attach a customer Organization to a platform-only actor.
- `ON UPDATE RESTRICT` on a parent key alone does not prevent changing a child FK to another valid parent. Parent ownership immutability requires an explicit reviewed mechanism.
- Database consistency is not action authorization. API/query/worker/export paths must derive trusted tenant and scope server-side and enforce Role + Scope + Permission, default deny.
- No generic triggers, RLS, denormalized tenant columns or schema changes are authorized by this document.

## 3. OWN-level disposition

| OWN ID | Child relation | Classification | Required invariant / design direction |
|---|---|---|---|
| OWN-034 | Alert.assignmentId → KPIAssignment | `CROSS_PARENT_CONSISTENCY` | Alert assignment, optional observation and KPIBreach must resolve to the same Organization and compatible assignment/observation context. |
| OWN-035 | Alert.acknowledgedByUserId → User (optional) | `CROSS_PARENT_CONSISTENCY` | When populated, acknowledging User.organizationId must equal Alert assignment organization; acknowledgement permission and Team/scope restrictions are separate. |
| OWN-036 | Alert.resolvedByUserId → User (optional) | `CROSS_PARENT_CONSISTENCY` | When populated, resolving User.organizationId must equal Alert assignment organization; role-specific resolve authority and mandatory resolution reason/follow-up are separate. |
| OWN-037 | AlertEscalation.recipientUserId → User (optional) | `CROSS_PARENT_CONSISTENCY` | When populated, recipient User.organizationId must equal organization resolved through Alert → KPIAssignment. |
| OWN-038 | AlertEscalation.coverageAssignmentId → AdminCoverageAssignment (optional) | `CROSS_PARENT_CONSISTENCY` | When populated, coverage assignment organization must equal Alert organization; delegated scope/permission validity is separately checked with Member01. |
| OWN-039 | RootCauseRecord.categoryId → RootCauseCategory | `CROSS_PARENT_CONSISTENCY / SCOPE_CONFIRMATION` | Confirm from the live RootCauseCategory model whether categories are organization-scoped or global. If organization-scoped, category organization must equal linked Alert organization; if global, document that explicit canonical exception. Do not invent organization scope. |
| OWN-040 | RootCauseRecord.createdByUserId → User | `CROSS_PARENT_CONSISTENCY` | Creator User.organizationId must equal linked Alert organization. |
| OWN-041 | RootCauseRecord.updatedByUserId → User (optional) | `CROSS_PARENT_CONSISTENCY` | When populated, updater User.organizationId must equal linked Alert organization. |
| OWN-042 | FollowUpRecord.updatedByUserId → User | `CROSS_PARENT_CONSISTENCY` | Updater User.organizationId must equal linked Alert organization. |
| OWN-043 | Comment.authorUserId → User | `CROSS_PARENT_CONSISTENCY` | Author User.organizationId must equal the organization of each populated parent resource (Alert, KPIObservation, TeamActivity); verify permitted parent combinations. |
| OWN-044 | Comment.teamActivityId → TeamActivity (optional) | `CROSS_PARENT_CONSISTENCY` | When populated, TeamActivity organization must equal author User organization and any other populated resource organization. |
| OWN-045 | Evidence.uploadedByUserId → User | `CROSS_PARENT_CONSISTENCY` | Uploader User.organizationId must equal organization of each populated parent resource (Alert, KPIObservation, TeamActivity); private evidence access remains mandatory. |
| OWN-046 | Evidence.teamActivityId → TeamActivity (optional) | `CROSS_PARENT_CONSISTENCY` | When populated, TeamActivity organization must equal uploader User organization and any other populated resource organization. |
| OWN-047 | Notification.recipientUserId → User (optional) | `CROSS_PARENT_CONSISTENCY / IDENTITY_DOMAIN` | If customer recipientUserId is populated, tenant/resource context must match that User. Preserve separate recipientPlatformOperatorId handling; customer and platform recipient domains must not be conflated. |

## 4. Member 04 domain and cross-owner boundaries

Member04 owns Alert lifecycle, escalation, root-cause/follow-up, notification contracts, report/export workflows and audit views/shared event conventions. Member03 emits KPIBreach detection facts; Member04 owns Alert lifecycle. Member cannot resolve; Team Leader/Admin/Super Admin resolution scope follows approved policy. AuditEvent actor/scope semantics in AUDITEVENT_ACTOR_SCOPE_DECISIONS_v1.6.1.md are authoritative. Member01 owns tenant/actor identity integrity; Member04 owns event envelope, producer contract and audit-facing workflows. Joint Member01/04 review is required.

## 5. Mandatory tests

For every applicable OWN row, provide:
1. Same-organization positive case.
2. Cross-organization/tenant negative case; vary each independent parent separately.
3. Update/reassignment negative case, not only insert.
4. Optional FK NULL and populated cases where nullable.
5. Atomic rollback/no-partial-write case.
6. API/service authorization test using authenticated principals; caller-supplied tenant/role/scope must not widen access.
7. Disposable PostgreSQL constraint test where a DB constraint is selected.

Additional domain checks:
- Worker, scheduled job and background execution must preserve source/KPI/alert scope.
- Preserve temporal history and effective-date semantics; do not silently rewrite historical ownership.
- Verify resource-parent combinations and actor-domain nullability against the canonical model before adding XOR or cardinality constraints.

## 6. Evidence and migration gate

No row may be marked VERIFIED without exact test command, result, commit and CI evidence. Prisma declarations or static checks do not prove PostgreSQL constraints or runtime isolation. Review generated SQL only after design approval and replay only against a disposable PostgreSQL database. Never run destructive or experimental migrations against the existing `nuweraa` database.

## 7. Approval record

Reviewer: ____________________  
Date: ____________________  
Decision: APPROVED / APPROVED WITH CHANGES / CHANGES REQUIRED / BLOCKED  
OWN IDs covered: ____________________  
Required changes / conditions: ____________________  
Design-only approval (implementation and migration still gated): YES / NO

**Current status:** APPROVAL REQUESTED / PENDING. No implementation finding is marked fixed or verified by this document.
