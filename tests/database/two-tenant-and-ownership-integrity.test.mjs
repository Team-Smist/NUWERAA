import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";

const databaseUrl = process.env.NUWERAA_TEST_DATABASE_URL;
const ALLOWED_DB_NAME_RX = /^(nuweraa_migration_test|nuweraa_[a-z0-9_]+_test)$/i;

function assertDisposableDatabase(connectionString) {
  const parsed = new URL(connectionString);
  assert.ok(["postgres:", "postgresql:"].includes(parsed.protocol));
  const host = decodeURIComponent(parsed.hostname).toLowerCase();
  assert.ok(host === "127.0.0.1" || host === "localhost");
  const name = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  assert.ok(name, "An explicit disposable database name is required");
  assert.notEqual(name.toLowerCase(), "nuweraa");
  assert.match(name, ALLOWED_DB_NAME_RX);
  return name;
}

test("Two-tenant positive workflows and negative cross-tenant / uniqueness / ownership-chain enforcement", {
  skip: !databaseUrl ? "Set NUWERAA_TEST_DATABASE_URL to a disposable PostgreSQL database" : false,
}, async () => {
  const expectedDatabaseName = assertDisposableDatabase(databaseUrl);
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();

  const suffix = randomUUID().slice(0, 8);
  const ids = {
    tenantA: randomUUID(),
    tenantB: randomUUID(),
    orgA: randomUUID(),
    orgB: randomUUID(),
    ouA: randomUUID(),
    ouB: randomUUID(),
    teamA: randomUUID(),
    teamB: randomUUID(),
    userA1: randomUUID(),
    userA2: randomUUID(),
    userB1: randomUUID(),
    roleAssignA1: randomUUID(),
    roleAssignA2: randomUUID(),
    roleAssignB1: randomUUID(),
    operator: randomUUID(),
    inviteAPlatform: randomUUID(),
    inviteACustomer: randomUUID(),
    platformInvite: randomUUID(),
    ticketA: randomUUID(),
    recoveryCaseA: randomUUID(),
  };

  let savepointNo = 0;
  async function expectRejected(sql, params, expectedCode, description) {
    const sp = `sp_two_tenant_${++savepointNo}`;
    await client.query(`SAVEPOINT ${sp}`);
    await assert.rejects(
      client.query(sql, params),
      (err) => {
        assert.equal(
          err.code,
          expectedCode,
          `${description} (expected SQLSTATE ${expectedCode}, got ${err.code}: ${err.message})`,
        );
        return true;
      },
      description,
    );
    await client.query(`ROLLBACK TO SAVEPOINT ${sp}`);
    await client.query(`RELEASE SAVEPOINT ${sp}`);
  }

  try {
    const db = await client.query("SELECT current_database() AS name");
    assert.equal(db.rows[0].name, expectedDatabaseName);
    await client.query("BEGIN");

    // 1. Seed 2 isolated tenants, organizations, OUs, teams, users, role assignments & platform operator
    await client.query(
      `INSERT INTO public."Tenant" ("id", "tenantCode", "contactEmail", "lifecycleState", "createdAt")
       VALUES ($1, $2, $3, 'ACTIVE', NOW()),
              ($4, $5, $6, 'ACTIVE', NOW())`,
      [
        ids.tenantA,
        `TENANT-A-${suffix}`,
        `contact-a-${suffix}@example.invalid`,
        ids.tenantB,
        `TENANT-B-${suffix}`,
        `contact-b-${suffix}@example.invalid`,
      ],
    );

    await client.query(
      `INSERT INTO public."Organization" ("id", "tenantId", "name", "timezone", "status", "createdAt")
       VALUES ($1, $2, 'Org A', 'Asia/Colombo', 'ACTIVE', NOW()),
              ($3, $4, 'Org B', 'Asia/Colombo', 'ACTIVE', NOW())`,
      [ids.orgA, ids.tenantA, ids.orgB, ids.tenantB],
    );

    await client.query(
      `INSERT INTO public."OrganizationUnit" ("id", "organizationId", "name", "unitType", "status", "createdAt")
       VALUES ($1, $2, 'Retail Division A', 'DIVISION', 'ACTIVE', NOW()),
              ($3, $4, 'Logistics Division B', 'DIVISION', 'ACTIVE', NOW())`,
      [ids.ouA, ids.orgA, ids.ouB, ids.orgB],
    );

    await client.query(
      `INSERT INTO public."Team" ("id", "organizationId", "organizationUnitId", "name", "status", "createdAt")
       VALUES ($1, $2, $3, 'Store Ops Team A', 'ACTIVE', NOW()),
              ($4, $5, $6, 'Fleet Ops Team B', 'ACTIVE', NOW())`,
      [ids.teamA, ids.orgA, ids.ouA, ids.teamB, ids.orgB, ids.ouB],
    );

    // DB-CR-01 positive: same email across DIFFERENT organizations is allowed
    const sharedEmail = `shared-admin-${suffix}@example.invalid`;
    await client.query(
      `INSERT INTO public."User"
        ("id", "organizationId", "displayName", "email", "passwordHash", "accountStatus", "mfaStatus", "createdAt")
       VALUES ($1, $2, 'Alice Org A', $3, 'hash', 'ACTIVE', 'ENABLED', NOW()),
              ($4, $2, 'Bob Org A', $5, 'hash', 'ACTIVE', 'ENABLED', NOW()),
              ($6, $7, 'Alice Org B', $3, 'hash', 'ACTIVE', 'ENABLED', NOW())`,
      [
        ids.userA1,
        ids.orgA,
        sharedEmail,
        ids.userA2,
        `bob-a-${suffix}@example.invalid`,
        ids.userB1,
        ids.orgB,
      ],
    );

    // DB-CR-01 negative: duplicate [organizationId, email] within SAME organization fails with 23505
    await expectRejected(
      `INSERT INTO public."User"
        ("id", "organizationId", "displayName", "email", "passwordHash", "accountStatus", "mfaStatus", "createdAt")
       VALUES ($1, $2, 'Duplicate Alice Org A', $3, 'hash', 'ACTIVE', 'ENABLED', NOW())`,
      [randomUUID(), ids.orgA, sharedEmail],
      "23505",
      "Duplicate [organizationId, email] in same organization must be rejected",
    );

    await client.query(
      `INSERT INTO public."PlatformOperator"
        ("id", "displayName", "email", "passwordHash", "accountStatus", "mfaStatus", "createdAt")
       VALUES ($1, 'Platform Super Admin', $2, 'hash', 'ACTIVE', 'ENABLED', NOW())`,
      [ids.operator, `psa-${suffix}@nuweraa.invalid`],
    );

    await client.query(
      `INSERT INTO public."RoleAssignment"
        ("id", "userId", "role", "status", "effectiveFrom")
       VALUES ($1, $2, 'ADMIN', 'ACTIVE', NOW()),
              ($3, $4, 'ADMIN', 'ACTIVE', NOW()),
              ($5, $6, 'ADMIN', 'ACTIVE', NOW())`,
      [
        ids.roleAssignA1,
        ids.userA1,
        ids.roleAssignA2,
        ids.userA2,
        ids.roleAssignB1,
        ids.userB1,
      ],
    );

    // 2. DB-CR-03 & ck_customer_invitation_inviter_xor (DEMO_04 initial Super Admin onboarding)
    await client.query(
      `INSERT INTO public."CustomerInvitation"
        ("id", "organizationId", "invitedByUserId", "invitedByPlatformOperatorId",
         "inviteeEmail", "intendedRole", "tokenHash", "expiresAt", "status")
       VALUES ($1, $2, NULL, $3, $4, 'SUPER_ADMIN', $5, NOW() + INTERVAL '7 days', 'PENDING'),
              ($6, $2, $7, NULL, $8, 'MEMBER', $9, NOW() + INTERVAL '7 days', 'PENDING')`,
      [
        ids.inviteAPlatform,
        ids.orgA,
        ids.operator,
        `sa-${suffix}@example.invalid`,
        `cust-inv-token-psa-${suffix}`,
        ids.inviteACustomer,
        ids.userA1,
        `member-${suffix}@example.invalid`,
        `cust-inv-token-usr-${suffix}`,
      ],
    );

    // PlatformOperator inviting non-SUPER_ADMIN must be rejected by ck_customer_invitation_inviter_xor
    await expectRejected(
      `INSERT INTO public."CustomerInvitation"
        ("id", "organizationId", "invitedByUserId", "invitedByPlatformOperatorId",
         "inviteeEmail", "intendedRole", "tokenHash", "expiresAt", "status")
       VALUES ($1, $2, NULL, $3, $4, 'ADMIN', $5, NOW() + INTERVAL '7 days', 'PENDING')`,
      [
        randomUUID(),
        ids.orgA,
        ids.operator,
        `illegal-admin-${suffix}@example.invalid`,
        `cust-inv-illegal-${suffix}`,
      ],
      "23514",
      "PlatformOperator inviting non-SUPER_ADMIN customer role must be rejected",
    );

    // Both inviters populated must be rejected by ck_customer_invitation_inviter_xor
    await expectRejected(
      `INSERT INTO public."CustomerInvitation"
        ("id", "organizationId", "invitedByUserId", "invitedByPlatformOperatorId",
         "inviteeEmail", "intendedRole", "tokenHash", "expiresAt", "status")
       VALUES ($1, $2, $3, $4, $5, 'SUPER_ADMIN', $6, NOW() + INTERVAL '7 days', 'PENDING')`,
      [
        randomUUID(),
        ids.orgA,
        ids.userA1,
        ids.operator,
        `both-inviters-${suffix}@example.invalid`,
        `cust-inv-both-${suffix}`,
      ],
      "23514",
      "CustomerInvitation with both user and platform operator inviters must be rejected",
    );

    // 3. DB-CR-02 unique tokenHash / sessionTokenHash / actionTokenHash enforcement
    await expectRejected(
      `INSERT INTO public."CustomerInvitation"
        ("id", "organizationId", "invitedByUserId", "inviteeEmail", "intendedRole", "tokenHash", "expiresAt", "status")
       VALUES ($1, $2, $3, $4, 'MEMBER', $5, NOW() + INTERVAL '7 days', 'PENDING')`,
      [
        randomUUID(),
        ids.orgA,
        ids.userA1,
        `dup-token-${suffix}@example.invalid`,
        `cust-inv-token-usr-${suffix}`,
      ],
      "23505",
      "Duplicate CustomerInvitation.tokenHash must be rejected",
    );

    const custSessionHash = `cust-sess-hash-${suffix}`;
    await client.query(
      `INSERT INTO public."CustomerAuthSession"
        ("id", "userId", "sessionTokenHash", "createdAt", "expiresAt", "mfaVerifiedAt")
       VALUES ($1, $2, $3, NOW(), NOW() + INTERVAL '8 hours', NOW())`,
      [randomUUID(), ids.userA1, custSessionHash],
    );
    await expectRejected(
      `INSERT INTO public."CustomerAuthSession"
        ("id", "userId", "sessionTokenHash", "createdAt", "expiresAt", "mfaVerifiedAt")
       VALUES ($1, $2, $3, NOW(), NOW() + INTERVAL '8 hours', NOW())`,
      [randomUUID(), ids.userB1, custSessionHash],
      "23505",
      "Duplicate CustomerAuthSession.sessionTokenHash must be rejected",
    );

    const platSessionHash = `plat-sess-hash-${suffix}`;
    await client.query(
      `INSERT INTO public."PlatformAuthSession"
        ("id", "platformOperatorId", "sessionTokenHash", "createdAt", "expiresAt", "mfaVerifiedAt")
       VALUES ($1, $2, $3, NOW(), NOW() + INTERVAL '4 hours', NOW())`,
      [randomUUID(), ids.operator, platSessionHash],
    );
    await expectRejected(
      `INSERT INTO public."PlatformAuthSession"
        ("id", "platformOperatorId", "sessionTokenHash", "createdAt", "expiresAt", "mfaVerifiedAt")
       VALUES ($1, $2, $3, NOW(), NOW() + INTERVAL '4 hours', NOW())`,
      [randomUUID(), ids.operator, platSessionHash],
      "23505",
      "Duplicate PlatformAuthSession.sessionTokenHash must be rejected",
    );

    const platInviteHash = `plat-inv-hash-${suffix}`;
    await client.query(
      `INSERT INTO public."PlatformInvitation"
        ("id", "invitedByOperatorId", "inviteeEmail", "intendedRole", "tokenHash", "expiresAt", "status")
       VALUES ($1, $2, $3, 'SUPPORT_AGENT', $4, NOW() + INTERVAL '3 days', 'PENDING')`,
      [ids.platformInvite, ids.operator, `support-${suffix}@nuweraa.invalid`, platInviteHash],
    );
    await expectRejected(
      `INSERT INTO public."PlatformInvitation"
        ("id", "invitedByOperatorId", "inviteeEmail", "intendedRole", "tokenHash", "expiresAt", "status")
       VALUES ($1, $2, $3, 'OPERATIONS_AGENT', $4, NOW() + INTERVAL '3 days', 'PENDING')`,
      [randomUUID(), ids.operator, `ops-${suffix}@nuweraa.invalid`, platInviteHash],
      "23505",
      "Duplicate PlatformInvitation.tokenHash must be rejected",
    );

    // 4. Positive same-tenant ownership records + Negative cross-tenant composite FKs & triggers (003)

    // Composite FK negative: Team in Org A referencing OU in Org B
    await expectRejected(
      `INSERT INTO public."Team" ("id", "organizationId", "organizationUnitId", "name", "status", "createdAt")
       VALUES ($1, $2, $3, 'Cross-Tenant Illegal Team', 'ACTIVE', NOW())`,
      [randomUUID(), ids.orgA, ids.ouB],
      "23503",
      "Composite FK must reject Team in Org A referencing OrganizationUnit in Org B",
    );

    // Composite FK negative: DataSource in Org A created by User in Org B
    await expectRejected(
      `INSERT INTO public."DataSource"
        ("id", "organizationId", "name", "connectorType", "lifecycleState", "connectionConfig", "createdByUserId", "createdAt")
       VALUES ($1, $2, 'Illegal Cross-Tenant Source', 'CSV', 'DRAFT', '{}'::jsonb, $3, NOW())`,
      [randomUUID(), ids.orgA, ids.userB1],
      "23503",
      "Composite FK must reject DataSource in Org A created by User in Org B",
    );

    // SupportTicket positive (Tenant A + User A1) & negative (Tenant A + User B1)
    await client.query(
      `INSERT INTO public."SupportTicket"
        ("id", "tenantId", "createdByUserId", "category", "priority", "status", "subject", "description", "createdAt")
       VALUES ($1, $2, $3, 'MFA_RECOVERY', 'HIGH', 'OPEN', 'Locked out of MFA', 'Need recovery', NOW())`,
      [ids.ticketA, ids.tenantA, ids.userA1],
    );
    await expectRejected(
      `INSERT INTO public."SupportTicket"
        ("id", "tenantId", "createdByUserId", "category", "priority", "status", "subject", "description", "createdAt")
       VALUES ($1, $2, $3, 'GENERAL', 'LOW', 'OPEN', 'Spoofed Tenant Ticket', 'Cross-tenant attempt', NOW())`,
      [randomUUID(), ids.tenantA, ids.userB1],
      "23514",
      "SupportTicket creator-to-tenant trigger must reject User from Tenant B creating ticket in Tenant A",
    );

    // RecoveryCase positive (Ticket A + Target User A2) & negative (Ticket A + Target User B1, XOR violation) & RecoveryAction unique token
    await client.query(
      `INSERT INTO public."RecoveryCase"
        ("id", "supportTicketId", "targetUserId", "verificationMethod", "verificationStatus", "caseStatus", "openedAt")
       VALUES ($1, $2, $3, 'DUAL_CHANNEL_CALLBACK', 'VERIFIED', 'OPEN', NOW())`,
      [ids.recoveryCaseA, ids.ticketA, ids.userA2],
    );
    const actionHash = `rec-action-hash-${suffix}`;
    await client.query(
      `INSERT INTO public."RecoveryAction"
        ("id", "recoveryCaseId", "actionTokenHash", "issuedAt", "expiresAt", "status")
       VALUES ($1, $2, $3, NOW(), NOW() + INTERVAL '1 hour', 'ISSUED')`,
      [randomUUID(), ids.recoveryCaseA, actionHash],
    );
    await expectRejected(
      `INSERT INTO public."RecoveryAction"
        ("id", "recoveryCaseId", "actionTokenHash", "issuedAt", "expiresAt", "status")
       VALUES ($1, $2, $3, NOW(), NOW() + INTERVAL '1 hour', 'ISSUED')`,
      [randomUUID(), ids.recoveryCaseA, actionHash],
      "23505",
      "Duplicate RecoveryAction.actionTokenHash must be rejected",
    );

    const ticketA2 = randomUUID();
    await client.query(
      `INSERT INTO public."SupportTicket"
        ("id", "tenantId", "createdByUserId", "category", "priority", "status", "subject", "description", "createdAt")
       VALUES ($1, $2, $3, 'MFA_RECOVERY', 'HIGH', 'OPEN', 'Second ticket', 'Test', NOW())`,
      [ticketA2, ids.tenantA, ids.userA1],
    );
    await expectRejected(
      `INSERT INTO public."RecoveryCase"
        ("id", "supportTicketId", "targetUserId", "verificationMethod", "verificationStatus", "caseStatus", "openedAt")
       VALUES ($1, $2, $3, 'DUAL_CHANNEL_CALLBACK', 'PENDING', 'OPEN', NOW())`,
      [randomUUID(), ticketA2, ids.userB1],
      "23514",
      "RecoveryCase trigger must reject targetUserId from Tenant B on Tenant A SupportTicket",
    );
    await expectRejected(
      `INSERT INTO public."RecoveryCase"
        ("id", "supportTicketId", "targetUserId", "targetPlatformOperatorId", "verificationMethod", "verificationStatus", "caseStatus", "openedAt")
       VALUES ($1, $2, NULL, NULL, 'DUAL_CHANNEL_CALLBACK', 'PENDING', 'OPEN', NOW())`,
      [randomUUID(), ticketA2],
      "23514",
      "RecoveryCase ck_recovery_case_target_xor must reject missing target",
    );

    // RoleAssignmentScope positive (RoleAssign A1 + OU A) & negative (RoleAssign A1 + OU B)
    await client.query(
      `INSERT INTO public."RoleAssignmentScope" ("id", "roleAssignmentId", "organizationUnitId", "createdAt")
       VALUES ($1, $2, $3, NOW())`,
      [randomUUID(), ids.roleAssignA1, ids.ouA],
    );
    await expectRejected(
      `INSERT INTO public."RoleAssignmentScope" ("id", "roleAssignmentId", "organizationUnitId", "createdAt")
       VALUES ($1, $2, $3, NOW())`,
      [randomUUID(), ids.roleAssignA1, ids.ouB],
      "23514",
      "RoleAssignmentScope trigger must reject cross-organization OU scope",
    );

    // CustomerInvitationScope positive (Invite A + OU A) & negative (Invite A + OU B)
    await client.query(
      `INSERT INTO public."CustomerInvitationScope" ("id", "invitationId", "organizationUnitId", "createdAt")
       VALUES ($1, $2, $3, NOW())`,
      [randomUUID(), ids.inviteACustomer, ids.ouA],
    );
    await expectRejected(
      `INSERT INTO public."CustomerInvitationScope" ("id", "invitationId", "organizationUnitId", "createdAt")
       VALUES ($1, $2, $3, NOW())`,
      [randomUUID(), ids.inviteACustomer, ids.ouB],
      "23514",
      "CustomerInvitationScope trigger must reject cross-organization OU scope",
    );

    // AdminCoverageAssignment positive (A1 covered by A2 in Org A) & negative (A1 covered by B1 in Org B)
    await client.query(
      `INSERT INTO public."AdminCoverageAssignment"
        ("id", "organizationId", "absentAdminRoleAssignmentId", "coveringAdminRoleAssignmentId",
         "createdByUserId", "reason", "startsAt", "endsAt", "status")
       VALUES ($1, $2, $3, $4, $5, 'Planned leave', NOW(), NOW() + INTERVAL '5 days', 'ACTIVE')`,
      [randomUUID(), ids.orgA, ids.roleAssignA1, ids.roleAssignA2, ids.userA1],
    );
    await expectRejected(
      `INSERT INTO public."AdminCoverageAssignment"
        ("id", "organizationId", "absentAdminRoleAssignmentId", "coveringAdminRoleAssignmentId",
         "createdByUserId", "reason", "startsAt", "endsAt", "status")
       VALUES ($1, $2, $3, $4, $5, 'Cross-tenant coverage', NOW(), NOW() + INTERVAL '5 days', 'ACTIVE')`,
      [randomUUID(), ids.orgA, ids.roleAssignA1, ids.roleAssignB1, ids.userA1],
      "23514",
      "AdminCoverageAssignment trigger must reject covering RoleAssignment from Org B",
    );

    // TeamLeaderAssignment positive (Team A + User A1) & negative (Team A + User B1)
    await client.query(
      `INSERT INTO public."TeamLeaderAssignment"
        ("id", "teamId", "teamLeaderUserId", "assignedByUserId", "startAt", "status")
       VALUES ($1, $2, $3, $4, NOW(), 'ACTIVE')`,
      [randomUUID(), ids.teamA, ids.userA1, ids.userA2],
    );
    await expectRejected(
      `INSERT INTO public."TeamLeaderAssignment"
        ("id", "teamId", "teamLeaderUserId", "startAt", "status")
       VALUES ($1, $2, $3, NOW(), 'ACTIVE')`,
      [randomUUID(), ids.teamA, ids.userB1],
      "23514",
      "TeamLeaderAssignment trigger must reject leader User from Org B on Team A",
    );

    // TeamMembership positive (Team A + User A2) & negative (Team A + User B1)
    await client.query(
      `INSERT INTO public."TeamMembership"
        ("id", "teamId", "memberUserId", "createdByUserId", "startAt", "isPrimary", "status")
       VALUES ($1, $2, $3, $4, NOW(), true, 'ACTIVE')`,
      [randomUUID(), ids.teamA, ids.userA2, ids.userA1],
    );
    await expectRejected(
      `INSERT INTO public."TeamMembership"
        ("id", "teamId", "memberUserId", "startAt", "isPrimary", "status")
       VALUES ($1, $2, $3, NOW(), true, 'ACTIVE')`,
      [randomUUID(), ids.teamA, ids.userB1],
      "23514",
      "TeamMembership trigger must reject member User from Org B on Team A",
    );

    // TransferRequest positive (User A2 -> Team A) & negative (User B1 -> Team A)
    await client.query(
      `INSERT INTO public."TransferRequest"
        ("id", "memberUserId", "destinationTeamId", "requesterUserId", "reason", "status", "createdAt")
       VALUES ($1, $2, $3, $4, 'Store rebalancing', 'PENDING', NOW())`,
      [randomUUID(), ids.userA2, ids.teamA, ids.userA1],
    );
    await expectRejected(
      `INSERT INTO public."TransferRequest"
        ("id", "memberUserId", "destinationTeamId", "requesterUserId", "reason", "status", "createdAt")
       VALUES ($1, $2, $3, $4, 'Cross-tenant transfer attempt', 'PENDING', NOW())`,
      [randomUUID(), ids.userB1, ids.teamA, ids.userA1],
      "23514",
      "TransferRequest trigger must reject member User from Org B transferring to Team A",
    );

    // onDelete: Restrict enforcement (PostgreSQL SQLSTATE 23001 = restrict_violation)
    await expectRejected(
      `DELETE FROM public."Organization" WHERE "id" = $1`,
      [ids.orgA],
      "23001",
      "onDelete: Restrict must block deleting Organization A while child rows exist",
    );
  } finally {
    try {
      await client.query("ROLLBACK");
    } catch {}
    await client.end();
  }
});
