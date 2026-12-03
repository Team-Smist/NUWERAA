-- NUWERAA PostgreSQL invariant constraints.
-- Reviewable implementation fragment; apply only after the canonical initial schema
-- has been generated and replayed on a disposable PostgreSQL database.
-- This file is NOT a standalone migration and MUST NOT be run against shared/production DBs.
-- Cross-table ownership is intentionally handled separately by named, table-specific
-- constraint triggers and trusted service transactions; CHECK constraints stay row-local.

ALTER TABLE "DataSourceAccessGrant"
  ADD CONSTRAINT "ck_data_source_access_grant_exactly_one_scope"
  CHECK (("organizationUnitId" IS NOT NULL) <> ("teamId" IS NOT NULL));

ALTER TABLE "KPIAssignment"
  ADD CONSTRAINT "ck_kpi_assignment_target_shape"
  CHECK (
    ("targetType" = 'ORGANIZATION' AND "targetOrganizationUnitId" IS NULL AND "targetTeamId" IS NULL AND "targetMemberUserId" IS NULL AND "targetTeamLeaderUserId" IS NULL) OR
    ("targetType" = 'ORG_UNIT' AND "targetOrganizationUnitId" IS NOT NULL AND "targetTeamId" IS NULL AND "targetMemberUserId" IS NULL AND "targetTeamLeaderUserId" IS NULL) OR
    ("targetType" = 'TEAM' AND "targetOrganizationUnitId" IS NULL AND "targetTeamId" IS NOT NULL AND "targetMemberUserId" IS NULL AND "targetTeamLeaderUserId" IS NULL) OR
    ("targetType" = 'MEMBER' AND "targetOrganizationUnitId" IS NULL AND "targetTeamId" IS NULL AND "targetMemberUserId" IS NOT NULL AND "targetTeamLeaderUserId" IS NULL) OR
    ("targetType" = 'TEAM_LEADER' AND "targetOrganizationUnitId" IS NULL AND "targetTeamId" IS NULL AND "targetMemberUserId" IS NULL AND "targetTeamLeaderUserId" IS NOT NULL)
  );

ALTER TABLE "Comment"
  ADD CONSTRAINT "ck_comment_exactly_one_parent"
  CHECK (num_nonnulls("alertId", "observationId", "teamActivityId") = 1);

ALTER TABLE "Evidence"
  ADD CONSTRAINT "ck_evidence_exactly_one_parent"
  CHECK (num_nonnulls("alertId", "observationId", "teamActivityId") = 1);

ALTER TABLE "Notification"
  ADD CONSTRAINT "ck_notification_exactly_one_recipient"
  CHECK (num_nonnulls("recipientUserId", "recipientPlatformOperatorId") = 1);

ALTER TABLE "SupportTicketMessage"
  ADD CONSTRAINT "ck_support_message_exactly_one_author"
  CHECK (num_nonnulls("authorUserId", "authorOperatorId") = 1);

ALTER TABLE "AlertEscalation"
  ADD CONSTRAINT "ck_alert_escalation_exactly_one_route"
  CHECK (num_nonnulls("recipientUserId", "coverageAssignmentId") = 1);

-- RecoveryCase target XOR is intentionally omitted: the approved design requires
-- customer/platform identity separation, but the canonical workflow must be checked
-- before deciding whether an open/non-target case may exist.

ALTER TABLE "PlatformRoleAssignmentScope"
  ADD CONSTRAINT "ck_platform_role_scope_tenant_shape"
  CHECK (
    ("scopeType" = 'PLATFORM' AND "tenantId" IS NULL) OR
    ("scopeType" = 'TENANT' AND "tenantId" IS NOT NULL)
  );

ALTER TABLE "AdminCoverageAssignment"
  ADD CONSTRAINT "ck_admin_coverage_distinct_role_assignments"
  CHECK ("absentAdminRoleAssignmentId" <> "coveringAdminRoleAssignmentId");

ALTER TABLE "AdminCoverageAssignment"
  ADD CONSTRAINT "ck_admin_coverage_valid_interval"
  CHECK ("startsAt" < "endsAt");

ALTER TABLE "PaymentGracePeriod"
  ADD CONSTRAINT "ck_payment_grace_period_valid_interval"
  CHECK ("startsAt" < "endsAt");

ALTER TABLE "KPIObservation"
  ADD CONSTRAINT "ck_kpi_observation_valid_period"
  CHECK ("periodStart" <= "periodEnd");

ALTER TABLE "KPIStatus"
  ADD CONSTRAINT "ck_kpi_status_valid_period"
  CHECK ("periodStart" <= "periodEnd");

ALTER TABLE "AuditEvent"
  ADD CONSTRAINT "ck_audit_event_actor_domain"
  CHECK (
    ("actorDomain" = 'CUSTOMER' AND "actorUserId" IS NOT NULL AND "actorPlatformOperatorId" IS NULL AND "systemActorKey" IS NULL AND "tenantId" IS NOT NULL AND "organizationId" IS NOT NULL) OR
    ("actorDomain" = 'PLATFORM' AND "actorUserId" IS NULL AND "actorPlatformOperatorId" IS NOT NULL AND "systemActorKey" IS NULL AND (("tenantId" IS NULL AND "organizationId" IS NULL) OR ("tenantId" IS NOT NULL AND "organizationId" IS NOT NULL))) OR
    ("actorDomain" = 'SYSTEM' AND "actorPlatformOperatorId" IS NULL AND "systemActorKey" IS NOT NULL AND (("actorUserId" IS NULL AND "tenantId" IS NULL AND "organizationId" IS NULL) OR ("actorUserId" IS NOT NULL AND "tenantId" IS NOT NULL AND "organizationId" IS NOT NULL)))
  );

-- Deliberately excluded:
-- * active-role / active-leader / primary-membership / open-subscription partial unique indexes:
--   lifecycle cardinality and concurrency fixtures are not yet evidenced.
-- * EvidenceVersion size CHECK: quarantine/scan and upload policy require exact model review.
-- * Any generic trigger/RLS or denormalized tenant column.
-- * AuditEvent cross-table Organization->Tenant and optional User->Organization checks:
--   these require the dedicated deferred trigger and API transaction work, not a CHECK.
