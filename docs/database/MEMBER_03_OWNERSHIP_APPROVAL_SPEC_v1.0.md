# NUWERAA — Member 03 Ownership Integrity Approval Specification v1.0

**Status:** APPROVAL REQUESTED — NOT APPROVED. Design review only.
**Source baseline:** Current `main` 61-edge ownership register and `prisma/schema.prisma`, reconciled with the approved Member 03 work pack.
**Scope:** Member 03 technical ownership rows and the cross-domain boundaries listed below.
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
| OWN-029 | KPIDefinitionVersion.kpiDefinitionId → KPIDefinition | `FK_OWNERSHIP_INHERITANCE` | Version inherits organization through KPIDefinition; preserve version uniqueness, immutable history and effective-date semantics. |
| OWN-030 | KPIFormulaVariable.semanticVariableId → SemanticVariable | `CROSS_PARENT_CONSISTENCY` | SemanticVariable.organizationId must equal the organization resolved through definitionVersionId → KPIDefinitionVersion → KPIDefinition. |
| OWN-031 | KPITarget.assignmentId → KPIAssignment | `FK_OWNERSHIP_INHERITANCE` | Target inherits organization through KPIAssignment; preserve effective-dated target versioning. |
| OWN-032 | KPIObservation.assignmentId → KPIAssignment | `CROSS_PARENT_CONSISTENCY` | Assignment, KPIDefinitionVersion and KPITarget must resolve to the same Organization and compatible KPI definition/assignment context. Validate every parent, not only assignmentId. |
| OWN-033 | KPIStatus.assignmentId → KPIAssignment | `CROSS_PARENT_CONSISTENCY` | Assignment, optional KPIObservation and KPITarget must resolve to one Organization and the same assignment/period context; explicitly test observationId NULL and populated. |

## 4. Member 03 domain and cross-owner boundaries

Member03 owns restricted formula parsing/evaluation, deterministic KPI calculation, KPI dashboards and subscription/payment eligibility facts. Preserve separate KPIDefinition, KPIAssignment, KPITarget, KPIObservation, KPIStatus and KPIBreach entities. Every KPIAssignment requires an explicit effective-dated target. KPI status period identity and target selection must be reproducible. AI is advisory only and never changes KPI truth.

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
