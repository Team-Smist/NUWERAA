import "dotenv/config";
import { randomBytes, scryptSync } from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import pg from "pg";
import { RETAIL_D051_FIXTURE_IDS } from "./retail-d051-fixture.mjs";

const ALLOWED_DEV_DB_NAME = "nuweraa_dev";
const PROTECTED_DB_NAMES = new Set([
  "nuweraa",
  "nuweraa_mvp",
  "nuweraa_audit_test_20261203",
  "postgres",
]);

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const SCRYPT_MAXMEM = 32 * 1024 * 1024;

export const DEV_SEED_IDS = Object.freeze({
  ...RETAIL_D051_FIXTURE_IDS,
  platformOperatorId: "d0510000-0000-4000-8000-000000001001",
  platformRoleAssignmentId: "d0510000-0000-4000-8000-000000001002",
  platformRoleScopeId: "d0510000-0000-4000-8000-000000001003",
  platformAuditEventId: "d0510000-0000-4000-8000-000000001004",
  platformCorrelationId: "d0510000-0000-4000-8000-000000001005",
  tenant2Id: "d0510000-0000-4000-8000-000000002010",
  organization2Id: "d0510000-0000-4000-8000-000000002020",
  subscription2Id: "d0510000-0000-4000-8000-000000002030",
  ou2MainId: "d0510000-0000-4000-8000-000000002101",
  team2CheckoutId: "d0510000-0000-4000-8000-000000002201",
  user2AdminId: "d0510000-0000-4000-8000-000000002301",
  role2AdminId: "d0510000-0000-4000-8000-000000002401",
  role2ScopeAdminId: "d0510000-0000-4000-8000-000000002501",
  auditEvent2Id: "d0510000-0000-4000-8000-000000002801",
  correlation2Id: "d0510000-0000-4000-8000-000000002901",
  // M02 Data Integration (Tenant 1)
  dataSourcePosCsvId: "d0510000-0000-4000-8000-000000003001",
  dataSourceGrantColomboId: "d0510000-0000-4000-8000-000000003002",
  physicalFieldNetSalesId: "d0510000-0000-4000-8000-000000003003",
  semanticVarDailySalesId: "d0510000-0000-4000-8000-000000003004",
  fieldMappingSalesId: "d0510000-0000-4000-8000-000000003005",
  ingestionRunPosId: "d0510000-0000-4000-8000-000000003006",
  dataQualityRuleSalesId: "d0510000-0000-4000-8000-000000003007",
  // M03 KPI Engine (Tenant 1)
  kpiDefDailyRevId: "d0510000-0000-4000-8000-000000004001",
  kpiDefVersion1Id: "d0510000-0000-4000-8000-000000004002",
  kpiFormulaVarId: "d0510000-0000-4000-8000-000000004003",
  kpiAssignmentPosId: "d0510000-0000-4000-8000-000000004004",
  kpiTargetPosId: "d0510000-0000-4000-8000-000000004005",
  kpiObservationPosId: "d0510000-0000-4000-8000-000000004006",
  kpiStatusPosId: "d0510000-0000-4000-8000-000000004007",
  kpiBreachPosId: "d0510000-0000-4000-8000-000000004008",
  // M04 Alerts, Follow-up, Notifications & Export (Tenant 1)
  rootCauseCatPosId: "d0510000-0000-4000-8000-000000005001",
  alertPosId: "d0510000-0000-4000-8000-000000005002",
  alertEscalationPosId: "d0510000-0000-4000-8000-000000005003",
  followUpPosId: "d0510000-0000-4000-8000-000000005004",
  notificationPosId: "d0510000-0000-4000-8000-000000005005",
  exportJobPosId: "d0510000-0000-4000-8000-000000005006",
  // M05 Platform Operations & Advisory AI (Tenant 1 / Platform)
  operationalIncidentId: "d0510000-0000-4000-8000-000000006001",
  anomalyResultPosId: "d0510000-0000-4000-8000-000000006002",
  aiInsightPosId: "d0510000-0000-4000-8000-000000006003",
});

