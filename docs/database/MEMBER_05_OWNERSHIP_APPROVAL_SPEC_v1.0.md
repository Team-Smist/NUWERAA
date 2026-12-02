# NUWERAA — Member 05 AI Ownership-Integrity Technical Review Specification v1.1

**Status:** REVIEW PACKAGE — APPROVAL REQUESTED; NO APPROVAL RECORDED.
**Source baseline:** Current 61-edge ownership register, `prisma/schema.prisma`, approved D-034 and the Member 01 tenant-integrity correction plan.
**Scope:** Member 05 technical review of OWN-001–003 AI ownership consistency and the Member 05 platform-identity boundaries below.
**Change boundary:** Documentation only. No Prisma schema, SQL, migration, API, runtime configuration or database changed.

## 1. Decision requested

Member 05 is requested to review the AI-domain consistency rules and platform-identity boundaries and record one of:
- **APPROVED** — the Member 05 technical review scope and design direction are accepted; implementation remains separately gated.
- **APPROVED WITH CHANGES** — list exact OWN IDs and required corrections.
- **CHANGES REQUIRED** — the design is not accepted; identify blockers.
- **BLOCKED** — state dependency, owner, impact, next action and due date.

This is design review only. It is not implementation approval, migration approval, reassignment of canonical OWN-row accountability, or evidence of runtime tenant isolation.

## 2. OWN-001–003 enforcement principles

- `FK_OWNERSHIP_INHERITANCE`: one authoritative tenant-owned parent. Retain ordinary FK, enforce server-side scoped access and explicit parent ownership immutability; no trigger solely for inheritance.
- `CROSS_PARENT_CONSISTENCY`: independent customer parents must resolve to the same Organization. Transactional service validation is mandatory. For OWN-001–003, the canonical 61-edge specification additionally proposes three dedicated, child-table-specific PostgreSQL constraint triggers because ordinary independent FKs do not prove this cross-parent equality.
- `CROSS_PARENT_TENANT_CONSISTENCY`: compare Tenant to Tenant via User → Organization → Tenant. Never compare Tenant UUID directly with Organization UUID.
- `PLATFORM_SCOPE_VALIDATION`: preserve separate PlatformOperator identity and authorization; do not attach a customer Organization to a platform-only actor.
- `ON UPDATE RESTRICT` on a parent key alone does not prevent changing a child FK to another valid parent. Parent ownership immutability requires an explicit reviewed mechanism.
- Database consistency is not action authorization. API/query/worker/export paths must derive trusted tenant and scope server-side and enforce Role + Scope + Permission, default deny.
- No generic triggers, RLS, denormalized tenant columns or schema changes are authorized by this document.

### 2.1 OWN-001–003 proposed database enforcement

The following preserves the canonical 61-edge enforcement proposal. These are **proposed controls only**: this PR does not approve SQL, schema changes, migration generation/application or runtime implementation.

Use three separate, child-table-specific PostgreSQL constraint triggers:
- `AIInsightObservation` — OWN-001.
- `AIInsightAnomaly` — OWN-002.
- `AIInsightAlert` — OWN-003.

Each proposed trigger is an `AFTER INSERT OR UPDATE`, `DEFERRABLE INITIALLY DEFERRED` constraint trigger. Its table-specific validation function must inspect the complete final child row and resolve every relevant non-NULL parent using the explicit path below. Ordinary foreign keys remain responsible for referential existence and delete behavior.

| OWN ID | Child table | Required final-row ownership invariant |
|---|---|---|
| OWN-001 | `AIInsightObservation` | `AIInsight.organizationId` equals the Organization resolved from `KPIObservation.organizationId`, through `KPIObservation.assignmentId → KPIAssignment.organizationId`. |
| OWN-002 | `AIInsightAnomaly` | `AIInsight.organizationId` equals the Organization resolved from `AnomalyDetectionResult.organizationId`, through `AnomalyDetectionResult.observationId → KPIObservation.assignmentId → KPIAssignment.organizationId`. |
| OWN-003 | `AIInsightAlert` | `AIInsight.organizationId` equals the Organization resolved from `Alert.organizationId`, through `Alert.assignmentId → KPIAssignment.organizationId`. |

