-- NUWERAA v1.5 candidate ERD invariants.
-- NOT APPROVED FOR APPLICATION YET: review every CHECK/partial index against the open-items register.
-- Once approved, integrate selected statements into the one ordered Prisma migration stream.
-- Never execute this file directly against shared/production databases.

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

ALTER TABLE "RecoveryCase"
  ADD CONSTRAINT "ck_recovery_case_exactly_one_target"
  CHECK (num_nonnulls("targetUserId", "targetPlatformOperatorId") = 1);

ALTER TABLE "AuditEvent"
  ADD CONSTRAINT "ck_audit_event_actor_domain"
  CHECK (
    ("actorDomain" = 'CUSTOMER' AND "actorUserId" IS NOT NULL AND "actorPlatformOperatorId" IS NULL AND "systemActorKey" IS NULL) OR
    ("actorDomain" = 'PLATFORM' AND "actorUserId" IS NULL AND "actorPlatformOperatorId" IS NOT NULL AND "systemActorKey" IS NULL) OR
    ("actorDomain" = 'SYSTEM' AND "actorUserId" IS NULL AND "actorPlatformOperatorId" IS NULL AND "systemActorKey" IS NOT NULL)
  );

ALTER TABLE "PlatformRoleAssignmentScope"
  ADD CONSTRAINT "ck_platform_role_scope_tenant_shape"
  CHECK (("scopeType" = 'PLATFORM' AND "tenantId" IS NULL) OR ("scopeType" = 'TENANT' AND "tenantId" IS NOT NULL));

-- Temporal uniqueness rules (status values are kept as strings in the ERD where value sets are not closed).
CREATE UNIQUE INDEX "uq_role_assignment_one_active_per_user"
  ON "RoleAssignment" ("userId") WHERE "status" = 'ACTIVE';

CREATE UNIQUE INDEX "uq_team_leader_assignment_one_active_per_leader"
  ON "TeamLeaderAssignment" ("teamLeaderUserId") WHERE "status" = 'ACTIVE';

CREATE UNIQUE INDEX "uq_team_membership_one_primary_active_per_member"
  ON "TeamMembership" ("memberUserId") WHERE "isPrimary" = TRUE AND "status" = 'ACTIVE';

CREATE UNIQUE INDEX "uq_subscription_one_open_current_per_tenant"
  ON "Subscription" ("tenantId") WHERE "endedAt" IS NULL;

-- Immutable audit log: application role must not UPDATE or DELETE audit rows.
-- Add database grants at environment provisioning time; do not grant UPDATE/DELETE to the app role.


-- Candidate consistency checks requiring confirmation in the schema review.
ALTER TABLE "AdminCoverageAssignment"
  ADD CONSTRAINT "ck_admin_coverage_distinct_role_assignments"
  CHECK ("absentAdminRoleAssignmentId" <> "coveringAdminRoleAssignmentId");

ALTER TABLE "AdminCoverageAssignment"
  ADD CONSTRAINT "ck_admin_coverage_valid_interval"
  CHECK ("startsAt" < "endsAt");

ALTER TABLE "PaymentGracePeriod"
  ADD CONSTRAINT "ck_payment_grace_period_valid_interval"
  CHECK ("startsAt" < "endsAt");

ALTER TABLE "EvidenceVersion"
  ADD CONSTRAINT "ck_evidence_version_size_limit"
  CHECK ("sizeBytes" > 0 AND "sizeBytes" <= 10485760);

ALTER TABLE "KPIObservation"
  ADD CONSTRAINT "ck_kpi_observation_valid_period"
  CHECK ("periodStart" <= "periodEnd");

ALTER TABLE "KPIStatus"
  ADD CONSTRAINT "ck_kpi_status_valid_period"
  CHECK ("periodStart" <= "periodEnd");

-- Intentionally no AlertEscalation recipient CHECK yet: ERD does not settle whether
-- a direct recipient and/or a coverage route may coexist. Resolve before migration.