export function assertDevDatabaseUrl(connectionString) {
  if (!connectionString || typeof connectionString !== "string") {
    throw new Error("DATABASE_URL is required for dev seeding.");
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
  if (!dbName || PROTECTED_DB_NAMES.has(dbName.toLowerCase()) || dbName !== ALLOWED_DEV_DB_NAME) {
    throw new Error(`Refusing non-dev database target: "${dbName}". Only "${ALLOWED_DEV_DB_NAME}" is permitted.`);
  }
  const forbiddenParams = new Set(["host", "hostaddr", "dbname", "port", "service"]);
  for (const key of parsed.searchParams.keys()) {
    if (forbiddenParams.has(key.toLowerCase())) {
      throw new Error(`Refusing connection-string override parameter "${key}" in dev DB URL.`);
    }
  }
  return dbName;
}

function hashDevPassword(password) {
  if (
    typeof password !== "string" ||
    password.length < 12 ||
    !/[A-Z]/.test(password) ||
    !/[a-z]/.test(password) ||
    !/[0-9]/.test(password) ||
    !/[^A-Za-z0-9\s]/.test(password)
  ) {
    throw new Error("NUWERAA_DEV_SEED_PASSWORD does not satisfy minimum password policy.");
  }
  const salt = randomBytes(16);
  const derived = scryptSync(password, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: SCRYPT_MAXMEM,
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString("base64url")}$${derived.toString("base64url")}`;
}

/**
 * Idempotently seeds the dedicated local `nuweraa_dev` database across Member 01–05
 * canonical models without modifying protected databases or D-051 CI fixture guards.
 */
export async function seedDevDatabase(pool, options = {}) {
  const ids = DEV_SEED_IDS;
  const now = new Date("2026-12-08T00:00:00.000Z");
  const periodDay = "2026-12-01";
  const devPassword = options.password ?? process.env.NUWERAA_DEV_SEED_PASSWORD ?? "NuweraaDev!2026";
  const passwordHash = hashDevPassword(devPassword);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const identityRes = await client.query(`SELECT current_database() AS db_name`);
    const activeDbName = identityRes?.rows?.[0]?.db_name;
    if (
      typeof activeDbName !== "string" ||
      PROTECTED_DB_NAMES.has(activeDbName.toLowerCase()) ||
      activeDbName !== ALLOWED_DEV_DB_NAME
    ) {
      throw new Error(
        `Refusing to seed non-dev active session database: "${String(activeDbName)}"`,
      );
    }

    // 1. Commercial Plan & D-040-compliant PlanVersion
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
       VALUES ($1, $2, 1, 'MONTHLY', 'USD', NULL, 7, '{}'::jsonb, '{}'::jsonb, $3, 'ACTIVE')
       ON CONFLICT ("id") DO NOTHING`,
      [ids.planVersionId, ids.planId, now],
    );

    // 2. Tenant 1: D-051 Retail & Supermarket (RETAIL_LK_DEMO)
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
         ($1, $5, 'Nimal Perera (Super Admin)', 'superadmin@retail-demo.lk', $6, 'ACTIVE', 'NOT_ENROLLED', $7),
         ($2, $5, 'Kavindi Silva (Colombo Admin)', 'admin.colombo@retail-demo.lk', $6, 'ACTIVE', 'NOT_ENROLLED', $7),
         ($3, $5, 'Kasun Jayawardena (POS Lead)', 'lead.pos@retail-demo.lk', $6, 'ACTIVE', 'NOT_ENROLLED', $7),
         ($4, $5, 'Dinithi Fernando (POS Member)', 'member.pos@retail-demo.lk', $6, 'ACTIVE', 'NOT_ENROLLED', $7)
       ON CONFLICT ("id") DO NOTHING`,
      [
        ids.userSuperAdminId,
        ids.userAdminColomboId,
        ids.userTeamLeaderPosId,
        ids.userMemberPosId,
        ids.organizationId,
        passwordHash,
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

    // 3. M02 Data Integration (Tenant 1)
    await client.query(
      `INSERT INTO "DataSource" (
         "id", "organizationId", "name", "connectorType", "lifecycleState",
         "connectionConfig", "createdByUserId", "activatedByUserId", "createdAt", "activatedAt"
       )
       VALUES (
         $1, $2, 'Colombo POS Daily CSV', 'CSV', 'ACTIVE',
         '{"delimiter":",","encoding":"utf-8"}'::jsonb, $3, $3, $4, $4
       )
       ON CONFLICT ("id") DO NOTHING`,
      [ids.dataSourcePosCsvId, ids.organizationId, ids.userAdminColomboId, now],
    );

    await client.query(
      `INSERT INTO "DataSourceAccessGrant" (
         "id", "dataSourceId", "organizationUnitId", "teamId", "grantedByRoleAssignmentId",
         "status", "effectiveFrom"
       )
       VALUES ($1, $2, $3, NULL, $4, 'ACTIVE', $5)
       ON CONFLICT ("id") DO NOTHING`,
      [
        ids.dataSourceGrantColomboId,
        ids.dataSourcePosCsvId,
        ids.ouColomboId,
        ids.roleAdminColomboId,
        now,
      ],
    );

    await client.query(
      `INSERT INTO "PhysicalField" (
         "id", "dataSourceId", "namespaceName", "tableName", "fieldName",
         "physicalDataType", "schemaVersion", "discoveredAt"
       )
       VALUES ($1, $2, 'csv', 'pos_daily_sales', 'net_sales_lkr', 'DECIMAL(20,6)', 1, $3)
       ON CONFLICT ("id") DO NOTHING`,
      [ids.physicalFieldNetSalesId, ids.dataSourcePosCsvId, now],
    );

    await client.query(
      `INSERT INTO "SemanticVariable" (
         "id", "organizationId", "code", "name", "dataType", "description", "status", "createdAt"
       )
       VALUES (
         $1, $2, 'DAILY_NET_SALES', 'Daily Net Sales', 'NUMERIC',
         'Total daily net POS revenue in LKR', 'ACTIVE', $3
       )
       ON CONFLICT ("id") DO NOTHING`,
      [ids.semanticVarDailySalesId, ids.organizationId, now],
    );

    await client.query(
      `INSERT INTO "FieldMapping" (
         "id", "physicalFieldId", "semanticVariableId", "createdByUserId",
         "version", "mappingStatus", "effectiveFrom"
       )
       VALUES ($1, $2, $3, $4, 1, 'ACTIVE', $5)
       ON CONFLICT ("id") DO NOTHING`,
      [
        ids.fieldMappingSalesId,
        ids.physicalFieldNetSalesId,
        ids.semanticVarDailySalesId,
        ids.userAdminColomboId,
        now,
      ],
    );

    await client.query(
      `INSERT INTO "IngestionRun" (
         "id", "dataSourceId", "startedByUserId", "runMode", "startedAt", "completedAt",
         "status", "recordsRead", "recordsAccepted", "recordsRejected"
       )
       VALUES ($1, $2, $3, 'MANUAL', $4, $4, 'COMPLETED', 1250, 1250, 0)
       ON CONFLICT ("id") DO NOTHING`,
      [ids.ingestionRunPosId, ids.dataSourcePosCsvId, ids.userAdminColomboId, now],
    );

    await client.query(
      `INSERT INTO "DataQualityRule" (
         "id", "dataSourceId", "createdByUserId", "ruleType", "configuration",
         "version", "status", "createdAt"
       )
       VALUES (
         $1, $2, $3, 'COMPLETENESS', '{"field":"net_sales_lkr","minNonNullRatio":1.0}'::jsonb,
         1, 'ACTIVE', $4
       )
       ON CONFLICT ("id") DO NOTHING`,
      [ids.dataQualityRuleSalesId, ids.dataSourcePosCsvId, ids.userAdminColomboId, now],
    );

    // 4. M03 KPI Engine (Tenant 1)
    await client.query(
      `INSERT INTO "KPIDefinition" (
         "id", "organizationId", "createdByUserId", "code", "name",
         "businessDefinition", "unit", "status", "createdAt"
       )
       VALUES (
         $1, $2, $3, 'POS_DAILY_REV', 'Daily POS Revenue',
         'Sum of net daily POS sales against store target', 'LKR', 'ACTIVE', $4
       )
       ON CONFLICT ("id") DO NOTHING`,
      [ids.kpiDefDailyRevId, ids.organizationId, ids.userTeamLeaderPosId, now],
    );

    await client.query(
      `INSERT INTO "KPIDefinitionVersion" (
         "id", "kpiDefinitionId", "versionNo", "formulaDsl", "aggregation",
         "effectiveFrom", "status"
       )
       VALUES ($1, $2, 1, 'SUM(DAILY_NET_SALES)', 'SUM', $3, 'ACTIVE')
       ON CONFLICT ("id") DO NOTHING`,
      [ids.kpiDefVersion1Id, ids.kpiDefDailyRevId, now],
    );

    await client.query(
      `INSERT INTO "KPIFormulaVariable" (
         "id", "definitionVersionId", "semanticVariableId", "variableAlias", "isRequired"
       )
       VALUES ($1, $2, $3, 'DAILY_NET_SALES', true)
       ON CONFLICT ("id") DO NOTHING`,
      [ids.kpiFormulaVarId, ids.kpiDefVersion1Id, ids.semanticVarDailySalesId],
    );

    await client.query(
      `INSERT INTO "KPIAssignment" (
         "id", "organizationId", "kpiDefinitionId", "targetTeamId",
         "targetType", "createdByUserId", "status", "effectiveFrom"
       )
       VALUES ($1, $2, $3, $4, 'TEAM', $5, 'ACTIVE', $6)
       ON CONFLICT ("id") DO NOTHING`,
      [
        ids.kpiAssignmentPosId,
        ids.organizationId,
        ids.kpiDefDailyRevId,
        ids.teamPosSalesId,
        ids.userTeamLeaderPosId,
        now,
      ],
    );

    await client.query(
      `INSERT INTO "KPITarget" (
         "id", "assignmentId", "versionNo", "targetValue", "thresholdMode",
         "comparisonOperator", "direction", "warningThreshold", "criticalThreshold",
         "inclusive", "thresholdUnit", "effectiveFrom"
       )
       VALUES (
         $1, $2, 1, 500000.000000, 'ABSOLUTE',
         '>=', 'HIGHER_IS_BETTER', 450000.000000, 400000.000000,
         true, 'LKR', $3
       )
       ON CONFLICT ("id") DO NOTHING`,
      [ids.kpiTargetPosId, ids.kpiAssignmentPosId, now],
    );

    await client.query(
      `INSERT INTO "KPIObservation" (
         "id", "assignmentId", "definitionVersionId", "targetId", "periodType",
         "periodStart", "periodEnd", "value", "calculationOutcome",
         "dataFreshness", "calculatedAt", "configVersion"
       )
       VALUES (
         $1, $2, $3, $4, 'DAILY',
         $5::date, $5::date, 385000.000000, 'SUCCESS',
         'FRESH', $6, 'v1.0.0'
       )
       ON CONFLICT ("id") DO NOTHING`,
      [
        ids.kpiObservationPosId,
        ids.kpiAssignmentPosId,
        ids.kpiDefVersion1Id,
        ids.kpiTargetPosId,
        periodDay,
        now,
      ],
    );

    await client.query(
      `INSERT INTO "KPIStatus" (
         "id", "assignmentId", "observationId", "targetId", "periodType",
         "periodStart", "periodEnd", "status", "configVersion", "evaluatedAt"
       )
       VALUES ($1, $2, $3, $4, 'DAILY', $5::date, $5::date, 'CRITICAL', 'v1.0.0', $6)
       ON CONFLICT ("id") DO NOTHING`,
      [
        ids.kpiStatusPosId,
        ids.kpiAssignmentPosId,
        ids.kpiObservationPosId,
        ids.kpiTargetPosId,
        periodDay,
        now,
      ],
    );

    await client.query(
      `INSERT INTO "KPIBreach" (
         "id", "observationId", "targetId", "breachType", "detectedAt", "configVersion"
       )
       VALUES ($1, $2, $3, 'CRITICAL', $4, 'v1.0.0')
       ON CONFLICT ("id") DO NOTHING`,
      [ids.kpiBreachPosId, ids.kpiObservationPosId, ids.kpiTargetPosId, now],
    );

    // 5. M04 Alerts, Escalation, Follow-Up, Notification & ExportJob (Tenant 1)
    await client.query(
      `INSERT INTO "RootCauseCategory" (
         "id", "organizationId", "createdByUserId", "name", "isDefault", "status", "createdAt"
       )
       VALUES ($1, $2, $3, 'POS Terminal Downtime', true, 'ACTIVE', $4)
       ON CONFLICT ("id") DO NOTHING`,
      [ids.rootCauseCatPosId, ids.organizationId, ids.userTeamLeaderPosId, now],
    );

    await client.query(
      `INSERT INTO "Alert" (
         "id", "assignmentId", "observationId", "kpiBreachId", "acknowledgedByUserId",
         "lifecycleState", "createdAt", "acknowledgedAt", "escalationLevel", "followUpRequired"
       )
       VALUES ($1, $2, $3, $4, $5, 'ACKNOWLEDGED', $6, $6, 1, true)
       ON CONFLICT ("id") DO NOTHING`,
      [
        ids.alertPosId,
        ids.kpiAssignmentPosId,
        ids.kpiObservationPosId,
        ids.kpiBreachPosId,
        ids.userTeamLeaderPosId,
        now,
      ],
    );

    await client.query(
      `INSERT INTO "AlertEscalation" (
         "id", "alertId", "recipientUserId", "coverageAssignmentId",
         "escalationLevel", "escalatedAt", "reason"
       )
       VALUES ($1, $2, $3, NULL, 1, $4, 'Critical daily POS revenue breach')
       ON CONFLICT ("id") DO NOTHING`,
      [ids.alertEscalationPosId, ids.alertPosId, ids.userAdminColomboId, now],
    );

    await client.query(
      `INSERT INTO "FollowUpRecord" (
         "id", "alertId", "updatedByUserId", "status", "summary", "requiredForResolution", "updatedAt"
       )
       VALUES (
         $1, $2, $3, 'IN_PROGRESS',
         'Investigating lane 2 POS settlement delay with store supervisor', true, $4
       )
       ON CONFLICT ("id") DO NOTHING`,
      [ids.followUpPosId, ids.alertPosId, ids.userMemberPosId, now],
    );

    await client.query(
      `INSERT INTO "Notification" (
         "id", "recipientUserId", "recipientPlatformOperatorId", "notificationType",
         "title", "bodySummary", "createdAt"
       )
       VALUES (
         $1, $2, NULL, 'KPI_CRITICAL_ALERT',
         'Daily POS Revenue below critical threshold',
         'Colombo POS Sales Team recorded 385,000 LKR vs 400,000 LKR critical threshold', $3
       )
       ON CONFLICT ("id") DO NOTHING`,
      [ids.notificationPosId, ids.userTeamLeaderPosId, now],
    );

    await client.query(
      `INSERT INTO "ExportJob" (
         "id", "organizationId", "requestedByUserId", "format", "status",
         "requestedRowLimit", "actualRowCount", "scopeSnapshot", "createdAt", "completedAt"
       )
       VALUES (
         $1, $2, $3, 'CSV', 'COMPLETED',
         1000, 1, '{"organizationUnit":"Colombo Flagship Store"}'::jsonb, $4, $4
       )
       ON CONFLICT ("id") DO NOTHING`,
      [ids.exportJobPosId, ids.organizationId, ids.userTeamLeaderPosId, now],
    );

    // 6. M05 Platform Operations & Advisory AI (strictly advisory per D-049)
    await client.query(
      `INSERT INTO "AnomalyDetectionResult" (
         "id", "observationId", "method", "baselineObservationCount",
         "minimumHistoryRequired", "modifiedZScore", "threshold", "verdict", "reasonCode", "detectedAt"
       )
       VALUES (
         $1, $2, 'ROLLING_MEDIAN_MAD', 21,
         20, -3.750000, 3.5000, 'ANOMALY', 'BELOW_ROLLING_BASELINE', $3
       )
       ON CONFLICT ("id") DO NOTHING`,
      [ids.anomalyResultPosId, ids.kpiObservationPosId, now],
    );

    await client.query(
      `INSERT INTO "AIInsight" (
         "id", "organizationId", "requestedByUserId", "insightType",
         "provider", "model", "promptVersion", "generatedOutput", "limitations", "createdAt"
       )
       VALUES (
         $1, $2, $3, 'ANOMALY_EXPLANATION',
         'openai', 'gpt-4o-mini', 'v1.0-advisory',
         'Advisory summary: Daily POS revenue dropped 23% below target on 2026-12-01.',
         'Advisory only (D-049); verify POS settlement logs before taking action.', $4
       )
       ON CONFLICT ("id") DO NOTHING`,
      [ids.aiInsightPosId, ids.organizationId, ids.userTeamLeaderPosId, now],
    );

    // 7. AuditEvent for Tenant 1 dev seed
    await client.query(
      `INSERT INTO "AuditEvent" (
         "id", "actorDomain", "systemActorKey", "tenantId", "organizationId",
         "action", "resourceType", "resourceId", "outcome", "reason", "correlationId",
         "metadata", "occurredAt"
       )
       VALUES (
         $1, 'SYSTEM', 'd051-retail-dev-seed', $2, $3,
         'TENANT_D051_FIXTURE_SEEDED', 'Tenant', $2, 'SUCCESS',
         'D-051 Retail & Supermarket dev fixture seeded', $4,
         '{"domain":"Retail & Supermarket","tenantCode":"RETAIL_LK_DEMO"}'::jsonb, $5
       )
       ON CONFLICT ("id") DO NOTHING`,
      [ids.auditEventId, ids.tenantId, ids.organizationId, ids.correlationId, now],
    );

    // 8. PlatformOperator + OperationalIncident (separate identity domain)
    await client.query(
      `INSERT INTO "PlatformOperator" (
         "id", "displayName", "email", "passwordHash", "accountStatus", "mfaStatus", "createdAt"
       )
       VALUES ($1, 'NUWERAA Platform Super Admin', 'platform.superadmin@nuweraa.local', $2, 'ACTIVE', 'NOT_ENROLLED', $3)
       ON CONFLICT ("id") DO NOTHING`,
      [ids.platformOperatorId, passwordHash, now],
    );

    await client.query(
      `INSERT INTO "PlatformRoleAssignment" (
         "id", "platformOperatorId", "assignedByOperatorId", "role", "status", "effectiveFrom"
       )
       VALUES ($1, $2, NULL, 'PLATFORM_SUPER_ADMIN', 'ACTIVE', $3)
       ON CONFLICT ("id") DO NOTHING`,
      [ids.platformRoleAssignmentId, ids.platformOperatorId, now],
    );

    await client.query(
      `INSERT INTO "PlatformRoleAssignmentScope" (
         "id", "platformRoleAssignmentId", "tenantId", "scopeType", "createdAt"
       )
       VALUES ($1, $2, NULL, 'PLATFORM', $3)
       ON CONFLICT ("id") DO NOTHING`,
      [ids.platformRoleScopeId, ids.platformRoleAssignmentId, now],
    );

    await client.query(
      `INSERT INTO "OperationalIncident" (
         "id", "acknowledgedByOperatorId", "serviceName", "severity", "status", "title", "openedAt"
       )
       VALUES (
         $1, $2, 'nuweraa-worker', 'LOW', 'ACKNOWLEDGED',
         'Sample dev worker heartbeat lag rehearsal', $3
       )
       ON CONFLICT ("id") DO NOTHING`,
      [ids.operationalIncidentId, ids.platformOperatorId, now],
    );

    await client.query(
      `INSERT INTO "AuditEvent" (
         "id", "actorDomain", "systemActorKey", "tenantId", "organizationId",
         "action", "resourceType", "resourceId", "outcome", "reason", "correlationId",
         "metadata", "occurredAt"
       )
       VALUES (
         $1, 'SYSTEM', 'd051-retail-dev-seed', NULL, NULL,
         'PLATFORM_OPERATOR_DEV_SEEDED', 'PlatformOperator', $2, 'SUCCESS',
         'Development PlatformOperator seeded', $3,
         '{"role":"PLATFORM_SUPER_ADMIN"}'::jsonb, $4
       )
       ON CONFLICT ("id") DO NOTHING`,
      [ids.platformAuditEventId, ids.platformOperatorId, ids.platformCorrelationId, now],
    );

    // 9. Tenant 2: Isolated second tenant (GROCERY_KANDY_DEV)
    await client.query(
      `INSERT INTO "Tenant" ("id", "tenantCode", "contactEmail", "lifecycleState", "createdAt", "activatedAt")
       VALUES ($1, 'GROCERY_KANDY_DEV', 'ops@kandy-fresh.lk', 'ACTIVE', $2, $2)
       ON CONFLICT ("id") DO NOTHING`,
      [ids.tenant2Id, now],
    );

    await client.query(
      `INSERT INTO "Organization" ("id", "tenantId", "name", "industry", "timezone", "status", "createdAt")
       VALUES ($1, $2, 'Kandy Fresh Grocers Pvt Ltd', 'Retail & Supermarket', 'Asia/Colombo', 'ACTIVE', $3)
       ON CONFLICT ("id") DO NOTHING`,
      [ids.organization2Id, ids.tenant2Id, now],
    );

    await client.query(
      `INSERT INTO "Subscription" (
         "id", "tenantId", "planVersionId", "status", "startedAt", "cancelAtPeriodEnd"
       )
       VALUES ($1, $2, $3, 'ACTIVE', $4, false)
       ON CONFLICT ("id") DO NOTHING`,
      [ids.subscription2Id, ids.tenant2Id, ids.planVersionId, now],
    );

    await client.query(
      `INSERT INTO "OrganizationUnit" ("id", "organizationId", "parentUnitId", "name", "unitType", "status", "createdAt")
       VALUES ($1, $2, NULL, 'Kandy Main Branch', 'HEAD_OFFICE', 'ACTIVE', $3)
       ON CONFLICT ("id") DO NOTHING`,
      [ids.ou2MainId, ids.organization2Id, now],
    );

    await client.query(
      `INSERT INTO "Team" ("id", "organizationId", "organizationUnitId", "name", "status", "createdAt")
       VALUES ($1, $2, $3, 'Checkout Team', 'ACTIVE', $4)
       ON CONFLICT ("id") DO NOTHING`,
      [ids.team2CheckoutId, ids.organization2Id, ids.ou2MainId, now],
    );

    await client.query(
      `INSERT INTO "User" (
         "id", "organizationId", "displayName", "email", "passwordHash",
         "accountStatus", "mfaStatus", "createdAt"
       )
       VALUES ($1, $2, 'Saman Kumara (Kandy Admin)', 'admin@kandy-fresh.lk', $3, 'ACTIVE', 'NOT_ENROLLED', $4)
       ON CONFLICT ("id") DO NOTHING`,
      [ids.user2AdminId, ids.organization2Id, passwordHash, now],
    );

    await client.query(
      `INSERT INTO "RoleAssignment" (
         "id", "userId", "assignedByUserId", "role", "status", "effectiveFrom", "reason"
       )
       VALUES ($1, $2, NULL, 'ADMIN', 'ACTIVE', $3, 'Second tenant isolated admin')
       ON CONFLICT ("id") DO NOTHING`,
      [ids.role2AdminId, ids.user2AdminId, now],
    );

    await client.query(
      `INSERT INTO "RoleAssignmentScope" ("id", "roleAssignmentId", "organizationUnitId", "createdAt")
       VALUES ($1, $2, $3, $4)
       ON CONFLICT ("id") DO NOTHING`,
      [ids.role2ScopeAdminId, ids.role2AdminId, ids.ou2MainId, now],
    );

    await client.query(
      `INSERT INTO "AuditEvent" (
         "id", "actorDomain", "systemActorKey", "tenantId", "organizationId",
         "action", "resourceType", "resourceId", "outcome", "reason", "correlationId",
         "metadata", "occurredAt"
       )
       VALUES (
         $1, 'SYSTEM', 'd051-retail-dev-seed', $2, $3,
         'TENANT_DEV_ISOLATION_SEEDED', 'Tenant', $2, 'SUCCESS',
         'Second tenant dev fixture seeded', $4,
         '{"tenantCode":"GROCERY_KANDY_DEV"}'::jsonb, $5
       )
       ON CONFLICT ("id") DO NOTHING`,
      [ids.auditEvent2Id, ids.tenant2Id, ids.organization2Id, ids.correlation2Id, now],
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
  const connectionString = process.env.DATABASE_URL;
  const dbName = assertDevDatabaseUrl(connectionString);
  const pool = new pg.Pool({ connectionString });
  try {
    const ids = await seedDevDatabase(pool);
    console.log(
      `[dev-seed] Idempotently seeded "${dbName}": tenant1=${ids.tenantId}, tenant2=${ids.tenant2Id}, platformOperator=${ids.platformOperatorId}`,
    );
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
