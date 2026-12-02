# NUWERAA — Member 02 Ownership Integrity Approval Specification v1.0

**Status:** APPROVED WITH CHANGES — DESIGN ONLY. Implementation, migration and runtime verification remain separately gated.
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
- Reconciliation with the 61-edge register: its per-child-table deferred-trigger language is a proposed baseline, not an approved blanket implementation mandate. For these Member 02 rows, enforcement is selected by the actual invariant. Single-parent ownership inheritance does not justify a trigger by itself. Cross-parent consistency always requires transactional service validation; consider a narrowly scoped database constraint only where the canonical FK structure cannot express the invariant and after separate schema/SQL review. A single table-level constraint may validate several related OWN edges; do not create one trigger per FK edge by default.
- Parent organization ownership must be immutable or protected by a separately reviewed parent-update mechanism. `ON UPDATE RESTRICT` on a parent primary key alone does not stop reassignment of a child FK to a different valid parent.

## 3. OWN-level disposition

| OWN ID | Child relation | Classification | Required invariant / design direction |
|---|---|---|---|
| OWN-015 | DataSourceAccessGrant.dataSourceId → DataSource | `CROSS_PARENT_CONSISTENCY` | DataSource, exactly one scope target (OrganizationUnit XOR Team), and the User assigned by the granting RoleAssignment must resolve to the same Organization. The exactly-one scope-target rule is accepted as a Member 02 domain invariant for this design package; implementation still requires separate schema/API approval. |
| OWN-016 | DataSourceAccessGrant.organizationUnitId → OrganizationUnit (nullable FK) | `CROSS_PARENT_CONSISTENCY` | When populated, OrganizationUnit.organizationId must equal DataSource.organizationId. OWN-015 requires exactly one of organizationUnitId or teamId to be populated; each individual FK remains nullable, but both NULL and both populated are invalid grant states. |
| OWN-017 | DataSourceAccessGrant.teamId → Team (nullable FK) | `CROSS_PARENT_CONSISTENCY` | When populated, Team.organizationId must equal DataSource.organizationId. OWN-015 requires exactly one of organizationUnitId or teamId to be populated; each individual FK remains nullable, but both NULL and both populated are invalid grant states. |
| OWN-018 | DataSourceActivationRequest.dataSourceId → DataSource | `CROSS_PARENT_CONSISTENCY` | DataSource, requesting User, optional reviewing User and optional SourceValidationRun must resolve to one Organization. If `validationRunId` is populated, that SourceValidationRun must belong to this exact DataSource (`SourceValidationRun.dataSourceId = DataSourceActivationRequest.dataSourceId`), not merely another DataSource in the same Organization. |
| OWN-019 | DataSourceActivationRequest.requestedByUserId → User | `CROSS_PARENT_CONSISTENCY` | Requester User.organizationId must equal DataSource.organizationId. |
| OWN-020 | DataSourceActivationRequest.reviewedByUserId → User (optional) | `CROSS_PARENT_CONSISTENCY` | When populated, reviewer User.organizationId must equal DataSource.organizationId; reviewer activation authority is separately authorized. |
| OWN-021 | IngestionRun.dataSourceId → DataSource | `FK_OWNERSHIP_INHERITANCE` | Run inherits organization through DataSource. Enforce worker/job scope and source lifecycle; no trigger solely for this edge. The optional `startedByUserId` consistency is separately covered by OWN-022. |
| OWN-022 | IngestionRun.startedByUserId → User (optional) | `CROSS_PARENT_CONSISTENCY` | When populated, initiating User.organizationId must equal DataSource.organizationId. NULL is permitted only for approved scheduled/system run modes. |
| OWN-023 | DataQualityRule.dataSourceId → DataSource | `FK_OWNERSHIP_INHERITANCE` | Rule inherits organization through DataSource; enforce source-scoped read/write and ACTIVE/TESTING lifecycle policy; no trigger solely for this edge. Creator consistency is separately covered by OWN-024. |
| OWN-024 | DataQualityRule.createdByUserId → User | `CROSS_PARENT_CONSISTENCY` | Creator User.organizationId must equal DataSource.organizationId; create permission is separately checked. |
| OWN-025 | SourceValidationRun.dataSourceId → DataSource | `FK_OWNERSHIP_INHERITANCE` | Validation run inherits organization through DataSource; worker scope and source lifecycle are separately enforced; no trigger solely for this edge. Additionally, when `ingestionRunId` is populated, the referenced IngestionRun must belong to the same exact DataSource (`IngestionRun.dataSourceId = SourceValidationRun.dataSourceId`), not merely the same Organization. |
| OWN-026 | PhysicalField.dataSourceId → DataSource | `FK_OWNERSHIP_INHERITANCE` | Discovered field inherits organization through DataSource; no trigger solely for inheritance. |
| OWN-027 | FieldMapping.semanticVariableId → SemanticVariable | `CROSS_PARENT_CONSISTENCY` | SemanticVariable.organizationId must equal the organization resolved through physicalFieldId → PhysicalField → DataSource. |
| OWN-028 | FieldMapping.createdByUserId → User | `CROSS_PARENT_CONSISTENCY` | Creator User.organizationId must equal the organization resolved through PhysicalField → DataSource; mapping permission is separate. |
| OWN-059 | SupportTicketMessage.authorUserId → User (optional) | `CROSS_PARENT_TENANT_CONSISTENCY` | When customer author is populated, User.Organization.tenantId must equal SupportTicket.tenantId via SupportTicketMessage.supportTicketId. `authorOperatorId` is a separate PlatformOperator identity path and must not be resolved through customer Organization. Both author FKs are nullable in the live Prisma model; do not impose XOR/exclusivity until the canonical author-domain cardinality rule is explicitly confirmed by the owning architecture decision. |

