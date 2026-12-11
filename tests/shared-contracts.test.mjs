import test from "node:test";
import assert from "node:assert/strict";
import {
  // Core
  API_VERSION,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  normalizePageRequest,
  createPageResponse,
  // Auth
  CUSTOMER_ROLES,
  PLATFORM_ROLES,
  PERMISSION_CODES,
  INVITATION_TTL_HOURS,
  RECOVERY_ACTION_TTL_MINUTES,
  AUTH_ERROR_CODES,
  canCustomerRoleInviteTarget,
  canPlatformRoleInviteTarget,
  getDefaultPermissionsForCustomerRole,
  getDefaultPermissionsForPlatformRole,
  // Tenancy
  TENANT_LIFECYCLE_STATES,
  PERMANENT_TENANT_DELETION_EXECUTION_STATE,
  isPermanentTenantDeletionExecutionEnabled,
  canTransitionTenantLifecycle,
  isAllowedWhenTenantSuspended,
  isTenantOperationalForMutation,
  isTenantReadableByCustomer,
  maskSuspendedTenantPayload,
  D033_WITHHELD_VALUE,
  D033_MASKED_VALUE,
  resolveDescendantOrganizationUnitIds,
  // Audit v1.6.1
  validateAuditEventEnvelope,
  // Data Sources (PR #40 hardened + D-05)
  MAX_SAFE_REGEX_LENGTH,
  validateSafeRegexPattern,
  parseSimpleCsv,
  CsvParseError,
  redactSensitiveValue,
  redactSensitiveString,
  REDACTED_VALUE,
  validateFieldMappings,
  applyFieldMapping,
  executeValidationSuite,
  evaluateDataSourceActivationGate,
  DEFAULT_DATA_QUALITY_POLICY,
  evaluateSemanticBatchKpiEligibility,
  // Alerts (PR #37 hardened + D-07)
  transitionAlert,
  AlertLifecycleError,
  // KPI & Billing Facts (D-06, D-10, D-040)
  KPI_STATUS_CODES,
  KPI_CALCULATION_OUTCOMES,
  KPI_PERIOD_TYPES,
  KPI_THRESHOLD_MODES,
  KPI_DECIMAL_PRECISION,
  TRIAL_DURATION_DAYS,
  PAYMENT_GRACE_PERIOD_DAYS,
  BILLING_CURRENCY_CODE,
  evaluateSubscriptionAccessMode,
  // Operations & Advisory AI (D-09, D-11)
  DEPENDENCY_HEALTH_STATES,
  evaluateReadinessStatus,
  PLATFORM_OPERATIONAL_ACTIONS,
  isAllowlistedPlatformOperationalAction,
  isPlatformOperationalActionAllowed,
  OPERATIONAL_INCIDENT_SERVICES,
  OPERATIONAL_INCIDENT_SEVERITIES,
  OPERATIONAL_INCIDENT_ACTIONS,
  isAllowlistedIncidentService,
  isValidIncidentSeverity,
  isAllowlistedIncidentAction,
  isPlatformIncidentMutationAllowed,
  canTransitionOperationalIncident,
  ANOMALY_DETECTION_POLICY,
  sanitizeAiContextPayload,
  validateAdvisoryAiResponse,
} from "../packages/shared/dist/index.js";

/* -------------------------------------------------------------------------- */
/* 1. Core Contracts                                                          */
/* -------------------------------------------------------------------------- */

test("core: shared API contract version and pagination normalization", () => {
  assert.equal(API_VERSION, "v1");
  assert.deepEqual(normalizePageRequest(), { page: 1, pageSize: DEFAULT_PAGE_SIZE });
  assert.deepEqual(normalizePageRequest({ page: -3, pageSize: 500 }), {
    page: 1,
    pageSize: MAX_PAGE_SIZE,
  });

  const page = createPageResponse(["a", "b"], 5, { page: 1, pageSize: 2 });
  assert.equal(page.totalPages, 3);
  assert.equal(page.hasNextPage, true);
});

/* -------------------------------------------------------------------------- */
/* 2. AuthN / AuthZ Contracts (D-02, D-08, Issue #45, MFA-T-08/09)            */
/* -------------------------------------------------------------------------- */

test("auth: customer and platform roles and permissions remain strictly separate", () => {
  assert.deepEqual(CUSTOMER_ROLES, ["SUPER_ADMIN", "ADMIN", "TEAM_LEADER", "MEMBER"]);
  assert.deepEqual(PLATFORM_ROLES, ["PLATFORM_SUPER_ADMIN", "SUPPORT_AGENT", "OPERATIONS_AGENT"]);
  assert.equal(CUSTOMER_ROLES.includes("SUPPORT_AGENT"), false);
  assert.equal(PLATFORM_ROLES.includes("SUPER_ADMIN"), false);
  assert.deepEqual(PERMISSION_CODES, [
    "VIEW",
    "CREATE",
    "UPDATE",
    "DELETE",
    "EXPORT",
    "ASSIGN",
    "APPROVE",
    "ADMINISTER",
  ]);
  assert.equal(INVITATION_TTL_HOURS, 24);
  assert.equal(RECOVERY_ACTION_TTL_MINUTES, 30);
  assert.equal(AUTH_ERROR_CODES.includes("IDENTITY_DOMAIN_MISMATCH"), true);
});

