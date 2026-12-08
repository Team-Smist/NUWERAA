import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";

const databaseUrl = process.env.NUWERAA_TEST_DATABASE_URL;
const ALLOWED_DB_NAME_RX = /^(nuweraa_migration_test|nuweraa_[a-z0-9_]+_test)$/i;

function getAllowedDatabaseName(connectionString) {
  let parsed;
  try {
    parsed = new URL(connectionString);
  } catch {
    throw new Error("NUWERAA_TEST_DATABASE_URL must be a valid PostgreSQL URL");
  }
  assert.ok(
    parsed.protocol === "postgres:" || parsed.protocol === "postgresql:",
    "NUWERAA_TEST_DATABASE_URL must use postgres:// or postgresql://",
  );
  const host = decodeURIComponent(parsed.hostname).toLowerCase();
  assert.ok(
    host === "127.0.0.1" || host === "localhost",
    `Refusing non-local database host "${host}"`,
  );
  const name = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  assert.ok(name, "NUWERAA_TEST_DATABASE_URL must include an explicit database name");
  assert.notEqual(name.toLowerCase(), "nuweraa", 'Refusing preserved "nuweraa" database');
  assert.match(
    name,
    ALLOWED_DB_NAME_RX,
    `Refusing to connect to database "${name}" because its name is not on the disposable allow-list`,
  );
  return name;
}

test("canonical 81 models, 29 enums, and 16 row-local CHECK constraints are installed on disposable PostgreSQL", {
  skip: !databaseUrl ? "Set NUWERAA_TEST_DATABASE_URL to a disposable PostgreSQL database" : false,
}, async () => {
  const expectedDatabaseName = getAllowedDatabaseName(databaseUrl);
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const { rows: dbRows } = await client.query("SELECT current_database() AS name");
    const databaseName = dbRows[0].name;
    assert.equal(
      databaseName,
      expectedDatabaseName,
      "Connected database must match the explicitly configured disposable database",
    );

    const { rows: tableCountRows } = await client.query(`
      SELECT COUNT(*)::int AS count
      FROM pg_tables
      WHERE schemaname = 'public'
        AND tablename <> '_prisma_migrations'
    `);
    assert.equal(tableCountRows[0].count, 81, "Expected 81 canonical v1.5 ERD tables in public schema");

    const { rows: enumCountRows } = await client.query(`
      SELECT COUNT(*)::int AS count
      FROM pg_type t
      JOIN pg_namespace ns ON ns.oid = t.typnamespace
      WHERE ns.nspname = 'public'
        AND t.typtype = 'e'
    `);
    assert.equal(enumCountRows[0].count, 29, "Expected 29 canonical v1.5 ERD enums in public schema");

    const expectedChecks = [
      ["DataSourceAccessGrant", "ck_data_source_access_grant_exactly_one_scope"],
      ["KPIAssignment", "ck_kpi_assignment_target_shape"],
      ["Comment", "ck_comment_exactly_one_parent"],
      ["Evidence", "ck_evidence_exactly_one_parent"],
      ["Notification", "ck_notification_exactly_one_recipient"],
      ["SupportTicketMessage", "ck_support_message_exactly_one_author"],
      ["AlertEscalation", "ck_alert_escalation_exactly_one_route"],
      ["CustomerInvitation", "ck_customer_invitation_inviter_xor"],
      ["RecoveryCase", "ck_recovery_case_target_xor"],
      ["PlatformRoleAssignmentScope", "ck_platform_role_scope_tenant_shape"],
      ["AdminCoverageAssignment", "ck_admin_coverage_distinct_role_assignments"],
      ["AdminCoverageAssignment", "ck_admin_coverage_valid_interval"],
      ["PaymentGracePeriod", "ck_payment_grace_period_valid_interval"],
      ["KPIObservation", "ck_kpi_observation_valid_period"],
      ["KPIStatus", "ck_kpi_status_valid_period"],
      ["AuditEvent", "ck_audit_event_actor_domain"],
    ];

    const { rows } = await client.query(`
      SELECT rel.relname AS table_name, con.conname AS constraint_name
      FROM pg_constraint con
      JOIN pg_class rel ON rel.oid = con.conrelid
      JOIN pg_namespace ns ON ns.oid = rel.relnamespace
      WHERE ns.nspname = current_schema()
        AND con.contype = 'c'
    `);
    const installed = new Set(rows.map((row) => `${row.table_name}.${row.constraint_name}`));
    const missing = expectedChecks
      .map(([tableName, constraintName]) => `${tableName}.${constraintName}`)
      .filter((key) => !installed.has(key));
    assert.deepEqual(missing, [], `Missing row-local constraints: ${missing.join(", ")}`);

    // Verify DB-CR-01 & DB-CR-02 unique indexes exist in pg_indexes
    const expectedUniqueIndexes = [
      "User_organizationId_email_key",
      "CustomerInvitation_tokenHash_key",
      "CustomerAuthSession_sessionTokenHash_key",
      "PlatformInvitation_tokenHash_key",
      "PlatformAuthSession_sessionTokenHash_key",
      "RecoveryAction_actionTokenHash_key",
    ];
    const { rows: indexRows } = await client.query(`
      SELECT indexname
      FROM pg_indexes
      WHERE schemaname = 'public'
    `);
    const installedIndexes = new Set(indexRows.map((r) => r.indexname));
    for (const idxName of expectedUniqueIndexes) {
      assert.ok(installedIndexes.has(idxName), `Missing required unique index ${idxName}`);
    }
  } finally {
    await client.end();
  }
});
