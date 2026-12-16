# Member 02 Work Pack — Shared Authentication & Authorization, Data Domain & Customer Admin

**Execution model:** NUWERAA v1.7  
**Tracking:** [#26](https://github.com/Team-Smist/NUWERAA/issues/26), [#45](https://github.com/Team-Smist/NUWERAA/issues/45), [#50](https://github.com/Team-Smist/NUWERAA/issues/50)  
**Primary owner:** Member 02

## Phase A2 — shared Authentication & Authorization implementation owner

Member 02 owns the implementation, integration and tests for the shared Authentication & Authorization capability across both identity domains:

- Customer `User` authentication and separate platform `PlatformOperator` authentication.
- Login/logout, credential verification, password hashing/change and recovery.
- Invitation and activation integration.
- MFA enrollment, challenge, verification and recovery.
- Session/token issue, rotation, expiry, revocation and secure transport according to approved architecture.
- Authentication strategies/guards and shared authorization integration points.
- Server-derived actor context, tenant/scope resolution and Role + Scope + Permission enforcement.
- Default-deny behavior and positive/negative authorization tests.
- Authentication/authorization audit integration through the approved AuditEvent boundary.

### Required collaboration with Member 01

- Member 01 owns all schema/migration/database-definition changes.
- Member 02 specifies persistence requirements and submits database change requests; Member 01 reviews and implements approved changes.
- Agree exact actor types, import paths, claims/context, MFA/session persistence, permission identifiers, error semantics, audit contract and fixtures before dependent implementation.
- Use a reviewed isolated adapter for pure logic only; never claim it is production persistence or bypass the shared DB gate.

### Ownership conflict to resolve

Issue #45 currently describes Member 05 as the Platform AuthN/AuthZ implementer. Under v1.7, Member 02 is the shared customer + platform AuthN/AuthZ owner; Member 05 consumes the platform auth contract in Control Console. Member 01, Member 02 and Member 05 must reconcile #45 and document the agreed contract before implementing duplicate stacks.

### Authentication Handover Gate

- Customer and platform identity domains demonstrably separate.
- Real login/logout, credential lifecycle, MFA and session lifecycle.
- Trusted server-derived actor, tenant and effective scopes.
- Server-side Role + Scope + Permission with default deny.
- Positive/negative cross-tenant and out-of-scope tests.
- Audit integration and security tests.
- Browser verification of real flows.
- Handover documentation and accepted review.

## Existing domain accountability — data sources, semantic mapping, quality and support

Member 02 retains domain accountability for:

- Data-source configuration and lifecycle.
- CSV/Excel and approved connector contracts/runtime.
- Physical Field → Semantic Variable mapping.
- D-046 quality validation and OpenMetadata profiling adapter integration.
- Source access grants and activation request/approval workflow.
- SupportTicket and RecoveryCase workflow records; Member 01 retains identity verification/session security.

### Current PR/issue position

- PR #40 is OPEN / unmerged. It is deliberately narrowed to shared-domain contracts, RFC 4180 CSV parsing, validation, mapping, activation eligibility, redaction and fixtures. It does not deliver operational source runtime. The previous Changes Requested review remains recorded; fresh current-head review and CI evidence are required.
- Issue #50 is the database-backed runtime follow-up and is recorded Not Started / blocked by Member 01 security/persistence and Member 04 audit boundaries.
- Do not mark source TESTING/success without an actual connector execution.
- Only ACTIVE, fully validated sources and approved mappings may feed KPI processing.

### Phase B — Customer Admin interface (after both gates)

Build inside existing `apps/customer-web`:

- Admin organization-unit/team/user administration within assigned scopes.
- Invitation and access workflows through Member 02's shared auth capability.
- Data-source configuration, validation status, mapping and activation request workflows.
- Role-scoped operational configuration permitted by the approved Admin blueprint.
- Real API, persisted data, server authorization, tests and browser evidence.

Member 02 has a high combined workload (shared AuthN/AuthZ + data-source domain + Admin interface). Do not silently drop either domain. Track capacity risk and slice work into small increments; the project owner must explicitly approve any reassignment.

## Boundaries

Do not edit Prisma schema/migrations/invariant SQL/DB fixtures. Do not create a parallel auth, audit, secret store, Prisma client or migration stream. Do not trust client-supplied tenant/role/scope. Do not alter KPI truth or Tenant lifecycle.