test("auth: role invitation ceilings enforce MFA-T-08 and MFA-T-09", () => {
  // Customer SUPER_ADMIN can invite Co-Super Admin and lower customer roles
  assert.equal(canCustomerRoleInviteTarget("SUPER_ADMIN", "SUPER_ADMIN"), true);
  assert.equal(canCustomerRoleInviteTarget("SUPER_ADMIN", "ADMIN"), true);
  assert.equal(canCustomerRoleInviteTarget("SUPER_ADMIN", "TEAM_LEADER"), true);
  assert.equal(canCustomerRoleInviteTarget("SUPER_ADMIN", "MEMBER"), true);

  // ADMIN can invite ADMIN/TEAM_LEADER/MEMBER within scope, NEVER SUPER_ADMIN (MFA-T-09)
  assert.equal(canCustomerRoleInviteTarget("ADMIN", "SUPER_ADMIN"), false);
  assert.equal(canCustomerRoleInviteTarget("ADMIN", "ADMIN"), true);
  assert.equal(canCustomerRoleInviteTarget("ADMIN", "TEAM_LEADER"), true);
  assert.equal(canCustomerRoleInviteTarget("ADMIN", "MEMBER"), true);

  // TEAM_LEADER and MEMBER cannot invite any role
  for (const role of CUSTOMER_ROLES) {
    assert.equal(canCustomerRoleInviteTarget("TEAM_LEADER", role), false);
    assert.equal(canCustomerRoleInviteTarget("MEMBER", role), false);
  }

  // Platform invitation ceiling
  assert.equal(canPlatformRoleInviteTarget("PLATFORM_SUPER_ADMIN", "SUPPORT_AGENT"), true);
  assert.equal(canPlatformRoleInviteTarget("PLATFORM_SUPER_ADMIN", "OPERATIONS_AGENT"), true);
  assert.equal(canPlatformRoleInviteTarget("SUPPORT_AGENT", "SUPPORT_AGENT"), false);
  assert.equal(canPlatformRoleInviteTarget("OPERATIONS_AGENT", "OPERATIONS_AGENT"), false);

  assert.equal(getDefaultPermissionsForCustomerRole("SUPER_ADMIN").includes("APPROVE"), true);
  assert.equal(getDefaultPermissionsForCustomerRole("MEMBER").includes("ADMINISTER"), false);
  assert.equal(getDefaultPermissionsForPlatformRole("OPERATIONS_AGENT").includes("DELETE"), false);
});

/* -------------------------------------------------------------------------- */
/* 3. Tenancy, D-033 Masking, D-035 Deletion Gate & D-042 Lifecycle           */
/* -------------------------------------------------------------------------- */

test("tenancy: D-042 lifecycle enforces terminal DEACTIVATED and suspension restoration rules", () => {
  assert.deepEqual(TENANT_LIFECYCLE_STATES, [
    "PENDING",
    "PROVISIONING",
    "ACTIVE",
    "SUSPENDED",
    "DEACTIVATED",
  ]);
  assert.equal(canTransitionTenantLifecycle("PENDING", "PROVISIONING"), true);
  assert.equal(canTransitionTenantLifecycle("PROVISIONING", "ACTIVE"), true);
  assert.equal(canTransitionTenantLifecycle("ACTIVE", "SUSPENDED"), true);

  // Payment suspension can be restored by verified payment & eligibility
  assert.equal(
    canTransitionTenantLifecycle("SUSPENDED", "ACTIVE", {
      suspensionReason: "PAYMENT_FAILURE",
      paymentVerifiedAndEligible: true,
    }),
    true,
  );
  // Platform-policy suspension CANNOT be auto-reversed by payment alone
  assert.equal(
    canTransitionTenantLifecycle("SUSPENDED", "ACTIVE", {
      suspensionReason: "PLATFORM_POLICY",
      paymentVerifiedAndEligible: true,
    }),
    false,
  );
  assert.equal(
    canTransitionTenantLifecycle("SUSPENDED", "ACTIVE", {
      suspensionReason: "PLATFORM_POLICY",
      restoredByPlatformSuperAdmin: true,
    }),
    true,
  );

  // DEACTIVATED is strictly terminal (D-042)
  for (const target of TENANT_LIFECYCLE_STATES) {
    assert.equal(canTransitionTenantLifecycle("DEACTIVATED", target), false);
  }
});

