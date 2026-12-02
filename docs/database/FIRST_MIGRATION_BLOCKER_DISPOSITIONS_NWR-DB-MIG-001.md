# NUWERAA — First Migration Blocker Disposition Register

**Decision record:** NWR-DB-MIG-001  
**Version:** 1.0  
**Decision date:** 2026-12-03  
**Authority:** Project-level engineering direction delegated by the project lead.  
**Status:** **APPROVED — DESIGN DISPOSITIONS; IMPLEMENTATION / MIGRATION GATES REMAIN**  
**Canonical baseline:** Approved Version 1.2 decisions, v1.5 Canonical Master ERD, current main Prisma schema (81 models / 29 enums), NWR-ENG-DEC-001, NWR-OWN-001, NWR-SUP-001, NWR-AUD-001, NWR-REC-001 and AuditEvent v1.6.1.

## 1. Purpose and authority

This is the single disposition register for the pre-first-migration questions listed in `prisma/README.md` and `SCHEMA_REVIEW_AND_OPEN_ITEMS.md`. It closes routine design-choice questions so they are not repeatedly sent back to the project lead. It does not override Version 1.2, change the canonical ERD, fabricate individual Member 01–05 approvals, or claim that SQL/migration/runtime work has been verified.

**Decision vocabulary:** “APPROVED — DESIGN” means the rule and implementation direction are settled. It is not approval to execute SQL, generate/apply a migration, change the existing database, or release to production.

## 2. Seventeen composite unique constraints — disposition

**Decision NWR-DB-MIG-001-A — APPROVED:** retain all 17 existing composite unique constraints in the current canonical Prisma schema for the first migration. Do not remove or widen them based on speculative future history requirements. Their role is stable parent-scoped identity, version/attempt numbering, or link de-duplication.

| Constraint key | Disposition |
|---|---|
| PlanVersion(planId, versionNo) | Retain; versionNo unique within plan |
| PaymentAttempt(subscriptionId, attemptNo) | Retain; allocate monotonically under subscription-row lock |
| TenantProvisioningAttempt(tenantId, attemptNo) | Retain; allocate monotonically under tenant-row lock |
| KPIDefinitionVersion(kpiDefinitionId, versionNo) | Retain; immutable version identity |
| KPIFormulaVariable(definitionVersionId, variableAlias) | Retain; alias unique within definition version |
| KPITarget(assignmentId, versionNo) | Retain; immutable target version identity |
| KPIStatus(assignmentId, periodType, periodStart, periodEnd) | Retain; one current status projection per assignment-period; recalculation updates this projection, while observations/audit preserve source/history |
| EvidenceVersion(evidenceId, versionNo) | Retain; immutable evidence version identity |
| NotificationDeliveryAttempt(notificationId, attemptNo) | Retain; allocate monotonically under notification-row lock |
| RoleAssignmentScope(roleAssignmentId, organizationUnitId) | Retain; duplicate scope link forbidden |
| CustomerInvitationScope(invitationId, organizationUnitId) | Retain; duplicate scope link forbidden |
| AdminCoverageScope(coverageAssignmentId, organizationUnitId) | Retain; duplicate scope link forbidden |
| AdminCoveragePermission(coverageAssignmentId, permissionCode) | Retain; duplicate permission link forbidden |
| DataSourceAccessPermission(accessGrantId, permissionCode) | Retain; duplicate permission link forbidden |
| AIInsightObservation(aiInsightId, observationId) | Retain; duplicate relation forbidden |
| AIInsightAnomaly(aiInsightId, anomalyDetectionResultId) | Retain; duplicate relation forbidden |
| AIInsightAlert(aiInsightId, alertId) | Retain; duplicate relation forbidden |

**Concurrency rule:** attempt/version numbers are allocated inside a transaction after locking the owning parent row (or equivalent serialization mechanism), then inserted atomically. A unique violation is treated as a conflict and retried only through a bounded, idempotent service path; never calculate a number from an unlocked MAX() query. Do not add further partial unique indexes without a separate evidenced lifecycle decision.

## 3. Candidate temporal partial unique indexes

