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

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForLock(observer, applicationName, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const result = await observer.query(
      `SELECT wait_event_type
         FROM pg_stat_activity
        WHERE application_name = $1
          AND state = 'active'`,
      [applicationName],
    );
    if (result.rows.some((row) => row.wait_event_type === "Lock")) return;
    await pause(50);
  }
  assert.fail(`Timed out waiting for PostgreSQL lock wait: ${applicationName}`);
}

test("AuditEvent ownership locks serialize concurrent reassignment across 4 PostgreSQL sessions", {
  skip: !databaseUrl ? "Set NUWERAA_TEST_DATABASE_URL to a disposable PostgreSQL database" : false,
}, async () => {
  const expectedDatabaseName = assertDisposableDatabase(databaseUrl);
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const appInsertOrg = `audit-concurrency-org-insert-${suffix}`;
  const appInsertUser = `audit-concurrency-user-insert-${suffix}`;
  const owner = new pg.Client({
    connectionString: databaseUrl,
    application_name: `audit-concurrency-owner-${suffix}`,
  });
  const insertOrg = new pg.Client({
    connectionString: databaseUrl,
    application_name: appInsertOrg,
  });
  const insertUser = new pg.Client({
    connectionString: databaseUrl,
    application_name: appInsertUser,
  });
  const observer = new pg.Client({
    connectionString: databaseUrl,
    application_name: `audit-concurrency-observer-${suffix}`,
  });
  const ids = {
    tenantA: randomUUID(),
    tenantB: randomUUID(),
    tenantC: randomUUID(),
    orgA: randomUUID(),
    orgB: randomUUID(),
    userA: randomUUID(),
  };

  try {
    await Promise.all([
      owner.connect(),
      insertOrg.connect(),
      insertUser.connect(),
      observer.connect(),
    ]);
    for (const client of [owner, insertOrg, insertUser]) {
      await client.query("SET lock_timeout = '10s'");
      await client.query("SET statement_timeout = '15s'");
    }

    const db = await owner.query("SELECT current_database() AS name");
    assert.equal(db.rows[0].name, expectedDatabaseName);

    // Note: Organization.tenantId is @unique, so reassigning Org A's tenant requires an unused Tenant C.
    await owner.query(
      `INSERT INTO public."Tenant"
        ("id", "tenantCode", "contactEmail", "lifecycleState", "createdAt")
       VALUES ($1, $2, $3, 'ACTIVE', NOW()),
              ($4, $5, $6, 'ACTIVE', NOW()),
              ($7, $8, $9, 'ACTIVE', NOW())`,
      [
        ids.tenantA,
        `RACE-A-${suffix}`,
        `race-a-${suffix}@example.invalid`,
        ids.tenantB,
        `RACE-B-${suffix}`,
        `race-b-${suffix}@example.invalid`,
        ids.tenantC,
        `RACE-C-${suffix}`,
        `race-c-${suffix}@example.invalid`,
      ],
    );
    await owner.query(
      `INSERT INTO public."Organization"
        ("id", "tenantId", "name", "timezone", "status", "createdAt")
       VALUES ($1, $2, 'Audit Race Organization A', 'UTC', 'ACTIVE', NOW()),
              ($3, $4, 'Audit Race Organization B', 'UTC', 'ACTIVE', NOW())`,
      [ids.orgA, ids.tenantA, ids.orgB, ids.tenantB],
    );
    await owner.query(
      `INSERT INTO public."User"
        ("id", "organizationId", "displayName", "email", "passwordHash",
         "accountStatus", "mfaStatus", "createdAt")
       VALUES ($1, $2, 'Audit Race User', $3, 'not-a-real-password-hash',
         'ACTIVE', 'ENABLED', NOW())`,
      [ids.userA, ids.orgA, `race-user-${suffix}@example.invalid`],
    );

    // Race 1: parent Organization holds row lock and changes tenant (to unused Tenant C)
    // while concurrent AuditEvent insert waits to lock that same Organization.
    await owner.query("BEGIN");
    await owner.query('SELECT "id" FROM public."Organization" WHERE "id" = $1 FOR UPDATE', [
      ids.orgA,
    ]);
    await insertOrg.query("BEGIN");
    // Attach a rejection handler immediately: PostgreSQL rejects this query as soon as
    // the blocked trigger resumes, before the lock-owner transaction has finished awaiting
    // COMMIT. Deferring assert.rejects() until after COMMIT creates an unhandled-rejection
    // window under Node 24 even though the expected constraint error is asserted below.
    const orgInsert = insertOrg
      .query(
        `INSERT INTO public."AuditEvent"
          ("id", "actorDomain", "actorUserId", "systemActorKey", "tenantId",
           "organizationId", "action", "resourceType", "resourceId", "outcome",
           "correlationId", "metadata", "occurredAt")
         VALUES ($1, 'SYSTEM', $2, 'audit-concurrency-test', $3, $4,
           'CONCURRENCY_TEST', 'Organization', $4, 'SUCCESS', $5, '{}'::jsonb, NOW())`,
        [randomUUID(), ids.userA, ids.tenantA, ids.orgA, randomUUID()],
      )
      .then(
        () => ({ status: "fulfilled" }),
        (error) => ({ status: "rejected", error }),
      );
    await waitForLock(observer, appInsertOrg);
    await owner.query('UPDATE public."Organization" SET "tenantId" = $1 WHERE "id" = $2', [
      ids.tenantC,
      ids.orgA,
    ]);
    await owner.query("COMMIT");
    const orgInsertResult = await orgInsert;
    assert.equal(orgInsertResult.status, "rejected");
    assert.equal(orgInsertResult.error.code, "23514");
    await insertOrg.query("ROLLBACK");

    // Restore organization ownership before independent User race.
    await owner.query('UPDATE public."Organization" SET "tenantId" = $1 WHERE "id" = $2', [
      ids.tenantA,
      ids.orgA,
    ]);

    // Race 2: parent User holds row lock and changes organization (to Org B)
    // while concurrent AuditEvent trigger has locked Organization A and waits on User A.
    await owner.query("BEGIN");
    await owner.query('SELECT "id" FROM public."User" WHERE "id" = $1 FOR UPDATE', [ids.userA]);
    await insertUser.query("BEGIN");
    const userInsert = insertUser
      .query(
        `INSERT INTO public."AuditEvent"
          ("id", "actorDomain", "actorUserId", "systemActorKey", "tenantId",
           "organizationId", "action", "resourceType", "resourceId", "outcome",
           "correlationId", "metadata", "occurredAt")
         VALUES ($1, 'SYSTEM', $2, 'audit-concurrency-test', $3, $4,
           'CONCURRENCY_TEST', 'User', $2, 'SUCCESS', $5, '{}'::jsonb, NOW())`,
        [randomUUID(), ids.userA, ids.tenantA, ids.orgA, randomUUID()],
      )
      .then(
        () => ({ status: "fulfilled" }),
        (error) => ({ status: "rejected", error }),
      );
    await waitForLock(observer, appInsertUser);
    await owner.query('UPDATE public."User" SET "organizationId" = $1 WHERE "id" = $2', [
      ids.orgB,
      ids.userA,
    ]);
    await owner.query("COMMIT");
    const userInsertResult = await userInsert;
    assert.equal(userInsertResult.status, "rejected");
    assert.equal(userInsertResult.error.code, "23514");
    await insertUser.query("ROLLBACK");

    const auditRows = await owner.query(
      `SELECT COUNT(*)::int AS count FROM public."AuditEvent"
        WHERE "systemActorKey" = 'audit-concurrency-test'
          AND "resourceId" IN ($1, $2)`,
      [ids.orgA, ids.userA],
    );
    assert.equal(auditRows.rows[0].count, 0, "No stale-scope AuditEvent may commit");

    // Clean up committed concurrency fixture rows on disposable DB
    await owner.query('DELETE FROM public."User" WHERE "id" = $1', [ids.userA]);
    await owner.query('DELETE FROM public."Organization" WHERE "id" IN ($1, $2)', [
      ids.orgA,
      ids.orgB,
    ]);
    await owner.query('DELETE FROM public."Tenant" WHERE "id" IN ($1, $2, $3)', [
      ids.tenantA,
      ids.tenantB,
      ids.tenantC,
    ]);
  } finally {
    for (const client of [owner, insertOrg, insertUser, observer]) {
      try {
        await client.query("ROLLBACK");
      } catch {}
      try {
        await client.end();
      } catch {}
    }
  }
});