test("tenancy: D-033 suspended read-surface, PII/secret masking, D-035 gate, and descendant OU expansion", () => {
  assert.equal(PERMANENT_TENANT_DELETION_EXECUTION_STATE, "BLOCKED_UNTIL_RETENTION_POLICY_APPROVED");
  assert.equal(isPermanentTenantDeletionExecutionEnabled(), false);

  assert.equal(isTenantOperationalForMutation("ACTIVE"), true);
  assert.equal(isTenantOperationalForMutation("SUSPENDED"), false);
  assert.equal(isTenantReadableByCustomer("SUSPENDED"), true);
  assert.equal(isTenantReadableByCustomer("DEACTIVATED"), false);

  assert.equal(isAllowedWhenTenantSuspended("KPI_VALUES"), true);
  assert.equal(isAllowedWhenTenantSuspended("DATA_QUALITY_SUMMARY"), true);
  assert.equal(isAllowedWhenTenantSuspended("EXPORT"), false);
  assert.equal(isAllowedWhenTenantSuspended("AI_REQUEST"), false);

  const masked = maskSuspendedTenantPayload({
    kpiCode: "RETAIL_GROSS_MARGIN",
    kpiValue: "42.150000",
    ownerFullName: "Kasun Perera",
    contactEmail: "kasun@retail.example.lk",
    phoneNumber: "+94771234567",
    nationalId: "199912345678",
    rawSourceRecords: [{ sku: "A1", price: 100 }],
    totpSecret: "JBSWY3DPEHPK3PXP",
  });
  assert.equal(masked.kpiValue, "42.150000");
  assert.equal(masked.ownerFullName, "K***");
  assert.equal(masked.contactEmail, "k***@***.lk");
  assert.equal(masked.phoneNumber, D033_MASKED_VALUE);
  assert.equal(masked.nationalId, D033_MASKED_VALUE);
  assert.equal(masked.rawSourceRecords, D033_WITHHELD_VALUE);
  assert.equal(masked.totpSecret, D033_WITHHELD_VALUE);

  const units = [
    { id: "ou-root", parentOrganizationUnitId: null },
    { id: "ou-west", parentOrganizationUnitId: "ou-root" },
    { id: "ou-colombo", parentOrganizationUnitId: "ou-west" },
    { id: "ou-north", parentOrganizationUnitId: "ou-root" },
  ];
  assert.deepEqual(resolveDescendantOrganizationUnitIds(["ou-west"], units), [
    "ou-west",
    "ou-colombo",
  ]);
});

/* -------------------------------------------------------------------------- */
/* 4. AuditEvent v1.6.1 Envelope Validation (D-04, D-044)                     */
/* -------------------------------------------------------------------------- */

test("audit v1.6.1: validates CUSTOMER, PLATFORM (global/scoped), and SYSTEM (with optional actorUserId)", () => {
  // Valid CUSTOMER event
  const customerOk = validateAuditEventEnvelope(
    {
      actorDomain: "CUSTOMER",
      actorUserId: "usr-1",
      tenantId: "ten-1",
      organizationId: "org-1",
      action: "ALERT_ACKNOWLEDGED",
      resourceType: "Alert",
      resourceId: "alt-1",
      outcome: "SUCCESS",
      correlationId: "corr-101",
      metadata: { note: "ok", apiToken: "secret-abc" },
    },
    { actorUserOrganizationId: "org-1", organizationTenantId: "ten-1" },
  );
  assert.equal(customerOk.valid, true);
  assert.equal(customerOk.sanitizedMetadata?.apiToken, REDACTED_VALUE);

  // Valid global PLATFORM event ([null, null])
  assert.equal(
    validateAuditEventEnvelope({
      actorDomain: "PLATFORM",
      actorPlatformOperatorId: "pop-1",
      tenantId: null,
      organizationId: null,
      action: "OPERATOR_LOGIN",
      resourceType: "PlatformSession",
      outcome: "SUCCESS",
      correlationId: "corr-102",
    }).valid,
    true,
  );

  // Valid tenant-scoped PLATFORM event
  assert.equal(
    validateAuditEventEnvelope({
      actorDomain: "PLATFORM",
      actorPlatformOperatorId: "pop-1",
      tenantId: "ten-1",
      organizationId: "org-1",
      action: "TENANT_SUSPENDED",
      resourceType: "Tenant",
      resourceId: "ten-1",
      outcome: "SUCCESS",
      reason: "Grace period expired",
      correlationId: "corr-103",
    }).valid,
    true,
  );

  // Valid global SYSTEM event
  assert.equal(
    validateAuditEventEnvelope({
      actorDomain: "SYSTEM",
      systemActorKey: "worker.scheduler.heartbeat",
      action: "SCHEDULER_TICK",
      resourceType: "WorkerJob",
      outcome: "SUCCESS",
      correlationId: "corr-104",
    }).valid,
    true,
  );

  // Valid SYSTEM event with initiating customer actorUserId (v1.6.1 §2.3 exception)
  assert.equal(
    validateAuditEventEnvelope({
      actorDomain: "SYSTEM",
      systemActorKey: "worker.export.csv",
      actorUserId: "usr-1",
      tenantId: "ten-1",
      organizationId: "org-1",
      action: "ASYNC_EXPORT_COMPLETED",
      resourceType: "ReportExport",
      outcome: "SUCCESS",
      correlationId: "corr-105",
    }).valid,
    true,
  );
});

