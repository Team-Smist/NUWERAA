# NUWERAA v1.7 Phase A1 — Database Handover Gate Evidence (`D-01`)

**Date:** `2026-12-08`  
**Branch:** `feat/phase-a-foundation-2026-12-08`  
**Sole Implementation Owner:** Member 01 (`agent-07-database-prisma-architect`)  
**Policy Governance:** `D-053` (Schema Refinement Envelope) & `D-054` (Forward-Only Disposable Migrations) *(historically recorded `2026-12-08` under Sponsor wording; active governance clarified `2026-12-16`: Project Owner = Team Leader = Member 01, no separate Project Sponsor)*  
**Gate Status:** **VERIFIED ON DISPOSABLE POSTGRESQL 18.7 (`nuweraa_migration_test` @ `127.0.0.1:54330`) — ZERO OPERATIONS ON PRESERVED `nuweraa`**

---

## 1. Canonical Schema Refinements (`prisma/schema.prisma` — `DB-CR-01..03` under `D-053`)

Canonical v1.5 ERD entity and enum cardinality is preserved identically (**81 models**, **29 enums**, `onDelete: Restrict` across 100% of relations, zero `Cascade` or `SetNull`):

1. **`DB-CR-01` (Organization-Scoped Customer Email Uniqueness):**
   - Added `@@unique([organizationId, email])` on `User` (`User_organizationId_email_key`), permitting identical email strings across distinct organizations while blocking duplicate emails within the same organization (`SQLSTATE 23505`).
2. **`DB-CR-02` (Cryptographic Token Hash Uniqueness):**
   - Added `@unique` on:
     - `CustomerInvitation.tokenHash` (`CustomerInvitation_tokenHash_key`)
     - `CustomerAuthSession.sessionTokenHash` (`CustomerAuthSession_sessionTokenHash_key`)
     - `PlatformInvitation.tokenHash` (`PlatformInvitation_tokenHash_key`)
     - `PlatformAuthSession.sessionTokenHash` (`PlatformAuthSession_sessionTokenHash_key`)
     - `RecoveryAction.actionTokenHash` (`RecoveryAction_actionTokenHash_key`)
3. **`DB-CR-03` (`DEMO_04` Initial Customer Super Admin Onboarding by Platform Operator):**
   - Made `CustomerInvitation.invitedByUserId` nullable (`String? @db.Uuid`) and added `invitedByPlatformOperatorId String? @db.Uuid` with `@relation("CustomerInvitation_invitedByOperatorId", fields: [invitedByPlatformOperatorId], references: [id], onDelete: Restrict)`, reverse relation `customerInvitationByInvitedByOperatorId` on `PlatformOperator`, and `@@index([invitedByPlatformOperatorId])`.
   - Paired with row-local constraint `ck_customer_invitation_inviter_xor` ensuring exact inviter XOR (`num_nonnulls("invitedByUserId", "invitedByPlatformOperatorId") = 1`) and restricting platform-issued customer invitations exclusively to `intendedRole = 'SUPER_ADMIN'`.

---

## 2. Canonical PostgreSQL Invariant Fragments (`prisma/invariants/001..003`) & Disposition of `manual-invariants.candidate.sql`

`prisma/manual-invariants.candidate.sql` remains quarantined as a non-executable candidate reference and was **never** executed wholesale. Only reviewed, table-specific, ERD-preserving invariants were promoted into `prisma/invariants/` and integrated into the ordered Prisma migration stream:

### A. `prisma/invariants/001_row_local_checks.sql` (16 Row-Local `CHECK` Constraints)
- `DataSourceAccessGrant.ck_data_source_access_grant_exactly_one_scope`
- `KPIAssignment.ck_kpi_assignment_target_shape`
- `Comment.ck_comment_exactly_one_parent`
- `Evidence.ck_evidence_exactly_one_parent`
- `Notification.ck_notification_exactly_one_recipient`
- `SupportTicketMessage.ck_support_message_exactly_one_author`
- `AlertEscalation.ck_alert_escalation_exactly_one_route`
- `CustomerInvitation.ck_customer_invitation_inviter_xor` (`DB-CR-03` / `DEMO_04`)
- `RecoveryCase.ck_recovery_case_target_xor` (`num_nonnulls("targetUserId", "targetPlatformOperatorId") = 1`)
- `PlatformRoleAssignmentScope.ck_platform_role_scope_tenant_shape`
- `AdminCoverageAssignment.ck_admin_coverage_distinct_role_assignments`
- `AdminCoverageAssignment.ck_admin_coverage_valid_interval`
- `PaymentGracePeriod.ck_payment_grace_period_valid_interval`
- `KPIObservation.ck_kpi_observation_valid_period`
- `KPIStatus.ck_kpi_status_valid_period`
- `AuditEvent.ck_audit_event_actor_domain` (`SEC-MAIN-03`: `SYSTEM` permits global `(tenantId IS NULL AND organizationId IS NULL AND actorUserId IS NULL)` OR tenant-scoped `(tenantId IS NOT NULL AND organizationId IS NOT NULL)` with optional `actorUserId`)

### B. `prisma/invariants/002_audit_event_integrity.sql` (5 `AuditEvent` Integrity & Append-Only Triggers — `v1.6.1` + PR `#69`)
- `AuditEvent.trg_audit_event_validate_scope`: permits global `NULL`/`NULL` `PLATFORM` and `SYSTEM` events (rejecting non-null `actorUserId` on global events with `23514`), and locks `Organization` (`FOR UPDATE`) then optional `User` (`FOR UPDATE`) in deterministic order to serialize concurrent ownership mutations.
- `Organization.trg_audit_event_protect_organization_tenant` & `User.trg_audit_event_protect_user_organization`: block parent reassignment when referenced by historical `AuditEvent` rows (`23514`).
- `AuditEvent.trg_audit_event_append_only_row` & `AuditEvent.trg_audit_event_append_only_truncate`: reject `UPDATE`, `DELETE`, and `TRUNCATE` with `SQLSTATE 55000`.

### C. `prisma/invariants/003_ownership_chain_integrity.sql` (8 Cross-Parent Ownership Triggers — `NWR-OWN-DEC-002`)
- `SupportTicket.trg_support_ticket_validate_creator_tenant` (`User.organizationId -> Organization.tenantId == SupportTicket.tenantId`)
- `RecoveryCase.trg_recovery_case_validate_tenant_bridge` (`targetUserId` and `approvedByCustomerSuperAdminUserId` tenant bridge to `SupportTicket.tenantId`)
- `RoleAssignmentScope.trg_role_assignment_scope_validate_org`
- `CustomerInvitationScope.trg_customer_invitation_scope_validate_org`
- `AdminCoverageAssignment.trg_admin_coverage_assignment_validate_org`
- `TeamLeaderAssignment.trg_team_leader_assignment_validate_org`
- `TeamMembership.trg_team_membership_validate_org`
- `TransferRequest.trg_transfer_request_validate_org`

---

## 3. Single Ordered Forward-Only Migration Stream (`D-054`)

- Preserved merged `origin/main` initial migration `prisma/migrations/202612030001_init/migration.sql` byte-for-byte immutable (verified by SHA-256 in `scripts/verify-migration-policy.mjs`).
- Added single forward-only migration `prisma/migrations/202612080001_phase_a1_handover_gate/migration.sql` + `prisma/migrations/migration_lock.toml` applying `DB-CR-01..03` DDL and invariant fragments `001..003`.
- Policy verification result:
  ```text
  Migration & Schema Policy Verification PASSED (81 models, 29 enums, 5 SQL files verified).
  ```

---

## 4. Canonical `PrismaService` Upgrade (`apps/api/src/prisma/prisma.service.ts`)