## 4. Reconciliation and enforcement disposition

The 61-edge register currently proposes a dedicated deferred constraint trigger for every listed child table. That is not adopted as a blanket recommendation for this package. The following disposition applies to the Member 02 rows only:

| OWN IDs | Invariant class | Minimum required enforcement | Database enforcement position |
|---|---|---|---|
| OWN-021, OWN-023, OWN-025, OWN-026 | Single-parent ownership inheritance | Ordinary FK plus server-side source-scoped access, worker/job scope, lifecycle checks and parent-ownership immutability | No trigger solely because the child inherits ownership from one DataSource. |
| OWN-015–017 | Cross-parent organization consistency plus exactly-one scope target and grantor-role subject consistency | Transactional validation of DataSource, exactly one scope target and granting RoleAssignment's assigned User | Review one narrowly scoped DataSourceAccessGrant row-level constraint only if the canonical FK design cannot enforce all equalities; no per-edge trigger mandate. |
| OWN-018–020 | Cross-parent organization consistency plus exact validation-run/DataSource identity match | Transactional validation of requester, optional reviewer and optional validation run against the DataSource | Review one narrowly scoped DataSourceActivationRequest constraint only if FKs cannot express the required equalities. |
| OWN-022 | Optional actor-to-source organization consistency | Validate non-NULL startedByUser against DataSource organization; NULL only for approved scheduled/system run modes | Consider a narrowly scoped IngestionRun constraint only if required after FK capability review. |
| OWN-024 | Creator-to-source organization consistency | Validate creator User against DataSource organization | Consider a narrowly scoped DataQualityRule constraint only if required after FK capability review. |
| OWN-025 (related `ingestionRunId`) | Exact source identity consistency | If populated, referenced IngestionRun.dataSourceId must equal SourceValidationRun.dataSourceId | Review one narrowly scoped SourceValidationRun constraint only if FKs cannot express this equality. |
| OWN-027–028 | Cross-parent organization consistency across PhysicalField/DataSource, SemanticVariable and creator User | Validate both SemanticVariable and creator User against the organization resolved through PhysicalField → DataSource | Review one narrowly scoped FieldMapping constraint only if FKs cannot express both equalities. |
| OWN-059 | Cross-parent tenant consistency across SupportTicket and customer User | Compare SupportTicket.tenantId with User.Organization.tenantId; keep PlatformOperator separate | Review one narrowly scoped SupportTicketMessage constraint only if FKs cannot express this equality. Author XOR remains unapproved pending canonical cardinality decision. |

