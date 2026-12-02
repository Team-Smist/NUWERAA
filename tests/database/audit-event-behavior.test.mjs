import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";

const databaseUrl = process.env.NUWERAA_TEST_DATABASE_URL;

function assertDisposableDatabase(connectionString) {
  const parsed = new URL(connectionString);
  assert.ok(["postgres:", "postgresql:"].includes(parsed.protocol));
  const name = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  assert.ok(name, "An explicit disposable database name is required");
  assert.match(name, /(?:^|[_-])test(?:[_-]|$)|disposable|migration_test/i);
  return name;
}

test("AuditEvent actor scope and append-only behavior", {
  skip: !databaseUrl ? "Set NUWERAA_TEST_DATABASE_URL to a disposable PostgreSQL database" : false,
}, async () => {
  const expectedDatabaseName = assertDisposableDatabase(databaseUrl);
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();

  const ids = {
    tenantA: randomUUID(),
    tenantB: randomUUID(),
    organizationA: randomUUID(),
    organizationB: randomUUID(),
    userA: randomUUID(),
    userB: randomUUID(),
    operator: randomUUID(),
  };
  const insertedEventIds = [];

  async function insertEvent({
    actorDomain,
    actorUserId = null,
    actorPlatformOperatorId = null,
    systemActorKey = null,
    tenantId = null,
    organizationId = null,
  }) {
    const id = randomUUID();
    await client.query(
      `INSERT INTO public."AuditEvent"
        ("id", "actorDomain", "actorUserId", "actorPlatformOperatorId",
         "systemActorKey", "tenantId", "organizationId", "action",
         "resourceType", "resourceId", "outcome", "correlationId",
         "metadata", "occurredAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, NOW())`,
      [
        id, actorDomain, actorUserId, actorPlatformOperatorId, systemActorKey,
        tenantId, organizationId, "TEST_EVENT", "TEST_RESOURCE", randomUUID(),
        "SUCCESS", randomUUID(), JSON.stringify({ testFixture: true }),
      ],
    );
    insertedEventIds.push(id);
    return id;
  }

  let savepointNo = 0;
  async function expectRejected(sql, params, expectedCode, description) {
    const savepoint = `audit_event_case_${++savepointNo}`;
    await client.query(`SAVEPOINT ${savepoint}`);
    await assert.rejects(
      client.query(sql, params),
      (error) => {
        assert.equal(error.code, expectedCode, description);
        return true;
      },
      description,
    );
    await client.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);
    await client.query(`RELEASE SAVEPOINT ${savepoint}`);
  }

  try {
    const db = await client.query("SELECT current_database() AS name");
    assert.equal(db.rows[0].name, expectedDatabaseName);
    await client.query("BEGIN");

    await client.query(
      `INSERT INTO public."Tenant"
        ("id", "tenantCode", "contactEmail", "lifecycleState", "createdAt")
       VALUES ($1, $2, $3, 'ACTIVE', NOW()), ($4, $5, $6, 'ACTIVE', NOW())`,
      [
        ids.tenantA, `AUDIT-A-${ids.tenantA.slice(0, 8)}`, `audit-a-${ids.tenantA}@example.invalid`,
        ids.tenantB, `AUDIT-B-${ids.tenantB.slice(0, 8)}`, `audit-b-${ids.tenantB}@example.invalid`,
      ],
    );
    await client.query(
      `INSERT INTO public."Organization"
        ("id", "tenantId", "name", "timezone", "status", "createdAt")
       VALUES ($1, $2, 'Audit Test Organization A', 'UTC', 'ACTIVE', NOW()),
              ($3, $4, 'Audit Test Organization B', 'UTC', 'ACTIVE', NOW())`,
      [ids.organizationA, ids.tenantA, ids.organizationB, ids.tenantB],
    );
    await client.query(
      `INSERT INTO public."User"
        ("id", "organizationId", "displayName", "email", "passwordHash",
         "accountStatus", "mfaStatus", "createdAt")
       VALUES ($1, $2, 'Audit Test User A', $3, 'not-a-real-password-hash', 'ACTIVE', 'ENABLED', NOW()),
              ($4, $5, 'Audit Test User B', $6, 'not-a-real-password-hash', 'ACTIVE', 'ENABLED', NOW())`,
      [
        ids.userA, ids.organizationA, `audit-user-a-${ids.userA}@example.invalid`,
        ids.userB, ids.organizationB, `audit-user-b-${ids.userB}@example.invalid`,
      ],
    );
    await client.query(
      `INSERT INTO public."PlatformOperator"
        ("id", "displayName", "email", "passwordHash", "accountStatus", "mfaStatus", "createdAt")
       VALUES ($1, 'Audit Test Platform Operator', $2, 'not-a-real-password-hash', 'ACTIVE', 'ENABLED', NOW())`,
      [ids.operator, `audit-operator-${ids.operator}@example.invalid`],
    );

    // Valid actor/scope matrix: CUSTOMER, global/scoped PLATFORM, global SYSTEM,
    // and SYSTEM with an initiating customer User.
    await insertEvent({
      actorDomain: "CUSTOMER", actorUserId: ids.userA,
      tenantId: ids.tenantA, organizationId: ids.organizationA,
    });
    await insertEvent({ actorDomain: "PLATFORM", actorPlatformOperatorId: ids.operator });
    await insertEvent({
      actorDomain: "PLATFORM", actorPlatformOperatorId: ids.operator,
      tenantId: ids.tenantA, organizationId: ids.organizationA,
    });
    await insertEvent({ actorDomain: "SYSTEM", systemActorKey: "audit-test-worker" });
    await insertEvent({
      actorDomain: "SYSTEM", actorUserId: ids.userA,
      systemActorKey: "audit-test-worker", tenantId: ids.tenantA,
      organizationId: ids.organizationA,
    });

    // Cross-row scope mismatches must fail.
    await expectRejected(
      `INSERT INTO public."AuditEvent"
        ("id", "actorDomain", "actorUserId", "action", "resourceType",
         "resourceId", "outcome", "correlationId", "metadata", "occurredAt",
         "tenantId", "organizationId")
       VALUES ($1, 'CUSTOMER', $2, 'TEST_EVENT', 'TEST_RESOURCE',
         $3, 'SUCCESS', $4, '{}'::jsonb, NOW(), $5, $6)`,
      [randomUUID(), ids.userA, randomUUID(), randomUUID(), ids.tenantB, ids.organizationA],
      "23514",
      "Organization/Tenant mismatch must be rejected",
    );
    await expectRejected(
      `INSERT INTO public."AuditEvent"
        ("id", "actorDomain", "actorUserId", "action", "resourceType",
         "resourceId", "outcome", "correlationId", "metadata", "occurredAt",
         "tenantId", "organizationId")
       VALUES ($1, 'CUSTOMER', $2, 'TEST_EVENT', 'TEST_RESOURCE',
         $3, 'SUCCESS', $4, '{}'::jsonb, NOW(), $5, $6)`,
      [randomUUID(), ids.userB, randomUUID(), randomUUID(), ids.tenantA, ids.organizationA],
      "23514",
      "User/Organization mismatch must be rejected",
    );

    const protectedEventId = insertedEventIds[0];
    await expectRejected(
      `UPDATE public."AuditEvent" SET "reason" = 'tampered' WHERE "id" = $1`,
      [protectedEventId], "55000", "AuditEvent UPDATE must be rejected",
    );
    await expectRejected(
      `DELETE FROM public."AuditEvent" WHERE "id" = $1`,
      [protectedEventId], "55000", "AuditEvent DELETE must be rejected",
    );
    await expectRejected(
      `TRUNCATE TABLE public."AuditEvent"`,
      [], "55000", "AuditEvent TRUNCATE must be rejected",
    );

    await expectRejected(
      `UPDATE public."Organization" SET "tenantId" = $1 WHERE "id" = $2`,
      [ids.tenantB, ids.organizationA], "23514",
      "Organization tenant reassignment referenced by AuditEvent must be rejected",
    );
    await expectRejected(
      `UPDATE public."User" SET "organizationId" = $1 WHERE "id" = $2`,
      [ids.organizationB, ids.userA], "23514",
      "User organization reassignment referenced by AuditEvent must be rejected",
    );

    const count = await client.query(
      `SELECT COUNT(*)::int AS count FROM public."AuditEvent" WHERE "id" = ANY($1::uuid[])`,
      [insertedEventIds],
    );
    assert.equal(count.rows[0].count, 5, "All valid fixture events should remain after rejected mutations");
  } finally {
    try {
      await client.query("ROLLBACK");
    } catch {
      // A failed BEGIN/setup has nothing to roll back; preserve the original error.
    }
    await client.end();
  }
});
