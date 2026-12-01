# NUWERAA — Member 02 Ownership Integrity Approval Specification v1.0

**Status:** APPROVAL REQUESTED — NOT APPROVED. Design review only.
**Source baseline:** Current `main` 61-edge ownership register and `prisma/schema.prisma`, reconciled with the approved Member 02 work pack.
**Scope:** Member 02 technical ownership rows and the cross-domain boundaries listed below.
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
| OWN-015 | DataSourceAccessGrant.dataSourceId → DataSource | `CROSS_PARENT_CONSISTENCY` | DataSource, optional OrganizationUnit and optional Team must resolve to one Organization. The schema also references a granting RoleAssignment; verify its subject User resolves to that same Organization. The candidate exactly-one-of organizationUnitId/teamId rule remains unapproved and must be confirmed before encoding. |
| OWN-016 | DataSourceAccessGrant.organizationUnitId → OrganizationUnit (optional) | `CROSS_PARENT_CONSISTENCY` | When populated, OrganizationUnit.organizationId must equal DataSource.organizationId. |
| OWN-017 | DataSourceAccessGrant.teamId → Team (optional) | `CROSS_PARENT_CONSISTENCY` | When populated, Team.organizationId must equal DataSource.organizationId; preserve the approved optional-scope semantics. |
| OWN-018 | DataSourceActivationRequest.dataSourceId → DataSource | `CROSS_PARENT_CONSISTENCY` | DataSource, requesting User, optional reviewing User and optional SourceValidationRun must resolve to one Organization. |
| OWN-019 | DataSourceActivationRequest.requestedByUserId → User | `CROSS_PARENT_CONSISTENCY` | Requester User.organizationId must equal DataSource.organizationId. |
| OWN-020 | DataSourceActivationRequest.reviewedByUserId → User (optional) | `CROSS_PARENT_CONSISTENCY` | When populated, reviewer User.organizationId must equal DataSource.organizationId; reviewer activation authority is separately authorized. |
| OWN-021 | IngestionRun.dataSourceId → DataSource | `FK_OWNERSHIP_INHERITANCE` | Run inherits organization through DataSource. Enforce worker/job scope and source lifecycle; no trigger solely for this edge. |
| OWN-022 | IngestionRun.startedByUserId → User (optional) | `CROSS_PARENT_CONSISTENCY` | When populated, initiating User.organizationId must equal DataSource.organizationId. NULL is permitted only for approved scheduled/system run modes. |
| OWN-023 | DataQualityRule.dataSourceId → DataSource | `FK_OWNERSHIP_INHERITANCE` | Rule inherits organization through DataSource; enforce source-scoped read/write and ACTIVE/TESTING lifecycle policy. |
| OWN-024 | DataQualityRule.createdByUserId → User | `CROSS_PARENT_CONSISTENCY` | Creator User.organizationId must equal DataSource.organizationId; create permission is separately checked. |
| OWN-025 | SourceValidationRun.dataSourceId → DataSource | `FK_OWNERSHIP_INHERITANCE` | Validation run inherits organization through DataSource; worker scope and source lifecycle are separately enforced. |
| OWN-026 | PhysicalField.dataSourceId → DataSource | `FK_OWNERSHIP_INHERITANCE` | Discovered field inherits organization through DataSource; no trigger solely for inheritance. |
| OWN-027 | FieldMapping.semanticVariableId → SemanticVariable | `CROSS_PARENT_CONSISTENCY` | SemanticVariable.organizationId must equal the organization resolved through physicalFieldId → PhysicalField → DataSource. |
| OWN-028 | FieldMapping.createdByUserId → User | `CROSS_PARENT_CONSISTENCY` | Creator User.organizationId must equal the organization resolved through PhysicalField → DataSource; mapping permission is separate. |
| OWN-059 | SupportTicketMessage.authorUserId → User (optional) | `CROSS_PARENT_TENANT_CONSISTENCY` | When customer author is populated, User.Organization.tenantId must equal SupportTicket.tenantId via SupportTicketMessage.supportTicketId. authorOperatorId is a separate PlatformOperator identity path. |

## 4. Member 02 domain and cross-owner boundaries

Member02 owns source/connector lifecycle, access grants, activation requests, ingestion, validation, physical-to-semantic mapping, data quality and SupportTicket/RecoveryCase workflow records. Member01 owns customer identity verification/session security and trusted tenant context. For SupportTicketMessage, preserve separate customer User and PlatformOperator author domains; the canonical author-domain cardinality rule must be confirmed before enforcing XOR/exclusivity. Never compare Tenant UUID with Organization UUID.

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