- Exposes typed delegates for all **81** canonical models across M01–M05 (80 mutable `PrismaModelDelegate` properties + 1 append-only `auditEvent: PrismaAppendOnlyDelegate`).
- Enforces append-only `auditEvent` both on `PrismaService.auditEvent` and inside `PrismaService.$transaction(async (tx) => ...)` (`update`, `updateMany`, `upsert`, `delete`, `deleteMany` omitted from `PrismaAppendOnlyDelegate` and throw at runtime).
- Implements PR `#71` non-fatal degraded startup in `onModuleInit()` with greedy credential redaction (`/:\/\/.*@/g`, safely redacting passwords containing `@` or spaces) and readiness probing via tagged `` this.client.$queryRaw`SELECT 1` `` (`isDatabaseReady()`).
- API Jest unit suite result (`npm run test --workspace @nuweraa/api`):
  ```text
  PASS src/prisma/prisma.service.spec.ts
  PASS src/kpi/kpi-evaluation-lifecycle.spec.ts
  PASS src/kpi/kpi-engine.service.spec.ts
  Test Suites: 3 passed, 3 total
  Tests:       58 passed, 58 total
  ```

---

## 5. Observed Disposable PostgreSQL 18.7 Replay & Behavioral / Concurrency Evidence

**Command Executed:**
```powershell
node scripts/disposable-db-runner.mjs
```

**Observed Output:**
```text
[disposable-db] Validated disposable target: host=127.0.0.1 port=54330 database=nuweraa_migration_test
[disposable-db] Starting ephemeral PostgreSQL 18 on 127.0.0.1:54330...
waiting for server to start.... done
server started
[disposable-db] Server identity: port=54330 role=postgres maintenance_db=postgres version="PostgreSQL 18.7 on x86_64-windows, compiled by msvc-19.44.35229, 64-bit"
[disposable-db] Fresh disposable database "nuweraa_migration_test" created.
[disposable-db] Verified active connection current_database()="nuweraa_migration_test" on port 54330.

[disposable-db] >>> Replay ordered Prisma migrations (prisma migrate deploy --config prisma7.config.ts)
Loaded Prisma config from prisma7.config.ts.

Prisma schema loaded from prisma\schema.prisma.
Datasource "db": PostgreSQL database "nuweraa_migration_test", schema "public" at "127.0.0.1:54330"

2 migrations found in prisma/migrations

Applying migration `202612030001_init`
Applying migration `202612080001_phase_a1_handover_gate`

All migrations have been successfully applied.

[disposable-db] >>> Verify zero Prisma schema drift (prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code)
Loaded Prisma config from prisma7.config.ts.

No difference detected.

[disposable-db] Applied _prisma_migrations: [{"migration_name":"202612030001_init","completed":true,"applied_steps_count":1},{"migration_name":"202612080001_phase_a1_handover_gate","completed":true,"applied_steps_count":1}]
[disposable-db] Deployed catalog counts: {"table_count":81,"enum_count":29,"check_count":16,"trigger_count":13}

[disposable-db] >>> Execute disposable PostgreSQL test suite (5 files)
✔ AuditEvent actor scope (including SEC-MAIN-03 tenant-scoped non-user SYSTEM) and append-only behavior (169.0093ms)
✔ AuditEvent ownership locks serialize concurrent reassignment across 4 PostgreSQL sessions (467.0407ms)
✔ AuditEvent and cross-parent ownership triggers are installed on disposable PostgreSQL (156.1885ms)
✔ canonical 81 models, 29 enums, and 16 row-local CHECK constraints are installed on disposable PostgreSQL (152.2494ms)
✔ Two-tenant positive workflows and negative cross-tenant / uniqueness / ownership-chain enforcement (349.8772ms)
ℹ tests 5
ℹ suites 0
ℹ pass 5
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 786.7321

[disposable-db] SUCCESS: Migration replay, zero-drift check, and all 5 database test suites PASSED on disposable "nuweraa_migration_test".
[disposable-db] Stopping ephemeral PostgreSQL 18 cluster...
waiting for server to shut down.... done
server stopped
```

