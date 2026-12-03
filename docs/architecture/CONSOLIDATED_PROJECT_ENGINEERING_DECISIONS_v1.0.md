# NUWERAA — Consolidated Project Engineering Decision Register

**Decision record:** NWR-ENG-DEC-001  
**Version:** 1.0  
**Decision date:** 2026-12-02  
**Decision authority:** Project-level engineering direction explicitly delegated by the project lead in the NUWERAA engineering conversation.  
**Status:** **APPROVED — DESIGN DECISIONS ONLY**  
**Applies to:** Shared architecture, Member 01–05 integration boundaries, ownership-chain enforcement design, audit actor/scope, SupportTicket tenant bridge, and database implementation gates.

> This record is the single canonical disposition for the design questions listed below. Do not reopen these decisions merely to request the same approval again. Reopen only through an explicit change-control proposal identifying the decision ID, evidence, impact, rollback/compatibility plan, and requested replacement. This project-level decision is not represented as an individual Member 01–05 sign-off.

## 1. Authority and non-negotiable baseline

1. Preserve the approved NUWERAA Version 1.2 decisions and current canonical model. This record clarifies implementation choices; it does not silently replace the ERD or identity model.
2. Customer `User` and platform `PlatformOperator` remain separate identity domains. Platform identities must never be coerced into customer Organization ownership.
3. Every protected operation is authorized server-side using trusted actor context and Role + Scope + Permission, with default deny. Caller-supplied tenant, organization, role, permission, or scope is never authoritative.
4. MFA, session controls, tenant isolation, auditability, least privilege, and non-enumerating cross-tenant failures remain mandatory.
5. No unrestricted `eval`, arbitrary code execution, or autonomous AI authority. AI remains advisory and cannot alter KPI truth, permissions, billing state, or workflow decisions.
6. Preserve Member 01–05 ownership boundaries. A project-level decision does not transfer code/schema ownership or authorize a member to write another member's domain implementation.
7. The Prisma schema and migration stream remain single-owner coordinated. Do not create a duplicate schema, API, auth system, or shared package.

## 2. Ownership-chain enforcement — approved design

**Decision NWR-OWN-001 — APPROVED**

Use invariant-specific enforcement for the 61 ownership-chain edges. Do not add denormalized child `tenantId`/`organizationId` fields, RLS, or generic per-child triggers.

Classify each edge as:
- **FK ownership inheritance:** retain and verify the ordinary FK; enforce trusted-scope service checks. Do not add a trigger solely because ownership is inherited from one parent.
- **Cross-parent Organization consistency:** independently referenced customer parents must resolve to the same authoritative Organization. Use a reviewed composite-FK design where it fully expresses the invariant; otherwise use a narrowly scoped table-specific database constraint mechanism plus transactional service validation.
- **Cross-parent Tenant consistency:** resolve the full chain (for example User → Organization → Tenant) and compare Tenant IDs only with Tenant IDs. Never compare Tenant UUIDs to Organization UUIDs.
- **Platform scope:** preserve the separate PlatformOperator authorization domain; do not impose customer Organization relationships on platform-only references.

For any selected database trigger/constraint, validate INSERT, relevant UPDATE/DELETE, optional references, deferred transaction semantics, concurrent reassignment, deterministic locking, and atomic rollback. A database constraint proves data integrity, not actor authority.

**Member 01 dispositions:** Apply the Member 01-specific table-level classification to OWN-004–014, OWN-048–058, OWN-060–061. Keep the six organization-scoped composite relations, two AdminCoverageAssignment → RoleAssignment subject-Organization checks, and the existing correction against blanket trigger language. Validate both absent and covering Admin RoleAssignments independently; their IDs must differ and both subjects must belong to the coverage Organization.

**Member 04 dispositions:** OWN-001–003 remain Member 04 domain ownership; AIInsight technical review by Member 05 does not transfer accountability. Validate every non-NULL peer reference against the same Organization.

## 3. Shared SupportTicket tenant bridge

**Decision NWR-SUP-001 — APPROVED**

The authoritative invariant is:

`SupportTicket.tenantId = Organization.tenantId`

where `Organization.id = User.organizationId` for `SupportTicket.createdByUserId`.

Validate on INSERT and every relevant UPDATE, including creator reassignment and parent ownership changes. Ordinary tickets remain tenant-immutable. Same-tenant creator reassignment is permitted only through an authorized, audited service operation. Cross-tenant read/update is denied without revealing resource existence. The service derives tenant context from the trusted User → Organization chain; caller-supplied tenant IDs are ignored.

This decision fixes the integrity contract; it does not authorize a migration or bypass Member 02's Support workflow implementation boundary.

## 4. AuditEvent actor and scope

**Decision NWR-AUD-001 — APPROVED; v1.6.1 preserved**

The existing `AUDITEVENT_ACTOR_SCOPE_DECISIONS_v1.6.1.md` remains authoritative:

- **CUSTOMER:** `actorUserId`, `organizationId`, and `tenantId` required; User belongs to Organization and Organization belongs to Tenant.
- **PLATFORM:** `actorPlatformOperatorId` required. Global events use NULL tenant/organization; tenant-specific events require both and Organization must belong to Tenant. Platform authorization scope and affected-resource scope are evaluated separately.
- **SYSTEM:** `systemActorKey` required. Optional initiating `actorUserId` is explicitly permitted only with matching tenant/organization context. Global SYSTEM events have NULL actorUserId/tenant/organization.
- Enforce actor-domain combinations and all-or-none scope with AuditEvent-specific CHECK constraints; existence/delete restrictions with FKs; conditional cross-table consistency with a narrowly scoped AuditEvent-specific mechanism and backend validation.
- Preserve append-only semantics. Normal application roles cannot UPDATE/DELETE historical events. Audit read/export is independently authorized and data is minimized/masked.
- Never use a simplistic exactly-one-actor check that rejects the SYSTEM initiating-user exception.

