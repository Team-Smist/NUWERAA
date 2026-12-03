# NUWERAA Ownership Integrity — Consolidated Decisions, Review Record and Execution Handover

**Record ID:** NWR-OWN-DEC-002  
**Version:** 1.0  
**Decision date:** 2026-12-03  
**Authority:** Project lead explicitly delegated the remaining engineering findings and routine design decisions to the engineering copilot and expressly approved the recommended design dispositions in the conversation of 2026-12-03.  
**Status:** **APPROVED — DESIGN DECISIONS ONLY**  
**Repository baseline:** `main` at branch creation; this record is a documentation addendum to `NWR-ENG-DEC-001`.  
**Scope:** Ownership-chain review, dependent-model integrity, unresolved model semantics, candidate SQL disposition, evidence reviewed, execution history, and remaining implementation/release gates.

> This is a project-level design approval. It does not claim an individual Member 01–05 approval, transfer domain ownership, approve a schema change or migration, or prove runtime enforcement. It supplements and does not weaken Version 1.2, the canonical ERD, NWR-ENG-DEC-001, or the execution safety rules.

## 1. Authority, precedence and settled decisions

The project lead explicitly instructed the engineering copilot to:
1. resolve all findings and choose the best engineering approach without repeatedly requesting the same approval;
2. approve the recommended design dispositions;
3. decide and record the remaining design questions as approved decisions; and
4. carry out the required documentation and engineering work.

Accordingly, the decisions in this record are **APPROVED — DESIGN** at project level. No further approval request is required for these same design choices.

Precedence remains:
1. approved NUWERAA Version 1.2 decisions and canonical model;
2. approved v1.5 logical ERD, approved ERD clarifications, v1.6.1 handover and applicable v1.6.1 AuditEvent addendum;
3. NWR-ENG-DEC-001 and its approved decisions NWR-OWN-001, NWR-SUP-001, NWR-AUD-001, NWR-REC-001 and NWR-DB-001;
4. this NWR-OWN-DEC-002 addendum for the additional dispositions recorded below;
5. implementation details and candidate SQL, only where consistent with the above.

This record does not authorize:
- denormalized child `tenantId`/`organizationId` fields, RLS, or generic per-child triggers;
- a parallel Prisma schema, API, authentication, authorization or audit implementation;
- changing customer `User` and platform `PlatformOperator` into one identity domain;
- caller-supplied tenant, organization, actor, role, permission or scope as trusted input;
- bypassing default-deny Role + Scope + Permission, MFA, tenant isolation, audit, or Member 01–05 ownership boundaries;
- unrestricted `eval`, arbitrary code execution or autonomous AI authority;
- destructive operations or migration experiments against the existing `nuweraa` database.

## 2. Approved invariant-specific enforcement decisions

### NWR-OWN-015 — Role assignment scope must inherit the subject user's organization

**Decision: APPROVED — DESIGN.**

For every `RoleAssignmentScope` row:
- resolve `RoleAssignment.userId → User.organizationId`;
- resolve `OrganizationUnit.organizationId`;
- require those Organization IDs to be equal.

Enforcement:
- use a narrowly scoped `RoleAssignmentScope` database-side mechanism if a composite FK cannot express the relationship without introducing denormalized organization columns;
- validate the same invariant transactionally in the customer authorization/service layer;
- validate INSERT and UPDATE of `roleAssignmentId` or `organizationUnitId`;
- protect parent ownership changes: prevent or safely serialize changes to `User.organizationId` and `OrganizationUnit.organizationId` while referenced scopes exist, or revalidate affected rows under deterministic locks;
- preserve descendant inheritance as an authorization policy, not by duplicating scope rows;
- Super Admin organization-wide scope remains policy-derived; do not create duplicate unit rows or a generic ScopeAssignment model.

### NWR-OWN-016 — RoleAssignment actor and subject integrity

**Decision: APPROVED — DESIGN.**

- A customer RoleAssignment subject is a customer `User`; the assigning actor, when present, is also a customer `User`.
- The subject and assigning actor must belong to the same Organization for ordinary customer role assignment.
- Assignment role, status and effective interval are validated by the trusted server-side authorization service.
- Enforce `effectiveFrom < effectiveTo` when `effectiveTo` is non-NULL.
- RoleAssignment subject identity and Organization ownership are not caller-selectable; updates that would move an existing assignment across organizations are denied.
- Do not infer active-role uniqueness or add partial unique indexes without lifecycle fixtures and the NWR-DB-001 review.

