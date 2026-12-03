# NUWERAA v1.6.1 — AuditEvent Actor, Scope and Integrity Decision Addendum

**Decision capture date:** 27 November 2026  
**Status:** User-confirmed design clarifications; implementation and affected-owner verification remain pending.  
**Applies to:** Existing canonical D-044 AuditEvent envelope and the v1.6.1 Prisma initial physical-schema draft.  
**Does not:** Reopen D-044, change the approved ERD, add fields/models/tenant columns, approve a migration, or claim runtime/database enforcement.

## 1. Authority and interpretation

This addendum records the explicit answers to AuditEvent Decisions 1–15 gathered during the engineering review. It clarifies the actor-domain identity and tenant/organization coherence rules for the existing append-only `AuditEvent` model. D-044 remains closed and unchanged: one canonical event envelope serves CUSTOMER, PLATFORM and SYSTEM domains.

Where the earlier PLATFORM baseline answer treated tenant/organization context as absent, the later explicit D7 decision supersedes that interpretation: PLATFORM events may carry the affected tenant and organization when the action is tenant-specific. Platform authorization scope remains separate from the event's affected-resource scope.

## 2. Canonical actor-domain field matrix

| Field / rule | CUSTOMER | PLATFORM | SYSTEM |
|---|---|---|---|
| `actorDomain` | `CUSTOMER` | `PLATFORM` | `SYSTEM` |
| `actorUserId` | Required | NULL | Optional initiating customer-user context |
| `actorPlatformOperatorId` | NULL | Required | NULL |
| `systemActorKey` | NULL | NULL | Required |
| `tenantId` | Required | Global: NULL; tenant-specific: required | Global: NULL; tenant-specific: required |
| `organizationId` | Required | Global: NULL; tenant-specific: required | Global: NULL; tenant-specific: required |
| User-to-Organization match | Required | Not applicable | Required if `actorUserId` is supplied |
| Organization-to-Tenant match | Required | Required when scoped | Required when scoped |

### 2.1 CUSTOMER events

- `actorUserId`, `organizationId` and `tenantId` are all required.
- The actor User's `organizationId` must equal the event's `organizationId`.
- The event's Organization must belong to the event's `tenantId`.

### 2.2 PLATFORM events

- `actorPlatformOperatorId` is required and identifies the platform actor.
- Global platform event: both `tenantId` and `organizationId` are NULL.
- Tenant-specific platform action: both `tenantId` and `organizationId` are required and the Organization must belong to that Tenant.
- The operator's authorization assignment/scope is not the same thing as the event's affected-resource scope. Backend authorization must verify the operator's role and scope independently.

### 2.3 SYSTEM events

- `systemActorKey` is required for every SYSTEM event and identifies the stable worker/service/system actor.
- `actorUserId` is optional and may identify the initiating customer User when one exists.
- If `actorUserId` is supplied, the event must be tenant-specific: `tenantId` and `organizationId` are both required; the User must belong to that Organization; and the Organization must belong to that Tenant.
- A global SYSTEM event has `actorUserId = NULL`, `tenantId = NULL` and `organizationId = NULL`.
- `actorPlatformOperatorId` is always NULL for SYSTEM events.

## 3. Actor-domain exclusivity

“Exclusive” means one primary actor domain per event, not that all secondary context is forbidden.

- CUSTOMER: only `actorUserId` is populated as the actor identity.
- PLATFORM: only `actorPlatformOperatorId` is populated as the actor identity.
- SYSTEM: `systemActorKey` is the required primary identity; `actorUserId` may additionally carry initiating-user context. `actorPlatformOperatorId` remains NULL.

This explicit SYSTEM exception preserves the earlier user decision that `actorUserId` is optional for SYSTEM events. Do not encode a simplistic “exactly one of all three identity columns is non-NULL” rule, because that would contradict this exception.

## 4. Enforcement strategy — hybrid

Use an AuditEvent-specific hybrid strategy:

1. **PostgreSQL CHECK constraints:** enforce actor-domain field combinations and all-or-none scope pairs that can be checked within one row.
2. **Foreign keys:** enforce referenced actor, Tenant and Organization existence and configured delete/update restrictions.
3. **AuditEvent-specific trigger:** enforce cross-table Organization-to-Tenant consistency and conditional User-to-Organization consistency when `actorUserId` is supplied.
4. **Backend validation and authorization:** derive actor and scope from authenticated server-side context; validate actor domain, resource scope and platform/customer permissions before inserting the event.