Member 01 owns actor/tenant integrity. Member 04 owns the event envelope, producer conventions, views, append-only application behavior, and audit read/export authorization. Domain owners emit their own domain events.

## 5. Recovery and platform identity

**Decision NWR-REC-001 — APPROVED**

RecoveryCase customer and platform paths remain separate. Customer target/approver references are validated through User → Organization → Tenant against the linked SupportTicket tenant. PlatformOperator references use the platform identity domain and platform recovery policy; they are not checked as customer Users.

For platform recovery, preserve the logical action keys:
- `PLATFORM_OPERATOR_RECOVERY:VERIFY`
- `PLATFORM_OPERATOR_RECOVERY:APPROVE`
- `PLATFORM_OPERATOR_RECOVERY:COMPLETE`

Map them to the generic PermissionCode/resource contract only if the evaluator can distinguish the full resource/action tuple. If it cannot, deny by default and require a separately reviewed contract; do not introduce an ADMINISTER shortcut. Target, verifier, and approver must be three distinct identities. No second approver is introduced. If no eligible actor exists, fail closed and escalate operationally.

Member 01 owns PlatformOperator identity records/provisioning. Member 05 owns platform authentication, MFA/session enforcement, runtime authorization, recovery execution, and AI adapter behavior.

## 6. Database and schema dispositions

**Decision NWR-DB-001 — APPROVED DESIGN; IMPLEMENTATION GATED**

1. Keep the current 81-model / 29-enum canonical Prisma draft as the working schema baseline. Do not regenerate the model from an older ERD or create a second schema.
2. Preserve existing explicit ERD identity keys and link/version identities. For candidate operational uniqueness rules not explicitly fixed by the ERD, do not invent additional uniqueness or partial indexes until their lifecycle semantics are demonstrated with fixtures. In particular, validate KPIStatus period identity/history and monotonic per-parent attempt/version numbering before migration.
3. Enforce `startsAt < endsAt` and `periodStart <= periodEnd` where the domain requires bounded intervals. Effective-dated targets are selected by the applicable period and effective window.
4. KPIAssignment must target exactly one supported target type. Validate target ownership and role eligibility in the service. KPI statuses remain ON_TRACK/WARNING/CRITICAL/NO_DATA/STALE; AI cannot modify KPI calculations or status.
5. Alert transitions are OPEN → ACKNOWLEDGED → RESOLVED only. Resolution requires a reason and completed mandatory follow-up. Members cannot resolve alerts.
6. Alert escalation recipient selection is one route per escalation: either a direct recipient User or a coverage assignment, never an ambiguous dual route. Preserve the existing recipient model until its exact SQL/Prisma representation is reviewed; enforce the selected route transactionally in the service first.
7. Evidence is private, quarantined until malware scan is CLEAN, limited to PDF/PNG/JPG/CSV/TXT and 10 MB, with retention 12 months after resolution subject to configured policy.
8. PayHere events require signature/checksum verification before verified state, idempotent provider-event handling, and replay tests.
9. Tenant deletion remains blocked until the approved deletion safeguards and D-035 requirements are complete.
10. Financial amounts/currency scales and plan prices are not invented; retain only source-approved precision and metadata.
11. Prisma CLI validation/generation is necessary but not sufficient. PostgreSQL DDL and actual constraints must be inspected.

## 7. Explicit implementation and migration gates — NOT APPROVED

The design decisions above do **not** approve schema edits, SQL, migration generation/application, or production release.

Before the first migration:
- resolve each remaining schema review item against the canonical ERD and this decision record;
- inspect exact generated PostgreSQL DDL, FK actions, composite key ordering, CHECK expressions, trigger function/search_path/security behavior, deferred timing, lock strategy, and rollback behavior;
- implement server-derived actor/scope resolution and transactional service checks;
- add same-tenant positive tests and cross-tenant negative tests for INSERT, UPDATE, NULL, parent ownership drift, concurrency, authorization, and atomicity;
- replay migration and run integration tests only against a disposable PostgreSQL database;
- preserve the existing `nuweraa` database untouched until a separately authorized migration/release procedure exists.

Never label a feature Verified, Demo Ready, or production-ready without observed runtime/browser evidence and its relevant release gates. A passing CI run alone is not feature verification.

## 8. Change-control and status vocabulary

These decisions are **APPROVED — DESIGN DECISIONS ONLY** at project level. Individual member approvals are not fabricated or implied. The following states must remain distinct:
- **APPROVED — DESIGN:** chosen invariant/architecture; no repeated approval request required.
- **IN PROGRESS:** implementation is underway.
- **CODE COMPLETE:** code exists but is not yet verified.
- **VERIFIED:** relevant automated tests and runtime/browser evidence observed.
- **MIGRATION APPROVED:** exact reviewed migration explicitly authorized for disposable replay and then controlled application.
- **DEMO READY:** integrated browser-visible vertical slice verified.
- **BLOCKED:** a concrete security, data-integrity, ownership, or technical prerequisite remains unmet.

A new question is required only for a genuine conflict with Version 1.2/canonical model, a material security trade-off, destructive or irreversible action, production credential/deployment access, or a requested scope change. Routine design choices within this register are settled.

## 9. Repository synchronization note

This record is intended to accompany the Member 01 ownership-integrity approval pack and synchronize that documentation branch with the latest `main`. It does not merge the pull request, change `main`, apply SQL, generate a migration, or alter any database.