---

## 6. Post-Phase A1 Updates & Live Handover Status (`2026-12-17`)

- **Base `main` SHA:** `3c3aa77c3cb6a4b58895e4b1dbbe686ddb661574` (`81` models, `29` enums, `181` `onDelete: Restrict`, `0` `Cascade`, `0` `SetNull`, `2` ordered forward-only migrations).
- **Verified Merged Foundation & Governance PRs:**
  - **PR #83** (`dd3ba69`, merged `2026-12-13`) — Ring-0 multi-agent attestation verification bound to immutable PR head (`--tree-ref`).
  - **PR #92** (`86bebe0`, merged `2026-12-16`) & **PR #95** (`7f9c5ef`, merged `2026-12-16`) — Official role mapping (`Member 01 = Team Leader = Project Owner`, no separate Sponsor) and `D-059` Human-Owner Ring-0 authorization.
  - **PR #84** (`0705991`, merged `2026-12-16`, Member 02) — Dedicated `disposable-postgres-auth-integration` CI job, fail-closed `auth.disposable-db.spec.ts` CI gating, and `tests/database/audit-event-concurrency.test.mjs` Node 24 unhandled-rejection fix.
  - **PR #80** (`6cf2a58`, merged `2026-12-16`, Member 01) — `TenancyModule` foundation and tests (`CI` green).
  - **PR #94** (`efe6be8`, merged `2026-12-16`, Member 01) — PostgreSQL 18 standardization (`docker-compose.yml` + `LOCAL_POSTGRESQL_SETUP.md`).
  - **PR #81** (`aa79b76`, merged `2026-12-16`, Member 01) — Shared `D-051` Retail & Supermarket disposable DB fixture (`D-040` `PlanVersion.priceAmount = NULL`, `featureLimits = '{}'`, `usageLimits = '{}'`, `trialDays = 7`); `node scripts/disposable-db-runner.mjs` passed **6 files / 8/8 tests (0 fail, 0 skip)** on PostgreSQL 18.7 (`nuweraa_migration_test`).
- **Remaining Open Member 01 UI PRs (Not Yet Merged):**
  - **PR #88** (`35691a3`): Customer Super Admin `CustomerInvitationsPanel` wired to Member 02's customer invitations API.
  - **PR #90** (`2df859f`): `CustomerInvitationsPanel` SSR component & RBAC tests (stacked on PR #88).
  - **PR #82** (`961596c`): Customer Super Admin `OrganizationGovernancePanel` hardened with cross-tab/org-switch binding guards.
  - *(Superseded PRs closed: `#69`, `#74`, `#51`; Draft `#93` superseded by merged PR #94.)*
- **Remaining Gate Closure Steps (Phase 2 `database-foundation`):**
  1. Do **not** promote or edit `docs/project-control/RELEASE_GATE_EVIDENCE.json` inside PR #89; Phase 2 (`database-foundation`) and the Authentication Handover Gate (`Member 02`) remain pending formal acceptance.
  2. After authorized human/reviewer sign-off for Phase 2, open a dedicated promotion PR on `docs/project-control/RELEASE_GATE_EVIDENCE.json` that **preserves** the existing `{ "type": "issue", "number": 25 }` entry, **adds** a valid merged pull request number (e.g., `#80` / `#81` / `#94`) and a successful completed `CI` workflow run ID (e.g., `49884670833`) to `gates[database-foundation].evidence` (`scripts/verify-handover-gate.mjs:45-50`), and only then updates `status` from `OPEN` to `VERIFIED`.
  3. Update & merge **PR #88 → PR #90** and **PR #82** for Customer Super Admin UIs, while Member 02 completes Authentication Handover Gate acceptance.
  4. Preserved `nuweraa` database remains completely untouched.