**Decision NWR-DB-MIG-001-B — APPROVED:** do **not** include the four proposed partial unique indexes in the first migration:
- one ACTIVE RoleAssignment per User;
- one ACTIVE TeamLeaderAssignment per TeamLeaderUser;
- one primary ACTIVE TeamMembership per MemberUser;
- one open Subscription per Tenant using endedAt IS NULL.

The source does not fully define all lifecycle/status transitions needed to prove these predicates. Enforce the corresponding eligibility/cardinality rules in owning transactional services with a stable parent-row lock and audit. Add a database index only after lifecycle fixtures and canonical status semantics demonstrate the exact predicate. Do not infer that endedAt IS NULL alone means an eligible current subscription.

## 4. Row-local CHECK invariant dispositions

**Decision NWR-DB-MIG-001-C — APPROVED — DESIGN:** the following rules are intended first-migration invariants, subject to exact generated-column/type/name inspection and positive/negative PostgreSQL fixtures before migration approval:

- DataSourceAccessGrant: exactly one of organizationUnitId/teamId.
- KPIAssignment: targetType selects exactly one supported target; ORGANIZATION selects no target FK; ORG_UNIT, TEAM, MEMBER and TEAM_LEADER select only their matching FK.
- Comment and Evidence: exactly one parent among Alert, KPIObservation and TeamActivity (ERD-CL-03).
- Notification: exactly one recipient identity, customer User or PlatformOperator.
- SupportTicketMessage: exactly one author identity, customer User or PlatformOperator.
- RecoveryCase: preserve separate customer/platform identity domains. Require exactly one target only if the canonical workflow/schema proves that every persisted case is created with a target; until that proof is attached, do not add the candidate XOR CHECK. Customer and platform target references must never be treated as the same identity domain.
- PlatformRoleAssignmentScope: PLATFORM scope has NULL tenantId; TENANT scope has non-NULL tenantId.
- AdminCoverageAssignment: absent and covering RoleAssignment IDs differ; startsAt < endsAt.
- PaymentGracePeriod: startsAt < endsAt.
- KPIObservation and KPIStatus: periodStart <= periodEnd.
- AuditEvent: preserve the v1.6.1 CUSTOMER / PLATFORM / SYSTEM actor-domain contract, including optional initiating actorUserId for SYSTEM only when tenantId and organizationId are both present and ownership matches. Never apply the older candidate CHECK that rejects the SYSTEM initiating-user exception.
- AlertEscalation: exactly one route, direct recipientUserId XOR coverageAssignmentId. Validate that the selected coverage assignment is active and valid for the Alert's organization at escalation time. The row-local XOR does not replace route ownership validation.

**Explicitly excluded from row-local CHECK:** EvidenceVersion sizeBytes constraint. Enforce 1 byte–10 MiB, allowed MIME/file signatures (PDF/PNG/JPG/CSV/TXT), private storage, quarantine and CLEAN scan state in the upload/storage service. A DB size CHECK may be reconsidered only after nullable/zero-byte and upload lifecycle semantics are proven from the canonical model. Never trust client MIME metadata alone.

## 5. Ownership and cross-table consistency

**Decision NWR-DB-MIG-001-D — APPROVED — DESIGN; follows NWR-OWN-001.**

1. Keep one canonical `schema.prisma`; no duplicate schema, denormalized child tenant/org columns, blanket RLS, or generic per-child trigger framework.
2. For independently referenced parents whose Organization must match, use composite FK constraints where the current model exposes the necessary candidate key. If it does not, prepare the minimum schema-level candidate-key/relation change only after checking canonical ERD and all affected relations.
3. Where a cross-parent invariant cannot be expressed by a composite FK, use a narrowly scoped, table-specific PostgreSQL constraint mechanism plus the same transactional service validator. No generic trigger framework.
4. For ownership inherited through one parent, retain the ordinary FK and validate trusted actor scope in the service; do not add a trigger solely for inherited ownership.
5. Validate every relevant INSERT and UPDATE, nullable-reference transition, parent reassignment, and parent ownership change. Trigger checks must be concurrency-safe, have deterministic lock order, and prove atomic rollback.
6. Preserve the separate customer `User` and platform `PlatformOperator` identity domains throughout all checks.
7. Cross-tenant failures are non-enumerating. Actor/tenant/org values come from trusted server context and canonical parent traversal, never caller payloads.