This table resolves the difference in enforcement direction without changing the canonical ownership allocation, Prisma schema, SQL or migration. The register's generic trigger proposal remains unapproved; database mechanisms require separate design approval and disposable-PostgreSQL evidence.

## 5. Member 02 domain and cross-owner boundaries

Member02 owns source/connector lifecycle, access grants, activation requests, ingestion, validation, physical-to-semantic mapping, data quality and SupportTicket/RecoveryCase workflow records. Member01 owns customer identity verification/session security and trusted tenant context. For SupportTicketMessage, preserve separate customer User and PlatformOperator author domains; the canonical author-domain cardinality rule must be confirmed before enforcing XOR/exclusivity. Never compare Tenant UUID with Organization UUID.

## 6. Mandatory tests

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
- Verify resource-parent combinations and actor-domain nullability against the canonical model before adding any XOR/cardinality constraint not explicitly accepted in this design. The OrganizationUnit XOR Team grant-target invariant for OWN-015–017 is explicitly accepted here as a Member 02 domain decision; it is not yet implemented or schema-approved. OWN-059 author XOR remains unapproved pending the canonical author-domain cardinality decision.

## 7. Evidence and migration gate

No row may be marked VERIFIED without exact test command, result, commit and CI evidence. Prisma declarations or static checks do not prove PostgreSQL constraints or runtime isolation. Review generated SQL only after design approval and replay only against a disposable PostgreSQL database. Never run destructive or experimental migrations against the existing `nuweraa` database.

## 8. Approval record

Reviewer: Member 02 (domain owner)  
Date: 2026-12-02  
Decision: **APPROVED — DESIGN ONLY**  
OWN IDs covered: **OWN-015–OWN-028 and OWN-059**  
Required changes / conditions:
- OWN-015–017: apply the approved OrganizationUnit-or-Team-only grant scope (exactly one target) and validate the granting RoleAssignment's assigned User against the DataSource organization.
- OWN-018–020: validate requester/reviewer organization and require any referenced validation run to belong to the exact DataSource.
- OWN-021, OWN-023, OWN-025, OWN-026: retain inheritance classification; do not add triggers solely for single-parent inheritance.
- OWN-022 and OWN-024: enforce optional actor/creator organization consistency; preserve approved NULL semantics for scheduled/system ingestion.
- OWN-025: additionally require a populated ingestionRunId to reference an IngestionRun for the same exact DataSource.
- OWN-027–028: validate SemanticVariable and creator User against the organization resolved through PhysicalField → DataSource.
- OWN-059: compare customer User organization tenant to SupportTicket tenant; preserve separate PlatformOperator identity and defer author XOR until canonical cardinality is approved.
- Reconcile the register's proposed per-child trigger wording using the invariant-based disposition in Section 4. No implementation or migration is approved by this decision.
Design-only approval (implementation and migration still gated): **YES**

## 9. Final Member 02 review checklist — revision 1.1

The following checklist makes the Member 02 review conditions directly verifiable against the live Prisma model. It does not change the canonical owner allocation or authorize implementation.