### NWR-OWN-002 — AdminCoverageAssignment must bind two distinct existing Admin assignments to one Organization

**Decision: APPROVED — DESIGN.**

For every `AdminCoverageAssignment`:
- absent and covering RoleAssignment IDs must differ;
- both referenced RoleAssignments must resolve through their subject Users to the `organizationId` stored on the coverage record;
- both must represent existing customer `ADMIN` role assignments, not Super Admin or another role;
- both assignments must be valid for the coverage interval and revalidated against current status, effective dates, revocation and underlying authorization on every covered request;
- the covering Admin's effective authority is the least-privilege intersection of the absent Admin's current valid authority, the covering Admin's current authority, the explicitly delegated scopes/verbs, and the active coverage interval;
- coverage is temporary subset delegation, never impersonation or permanent RoleAssignment mutation;
- only an authorized Super Admin may create/revoke coverage; the recipient Admin cannot grant it;
- `startsAt < endsAt`; a revoked or expired assignment immediately ceases to confer rights.

Use a narrow table-specific database mechanism for the two cross-parent RoleAssignment → User → Organization checks, with transactional service validation. Validate INSERT/UPDATE to the coverage row and changes to referenced RoleAssignment subject/role/status/effective dates. Do not rely only on the creator's composite User/Organization FK; it does not prove the two role-assignment subjects belong to that Organization.

### NWR-OWN-017 — KPIAssignment target shape and ownership

**Decision: APPROVED — DESIGN.**

Exactly one supported target shape is permitted:
- `ORGANIZATION`: all optional target columns are NULL; `organizationId` is the target identity;
- `ORG_UNIT`: only `targetOrganizationUnitId` is populated;
- `TEAM`: only `targetTeamId` is populated;
- `MEMBER`: only `targetMemberUserId` is populated;
- `TEAM_LEADER`: only `targetTeamLeaderUserId` is populated.

All non-NULL target records must belong to the assignment Organization. Existing composite FKs are retained and inspected in generated DDL. A row-local CHECK enforces the target-type/nullability shape; trusted service validation additionally checks role eligibility, target lifecycle, effective dates and authorization. No new target type or target field is introduced.

### NWR-OWN-018 — KPIObservation must be internally coherent with its assignment

**Decision: APPROVED — DESIGN.**

For every KPIObservation:
- the `KPIDefinitionVersion` must belong to the `KPIDefinition` referenced by the KPIAssignment;
- the `KPITarget` must belong to the same KPIAssignment;
- the target must be the effective target selected for the observation's applicable period;
- `periodStart <= periodEnd`;
- calculation and configuration/version metadata remain reproducible and immutable as required by the canonical KPI model.

Use composite FK constraints where they can express the exact parent identity without adding denormalized tenant/organization fields. Where the existing schema cannot express the multi-parent relation, use a narrowly scoped KPIObservation database mechanism plus transactional service validation. Validate INSERT and relevant UPDATE, and prevent referenced assignment/target/version ownership changes from silently invalidating existing observations. Preserve deterministic KPI truth; AI must not create or alter KPI values/statuses.

### NWR-OWN-019 — KPIBreach target must match its observation target

**Decision: APPROVED — DESIGN.**

For every KPIBreach, `KPIBreach.targetId` must equal the `targetId` of its referenced KPIObservation. The breach remains an immutable detection event; it does not own Alert acknowledgement/resolution. Use a narrow table-specific database mechanism or a fully expressive composite FK if available, plus transactional service validation. Validate INSERT and updates to `observationId`/`targetId`, and protect against parent reassignment drift.

### NWR-OWN-020 — Alert assignment, observation and breach must form one KPI chain

**Decision: APPROVED — DESIGN.**

For every Alert:
- its required KPIBreach must exist and remain unique to that Alert;
- the referenced breach's observation must belong to the Alert's `assignmentId`;
- if `observationId` is non-NULL, it must equal the observation referenced by the breach;
- the breach/observation/assignment target chain must be coherent;
- `acknowledgedByUserId` and `resolvedByUserId`, when populated, must belong to the Alert assignment's Organization;
- transitions remain OPEN → ACKNOWLEDGED → RESOLVED only; direct OPEN → RESOLVED is denied;
- resolution requires a reason and completion of mandatory follow-up; Members cannot resolve alerts.