test("audit v1.6.1: rejects forbidden identity combinations, half-scoped pairs, and cross-tenant mismatches", () => {
  // CUSTOMER without tenant/org
  assert.equal(
    validateAuditEventEnvelope({
      actorDomain: "CUSTOMER",
      actorUserId: "usr-1",
      action: "LOGIN",
      resourceType: "Session",
      outcome: "SUCCESS",
      correlationId: "corr-err-1",
    }).valid,
    false,
  );

  // Half-populated [tenantId, organizationId] on PLATFORM
  assert.equal(
    validateAuditEventEnvelope({
      actorDomain: "PLATFORM",
      actorPlatformOperatorId: "pop-1",
      tenantId: "ten-1",
      organizationId: null,
      action: "TENANT_VIEW",
      resourceType: "Tenant",
      outcome: "SUCCESS",
      correlationId: "corr-err-2",
    }).valid,
    false,
  );

  // SYSTEM with initiating actorUserId but global [null, null] scope -> rejected
  assert.equal(
    validateAuditEventEnvelope({
      actorDomain: "SYSTEM",
      systemActorKey: "worker.kpi",
      actorUserId: "usr-1",
      tenantId: null,
      organizationId: null,
      action: "KPI_EVALUATED",
      resourceType: "KPIObservation",
      outcome: "SUCCESS",
      correlationId: "corr-err-3",
    }).valid,
    false,
  );

  // Cross-domain identity mixing (CUSTOMER + actorPlatformOperatorId)
  assert.equal(
    validateAuditEventEnvelope({
      actorDomain: "CUSTOMER",
      actorUserId: "usr-1",
      actorPlatformOperatorId: "pop-1",
      tenantId: "ten-1",
      organizationId: "org-1",
      action: "SPOOF",
      resourceType: "User",
      outcome: "DENIED",
      correlationId: "corr-err-4",
    }).valid,
    false,
  );

  // Cross-organization user mismatch
  assert.equal(
    validateAuditEventEnvelope(
      {
        actorDomain: "CUSTOMER",
        actorUserId: "usr-1",
        tenantId: "ten-1",
        organizationId: "org-1",
        action: "READ",
        resourceType: "KPI",
        outcome: "DENIED",
        correlationId: "corr-err-5",
      },
      { actorUserOrganizationId: "org-2", organizationTenantId: "ten-1" },
    ).valid,
    false,
  );

  // Missing correlationId
  assert.equal(
    validateAuditEventEnvelope({
      actorDomain: "PLATFORM",
      actorPlatformOperatorId: "pop-1",
      action: "OP",
      resourceType: "System",
      outcome: "SUCCESS",
      correlationId: "   ",
    }).valid,
    false,
  );
});

/* -------------------------------------------------------------------------- */
/* 5. Data Sources (PR #40 Hardened: ReDoS, CSV Bounds, URI Redaction, D-05)  */
/* -------------------------------------------------------------------------- */

test("data-sources: validateSafeRegexPattern blocks ReDoS, backreferences, and >256 patterns while allowing safe patterns", () => {
  assert.equal(validateSafeRegexPattern("^[A-Z]{2,4}-\\d{4,8}$").safe, true);
  assert.equal(validateSafeRegexPattern("^(ACTIVE|INACTIVE|PENDING)$").safe, true);

  // > 256 length rejected
  assert.equal(validateSafeRegexPattern("a".repeat(MAX_SAFE_REGEX_LENGTH + 1)).safe, false);

  // Catastrophic nested quantifiers rejected before new RegExp
  assert.equal(validateSafeRegexPattern("(a+)+$").safe, false);
  assert.equal(validateSafeRegexPattern("([a-zA-Z0-9]+)*$").safe, false);
  assert.equal(validateSafeRegexPattern("(.*a){10}").safe, false);
  assert.equal(validateSafeRegexPattern("(a{1,5})+").safe, false);

  // Ambiguous quantified alternation rejected
  assert.equal(validateSafeRegexPattern("(a|a)+").safe, false);
  assert.equal(validateSafeRegexPattern("(a|ab)+").safe, false);

  // Adjacent unbounded wildcards & backreferences rejected
  assert.equal(validateSafeRegexPattern("^.*.*$").safe, false);
  assert.equal(validateSafeRegexPattern("^([a-z]+)-\\1$").safe, false);

  // executeValidationSuite surfaces CONFIGURATION_ERROR when validity rule contains ReDoS regex
  const summary = executeValidationSuite(
    "ds-1",
    [{ sku: "AB-1234" }],
    [
      {
        ruleId: "r-val",
        ruleType: "VALIDITY",
        ruleName: "SKU format",
        severity: "ERROR",
        config: { fieldName: "sku", expectedType: "STRING", regexPattern: "(a+)+$" },
      },
    ],
    {
      requiredDimensions: ["VALIDITY"],
      minimumCompletenessPercentage: 95,
      minimumValidityPercentage: 98,
      warningBlocksActivation: true,
    },
  );
  assert.equal(summary.overallStatus, "CONFIGURATION_ERROR");
});

test("data-sources: parseSimpleCsv enforces byte/row/column bounds and blocks prototype-pollution headers", () => {
  const parsed = parseSimpleCsv('sku,revenue\r\n"A,1",125.50\r\nB2,300.00');
  assert.deepEqual(parsed.headers, ["sku", "revenue"]);
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0].sku, "A,1");

  // Prototype-pollution headers rejected
  for (const dangerous of ["__proto__", "constructor", "prototype", " __PROTO__ "]) {
    assert.throws(
      () => parseSimpleCsv(`${dangerous},value\nx,1`),
      (err) => err instanceof CsvParseError && /prohibited/i.test(err.message),
    );
  }

  // Max byte bound enforced
  assert.throws(
    () => parseSimpleCsv("col1,col2\n12345,67890", undefined, { maxBytes: 10 }),
    (err) => err instanceof CsvParseError && /bytes/i.test(err.message),
  );

  // Max column bound enforced
  assert.throws(
    () => parseSimpleCsv("a,b,c,d\n1,2,3,4", undefined, { maxColumns: 3 }),
    (err) => err instanceof CsvParseError && /column limit/i.test(err.message),
  );

  // Max row bound enforced
  assert.throws(
    () => parseSimpleCsv("a\n1\n2\n3", undefined, { maxRows: 2 }),
    (err) => err instanceof CsvParseError && /row limit/i.test(err.message),
  );
});