Required chain dispositions:
- RoleAssignmentScope: RoleAssignment and OrganizationUnit must resolve to the same Organization.
- AdminCoverageAssignment: both absent and covering RoleAssignments must independently resolve to the same coverage Organization, be eligible Admin roles, and be distinct; creator must belong to that Organization.
- KPIObservation: assignment, definition version and target must be mutually consistent for the same KPI/Organization and applicable period.
- KPIBreach: observation and target must match the same assignment/KPI/Organization.
- Alert: assignment, optional observation and breach must agree on the same ownership chain; breach must belong to the selected observation/assignment.
- Comment/Evidence: selected parent determines Organization; author must be a customer User in that Organization unless the canonical model explicitly permits a platform actor for that workflow. Do not infer platform authorship.
- SupportTicket: tenantId equals the Tenant reached through createdByUserId → User.organizationId → Organization. Creator reassignment is allowed only as an authorized, audited same-tenant operation; cross-tenant reassignment is denied.
- AuditEvent: CUSTOMER actor User→Organization→Tenant must match event scope; PLATFORM actor remains in platform identity domain and affected-resource scope is validated independently; SYSTEM requires systemActorKey and optional initiating User only with matching scope. Audit rows are append-only.
- AlertEscalation: direct recipient User or coverage assignment must resolve to the Alert's Organization; coverage route must be active and cover the escalation instant.
- OrganizationUnit: parent must belong to the same Organization; hierarchy cycles are forbidden. Use a reviewed same-Organization parent relation plus transaction-safe cycle detection; concurrent reparenting must serialize on the Organization/tree root.
- KPIAssignment target: target FK must match targetType, Organization and eligibility; service transaction is authoritative.
- All other 61 ownership-chain edges: use the classification in the approved NWR-OWN ownership matrix; do not add triggers for simple single-parent inheritance.

## 6. Temporal, workflow, recovery and provider rules

**Decision NWR-DB-MIG-001-E — APPROVED — DESIGN:**
- Effective-dated KPI targets are selected by period overlap/eligibility according to the canonical target window; overlapping candidates are rejected by the transactional KPI assignment service. KPIStatus is a period projection and may exist without an observation for NO_DATA. Observation/recalculation history is not represented by duplicate KPIStatus identity rows.
- Alert transitions are OPEN → ACKNOWLEDGED → RESOLVED only. OPEN → RESOLVED is invalid. Resolution requires a reason and completed mandatory follow-up in one transaction. Members cannot resolve alerts. Enforce through Member 04 service transition logic and audit; add DB state-transition enforcement only as a narrowly scoped reviewed mechanism if direct DB writes are in scope.
- Alert escalation uses one route only (direct User XOR coverage assignment); route validity and same-Organization ownership are transaction checks.
- Recovery target/verifier/approver identities follow NWR-REC-001 and D-037. Customer references resolve through User→Organization→Tenant and linked SupportTicket tenant. Platform references use PlatformOperator and platform policy. Target, verifier and approver are distinct identities. Fail closed if no eligible actor exists. No ADMINISTER shortcut.
- PayHere: verify signature/checksum against raw provider payload before setting verified/accepted state; enforce provider-event idempotency with the existing unique provider event key; replayed events do not repeat financial effects. Keep payload minimal. Preserve current identifier type until official provider contract and fixtures prove a type change is required.
- Financial precision, currency scales, prices, tax and settlement metadata remain as defined by approved ERD/source. No invented commercial values.
- Tenant deletion remains blocked until D-035 safeguards and retention/legal-hold requirements are complete.

## 7. Evidence, audit, retention and security

- Evidence: private object storage only; quarantine before scan; only CLEAN files may be downloaded/attached to business workflows; accept PDF/PNG/JPG/CSV/TXT after signature inspection; maximum 10 MiB; retain 12 months after case resolution subject to configured policy/legal hold; never expose storage URLs publicly.
- AuditEvent: append-only at service and database permission layers. Runtime application role has no UPDATE/DELETE privileges on audit history. Keep privileged migration/owner role separate from runtime role. SYSTEM optional initiating User exception is preserved exactly as v1.6.1.
- Payment/provider event processing is idempotent and auditable; raw secrets/signatures and unnecessary personal data are not copied into audit metadata.
- All protected APIs use server-side Role + Scope + Permission, default deny, MFA, tenant isolation and trusted actor context. Database integrity is not authorization.
- Migration owner and runtime role must be separate least-privilege roles. The existing local development superuser must not become the application runtime identity. Role provisioning is a separate environment setup operation and must not silently alter the existing database.

