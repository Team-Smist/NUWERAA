import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import pg from "pg";
import {
  RETAIL_D051_FIXTURE_IDS,
  assertDisposableDatabaseUrl,
  seedRetailD051Fixture,
} from "../../prisma/seeds/retail-d051-fixture.mjs";

const connectionString = process.env.NUWERAA_TEST_DATABASE_URL;

test("assertDisposableDatabaseUrl refuses preserved nuweraa, non-allowlisted DBs, and remote hosts", () => {
  assert.throws(() => assertDisposableDatabaseUrl(""));
  assert.throws(() => assertDisposableDatabaseUrl("postgresql://postgres@127.0.0.1:54330/nuweraa"));
  assert.throws(() => assertDisposableDatabaseUrl("postgresql://postgres@127.0.0.1:54330/postgres"));
  assert.throws(() => assertDisposableDatabaseUrl("postgresql://postgres@db.example.com:54330/nuweraa_migration_test"));
  assert.throws(() => assertDisposableDatabaseUrl("postgresql://postgres@127.0.0.1:54330/nuweraa_migration_test?host=db.example.com"));
  assert.throws(() => assertDisposableDatabaseUrl("postgresql://postgres@127.0.0.1:54330/nuweraa_migration_test?hostaddr=10.0.0.1"));
  assert.throws(() => assertDisposableDatabaseUrl("postgresql://postgres@127.0.0.1:54330/nuweraa_migration_test?dbname=nuweraa"));
  assert.throws(() => assertDisposableDatabaseUrl("postgresql://postgres@127.0.0.1:54330/nuweraa_migration_test?service=prod"));
  assert.throws(() => assertDisposableDatabaseUrl("postgresql://postgres@127.0.0.1:54330/nuweraa_migration_test?PORT=5432"));
  assert.equal(
    assertDisposableDatabaseUrl("postgresql://postgres@127.0.0.1:54330/nuweraa_migration_test"),
    "nuweraa_migration_test",
  );
  assert.throws(() =>
    execFileSync(process.execPath, ["prisma/seeds/retail-d051-fixture.mjs"], {
      env: { ...process.env, NUWERAA_TEST_DATABASE_URL: "" },
      stdio: "pipe",
    }),
  );
});

test("seedRetailD051Fixture verifies active session current_database() before issuing writes", async () => {
  const executed = [];
  const mockPool = {
    async connect() {
      return {
        async query(sql) {
          executed.push(String(sql).trim());
          if (String(sql).includes("current_database()")) {
            return { rows: [{ db_name: "nuweraa" }] };
          }
          return { rows: [] };
        },
        release() {},
      };
    },
  };
  await assert.rejects(
    () => seedRetailD051Fixture(mockPool),
    /Refusing to seed non-disposable active session database: "nuweraa"/,
  );
  assert.equal(executed.some((sql) => sql.startsWith("INSERT")), false);
  assert.equal(executed.includes("ROLLBACK"), true);
});

test(
  "D-051 Retail & Supermarket shared fixture seeds idempotently and satisfies ownership triggers",
  { skip: !connectionString },
  async () => {
    assertDisposableDatabaseUrl(connectionString);
    const pool = new pg.Pool({ connectionString });
    try {
      const first = await seedRetailD051Fixture(pool);
      const second = await seedRetailD051Fixture(pool);
      assert.equal(first.tenantId, second.tenantId);

      const { rows: [counts] } = await pool.query(
        `SELECT
           (SELECT COUNT(*)::int FROM "Plan" WHERE "id" = $8) AS plan_count,
           (SELECT COUNT(*)::int FROM "PlanVersion" WHERE "id" = $9) AS plan_version_count,
           (SELECT COUNT(*)::int FROM "Subscription" WHERE "id" = $10) AS subscription_count,
           (SELECT COUNT(*)::int FROM "Tenant" WHERE "id" = $1) AS tenant_count,
           (SELECT COUNT(*)::int FROM "Organization" WHERE "id" = $2) AS org_count,
           (SELECT COUNT(*)::int FROM "OrganizationUnit" WHERE "organizationId" = $2) AS ou_count,
           (SELECT COUNT(*)::int FROM "Team" WHERE "organizationId" = $2) AS team_count,
           (SELECT COUNT(*)::int FROM "User" WHERE "organizationId" = $2) AS user_count,
           (SELECT COUNT(*)::int FROM "User" WHERE "organizationId" = $2 AND "accountStatus" = 'ACTIVE' AND "mfaStatus" = 'VERIFIED') AS mfa_verified_user_count,
           (SELECT COUNT(*)::int FROM "RoleAssignment" WHERE "userId" = ANY($3::uuid[])) AS role_count,
           (SELECT COUNT(*)::int FROM "RoleAssignmentScope" WHERE "id" = $4) AS scope_count,
           (SELECT COUNT(*)::int FROM "TeamLeaderAssignment" WHERE "id" = $5) AS leader_count,
           (SELECT COUNT(*)::int FROM "TeamMembership" WHERE "id" = $6) AS membership_count,
           (SELECT COUNT(*)::int FROM "AuditEvent" WHERE "id" = $7) AS audit_count`,
        [
          RETAIL_D051_FIXTURE_IDS.tenantId,
          RETAIL_D051_FIXTURE_IDS.organizationId,
          [
            RETAIL_D051_FIXTURE_IDS.userSuperAdminId,
            RETAIL_D051_FIXTURE_IDS.userAdminColomboId,
            RETAIL_D051_FIXTURE_IDS.userTeamLeaderPosId,
            RETAIL_D051_FIXTURE_IDS.userMemberPosId,
          ],
          RETAIL_D051_FIXTURE_IDS.roleScopeAdminColomboId,
          RETAIL_D051_FIXTURE_IDS.teamLeaderAssignmentId,
          RETAIL_D051_FIXTURE_IDS.teamMembershipId,
          RETAIL_D051_FIXTURE_IDS.auditEventId,
          RETAIL_D051_FIXTURE_IDS.planId,
          RETAIL_D051_FIXTURE_IDS.planVersionId,
          RETAIL_D051_FIXTURE_IDS.subscriptionId,
        ],
      );

      assert.deepEqual(counts, {
        plan_count: 1,
        plan_version_count: 1,
        subscription_count: 1,
        tenant_count: 1,
        org_count: 1,
        ou_count: 3,
        team_count: 2,
        user_count: 4,
        mfa_verified_user_count: 4,
        role_count: 4,
        scope_count: 1,
        leader_count: 1,
        membership_count: 1,
        audit_count: 1,
      });

      const {
        rows: [planVersion],
      } = await pool.query(
        `SELECT "priceAmount", "featureLimits", "usageLimits"
         FROM "PlanVersion"
         WHERE "id" = $1`,
        [RETAIL_D051_FIXTURE_IDS.planVersionId],
      );
      assert.equal(planVersion.priceAmount, null);
      assert.deepEqual(planVersion.featureLimits, {});
      assert.deepEqual(planVersion.usageLimits, {});
    } finally {
      await pool.end();
    }
  },
);