test("data-sources: redactSensitiveValue redacts URI user:pass credentials and Bearer/Basic tokens", () => {
  assert.equal(
    redactSensitiveString("postgresql://dbadmin:SuperS3cret!@db.internal:5432/nuweraa"),
    `postgresql://${REDACTED_VALUE}@db.internal:5432/nuweraa`,
  );

  const sanitized = redactSensitiveValue({
    connectorType: "REST",
    endpointUrl: "https://svc:TopSecret99@api.retail.example.com/v1/sales?api_key=sk_live_999&page=1",
    upstreamHeaderDump: "Upstream failed with Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.payload.sig",
    legacyAuthLog: "Header Basic dXNlcjpwYXNzd29yZA== rejected",
    databasePassword: "plain-password",
  });

  assert.equal(
    sanitized.endpointUrl,
    `https://${REDACTED_VALUE}@api.retail.example.com/v1/sales?api_key=${REDACTED_VALUE}&page=1`,
  );
  assert.equal(sanitized.upstreamHeaderDump, `Upstream failed with Bearer ${REDACTED_VALUE}`);
  assert.equal(sanitized.legacyAuthLog, `Header Basic ${REDACTED_VALUE} rejected`);
  assert.equal(sanitized.databasePassword, REDACTED_VALUE);
  assert.equal(JSON.stringify(sanitized).includes("TopSecret99"), false);
  assert.equal(JSON.stringify(sanitized).includes("eyJhbGci"), false);
  assert.equal(JSON.stringify(sanitized).includes("dXNlcjpwYXNzd29yZA"), false);
});

test("data-sources: mapping, activation gate, and D-05 SemanticVariableValueBatch eligibility", () => {
  const mappingCheck = validateFieldMappings(
    [{ fieldName: "gross_sales", physicalDataType: "NUMBER", nullable: false }],
    [{ code: "DAILY_SALES", name: "Daily Sales", dataType: "DECIMAL" }],
    [{ physicalFieldName: "gross_sales", semanticVariableCode: "DAILY_SALES", transformation: { multiplier: 1 } }],
    ["DAILY_SALES"],
  );
  assert.equal(mappingCheck.valid, true);
  assert.equal(applyFieldMapping(" 12.5 ", { trim: true, multiplier: 2 }), 25);

  const nowIso = new Date().toISOString();
  const gate = evaluateDataSourceActivationGate({
    dataSourceId: "ds-retail-1",
    currentState: "TESTING",
    connectionSuccessful: true,
    hasDiscoveredSchema: true,
    mappedRequiredVariablesCount: 3,
    missingRequiredVariablesCount: 0,
    validationConfigurationValid: true,
    requestedByAuthorizedAdmin: true,
    finalApproval: {
      resolvedByTrustedBackend: true,
      actorRole: "SUPER_ADMIN",
      actorId: "usr-sa-1",
      approvedAt: nowIso,
    },
    validationSummary: {
      dataSourceId: "ds-retail-1",
      startedAt: nowIso,
      completedAt: nowIso,
      overallStatus: "PASSED",
      totalRulesChecked: 5,
      passedRulesCount: 5,
      failedRulesCount: 0,
      policy: DEFAULT_DATA_QUALITY_POLICY,
      results: ["COMPLETENESS", "VALIDITY", "DUPLICATE", "FRESHNESS", "RANGE"].map((type, idx) => ({
        ruleId: `r-${idx}`,
        ruleType: type,
        ruleName: type,
        passed: true,
        checkedCount: 100,
        passedCount: 100,
        failedCount: 0,
        failureRate: 0,
      })),
    },
  });
  assert.equal(gate.canActivate, true);
  assert.equal(gate.targetState, "ACTIVE");

  const activeBatch = {
    batchId: "batch-1",
    tenantId: "ten-1",
    organizationId: "org-1",
    dataSourceId: "ds-retail-1",
    sourceLifecycleState: "ACTIVE",
    mappingVersionId: "map-v1",
    qualityStatus: "PASSED",
    ingestedAt: "2026-12-08T06:00:00.000Z",
    freshnessMaxAgeHours: 24,
    values: [
      {
        semanticVariableId: "sv-1",
        semanticVariableCode: "DAILY_SALES",
        recordedAt: "2026-12-08T05:55:00.000Z",
        numericValue: "15420.500000",
      },
    ],
  };
  assert.equal(
    evaluateSemanticBatchKpiEligibility(activeBatch, "2026-12-08T12:00:00.000Z").eligible,
    true,
  );
  assert.equal(
    evaluateSemanticBatchKpiEligibility({ ...activeBatch, sourceLifecycleState: "TESTING" }).outcomeIfIneligible,
    "SOURCE_NOT_ACTIVE",
  );
  assert.equal(
    evaluateSemanticBatchKpiEligibility(activeBatch, "2026-12-10T12:00:00.000Z").outcomeIfIneligible,
    "STALE",
  );
});