Use a narrowly scoped Alert-specific database consistency mechanism where composite FKs cannot prove the complete chain, and transactional service validation for actor authorization and workflow. Do not make the KPIBreach own the Alert lifecycle.

### NWR-SUP-002 — SupportTicket tenant is derived from its customer creator

**Decision: APPROVED — DESIGN; confirms NWR-SUP-001.**

`SupportTicket.tenantId` must equal the Tenant reached by `SupportTicket.createdByUserId → User.organizationId → Organization.tenantId`.

- Validate on INSERT and relevant UPDATE, including creator reassignment.
- Ordinary tickets are tenant-immutable.
- Same-tenant creator reassignment is allowed only through an authorized, audited service operation.
- Cross-tenant reads/writes fail closed and must not reveal resource existence.
- Caller-supplied tenant IDs are ignored; the service derives tenant context from the trusted actor and persisted chain.
- The database mechanism is SupportTicket-specific; no generic tenant trigger is introduced.
- Parent Organization/Tenant ownership changes must not silently invalidate tickets; use immutability/restriction or deterministic locked revalidation.

Member 02 retains Support workflow/API ownership; Member 01 owns shared customer actor/tenant authorization and integrity contracts.

### NWR-SUP-003 — SupportTicketMessage author is exactly one identity domain

**Decision: APPROVED — DESIGN.**

A SupportTicketMessage must have exactly one of `authorUserId` or `authorOperatorId` populated.
- Customer User authors must resolve to the same Tenant as the ticket.
- PlatformOperator authors remain in the separate platform identity domain and require server-side support permission and scope.
- A row-local CHECK enforces the XOR condition; a narrow table-specific mechanism and service validation enforce customer author/ticket tenant consistency.
- Validate INSERT and relevant UPDATE. Never infer platform support authority from the presence of `authorOperatorId`.

### NWR-OWN-021 — Comment and Evidence each attach to exactly one canonical parent

**Decision: APPROVED — DESIGN; grounded in ERD-CL-03.**

The three nullable parent references (`alertId`, `observationId`, `teamActivityId`) are mutually exclusive: exactly one must be non-NULL for each Comment and each Evidence row.

- A row-local CHECK enforces exactly one parent.
- The selected parent must belong to the same Organization as the customer author/uploader.
- Use a narrow table-specific mechanism where cross-parent Organization equality cannot be expressed through composite FKs, plus transactional service validation.
- Validate INSERT and parent/author/uploader UPDATE.
- Preserve private evidence handling, quarantine until malware scan is CLEAN, allow-listed file types, 10 MB limit and approved retention rules.
- Evidence metadata and bytes are not exposed cross-tenant; upload/read/export require server-side authorization.

This explicitly resolves the earlier open question; no further approval is required.

### NWR-OWN-022 — Notification recipient is exactly one identity domain

**Decision: APPROVED — DESIGN.**

Exactly one of `recipientUserId` or `recipientPlatformOperatorId` must be populated. Enforce with a row-local CHECK. Customer and platform delivery, read and authorization paths remain separate. A notification row does not grant resource access.

### NWR-OWN-023 — AlertEscalation uses exactly one routing path

**Decision: APPROVED — DESIGN; confirms NWR-DB-001.**

Exactly one route is selected:
- direct `recipientUserId`; OR
- `coverageAssignmentId`.

Both NULL and both populated are invalid.
- Direct customer recipient must belong to the Alert's assignment Organization.
- Coverage route must reference an active, non-revoked AdminCoverageAssignment for that same Organization and the current escalation must be within the coverage interval and covered scope.
- The selected route is validated transactionally at escalation creation and revalidated when acting on the escalation.
- A row-local CHECK enforces route XOR; a narrow database consistency mechanism plus service validation enforces Organization and active coverage coherence.
- PlatformOperator is not a direct AlertEscalation recipient in this model.

### NWR-AUD-002 — AuditEvent candidate actor CHECK must preserve v1.6.1 SYSTEM initiating-user exception

**Decision: APPROVED — DESIGN; confirms NWR-AUD-001.**

The candidate rule requiring `actorUserId IS NULL` whenever `actorDomain = SYSTEM` is rejected and must not be applied.

Preserve:
- CUSTOMER: actorUserId + organizationId + tenantId required and coherent;
- PLATFORM: actorPlatformOperatorId required; global scope has both tenant/organization NULL, tenant-specific scope has both populated and coherent;
- SYSTEM: systemActorKey required; actorUserId is optional initiating-user context and, if present, requires matching organization and tenant; global SYSTEM event has actorUserId/tenantId/organizationId NULL;
- actor-domain exclusivity with the explicit SYSTEM initiating-user exception;
- append-only AuditEvent and separately authorized/audited read/export.

