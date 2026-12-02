import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";

const databaseUrl = process.env.NUWERAA_TEST_DATABASE_URL;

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
  const name = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  assert.ok(name, "NUWERAA_TEST_DATABASE_URL must include an explicit database name");
  assert.match(
    name,
    /(?:^|[_-])test(?:[_-]|$)|disposable|migration_test/i,
    `Refusing to connect to database "${name}" because its name is not on the disposable allow-list`,
  );
  return name;
}

test("canonical row-local invariant constraints are installed on a disposable PostgreSQL database", {
  skip: !databaseUrl ? "Set NUWERAA_TEST_DATABASE_URL to a disposable PostgreSQL database" : false,
}, async () => {
  // Validate the target before opening a network connection; do not even connect to
  // a shared database when the configured name is outside the disposable allow-list.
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

    const expected = [
      ["DataSourceAccessGrant", "ck_data_source_access_grant_exactly_one_scope"],
      ["KPIAssignment", "ck_kpi_assignment_target_shape"],
      ["Comment", "ck_comment_exactly_one_parent"],
      ["Evidence", "ck_evidence_exactly_one_parent"],
      ["Notification", "ck_notification_exactly_one_recipient"],
      ["SupportTicketMessage", "ck_support_message_exactly_one_author"],
      ["AlertEscalation", "ck_alert_escalation_exactly_one_route"],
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
    const installed = new Set(rows.map(row => `${row.table_name}.${row.constraint_name}`));
    const missing = expected
      .map(([tableName, constraintName]) => `${tableName}.${constraintName}`)
      .filter(key => !installed.has(key));
    assert.deepEqual(missing, [], `Missing row-local constraints: ${missing.join(", ")}`);
  } finally {
    await client.end();
  }
});