## 8. First migration inclusion / exclusion list

**Approved for candidate migration design (not execution):**
- canonical 81-model / 29-enum schema as currently committed;
- existing 17 composite unique constraints;
- selected row-local CHECK rules from section 4 after exact DDL review;
- existing FK constraints plus only the reviewed composite ownership FKs / narrow table-specific mechanisms that are fully mapped and tested;
- audit append-only grants/permissions provisioned per environment.

**Not approved for first migration without additional evidence:**
- four temporal partial unique indexes;
- RecoveryCase XOR CHECK until workflow cardinality is proven;
- EvidenceVersion size CHECK until upload lifecycle/nullability is proven;
- generic triggers, blanket RLS, denormalized tenant columns;
- unreviewed SQL from `manual-invariants.candidate.sql` or PR #64 copied wholesale;
- schema changes that alter Version 1.2 or canonical ERD decisions;
- any destructive operation against existing `nuweraa` / `nuweraa_dev`.

## 9. Remaining gates — implementation, not repeated design approval

| Gate | Status | Owner | Required evidence / next action |
|---|---|---|---|
| Design disposition of schema review items | APPROVED — DESIGN | Project engineering direction | This register plus NWR-ENG-DEC-001 / ownership handover |
| Reconcile exact current-main ownership matrix (all 61 edges) to selected FK/trigger/service mechanisms | IN PROGRESS | Member 01 + each domain owner | Edge-by-edge implementation map, no missing/duplicate edges |
| Candidate SQL correction and exact generated-DDL review | NOT STARTED | Member 01 + domain owners | Corrected SQL, catalog/type/column/FK action review |
| Prisma 7.10.1 format/validate/generate on current main | NOT RE-RUN in this increment | Schema owner | Actual command output on current branch |
| Disposable PostgreSQL database provisioning | NOT VERIFIED in this increment | Migration owner | Confirm database name/connection and disposable isolation |
| Initial migration generation | BLOCKED | Schema/migration owner | All schema and ownership implementation blockers resolved; reviewed generated SQL |
| Disposable migration replay | BLOCKED | Migration owner | Replay output and schema catalog assertions |
| Positive/negative two-tenant tests | BLOCKED | Member 01 + domain owners | INSERT/UPDATE/NULL/parent drift/concurrency/rollback tests |
| Integrated API auth/service tests | IN PROGRESS / cross-member | Member 01–05 | Trusted actor context, Role+Scope+Permission, MFA, default deny |
| Browser-visible verification | NOT STARTED for migration invariants | Relevant feature owners | Real integrated workflow evidence |
| Production readiness | BLOCKED | Project lead + owners | All production release gates; no inference from migration success |

## 10. Explicit no-repeat execution ledger

- NWR-ENG-DEC-001 remains the canonical project-level design register.
- NWR-OWN-001 and the detailed OWN/SUP/AUD/REC decisions in the ownership handover remain authoritative; this register references them rather than cloning/reopening them.
- PR #64 remains a draft review increment, not a migration and not a substitute for this register. Its SQL/test are not to be copied wholesale.
- `manual-invariants.candidate.sql` remains historical candidate input; use the disposition in this register when preparing a corrected invariant set.
- Do not repeat schema/ownership design approval requests already settled here. Ask only for a genuine Version 1.2 conflict, material security trade-off, destructive/irreversible action, production credential/deployment authorization, or scope change.
- Every implementation increment must record changed paths, commit/PR, commands actually run and results, PostgreSQL/runtime/browser evidence, and remaining limitations.
- The existing `nuweraa` database remains untouched. Use only a newly provisioned disposable PostgreSQL database for replay and tests.

## 11. Change control

Any proposed replacement must identify the decision ID, source evidence, rationale, schema/security/data impact, compatibility, test plan and rollback. This register is not permission to bypass Member 01–05 code ownership or required technical review. No individual member approval is implied.
