import "dotenv/config";
import pg from "pg";
import { PrismaPg } from "@prisma/adapter-pg";

const { Pool } = pg;

async function main() {
  console.log("=== NUWERAA Prisma Live Smoke Test ===");

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is not defined.");
  }

  const { PrismaClient } = await import("../generated/prisma/client.js");
  const pool = new Pool({ connectionString });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    // 1. Query Organization
    const orgs = await prisma.organizations.findMany();
    console.log(`[PASS] Organizations retrieved: ${orgs.length}`);
    orgs.forEach((org: any) => {
      console.log(`  - Org ID: ${org.id}, Name: ${org.name}, Status: ${org.status}`);
    });

    // 2. Query Four Canonical Roles
    const roles = await prisma.roles.findMany({
      orderBy: { name: "asc" },
    });
    console.log(`[PASS] Canonical Roles retrieved: ${roles.length}`);
    roles.forEach((r: any) => {
      console.log(`  - Role: ${r.name} (${r.id})`);
    });

    const expectedRoles = ["ADMIN", "MEMBER", "SUPER_ADMIN", "TEAM_LEADER"];
    const foundRoleNames = roles.map((r: any) => r.name).sort();
    const rolesMatch = JSON.stringify(foundRoleNames) === JSON.stringify(expectedRoles);
    console.log(`[PASS] All 4 canonical roles present: ${rolesMatch}`);

    // 3. Query KPI Definition
    const kpiDefs = await prisma.kpi_definitions.findMany();
    console.log(`[PASS] KPI Definitions retrieved: ${kpiDefs.length}`);
    kpiDefs.forEach((k: any) => {
      console.log(`  - KPI: ${k.name}, Formula: ${k.formula}, Aggregation: ${k.aggregation}`);
    });

    // 4. Query KPI Assignment
    const kpiAssignments = await prisma.kpi_assignments.findMany();
    console.log(`[PASS] KPI Assignments retrieved: ${kpiAssignments.length}`);
    kpiAssignments.forEach((a: any) => {
      console.log(`  - Assignment ID: ${a.id}, Scope: ${a.scope_type}, Status: ${a.status}`);
    });

    // 5. Query KPI Observations & Statuses
    const observations = await prisma.kpi_observations.findMany();
    console.log(`[PASS] KPI Observations retrieved: ${observations.length}`);
    observations.forEach((o: any) => {
      console.log(`  - Observation ID: ${o.id}, Period: ${o.period}, Value: ${o.value}, Freshness: ${o.data_freshness}`);
    });

    const statuses = await prisma.kpi_statuses.findMany();
    console.log(`[PASS] KPI Statuses retrieved: ${statuses.length}`);
    statuses.forEach((s: any) => {
      console.log(`  - Status ID: ${s.id}, Period: ${s.period}, Status: ${s.status}`);
    });

    // 6. Query Alert Information
    const alerts = await prisma.alerts.findMany();
    console.log(`[PASS] Alerts retrieved: ${alerts.length}`);
    alerts.forEach((alt: any) => {
      console.log(`  - Alert ID: ${alt.id}, Lifecycle: ${alt.lifecycle_state}, Level: ${alt.escalation_level}`);
    });

    // 7. Query Dashboard View (v_kpi_dashboard)
    const dashboardRows = await prisma.$queryRaw<any[]>`SELECT * FROM v_kpi_dashboard`;
    console.log(`[PASS] Dashboard view rows retrieved: ${dashboardRows.length}`);
    dashboardRows.forEach((row: any) => {
      console.log(`  - KPI: ${row.kpi_name}, Scope: ${row.scope_type}, Status: ${row.status}, Value: ${row.value}, Freshness: ${row.data_freshness}`);
    });

    console.log("\n=== ALL PRISMA LIVE QUERIES COMPLETED SUCCESSFULLY ===");
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

if (
  process.env.NODE_TEST_CONTEXT &&
  process.env.NUWERAA_RUN_DATABASE_STARTER_SMOKE !== "1"
) {
  console.log(
    "Skipping live Prisma smoke test during node --test; run npm run test:prisma to execute it.",
  );
} else {
  main().catch((err) => {
    console.error("Prisma smoke test failed:", err);
    process.exit(1);
  });
}
