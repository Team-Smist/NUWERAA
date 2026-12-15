import path from "node:path";
import { pathToFileURL } from "node:url";
import pg from "pg";

const ALLOWED_DB_NAME_RX = /^(nuweraa_migration_test|nuweraa_[a-z0-9_]+_test)$/i;

export const RETAIL_D051_FIXTURE_IDS = Object.freeze({
  planId: "d0510000-0000-4000-8000-000000000001",
  planVersionId: "d0510000-0000-4000-8000-000000000002",
  tenantId: "d0510000-0000-4000-8000-000000000010",
  organizationId: "d0510000-0000-4000-8000-000000000020",
  subscriptionId: "d0510000-0000-4000-8000-000000000030",
  ouHqId: "d0510000-0000-4000-8000-000000000101",
  ouColomboId: "d0510000-0000-4000-8000-000000000102",
  ouKandyId: "d0510000-0000-4000-8000-000000000103",
  teamPosSalesId: "d0510000-0000-4000-8000-000000000201",
  teamFreshProduceId: "d0510000-0000-4000-8000-000000000202",
  userSuperAdminId: "d0510000-0000-4000-8000-000000000301",
  userAdminColomboId: "d0510000-0000-4000-8000-000000000302",
  userTeamLeaderPosId: "d0510000-0000-4000-8000-000000000303",
  userMemberPosId: "d0510000-0000-4000-8000-000000000304",
  roleSuperAdminId: "d0510000-0000-4000-8000-000000000401",
  roleAdminColomboId: "d0510000-0000-4000-8000-000000000402",
  roleTeamLeaderPosId: "d0510000-0000-4000-8000-000000000403",
  roleMemberPosId: "d0510000-0000-4000-8000-000000000404",
  roleScopeAdminColomboId: "d0510000-0000-4000-8000-000000000501",
  teamLeaderAssignmentId: "d0510000-0000-4000-8000-000000000601",
  teamMembershipId: "d0510000-0000-4000-8000-000000000701",
  auditEventId: "d0510000-0000-4000-8000-000000000801",
  correlationId: "d0510000-0000-4000-8000-000000000901",
});

export function assertDisposableDatabaseUrl(connectionString) {
  if (!connectionString || typeof connectionString !== "string") {
    throw new Error("NUWERAA_TEST_DATABASE_URL is required.");
  }
  const parsed = new URL(connectionString);
  if (!["postgres:", "postgresql:"].includes(parsed.protocol)) {
    throw new Error(`Unsupported protocol: ${parsed.protocol}`);
  }
  const host = decodeURIComponent(parsed.hostname).toLowerCase();
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error(`Refusing non-local host: ${host}`);
  }
  const dbName = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  if (!dbName || dbName.toLowerCase() === "nuweraa" || !ALLOWED_DB_NAME_RX.test(dbName)) {
    throw new Error(`Refusing non-disposable database target: "${dbName}"`);
  }
  const forbiddenParams = new Set(["host", "hostaddr", "dbname", "port", "service"]);
  for (const key of parsed.searchParams.keys()) {
    if (forbiddenParams.has(key.toLowerCase())) {
      throw new Error(`Refusing connection-string override parameter "${key}" in disposable DB URL.`);
    }
  }
  return dbName;
}

/**
 * Idempotently seeds the Member 01 shared D-051 Retail & Supermarket demonstration
 * tenant, organization, OU hierarchy, teams, users, role assignments, and subscription
 * on a disposable PostgreSQL database.
 */
