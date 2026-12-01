# NUWERAA — Member 05 AI Ownership-Integrity Technical Review Specification v1.0

**Status:** REVIEW PACKAGE — APPROVAL REQUESTED; NO APPROVAL RECORDED.
**Source baseline:** Current 61-edge ownership register and `prisma/schema.prisma`, reconciled with the Member 01 tenant-integrity correction plan.
**Scope:** Member 05 technical review of OWN-001–003 AI ownership consistency and the Member 05 platform-identity boundaries below.
**Change boundary:** Documentation only. No Prisma schema, SQL, migration, API, runtime configuration or database changed.

## 1. Decision requested

Member 05 is requested to review the AI-domain consistency rules and platform-identity boundaries and record one of:
- **APPROVED** — the Member 05 technical review scope and design direction are accepted; implementation remains separately gated.
- **APPROVED WITH CHANGES** — list exact OWN IDs and required corrections.
- **CHANGES REQUIRED** — the design is not accepted; identify blockers.
- **BLOCKED** — state dependency, owner, impact, next action and due date.

This is design review only. It is not implementation approval, migration approval, reassignment of canonical OWN-row accountability, or evidence of runtime tenant isolation.

## 2. Enforcement principles

- `FK_OWNERSHIP_INHERITANCE`: one authoritative tenant-owned parent. Retain ordinary FK, enforce server-side scoped access and explicit parent ownership immutability; no trigger solely for inheritance.
- `CROSS_PARENT_CONSISTENCY`: independent customer parents must resolve to the same Organization. Transactional service validation is mandatory; review a narrowly scoped DB constraint only where FKs cannot express equality.
- `CROSS_PARENT_TENANT_CONSISTENCY`: compare Tenant to Tenant via User → Organization → Tenant. Never compare Tenant UUID directly with Organization UUID.
- `PLATFORM_SCOPE_VALIDATION`: preserve separate PlatformOperator identity and authorization; do not attach a customer Organization to a platform-only actor.
- `ON UPDATE RESTRICT` on a parent key alone does not prevent changing a child FK to another valid parent. Parent ownership immutability requires an explicit reviewed mechanism.
- Database consistency is not action authorization. API/query/worker/export paths must derive trusted tenant and scope server-side and enforce Role + Scope + Permission, default deny.
- No generic triggers, RLS, denormalized tenant columns or schema changes are authorized by this document.

## 3. OWN-level technical review scope

The row-level owner and status below are taken from the canonical 61-edge register. Member 05's review is technical/domain review; it does not change the accountable owner.

| OWN ID | Child relation | Canonical accountable owner | Member 05 review responsibility | Required invariant / design direction |
|---|---|---|---|---|
| OWN-001 | AIInsightObservation.aiInsightId → AIInsight | Member04 | AI-domain technical review | AIInsight.organizationId must equal KPIObservation.organizationId resolved via KPIObservation.assignmentId → KPIAssignment.organizationId. |
| OWN-002 | AIInsightAnomaly.aiInsightId → AIInsight | Member04 | AI-domain technical review | AIInsight.organizationId must equal AnomalyDetectionResult.organizationId resolved via AnomalyDetectionResult.observationId → KPIObservation.assignmentId → KPIAssignment.organizationId. |
| OWN-003 | AIInsightAlert.aiInsightId → AIInsight | Member04 | AI-domain technical review | AIInsight.organizationId must equal Alert.organizationId resolved via Alert.assignmentId → KPIAssignment.organizationId. |

**Allocation interpretation:** The canonical 61-edge register assigns OWN-001–003 to Member04. The Member01 tenant-integrity correction plan's domain-allocation table identifies AIInsight as a Member05 technical domain, but explicitly states that the domain guide is not a substitute for row-by-row assignment. Therefore, this PR preserves Member04 as the accountable owner of these three canonical rows and records Member05 as the AI-domain technical reviewer. No owner transfer is proposed or authorized by this PR. Any future transfer must be made through the project's ownership change-control process and update the canonical row-level register with affected-owner agreement.

## 4. Member 05 domain and cross-owner boundaries

Member05 provides technical review for AI adapter and safe AI integration, Control Console operational features and platform operations. This technical review responsibility does not override the canonical accountable owner recorded for an individual OWN row.

Platform RecoveryCase references `targetPlatformOperatorId`, `verifiedByOperatorId` and `approvedByPlatformOperatorId` remain PlatformOperator-only; do not conflate them with customer User. Member01 owns customer User → Organization → Tenant checks for OWN-060/061; Member05 reviews platform identity semantics and recovery operations. `Notification.recipientPlatformOperatorId` remains separate from `recipientUserId`. AI remains advisory and cannot change KPI truth, permissions, formulas/targets, transfer approvals, Alert state or deletion.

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
Review scope: Member 05 technical review of OWN-001–003 and platform-identity boundaries  
Required changes / conditions: ____________________  
Design-only approval (implementation, ownership transfer and migration still gated): YES / NO

**Current status:** APPROVAL REQUESTED / PENDING. No implementation finding is marked fixed or verified by this document.
