import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";

const databaseUrl = process.env.NUWERAA_TEST_DATABASE_URL;

function getAllowedDatabaseName(connectionString) {
  const parsed = new URL(connectionString);
  assert.ok(["postgres:", "postgresql:"].includes(parsed.protocol));
  const name = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  assert.ok(name, "An explicit disposable database name is required");
  assert.match(name, /(?:^|[_-])test(?:[_-]|$)|disposable|migration_test/i);
  return name;
}

test("AuditEvent integrity triggers are installed on a disposable PostgreSQL database", {
  skip: !databaseUrl ? "Set NUWERAA_TEST_DATABASE_URL to a disposable PostgreSQL database" : false,
}, async () => {
  const expectedDatabaseName = getAllowedDatabaseName(databaseUrl);
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const db = await client.query("SELECT current_database() AS name");
    assert.equal(db.rows[0].name, expectedDatabaseName);

    const expected = [
      ["AuditEvent", "trg_audit_event_validate_scope"],
      ["AuditEvent", "trg_audit_event_append_only_row"],
      ["AuditEvent", "trg_audit_event_append_only_truncate"],
      ["Organization", "trg_audit_event_protect_organization_tenant"],
      ["User", "trg_audit_event_protect_user_organization"],
    ];

    const actual = await client.query(
      `SELECT c.relname AS table_name, t.tgname AS trigger_name
         FROM pg_trigger AS t
         JOIN pg_class AS c ON c.oid = t.tgrelid
         JOIN pg_namespace AS n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND NOT t.tgisinternal`,
    );
    const installed = new Set(actual.rows.map(
      (row) => `${row.table_name}:${row.trigger_name}`,
    ));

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
