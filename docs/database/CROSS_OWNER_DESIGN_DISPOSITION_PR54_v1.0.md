# NUWERAA — PR #54 Cross-Owner Design Disposition v1.0

**Decision date:** 02 December 2026  
**Status:** APPROVED — PROJECT DESIGN BASELINE ONLY  
**Authority:** Explicit project-owner instruction in the NUWERAA Engineering Copilot session, applied within the approved Version 1.2 architecture and existing canonical model.  
**Scope:** Documentation/design decisions for Member 01 ownership integrity, Member 04 AuditEvent integration, Member 05 PlatformOperator RecoveryCase integration, and the Member 02 SupportTicket boundary.  
**Not approved:** Prisma/schema edits, SQL, generated DDL, migrations, database enforcement, runtime implementation, production readiness or destructive database operations.

## 1. Decision summary

| Area | Project design decision | Implementation owner |
|---|---|---|
| Member 01 ownership edges | APPROVED — 24 assigned OWN rows and separate composite/AdminCoverage/shared gates retain the revised invariant-based design | Member 01 |
| AuditEvent | APPROVED — preserve v1.6.1 actor matrix and adopt producer, append-only and read/export requirements below | Member 04 shared envelope/views; each feature owner emits own domain events; Member 01 actor/tenant integrity |
| PlatformOperator recovery | APPROVED — adopt logical recovery action keys, least-privilege permission mapping and separation-of-duties policy below | Member 05 enforcement; Member 01 owns PlatformOperator identity records/provisioning |
| SupportTicket creator/tenant | APPROVED — adopt User → Organization → Tenant integrity and transactional enforcement below | Member 01 identity/tenant invariant; Member 02 SupportTicket workflow/API |

This is a project-level design disposition. It does not state that Member 02, Member 04 or Member 05 submitted formal GitHub APPROVE reviews. Their implementation ownership boundaries remain unchanged.

## 2. Member 04 — AuditEvent design decision

The user-confirmed `AUDITEVENT_ACTOR_SCOPE_DECISIONS_v1.6.1.md` remains authoritative and is not modified:

- CUSTOMER: `actorUserId`, `organizationId` and `tenantId` required; User → Organization → Tenant must match.
- PLATFORM: `actorPlatformOperatorId` required; global event has NULL tenant/organization; tenant-specific event has both and Organization belongs to Tenant. Platform authorization scope remains distinct from affected-resource scope.
- SYSTEM: `systemActorKey` required; optional `actorUserId` is initiating customer-user context only and requires matching tenant/organization. Global SYSTEM event has no initiating User or tenant/organization.
- PlatformOperator is never stored in customer `actorUserId`.

Approved producer and handling requirements:

1. Each feature owner emits events for its own domain mutations using the canonical D-044 envelope; Member 04 owns shared conventions, producer guidance, queries and views, not every domain producer.
2. Actor identity and affected-resource scope are derived from trusted server-side context. Caller-supplied actor, tenant, organization, role, scope or permission values are never authority.
3. SYSTEM producers use stable `systemActorKey` and preserve initiating-user context where applicable.
4. Metadata is minimized/masked. No passwords, tokens, MFA/TOTP secrets, recovery codes, raw evidence or unnecessary sensitive payloads.
5. Normal application roles cannot UPDATE or DELETE historical AuditEvent rows. Enforce append-only through reviewed DB privileges/controls and service policy; corrections are new events.
6. Audit read and export are independently authorized with server-derived context, Role + Scope + Permission, default deny, tenant/organization isolation, explicit EXPORT authorization and auditable read/export activity.

## 3. Member 05 — PlatformOperator recovery design decision

### 3.1 Ownership

- Member 01 owns PlatformOperator identity records, lifecycle and provisioning/bootstrap.
- Member 05 owns platform authentication, MFA/session enforcement, runtime platform authorization and recovery execution, consuming Member 01-owned identity records.
- No duplicate PlatformOperator identity store or ownership transfer is permitted.

### 3.2 Logical action permissions

Adopt these exact logical policy action keys:

- `PLATFORM_OPERATOR_RECOVERY:VERIFY`
- `PLATFORM_OPERATOR_RECOVERY:APPROVE`
- `PLATFORM_OPERATOR_RECOVERY:COMPLETE`

They are authorization-policy action identifiers, **not new Prisma `PermissionCode` enum values** and do not authorize a schema change.

