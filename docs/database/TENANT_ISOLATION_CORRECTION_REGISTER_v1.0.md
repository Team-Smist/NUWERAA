# NUWERAA — Tenant Isolation Findings Register and Correction Plan

**Register version:** 1.0  
**Prepared:** 29 November 2026  
**Repository baseline reviewed:** `main` at `b806547b37679cb5d7c9c12d5dd2066c36194572`  
**Scope:** Tenant isolation only — first workstream in the wider Backend Configuration, Prisma/SQL, Tenant Isolation and Alert Lifecycle correction plan.  
**Status:** Review findings and file-level correction plan; no application/database correction is claimed as implemented.

## 1. Safety and authority boundaries

- This register is documentation-only. It does not modify `prisma/schema.prisma`, SQL, application code, or any database.
- Do not connect to, inspect, mutate, reset, migrate, or otherwise alter the existing local `nuweraa` database as part of this work.
- Do not generate or apply an initial migration. Do not execute `prisma/manual-invariants.candidate.sql`.
- Any future PostgreSQL replay/testing must use a separately provisioned disposable database (for example, `nuweraa_migration_test`) after the design and release gates are approved.
- Do not add `tenantId`/`organizationId` columns, generic triggers, or RLS without an explicit reviewed design decision. Do not reopen closed project decisions implicitly.
- Backend authorization remains mandatory regardless of database constraints: derive tenant/organization context from trusted authenticated server context, enforce Role + Scope + Permission, and deny by default.

## 2. Evidence baseline and interpretation

The live GitHub review file `docs/database/TENANT_ISOLATION_INTEGRITY_REVIEW.md` records a static review of the 81-model Prisma draft:

| Inventory item | Recorded count | Meaning |
|---|---:|---|
| Prisma models inspected | 81 | Static schema inventory |
| Relation edges to parents carrying `organizationId` | 86 | Candidate ownership-sensitive edges |
| Child edges with `organizationId` represented by composite relations | 24 | Prisma declarations only; not proof of installed PostgreSQL constraints |
| Child edges with neither `organizationId` nor `tenantId` | 61 | Require documented ownership-chain enforcement |
| Child edges with `tenantId` but no `organizationId` | 1 | `SupportTicket` creator consistency case |

These counts are source-reported static inventory, not a live exploit report or proof of runtime isolation. The detailed 61-edge table and 24-edge composite relation list are in the review file and must be reconciled against the current `prisma/schema.prisma` before implementation. The approved ERD relationship source is represented in the canonical 156-pair register in the engineering handover; the GitHub schema/open-items documents remain the repository review references.

## 3. Findings and exact file-level corrections

### TEN-01 — Remaining ownership-chain relations have no child tenant key

**Severity:** Critical design/release blocker  
**Evidence:** The static review records 61 child relation edges whose child table has neither `organizationId` nor `tenantId`. A single-column FK proves parent existence, not that the referenced parent belongs to the same organization as the child’s effective owner.

**Files and required corrections**

1. `docs/database/TENANT_ISOLATION_INTEGRITY_REVIEW.md`
   - Preserve the 61-edge inventory, but reconcile every listed relation field against the current schema.
   - Add or link a complete ownership-chain matrix for every edge. Required columns: child model/table; child FK/relation field; parent model/table; complete ownership path to Organization/Tenant; server-side authorization check; proposed database enforcement; insert/update cases; positive test; cross-tenant negative test; responsible member; disposition; approval/evidence reference.
   - Mark each edge `UNREVIEWED`, `PROPOSED`, `APPROVED`, `IMPLEMENTED`, or `VERIFIED`; do not collapse these states.
   - Do not prescribe one generic trigger for all edges. Each enforcement choice must be justified by its ownership path and write pattern.

2. `docs/database/SCHEMA_REVIEW_AND_OPEN_ITEMS.md`
   - Add a cross-reference to the ownership-chain matrix and identify the 61 edges as an open migration gate.
   - Record affected-owner review and explicit disposition for every edge; do not mark the schema migration-ready until required enforcement and tests are evidenced.

3. `prisma/schema.prisma`
   - Preserve the canonical ERD-derived child model shapes unless a separately approved design decision authorizes a model change.
   - Do not add tenant columns merely to make composite FKs convenient.
   - For each existing relation, retain its canonical relation semantics; only change relation fields/references after the ownership-chain disposition is approved.

