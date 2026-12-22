import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import test from "node:test";
import pg from "pg";

const require = createRequire(import.meta.url);
const { PrismaPg } = require("@prisma/adapter-pg");
const { PrismaClient } = require("../../generated/prisma");

const connectionString = process.env.NUWERAA_TEST_DATABASE_URL;

test(
  "Identity separation, inviter XOR, token-hash uniqueness, and org-scoped email uniqueness",
  { skip: !connectionString },
  async () => {
    const pool = new pg.Pool({ connectionString });
    const now = new Date("2026-12-08T00:00:00.000Z");
    const expires = new Date("2026-12-15T00:00:00.000Z");
    const t1 = randomUUID();
    const t2 = randomUUID();
    const o1 = randomUUID();
    const o2 = randomUUID();
    const u1 = randomUUID();
    const u2 = randomUUID();
    const op1 = randomUUID();

    try {
      await pool.query(
        `INSERT INTO "Tenant" ("id", "tenantCode", "contactEmail", "lifecycleState", "createdAt", "activatedAt")
         VALUES ($1, $3, 't1@test.local', 'ACTIVE', $5, $5),
                ($2, $4, 't2@test.local', 'ACTIVE', $5, $5)`,
        [t1, t2, `T1_${t1.slice(0, 8)}`, `T2_${t2.slice(0, 8)}`, now],
      );
      await pool.query(
        `INSERT INTO "Organization" ("id", "tenantId", "name", "industry", "timezone", "status", "createdAt")
         VALUES ($1, $3, 'Org One', 'Retail', 'Asia/Colombo', 'ACTIVE', $5),
                ($2, $4, 'Org Two', 'Retail', 'Asia/Colombo', 'ACTIVE', $5)`,
        [o1, o2, t1, t2, now],
      );

      // Same email allowed across distinct organizations (DB-CR-01)
      await pool.query(
        `INSERT INTO "User" ("id", "organizationId", "displayName", "email", "passwordHash", "accountStatus", "mfaStatus", "createdAt")
         VALUES ($1, $3, 'User One', 'shared@demo.lk', 'hash1', 'ACTIVE', 'NOT_ENROLLED', $5),
                ($2, $4, 'User Two', 'shared@demo.lk', 'hash2', 'ACTIVE', 'NOT_ENROLLED', $5)`,
        [u1, u2, o1, o2, now],
      );

      // Duplicate email in same organization rejected (23505)
      await assert.rejects(
        () =>
          pool.query(
            `INSERT INTO "User" ("id", "organizationId", "displayName", "email", "passwordHash", "accountStatus", "mfaStatus", "createdAt")
             VALUES ($1, $2, 'Dup User', 'shared@demo.lk', 'hash3', 'ACTIVE', 'NOT_ENROLLED', $3)`,
            [randomUUID(), o1, now],
          ),
        (err) => err?.code === "23505",
      );

      // Separate PlatformOperator
      await pool.query(
        `INSERT INTO "PlatformOperator" ("id", "displayName", "email", "passwordHash", "accountStatus", "mfaStatus", "createdAt")
         VALUES ($1, 'Ops Admin', $2, 'hashOp', 'ACTIVE', 'NOT_ENROLLED', $3)`,
        [op1, `ops_${op1.slice(0, 8)}@nuweraa.local`, now],
      );

      // CustomerInvitation inviter XOR: reject both null (23514)
      await assert.rejects(
        () =>
          pool.query(
            `INSERT INTO "CustomerInvitation" ("id", "organizationId", "inviteeEmail", "intendedRole", "tokenHash", "status", "expiresAt")
             VALUES ($1, $2, 'inv1@demo.lk', 'SUPER_ADMIN', $3, 'PENDING', $4)`,
            [randomUUID(), o1, `tok_${randomUUID()}`, expires],
          ),
        (err) => err?.code === "23514",
      );

      // CustomerInvitation inviter XOR: reject platform operator inviting non-SUPER_ADMIN (23514)
      await assert.rejects(
        () =>
          pool.query(
            `INSERT INTO "CustomerInvitation" ("id", "organizationId", "invitedByPlatformOperatorId", "inviteeEmail", "intendedRole", "tokenHash", "status", "expiresAt")
             VALUES ($1, $2, $3, 'inv2@demo.lk', 'ADMIN', $4, 'PENDING', $5)`,
            [randomUUID(), o1, op1, `tok_${randomUUID()}`, expires],
          ),
        (err) => err?.code === "23514",
      );

      // CustomerInvitation: allow platform operator inviting SUPER_ADMIN (DB-CR-03)
      const sharedTokenHash = `tok_${randomUUID()}`;
      await pool.query(
        `INSERT INTO "CustomerInvitation" ("id", "organizationId", "invitedByPlatformOperatorId", "inviteeEmail", "intendedRole", "tokenHash", "status", "expiresAt")
         VALUES ($1, $2, $3, 'inv3@demo.lk', 'SUPER_ADMIN', $4, 'PENDING', $5)`,
        [randomUUID(), o1, op1, sharedTokenHash, expires],
      );

      // Duplicate tokenHash rejected (DB-CR-02, 23505)
      await assert.rejects(
        () =>
          pool.query(
            `INSERT INTO "CustomerInvitation" ("id", "organizationId", "invitedByPlatformOperatorId", "inviteeEmail", "intendedRole", "tokenHash", "status", "expiresAt")
             VALUES ($1, $2, $3, 'inv4@demo.lk', 'SUPER_ADMIN', $4, 'PENDING', $5)`,
            [randomUUID(), o1, op1, sharedTokenHash, expires],
          ),
        (err) => err?.code === "23505",
      );
    } finally {
      await pool.end();
    }
  },
);