| Review item | Explicit acceptance condition | Required evidence before an edge can be marked VERIFIED |
|---|---|---|
| OWN-015–017 — DataSourceAccessGrant | `dataSourceId` resolves to DataSource organization; exactly one of `organizationUnitId` or `teamId` is non-NULL; the populated target resolves to that same organization; `grantedByRoleAssignmentId` resolves through RoleAssignment.userId → User.organizationId to that organization. The FK and organization checks do not themselves authorize the grant. | Valid unit-target and team-target cases; reject both NULL and both populated; reject cross-organization DataSource, target and grantor subject independently; reject reassignment to another organization; service test proves authenticated actor has the required active Role + Scope + Permission. |
| OWN-018–020 — DataSourceActivationRequest | DataSource and requester resolve to one organization; optional reviewer, when present, resolves to that organization; optional validationRunId, when present, references a SourceValidationRun whose dataSourceId equals this request's exact dataSourceId. | Same-organization create; cross-organization requester/reviewer negatives; validation run from another DataSource in same organization rejected; NULL/populated reviewer and validationRun cases; update/reassignment and rollback. Reviewer activation authority is separately checked server-side. |
| OWN-021, OWN-023, OWN-026 — single-parent inheritance | IngestionRun, DataQualityRule and PhysicalField inherit organization only through their exact DataSource FK. Do not add a trigger solely for the inheritance edge. | FK existence/delete behavior; source-scoped service/worker authorization; reject unauthorized source access; parent organization ownership immutability or separately reviewed drift protection. |
| OWN-022 — IngestionRun.startedByUserId | If populated, the User must resolve to DataSource.organizationId. NULL is permitted only for the approved scheduled/system run mode; the current Prisma enum is MANUAL / DAILY_SCHEDULED, so the service must define which mode permits a NULL actor and enforce it explicitly. | Manual and scheduled actor/null combinations; cross-organization actor rejection; update/reassignment; transaction rollback. |
| OWN-024 — DataQualityRule.createdByUserId | Creator User.organizationId equals DataSource.organizationId; rule creation permission remains a separate authorization check. | Same-organization positive; cross-organization creator rejection; reassignment; default-deny service authorization. |
| OWN-025 — SourceValidationRun | SourceValidationRun inherits organization through DataSource. If ingestionRunId is populated, IngestionRun.dataSourceId must equal SourceValidationRun.dataSourceId exactly (same organization alone is insufficient). | Same-source positive; different-source/same-organization negative; cross-organization negative; NULL/populated ingestionRunId; update/reassignment and rollback. |
| OWN-027–028 — FieldMapping | Resolve the authoritative organization through physicalFieldId → PhysicalField → DataSource. Both SemanticVariable.organizationId and createdByUserId → User.organizationId must equal it. | Same-organization positive; independently substitute SemanticVariable and creator from another organization; update either FK; rollback; mapping authorization test. |
| OWN-059 — SupportTicketMessage | When authorUserId is populated, resolve User.organizationId → Organization.tenantId and require equality with SupportTicket.tenantId. When authorOperatorId is populated, validate only through the separate PlatformOperator domain and platform authorization. The live Prisma model makes both author FKs nullable; no XOR/cardinality rule is accepted by this package. | Customer same-tenant positive; cross-tenant customer author negative; platform-operator path tested independently; NULL behavior preserved; if both/none are possible, preserve schema behavior until the canonical author-cardinality decision is recorded; update and rollback. |

### Review disposition and closure rule

- Member 02's 1 December comment recorded **APPROVED WITH CHANGES — DESIGN ONLY** and identified two conditions: reconcile the 61-edge register's proposed trigger wording, and record an explicit OWN-level domain-owner decision.
- The specification now contains the invariant-based reconciliation in Section 4 and the explicit OWN-level decision in Section 8. The exact acceptance conditions are expanded above for independent re-review.
- Member 02 recorded **APPROVED WITH CHANGES — DESIGN ONLY** for OWN-015–028 and OWN-059, identifying the exact acceptance conditions above (PR comment `7322862205`). The revised revision 1.1 checklist was then posted for final handoff, followed by Member 02's subsequent **“approved”** comment (`7346706337`). This closes the Member 02 design-review conditions for this specification.
- The accepted OWN-level conditions above remain mandatory design constraints for any later implementation; recording design approval does not assert that those controls have been implemented or tested.
- The PR branch has been synchronized with current `main` for this revision. Fresh CI, if configured, must be assessed against the resulting commit; no CI result is inferred here.
- Implementation, Prisma schema changes, SQL, migration generation/application, disposable PostgreSQL replay, API authorization and runtime tenant isolation remain separate gates and require their own review and evidence.

**Final status:** **APPROVED — DESIGN ONLY** for OWN-015–028 and OWN-059. No implementation finding is marked implemented or verified.