Do not introduce a generic trigger framework or RLS as a consequence of this decision. The trigger is specifically for AuditEvent invariants. Database triggers cannot replace backend authorization.

### PostgreSQL nullable-composite-FK caveat

The existing optional composite User relation uses `[actorUserId, organizationId]`. Under PostgreSQL's normal MATCH SIMPLE behavior, a composite FK with any NULL component does not prove the intended pair. Therefore, when `actorUserId` is present, explicitly validate the User-to-Organization pair in the approved trigger/backend rules. Inspect generated SQL before deciding whether a different FK match mode is viable.

## 5. Actor lifecycle and immutability

- Restrict hard deletion of User or PlatformOperator rows referenced by AuditEvent.
- Restrict updates that would invalidate or rewrite referenced actor identity keys.
- Use account deactivation/soft deletion rather than deleting referenced identities.
- AuditEvent records are append-only: normal application roles must not update or delete historical events. Database permissions/trigger enforcement and backend service policy must be reviewed together.
- Audit reads and exports remain authorized and themselves auditable.
- Store UTC timestamps and minimized/masked metadata. Never store passwords, access/refresh tokens, TOTP/recovery secrets, raw evidence or unnecessary sensitive payloads.

## 6. Existing schema impact

The reviewed schema already declares the relevant fields and relations:

- `actorDomain`
- `actorUserId`
- `actorPlatformOperatorId`
- `systemActorKey`
- `tenantId`
- `organizationId`
- User composite relation `[actorUserId, organizationId]`
- PlatformOperator, Tenant and Organization relations

No new model, actor field or tenant column is required by these decisions. This is a design interpretation of existing fields, not proof that the corresponding PostgreSQL constraints or triggers exist.

## 7. Required verification and release gates

All items below remain pending until implementation evidence is attached:

- Review exact CHECK expressions for each actor-domain/scope combination.
- Review User, PlatformOperator, Tenant and Organization FK delete/update actions.
- Implement and review AuditEvent-specific cross-table trigger logic.
- Implement backend server-derived actor/scope validation and platform role/scope authorization.
- Add positive and negative PostgreSQL tests for all three actor domains, global/scoped events, mismatched User/Organization/Tenant combinations, forbidden identity combinations, hard-delete attempts and append-only behavior.
- Coordinate the event envelope and audit-view contract with Member 04; coordinate tenant/actor enforcement with Member 01.
- Verify generated SQL and replay only against a separate disposable database such as `nuweraa_migration_test`.

**Migration safety:** Do not generate/apply the initial migration or execute candidate SQL against the existing `nuweraa` database. The initial migration remains blocked until the broader schema review and release gates pass.

## 8. Ownership hand-off

- **Member 01 / Team Lead:** actor identity integrity, tenant/organization consistency, database CHECK/FK/trigger proposal, backend scope derivation and cross-tenant negative tests.
- **Member 04:** shared AuditEvent envelope conventions, producer guidance, audit queries/views, append-only application behavior, audit-read/export authorization and event contract tests.
- **Joint review:** approve exact SQL and API/event contract before migration work. Feature owners continue emitting their own domain mutation facts; Member 04 does not become the owner of other members' domain events.

## 9. Decision status

The policy choices in this addendum are recorded from explicit user answers on 27 November 2026. This addendum does not claim formal supervisor approval, implementation completion, migration approval, successful PostgreSQL tests or release-gate closure.


## 10. Implementation update — 03 December 2026

A draft, AuditEvent-specific PostgreSQL enforcement fragment has been added at
`prisma/invariants/002_audit_event_integrity.sql` on the implementation branch.

It implements:
- a row trigger that locks and validates Organization → Tenant and, when present, actor User → Organization on AuditEvent INSERT and relevant UPDATE;
- parent-side guards against Organization.tenantId / User.organizationId changes that would invalidate existing AuditEvent rows;
- append-only row guards for UPDATE and DELETE and a statement guard for TRUNCATE.

The existing actor-domain CHECK in `001_row_local_checks.sql` remains authoritative and preserves the SYSTEM initiating-user exception. No schema field, model, generic trigger framework, RLS or denormalized tenant column is introduced.

**Status: CODE DRAFT — NOT VERIFIED.** The SQL has not yet been replayed on PostgreSQL; behavioral tests, concurrent reassignment tests, rollback tests, runtime-role privilege configuration and Member 04 API/event integration remain open. The runtime role must be separate from migration ownership and must not own the AuditEvent table or have trigger/DDL privileges. Do not infer append-only protection against table owners/superusers from triggers alone.