export async function seedRetailD051Fixture(pool) {
  const ids = RETAIL_D051_FIXTURE_IDS;
  const now = new Date("2026-12-08T00:00:00.000Z");
  const placeholderHash = "scrypt$16384$8$1$00$00";

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const identityRes = await client.query(`SELECT current_database() AS db_name`);
    const activeDbName = identityRes?.rows?.[0]?.db_name;
    if (
      typeof activeDbName !== "string" ||
      !activeDbName ||
      activeDbName.toLowerCase() === "nuweraa" ||
      !ALLOWED_DB_NAME_RX.test(activeDbName)
    ) {
      throw new Error(
        `Refusing to seed non-disposable active session database: "${String(activeDbName)}"`,
      );
    }

    await client.query(
      `INSERT INTO "Plan" ("id", "code", "displayName", "status", "createdAt")
       VALUES ($1, 'D051_PILOT_MONTHLY', 'Pilot Monthly Plan (D-051)', 'ACTIVE', $2)
       ON CONFLICT ("id") DO NOTHING`,
      [ids.planId, now],
    );

    await client.query(
      `INSERT INTO "PlanVersion" (
         "id", "planId", "versionNo", "billingFrequency", "currency", "priceAmount",
         "trialDays", "featureLimits", "usageLimits", "effectiveFrom", "status"
       )
       VALUES ($1, $2, 1, 'MONTHLY', 'USD', NULL, 7, '{}'::jsonb, '{"maxUsers":50,"maxSources":5,"maxKpis":20}'::jsonb, $3, 'ACTIVE')
       ON CONFLICT ("id") DO NOTHING`,
      [ids.planVersionId, ids.planId, now],
    );

    await client.query(
      `INSERT INTO "Tenant" ("id", "tenantCode", "contactEmail", "lifecycleState", "createdAt", "activatedAt")
       VALUES ($1, 'RETAIL_LK_DEMO', 'ops@retail-demo.lk', 'ACTIVE', $2, $2)
       ON CONFLICT ("id") DO NOTHING`,
      [ids.tenantId, now],
    );

    await client.query(
      `INSERT INTO "Organization" ("id", "tenantId", "name", "industry", "timezone", "status", "createdAt")
       VALUES ($1, $2, 'Lanka Retail Mart Pvt Ltd', 'Retail & Supermarket', 'Asia/Colombo', 'ACTIVE', $3)
       ON CONFLICT ("id") DO NOTHING`,
      [ids.organizationId, ids.tenantId, now],
    );

    await client.query(
      `INSERT INTO "Subscription" (
         "id", "tenantId", "planVersionId", "status", "startedAt", "cancelAtPeriodEnd"
       )
       VALUES ($1, $2, $3, 'ACTIVE', $4, false)
       ON CONFLICT ("id") DO NOTHING`,
      [ids.subscriptionId, ids.tenantId, ids.planVersionId, now],
    );

    await client.query(
      `INSERT INTO "OrganizationUnit" ("id", "organizationId", "parentUnitId", "name", "unitType", "status", "createdAt")
       VALUES
         ($1, $4, NULL, 'Head Office', 'HEAD_OFFICE', 'ACTIVE', $5),
         ($2, $4, $1, 'Colombo Flagship Store', 'STORE', 'ACTIVE', $5),
         ($3, $4, $1, 'Kandy Regional Store', 'STORE', 'ACTIVE', $5)
       ON CONFLICT ("id") DO NOTHING`,
      [ids.ouHqId, ids.ouColomboId, ids.ouKandyId, ids.organizationId, now],
    );

    await client.query(
      `INSERT INTO "Team" ("id", "organizationId", "organizationUnitId", "name", "status", "createdAt")
       VALUES
         ($1, $3, $4, 'POS Sales Team', 'ACTIVE', $6),
         ($2, $3, $5, 'Fresh Produce Team', 'ACTIVE', $6)
       ON CONFLICT ("id") DO NOTHING`,
      [
        ids.teamPosSalesId,
        ids.teamFreshProduceId,
        ids.organizationId,
        ids.ouColomboId,
        ids.ouKandyId,
        now,
      ],
    );

    await client.query(
      `INSERT INTO "User" (
         "id", "organizationId", "displayName", "email", "passwordHash",
         "accountStatus", "mfaStatus", "createdAt"
       )
       VALUES
         ($1, $5, 'Nimal Perera (Super Admin)', 'superadmin@retail-demo.lk', $6, 'ACTIVE', 'VERIFIED', $7),
         ($2, $5, 'Kavindi Silva (Colombo Admin)', 'admin.colombo@retail-demo.lk', $6, 'ACTIVE', 'VERIFIED', $7),
         ($3, $5, 'Kasun Jayawardena (POS Lead)', 'lead.pos@retail-demo.lk', $6, 'ACTIVE', 'VERIFIED', $7),
         ($4, $5, 'Dinithi Fernando (POS Member)', 'member.pos@retail-demo.lk', $6, 'ACTIVE', 'VERIFIED', $7)
       ON CONFLICT ("id") DO NOTHING`,
      [
        ids.userSuperAdminId,
        ids.userAdminColomboId,
        ids.userTeamLeaderPosId,
        ids.userMemberPosId,
        ids.organizationId,
        placeholderHash,
        now,
      ],
    );

    await client.query(
      `INSERT INTO "RoleAssignment" (
         "id", "userId", "assignedByUserId", "role", "status", "effectiveFrom", "reason"
       )
       VALUES
         ($1, $5, NULL, 'SUPER_ADMIN', 'ACTIVE', $9, 'D-051 retail demo initial super admin'),
         ($2, $6, $5, 'ADMIN', 'ACTIVE', $9, 'D-051 Colombo store admin'),
         ($3, $7, $5, 'TEAM_LEADER', 'ACTIVE', $9, 'D-051 POS Sales team leader'),
         ($4, $8, $5, 'MEMBER', 'ACTIVE', $9, 'D-051 POS Sales team member')
       ON CONFLICT ("id") DO NOTHING`,
      [
        ids.roleSuperAdminId,
        ids.roleAdminColomboId,
        ids.roleTeamLeaderPosId,
        ids.roleMemberPosId,
        ids.userSuperAdminId,
        ids.userAdminColomboId,
        ids.userTeamLeaderPosId,
        ids.userMemberPosId,
        now,
      ],
    );

    await client.query(
      `INSERT INTO "RoleAssignmentScope" ("id", "roleAssignmentId", "organizationUnitId", "createdAt")
       VALUES ($1, $2, $3, $4)
       ON CONFLICT ("id") DO NOTHING`,
      [ids.roleScopeAdminColomboId, ids.roleAdminColomboId, ids.ouColomboId, now],
    );

    await client.query(
      `INSERT INTO "TeamLeaderAssignment" (
         "id", "teamId", "teamLeaderUserId", "assignedByUserId", "startAt", "status"
       )
       VALUES ($1, $2, $3, $4, $5, 'ACTIVE')
       ON CONFLICT ("id") DO NOTHING`,
      [
        ids.teamLeaderAssignmentId,
        ids.teamPosSalesId,
        ids.userTeamLeaderPosId,
        ids.userAdminColomboId,
        now,
      ],
    );

    await client.query(
      `INSERT INTO "TeamMembership" (
         "id", "teamId", "memberUserId", "createdByUserId", "startAt", "isPrimary", "status"
       )
       VALUES ($1, $2, $3, $4, $5, true, 'ACTIVE')
       ON CONFLICT ("id") DO NOTHING`,
      [
        ids.teamMembershipId,
        ids.teamPosSalesId,
        ids.userMemberPosId,
        ids.userAdminColomboId,
        now,
      ],
    );

    await client.query(
      `INSERT INTO "AuditEvent" (
         "id", "actorDomain", "systemActorKey", "tenantId", "organizationId",
         "action", "resourceType", "resourceId", "outcome", "reason", "correlationId",
         "metadata", "occurredAt"
       )
       VALUES (
         $1, 'SYSTEM', 'd051-retail-seed', $2, $3,
         'TENANT_D051_FIXTURE_SEEDED', 'Tenant', $2, 'SUCCESS',
         'D-051 Retail & Supermarket disposable fixture seeded', $4,
         '{"domain":"Retail & Supermarket","tenantCode":"RETAIL_LK_DEMO"}'::jsonb, $5
       )
       ON CONFLICT ("id") DO NOTHING`,
      [ids.auditEventId, ids.tenantId, ids.organizationId, ids.correlationId, now],
    );

    await client.query("COMMIT");
    return ids;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

async function runCli() {
  const connectionString = process.env.NUWERAA_TEST_DATABASE_URL;
  const dbName = assertDisposableDatabaseUrl(connectionString);
  const pool = new pg.Pool({ connectionString });
  try {
    const ids = await seedRetailD051Fixture(pool);
    console.log(`[d051-seed] Seeded Retail & Supermarket fixture on disposable DB "${dbName}": tenant=${ids.tenantId}`);
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runCli().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  });
}