/* -------------------------------------------------------------------------- */
/* 6. Alerts Lifecycle (PR #37 Hardened: tenantId, domain, D-033/042, OU)     */
/* -------------------------------------------------------------------------- */

const fixedAlertNow = new Date("2026-12-08T07:00:00.000Z");

const baseCustomerActor = {
  domain: "CUSTOMER",
  actorId: "tl-1",
  tenantId: "ten-1",
  organizationId: "org-1",
  role: "TEAM_LEADER",
  permissionCodes: ["VIEW", "UPDATE"],
  organizationUnitScopeIds: ["ou-child"],
  teamScopeIds: ["team-1"],
};

const baseOpenAlert = {
  id: "alert-1",
  tenantId: "ten-1",
  organizationId: "org-1",
  organizationUnitId: "ou-child",
  teamId: "team-1",
  assignedMemberUserId: "mem-1",
  lifecycleState: "OPEN",
  followUpRequired: true,
  followUpRecord: null,
};

function expectAlertError(fn, expectedCode) {
  assert.throws(fn, (err) => {
    assert.equal(err instanceof AlertLifecycleError, true);
    assert.equal(err.code, expectedCode);
    return true;
  });
}

test("alerts: enforces OPEN -> ACKNOWLEDGED -> RESOLVED with mandatory COMPLETED FollowUpRecord and resolutionReason", () => {
  const ack = transitionAlert(baseOpenAlert, "ACKNOWLEDGE", baseCustomerActor, {}, fixedAlertNow);
  assert.equal(ack.state, "ACKNOWLEDGED");
  assert.equal(ack.acknowledgedByUserId, "tl-1");

  // Direct OPEN -> RESOLVED prohibited
  expectAlertError(
    () =>
      transitionAlert(baseOpenAlert, "RESOLVE", baseCustomerActor, {
        resolutionReason: "Fixed",
        followUpRecord: { id: "fu-1", alertId: "alert-1", status: "COMPLETED" },
      }),
    "INVALID_TRANSITION",
  );

  const ackedAlert = { ...baseOpenAlert, lifecycleState: "ACKNOWLEDGED" };

  // Missing resolutionReason rejected
  expectAlertError(
    () =>
      transitionAlert(ackedAlert, "RESOLVE", baseCustomerActor, {
        resolutionReason: "   ",
        followUpRecord: { id: "fu-1", alertId: "alert-1", status: "COMPLETED" },
      }),
    "RESOLUTION_REASON_REQUIRED",
  );

  // Missing or incomplete FollowUpRecord rejected
  expectAlertError(
    () =>
      transitionAlert(ackedAlert, "RESOLVE", baseCustomerActor, {
        resolutionReason: "Restocked shelf",
      }),
    "FOLLOW_UP_INCOMPLETE",
  );
  expectAlertError(
    () =>
      transitionAlert(ackedAlert, "RESOLVE", baseCustomerActor, {
        resolutionReason: "Restocked shelf",
        followUpRecord: { id: "fu-1", alertId: "alert-1", status: "IN_PROGRESS" },
      }),
    "FOLLOW_UP_INCOMPLETE",
  );

  // Completed FollowUpRecord + non-empty resolutionReason succeeds
  const resolved = transitionAlert(
    ackedAlert,
    "RESOLVE",
    baseCustomerActor,
    {
      resolutionReason: "Restocked shelf and verified POS sync",
      followUpRecord: { id: "fu-1", alertId: "alert-1", status: "COMPLETED" },
    },
    fixedAlertNow,
  );
  assert.equal(resolved.state, "RESOLVED");
  assert.equal(resolved.resolvedByUserId, "tl-1");
  assert.equal(resolved.resolutionReason, "Restocked shelf and verified POS sync");
});