| Logical action | Existing generic permission | Required resource/scope |
|---|---|---|
| VERIFY | `PermissionCode.UPDATE` | `PLATFORM_OPERATOR_RECOVERY`, PLATFORM scope |
| APPROVE | `PermissionCode.APPROVE` | `PLATFORM_OPERATOR_RECOVERY`, PLATFORM scope |
| COMPLETE | `PermissionCode.UPDATE` | `PLATFORM_OPERATOR_RECOVERY`, PLATFORM scope |

The authorization evaluator must distinguish the logical action key and resource so generic UPDATE does not grant unrelated platform updates. APPROVE must not be substituted by UPDATE. Do not grant broad ADMINISTER as a shortcut. If the current persisted authorization model cannot represent this resource/action tuple safely, deny by default and submit a separately reviewed contract change; do not add enum values or schema fields implicitly.

### 3.3 Approved recovery flow and separation of duties

| Stage | Allowed actor | Decision |
|---|---|---|
| Initiate/intake | Target PlatformOperator; Support Agent may coordinate case intake/triage/assignment | Support Agent cannot verify, approve, complete, change MFA/credentials, revoke sessions or access secrets |
| Verify | Member 05 recovery service; human verifier must be a separately authenticated eligible PlatformOperator with VERIFY action | Target cannot verify own recovery |
| Approve | Eligible Platform Super Admin with APPROVE action | Target cannot approve own recovery; approver must differ from verifier |
| Complete | Member 05 recovery service with COMPLETE action | Re-check target, verifier, approver, assignment, scope, session and MFA immediately before execution |

The target, verifier and approver must be three distinct PlatformOperator identities. This is a separation-of-duties control, not a requirement for a second approver beyond the single authorized Platform Super Admin approval. If the organization cannot supply eligible independent actors, the workflow fails closed and escalates through platform governance; no Support Agent/Operations Agent bypass is permitted.

All transitions require trusted server-resolved PlatformOperator context, active/effective assignment, PLATFORM scope, valid non-revoked platform session and required MFA/step-up. Re-evaluate authorization at each transition and immediately before execution. Keep customer User/SupportTicket tenant validation independent from platform authorization. Recovery action remains single-use, audited and expires after 30 minutes under D-037. Do not log secrets or raw proofing evidence.

## 4. Member 02 — SupportTicket creator/tenant bridge

Approved invariant:

`SupportTicket.tenantId = Organization.tenantId`, where `Organization.id = User.organizationId` for `SupportTicket.createdByUserId`.

1. Resolve tenant only through trusted creator User → Organization → Tenant. Never compare Tenant UUID directly to Organization UUID.
2. Validate creator, Organization and ticket Tenant transactionally on create and every update.
3. Ticket tenant is immutable through ordinary update APIs. Any exceptional tenant transfer requires a separately authorized, explicit, audited workflow and is not an ordinary ticket edit.
4. Creator reassignment within the same tenant is allowed only through an authorized, audited operation and must revalidate the complete ownership path.
5. Read/update/export authorization derives ticket tenant from server-side context; reject cross-tenant IDs and caller-supplied tenant authority.
6. Member 01 owns the identity/tenant integrity invariant; Member 02 retains SupportTicket workflow and API implementation ownership.

Required tests: same-tenant create/read/update; foreign-tenant creator on create/update; attempted ticket tenant mutation; authorized same-tenant creator reassignment; unauthorized reassignment; cross-tenant read/update denial; transaction rollback/no partial write.

## 5. Review and approval interpretation

This document records project-level design decisions made under explicit project-owner instruction. It does not fabricate or backdate individual member approvals and does not replace GitHub formal review records. The latest recorded Member 04 and Member 05 reviews remain historically visible as APPROVED WITH CHANGES; the project-level disposition resolves the design choices for planning and subsequent implementation. Each domain owner retains responsibility for implementing the approved contract and producing tests/evidence.

## 6. Non-negotiable implementation gates

- No schema or SQL change is authorized by this document.
- No Prisma enum or model additions are implied by the logical action keys.
- Exact evaluator support for resource/action tuples must be demonstrated before enabling recovery permissions; otherwise deny.
- Review generated SQL and enforcement strategy before migration generation.
- Migration replay and integration tests use a disposable PostgreSQL database.
- Existing `nuweraa` database remains untouched.
- Require API/service authorization tests, negative cross-tenant tests, audit tests, concurrency/atomicity tests and CI evidence before marking VERIFIED.
- This document does not claim implementation, runtime verification, browser verification or production readiness.
