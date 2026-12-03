import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";

const databaseUrl = process.env.NUWERAA_TEST_DATABASE_URL;
const expectedDatabaseName = "nuweraa_ci_test";

function validateDisposableUrl(connectionString) {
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

  const databaseName = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  assert.equal(
    databaseName,
    expectedDatabaseName,
    `Refusing to connect to "${databaseName}". This CI check only permits "${expectedDatabaseName}".`,
  );

  return databaseName;
}

test("GitHub CI can connect to an isolated PostgreSQL database and use transactions", {
  skip: !databaseUrl
    ? "Set NUWERAA_TEST_DATABASE_URL to the dedicated CI PostgreSQL service"
    : false,
}, async () => {
  const expectedName = validateDisposableUrl(databaseUrl);
  const client = new pg.Client({
    connectionString: databaseUrl,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 10_000,
  });

  await client.connect();
  try {
    const { rows } = await client.query(`
      SELECT
        current_database() AS database_name,
        current_user AS database_user,
        current_setting('server_version_num')::integer AS server_version_num,
        current_setting('transaction_read_only') AS transaction_read_only,
        pg_is_in_recovery() AS is_replica
    `);

    const server = rows[0];
    assert.equal(server.database_name, expectedName);
    assert.ok(
      server.server_version_num >= 160000,
      `PostgreSQL 16 or newer is required; received version number ${server.server_version_num}`,
    );
    assert.equal(server.transaction_read_only, "off");
    assert.equal(server.is_replica, false);
    assert.ok(server.database_user, "PostgreSQL must report an authenticated database user");

    await client.query("CREATE TEMP TABLE nuweraa_ci_transaction_probe (id integer PRIMARY KEY)");
    await client.query("BEGIN");
    await client.query("INSERT INTO nuweraa_ci_transaction_probe (id) VALUES (1)");
    await client.query("ROLLBACK");

    const probe = await client.query("SELECT count(*)::integer AS row_count FROM nuweraa_ci_transaction_probe");
    assert.equal(probe.rows[0].row_count, 0, "Rolled-back writes must not remain visible");

    const ready = await client.query("SELECT 1 AS ready");
    assert.equal(ready.rows[0].ready, 1);
  } finally {
    await client.end();
  }
});