test("alerts: blocks cross-tenant, non-CUSTOMER domain, SUSPENDED/DEACTIVATED tenants, MEMBER resolve, and supports ADMIN descendant OU scope", () => {
  // Cross-tenant mismatch rejected even if organizationId were spoofed to match
  expectAlertError(
    () =>
      transitionAlert(
        { ...baseOpenAlert, tenantId: "ten-2" },
        "ACKNOWLEDGE",
        baseCustomerActor,
      ),
    "FORBIDDEN",
  );

  // Non-CUSTOMER actor domain rejected at runtime
  expectAlertError(
    () =>
      transitionAlert(baseOpenAlert, "ACKNOWLEDGE", {
        domain: "PLATFORM",
        actorId: "pop-1",
        role: "PLATFORM_SUPER_ADMIN",
        scopeType: "PLATFORM",
        tenantScopeIds: ["ten-1"],
        permissionCodes: ["UPDATE"],
      }),
    "FORBIDDEN",
  );

  // D-033 SUSPENDED and D-042 DEACTIVATED block alert mutations
  expectAlertError(
    () =>
      transitionAlert(baseOpenAlert, "ACKNOWLEDGE", {
        ...baseCustomerActor,
        tenantLifecycleState: "SUSPENDED",
      }),
    "TENANT_SUSPENDED",
  );
  expectAlertError(
    () =>
      transitionAlert(
        { ...baseOpenAlert, tenantLifecycleState: "DEACTIVATED" },
        "ACKNOWLEDGE",
        baseCustomerActor,
      ),
    "TENANT_DEACTIVATED",
  );

  // Assigned MEMBER can ACKNOWLEDGE, but CANNOT RESOLVE
  const assignedMember = {
    ...baseCustomerActor,
    actorId: "mem-1",
    role: "MEMBER",
  };
  assert.equal(transitionAlert(baseOpenAlert, "ACKNOWLEDGE", assignedMember).state, "ACKNOWLEDGED");
  expectAlertError(
    () =>
      transitionAlert(
        { ...baseOpenAlert, lifecycleState: "ACKNOWLEDGED" },
        "RESOLVE",
        assignedMember,
        {
          resolutionReason: "Done",
          followUpRecord: { id: "fu-1", alertId: "alert-1", status: "COMPLETED" },
        },
      ),
    "FORBIDDEN",
  );

  // ADMIN assigned to parent OU ("ou-root") can act on descendant OU ("ou-child") via OU tree
  const parentScopedAdmin = {
    ...baseCustomerActor,
    actorId: "adm-1",
    role: "ADMIN",
    organizationUnitScopeIds: ["ou-root"],
    teamScopeIds: [],
  };
  const orgUnits = [
    { id: "ou-root", organizationId: "org-1", parentOrganizationUnitId: null },
    { id: "ou-mid", organizationId: "org-1", parentOrganizationUnitId: "ou-root" },
    { id: "ou-child", organizationId: "org-1", parentOrganizationUnitId: "ou-mid" },
  ];
  assert.equal(
    transitionAlert(baseOpenAlert, "ACKNOWLEDGE", parentScopedAdmin, { organizationUnits: orgUnits }).state,
    "ACKNOWLEDGED",
  );

  // ADMIN assigned to unrelated branch ("ou-east") is denied
  expectAlertError(
    () =>
      transitionAlert(
        baseOpenAlert,
        "ACKNOWLEDGE",
        { ...parentScopedAdmin, organizationUnitScopeIds: ["ou-east"] },
        { organizationUnits: orgUnits },
      ),
    "FORBIDDEN",
  );
});

/* -------------------------------------------------------------------------- */
/* 7. KPI, Billing Facts (D-06, D-10), Readiness (D-09) & Advisory AI (D-11)  */
/* -------------------------------------------------------------------------- */

test("kpi & billing: deterministic status/precision constants and subscription eligibility modes", () => {
  assert.deepEqual(KPI_STATUS_CODES, ["ON_TRACK", "WARNING", "CRITICAL", "NO_DATA", "STALE"]);
  assert.deepEqual(KPI_CALCULATION_OUTCOMES, ["SUCCESS", "NO_DATA", "STALE", "PROCESSING_ERROR"]);
  assert.deepEqual(KPI_PERIOD_TYPES, ["DAILY", "WEEKLY", "MONTHLY"]);
  assert.deepEqual(KPI_THRESHOLD_MODES, ["ABSOLUTE", "PERCENTAGE"]);
  assert.equal(KPI_DECIMAL_PRECISION.precision, 20);
  assert.equal(KPI_DECIMAL_PRECISION.scale, 6);
  assert.equal(TRIAL_DURATION_DAYS, 7);
  assert.equal(PAYMENT_GRACE_PERIOD_DAYS, 7);
  assert.equal(BILLING_CURRENCY_CODE, "USD");

  assert.equal(
    evaluateSubscriptionAccessMode({
      billingState: "TRIAL_ACTIVE",
      isEligibleForFullAccess: true,
      isReadOnlyGracePeriod: false,
      recommendsPaymentSuspension: false,
    }),
    "FULL_ACCESS",
  );
  assert.equal(
    evaluateSubscriptionAccessMode({
      billingState: "PAST_DUE_GRACE",
      isEligibleForFullAccess: false,
      isReadOnlyGracePeriod: true,
      recommendsPaymentSuspension: false,
    }),
    "READ_ONLY_GRACE",
  );
  assert.equal(
    evaluateSubscriptionAccessMode({
      billingState: "GRACE_EXPIRED_UNPAID",
      isEligibleForFullAccess: false,
      isReadOnlyGracePeriod: false,
      recommendsPaymentSuspension: true,
    }),
    "SUSPENSION_RECOMMENDED",
  );
});