4. Backend authorization implementation
   - The exact service/controller file paths for every listed relation have not yet been verified in this review. Do not invent paths or mark authorization as implemented.
   - First map each write/read operation to its actual API module and service. Then ensure tenant and organization scope are derived from authenticated server context, not request-body/query identifiers, and validate every referenced parent against that scope before read/write.
   - Add transaction-bound checks for multi-row operations where the ownership path could change between validation and write.

**Acceptance evidence:** complete 61-edge matrix; affected-owner approval; same-organization positive and cross-organization negative tests for every applicable path; disposable-PostgreSQL constraint/trigger tests where database enforcement is selected.

### TEN-02 — The 24 composite relations are Prisma declarations, not installed database enforcement

**Severity:** Critical release gate  
**Evidence:** PR #22 added 24 composite relation fields across 13 child models and composite unique keys on `User`, `Team`, `KPIDefinition`, and `OrganizationUnit`. The review explicitly says no initial migration has been generated/replayed, so these declarations do not establish that PostgreSQL currently enforces them.

**Files and required corrections**

1. `prisma/schema.prisma`
   - Keep the 24 composite relation declarations and parent composite unique keys aligned with the approved relation inventory.
   - Reconcile optionality, nullable FK components, relation names, and `onDelete`/`onUpdate` behavior against the current schema and approved ERD.

2. `docs/database/TENANT_ISOLATION_INTEGRITY_REVIEW.md`
   - Keep the 24 relations labelled “schema-declared / DB-unverified” until generated SQL has been inspected and replayed on a disposable database.
   - Add a per-relation verification reference after a safe test run; do not use Prisma `validate`/`generate` as evidence of database constraint installation.

3. `prisma/README.md`
   - Preserve the migration gate and add an explicit checklist: inspect generated FK SQL; verify referenced composite unique keys; verify delete/update actions; replay only on disposable PostgreSQL; run positive and negative cross-tenant tests.

**Acceptance evidence:** reviewed generated SQL and catalog inspection on a disposable PostgreSQL instance, plus tests proving same-organization references succeed and cross-organization references fail.

### TEN-03 — SupportTicket creator tenant consistency is not represented by a simple FK

**Severity:** High  
**Evidence:** `SupportTicket` carries `tenantId`, while its customer creator relation points to `User`. The required ownership path is `SupportTicket.tenantId = User.organizationId -> Organization.tenantId`; Tenant UUID and Organization UUID must never be compared as if they were the same identifier.

**Files and required corrections**

1. `prisma/schema.prisma`
   - Preserve the existing `SupportTicket.tenantId` and `createdByUserId` model shape unless a new design is explicitly approved.
   - Do not invent a direct Tenant-to-User FK or compare `tenantId` with `organizationId`.

2. `docs/database/TENANT_ISOLATION_INTEGRITY_REVIEW.md`
   - Retain the explicit ownership path and define the insert/update cases that must be rejected when the creator belongs to another tenant.
   - Record the selected database enforcement and backend validation separately.

3. Backend SupportTicket write path
   - Locate the actual SupportTicket module/service before assigning a code path; this review has not verified that path.
   - On create/update of creator or tenant ownership, resolve the creator’s User → Organization → Tenant and require equality with `SupportTicket.tenantId`.
   - Derive customer actor identity from trusted authentication; do not trust a client-supplied creator ID as proof of authority.

**Acceptance evidence:** valid same-tenant ticket accepted; cross-tenant creator rejected at API and selected database enforcement layer; update/reassignment cases tested.

### TEN-04 — AuditEvent actor and affected-resource scope require cross-table consistency

**Severity:** High  
**Evidence:** The user-confirmed addendum defines CUSTOMER, PLATFORM and SYSTEM actor/scope combinations. Existing nullable composite User relation does not alone prove conditional User-to-Organization consistency under PostgreSQL MATCH SIMPLE.

**Files and required corrections**

1. `docs/database/AUDITEVENT_ACTOR_SCOPE_DECISIONS_v1.6.1.md`
   - Treat this as the authoritative clarification of actor/scope semantics; do not reopen D-044 or add fields/models.
   - Keep implementation and verification gates visibly pending until evidence exists.

2. `prisma/schema.prisma`
   - Preserve the existing actor and scope fields/relations. No additional tenant column or actor model is required by the recorded decision.

3. `prisma/manual-invariants.candidate.sql`
   - The current candidate `ck_audit_event_actor_domain` is incomplete: it omits CUSTOMER tenant/organization requirements, PLATFORM global-vs-tenant scope shape, the all-or-none scope pair, and the SYSTEM optional initiating-user exception.
   - Replace it only in a reviewed candidate proposal with an actor-domain CHECK matching the addendum; add a separate all-or-none `tenantId`/`organizationId` CHECK.
   - Do not add an XOR across all three actor identity columns: SYSTEM may have `systemActorKey` and optional `actorUserId`.
   - Document the AuditEvent-specific trigger requirement: Organization must belong to the event Tenant; when `actorUserId` is present, that User must belong to the event Organization. Include backend validation as a separate mandatory control.
   - Do not execute this candidate file.

