-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "TenantState" AS ENUM ('PENDING', 'PROVISIONING', 'ACTIVE', 'SUSPENDED', 'DEACTIVATED');

-- CreateEnum
CREATE TYPE "CustomerRole" AS ENUM ('SUPER_ADMIN', 'ADMIN', 'TEAM_LEADER', 'MEMBER');

-- CreateEnum
CREATE TYPE "PlatformRole" AS ENUM ('PLATFORM_SUPER_ADMIN', 'SUPPORT_AGENT', 'OPERATIONS_AGENT');

-- CreateEnum
CREATE TYPE "PermissionCode" AS ENUM ('VIEW', 'CREATE', 'UPDATE', 'DELETE', 'EXPORT', 'ASSIGN', 'APPROVE', 'ADMINISTER');

-- CreateEnum
CREATE TYPE "DataSourceConnectorType" AS ENUM ('CSV', 'EXCEL', 'POSTGRESQL', 'MYSQL', 'MSSQL', 'REST', 'GOOGLE_SHEETS');

-- CreateEnum
CREATE TYPE "BillingFrequency" AS ENUM ('MONTHLY', 'ANNUAL');

-- CreateEnum
CREATE TYPE "DataSourceLifecycleState" AS ENUM ('DRAFT', 'TESTING', 'ACTIVE', 'FAILED', 'DISABLED');

-- CreateEnum
CREATE TYPE "ActivationRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "IngestionRunMode" AS ENUM ('MANUAL', 'DAILY_SCHEDULED');

-- CreateEnum
CREATE TYPE "DataQualityRuleType" AS ENUM ('COMPLETENESS', 'VALIDITY', 'DUPLICATE', 'FRESHNESS', 'RANGE');

-- CreateEnum
CREATE TYPE "KpiAggregation" AS ENUM ('SUM', 'AVG', 'MIN', 'MAX', 'COUNT');

-- CreateEnum
CREATE TYPE "KpiTargetType" AS ENUM ('ORGANIZATION', 'ORG_UNIT', 'TEAM', 'MEMBER', 'TEAM_LEADER');

-- CreateEnum
CREATE TYPE "ThresholdMode" AS ENUM ('ABSOLUTE', 'PERCENTAGE');

-- CreateEnum
CREATE TYPE "KpiPeriodType" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY');

-- CreateEnum
CREATE TYPE "KpiCalculationOutcome" AS ENUM ('SUCCESS', 'NO_DATA', 'STALE', 'PROCESSING_ERROR');

-- CreateEnum
CREATE TYPE "KpiStatusCode" AS ENUM ('ON_TRACK', 'WARNING', 'CRITICAL', 'NO_DATA', 'STALE');

-- CreateEnum
CREATE TYPE "AnomalyDetectionMethod" AS ENUM ('ROLLING_MEDIAN_MAD');

-- CreateEnum
CREATE TYPE "AnomalyVerdict" AS ENUM ('ANOMALY', 'NORMAL', 'NO_VERDICT');

-- CreateEnum
CREATE TYPE "AlertLifecycleState" AS ENUM ('OPEN', 'ACKNOWLEDGED', 'RESOLVED');

-- CreateEnum
CREATE TYPE "FollowUpStatus" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "CommentType" AS ENUM ('COMMENT', 'MEMBER_CONTEXT');

-- CreateEnum
CREATE TYPE "EvidenceScanStatus" AS ENUM ('PENDING', 'CLEAN', 'QUARANTINED', 'FAILED');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('IN_APP', 'EMAIL');

-- CreateEnum
CREATE TYPE "ExportFormat" AS ENUM ('PDF', 'CSV');

-- CreateEnum
CREATE TYPE "AuditActorDomain" AS ENUM ('CUSTOMER', 'PLATFORM', 'SYSTEM');

-- CreateEnum
CREATE TYPE "RootCauseCategoryStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "PlatformScopeType" AS ENUM ('PLATFORM', 'TENANT');

-- CreateEnum
CREATE TYPE "AIInsightType" AS ENUM ('DASHBOARD_SUMMARY', 'KPI_EXPLANATION', 'ROOT_CAUSE_HYPOTHESIS', 'ANOMALY_EXPLANATION');

-- CreateEnum
CREATE TYPE "OrganizationStructureDraftStatus" AS ENUM ('DRAFT', 'REVIEWED', 'CONFIRMED', 'REJECTED');

