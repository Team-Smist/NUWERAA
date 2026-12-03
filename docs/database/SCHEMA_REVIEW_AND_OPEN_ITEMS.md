# Prisma Schema Review and Open Items

## Source and derivation

Derived from the user-approved `NUWERAA v1.5 Canonical Master ERD`, machine-readable entity inventory, 156-pair relationship register, approved ERD clarifications, source reconciliation register and ERD validation report. The approved ERD is the entity/relationship baseline. The historical 46-model Prisma draft is explicitly excluded.

## Draft inventory

- ERD entities parsed: 81
- Prisma models generated: 81
- FK fields mapped: 180
- Distinct parent-child relationship pairs reconciled: 156
- Enum types defined from closed ERD/project vocabularies: 29
- Composite unique constraints in the current draft: 17

## Important: candidate uniqueness rules

The following composite unique constraints were introduced as physical identity safeguards or link de-duplication rules. Except where the ERD explicitly defines the uniqueness (notably KPIStatus period identity and explicit link/version identities in its catalogue), **review each rule against expected operational behaviour before approving the first migration**:

- `PlanVersion(planId, versionNo)`
- `PaymentAttempt(subscriptionId, attemptNo)`
- `TenantProvisioningAttempt(tenantId, attemptNo)`
- `KPIDefinitionVersion(kpiDefinitionId, versionNo)`
- `KPIFormulaVariable(definitionVersionId, variableAlias)`
- `KPITarget(assignmentId, versionNo)`
- `KPIStatus(assignmentId, periodType, periodStart, periodEnd)`
- `EvidenceVersion(evidenceId, versionNo)`
- `NotificationDeliveryAttempt(notificationId, attemptNo)`
- `RoleAssignmentScope(roleAssignmentId, organizationUnitId)`
- `CustomerInvitationScope(invitationId, organizationUnitId)`
- `AdminCoverageScope(coverageAssignmentId, organizationUnitId)`
- `AdminCoveragePermission(coverageAssignmentId, permissionCode)`
- `DataSourceAccessPermission(accessGrantId, permissionCode)`
- `AIInsightObservation(aiInsightId, observationId)`
- `AIInsightAnomaly(aiInsightId, anomalyDetectionResultId)`
- `AIInsightAlert(aiInsightId, alertId)`

In particular, confirm that KPI recalculation/history does not require multiple KPIStatus rows for the same assignment and period key, and that retry/version numbering is monotonic per parent. The chosen keys are not silently declared approved by the ERD approval.

## Items requiring engineering review before generating a first migration

1. **Tenant-isolation integrity:** plain ID FKs do not prove that every referenced OrganizationUnit, Team, User, DataSource, KPI and Alert belongs to the same Organization/Tenant. Implement service-layer tenant checks and decide whether selected invariants require composite FKs or PostgreSQL triggers. Do not add unapproved tenant columns silently.
2. **Temporal rules:** candidate partial unique indexes cover one active customer role per User, one active Team Leader assignment per Team Leader, one primary active TeamMembership per Member, and one open Subscription (`endedAt IS NULL`) per Tenant. Review exact status values and whether `endedAt IS NULL` fully represents one eligible current subscription, including pending/cancelled states.
3. **OrganizationUnit tree:** prevent cross-organization parent references and hierarchy cycles in a transaction-safe service/trigger strategy.
4. **KPIAssignment target rules:** exactly-one target FK is enforced by a candidate CHECK; ensure organization target uses all target FK columns as NULL. Validate target entity organization ownership and member/team-leader role at service level.
5. **KPI period/status constraints:** review target effective-date selection, `periodStart <= periodEnd`, observation/target/assignment consistency, and whether multiple observations per assignment-period are needed for recalculation history.
6. **Alert state machine:** enforce OPEN -> ACKNOWLEDGED -> RESOLVED, not OPEN -> RESOLVED; resolution reason and completed mandatory follow-up are service transaction invariants.
7. **Alert escalation recipient rule:** ERD has nullable `recipientUserId` and nullable `coverageAssignmentId`; exact allowed combinations need confirmation (direct recipient, coverage route, or both). Do not add an XOR or non-null rule until the escalation recipient semantics are approved.
8. **Admin coverage rules:** candidate checks should ensure absent and covering Admin RoleAssignments differ and coverage `startsAt < endsAt`; validate that both RoleAssignments belong to the same Organization and appropriate Admin role.
9. **Recovery approval and verification:** XOR target is modelled; D-037 role-specific verification/approval rules must be enforced in service flows and audit events.
10. **Evidence:** enforce max 10 MB, allowed PDF/PNG/JPG/CSV/TXT types, private storage, quarantine until CLEAN scan, and 12 months after case resolution through application/storage workflows. A proposed size check must also be included in the reviewed SQL migration.
11. **Provider event security:** verify PayHere signature/checksum before marking events verified; unique provider event ID provides idempotency, but payload minimization and replay behaviour require service tests. Confirm whether the provider event identifier should be text/UUID compatible with PayHere references.
12. **Audit immutability:** database grants/triggers plus application append-only service rules; audit metadata must be minimized and masked.
13. **Retention/deletion:** `TenantDeletionRequest` and checks can be recorded, but irreversible deletion must remain blocked pending D-035 completion.
14. **Financial columns:** currency values/amount scale and settlement metadata are provisional only where specified by the ERD; no exact plan price/limits/tax values are invented.
15. **Date interval constraints:** the ERD implies bounded validity periods; review proposed `startsAt < endsAt` and KPI period ordering checks before migration.
16. **Prisma CLI compatibility:** the static validator is not a substitute for the Prisma 7.10.1 CLI. The CLI `format`, `validate` and `generate` gates passed in a contributor-reported local environment on 19 November 2026 (Node.js 24.22.0, npm 11.19.1, Prisma 7.10.1). This closes the local CLI gate only; PostgreSQL migration generation/replay and database constraint tests remain blocking.