4. Backend AuditEvent producer path
   - Identify actual producer/service files before code assignment. Derive actor and affected-resource scope from authenticated server-side context; validate platform role/scope separately from event affected-resource scope.

**Acceptance evidence:** positive/negative tests for all actor domains, global/scoped events, mismatched User/Organization/Tenant, null combinations, hard-delete restrictions and append-only behavior on disposable PostgreSQL.

### TEN-05 — Candidate SQL and canonical Prisma schema are not yet a verified single enforcement stream

**Severity:** High migration blocker  
**Evidence:** `prisma/manual-invariants.candidate.sql` is explicitly candidate-only and includes unapproved invariants. It currently contains the incomplete AuditEvent actor-domain CHECK described in TEN-04. Candidate SQL is not automatically installed by Prisma schema validation.

**Files and required corrections**

1. `prisma/manual-invariants.candidate.sql`
   - Keep the file explicitly labelled NOT APPROVED / DO NOT EXECUTE.
   - Track each statement against `docs/database/SCHEMA_REVIEW_AND_OPEN_ITEMS.md` with accepted/rejected/deferred disposition.
   - Correct the AuditEvent proposal only after checking the user-confirmed addendum.
   - Add no generic tenant trigger, RLS policy, or tenant columns without explicit approval.

2. `docs/database/SCHEMA_REVIEW_AND_OPEN_ITEMS.md`
   - Add a statement-level disposition table for candidate CHECKs, partial indexes, and required tenant-consistency trigger proposals.
   - Link each accepted statement to its design approval and disposable-database test evidence.

3. `prisma/README.md`
   - Keep the initial migration blocked until schema review, SQL review, ownership-chain decisions, and disposable database tests are complete.
   - State explicitly that candidate SQL must not be executed directly and that the existing `nuweraa` database is out of scope.

**Acceptance evidence:** all candidate statements have reviewed dispositions; no unreviewed SQL is included in a migration; migration replay and tests are performed only on a disposable database.

### TEN-06 — Backend authorization coverage is not demonstrated by static schema review

**Severity:** Critical  
**Evidence:** The tenant review explicitly excludes runtime service authorization testing. Composite FKs and triggers cannot replace Role + Scope + Permission checks.

**Files and required corrections**

1. `docs/database/TENANT_ISOLATION_INTEGRITY_REVIEW.md`
   - Add an API-operation-to-ownership-path matrix with actual module/service path, query/mutation, required permission, trusted scope source, referenced resource checks and test location.

2. Actual API modules/services (paths to be confirmed from the live repository)
   - Apply default-deny authorization to every tenant-scoped query and mutation.
   - Derive Tenant/Organization/Unit/Team scope from authenticated server context and authorized assignments; do not accept client-supplied IDs as authority.
   - Check every referenced entity (User, Team, OrganizationUnit, DataSource, KPIAssignment, Alert, TeamActivity, etc.) against the caller’s authorized scope.
   - Ensure list, detail, export, background-job and nested-resource paths apply equivalent scope restrictions.

3. Tests
   - Add two-tenant tests covering ID substitution, list leakage, nested relations, mutation references, exports and background jobs.

**Acceptance evidence:** API-level two-tenant positive/negative test suite; proof that changing an ID in a request cannot cross tenant/organization boundaries.

### TEN-07 — Tenant isolation release evidence is incomplete

**Severity:** Critical release blocker  
**Evidence:** The static review states that no initial migration has been generated/replayed and no positive same-tenant / negative cross-tenant PostgreSQL tests have been completed.

**Files and required corrections**

1. `docs/database/TENANT_ISOLATION_INTEGRITY_REVIEW.md`
   - Add dated evidence references for generated SQL inspection, disposable DB replay, constraint/trigger catalog inspection and test runs.
   - Keep “static review” distinct from “runtime verified”.

2. `docs/database/SCHEMA_REVIEW_AND_OPEN_ITEMS.md`
   - Keep migration approval blocked until every required tenant edge and special case is dispositioned and tested.

3. `prisma/README.md`
   - Document the disposable database procedure and preservation boundary for the existing `nuweraa` database.

**Acceptance evidence:** repeatable disposable PostgreSQL setup; positive and negative DB tests; API authorization tests; review sign-off; migration release gate explicitly approved.