Use AuditEvent-specific CHECK + FK + narrowly scoped trigger/backend validation. Do not use a simplistic exactly-one-of-all-actor-columns CHECK.

### NWR-OWN-024 — RecoveryCase identity-domain separation remains mandatory

**Decision: APPROVED — DESIGN; confirms NWR-REC-001.**

Customer recovery targets and approvers are checked through User → Organization → Tenant against the linked SupportTicket tenant. Platform recovery uses PlatformOperator identities and platform recovery policy only. Target, verifier and approver are distinct identities. Preserve the three logical platform recovery action keys and default-deny behavior where the permission evaluator cannot distinguish the full resource/action tuple. Do not introduce an ADMINISTER shortcut or a second approver.

## 3. Candidate SQL disposition

The existing `prisma/manual-invariants.candidate.sql` is **NOT APPROVED FOR EXECUTION** as a whole.

Approved design disposition:
- Retain the AuditEvent actor/scope CHECK concept only after correcting it to preserve the SYSTEM initiating-user exception.
- Retain the exactly-one-parent concepts for Comment/Evidence, exactly-one-author for SupportTicketMessage, exactly-one-recipient for Notification, and exactly-one-target-shape for KPIAssignment, subject to exact expression review against the canonical model.
- Retain AlertEscalation exactly-one-route semantics.
- Retain bounded-interval and period checks where the domain requires them.
- AdminCoverageAssignment distinct role-assignment IDs and interval checks are required, but the two subject-Organization checks need cross-row enforcement, not just CHECK.
- RecoveryCase exactly-one-target must be checked against the canonical customer/platform recovery workflow before SQL expression is accepted.
- EvidenceVersion size bounds must be aligned with the approved 10 MB file limit and exact byte-unit convention.
- Do not apply candidate partial unique indexes for active RoleAssignment, active TeamLeaderAssignment, primary active TeamMembership, open Subscription, KPIStatus history or attempt/version sequencing until lifecycle fixtures demonstrate the rule and NWR-DB-001 is satisfied.
- Do not infer AlertEscalation recipient CHECK from stale comments; the explicit route decision is NWR-OWN-011.
- A CHECK cannot prove cross-table organization/tenant ownership or actor authorization.

No candidate SQL is executed by this record.

## 4. Database enforcement engineering standard

Every database-side mechanism selected under this record must:
1. be table/invariant-specific; no generic trigger framework;
2. validate INSERT and all relevant UPDATE paths;
3. account for nullable/optional references and PostgreSQL FK NULL semantics;
4. protect parent ownership changes that could invalidate children;
5. use deterministic lock ordering for concurrent reassignment/insert races;
6. define immediate versus deferred timing deliberately;
7. fail closed and roll back atomically;
8. include positive and negative fixtures, including same-tenant success and cross-tenant rejection;
9. be paired with transactional service validation;
10. be reviewed from the actual generated PostgreSQL DDL, not inferred from Prisma declarations alone.

For constraints expressible as composite FKs, prefer the FK over a trigger. For inherited ownership through one parent, retain the FK and validate trusted actor scope in the service; do not add a trigger solely for inherited ownership.

## 5. Work reviewed and evidence ledger

### 5.1 Source archives supplied

The following original user-provided archives were opened and inspected as source material; the originals are not modified:
- `NUWERAA_v1.6.1_Master_Engineering_Handover.zip`
- `NUWERAA_2027-01-02_Working_MVP_Execution_Pack_v1.0.zip`

The handover archive identifies itself as a static snapshot captured 19 November 2026 at an older main commit. Its issue/PR/CI statuses are not treated as live. The execution pack provides the 02 January 2027 roadmap and execution charter; it is subordinate to approved requirements.

Source-derived governing facts reviewed:
- Version 1.2 decision groups remain closed.
- Approved v1.5 ERD contains 81 entities, 156 relationship pairs and 10 pages.
- Static tenant review identifies 61 ownership-chain edges, 24 organization-scoped composite relation fields, and a separate SupportTicket creator-to-tenant rule.
- Existing `AuditEvent` v1.6.1 actor/scope addendum permits optional initiating `actorUserId` for SYSTEM events only with matching tenant/organization context.
- ERD-CL-03 requires Comment and Evidence to attach to exactly one of Alert, KPIObservation or TeamActivity.
- KPIStatus must be addressable by KPIAssignment + period and may exist without an observation for NO_DATA; history/uniqueness must not be invented.
- AdminCoverageAssignment is time-bounded subset delegation between two distinct existing Admin assignments; Super Admin creates/revokes it.
- Tenant deletion remains blocked until retention and deletion safeguards are complete.