-- CreateTable
CREATE TABLE "AIInsight" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "requestedByUserId" UUID,
    "insightType" "AIInsightType" NOT NULL,
    "provider" VARCHAR(40) NOT NULL,
    "model" VARCHAR(100) NOT NULL,
    "promptVersion" VARCHAR(80) NOT NULL,
    "generatedOutput" TEXT NOT NULL,
    "limitations" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "AIInsight_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIInsightObservation" (
    "id" UUID NOT NULL,
    "aiInsightId" UUID NOT NULL,
    "observationId" UUID NOT NULL,
    "relationshipRole" VARCHAR(32),

    CONSTRAINT "AIInsightObservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIInsightAnomaly" (
    "id" UUID NOT NULL,
    "aiInsightId" UUID NOT NULL,
    "anomalyDetectionResultId" UUID NOT NULL,

    CONSTRAINT "AIInsightAnomaly_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIInsightAlert" (
    "id" UUID NOT NULL,
    "aiInsightId" UUID NOT NULL,
    "alertId" UUID NOT NULL,

    CONSTRAINT "AIInsightAlert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrganizationStructureDraft" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "createdByUserId" UUID NOT NULL,
    "confirmedByUserId" UUID,
    "draftJson" JSONB NOT NULL,
    "provider" VARCHAR(40) NOT NULL,
    "model" VARCHAR(100) NOT NULL,
    "status" "OrganizationStructureDraftStatus" NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,
    "confirmedAt" TIMESTAMPTZ(6),

    CONSTRAINT "OrganizationStructureDraft_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Plan" (
    "id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "displayName" VARCHAR(100) NOT NULL,
    "status" VARCHAR(20) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanVersion" (
    "id" UUID NOT NULL,
    "planId" UUID NOT NULL,
    "versionNo" INTEGER NOT NULL,
    "billingFrequency" "BillingFrequency" NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'USD',
    "priceAmount" DECIMAL(20,6),
    "trialDays" INTEGER NOT NULL DEFAULT 7,
    "featureLimits" JSONB NOT NULL,
    "usageLimits" JSONB NOT NULL,
    "effectiveFrom" TIMESTAMPTZ(6) NOT NULL,
    "effectiveTo" TIMESTAMPTZ(6),
    "status" VARCHAR(20) NOT NULL,

    CONSTRAINT "PlanVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Subscription" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "planVersionId" UUID NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "startedAt" TIMESTAMPTZ(6) NOT NULL,
    "trialStartedAt" TIMESTAMPTZ(6),
    "trialEndsAt" TIMESTAMPTZ(6),
    "periodStartsAt" TIMESTAMPTZ(6),
    "periodEndsAt" TIMESTAMPTZ(6),
    "cancelAtPeriodEnd" BOOLEAN NOT NULL,
    "cancelledAt" TIMESTAMPTZ(6),
    "endedAt" TIMESTAMPTZ(6),

    CONSTRAINT "Subscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubscriptionChange" (
    "id" UUID NOT NULL,
    "subscriptionId" UUID NOT NULL,
    "fromPlanVersionId" UUID,
    "toPlanVersionId" UUID NOT NULL,
    "requestedByOperatorId" UUID,
    "requestedAt" TIMESTAMPTZ(6) NOT NULL,
    "effectiveAt" TIMESTAMPTZ(6) NOT NULL,
    "status" VARCHAR(20) NOT NULL,
    "appliedAt" TIMESTAMPTZ(6),

    CONSTRAINT "SubscriptionChange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentConsent" (
    "id" UUID NOT NULL,
    "subscriptionId" UUID NOT NULL,
    "consentedAt" TIMESTAMPTZ(6) NOT NULL,
    "recurringChargeAuthorized" BOOLEAN NOT NULL,
    "termsVersion" VARCHAR(40) NOT NULL,
    "consentEvidenceRef" VARCHAR(255),

    CONSTRAINT "PaymentConsent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentMethodReference" (
    "id" UUID NOT NULL,
    "subscriptionId" UUID NOT NULL,
    "providerCode" VARCHAR(32) NOT NULL DEFAULT 'PAYHERE',
    "providerTokenRef" VARCHAR(255) NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,
    "lastVerifiedAt" TIMESTAMPTZ(6),

    CONSTRAINT "PaymentMethodReference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentAttempt" (
    "id" UUID NOT NULL,
    "subscriptionId" UUID NOT NULL,
    "paymentMethodReferenceId" UUID,
    "attemptNo" INTEGER NOT NULL,
    "amount" DECIMAL(20,6) NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'USD',
    "providerPaymentRef" VARCHAR(255),
    "status" VARCHAR(24) NOT NULL,
    "attemptedAt" TIMESTAMPTZ(6),
    "retryAfterAt" TIMESTAMPTZ(6),
    "failureCode" VARCHAR(80),

    CONSTRAINT "PaymentAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentGracePeriod" (
    "id" UUID NOT NULL,
    "subscriptionId" UUID NOT NULL,
    "failedPaymentAttemptId" UUID NOT NULL,
    "startsAt" TIMESTAMPTZ(6) NOT NULL,
    "endsAt" TIMESTAMPTZ(6) NOT NULL,
    "status" VARCHAR(20) NOT NULL,
    "closedAt" TIMESTAMPTZ(6),

    CONSTRAINT "PaymentGracePeriod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentProviderEvent" (
    "id" UUID NOT NULL,
    "paymentAttemptId" UUID,
    "subscriptionId" UUID,
    "providerEventId" UUID NOT NULL,
    "providerCode" VARCHAR(32) NOT NULL,
    "eventType" VARCHAR(80) NOT NULL,
    "signatureVerified" BOOLEAN NOT NULL,
    "payloadHash" CHAR(64) NOT NULL,
    "receivedAt" TIMESTAMPTZ(6) NOT NULL,
    "processedAt" TIMESTAMPTZ(6),
    "processingStatus" VARCHAR(24) NOT NULL,

    CONSTRAINT "PaymentProviderEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "displayName" VARCHAR(150) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "passwordHash" VARCHAR(255) NOT NULL,
    "accountStatus" VARCHAR(32) NOT NULL,
    "mfaStatus" VARCHAR(24) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,
    "deactivatedAt" TIMESTAMPTZ(6),

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoleAssignment" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "assignedByUserId" UUID,
    "role" "CustomerRole" NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "effectiveFrom" TIMESTAMPTZ(6) NOT NULL,
    "effectiveTo" TIMESTAMPTZ(6),
    "reason" TEXT,

    CONSTRAINT "RoleAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoleAssignmentScope" (
    "id" UUID NOT NULL,
    "roleAssignmentId" UUID NOT NULL,
    "organizationUnitId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "RoleAssignmentScope_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerInvitation" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "invitedByUserId" UUID NOT NULL,
    "acceptedUserId" UUID,
    "initialTeamId" UUID,
    "inviteeEmail" VARCHAR(255) NOT NULL,
    "intendedRole" "CustomerRole" NOT NULL,
    "tokenHash" VARCHAR(255) NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "consumedAt" TIMESTAMPTZ(6),
    "status" VARCHAR(24) NOT NULL,

    CONSTRAINT "CustomerInvitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerInvitationScope" (
    "id" UUID NOT NULL,
    "invitationId" UUID NOT NULL,
    "organizationUnitId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "CustomerInvitationScope_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerMFAFactor" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "factorType" VARCHAR(16) NOT NULL DEFAULT 'TOTP',
    "encryptedSecret" BYTEA NOT NULL,
    "status" VARCHAR(20) NOT NULL,
    "enrolledAt" TIMESTAMPTZ(6),
    "lastVerifiedAt" TIMESTAMPTZ(6),

    CONSTRAINT "CustomerMFAFactor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerMFARecoveryCode" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "codeHash" VARCHAR(255) NOT NULL,
    "issuedAt" TIMESTAMPTZ(6) NOT NULL,
    "usedAt" TIMESTAMPTZ(6),

    CONSTRAINT "CustomerMFARecoveryCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerAuthSession" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "sessionTokenHash" VARCHAR(255) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "mfaVerifiedAt" TIMESTAMPTZ(6) NOT NULL,
    "lastSeenAt" TIMESTAMPTZ(6),
    "revokedAt" TIMESTAMPTZ(6),

    CONSTRAINT "CustomerAuthSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminCoverageAssignment" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "absentAdminRoleAssignmentId" UUID NOT NULL,
    "coveringAdminRoleAssignmentId" UUID NOT NULL,
    "createdByUserId" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "startsAt" TIMESTAMPTZ(6) NOT NULL,
    "endsAt" TIMESTAMPTZ(6) NOT NULL,
    "revokedAt" TIMESTAMPTZ(6),
    "status" VARCHAR(24) NOT NULL,

    CONSTRAINT "AdminCoverageAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminCoverageScope" (
    "id" UUID NOT NULL,
    "coverageAssignmentId" UUID NOT NULL,
    "organizationUnitId" UUID NOT NULL,

    CONSTRAINT "AdminCoverageScope_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminCoveragePermission" (
    "id" UUID NOT NULL,
    "coverageAssignmentId" UUID NOT NULL,
    "permissionCode" "PermissionCode" NOT NULL,

    CONSTRAINT "AdminCoveragePermission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DataSource" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "connectorType" "DataSourceConnectorType" NOT NULL,
    "lifecycleState" "DataSourceLifecycleState" NOT NULL,
    "credentialSecretRef" VARCHAR(255),
    "connectionConfig" JSONB NOT NULL,
    "createdByUserId" UUID NOT NULL,
    "activatedByUserId" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,
    "activatedAt" TIMESTAMPTZ(6),
    "disabledAt" TIMESTAMPTZ(6),

    CONSTRAINT "DataSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DataSourceAccessGrant" (
    "id" UUID NOT NULL,
    "dataSourceId" UUID NOT NULL,
    "organizationUnitId" UUID,
    "teamId" UUID,
    "grantedByRoleAssignmentId" UUID NOT NULL,
    "status" VARCHAR(20) NOT NULL,
    "effectiveFrom" TIMESTAMPTZ(6) NOT NULL,
    "effectiveTo" TIMESTAMPTZ(6),

    CONSTRAINT "DataSourceAccessGrant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DataSourceAccessPermission" (
    "id" UUID NOT NULL,
    "accessGrantId" UUID NOT NULL,
    "permissionCode" "PermissionCode" NOT NULL,

    CONSTRAINT "DataSourceAccessPermission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DataSourceActivationRequest" (
    "id" UUID NOT NULL,
    "dataSourceId" UUID NOT NULL,
    "requestedByUserId" UUID NOT NULL,
    "reviewedByUserId" UUID,
    "validationRunId" UUID,
    "requestedAt" TIMESTAMPTZ(6) NOT NULL,
    "reviewedAt" TIMESTAMPTZ(6),
    "status" "ActivationRequestStatus" NOT NULL,
    "requestNote" TEXT,
    "reviewNote" TEXT,

    CONSTRAINT "DataSourceActivationRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IngestionRun" (
    "id" UUID NOT NULL,
    "dataSourceId" UUID NOT NULL,
    "startedByUserId" UUID,
    "runMode" "IngestionRunMode" NOT NULL,
    "scheduledAt" TIMESTAMPTZ(6),
    "startedAt" TIMESTAMPTZ(6) NOT NULL,
    "completedAt" TIMESTAMPTZ(6),
    "status" VARCHAR(24) NOT NULL,
    "recordsRead" BIGINT NOT NULL,
    "recordsAccepted" BIGINT NOT NULL,
    "recordsRejected" BIGINT NOT NULL,
    "failureCode" VARCHAR(80),

    CONSTRAINT "IngestionRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DataQualityRule" (
    "id" UUID NOT NULL,
    "dataSourceId" UUID NOT NULL,
    "createdByUserId" UUID NOT NULL,
    "ruleType" "DataQualityRuleType" NOT NULL,
    "configuration" JSONB NOT NULL,
    "version" INTEGER NOT NULL,
    "status" VARCHAR(20) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "DataQualityRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SourceValidationRun" (
    "id" UUID NOT NULL,
    "dataSourceId" UUID NOT NULL,
    "ingestionRunId" UUID,
    "startedAt" TIMESTAMPTZ(6) NOT NULL,
    "completedAt" TIMESTAMPTZ(6),
    "overallStatus" VARCHAR(24) NOT NULL,
    "qualityPolicyVersion" VARCHAR(40) NOT NULL,

    CONSTRAINT "SourceValidationRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SourceValidationResult" (
    "id" UUID NOT NULL,
    "validationRunId" UUID NOT NULL,
    "dataQualityRuleId" UUID NOT NULL,
    "outcome" VARCHAR(24) NOT NULL,
    "checkedCount" BIGINT NOT NULL,
    "passedCount" BIGINT NOT NULL,
    "failedCount" BIGINT NOT NULL,
    "details" JSONB,

    CONSTRAINT "SourceValidationResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhysicalField" (
    "id" UUID NOT NULL,
    "dataSourceId" UUID NOT NULL,
    "namespaceName" VARCHAR(160),
    "tableName" VARCHAR(160),
    "fieldName" VARCHAR(160) NOT NULL,
    "physicalDataType" VARCHAR(80) NOT NULL,
    "schemaVersion" INTEGER NOT NULL,
    "discoveredAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "PhysicalField_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SemanticVariable" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "code" VARCHAR(80) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "dataType" VARCHAR(64) NOT NULL,
    "description" TEXT,
    "status" VARCHAR(20) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "SemanticVariable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FieldMapping" (
    "id" UUID NOT NULL,
    "physicalFieldId" UUID NOT NULL,
    "semanticVariableId" UUID NOT NULL,
    "createdByUserId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "mappingStatus" VARCHAR(20) NOT NULL,
    "transformDsl" TEXT,
    "effectiveFrom" TIMESTAMPTZ(6) NOT NULL,
    "effectiveTo" TIMESTAMPTZ(6),

    CONSTRAINT "FieldMapping_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExportJob" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "requestedByUserId" UUID NOT NULL,
    "format" "ExportFormat" NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "requestedRowLimit" INTEGER NOT NULL,
    "actualRowCount" BIGINT,
    "scopeSnapshot" JSONB NOT NULL,
    "storageKey" VARCHAR(500),
    "downloadTokenHash" VARCHAR(255),
    "createdAt" TIMESTAMPTZ(6) NOT NULL,
    "completedAt" TIMESTAMPTZ(6),
    "expiresAt" TIMESTAMPTZ(6),

    CONSTRAINT "ExportJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" UUID NOT NULL,
    "actorDomain" "AuditActorDomain" NOT NULL,
    "actorUserId" UUID,
    "actorPlatformOperatorId" UUID,
    "systemActorKey" VARCHAR(100),
    "tenantId" UUID,
    "organizationId" UUID,
    "action" VARCHAR(120) NOT NULL,
    "resourceType" VARCHAR(80) NOT NULL,
    "resourceId" UUID NOT NULL,
    "outcome" VARCHAR(24) NOT NULL,
    "reason" TEXT,
    "correlationId" UUID NOT NULL,
    "metadata" JSONB NOT NULL,
    "occurredAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KPIDefinition" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "createdByUserId" UUID NOT NULL,
    "code" VARCHAR(80) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "businessDefinition" TEXT NOT NULL,
    "unit" VARCHAR(40) NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "KPIDefinition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KPIDefinitionVersion" (
    "id" UUID NOT NULL,
    "kpiDefinitionId" UUID NOT NULL,
    "versionNo" INTEGER NOT NULL,
    "formulaDsl" TEXT NOT NULL,
    "aggregation" "KpiAggregation" NOT NULL,
    "effectiveFrom" TIMESTAMPTZ(6) NOT NULL,
    "effectiveTo" TIMESTAMPTZ(6),
    "status" VARCHAR(24) NOT NULL,

    CONSTRAINT "KPIDefinitionVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KPIFormulaVariable" (
    "id" UUID NOT NULL,
    "definitionVersionId" UUID NOT NULL,
    "semanticVariableId" UUID NOT NULL,
    "variableAlias" VARCHAR(80) NOT NULL,
    "isRequired" BOOLEAN NOT NULL,

    CONSTRAINT "KPIFormulaVariable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KPIAssignment" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "kpiDefinitionId" UUID NOT NULL,
    "targetOrganizationUnitId" UUID,
    "targetTeamId" UUID,
    "targetMemberUserId" UUID,
    "targetTeamLeaderUserId" UUID,
    "targetType" "KpiTargetType" NOT NULL,
    "createdByUserId" UUID NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "effectiveFrom" TIMESTAMPTZ(6) NOT NULL,
    "effectiveTo" TIMESTAMPTZ(6),

    CONSTRAINT "KPIAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KPITarget" (
    "id" UUID NOT NULL,
    "assignmentId" UUID NOT NULL,
    "versionNo" INTEGER NOT NULL,
    "targetValue" DECIMAL(20,6) NOT NULL,
    "thresholdMode" "ThresholdMode" NOT NULL,
    "comparisonOperator" VARCHAR(12) NOT NULL,
    "direction" VARCHAR(16) NOT NULL,
    "warningThreshold" DECIMAL(20,6) NOT NULL,
    "criticalThreshold" DECIMAL(20,6) NOT NULL,
    "inclusive" BOOLEAN NOT NULL,
    "thresholdUnit" VARCHAR(40) NOT NULL,
    "effectiveFrom" TIMESTAMPTZ(6) NOT NULL,
    "effectiveTo" TIMESTAMPTZ(6),

    CONSTRAINT "KPITarget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KPIObservation" (
    "id" UUID NOT NULL,
    "assignmentId" UUID NOT NULL,
    "definitionVersionId" UUID NOT NULL,
    "targetId" UUID NOT NULL,
    "periodType" "KpiPeriodType" NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "value" DECIMAL(20,6),
    "calculationOutcome" "KpiCalculationOutcome" NOT NULL,
    "dataFreshness" VARCHAR(24) NOT NULL,
    "calculatedAt" TIMESTAMPTZ(6),
    "configVersion" VARCHAR(80) NOT NULL,

    CONSTRAINT "KPIObservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KPIStatus" (
    "id" UUID NOT NULL,
    "assignmentId" UUID NOT NULL,
    "observationId" UUID,
    "targetId" UUID NOT NULL,
    "periodType" "KpiPeriodType" NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "status" "KpiStatusCode" NOT NULL,
    "configVersion" VARCHAR(80) NOT NULL,
    "evaluatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "KPIStatus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KPIBreach" (
    "id" UUID NOT NULL,
    "observationId" UUID NOT NULL,
    "targetId" UUID NOT NULL,
    "breachType" VARCHAR(32) NOT NULL,
    "detectedAt" TIMESTAMPTZ(6) NOT NULL,
    "configVersion" VARCHAR(80) NOT NULL,

    CONSTRAINT "KPIBreach_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnomalyDetectionResult" (
    "id" UUID NOT NULL,
    "observationId" UUID NOT NULL,
    "method" "AnomalyDetectionMethod" NOT NULL,
    "baselineObservationCount" INTEGER NOT NULL,
    "minimumHistoryRequired" INTEGER NOT NULL DEFAULT 20,
    "modifiedZScore" DECIMAL(20,6),
    "threshold" DECIMAL(8,4) NOT NULL DEFAULT 3.5,
    "verdict" "AnomalyVerdict" NOT NULL,
    "reasonCode" VARCHAR(40),
    "detectedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "AnomalyDetectionResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Alert" (
    "id" UUID NOT NULL,
    "assignmentId" UUID NOT NULL,
    "observationId" UUID,
    "kpiBreachId" UUID NOT NULL,
    "acknowledgedByUserId" UUID,
    "resolvedByUserId" UUID,
    "lifecycleState" "AlertLifecycleState" NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,
    "acknowledgedAt" TIMESTAMPTZ(6),
    "resolvedAt" TIMESTAMPTZ(6),
    "resolutionReason" TEXT,
    "escalationLevel" INTEGER NOT NULL,
    "followUpRequired" BOOLEAN NOT NULL,

    CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AlertEscalation" (
    "id" UUID NOT NULL,
    "alertId" UUID NOT NULL,
    "recipientUserId" UUID,
    "coverageAssignmentId" UUID,
    "escalationLevel" INTEGER NOT NULL,
    "escalatedAt" TIMESTAMPTZ(6) NOT NULL,
    "reason" TEXT,

    CONSTRAINT "AlertEscalation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RootCauseCategory" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "createdByUserId" UUID,
    "name" VARCHAR(160) NOT NULL,
    "isDefault" BOOLEAN NOT NULL,
    "status" "RootCauseCategoryStatus" NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "RootCauseCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RootCauseRecord" (
    "id" UUID NOT NULL,
    "alertId" UUID NOT NULL,
    "categoryId" UUID NOT NULL,
    "createdByUserId" UUID NOT NULL,
    "updatedByUserId" UUID,
    "note" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,
    "updatedAt" TIMESTAMPTZ(6),

    CONSTRAINT "RootCauseRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FollowUpRecord" (
    "id" UUID NOT NULL,
    "alertId" UUID NOT NULL,
    "updatedByUserId" UUID NOT NULL,
    "status" "FollowUpStatus" NOT NULL,
    "summary" TEXT,
    "requiredForResolution" BOOLEAN NOT NULL,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "FollowUpRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamActivity" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "teamId" UUID NOT NULL,
    "ownerUserId" UUID NOT NULL,
    "createdByUserId" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "dueAt" TIMESTAMPTZ(6),
    "status" VARCHAR(24) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,
    "completedAt" TIMESTAMPTZ(6),

    CONSTRAINT "TeamActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Comment" (
    "id" UUID NOT NULL,
    "authorUserId" UUID NOT NULL,
    "alertId" UUID,
    "observationId" UUID,
    "teamActivityId" UUID,
    "commentType" "CommentType" NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Comment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Evidence" (
    "id" UUID NOT NULL,
    "uploadedByUserId" UUID NOT NULL,
    "alertId" UUID,
    "observationId" UUID,
    "teamActivityId" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,
    "retentionUntil" TIMESTAMPTZ(6),

    CONSTRAINT "Evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EvidenceVersion" (
    "id" UUID NOT NULL,
    "evidenceId" UUID NOT NULL,
    "versionNo" INTEGER NOT NULL,
    "storageKey" VARCHAR(500) NOT NULL,
    "fileName" VARCHAR(255) NOT NULL,
    "mediaType" VARCHAR(80) NOT NULL,
    "sizeBytes" BIGINT NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "scanStatus" "EvidenceScanStatus" NOT NULL,
    "scannedAt" TIMESTAMPTZ(6),
    "uploadedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "EvidenceVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" UUID NOT NULL,
    "recipientUserId" UUID,
    "recipientPlatformOperatorId" UUID,
    "notificationType" VARCHAR(80) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "bodySummary" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,
    "readAt" TIMESTAMPTZ(6),

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationDeliveryAttempt" (
    "id" UUID NOT NULL,
    "notificationId" UUID NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "attemptNo" INTEGER NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "attemptedAt" TIMESTAMPTZ(6),
    "retryAfterAt" TIMESTAMPTZ(6),
    "failureCode" VARCHAR(80),

    CONSTRAINT "NotificationDeliveryAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Organization" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "industry" VARCHAR(100),
    "timezone" VARCHAR(64) NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrganizationUnit" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "parentUnitId" UUID,
    "name" VARCHAR(200) NOT NULL,
    "unitType" VARCHAR(80) NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "OrganizationUnit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Team" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "organizationUnitId" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Team_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamLeaderAssignment" (
    "id" UUID NOT NULL,
    "teamId" UUID NOT NULL,
    "teamLeaderUserId" UUID NOT NULL,
    "assignedByUserId" UUID,
    "startAt" TIMESTAMPTZ(6) NOT NULL,
    "endAt" TIMESTAMPTZ(6),
    "status" VARCHAR(24) NOT NULL,

    CONSTRAINT "TeamLeaderAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamMembership" (
    "id" UUID NOT NULL,
    "teamId" UUID NOT NULL,
    "memberUserId" UUID NOT NULL,
    "createdByUserId" UUID,
    "startAt" TIMESTAMPTZ(6) NOT NULL,
    "endAt" TIMESTAMPTZ(6),
    "isPrimary" BOOLEAN NOT NULL,
    "status" VARCHAR(24) NOT NULL,

    CONSTRAINT "TeamMembership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TransferRequest" (
    "id" UUID NOT NULL,
    "memberUserId" UUID NOT NULL,
    "sourceTeamId" UUID,
    "destinationTeamId" UUID NOT NULL,
    "requesterUserId" UUID NOT NULL,
    "decidedByUserId" UUID,
    "reason" TEXT NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,
    "decidedAt" TIMESTAMPTZ(6),

    CONSTRAINT "TransferRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformOperator" (
    "id" UUID NOT NULL,
    "displayName" VARCHAR(150) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "passwordHash" VARCHAR(255) NOT NULL,
    "accountStatus" VARCHAR(24) NOT NULL,
    "mfaStatus" VARCHAR(24) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,
    "deactivatedAt" TIMESTAMPTZ(6),

    CONSTRAINT "PlatformOperator_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformRoleAssignment" (
    "id" UUID NOT NULL,
    "platformOperatorId" UUID NOT NULL,
    "assignedByOperatorId" UUID,
    "role" "PlatformRole" NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "effectiveFrom" TIMESTAMPTZ(6) NOT NULL,
    "effectiveTo" TIMESTAMPTZ(6),

    CONSTRAINT "PlatformRoleAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformRoleAssignmentScope" (
    "id" UUID NOT NULL,
    "platformRoleAssignmentId" UUID NOT NULL,
    "tenantId" UUID,
    "scopeType" "PlatformScopeType" NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "PlatformRoleAssignmentScope_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformInvitation" (
    "id" UUID NOT NULL,
    "invitedByOperatorId" UUID NOT NULL,
    "activatedOperatorId" UUID,
    "inviteeEmail" VARCHAR(255) NOT NULL,
    "intendedRole" "PlatformRole" NOT NULL,
    "tokenHash" VARCHAR(255) NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "consumedAt" TIMESTAMPTZ(6),
    "status" VARCHAR(24) NOT NULL,

    CONSTRAINT "PlatformInvitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformMFAFactor" (
    "id" UUID NOT NULL,
    "platformOperatorId" UUID NOT NULL,
    "factorType" VARCHAR(16) NOT NULL DEFAULT 'TOTP',
    "encryptedSecret" BYTEA NOT NULL,
    "status" VARCHAR(20) NOT NULL,
    "enrolledAt" TIMESTAMPTZ(6),
    "lastVerifiedAt" TIMESTAMPTZ(6),

    CONSTRAINT "PlatformMFAFactor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformMFARecoveryCode" (
    "id" UUID NOT NULL,
    "platformOperatorId" UUID NOT NULL,
    "codeHash" VARCHAR(255) NOT NULL,
    "issuedAt" TIMESTAMPTZ(6) NOT NULL,
    "usedAt" TIMESTAMPTZ(6),

    CONSTRAINT "PlatformMFARecoveryCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformAuthSession" (
    "id" UUID NOT NULL,
    "platformOperatorId" UUID NOT NULL,
    "sessionTokenHash" VARCHAR(255) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "mfaVerifiedAt" TIMESTAMPTZ(6) NOT NULL,
    "lastSeenAt" TIMESTAMPTZ(6),
    "revokedAt" TIMESTAMPTZ(6),

    CONSTRAINT "PlatformAuthSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportTicket" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdByUserId" UUID NOT NULL,
    "assignedToOperatorId" UUID,
    "category" VARCHAR(40) NOT NULL,
    "priority" VARCHAR(20) NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "subject" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,
    "closedAt" TIMESTAMPTZ(6),

    CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportTicketMessage" (
    "id" UUID NOT NULL,
    "supportTicketId" UUID NOT NULL,
    "authorUserId" UUID,
    "authorOperatorId" UUID,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "SupportTicketMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecoveryCase" (
    "id" UUID NOT NULL,
    "supportTicketId" UUID NOT NULL,
    "targetUserId" UUID,
    "targetPlatformOperatorId" UUID,
    "verifiedByOperatorId" UUID,
    "approvedByCustomerSuperAdminUserId" UUID,
    "approvedByPlatformOperatorId" UUID,
    "verificationMethod" VARCHAR(40) NOT NULL,
    "verifiedAt" TIMESTAMPTZ(6),
    "verificationStatus" VARCHAR(24) NOT NULL,
    "caseStatus" VARCHAR(24) NOT NULL,
    "openedAt" TIMESTAMPTZ(6) NOT NULL,
    "closedAt" TIMESTAMPTZ(6),

    CONSTRAINT "RecoveryCase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecoveryAction" (
    "id" UUID NOT NULL,
    "recoveryCaseId" UUID NOT NULL,
    "actionTokenHash" VARCHAR(255) NOT NULL,
    "issuedAt" TIMESTAMPTZ(6) NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "usedAt" TIMESTAMPTZ(6),
    "status" VARCHAR(24) NOT NULL,

    CONSTRAINT "RecoveryAction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OperationalIncident" (
    "id" UUID NOT NULL,
    "acknowledgedByOperatorId" UUID,
    "resolvedByOperatorId" UUID,
    "serviceName" VARCHAR(80) NOT NULL,
    "severity" VARCHAR(20) NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "openedAt" TIMESTAMPTZ(6) NOT NULL,
    "resolvedAt" TIMESTAMPTZ(6),

    CONSTRAINT "OperationalIncident_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IncidentUpdate" (
    "id" UUID NOT NULL,
    "incidentId" UUID NOT NULL,
    "authorOperatorId" UUID NOT NULL,
    "updateType" VARCHAR(24) NOT NULL,
    "note" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "IncidentUpdate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tenant" (
    "id" UUID NOT NULL,
    "tenantCode" VARCHAR(40) NOT NULL,
    "contactEmail" VARCHAR(255) NOT NULL,
    "lifecycleState" "TenantState" NOT NULL,
    "suspensionReason" VARCHAR(40),
    "createdAt" TIMESTAMPTZ(6) NOT NULL,
    "activatedAt" TIMESTAMPTZ(6),
    "deactivatedAt" TIMESTAMPTZ(6),

    CONSTRAINT "Tenant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantProvisioningAttempt" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "attemptNo" INTEGER NOT NULL,
    "state" VARCHAR(24) NOT NULL,
    "startedAt" TIMESTAMPTZ(6) NOT NULL,
    "completedAt" TIMESTAMPTZ(6),
    "errorCode" VARCHAR(80),
    "retryAt" TIMESTAMPTZ(6),

    CONSTRAINT "TenantProvisioningAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantDeletionRequest" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "requestedByOperatorId" UUID NOT NULL,
    "approvedByOperatorId" UUID,
    "reason" TEXT NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "requestedAt" TIMESTAMPTZ(6) NOT NULL,
    "approvedAt" TIMESTAMPTZ(6),
    "executionGate" VARCHAR(40) NOT NULL DEFAULT 'BLOCKED_UNTIL_RETENTION_POLICY_APPROVED',

    CONSTRAINT "TenantDeletionRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantDeletionRetentionCheck" (
    "id" UUID NOT NULL,
    "deletionRequestId" UUID NOT NULL,
    "checkedByOperatorId" UUID NOT NULL,
    "dataCategory" VARCHAR(80) NOT NULL,
    "outcome" VARCHAR(24) NOT NULL,
    "policyVersion" VARCHAR(40),
    "checkedAt" TIMESTAMPTZ(6) NOT NULL,
    "summary" TEXT,

    CONSTRAINT "TenantDeletionRetentionCheck_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AIInsight_organizationId_idx" ON "AIInsight"("organizationId");

-- CreateIndex
CREATE INDEX "AIInsight_requestedByUserId_idx" ON "AIInsight"("requestedByUserId");

-- CreateIndex
CREATE INDEX "AIInsightObservation_aiInsightId_idx" ON "AIInsightObservation"("aiInsightId");

-- CreateIndex
CREATE INDEX "AIInsightObservation_observationId_idx" ON "AIInsightObservation"("observationId");

-- CreateIndex
CREATE UNIQUE INDEX "AIInsightObservation_aiInsightId_observationId_key" ON "AIInsightObservation"("aiInsightId", "observationId");

-- CreateIndex
CREATE INDEX "AIInsightAnomaly_aiInsightId_idx" ON "AIInsightAnomaly"("aiInsightId");

-- CreateIndex
CREATE INDEX "AIInsightAnomaly_anomalyDetectionResultId_idx" ON "AIInsightAnomaly"("anomalyDetectionResultId");

-- CreateIndex
CREATE UNIQUE INDEX "AIInsightAnomaly_aiInsightId_anomalyDetectionResultId_key" ON "AIInsightAnomaly"("aiInsightId", "anomalyDetectionResultId");

-- CreateIndex
CREATE INDEX "AIInsightAlert_aiInsightId_idx" ON "AIInsightAlert"("aiInsightId");

-- CreateIndex
CREATE INDEX "AIInsightAlert_alertId_idx" ON "AIInsightAlert"("alertId");

-- CreateIndex
CREATE UNIQUE INDEX "AIInsightAlert_aiInsightId_alertId_key" ON "AIInsightAlert"("aiInsightId", "alertId");

-- CreateIndex
CREATE INDEX "OrganizationStructureDraft_organizationId_idx" ON "OrganizationStructureDraft"("organizationId");

-- CreateIndex
CREATE INDEX "OrganizationStructureDraft_createdByUserId_idx" ON "OrganizationStructureDraft"("createdByUserId");

-- CreateIndex
CREATE INDEX "OrganizationStructureDraft_confirmedByUserId_idx" ON "OrganizationStructureDraft"("confirmedByUserId");

-- CreateIndex
CREATE UNIQUE INDEX "Plan_code_key" ON "Plan"("code");

-- CreateIndex
CREATE INDEX "PlanVersion_planId_idx" ON "PlanVersion"("planId");

-- CreateIndex
CREATE UNIQUE INDEX "PlanVersion_planId_versionNo_key" ON "PlanVersion"("planId", "versionNo");

-- CreateIndex
CREATE INDEX "Subscription_tenantId_idx" ON "Subscription"("tenantId");

-- CreateIndex
CREATE INDEX "Subscription_planVersionId_idx" ON "Subscription"("planVersionId");

-- CreateIndex
CREATE INDEX "SubscriptionChange_subscriptionId_idx" ON "SubscriptionChange"("subscriptionId");

-- CreateIndex
CREATE INDEX "SubscriptionChange_fromPlanVersionId_idx" ON "SubscriptionChange"("fromPlanVersionId");

-- CreateIndex
CREATE INDEX "SubscriptionChange_toPlanVersionId_idx" ON "SubscriptionChange"("toPlanVersionId");

-- CreateIndex
CREATE INDEX "SubscriptionChange_requestedByOperatorId_idx" ON "SubscriptionChange"("requestedByOperatorId");

-- CreateIndex
CREATE INDEX "PaymentConsent_subscriptionId_idx" ON "PaymentConsent"("subscriptionId");

-- CreateIndex
CREATE INDEX "PaymentMethodReference_subscriptionId_idx" ON "PaymentMethodReference"("subscriptionId");

-- CreateIndex
CREATE INDEX "PaymentAttempt_subscriptionId_idx" ON "PaymentAttempt"("subscriptionId");

-- CreateIndex
CREATE INDEX "PaymentAttempt_paymentMethodReferenceId_idx" ON "PaymentAttempt"("paymentMethodReferenceId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentAttempt_subscriptionId_attemptNo_key" ON "PaymentAttempt"("subscriptionId", "attemptNo");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentGracePeriod_failedPaymentAttemptId_key" ON "PaymentGracePeriod"("failedPaymentAttemptId");

-- CreateIndex
CREATE INDEX "PaymentGracePeriod_subscriptionId_idx" ON "PaymentGracePeriod"("subscriptionId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentProviderEvent_providerEventId_key" ON "PaymentProviderEvent"("providerEventId");

-- CreateIndex
CREATE INDEX "PaymentProviderEvent_paymentAttemptId_idx" ON "PaymentProviderEvent"("paymentAttemptId");

-- CreateIndex
CREATE INDEX "PaymentProviderEvent_subscriptionId_idx" ON "PaymentProviderEvent"("subscriptionId");

-- CreateIndex
CREATE INDEX "User_organizationId_idx" ON "User"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "User_id_organizationId_key" ON "User"("id", "organizationId");

-- CreateIndex
CREATE INDEX "RoleAssignment_userId_idx" ON "RoleAssignment"("userId");

-- CreateIndex
CREATE INDEX "RoleAssignment_assignedByUserId_idx" ON "RoleAssignment"("assignedByUserId");

-- CreateIndex
CREATE INDEX "RoleAssignmentScope_roleAssignmentId_idx" ON "RoleAssignmentScope"("roleAssignmentId");

-- CreateIndex
CREATE INDEX "RoleAssignmentScope_organizationUnitId_idx" ON "RoleAssignmentScope"("organizationUnitId");

-- CreateIndex
CREATE UNIQUE INDEX "RoleAssignmentScope_roleAssignmentId_organizationUnitId_key" ON "RoleAssignmentScope"("roleAssignmentId", "organizationUnitId");

-- CreateIndex
CREATE INDEX "CustomerInvitation_organizationId_idx" ON "CustomerInvitation"("organizationId");

-- CreateIndex
CREATE INDEX "CustomerInvitation_invitedByUserId_idx" ON "CustomerInvitation"("invitedByUserId");

-- CreateIndex
CREATE INDEX "CustomerInvitation_acceptedUserId_idx" ON "CustomerInvitation"("acceptedUserId");

-- CreateIndex
CREATE INDEX "CustomerInvitation_initialTeamId_idx" ON "CustomerInvitation"("initialTeamId");

-- CreateIndex
CREATE INDEX "CustomerInvitationScope_invitationId_idx" ON "CustomerInvitationScope"("invitationId");

-- CreateIndex
CREATE INDEX "CustomerInvitationScope_organizationUnitId_idx" ON "CustomerInvitationScope"("organizationUnitId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerInvitationScope_invitationId_organizationUnitId_key" ON "CustomerInvitationScope"("invitationId", "organizationUnitId");

-- CreateIndex
CREATE INDEX "CustomerMFAFactor_userId_idx" ON "CustomerMFAFactor"("userId");

-- CreateIndex
CREATE INDEX "CustomerMFARecoveryCode_userId_idx" ON "CustomerMFARecoveryCode"("userId");

-- CreateIndex
CREATE INDEX "CustomerAuthSession_userId_idx" ON "CustomerAuthSession"("userId");

-- CreateIndex
CREATE INDEX "AdminCoverageAssignment_organizationId_idx" ON "AdminCoverageAssignment"("organizationId");

-- CreateIndex
CREATE INDEX "AdminCoverageAssignment_absentAdminRoleAssignmentId_idx" ON "AdminCoverageAssignment"("absentAdminRoleAssignmentId");

-- CreateIndex
CREATE INDEX "AdminCoverageAssignment_coveringAdminRoleAssignmentId_idx" ON "AdminCoverageAssignment"("coveringAdminRoleAssignmentId");

-- CreateIndex
CREATE INDEX "AdminCoverageAssignment_createdByUserId_idx" ON "AdminCoverageAssignment"("createdByUserId");

-- CreateIndex
CREATE INDEX "AdminCoverageScope_coverageAssignmentId_idx" ON "AdminCoverageScope"("coverageAssignmentId");

-- CreateIndex
CREATE INDEX "AdminCoverageScope_organizationUnitId_idx" ON "AdminCoverageScope"("organizationUnitId");

-- CreateIndex
CREATE UNIQUE INDEX "AdminCoverageScope_coverageAssignmentId_organizationUnitId_key" ON "AdminCoverageScope"("coverageAssignmentId", "organizationUnitId");

-- CreateIndex
CREATE INDEX "AdminCoveragePermission_coverageAssignmentId_idx" ON "AdminCoveragePermission"("coverageAssignmentId");

-- CreateIndex
CREATE UNIQUE INDEX "AdminCoveragePermission_coverageAssignmentId_permissionCode_key" ON "AdminCoveragePermission"("coverageAssignmentId", "permissionCode");

-- CreateIndex
CREATE INDEX "DataSource_organizationId_idx" ON "DataSource"("organizationId");

-- CreateIndex
CREATE INDEX "DataSource_createdByUserId_idx" ON "DataSource"("createdByUserId");

-- CreateIndex
CREATE INDEX "DataSource_activatedByUserId_idx" ON "DataSource"("activatedByUserId");

-- CreateIndex
CREATE INDEX "DataSourceAccessGrant_dataSourceId_idx" ON "DataSourceAccessGrant"("dataSourceId");

-- CreateIndex
CREATE INDEX "DataSourceAccessGrant_organizationUnitId_idx" ON "DataSourceAccessGrant"("organizationUnitId");

-- CreateIndex
CREATE INDEX "DataSourceAccessGrant_teamId_idx" ON "DataSourceAccessGrant"("teamId");

-- CreateIndex
CREATE INDEX "DataSourceAccessGrant_grantedByRoleAssignmentId_idx" ON "DataSourceAccessGrant"("grantedByRoleAssignmentId");

-- CreateIndex
CREATE INDEX "DataSourceAccessPermission_accessGrantId_idx" ON "DataSourceAccessPermission"("accessGrantId");

-- CreateIndex
CREATE UNIQUE INDEX "DataSourceAccessPermission_accessGrantId_permissionCode_key" ON "DataSourceAccessPermission"("accessGrantId", "permissionCode");

-- CreateIndex
CREATE INDEX "DataSourceActivationRequest_dataSourceId_idx" ON "DataSourceActivationRequest"("dataSourceId");

-- CreateIndex
CREATE INDEX "DataSourceActivationRequest_requestedByUserId_idx" ON "DataSourceActivationRequest"("requestedByUserId");

-- CreateIndex
CREATE INDEX "DataSourceActivationRequest_reviewedByUserId_idx" ON "DataSourceActivationRequest"("reviewedByUserId");

-- CreateIndex
CREATE INDEX "DataSourceActivationRequest_validationRunId_idx" ON "DataSourceActivationRequest"("validationRunId");

-- CreateIndex
CREATE INDEX "IngestionRun_dataSourceId_idx" ON "IngestionRun"("dataSourceId");

-- CreateIndex
CREATE INDEX "IngestionRun_startedByUserId_idx" ON "IngestionRun"("startedByUserId");

-- CreateIndex
CREATE INDEX "DataQualityRule_dataSourceId_idx" ON "DataQualityRule"("dataSourceId");

-- CreateIndex
CREATE INDEX "DataQualityRule_createdByUserId_idx" ON "DataQualityRule"("createdByUserId");

-- CreateIndex
CREATE INDEX "SourceValidationRun_dataSourceId_idx" ON "SourceValidationRun"("dataSourceId");

-- CreateIndex
CREATE INDEX "SourceValidationRun_ingestionRunId_idx" ON "SourceValidationRun"("ingestionRunId");

-- CreateIndex
CREATE INDEX "SourceValidationResult_validationRunId_idx" ON "SourceValidationResult"("validationRunId");

-- CreateIndex
CREATE INDEX "SourceValidationResult_dataQualityRuleId_idx" ON "SourceValidationResult"("dataQualityRuleId");

-- CreateIndex
CREATE INDEX "PhysicalField_dataSourceId_idx" ON "PhysicalField"("dataSourceId");

-- CreateIndex
CREATE INDEX "SemanticVariable_organizationId_idx" ON "SemanticVariable"("organizationId");

-- CreateIndex
CREATE INDEX "FieldMapping_physicalFieldId_idx" ON "FieldMapping"("physicalFieldId");

-- CreateIndex
CREATE INDEX "FieldMapping_semanticVariableId_idx" ON "FieldMapping"("semanticVariableId");

-- CreateIndex
CREATE INDEX "FieldMapping_createdByUserId_idx" ON "FieldMapping"("createdByUserId");

-- CreateIndex
CREATE INDEX "ExportJob_organizationId_idx" ON "ExportJob"("organizationId");

-- CreateIndex
CREATE INDEX "ExportJob_requestedByUserId_idx" ON "ExportJob"("requestedByUserId");

-- CreateIndex
CREATE INDEX "AuditEvent_actorUserId_idx" ON "AuditEvent"("actorUserId");

-- CreateIndex
CREATE INDEX "AuditEvent_actorPlatformOperatorId_idx" ON "AuditEvent"("actorPlatformOperatorId");

-- CreateIndex
CREATE INDEX "AuditEvent_tenantId_idx" ON "AuditEvent"("tenantId");

-- CreateIndex
CREATE INDEX "AuditEvent_organizationId_idx" ON "AuditEvent"("organizationId");

-- CreateIndex
CREATE INDEX "KPIDefinition_organizationId_idx" ON "KPIDefinition"("organizationId");

-- CreateIndex
CREATE INDEX "KPIDefinition_createdByUserId_idx" ON "KPIDefinition"("createdByUserId");

-- CreateIndex
CREATE UNIQUE INDEX "KPIDefinition_id_organizationId_key" ON "KPIDefinition"("id", "organizationId");

-- CreateIndex
CREATE INDEX "KPIDefinitionVersion_kpiDefinitionId_idx" ON "KPIDefinitionVersion"("kpiDefinitionId");

-- CreateIndex
CREATE UNIQUE INDEX "KPIDefinitionVersion_kpiDefinitionId_versionNo_key" ON "KPIDefinitionVersion"("kpiDefinitionId", "versionNo");

-- CreateIndex
CREATE INDEX "KPIFormulaVariable_definitionVersionId_idx" ON "KPIFormulaVariable"("definitionVersionId");

-- CreateIndex
CREATE INDEX "KPIFormulaVariable_semanticVariableId_idx" ON "KPIFormulaVariable"("semanticVariableId");

-- CreateIndex
CREATE UNIQUE INDEX "KPIFormulaVariable_definitionVersionId_variableAlias_key" ON "KPIFormulaVariable"("definitionVersionId", "variableAlias");

-- CreateIndex
CREATE INDEX "KPIAssignment_organizationId_idx" ON "KPIAssignment"("organizationId");

-- CreateIndex
CREATE INDEX "KPIAssignment_kpiDefinitionId_idx" ON "KPIAssignment"("kpiDefinitionId");

-- CreateIndex
CREATE INDEX "KPIAssignment_targetOrganizationUnitId_idx" ON "KPIAssignment"("targetOrganizationUnitId");

-- CreateIndex
CREATE INDEX "KPIAssignment_targetTeamId_idx" ON "KPIAssignment"("targetTeamId");

-- CreateIndex
CREATE INDEX "KPIAssignment_targetMemberUserId_idx" ON "KPIAssignment"("targetMemberUserId");

-- CreateIndex
CREATE INDEX "KPIAssignment_targetTeamLeaderUserId_idx" ON "KPIAssignment"("targetTeamLeaderUserId");

-- CreateIndex
CREATE INDEX "KPIAssignment_createdByUserId_idx" ON "KPIAssignment"("createdByUserId");

-- CreateIndex
CREATE INDEX "KPITarget_assignmentId_idx" ON "KPITarget"("assignmentId");

-- CreateIndex
CREATE UNIQUE INDEX "KPITarget_assignmentId_versionNo_key" ON "KPITarget"("assignmentId", "versionNo");

-- CreateIndex
CREATE INDEX "KPIObservation_assignmentId_idx" ON "KPIObservation"("assignmentId");

-- CreateIndex
CREATE INDEX "KPIObservation_definitionVersionId_idx" ON "KPIObservation"("definitionVersionId");

-- CreateIndex
CREATE INDEX "KPIObservation_targetId_idx" ON "KPIObservation"("targetId");

-- CreateIndex
CREATE UNIQUE INDEX "KPIStatus_observationId_key" ON "KPIStatus"("observationId");

-- CreateIndex
CREATE INDEX "KPIStatus_assignmentId_idx" ON "KPIStatus"("assignmentId");

-- CreateIndex
CREATE INDEX "KPIStatus_targetId_idx" ON "KPIStatus"("targetId");

-- CreateIndex
CREATE UNIQUE INDEX "KPIStatus_assignmentId_periodType_periodStart_periodEnd_key" ON "KPIStatus"("assignmentId", "periodType", "periodStart", "periodEnd");

-- CreateIndex
CREATE INDEX "KPIBreach_observationId_idx" ON "KPIBreach"("observationId");

-- CreateIndex
CREATE INDEX "KPIBreach_targetId_idx" ON "KPIBreach"("targetId");

-- CreateIndex
CREATE INDEX "AnomalyDetectionResult_observationId_idx" ON "AnomalyDetectionResult"("observationId");

-- CreateIndex
CREATE UNIQUE INDEX "Alert_kpiBreachId_key" ON "Alert"("kpiBreachId");

-- CreateIndex
CREATE INDEX "Alert_assignmentId_idx" ON "Alert"("assignmentId");

-- CreateIndex
CREATE INDEX "Alert_observationId_idx" ON "Alert"("observationId");

-- CreateIndex
CREATE INDEX "Alert_acknowledgedByUserId_idx" ON "Alert"("acknowledgedByUserId");

-- CreateIndex
CREATE INDEX "Alert_resolvedByUserId_idx" ON "Alert"("resolvedByUserId");

-- CreateIndex
CREATE INDEX "AlertEscalation_alertId_idx" ON "AlertEscalation"("alertId");

-- CreateIndex
CREATE INDEX "AlertEscalation_recipientUserId_idx" ON "AlertEscalation"("recipientUserId");

-- CreateIndex
CREATE INDEX "AlertEscalation_coverageAssignmentId_idx" ON "AlertEscalation"("coverageAssignmentId");

-- CreateIndex
CREATE INDEX "RootCauseCategory_organizationId_idx" ON "RootCauseCategory"("organizationId");

-- CreateIndex
CREATE INDEX "RootCauseCategory_createdByUserId_idx" ON "RootCauseCategory"("createdByUserId");

-- CreateIndex
CREATE UNIQUE INDEX "RootCauseRecord_alertId_key" ON "RootCauseRecord"("alertId");

-- CreateIndex
CREATE INDEX "RootCauseRecord_categoryId_idx" ON "RootCauseRecord"("categoryId");

-- CreateIndex
CREATE INDEX "RootCauseRecord_createdByUserId_idx" ON "RootCauseRecord"("createdByUserId");

-- CreateIndex
CREATE INDEX "RootCauseRecord_updatedByUserId_idx" ON "RootCauseRecord"("updatedByUserId");

-- CreateIndex
CREATE UNIQUE INDEX "FollowUpRecord_alertId_key" ON "FollowUpRecord"("alertId");

-- CreateIndex
CREATE INDEX "FollowUpRecord_updatedByUserId_idx" ON "FollowUpRecord"("updatedByUserId");

-- CreateIndex
CREATE INDEX "TeamActivity_organizationId_idx" ON "TeamActivity"("organizationId");

-- CreateIndex
CREATE INDEX "TeamActivity_teamId_idx" ON "TeamActivity"("teamId");

-- CreateIndex
CREATE INDEX "TeamActivity_ownerUserId_idx" ON "TeamActivity"("ownerUserId");

-- CreateIndex
CREATE INDEX "TeamActivity_createdByUserId_idx" ON "TeamActivity"("createdByUserId");

-- CreateIndex
CREATE INDEX "Comment_authorUserId_idx" ON "Comment"("authorUserId");

-- CreateIndex
CREATE INDEX "Comment_alertId_idx" ON "Comment"("alertId");

-- CreateIndex
CREATE INDEX "Comment_observationId_idx" ON "Comment"("observationId");

-- CreateIndex
CREATE INDEX "Comment_teamActivityId_idx" ON "Comment"("teamActivityId");

-- CreateIndex
CREATE INDEX "Evidence_uploadedByUserId_idx" ON "Evidence"("uploadedByUserId");

-- CreateIndex
CREATE INDEX "Evidence_alertId_idx" ON "Evidence"("alertId");

-- CreateIndex
CREATE INDEX "Evidence_observationId_idx" ON "Evidence"("observationId");

-- CreateIndex
CREATE INDEX "Evidence_teamActivityId_idx" ON "Evidence"("teamActivityId");

-- CreateIndex
CREATE INDEX "EvidenceVersion_evidenceId_idx" ON "EvidenceVersion"("evidenceId");

-- CreateIndex
CREATE UNIQUE INDEX "EvidenceVersion_evidenceId_versionNo_key" ON "EvidenceVersion"("evidenceId", "versionNo");

-- CreateIndex
CREATE INDEX "Notification_recipientUserId_idx" ON "Notification"("recipientUserId");

-- CreateIndex
CREATE INDEX "Notification_recipientPlatformOperatorId_idx" ON "Notification"("recipientPlatformOperatorId");

-- CreateIndex
CREATE INDEX "NotificationDeliveryAttempt_notificationId_idx" ON "NotificationDeliveryAttempt"("notificationId");

-- CreateIndex
CREATE UNIQUE INDEX "NotificationDeliveryAttempt_notificationId_attemptNo_key" ON "NotificationDeliveryAttempt"("notificationId", "attemptNo");

-- CreateIndex
CREATE UNIQUE INDEX "Organization_tenantId_key" ON "Organization"("tenantId");

-- CreateIndex
CREATE INDEX "OrganizationUnit_organizationId_idx" ON "OrganizationUnit"("organizationId");

-- CreateIndex
CREATE INDEX "OrganizationUnit_parentUnitId_idx" ON "OrganizationUnit"("parentUnitId");

-- CreateIndex
CREATE UNIQUE INDEX "OrganizationUnit_id_organizationId_key" ON "OrganizationUnit"("id", "organizationId");

-- CreateIndex
CREATE INDEX "Team_organizationId_idx" ON "Team"("organizationId");

-- CreateIndex
CREATE INDEX "Team_organizationUnitId_idx" ON "Team"("organizationUnitId");

-- CreateIndex
CREATE UNIQUE INDEX "Team_id_organizationId_key" ON "Team"("id", "organizationId");

-- CreateIndex
CREATE INDEX "TeamLeaderAssignment_teamId_idx" ON "TeamLeaderAssignment"("teamId");

-- CreateIndex
CREATE INDEX "TeamLeaderAssignment_teamLeaderUserId_idx" ON "TeamLeaderAssignment"("teamLeaderUserId");

-- CreateIndex
CREATE INDEX "TeamLeaderAssignment_assignedByUserId_idx" ON "TeamLeaderAssignment"("assignedByUserId");

-- CreateIndex
CREATE INDEX "TeamMembership_teamId_idx" ON "TeamMembership"("teamId");

-- CreateIndex
CREATE INDEX "TeamMembership_memberUserId_idx" ON "TeamMembership"("memberUserId");

-- CreateIndex
CREATE INDEX "TeamMembership_createdByUserId_idx" ON "TeamMembership"("createdByUserId");

-- CreateIndex
CREATE INDEX "TransferRequest_memberUserId_idx" ON "TransferRequest"("memberUserId");

-- CreateIndex
CREATE INDEX "TransferRequest_sourceTeamId_idx" ON "TransferRequest"("sourceTeamId");

-- CreateIndex
CREATE INDEX "TransferRequest_destinationTeamId_idx" ON "TransferRequest"("destinationTeamId");

-- CreateIndex
CREATE INDEX "TransferRequest_requesterUserId_idx" ON "TransferRequest"("requesterUserId");

-- CreateIndex
CREATE INDEX "TransferRequest_decidedByUserId_idx" ON "TransferRequest"("decidedByUserId");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformOperator_email_key" ON "PlatformOperator"("email");

-- CreateIndex
CREATE INDEX "PlatformRoleAssignment_platformOperatorId_idx" ON "PlatformRoleAssignment"("platformOperatorId");

-- CreateIndex
CREATE INDEX "PlatformRoleAssignment_assignedByOperatorId_idx" ON "PlatformRoleAssignment"("assignedByOperatorId");

-- CreateIndex
CREATE INDEX "PlatformRoleAssignmentScope_platformRoleAssignmentId_idx" ON "PlatformRoleAssignmentScope"("platformRoleAssignmentId");

-- CreateIndex
CREATE INDEX "PlatformRoleAssignmentScope_tenantId_idx" ON "PlatformRoleAssignmentScope"("tenantId");

-- CreateIndex
CREATE INDEX "PlatformInvitation_invitedByOperatorId_idx" ON "PlatformInvitation"("invitedByOperatorId");

-- CreateIndex
CREATE INDEX "PlatformInvitation_activatedOperatorId_idx" ON "PlatformInvitation"("activatedOperatorId");

-- CreateIndex
CREATE INDEX "PlatformMFAFactor_platformOperatorId_idx" ON "PlatformMFAFactor"("platformOperatorId");

-- CreateIndex
CREATE INDEX "PlatformMFARecoveryCode_platformOperatorId_idx" ON "PlatformMFARecoveryCode"("platformOperatorId");

-- CreateIndex
CREATE INDEX "PlatformAuthSession_platformOperatorId_idx" ON "PlatformAuthSession"("platformOperatorId");

-- CreateIndex
CREATE INDEX "SupportTicket_tenantId_idx" ON "SupportTicket"("tenantId");

-- CreateIndex
CREATE INDEX "SupportTicket_createdByUserId_idx" ON "SupportTicket"("createdByUserId");

-- CreateIndex
CREATE INDEX "SupportTicket_assignedToOperatorId_idx" ON "SupportTicket"("assignedToOperatorId");

-- CreateIndex
CREATE INDEX "SupportTicketMessage_supportTicketId_idx" ON "SupportTicketMessage"("supportTicketId");

-- CreateIndex
CREATE INDEX "SupportTicketMessage_authorUserId_idx" ON "SupportTicketMessage"("authorUserId");

-- CreateIndex
CREATE INDEX "SupportTicketMessage_authorOperatorId_idx" ON "SupportTicketMessage"("authorOperatorId");

-- CreateIndex
CREATE UNIQUE INDEX "RecoveryCase_supportTicketId_key" ON "RecoveryCase"("supportTicketId");

-- CreateIndex
CREATE INDEX "RecoveryCase_targetUserId_idx" ON "RecoveryCase"("targetUserId");

-- CreateIndex
CREATE INDEX "RecoveryCase_targetPlatformOperatorId_idx" ON "RecoveryCase"("targetPlatformOperatorId");

-- CreateIndex
CREATE INDEX "RecoveryCase_verifiedByOperatorId_idx" ON "RecoveryCase"("verifiedByOperatorId");

-- CreateIndex
CREATE INDEX "RecoveryCase_approvedByCustomerSuperAdminUserId_idx" ON "RecoveryCase"("approvedByCustomerSuperAdminUserId");

-- CreateIndex
CREATE INDEX "RecoveryCase_approvedByPlatformOperatorId_idx" ON "RecoveryCase"("approvedByPlatformOperatorId");

-- CreateIndex
CREATE INDEX "RecoveryAction_recoveryCaseId_idx" ON "RecoveryAction"("recoveryCaseId");

-- CreateIndex
CREATE INDEX "OperationalIncident_acknowledgedByOperatorId_idx" ON "OperationalIncident"("acknowledgedByOperatorId");

-- CreateIndex
CREATE INDEX "OperationalIncident_resolvedByOperatorId_idx" ON "OperationalIncident"("resolvedByOperatorId");

-- CreateIndex
CREATE INDEX "IncidentUpdate_incidentId_idx" ON "IncidentUpdate"("incidentId");

-- CreateIndex
CREATE INDEX "IncidentUpdate_authorOperatorId_idx" ON "IncidentUpdate"("authorOperatorId");

-- CreateIndex
CREATE UNIQUE INDEX "Tenant_tenantCode_key" ON "Tenant"("tenantCode");

-- CreateIndex
CREATE INDEX "TenantProvisioningAttempt_tenantId_idx" ON "TenantProvisioningAttempt"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "TenantProvisioningAttempt_tenantId_attemptNo_key" ON "TenantProvisioningAttempt"("tenantId", "attemptNo");

-- CreateIndex
CREATE INDEX "TenantDeletionRequest_tenantId_idx" ON "TenantDeletionRequest"("tenantId");

-- CreateIndex
CREATE INDEX "TenantDeletionRequest_requestedByOperatorId_idx" ON "TenantDeletionRequest"("requestedByOperatorId");

-- CreateIndex
CREATE INDEX "TenantDeletionRequest_approvedByOperatorId_idx" ON "TenantDeletionRequest"("approvedByOperatorId");

-- CreateIndex
CREATE INDEX "TenantDeletionRetentionCheck_deletionRequestId_idx" ON "TenantDeletionRetentionCheck"("deletionRequestId");

-- CreateIndex
CREATE INDEX "TenantDeletionRetentionCheck_checkedByOperatorId_idx" ON "TenantDeletionRetentionCheck"("checkedByOperatorId");

-- AddForeignKey
ALTER TABLE "AIInsight" ADD CONSTRAINT "AIInsight_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIInsight" ADD CONSTRAINT "AIInsight_requestedByUserId_organizationId_fkey" FOREIGN KEY ("requestedByUserId", "organizationId") REFERENCES "User"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIInsightObservation" ADD CONSTRAINT "AIInsightObservation_aiInsightId_fkey" FOREIGN KEY ("aiInsightId") REFERENCES "AIInsight"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIInsightObservation" ADD CONSTRAINT "AIInsightObservation_observationId_fkey" FOREIGN KEY ("observationId") REFERENCES "KPIObservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIInsightAnomaly" ADD CONSTRAINT "AIInsightAnomaly_aiInsightId_fkey" FOREIGN KEY ("aiInsightId") REFERENCES "AIInsight"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIInsightAnomaly" ADD CONSTRAINT "AIInsightAnomaly_anomalyDetectionResultId_fkey" FOREIGN KEY ("anomalyDetectionResultId") REFERENCES "AnomalyDetectionResult"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIInsightAlert" ADD CONSTRAINT "AIInsightAlert_aiInsightId_fkey" FOREIGN KEY ("aiInsightId") REFERENCES "AIInsight"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIInsightAlert" ADD CONSTRAINT "AIInsightAlert_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "Alert"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationStructureDraft" ADD CONSTRAINT "OrganizationStructureDraft_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationStructureDraft" ADD CONSTRAINT "OrganizationStructureDraft_createdByUserId_organizationId_fkey" FOREIGN KEY ("createdByUserId", "organizationId") REFERENCES "User"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationStructureDraft" ADD CONSTRAINT "OrganizationStructureDraft_confirmedByUserId_organizationI_fkey" FOREIGN KEY ("confirmedByUserId", "organizationId") REFERENCES "User"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanVersion" ADD CONSTRAINT "PlanVersion_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Plan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_planVersionId_fkey" FOREIGN KEY ("planVersionId") REFERENCES "PlanVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionChange" ADD CONSTRAINT "SubscriptionChange_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionChange" ADD CONSTRAINT "SubscriptionChange_fromPlanVersionId_fkey" FOREIGN KEY ("fromPlanVersionId") REFERENCES "PlanVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionChange" ADD CONSTRAINT "SubscriptionChange_toPlanVersionId_fkey" FOREIGN KEY ("toPlanVersionId") REFERENCES "PlanVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionChange" ADD CONSTRAINT "SubscriptionChange_requestedByOperatorId_fkey" FOREIGN KEY ("requestedByOperatorId") REFERENCES "PlatformOperator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentConsent" ADD CONSTRAINT "PaymentConsent_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentMethodReference" ADD CONSTRAINT "PaymentMethodReference_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAttempt" ADD CONSTRAINT "PaymentAttempt_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAttempt" ADD CONSTRAINT "PaymentAttempt_paymentMethodReferenceId_fkey" FOREIGN KEY ("paymentMethodReferenceId") REFERENCES "PaymentMethodReference"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentGracePeriod" ADD CONSTRAINT "PaymentGracePeriod_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentGracePeriod" ADD CONSTRAINT "PaymentGracePeriod_failedPaymentAttemptId_fkey" FOREIGN KEY ("failedPaymentAttemptId") REFERENCES "PaymentAttempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentProviderEvent" ADD CONSTRAINT "PaymentProviderEvent_paymentAttemptId_fkey" FOREIGN KEY ("paymentAttemptId") REFERENCES "PaymentAttempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentProviderEvent" ADD CONSTRAINT "PaymentProviderEvent_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoleAssignment" ADD CONSTRAINT "RoleAssignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoleAssignment" ADD CONSTRAINT "RoleAssignment_assignedByUserId_fkey" FOREIGN KEY ("assignedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoleAssignmentScope" ADD CONSTRAINT "RoleAssignmentScope_roleAssignmentId_fkey" FOREIGN KEY ("roleAssignmentId") REFERENCES "RoleAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoleAssignmentScope" ADD CONSTRAINT "RoleAssignmentScope_organizationUnitId_fkey" FOREIGN KEY ("organizationUnitId") REFERENCES "OrganizationUnit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerInvitation" ADD CONSTRAINT "CustomerInvitation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerInvitation" ADD CONSTRAINT "CustomerInvitation_invitedByUserId_organizationId_fkey" FOREIGN KEY ("invitedByUserId", "organizationId") REFERENCES "User"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerInvitation" ADD CONSTRAINT "CustomerInvitation_acceptedUserId_organizationId_fkey" FOREIGN KEY ("acceptedUserId", "organizationId") REFERENCES "User"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerInvitation" ADD CONSTRAINT "CustomerInvitation_initialTeamId_organizationId_fkey" FOREIGN KEY ("initialTeamId", "organizationId") REFERENCES "Team"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerInvitationScope" ADD CONSTRAINT "CustomerInvitationScope_invitationId_fkey" FOREIGN KEY ("invitationId") REFERENCES "CustomerInvitation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerInvitationScope" ADD CONSTRAINT "CustomerInvitationScope_organizationUnitId_fkey" FOREIGN KEY ("organizationUnitId") REFERENCES "OrganizationUnit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerMFAFactor" ADD CONSTRAINT "CustomerMFAFactor_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerMFARecoveryCode" ADD CONSTRAINT "CustomerMFARecoveryCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerAuthSession" ADD CONSTRAINT "CustomerAuthSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminCoverageAssignment" ADD CONSTRAINT "AdminCoverageAssignment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminCoverageAssignment" ADD CONSTRAINT "AdminCoverageAssignment_absentAdminRoleAssignmentId_fkey" FOREIGN KEY ("absentAdminRoleAssignmentId") REFERENCES "RoleAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminCoverageAssignment" ADD CONSTRAINT "AdminCoverageAssignment_coveringAdminRoleAssignmentId_fkey" FOREIGN KEY ("coveringAdminRoleAssignmentId") REFERENCES "RoleAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminCoverageAssignment" ADD CONSTRAINT "AdminCoverageAssignment_createdByUserId_organizationId_fkey" FOREIGN KEY ("createdByUserId", "organizationId") REFERENCES "User"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminCoverageScope" ADD CONSTRAINT "AdminCoverageScope_coverageAssignmentId_fkey" FOREIGN KEY ("coverageAssignmentId") REFERENCES "AdminCoverageAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminCoverageScope" ADD CONSTRAINT "AdminCoverageScope_organizationUnitId_fkey" FOREIGN KEY ("organizationUnitId") REFERENCES "OrganizationUnit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminCoveragePermission" ADD CONSTRAINT "AdminCoveragePermission_coverageAssignmentId_fkey" FOREIGN KEY ("coverageAssignmentId") REFERENCES "AdminCoverageAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataSource" ADD CONSTRAINT "DataSource_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataSource" ADD CONSTRAINT "DataSource_createdByUserId_organizationId_fkey" FOREIGN KEY ("createdByUserId", "organizationId") REFERENCES "User"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataSource" ADD CONSTRAINT "DataSource_activatedByUserId_organizationId_fkey" FOREIGN KEY ("activatedByUserId", "organizationId") REFERENCES "User"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataSourceAccessGrant" ADD CONSTRAINT "DataSourceAccessGrant_dataSourceId_fkey" FOREIGN KEY ("dataSourceId") REFERENCES "DataSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataSourceAccessGrant" ADD CONSTRAINT "DataSourceAccessGrant_organizationUnitId_fkey" FOREIGN KEY ("organizationUnitId") REFERENCES "OrganizationUnit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataSourceAccessGrant" ADD CONSTRAINT "DataSourceAccessGrant_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataSourceAccessGrant" ADD CONSTRAINT "DataSourceAccessGrant_grantedByRoleAssignmentId_fkey" FOREIGN KEY ("grantedByRoleAssignmentId") REFERENCES "RoleAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataSourceAccessPermission" ADD CONSTRAINT "DataSourceAccessPermission_accessGrantId_fkey" FOREIGN KEY ("accessGrantId") REFERENCES "DataSourceAccessGrant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataSourceActivationRequest" ADD CONSTRAINT "DataSourceActivationRequest_dataSourceId_fkey" FOREIGN KEY ("dataSourceId") REFERENCES "DataSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataSourceActivationRequest" ADD CONSTRAINT "DataSourceActivationRequest_requestedByUserId_fkey" FOREIGN KEY ("requestedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataSourceActivationRequest" ADD CONSTRAINT "DataSourceActivationRequest_reviewedByUserId_fkey" FOREIGN KEY ("reviewedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataSourceActivationRequest" ADD CONSTRAINT "DataSourceActivationRequest_validationRunId_fkey" FOREIGN KEY ("validationRunId") REFERENCES "SourceValidationRun"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IngestionRun" ADD CONSTRAINT "IngestionRun_dataSourceId_fkey" FOREIGN KEY ("dataSourceId") REFERENCES "DataSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IngestionRun" ADD CONSTRAINT "IngestionRun_startedByUserId_fkey" FOREIGN KEY ("startedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataQualityRule" ADD CONSTRAINT "DataQualityRule_dataSourceId_fkey" FOREIGN KEY ("dataSourceId") REFERENCES "DataSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataQualityRule" ADD CONSTRAINT "DataQualityRule_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SourceValidationRun" ADD CONSTRAINT "SourceValidationRun_dataSourceId_fkey" FOREIGN KEY ("dataSourceId") REFERENCES "DataSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SourceValidationRun" ADD CONSTRAINT "SourceValidationRun_ingestionRunId_fkey" FOREIGN KEY ("ingestionRunId") REFERENCES "IngestionRun"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SourceValidationResult" ADD CONSTRAINT "SourceValidationResult_validationRunId_fkey" FOREIGN KEY ("validationRunId") REFERENCES "SourceValidationRun"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SourceValidationResult" ADD CONSTRAINT "SourceValidationResult_dataQualityRuleId_fkey" FOREIGN KEY ("dataQualityRuleId") REFERENCES "DataQualityRule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhysicalField" ADD CONSTRAINT "PhysicalField_dataSourceId_fkey" FOREIGN KEY ("dataSourceId") REFERENCES "DataSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SemanticVariable" ADD CONSTRAINT "SemanticVariable_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FieldMapping" ADD CONSTRAINT "FieldMapping_physicalFieldId_fkey" FOREIGN KEY ("physicalFieldId") REFERENCES "PhysicalField"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FieldMapping" ADD CONSTRAINT "FieldMapping_semanticVariableId_fkey" FOREIGN KEY ("semanticVariableId") REFERENCES "SemanticVariable"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FieldMapping" ADD CONSTRAINT "FieldMapping_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExportJob" ADD CONSTRAINT "ExportJob_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExportJob" ADD CONSTRAINT "ExportJob_requestedByUserId_organizationId_fkey" FOREIGN KEY ("requestedByUserId", "organizationId") REFERENCES "User"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_actorUserId_organizationId_fkey" FOREIGN KEY ("actorUserId", "organizationId") REFERENCES "User"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_actorPlatformOperatorId_fkey" FOREIGN KEY ("actorPlatformOperatorId") REFERENCES "PlatformOperator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KPIDefinition" ADD CONSTRAINT "KPIDefinition_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KPIDefinition" ADD CONSTRAINT "KPIDefinition_createdByUserId_organizationId_fkey" FOREIGN KEY ("createdByUserId", "organizationId") REFERENCES "User"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KPIDefinitionVersion" ADD CONSTRAINT "KPIDefinitionVersion_kpiDefinitionId_fkey" FOREIGN KEY ("kpiDefinitionId") REFERENCES "KPIDefinition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KPIFormulaVariable" ADD CONSTRAINT "KPIFormulaVariable_definitionVersionId_fkey" FOREIGN KEY ("definitionVersionId") REFERENCES "KPIDefinitionVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KPIFormulaVariable" ADD CONSTRAINT "KPIFormulaVariable_semanticVariableId_fkey" FOREIGN KEY ("semanticVariableId") REFERENCES "SemanticVariable"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KPIAssignment" ADD CONSTRAINT "KPIAssignment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KPIAssignment" ADD CONSTRAINT "KPIAssignment_kpiDefinitionId_organizationId_fkey" FOREIGN KEY ("kpiDefinitionId", "organizationId") REFERENCES "KPIDefinition"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KPIAssignment" ADD CONSTRAINT "KPIAssignment_targetOrganizationUnitId_organizationId_fkey" FOREIGN KEY ("targetOrganizationUnitId", "organizationId") REFERENCES "OrganizationUnit"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KPIAssignment" ADD CONSTRAINT "KPIAssignment_targetTeamId_organizationId_fkey" FOREIGN KEY ("targetTeamId", "organizationId") REFERENCES "Team"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KPIAssignment" ADD CONSTRAINT "KPIAssignment_targetMemberUserId_organizationId_fkey" FOREIGN KEY ("targetMemberUserId", "organizationId") REFERENCES "User"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KPIAssignment" ADD CONSTRAINT "KPIAssignment_targetTeamLeaderUserId_organizationId_fkey" FOREIGN KEY ("targetTeamLeaderUserId", "organizationId") REFERENCES "User"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KPIAssignment" ADD CONSTRAINT "KPIAssignment_createdByUserId_organizationId_fkey" FOREIGN KEY ("createdByUserId", "organizationId") REFERENCES "User"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KPITarget" ADD CONSTRAINT "KPITarget_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "KPIAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KPIObservation" ADD CONSTRAINT "KPIObservation_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "KPIAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KPIObservation" ADD CONSTRAINT "KPIObservation_definitionVersionId_fkey" FOREIGN KEY ("definitionVersionId") REFERENCES "KPIDefinitionVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KPIObservation" ADD CONSTRAINT "KPIObservation_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "KPITarget"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KPIStatus" ADD CONSTRAINT "KPIStatus_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "KPIAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KPIStatus" ADD CONSTRAINT "KPIStatus_observationId_fkey" FOREIGN KEY ("observationId") REFERENCES "KPIObservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KPIStatus" ADD CONSTRAINT "KPIStatus_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "KPITarget"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KPIBreach" ADD CONSTRAINT "KPIBreach_observationId_fkey" FOREIGN KEY ("observationId") REFERENCES "KPIObservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KPIBreach" ADD CONSTRAINT "KPIBreach_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "KPITarget"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnomalyDetectionResult" ADD CONSTRAINT "AnomalyDetectionResult_observationId_fkey" FOREIGN KEY ("observationId") REFERENCES "KPIObservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "KPIAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_observationId_fkey" FOREIGN KEY ("observationId") REFERENCES "KPIObservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_kpiBreachId_fkey" FOREIGN KEY ("kpiBreachId") REFERENCES "KPIBreach"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_acknowledgedByUserId_fkey" FOREIGN KEY ("acknowledgedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_resolvedByUserId_fkey" FOREIGN KEY ("resolvedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AlertEscalation" ADD CONSTRAINT "AlertEscalation_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "Alert"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AlertEscalation" ADD CONSTRAINT "AlertEscalation_recipientUserId_fkey" FOREIGN KEY ("recipientUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AlertEscalation" ADD CONSTRAINT "AlertEscalation_coverageAssignmentId_fkey" FOREIGN KEY ("coverageAssignmentId") REFERENCES "AdminCoverageAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RootCauseCategory" ADD CONSTRAINT "RootCauseCategory_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RootCauseCategory" ADD CONSTRAINT "RootCauseCategory_createdByUserId_organizationId_fkey" FOREIGN KEY ("createdByUserId", "organizationId") REFERENCES "User"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RootCauseRecord" ADD CONSTRAINT "RootCauseRecord_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "Alert"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RootCauseRecord" ADD CONSTRAINT "RootCauseRecord_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "RootCauseCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RootCauseRecord" ADD CONSTRAINT "RootCauseRecord_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RootCauseRecord" ADD CONSTRAINT "RootCauseRecord_updatedByUserId_fkey" FOREIGN KEY ("updatedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FollowUpRecord" ADD CONSTRAINT "FollowUpRecord_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "Alert"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FollowUpRecord" ADD CONSTRAINT "FollowUpRecord_updatedByUserId_fkey" FOREIGN KEY ("updatedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamActivity" ADD CONSTRAINT "TeamActivity_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamActivity" ADD CONSTRAINT "TeamActivity_teamId_organizationId_fkey" FOREIGN KEY ("teamId", "organizationId") REFERENCES "Team"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamActivity" ADD CONSTRAINT "TeamActivity_ownerUserId_organizationId_fkey" FOREIGN KEY ("ownerUserId", "organizationId") REFERENCES "User"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamActivity" ADD CONSTRAINT "TeamActivity_createdByUserId_organizationId_fkey" FOREIGN KEY ("createdByUserId", "organizationId") REFERENCES "User"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_authorUserId_fkey" FOREIGN KEY ("authorUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "Alert"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_observationId_fkey" FOREIGN KEY ("observationId") REFERENCES "KPIObservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_teamActivityId_fkey" FOREIGN KEY ("teamActivityId") REFERENCES "TeamActivity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Evidence" ADD CONSTRAINT "Evidence_uploadedByUserId_fkey" FOREIGN KEY ("uploadedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Evidence" ADD CONSTRAINT "Evidence_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "Alert"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Evidence" ADD CONSTRAINT "Evidence_observationId_fkey" FOREIGN KEY ("observationId") REFERENCES "KPIObservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Evidence" ADD CONSTRAINT "Evidence_teamActivityId_fkey" FOREIGN KEY ("teamActivityId") REFERENCES "TeamActivity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvidenceVersion" ADD CONSTRAINT "EvidenceVersion_evidenceId_fkey" FOREIGN KEY ("evidenceId") REFERENCES "Evidence"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_recipientUserId_fkey" FOREIGN KEY ("recipientUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_recipientPlatformOperatorId_fkey" FOREIGN KEY ("recipientPlatformOperatorId") REFERENCES "PlatformOperator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationDeliveryAttempt" ADD CONSTRAINT "NotificationDeliveryAttempt_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "Notification"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Organization" ADD CONSTRAINT "Organization_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationUnit" ADD CONSTRAINT "OrganizationUnit_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationUnit" ADD CONSTRAINT "OrganizationUnit_parentUnitId_organizationId_fkey" FOREIGN KEY ("parentUnitId", "organizationId") REFERENCES "OrganizationUnit"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Team" ADD CONSTRAINT "Team_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Team" ADD CONSTRAINT "Team_organizationUnitId_organizationId_fkey" FOREIGN KEY ("organizationUnitId", "organizationId") REFERENCES "OrganizationUnit"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamLeaderAssignment" ADD CONSTRAINT "TeamLeaderAssignment_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamLeaderAssignment" ADD CONSTRAINT "TeamLeaderAssignment_teamLeaderUserId_fkey" FOREIGN KEY ("teamLeaderUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamLeaderAssignment" ADD CONSTRAINT "TeamLeaderAssignment_assignedByUserId_fkey" FOREIGN KEY ("assignedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamMembership" ADD CONSTRAINT "TeamMembership_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamMembership" ADD CONSTRAINT "TeamMembership_memberUserId_fkey" FOREIGN KEY ("memberUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamMembership" ADD CONSTRAINT "TeamMembership_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransferRequest" ADD CONSTRAINT "TransferRequest_memberUserId_fkey" FOREIGN KEY ("memberUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransferRequest" ADD CONSTRAINT "TransferRequest_sourceTeamId_fkey" FOREIGN KEY ("sourceTeamId") REFERENCES "Team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransferRequest" ADD CONSTRAINT "TransferRequest_destinationTeamId_fkey" FOREIGN KEY ("destinationTeamId") REFERENCES "Team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransferRequest" ADD CONSTRAINT "TransferRequest_requesterUserId_fkey" FOREIGN KEY ("requesterUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransferRequest" ADD CONSTRAINT "TransferRequest_decidedByUserId_fkey" FOREIGN KEY ("decidedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformRoleAssignment" ADD CONSTRAINT "PlatformRoleAssignment_platformOperatorId_fkey" FOREIGN KEY ("platformOperatorId") REFERENCES "PlatformOperator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformRoleAssignment" ADD CONSTRAINT "PlatformRoleAssignment_assignedByOperatorId_fkey" FOREIGN KEY ("assignedByOperatorId") REFERENCES "PlatformOperator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformRoleAssignmentScope" ADD CONSTRAINT "PlatformRoleAssignmentScope_platformRoleAssignmentId_fkey" FOREIGN KEY ("platformRoleAssignmentId") REFERENCES "PlatformRoleAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformRoleAssignmentScope" ADD CONSTRAINT "PlatformRoleAssignmentScope_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformInvitation" ADD CONSTRAINT "PlatformInvitation_invitedByOperatorId_fkey" FOREIGN KEY ("invitedByOperatorId") REFERENCES "PlatformOperator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformInvitation" ADD CONSTRAINT "PlatformInvitation_activatedOperatorId_fkey" FOREIGN KEY ("activatedOperatorId") REFERENCES "PlatformOperator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformMFAFactor" ADD CONSTRAINT "PlatformMFAFactor_platformOperatorId_fkey" FOREIGN KEY ("platformOperatorId") REFERENCES "PlatformOperator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformMFARecoveryCode" ADD CONSTRAINT "PlatformMFARecoveryCode_platformOperatorId_fkey" FOREIGN KEY ("platformOperatorId") REFERENCES "PlatformOperator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformAuthSession" ADD CONSTRAINT "PlatformAuthSession_platformOperatorId_fkey" FOREIGN KEY ("platformOperatorId") REFERENCES "PlatformOperator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_assignedToOperatorId_fkey" FOREIGN KEY ("assignedToOperatorId") REFERENCES "PlatformOperator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicketMessage" ADD CONSTRAINT "SupportTicketMessage_supportTicketId_fkey" FOREIGN KEY ("supportTicketId") REFERENCES "SupportTicket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicketMessage" ADD CONSTRAINT "SupportTicketMessage_authorUserId_fkey" FOREIGN KEY ("authorUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicketMessage" ADD CONSTRAINT "SupportTicketMessage_authorOperatorId_fkey" FOREIGN KEY ("authorOperatorId") REFERENCES "PlatformOperator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryCase" ADD CONSTRAINT "RecoveryCase_supportTicketId_fkey" FOREIGN KEY ("supportTicketId") REFERENCES "SupportTicket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryCase" ADD CONSTRAINT "RecoveryCase_targetUserId_fkey" FOREIGN KEY ("targetUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryCase" ADD CONSTRAINT "RecoveryCase_targetPlatformOperatorId_fkey" FOREIGN KEY ("targetPlatformOperatorId") REFERENCES "PlatformOperator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryCase" ADD CONSTRAINT "RecoveryCase_verifiedByOperatorId_fkey" FOREIGN KEY ("verifiedByOperatorId") REFERENCES "PlatformOperator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryCase" ADD CONSTRAINT "RecoveryCase_approvedByCustomerSuperAdminUserId_fkey" FOREIGN KEY ("approvedByCustomerSuperAdminUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryCase" ADD CONSTRAINT "RecoveryCase_approvedByPlatformOperatorId_fkey" FOREIGN KEY ("approvedByPlatformOperatorId") REFERENCES "PlatformOperator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryAction" ADD CONSTRAINT "RecoveryAction_recoveryCaseId_fkey" FOREIGN KEY ("recoveryCaseId") REFERENCES "RecoveryCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperationalIncident" ADD CONSTRAINT "OperationalIncident_acknowledgedByOperatorId_fkey" FOREIGN KEY ("acknowledgedByOperatorId") REFERENCES "PlatformOperator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperationalIncident" ADD CONSTRAINT "OperationalIncident_resolvedByOperatorId_fkey" FOREIGN KEY ("resolvedByOperatorId") REFERENCES "PlatformOperator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IncidentUpdate" ADD CONSTRAINT "IncidentUpdate_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "OperationalIncident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IncidentUpdate" ADD CONSTRAINT "IncidentUpdate_authorOperatorId_fkey" FOREIGN KEY ("authorOperatorId") REFERENCES "PlatformOperator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantProvisioningAttempt" ADD CONSTRAINT "TenantProvisioningAttempt_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantDeletionRequest" ADD CONSTRAINT "TenantDeletionRequest_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantDeletionRequest" ADD CONSTRAINT "TenantDeletionRequest_requestedByOperatorId_fkey" FOREIGN KEY ("requestedByOperatorId") REFERENCES "PlatformOperator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantDeletionRequest" ADD CONSTRAINT "TenantDeletionRequest_approvedByOperatorId_fkey" FOREIGN KEY ("approvedByOperatorId") REFERENCES "PlatformOperator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantDeletionRetentionCheck" ADD CONSTRAINT "TenantDeletionRetentionCheck_deletionRequestId_fkey" FOREIGN KEY ("deletionRequestId") REFERENCES "TenantDeletionRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantDeletionRetentionCheck" ADD CONSTRAINT "TenantDeletionRetentionCheck_checkedByOperatorId_fkey" FOREIGN KEY ("checkedByOperatorId") REFERENCES "PlatformOperator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