The eventual table-specific design must:
1. Validate all referenced rows and all relevant non-NULL relationships in the final transaction state; reject missing, ambiguous or cross-Organization ownership.
2. Preserve ordinary FK existence/delete behavior and existing nullability; do not invent XOR/cardinality rules.
3. Prevent later ownership drift on referenced parents, either by enforcing immutable Organization ownership or by a reviewed parent-side mechanism that proves all dependent rows remain coherent.
4. Be concurrency-safe. Define deterministic lock ordering/appropriate row locking and test concurrent parent ownership or child-reference reassignment.
5. Keep the trigger limited to referential ownership consistency. It must not attempt to authorize an actor.

The API/service layer remains independently mandatory: derive tenant and Organization from the authenticated server principal; scope each parent lookup to that trusted Organization; validate all references transactionally; reject mismatches; and enforce Role + Scope + Permission with default deny. Database consistency must never be represented as action authorization.

## 3. OWN-level technical review scope

The row-level owner and status below are taken from the canonical 61-edge register. Member 05's review is technical/domain review; it does not change the accountable owner.

| OWN ID | Child relation | Canonical accountable owner | Member 05 review responsibility | Required invariant |
|---|---|---|---|---|
| OWN-001 | AIInsightObservation.aiInsightId → AIInsight | Member04 | AI-domain technical review | AIInsight.organizationId must equal KPIObservation.organizationId resolved via KPIObservation.assignmentId → KPIAssignment.organizationId. |
| OWN-002 | AIInsightAnomaly.aiInsightId → AIInsight | Member04 | AI-domain technical review | AIInsight.organizationId must equal AnomalyDetectionResult.organizationId resolved via AnomalyDetectionResult.observationId → KPIObservation.assignmentId → KPIAssignment.organizationId. |
| OWN-003 | AIInsightAlert.aiInsightId → AIInsight | Member04 | AI-domain technical review | AIInsight.organizationId must equal Alert.organizationId resolved via Alert.assignmentId → KPIAssignment.organizationId. |

**Allocation interpretation:** The canonical 61-edge register assigns OWN-001–003 to Member04. The Member01 tenant-integrity correction plan's domain-allocation table identifies AIInsight as a Member05 technical domain, but explicitly states that the domain guide is not a substitute for row-by-row assignment. Therefore, this PR preserves Member04 as the accountable owner of these three canonical rows and records Member05 as the AI-domain technical reviewer. No owner transfer is proposed or authorized by this PR. Any future transfer must be made through the project's ownership change-control process and update the canonical row-level register with affected-owner agreement.

## 4. Member 05 platform-identity and cross-owner boundaries

The current canonical model keeps the platform identity domain separate from customer `User`:
- `PlatformOperator` is the platform principal; it is not a customer `User` and does not acquire a customer Organization merely by acting on a tenant-scoped platform task.
- Platform role authority is represented by `PlatformRoleAssignment`; its effective role must be evaluated using assignment status and effective dates, not inferred from a caller-supplied role claim.
- `PlatformRoleAssignmentScope` distinguishes `PLATFORM` and `TENANT` scope types. The runtime contract must validate the scope row and its tenant association consistently; the exact role-to-resource/action matrix must follow approved D-034 and must not be inferred from enum names alone.
- Platform MFA material belongs to `PlatformMFAFactor` and `PlatformMFARecoveryCode`; session state belongs to `PlatformAuthSession`. Runtime authentication must verify MFA/session validity and revocation server-side. Secrets must not be exposed to support workflows; recovery codes are stored as one-way hashes and TOTP secrets are encrypted at application layer as declared in the schema.
- Platform invitations, activation, authentication, MFA, session lifecycle and platform authorization remain within Member05's platform identity/authentication ownership. Customer `User` identity, customer tenant/Organization consistency and customer authorization remain Member01's domain. Shared actor-context integration must preserve both identity domains without duplicating either authentication implementation.