### 5.2 User-provided local Prisma model extractions

The project lead supplied terminal output extracted from the local `prisma/schema.prisma` for:
- 12 parent models: Tenant, Organization, User, PlatformOperator, RoleAssignmentScope, OrganizationUnit, Team, DataSource, KPIDefinition, Alert, AlertEscalation, TenantDeletionRequest;
- 10 dependent models: RoleAssignment, AdminCoverageAssignment, KPIAssignment, KPIObservation, KPIBreach, SupportTicket, SupportTicketMessage, Comment, Evidence, Notification.

These outputs were reviewed in the conversation. The extracted definitions show, among other things:
- existing User composite identity key `@@unique([id, organizationId])`;
- OrganizationUnit composite self-parent and Team → OrganizationUnit composite references;
- DataSource and KPIDefinition creator composite references;
- KPIAssignment composite references to definition, organization unit, team, member and team leader;
- RoleAssignmentScope currently references RoleAssignment and OrganizationUnit independently;
- AdminCoverageAssignment currently references both RoleAssignments independently and creator by composite User/Organization;
- KPIObservation currently references assignment, definition version and target independently;
- KPIBreach currently references observation and target independently;
- Alert currently references assignment, optional observation and unique breach independently;
- SupportTicket currently references Tenant and creator User independently;
- SupportTicketMessage, Notification, Comment and Evidence have nullable identity/parent columns that require the decisions above.
The pasted outputs are evidence of the user's local working copy at the time supplied; they are not a live repository read or proof that the same definitions have been merged to main.

### 5.3 Live GitHub source inspection

The connected GitHub repository `Team-Smist/NUWERAA` was queried during this work. The canonical project decision register `docs/architecture/CONSOLIDATED_PROJECT_ENGINEERING_DECISIONS_v1.0.md` exists on `main` and records NWR-ENG-DEC-001 as APPROVED — DESIGN DECISIONS ONLY. The live search surfaced active PR workstreams including Member 01 authorization, Member 02 persistence, Member 04 alert persistence and documentation approval packages. PR descriptions explicitly distinguish static/design work from runtime verification. Their current statuses must be rechecked from GitHub before reporting a live PR state; search output alone is not used to claim merge or CI success.

### 5.4 Local database and migration evidence previously supplied

Prior user-provided local inspection reported a separate disposable PostgreSQL development container/database and zero application tables / no `_prisma_migrations` in that disposable database. A local generated SQL artifact was reported at `artifacts/database-review/initial-schema.generated.sql`, 96,052 bytes, with 81 CREATE TABLE, 29 CREATE TYPE, 205 CREATE INDEX and 180 ADD FOREIGN KEY statements, and no CHECK constraints or triggers. These are historical user-reported local outputs, not freshly re-run in this documentation increment.

The existing `nuweraa` database is protected. No destructive operation, migration or schema/data mutation is authorized by this record.

## 6. Execution history and current status

| Work item | Status | Evidence / limitation |
|---|---|---|
| Handover archive review | CODE COMPLETE | Relevant governance, ERD, tenant isolation, status and database inspection documents read from supplied archive |
| Execution pack review | CODE COMPLETE | Roadmap, charter, integrated MVP scope and workstream documents present in supplied archive |
| Parent model extraction review (12 models) | CODE COMPLETE | Full PowerShell output supplied and inspected |
| Dependent model extraction review (10 models) | CODE COMPLETE | Full PowerShell output supplied and inspected |
| Ownership and dependent-model findings | APPROVED — DESIGN | Decisions NWR-OWN-002 and NWR-OWN-015 through NWR-OWN-024 in this record |
| SupportTicket tenant bridge | APPROVED — DESIGN | NWR-SUP-001 / NWR-SUP-002 |
| AuditEvent actor/scope correction | APPROVED — DESIGN | NWR-AUD-001 / NWR-AUD-002; v1.6.1 preserved |
| Candidate SQL disposition | APPROVED — DESIGN; SQL NOT APPROVED | Whole candidate file must not be executed |
| Prisma schema edit | NOT STARTED | Requires exact schema blocker reconciliation and owner-boundary-safe implementation |
| Initial migration generation | NOT STARTED | NWR-DB-001 implementation gates remain |
| Disposable PostgreSQL replay | NOT STARTED | Requires reviewed exact DDL and migration |
| Ownership integration tests | NOT STARTED | Must cover INSERT/UPDATE, NULL, parent drift, concurrency, rollback and two-tenant cases |
| API authorization integration | IN PROGRESS / cross-member | Must use trusted actor context; no parallel auth |
| Browser/runtime verification | NOT STARTED for these invariants | No browser evidence produced by this documentation task |
| Production release readiness | BLOCKED | Relevant auth, tenant, migration, integration, operations and release gates remain |

