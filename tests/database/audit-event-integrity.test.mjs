import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";

const databaseUrl = process.env.NUWERAA_TEST_DATABASE_URL;
const ALLOWED_DB_NAME_RX = /^(nuweraa_migration_test|nuweraa_[a-z0-9_]+_test)$/i;

function getAllowedDatabaseName(connectionString) {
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

test("AuditEvent and cross-parent ownership triggers are installed on disposable PostgreSQL", {
  skip: !databaseUrl ? "Set NUWERAA_TEST_DATABASE_URL to a disposable PostgreSQL database" : false,
}, async () => {
  const expectedDatabaseName = getAllowedDatabaseName(databaseUrl);
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const db = await client.query("SELECT current_database() AS name");
    assert.equal(db.rows[0].name, expectedDatabaseName);

    const expected = [
      // Fragment 002: AuditEvent scope, parent protection & append-only immutability
      ["AuditEvent", "trg_audit_event_validate_scope"],
      ["AuditEvent", "trg_audit_event_append_only_row"],
      ["AuditEvent", "trg_audit_event_append_only_truncate"],
      ["Organization", "trg_audit_event_protect_organization_tenant"],
      ["User", "trg_audit_event_protect_user_organization"],
      // Fragment 003: Cross-parent tenant & same-organization bridges
      ["SupportTicket", "trg_support_ticket_validate_creator_tenant"],
      ["RecoveryCase", "trg_recovery_case_validate_tenant_bridge"],
      ["RoleAssignmentScope", "trg_role_assignment_scope_validate_org"],
      ["CustomerInvitationScope", "trg_customer_invitation_scope_validate_org"],
      ["AdminCoverageAssignment", "trg_admin_coverage_assignment_validate_org"],
      ["TeamLeaderAssignment", "trg_team_leader_assignment_validate_org"],
      ["TeamMembership", "trg_team_membership_validate_org"],
      ["TransferRequest", "trg_transfer_request_validate_org"],
    ];

    const actual = await client.query(
      `SELECT c.relname AS table_name, t.tgname AS trigger_name
         FROM pg_trigger AS t
         JOIN pg_class AS c ON c.oid = t.tgrelid
         JOIN pg_namespace AS n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND NOT t.tgisinternal`,
    );
    const installed = new Set(
      actual.rows.map((row) => `${row.table_name}:${row.trigger_name}`),
    );

    for (const [tableName, triggerName] of expected) {
      assert.ok(
        installed.has(`${tableName}:${triggerName}`),
        `Missing ${tableName} trigger ${triggerName}`,
      );
    }
  } finally {
    await client.end();
  }
});