### 4.1 Approved D-034 role boundaries

D-034 is approved. Its capabilities are the source for platform authorization; this document does not expand them.

| Platform role | Approved capability boundary | Explicit restriction |
|---|---|---|
| Platform Super Admin | Platform-wide governance; manage platform operators; tenant lifecycle; plans/subscription administration; deletion approval; platform configuration and audit oversight. | Still subject to explicit server-side permission checks, scope validation and audit. |
| Support Agent | Authorized support queue/cases; intake, triage, assignment, update and closure; coordinate authorized recovery cases. | Cannot read passwords/TOTP secrets or directly bypass Member01 identity/recovery enforcement. |
| Operations Agent | Authorized application/database/worker/scheduler health and incidents; acknowledge/update operational incidents; perform only allowlisted worker/scheduler retry or restart actions. | No default access to customer business data, raw source data, private evidence or credentials. |

All platform actions must be audited. Exceptional customer-data access, if explicitly approved, must be least-privilege, time-limited and audited. Missing or unmapped permission denies by default. UI-only restrictions are insufficient.

### 4.2 Platform identity references and recovery boundary

- `RecoveryCase.targetPlatformOperatorId`, `verifiedByOperatorId` and `approvedByPlatformOperatorId` are PlatformOperator references. They must be validated in the platform identity/authorization domain and must not be substituted with customer User IDs.
- `RecoveryCase.targetUserId` and `approvedByCustomerSuperAdminUserId` are customer User references. Their tenant consistency is checked through User → Organization → Tenant and remains separate from customer-role/approval authorization.
- A recovery workflow must validate the selected target identity domain, permitted verifier/approver domain, role-dependent approval and action expiry. A Support Agent may coordinate an authorized recovery case but cannot perform identity verification, credential/session changes or bypass the responsible identity enforcement owner.
- `Notification.recipientPlatformOperatorId` remains separate from `recipientUserId`; the two identity domains must not be conflated.
- AI remains advisory and cannot change KPI truth, permissions, formulas/targets, transfer approvals, Alert state or deletion.

## 5. Mandatory tests

For every applicable OWN row, provide:
1. Same-organization positive case.
2. Cross-organization/tenant negative case; vary each independent parent separately.
3. Update/reassignment negative case, not only insert.
4. Optional FK NULL and populated cases where nullable.
5. Atomic rollback/no-partial-write case.
6. API/service authorization test using authenticated principals; caller-supplied tenant/role/scope must not widen access.
7. Disposable PostgreSQL constraint test where a DB constraint is selected.

For OWN-001–003 specifically, tests must cover:
- Valid same-Organization link for each child table.
- Each independent parent substituted with a different Organization while other references remain unchanged.
- Child FK reassignment on UPDATE, not only INSERT.
- Parent Organization ownership drift after a child row already references it.
- Concurrent reassignment/ownership-change attempts and deterministic transaction outcome.
- Deferred validation against the complete final transaction state.
- Rollback with no partial child/related writes after a mismatch.

Additional domain checks:
- Worker, scheduled job and background execution must preserve source/KPI/alert scope.
- Preserve temporal history and effective-date semantics; do not silently rewrite historical ownership.
- Platform role assignment tests must cover inactive, revoked, not-yet-effective and expired assignments.
- Platform scope tests must cover PLATFORM and TENANT scope rows, including valid and invalid tenant association; do not infer the exact role/action matrix beyond D-034.
- Platform session tests must cover MFA verification, expiry and revocation; MFA secrets and recovery-code plaintext must never be returned to Support Agent APIs.
- Recovery tests must reject cross-domain target/verifier/approver substitution and unauthorized role/approval paths.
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