## 7. Remaining implementation sequence — no repeated design approval

The design decisions above are settled. The remaining work is implementation and evidence, not another approval round.

1. Reconcile the current live main schema and canonical relationship/ownership matrix against this decision record and existing member-specific dispositions.
2. Resolve any actual schema blockers without changing Version 1.2 or the canonical model.
3. Prepare exact composite FK additions where fully expressive; prepare only narrow table-specific SQL mechanisms for the remaining cross-parent invariants.
4. Correct and split the candidate SQL into reviewed invariant-specific SQL; do not execute the legacy candidate file wholesale.
5. Implement the transactional service validators within the owning Member 01–05 modules, reusing the shared trusted actor context and audit contract.
6. Add tests for positive/negative tenant cases, optional references, parent ownership drift, authorization, concurrency/locking and atomic rollback.
7. Inspect exact PostgreSQL DDL, function search_path/security, FK actions, constraint timing and rollback.
8. Generate the initial migration only after schema blockers and ownership enforcement are reviewed. Replay it only on a disposable PostgreSQL database first.
9. Run the integrated monorepo build/test suite, API integration tests and browser-visible workflows. Record actual commands and outputs.
10. Keep the existing `nuweraa` database untouched until a separately authorized and controlled release procedure exists.

No further user approval is required for routine decisions already recorded here. Ask the project lead only if a genuine Version 1.2/canonical-model conflict, material security trade-off, destructive/irreversible action, production credential/deployment action, or scope change is encountered.

## 8. Blockers and ownership

| Blocker | Owner | Impact | Next action | Due |
|---|---|---|---|---|
| Cross-parent SQL and trigger implementation not yet generated/reviewed | Member 01 (shared ownership enforcement); domain owners for their tables | No database-level proof of ownership invariants; migration remains gated | Implement invariant-specific DDL and tests after schema blocker reconciliation | Before initial migration approval; schedule against 02 Jan 2027 MVP roadmap |
| Trusted actor context / guards not fully integrated across APIs | Member 01; Member 05 for platform domain; domain owners for integration | Database consistency alone cannot authorize requests | Complete server-derived context, Role + Scope + Permission, default deny and MFA integration | Before protected API vertical slices are Verified |
| Member 02 SupportTicket persistence integration | Member 02 with Member 01 shared tenant validator | Support workflows cannot be treated as complete | Integrate NWR-SUP-002 into transactional service and test tenant bridge | Before Support API verification |
| Member 04 Alert/Audit persistence integration | Member 04 with Member 01 actor/scope enforcement | Alert workflow/audit trail not end-to-end verified | Integrate chain validators and append-only AuditEvent transaction | Before Alert API verification |
| Disposable migration replay and two-tenant DB tests | Member 01 / migration owner, with all domain owners | No migration integrity or tenant isolation verification | Use disposable PostgreSQL only; attach DDL and test evidence | Before any controlled migration application |
| Production release gates (retention, deletion, provider, deployment, operations) | Relevant domain owners / project lead | Production readiness cannot be claimed | Close each source-defined release gate with evidence | Before production release |

## 9. Change control and record maintenance

- This record is a permanent companion to NWR-ENG-DEC-001. It does not overwrite the original record or the source handover archive.
- Each implementation increment must append actual changed paths, commit/PR, commands run, pass/fail outputs, runtime/browser evidence and remaining limitations.
- Design approval and implementation verification remain separate states.
- No feature is VERIFIED or DEMO READY solely because a document exists, a PR is merged, or CI is green.
- Any replacement decision must identify the affected decision ID, evidence, rationale, security/data impact, compatibility and rollback plan.
- Do not ask the project lead to repeat the decisions recorded in this file.