test("operations & ai: fail-closed readiness (D-09) and strictly advisory AI validation (D-11 / D-049)", () => {
  assert.deepEqual(DEPENDENCY_HEALTH_STATES, ["up", "down", "degraded", "not_integrated"]);
  assert.equal(evaluateReadinessStatus({ database: "up", worker: "not_integrated" }), "not_ready");
  assert.equal(evaluateReadinessStatus({ database: "down", worker: "up" }), "not_ready");
  assert.equal(evaluateReadinessStatus({ database: "up", worker: "up" }), "ready");

  assert.equal(ANOMALY_DETECTION_POLICY.minimumPriorObservations, 20);
  assert.equal(ANOMALY_DETECTION_POLICY.modifiedZScoreThreshold, 3.5);
  assert.equal(ANOMALY_DETECTION_POLICY.advisoryOnly, true);

  const sanitizedAiCtx = sanitizeAiContextPayload({
    kpiCode: "STORE_REVENUE",
    connectionUrl: "postgresql://user:secret@localhost:5432/db",
    apiKey: "sk-secret",
  });
  assert.equal(sanitizedAiCtx.apiKey, REDACTED_VALUE);
  assert.equal(sanitizedAiCtx.connectionUrl, `postgresql://${REDACTED_VALUE}@localhost:5432/db`);

  const validAi = validateAdvisoryAiResponse(
    {
      requestId: "req-1",
      tenantId: "ten-1",
      organizationId: "org-1",
      capability: "KPI_EXPLANATION",
      summary: "Advisory summary: sales dipped 4.2% against target.",
      advisoryOnly: true,
      isFallback: true,
      limitations: ["OpenAI offline; deterministic statistical summary returned."],
      providerModel: "deterministic-fallback-v1",
      promptVersion: "v1.0",
      generatedAt: "2026-12-08T07:30:00.000Z",
    },
    "ten-1",
    "org-1",
  );
  assert.equal(validAi.valid, true);

  // Rejects non-advisory, cross-tenant, or fallback without limitations
  assert.equal(
    validateAdvisoryAiResponse(
      {
        requestId: "req-2",
        tenantId: "ten-2",
        organizationId: "org-1",
        capability: "KPI_EXPLANATION",
        summary: "Wrong tenant",
        advisoryOnly: true,
        isFallback: false,
        limitations: [],
        providerModel: "gpt-4o-mini",
        promptVersion: "v1.0",
        generatedAt: "2026-12-08T07:30:00.000Z",
      },
      "ten-1",
      "org-1",
    ).valid,
    false,
  );
  assert.equal(
    validateAdvisoryAiResponse(
      {
        requestId: "req-3",
        tenantId: "ten-1",
        organizationId: "org-1",
        capability: "KPI_EXPLANATION",
        summary: "Fallback without limitation disclosure",
        advisoryOnly: true,
        isFallback: true,
        limitations: [],
        providerModel: "deterministic-fallback-v1",
        promptVersion: "v1.0",
        generatedAt: "2026-12-08T07:30:00.000Z",
      },
      "ten-1",
      "org-1",
    ).valid,
    false,
  );
});

test("operations: allowlisted platform operational actions enforce D-034 role boundaries", () => {
  assert.deepEqual(PLATFORM_OPERATIONAL_ACTIONS, [
    "TRIGGER_WORKER_TICK",
    "TRIGGER_SCHEDULER_TICK",
    "RESTART_WORKER",
    "RESTART_SCHEDULER",
  ]);
  assert.equal(isAllowlistedPlatformOperationalAction("TRIGGER_WORKER_TICK"), true);
  assert.equal(isAllowlistedPlatformOperationalAction("DROP_DATABASE"), false);
  assert.equal(isAllowlistedPlatformOperationalAction("RUN_SHELL"), false);

  for (const action of PLATFORM_OPERATIONAL_ACTIONS) {
    assert.equal(isPlatformOperationalActionAllowed("PLATFORM_SUPER_ADMIN", action), true);
    assert.equal(isPlatformOperationalActionAllowed("OPERATIONS_AGENT", action), true);
    assert.equal(isPlatformOperationalActionAllowed("SUPPORT_AGENT", action), false);
  }
});

test("operations: operational incident lifecycle, service/action allowlists, and D-034 role boundaries", () => {
  assert.equal(isAllowlistedIncidentService("worker"), true);
  assert.equal(isAllowlistedIncidentService("custom-sql"), false);
  assert.equal(isValidIncidentSeverity("CRITICAL"), true);
  assert.equal(isValidIncidentSeverity("SEV99"), false);
  assert.equal(isAllowlistedIncidentAction("ACKNOWLEDGE"), true);
  assert.equal(isAllowlistedIncidentAction("DELETE_INCIDENT"), false);

  assert.equal(isPlatformIncidentMutationAllowed("PLATFORM_SUPER_ADMIN"), true);
  assert.equal(isPlatformIncidentMutationAllowed("OPERATIONS_AGENT"), true);
  assert.equal(isPlatformIncidentMutationAllowed("SUPPORT_AGENT"), false);

  assert.equal(canTransitionOperationalIncident("OPEN", "ACKNOWLEDGE"), true);
  assert.equal(canTransitionOperationalIncident("OPEN", "RESOLVE"), true);
  assert.equal(canTransitionOperationalIncident("ACKNOWLEDGED", "ACKNOWLEDGE"), false);
  assert.equal(canTransitionOperationalIncident("ACKNOWLEDGED", "RESOLVE"), true);
  assert.equal(canTransitionOperationalIncident("RESOLVED", "ACKNOWLEDGE"), false);
  assert.equal(canTransitionOperationalIncident("RESOLVED", "RESOLVE"), false);
  assert.equal(canTransitionOperationalIncident("RESOLVED", "ADD_NOTE"), true);
});
