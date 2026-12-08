---
trigger: glob
globs: "**/apps/**, **/packages/**, **/tests/**"
description: Identity separation, Member 02 shared AuthN/AuthZ ownership (v1.7), Role+Scope+Permission, tenant isolation, D-033 masking, and AI/billing security rules.
---
# Identity, Tenancy & Application Security Rules

## Identity Domain Separation & v1.7 Shared AuthN/AuthZ Ownership
- Customer identity (`User`: `SUPER_ADMIN`, `ADMIN`, `TEAM_LEADER`, `MEMBER`) and platform operator identity (`PlatformOperator`: `PLATFORM_SUPER_ADMIN`, `SUPPORT_AGENT`, `OPERATIONS_AGENT`) are strictly separate domains. Customer `SUPER_ADMIN` is never `PLATFORM_SUPER_ADMIN`.
- Per v1.7 (`05_MEMBER_WORK_PACKS/MEMBER_02_WORK_PACK.md`), **Member 02 (`agent-08`) owns the shared Authentication & Authorization implementation** for both identity domains (credentials, 24h token-hash single-use invitations, mandatory TOTP MFA, session lifecycle, 30-min single-use recovery per D-037, server-derived actor/tenant/scope context, and Role + Scope + Permission guards). Member 01 owns DB definitions and Tenant/Organization domain services; Member 05 consumes the platform auth contract in Control Console without building a duplicate auth stack.
- Authentication Handover Gate must pass before protected Phase B role interfaces enter full delivery.

## Default-Deny Authorization & Server-Derived Tenant Context
- Enforce **Role + Scope + Permission** (`VIEW`, `CREATE`, `UPDATE`, `DELETE`, `EXPORT`, `ASSIGN`, `APPROVE`, `ADMINISTER`) at API and query layers. Missing explicit permission denies; UI hiding is never security.
- **NEVER** trust client-supplied `tenantId`, `organizationId`, `role`, `permissionCodes`, or `scope`. Resolve `ResolvedCustomerActorContext` / `ResolvedPlatformActorContext` strictly on the backend.
- Customer scopes follow D-043: `RoleAssignment` + `RoleAssignmentScope` (with descendant inheritance for `ADMIN`), `TeamLeaderAssignment` (1 active Team), and `TeamMembership` (1 primary active Team). No generic `ScopeAssignment` model.

## Tenant Lifecycle, D-033 Masking, Billing, Audit & AI
- Tenant lifecycle (`PENDING → PROVISIONING → ACTIVE → SUSPENDED → DEACTIVATED` terminal) is separate from Organization lifecycle and Subscription state (`D-042`). `PENDING`/`PROVISIONING`/`DEACTIVATED` block normal access; `SUSPENDED` & 7-day grace enforce D-033 read-only KPI views, personal/financial field masking, and API/job/export/AI blocks.
- PayHere webhooks require server-side signature verification and idempotency (`D-038`/`D-039`); `AuditEvent` is append-only and masked (`D-044`/`v1.6.1`); AI calls (`D-049`) authorize before calling OpenAI and remain strictly advisory (never `eval()`).