## Known omissions from the ERD that must not be silently invented here

- Raw data warehouse tables and source business-record payloads (OpenMetadata is the profiling component).
- Full invoices/refunds/chargebacks ledger; current model holds payment attempts/provider event metadata and manual-review statuses only.
- Full connector credential storage; only secret-manager references are represented.
- Production deployment, managed secrets and monitoring records, which are deferred.

## Validation boundary

The accompanying `SCHEMA_STATIC_VALIDATION.json` reports PASS for source-derived structural checks only: model count, FK-to-relation mapping, named relation pairing, relationship-register reconciliation, and manual SQL table/column references. Prisma compiler validation and database migration validation have not been run.


## Verification update — 19 November 2026

### Completed locally

- npm ci completed using the committed package-lock.json.
- npm audit reported zero vulnerabilities in that installation.
- npm run db:format passed.
- npm run db:validate passed: the schema was reported valid by Prisma 7.10.1.
- npm run db:generate passed and generated the Prisma Client locally.
- git diff --check passed. The formatting-only change to prisma/schema.prisma was restored; no schema modification was retained by this validation step.

### Still blocking the first migration

- Review/disposition of the candidate uniqueness and CHECK invariants above.
- Approved ownership-chain and SupportTicket tenant consistency enforcement.
- Inspection/classification of the already existing local nuweraa database.
- Initial migration generation and replay on a disposable PostgreSQL database.
- Two-tenant negative tests plus valid same-tenant positive tests.

Local CLI success does not prove that PostgreSQL has installed/enforces the intended constraints. Do not use the existing database for migration experiments until its content/data status is known.

## AuditEvent actor/scope decisions — v1.6.1 addendum

The explicit actor-domain, event-scope and integrity decisions are recorded in [AuditEvent Actor, Scope and Integrity Decision Addendum](AUDITEVENT_ACTOR_SCOPE_DECISIONS_v1.6.1.md). This clarifies the existing D-044 envelope without reopening D-044 or changing the ERD.

**Policy clarified:** CUSTOMER requires actorUserId + organizationId + tenantId with both ownership matches; PLATFORM requires actorPlatformOperatorId and either a global NULL/NULL scope or a tenant-specific tenantId + organizationId pair; SYSTEM requires systemActorKey, permits optional initiating actorUserId only with a matching tenant/organization context, and uses NULL/NULL scope for global events. Actor-domain exclusivity preserves this SYSTEM initiating-user exception.

**Enforcement decision:** AuditEvent-specific hybrid enforcement (row-level CHECK constraints, FKs, a narrowly scoped cross-table consistency trigger, and backend validation/authorization). Referenced actor hard deletion is restricted; AuditEvent is append-only.

**Still open:** exact SQL, trigger and FK action review, backend implementation, generated-SQL inspection, and positive/negative PostgreSQL tests. No migration is approved by this clarification.


## First-migration blocker disposition — 03 December 2026

The previously open design questions are now dispositioned in the canonical [NWR-DB-MIG-001 First Migration Blocker Disposition Register](FIRST_MIGRATION_BLOCKER_DISPOSITIONS_NWR-DB-MIG-001.md). This register is the single source of truth for all 17 composite unique constraints, candidate temporal partial indexes, row-local CHECK rules, ownership-chain enforcement, OrganizationUnit hierarchy, KPI/Alert/Recovery workflows, AlertEscalation routing, Evidence, PayHere, AuditEvent, retention and migration inclusion/exclusion decisions. Do not reopen these routine design choices or ask the project lead to approve them again.

**Important status distinction:** the design questions are APPROVED — DESIGN. SQL implementation, current-main CLI checks, disposable PostgreSQL migration replay and two-tenant positive/negative tests are still implementation gates; no migration is approved or claimed generated/applied by this decision record. The existing `nuweraa` database remains protected. See section 9 of NWR-DB-MIG-001 for owner/status/evidence requirements.
