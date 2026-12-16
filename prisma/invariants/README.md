# Database Invariant Fragments (`001`–`003`)

## Canonical Migration Integration (`D-053` & `D-054`)

These three reviewed SQL invariant fragments are appended into the single ordered initial Prisma migration (`prisma/migrations/202612080001_init/migration.sql`) and replayed/verified exclusively against a disposable PostgreSQL database (`nuweraa_migration_test` via `node scripts/disposable-db-runner.mjs`).

1. **`001_row_local_checks.sql`** — 16 row-local `CHECK` constraints:
   - Single-scope / parent / recipient / author / route XOR checks (`DataSourceAccessGrant`, `Comment`, `Evidence`, `Notification`, `SupportTicketMessage`, `AlertEscalation`);
   - `CustomerInvitation` inviter XOR (`ck_customer_invitation_inviter_xor`: `invitedByUserId` XOR `invitedByPlatformOperatorId`, restricting `invitedByPlatformOperatorId` to `intendedRole = 'SUPER_ADMIN'` for `DEMO_04`);
   - `RecoveryCase` target identity XOR (`ck_recovery_case_target_xor`: `targetUserId` XOR `targetPlatformOperatorId`);
   - `KPIAssignment` discriminator target shape (`ck_kpi_assignment_target_shape`);
   - `PlatformRoleAssignmentScope` scope-to-tenant shape (`ck_platform_role_scope_tenant_shape`);
   - Distinct role assignments and valid temporal intervals (`AdminCoverageAssignment`, `PaymentGracePeriod`, `KPIObservation`, `KPIStatus`);
   - `AuditEvent` actor-domain shape (`ck_audit_event_actor_domain`, including `SEC-MAIN-03` allowing global `SYSTEM`, tenant-scoped non-user `SYSTEM`, and tenant-scoped user-initiated `SYSTEM`).

2. **`002_audit_event_integrity.sql`** — `AuditEvent` cross-row scope & immutability triggers (`v1.6.1` + PR `#69`):
   - `trg_audit_event_validate_scope` (`FOR UPDATE` serialized lock ordering: `Organization` then optional `User`; permits global `NULL`/`NULL` `PLATFORM` and `SYSTEM` events);
   - `trg_audit_event_protect_organization_tenant` and `trg_audit_event_protect_user_organization` (blocks parent ownership reassignment that would invalidate historical `AuditEvent` rows);
   - `trg_audit_event_append_only_row` and `trg_audit_event_append_only_truncate` (blocks `UPDATE`, `DELETE`, and `TRUNCATE` with SQLSTATE `55000`).

3. **`003_ownership_chain_integrity.sql`** — Narrow table-specific cross-parent ownership triggers (`NWR-OWN-DEC-002`):
   - `trg_support_ticket_validate_creator_tenant` (`User.organizationId -> Organization.tenantId == SupportTicket.tenantId`);
   - `trg_recovery_case_validate_tenant_bridge` (`targetUserId` and `approvedByCustomerSuperAdminUserId` tenant match with `SupportTicket.tenantId`);
   - `trg_role_assignment_scope_validate_org` (`RoleAssignment.userId -> User.organizationId == OrganizationUnit.organizationId`);
   - `trg_customer_invitation_scope_validate_org` (`CustomerInvitation.organizationId == OrganizationUnit.organizationId`);
   - `trg_admin_coverage_assignment_validate_org` (absent & covering `RoleAssignment` user organizations match `organizationId`);
   - `trg_team_leader_assignment_validate_org` (`Team.organizationId` matches `teamLeaderUserId` and optional `assignedByUserId`);
   - `trg_team_membership_validate_org` (`Team.organizationId` matches `memberUserId` and optional `createdByUserId`);
   - `trg_transfer_request_validate_org` (`destinationTeamId` organization matches `memberUserId`, `requesterUserId`, and optional `sourceTeamId` / `decidedByUserId`).