## 4. Minimum cross-tenant test matrix

At minimum, retain and expand the cases already listed in the tenant review:

- Team A references OrganizationUnit B → reject.
- OrganizationUnit A references parent unit B → reject.
- KPIAssignment A references KPI definition/target/user B → reject.
- DataSource A has creator/activator from Organization B → reject.
- TeamMembership links Team A to User B → reject.
- TeamLeaderAssignment links Team A to Team Leader B → reject.
- DataSourceAccessGrant combines source A with Unit/Team B → reject.
- Alert A references acknowledgement/resolution actor B → reject.
- Comment/Evidence for tenant A references TeamActivity/actor B → reject.
- SupportTicket tenant A has creator from tenant B → reject.
- AuditEvent actor, Organization and Tenant mismatch → reject.
- Valid same-organization links for each corresponding case → allow.

All database-level tests must use a disposable PostgreSQL database with at least two Tenants, two Organizations, and representative users, units, teams, sources, KPI assignments and alerts. API-level tests must authenticate principals from both tenants and attempt cross-tenant ID substitution.

## 5. File-level correction sequence

| Order | GitHub path | Planned action | Gate |
|---:|---|---|---|
| 1 | `docs/database/TENANT_ISOLATION_INTEGRITY_REVIEW.md` | Reconcile edge inventory; add complete ownership-chain and API-operation matrices; keep static/runtime status distinct | Review before code |
| 2 | `docs/database/SCHEMA_REVIEW_AND_OPEN_ITEMS.md` | Link each ownership edge and candidate invariant to disposition, owner and evidence | Affected-owner review |
| 3 | `prisma/schema.prisma` | Review-only reconciliation of existing composite relations and ownership paths; no unapproved model changes | Design approval |
| 4 | `prisma/manual-invariants.candidate.sql` | Review candidate statements; correct AuditEvent proposal; preserve DO NOT EXECUTE status | SQL review |
| 5 | `docs/database/AUDITEVENT_ACTOR_SCOPE_DECISIONS_v1.6.1.md` | Preserve approved semantics and track implementation gates | Joint Member 01/04 review |
| 6 | Actual API module/service files | Locate and map before editing; implement trusted-scope authorization and cross-tenant checks | Code review + API tests |
| 7 | Disposable PostgreSQL test assets | Add reproducible positive/negative DB tests only after approval | Never target existing `nuweraa` DB |

## 6. Ownership and coordination

- **Member 01 / Team Lead:** ownership-chain register, tenant/organization boundaries, trusted-scope authorization, SupportTicket coordination, shared tenant tests.
- **Member 02:** DataSource, access grant, activation, ingestion and validation ownership paths.
- **Member 03:** KPI definition/assignment/target/observation/status ownership paths.
- **Member 04:** Alert, escalation, root-cause, follow-up, Comment/Evidence and AuditEvent integration paths.
- **Member 05:** AIInsight, AI-related child records, control-console and platform operations paths.
- **Joint review:** approve the per-edge enforcement choice before any schema or SQL implementation.

## 7. Completion status

| Finding | Current status |
|---|---|
| TEN-01 Ownership-chain matrix for 61 edges | OPEN |
| TEN-02 Composite-FK database verification | OPEN |
| TEN-03 SupportTicket tenant/creator consistency | OPEN |
| TEN-04 AuditEvent actor/scope enforcement | DESIGN CLARIFIED; IMPLEMENTATION OPEN |
| TEN-05 Candidate SQL disposition | OPEN |
| TEN-06 Backend authorization coverage | NOT VERIFIED |
| TEN-07 Disposable PostgreSQL and API release evidence | OPEN |

**No tenant-isolation finding is marked fixed or verified by this register.** This document records the review plan and exact repository file targets; it is not implementation approval.

## 8. Source references

- `docs/database/TENANT_ISOLATION_INTEGRITY_REVIEW.md`
- `docs/database/SCHEMA_REVIEW_AND_OPEN_ITEMS.md`
- `docs/database/AUDITEVENT_ACTOR_SCOPE_DECISIONS_v1.6.1.md`
- `prisma/schema.prisma`
- `prisma/manual-invariants.candidate.sql`
- `prisma/README.md`
- Engineering handover v1.6.1: `03_CANONICAL_DESIGN/TENANT_ISOLATION_CURRENT_STATUS.md`, `03_CANONICAL_DESIGN/ERD/RELATIONSHIP_REGISTER.md`, `04_CURRENT_IMPLEMENTATION/GITHUB_MAIN_BASELINE.md`