test(
  "Non-superuser app role cannot bypass AuditEvent append-only triggers and failed tx rolls back cleanly",
  { skip: !connectionString },
  async () => {
    const pool = new pg.Pool({ connectionString });
    const now = new Date("2026-12-08T00:00:00.000Z");
    const roleName = `nuweraa_app_least_${randomUUID().slice(0, 8).replace(/-/g, "")}`;
    const tId = randomUUID();
    const oId = randomUUID();
    const aeId = randomUUID();
    const corrId = randomUUID();

    try {
      await pool.query(`CREATE ROLE "${roleName}" LOGIN PASSWORD 'TestOnlyRole!2026' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`);
      await pool.query(`GRANT USAGE ON SCHEMA public TO "${roleName}"`);
      await pool.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO "${roleName}"`);

      const parsed = new URL(connectionString);
      parsed.username = roleName;
      parsed.password = "TestOnlyRole!2026";
      const restrictedPool = new pg.Pool({ connectionString: parsed.toString() });

      try {
        await restrictedPool.query(
          `INSERT INTO "Tenant" ("id", "tenantCode", "contactEmail", "lifecycleState", "createdAt", "activatedAt")
           VALUES ($1, $2, 'sec@test.local', 'ACTIVE', $3, $3)`,
          [tId, `SEC_${tId.slice(0, 8)}`, now],
        );
        await restrictedPool.query(
          `INSERT INTO "Organization" ("id", "tenantId", "name", "industry", "timezone", "status", "createdAt")
           VALUES ($1, $2, 'Sec Org', 'Retail', 'Asia/Colombo', 'ACTIVE', $3)`,
          [oId, tId, now],
        );
        await restrictedPool.query(
          `INSERT INTO "AuditEvent" ("id", "actorDomain", "systemActorKey", "tenantId", "organizationId", "action", "resourceType", "resourceId", "outcome", "correlationId", "metadata", "occurredAt")
           VALUES ($1, 'SYSTEM', 'sec-test', $2, $3, 'TEST_CREATED', 'Tenant', $2, 'SUCCESS', $4, '{}'::jsonb, $5)`,
          [aeId, tId, oId, corrId, now],
        );

        // Append-only rejection even with table UPDATE/DELETE grants
        await assert.rejects(
          () => restrictedPool.query(`UPDATE "AuditEvent" SET "outcome" = 'FAILURE' WHERE "id" = $1`, [aeId]),
          (err) => err?.code === "55000",
        );
        await assert.rejects(
          () => restrictedPool.query(`DELETE FROM "AuditEvent" WHERE "id" = $1`, [aeId]),
          (err) => err?.code === "55000",
        );

        // Transaction rollback atomicity
        const rollbackTenantId = randomUUID();
        const client = await restrictedPool.connect();
        try {
          await client.query("BEGIN");
          await client.query(
            `INSERT INTO "Tenant" ("id", "tenantCode", "contactEmail", "lifecycleState", "createdAt")
             VALUES ($1, $2, 'rb@test.local', 'PENDING', $3)`,
            [rollbackTenantId, `RB_${rollbackTenantId.slice(0, 8)}`, now],
          );
          await assert.rejects(
            () =>
              client.query(
                `INSERT INTO "AuditEvent" ("id", "actorDomain", "tenantId", "organizationId", "action", "resourceType", "resourceId", "outcome", "correlationId", "metadata", "occurredAt")
                 VALUES ($1, 'CUSTOMER', $2, NULL, 'BAD_EVENT', 'Tenant', $2, 'SUCCESS', $3, '{}'::jsonb, $4)`,
                [randomUUID(), rollbackTenantId, randomUUID(), now],
              ),
          );
          await client.query("ROLLBACK");
        } finally {
          client.release();
        }

        const { rows: [rbCheck] } = await restrictedPool.query(
          `SELECT count(*)::int AS cnt FROM "Tenant" WHERE "id" = $1`,
          [rollbackTenantId],
        );
        assert.equal(rbCheck.cnt, 0);
      } finally {
        await restrictedPool.end();
      }
    } finally {
      await pool.query(`REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM "${roleName}"`).catch(() => {});
      await pool.query(`REVOKE USAGE ON SCHEMA public FROM "${roleName}"`).catch(() => {});
      await pool.query(`DROP ROLE IF EXISTS "${roleName}"`).catch(() => {});
      await pool.end();
    }
  },
);

test(
  "EXPLAIN verifies index coverage for User, CustomerAuthSession, and AuditEvent lookups",
  { skip: !connectionString },
  async () => {
    const pool = new pg.Pool({ connectionString });
    try {
      await pool.query("SET enable_seqscan = off");
      const userPlan = await pool.query(
        `EXPLAIN (FORMAT JSON) SELECT "id" FROM "User" WHERE "organizationId" = $1 AND "email" = 'a@b.lk'`,
        [randomUUID()],
      );
      const sessPlan = await pool.query(
        `EXPLAIN (FORMAT JSON) SELECT "id" FROM "CustomerAuthSession" WHERE "sessionTokenHash" = 'hash'`,
      );
      const auditPlan = await pool.query(
        `EXPLAIN (FORMAT JSON) SELECT "id" FROM "AuditEvent" WHERE "tenantId" = $1 ORDER BY "occurredAt" DESC LIMIT 20`,
        [randomUUID()],
      );
      assert.ok(JSON.stringify(userPlan.rows[0]).includes("Index"));
      assert.ok(JSON.stringify(sessPlan.rows[0]).includes("Index"));
      assert.ok(JSON.stringify(auditPlan.rows[0]).includes("Index"));
    } finally {
      await pool.end();
    }
  },
);

test(
  "PrismaClient runtime operations succeed under least-privilege nuweraa_runtime role without DELETE/DDL",
  { skip: !connectionString },
  async () => {
    const pool = new pg.Pool({ connectionString });
    const now = new Date("2026-12-08T00:00:00.000Z");
    const runtimeRole = `nuweraa_runtime_${randomUUID().slice(0, 8).replace(/-/g, "")}`;
    const tId = randomUUID();
    const oId = randomUUID();

    try {
      await pool.query(
        `CREATE ROLE "${runtimeRole}" LOGIN PASSWORD 'RuntimeRole!2026' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`,
      );
      await pool.query(`GRANT USAGE ON SCHEMA public TO "${runtimeRole}"`);
      await pool.query(`GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO "${runtimeRole}"`);

      const parsed = new URL(connectionString);
      parsed.username = runtimeRole;
      parsed.password = "RuntimeRole!2026";
      const adapter = new PrismaPg({ connectionString: parsed.toString() });
      const prisma = new PrismaClient({ adapter });

      try {
        await prisma.tenant.create({
          data: {
            id: tId,
            tenantCode: `RT_${tId.slice(0, 8)}`,
            contactEmail: "rt@test.local",
            lifecycleState: "ACTIVE",
            createdAt: now,
            activatedAt: now,
          },
        });
        await prisma.organization.create({
          data: {
            id: oId,
            tenantId: tId,
            name: "Runtime Role Org",
            industry: "Retail",
            timezone: "Asia/Colombo",
            status: "ACTIVE",
            createdAt: now,
          },
        });
        await prisma.auditEvent.create({
          data: {
            id: randomUUID(),
            actorDomain: "SYSTEM",
            systemActorKey: "runtime-role-test",
            tenantId: tId,
            organizationId: oId,
            action: "RUNTIME_ROLE_VERIFIED",
            resourceType: "Tenant",
            resourceId: tId,
            outcome: "SUCCESS",
            correlationId: randomUUID(),
            metadata: {},
            occurredAt: now,
          },
        });

        const found = await prisma.tenant.findUnique({ where: { id: tId } });
        assert.equal(found?.id, tId);

        await assert.rejects(() => prisma.tenant.delete({ where: { id: tId } }));
      } finally {
        await prisma.$disconnect();
      }
    } finally {
      await pool.query(`REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM "${runtimeRole}"`).catch(() => {});
      await pool.query(`REVOKE USAGE ON SCHEMA public FROM "${runtimeRole}"`).catch(() => {});
      await pool.query(`DROP ROLE IF EXISTS "${runtimeRole}"`).catch(() => {});
      await pool.end();
    }
  },
);
