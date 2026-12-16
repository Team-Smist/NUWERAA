-- NUWERAA Phase A1 Database Handover Gate Forward Migration (202612080001_phase_a1_handover_gate)
-- Applies D-053 physical refinements (DB-CR-01..03) and canonical invariant fragments 001..003
-- atop merged 202612030001_init under D-054 forward-only migration governance.

-- AlterTable
ALTER TABLE "CustomerInvitation" ADD COLUMN     "invitedByPlatformOperatorId" UUID,
ALTER COLUMN "invitedByUserId" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "User_organizationId_email_key" ON "User"("organizationId", "email");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerInvitation_tokenHash_key" ON "CustomerInvitation"("tokenHash");

-- CreateIndex
CREATE INDEX "CustomerInvitation_invitedByPlatformOperatorId_idx" ON "CustomerInvitation"("invitedByPlatformOperatorId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerAuthSession_sessionTokenHash_key" ON "CustomerAuthSession"("sessionTokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformInvitation_tokenHash_key" ON "PlatformInvitation"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformAuthSession_sessionTokenHash_key" ON "PlatformAuthSession"("sessionTokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "RecoveryAction_actionTokenHash_key" ON "RecoveryAction"("actionTokenHash");

-- AddForeignKey
ALTER TABLE "CustomerInvitation" ADD CONSTRAINT "CustomerInvitation_invitedByPlatformOperatorId_fkey" FOREIGN KEY ("invitedByPlatformOperatorId") REFERENCES "PlatformOperator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ============================================================================
-- Fragment 001: Row-Local CHECK Invariants (001_row_local_checks.sql)
-- ============================================================================
-- NUWERAA PostgreSQL row-local invariant constraints (001).
-- Canonical implementation fragment integrated into the single ordered Prisma migration stream
-- under D-053 / D-054 and replayed exclusively against disposable nuweraa_migration_test.
-- Cross-table ownership and AuditEvent append-only / scope bridges are enforced in 002 and 003.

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

ALTER TABLE "CustomerInvitation"
  ADD CONSTRAINT "ck_customer_invitation_inviter_xor"
  CHECK (
    num_nonnulls("invitedByUserId", "invitedByPlatformOperatorId") = 1
    AND ("invitedByPlatformOperatorId" IS NULL OR "intendedRole" = 'SUPER_ADMIN')
  );

ALTER TABLE "RecoveryCase"
  ADD CONSTRAINT "ck_recovery_case_target_xor"
  CHECK (num_nonnulls("targetUserId", "targetPlatformOperatorId") = 1);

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
    ("actorDomain" = 'SYSTEM' AND "actorPlatformOperatorId" IS NULL AND "systemActorKey" IS NOT NULL AND (("tenantId" IS NULL AND "organizationId" IS NULL AND "actorUserId" IS NULL) OR ("tenantId" IS NOT NULL AND "organizationId" IS NOT NULL)))
  );

-- ============================================================================
-- Fragment 002: AuditEvent Cross-Row Scope & Append-Only Integrity (002_audit_event_integrity.sql)
-- ============================================================================
-- NUWERAA AuditEvent-specific cross-row integrity and immutability (002).
-- Companion fragment requiring the canonical initial schema and 001_row_local_checks.sql.
-- Enforces Organization->Tenant and optional User->Organization scope consistency (including
-- global NULL/NULL PLATFORM and SYSTEM events per v1.6.1 & PR #69), parent-side reassignment
-- protection, and append-only AuditEvent immutability.

CREATE OR REPLACE FUNCTION public.nuweraa_validate_audit_event_scope()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
DECLARE
  resolved_tenant_id uuid;
  resolved_user_organization_id uuid;
BEGIN
  -- Global PLATFORM and SYSTEM events intentionally have no affected-resource
  -- tenant/organization scope. The row-local actor-domain CHECK enforces that
  -- the pair is either both NULL or both populated for these domains.
  IF NEW."tenantId" IS NULL AND NEW."organizationId" IS NULL THEN
    IF NEW."actorUserId" IS NOT NULL THEN
      RAISE EXCEPTION 'Global AuditEvent cannot reference customer actor User % without organization scope',
        NEW."actorUserId"
        USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  -- Lock in a stable order: Organization first, then optional User.
  -- This serializes event creation against ownership reassignment.
  SELECT o."tenantId"
    INTO resolved_tenant_id
    FROM public."Organization" AS o
   WHERE o."id" = NEW."organizationId"
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'AuditEvent organization % does not exist', NEW."organizationId"
      USING ERRCODE = '23503';
  END IF;

  IF resolved_tenant_id IS DISTINCT FROM NEW."tenantId" THEN
    RAISE EXCEPTION 'AuditEvent tenant % does not match Organization % tenant %',
      NEW."tenantId", NEW."organizationId", resolved_tenant_id
      USING ERRCODE = '23514';
  END IF;

  IF NEW."actorUserId" IS NOT NULL THEN
    SELECT u."organizationId"
      INTO resolved_user_organization_id
      FROM public."User" AS u
     WHERE u."id" = NEW."actorUserId"
     FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'AuditEvent actor User % does not exist', NEW."actorUserId"
        USING ERRCODE = '23503';
    END IF;

    IF resolved_user_organization_id IS DISTINCT FROM NEW."organizationId" THEN
      RAISE EXCEPTION 'AuditEvent actor User % does not belong to Organization %',
        NEW."actorUserId", NEW."organizationId"
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER trg_audit_event_validate_scope
BEFORE INSERT OR UPDATE OF "actorDomain", "actorUserId", "actorPlatformOperatorId",
  "systemActorKey", "tenantId", "organizationId"
ON public."AuditEvent"
FOR EACH ROW
EXECUTE FUNCTION public.nuweraa_validate_audit_event_scope();

-- Parent-side protection: an existing immutable audit record must never become
-- inconsistent because its Organization tenant or initiating User organization
-- is later reassigned.
CREATE OR REPLACE FUNCTION public.nuweraa_prevent_audited_organization_tenant_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
BEGIN
  IF NEW."tenantId" IS DISTINCT FROM OLD."tenantId"
     AND EXISTS (
       SELECT 1
         FROM public."AuditEvent" AS ae
        WHERE ae."organizationId" = OLD."id"
          AND ae."tenantId" IS DISTINCT FROM NEW."tenantId"
     ) THEN
    RAISE EXCEPTION 'Organization % tenant cannot be reassigned while referenced by AuditEvent',
      OLD."id"
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER trg_audit_event_protect_organization_tenant
BEFORE UPDATE OF "tenantId" ON public."Organization"
FOR EACH ROW
EXECUTE FUNCTION public.nuweraa_prevent_audited_organization_tenant_change();

CREATE OR REPLACE FUNCTION public.nuweraa_prevent_audited_user_organization_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
BEGIN
  IF NEW."organizationId" IS DISTINCT FROM OLD."organizationId"
     AND EXISTS (
       SELECT 1
         FROM public."AuditEvent" AS ae
        WHERE ae."actorUserId" = OLD."id"
          AND ae."organizationId" IS DISTINCT FROM NEW."organizationId"
     ) THEN
    RAISE EXCEPTION 'User % organization cannot be reassigned while referenced by AuditEvent',
      OLD."id"
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER trg_audit_event_protect_user_organization
BEFORE UPDATE OF "organizationId" ON public."User"
FOR EACH ROW
EXECUTE FUNCTION public.nuweraa_prevent_audited_user_organization_change();

CREATE OR REPLACE FUNCTION public.nuweraa_reject_audit_event_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
BEGIN
  RAISE EXCEPTION 'AuditEvent is append-only; % is prohibited', TG_OP
    USING ERRCODE = '55000';
END;
$function$;

CREATE TRIGGER trg_audit_event_append_only_row
BEFORE UPDATE OR DELETE ON public."AuditEvent"
FOR EACH ROW
EXECUTE FUNCTION public.nuweraa_reject_audit_event_mutation();

CREATE TRIGGER trg_audit_event_append_only_truncate
BEFORE TRUNCATE ON public."AuditEvent"
FOR EACH STATEMENT
EXECUTE FUNCTION public.nuweraa_reject_audit_event_mutation();

-- ============================================================================
-- Fragment 003: Cross-Parent Ownership-Chain Integrity Triggers (003_ownership_chain_integrity.sql)
-- ============================================================================
-- NUWERAA narrow table-specific ownership-chain integrity triggers (003).
-- Companion fragment under D-053 / NWR-OWN-DEC-002 enforcing cross-parent tenant and
-- organization bridges that single-parent or composite foreign keys cannot express without
-- adding non-canonical denormalized columns to the v1.5 Canonical Master ERD.

-- 1. SupportTicket creator-to-tenant bridge:
--    User.organizationId -> Organization.tenantId == SupportTicket.tenantId
CREATE OR REPLACE FUNCTION public.nuweraa_validate_support_ticket_creator_tenant()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
DECLARE
  creator_org_id uuid;
  creator_tenant_id uuid;
BEGIN
  SELECT u."organizationId"
    INTO creator_org_id
    FROM public."User" AS u
   WHERE u."id" = NEW."createdByUserId"
   FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SupportTicket creator User % does not exist', NEW."createdByUserId"
      USING ERRCODE = '23503';
  END IF;

  SELECT o."tenantId"
    INTO creator_tenant_id
    FROM public."Organization" AS o
   WHERE o."id" = creator_org_id
   FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SupportTicket creator Organization % does not exist', creator_org_id
      USING ERRCODE = '23503';
  END IF;

  IF creator_tenant_id IS DISTINCT FROM NEW."tenantId" THEN
    RAISE EXCEPTION 'SupportTicket tenant % does not match creator User % organization tenant %',
      NEW."tenantId", NEW."createdByUserId", creator_tenant_id
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER trg_support_ticket_validate_creator_tenant
BEFORE INSERT OR UPDATE OF "tenantId", "createdByUserId"
ON public."SupportTicket"
FOR EACH ROW
EXECUTE FUNCTION public.nuweraa_validate_support_ticket_creator_tenant();

-- 2. RecoveryCase target-user and customer-super-admin approver tenant bridge:
--    When targetUserId (or approvedByCustomerSuperAdminUserId) IS NOT NULL,
--    User.organizationId -> Organization.tenantId == SupportTicket.tenantId
CREATE OR REPLACE FUNCTION public.nuweraa_validate_recovery_case_tenant_bridge()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
DECLARE
  ticket_tenant_id uuid;
  resolved_user_org_id uuid;
  resolved_user_tenant_id uuid;
BEGIN
  IF NEW."targetUserId" IS NULL AND NEW."approvedByCustomerSuperAdminUserId" IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT st."tenantId"
    INTO ticket_tenant_id
    FROM public."SupportTicket" AS st
   WHERE st."id" = NEW."supportTicketId"
   FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'RecoveryCase SupportTicket % does not exist', NEW."supportTicketId"
      USING ERRCODE = '23503';
  END IF;

  IF NEW."targetUserId" IS NOT NULL THEN
    SELECT u."organizationId"
      INTO resolved_user_org_id
      FROM public."User" AS u
     WHERE u."id" = NEW."targetUserId"
     FOR SHARE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'RecoveryCase target User % does not exist', NEW."targetUserId"
        USING ERRCODE = '23503';
    END IF;

    SELECT o."tenantId"
      INTO resolved_user_tenant_id
      FROM public."Organization" AS o
     WHERE o."id" = resolved_user_org_id
     FOR SHARE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'RecoveryCase target Organization % does not exist', resolved_user_org_id
        USING ERRCODE = '23503';
    END IF;

    IF resolved_user_tenant_id IS DISTINCT FROM ticket_tenant_id THEN
      RAISE EXCEPTION 'RecoveryCase target User % tenant % does not match SupportTicket % tenant %',
        NEW."targetUserId", resolved_user_tenant_id, NEW."supportTicketId", ticket_tenant_id
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF NEW."approvedByCustomerSuperAdminUserId" IS NOT NULL THEN
    SELECT u."organizationId"
      INTO resolved_user_org_id
      FROM public."User" AS u
     WHERE u."id" = NEW."approvedByCustomerSuperAdminUserId"
     FOR SHARE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'RecoveryCase approving User % does not exist', NEW."approvedByCustomerSuperAdminUserId"
        USING ERRCODE = '23503';
    END IF;

    SELECT o."tenantId"
      INTO resolved_user_tenant_id
      FROM public."Organization" AS o
     WHERE o."id" = resolved_user_org_id
     FOR SHARE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'RecoveryCase approving Organization % does not exist', resolved_user_org_id
        USING ERRCODE = '23503';
    END IF;

    IF resolved_user_tenant_id IS DISTINCT FROM ticket_tenant_id THEN
      RAISE EXCEPTION 'RecoveryCase approving User % tenant % does not match SupportTicket % tenant %',
        NEW."approvedByCustomerSuperAdminUserId", resolved_user_tenant_id, NEW."supportTicketId", ticket_tenant_id
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER trg_recovery_case_validate_tenant_bridge
BEFORE INSERT OR UPDATE OF "supportTicketId", "targetUserId", "approvedByCustomerSuperAdminUserId"
ON public."RecoveryCase"
FOR EACH ROW
EXECUTE FUNCTION public.nuweraa_validate_recovery_case_tenant_bridge();

-- 3. RoleAssignmentScope same-organization consistency:
--    RoleAssignment.userId -> User.organizationId == OrganizationUnit.organizationId
CREATE OR REPLACE FUNCTION public.nuweraa_validate_role_assignment_scope_org()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
DECLARE
  role_user_id uuid;
  role_org_id uuid;
  unit_org_id uuid;
BEGIN
  SELECT ra."userId"
    INTO role_user_id
    FROM public."RoleAssignment" AS ra
   WHERE ra."id" = NEW."roleAssignmentId"
   FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'RoleAssignmentScope RoleAssignment % does not exist', NEW."roleAssignmentId"
      USING ERRCODE = '23503';
  END IF;

  SELECT u."organizationId"
    INTO role_org_id
    FROM public."User" AS u
   WHERE u."id" = role_user_id
   FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'RoleAssignment User % does not exist', role_user_id
      USING ERRCODE = '23503';
  END IF;

  SELECT ou."organizationId"
    INTO unit_org_id
    FROM public."OrganizationUnit" AS ou
   WHERE ou."id" = NEW."organizationUnitId"
   FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'RoleAssignmentScope OrganizationUnit % does not exist', NEW."organizationUnitId"
      USING ERRCODE = '23503';
  END IF;

  IF role_org_id IS DISTINCT FROM unit_org_id THEN
    RAISE EXCEPTION 'RoleAssignmentScope RoleAssignment % organization % does not match OrganizationUnit % organization %',
      NEW."roleAssignmentId", role_org_id, NEW."organizationUnitId", unit_org_id
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER trg_role_assignment_scope_validate_org
BEFORE INSERT OR UPDATE OF "roleAssignmentId", "organizationUnitId"
ON public."RoleAssignmentScope"
FOR EACH ROW
EXECUTE FUNCTION public.nuweraa_validate_role_assignment_scope_org();

-- 4. CustomerInvitationScope same-organization consistency:
--    CustomerInvitation.organizationId == OrganizationUnit.organizationId
CREATE OR REPLACE FUNCTION public.nuweraa_validate_customer_invitation_scope_org()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
DECLARE
  invitation_org_id uuid;
  unit_org_id uuid;
BEGIN
  SELECT ci."organizationId"
    INTO invitation_org_id
    FROM public."CustomerInvitation" AS ci
   WHERE ci."id" = NEW."invitationId"
   FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'CustomerInvitationScope CustomerInvitation % does not exist', NEW."invitationId"
      USING ERRCODE = '23503';
  END IF;

  SELECT ou."organizationId"
    INTO unit_org_id
    FROM public."OrganizationUnit" AS ou
   WHERE ou."id" = NEW."organizationUnitId"
   FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'CustomerInvitationScope OrganizationUnit % does not exist', NEW."organizationUnitId"
      USING ERRCODE = '23503';
  END IF;

  IF invitation_org_id IS DISTINCT FROM unit_org_id THEN
    RAISE EXCEPTION 'CustomerInvitationScope invitation % organization % does not match OrganizationUnit % organization %',
      NEW."invitationId", invitation_org_id, NEW."organizationUnitId", unit_org_id
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER trg_customer_invitation_scope_validate_org
BEFORE INSERT OR UPDATE OF "invitationId", "organizationUnitId"
ON public."CustomerInvitationScope"
FOR EACH ROW
EXECUTE FUNCTION public.nuweraa_validate_customer_invitation_scope_org();

-- 5. AdminCoverageAssignment same-organization consistency:
--    absentAdminRoleAssignment.user.organizationId == organizationId
--    AND coveringAdminRoleAssignment.user.organizationId == organizationId
CREATE OR REPLACE FUNCTION public.nuweraa_validate_admin_coverage_assignment_org()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
DECLARE
  absent_user_id uuid;
  absent_org_id uuid;
  covering_user_id uuid;
  covering_org_id uuid;
BEGIN
  SELECT ra."userId"
    INTO absent_user_id
    FROM public."RoleAssignment" AS ra
   WHERE ra."id" = NEW."absentAdminRoleAssignmentId"
   FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'AdminCoverageAssignment absent RoleAssignment % does not exist', NEW."absentAdminRoleAssignmentId"
      USING ERRCODE = '23503';
  END IF;

  SELECT u."organizationId"
    INTO absent_org_id
    FROM public."User" AS u
   WHERE u."id" = absent_user_id
   FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'AdminCoverageAssignment absent User % does not exist', absent_user_id
      USING ERRCODE = '23503';
  END IF;

  IF absent_org_id IS DISTINCT FROM NEW."organizationId" THEN
    RAISE EXCEPTION 'AdminCoverageAssignment absent RoleAssignment % organization % does not match organization %',
      NEW."absentAdminRoleAssignmentId", absent_org_id, NEW."organizationId"
      USING ERRCODE = '23514';
  END IF;

  SELECT ra."userId"
    INTO covering_user_id
    FROM public."RoleAssignment" AS ra
   WHERE ra."id" = NEW."coveringAdminRoleAssignmentId"
   FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'AdminCoverageAssignment covering RoleAssignment % does not exist', NEW."coveringAdminRoleAssignmentId"
      USING ERRCODE = '23503';
  END IF;

  SELECT u."organizationId"
    INTO covering_org_id
    FROM public."User" AS u
   WHERE u."id" = covering_user_id
   FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'AdminCoverageAssignment covering User % does not exist', covering_user_id
      USING ERRCODE = '23503';
  END IF;

  IF covering_org_id IS DISTINCT FROM NEW."organizationId" THEN
    RAISE EXCEPTION 'AdminCoverageAssignment covering RoleAssignment % organization % does not match organization %',
      NEW."coveringAdminRoleAssignmentId", covering_org_id, NEW."organizationId"
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER trg_admin_coverage_assignment_validate_org
BEFORE INSERT OR UPDATE OF "organizationId", "absentAdminRoleAssignmentId", "coveringAdminRoleAssignmentId"
ON public."AdminCoverageAssignment"
FOR EACH ROW
EXECUTE FUNCTION public.nuweraa_validate_admin_coverage_assignment_org();

-- 6. TeamLeaderAssignment same-organization consistency:
--    Team.organizationId == teamLeaderUser.organizationId (and optional assignedByUser.organizationId)
CREATE OR REPLACE FUNCTION public.nuweraa_validate_team_leader_assignment_org()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
DECLARE
  team_org_id uuid;
  leader_org_id uuid;
  assigner_org_id uuid;
BEGIN
  SELECT t."organizationId"
    INTO team_org_id
    FROM public."Team" AS t
   WHERE t."id" = NEW."teamId"
   FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'TeamLeaderAssignment Team % does not exist', NEW."teamId"
      USING ERRCODE = '23503';
  END IF;

  SELECT u."organizationId"
    INTO leader_org_id
    FROM public."User" AS u
   WHERE u."id" = NEW."teamLeaderUserId"
   FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'TeamLeaderAssignment leader User % does not exist', NEW."teamLeaderUserId"
      USING ERRCODE = '23503';
  END IF;

  IF leader_org_id IS DISTINCT FROM team_org_id THEN
    RAISE EXCEPTION 'TeamLeaderAssignment leader User % organization % does not match Team % organization %',
      NEW."teamLeaderUserId", leader_org_id, NEW."teamId", team_org_id
      USING ERRCODE = '23514';
  END IF;

  IF NEW."assignedByUserId" IS NOT NULL THEN
    SELECT u."organizationId"
      INTO assigner_org_id
      FROM public."User" AS u
     WHERE u."id" = NEW."assignedByUserId"
     FOR SHARE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'TeamLeaderAssignment assignedBy User % does not exist', NEW."assignedByUserId"
        USING ERRCODE = '23503';
    END IF;

    IF assigner_org_id IS DISTINCT FROM team_org_id THEN
      RAISE EXCEPTION 'TeamLeaderAssignment assignedBy User % organization % does not match Team % organization %',
        NEW."assignedByUserId", assigner_org_id, NEW."teamId", team_org_id
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER trg_team_leader_assignment_validate_org
BEFORE INSERT OR UPDATE OF "teamId", "teamLeaderUserId", "assignedByUserId"
ON public."TeamLeaderAssignment"
FOR EACH ROW
EXECUTE FUNCTION public.nuweraa_validate_team_leader_assignment_org();

-- 7. TeamMembership same-organization consistency:
--    Team.organizationId == memberUser.organizationId (and optional createdByUser.organizationId)
CREATE OR REPLACE FUNCTION public.nuweraa_validate_team_membership_org()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
DECLARE
  team_org_id uuid;
  member_org_id uuid;
  creator_org_id uuid;
BEGIN
  SELECT t."organizationId"
    INTO team_org_id
    FROM public."Team" AS t
   WHERE t."id" = NEW."teamId"
   FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'TeamMembership Team % does not exist', NEW."teamId"
      USING ERRCODE = '23503';
  END IF;

  SELECT u."organizationId"
    INTO member_org_id
    FROM public."User" AS u
   WHERE u."id" = NEW."memberUserId"
   FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'TeamMembership member User % does not exist', NEW."memberUserId"
      USING ERRCODE = '23503';
  END IF;

  IF member_org_id IS DISTINCT FROM team_org_id THEN
    RAISE EXCEPTION 'TeamMembership member User % organization % does not match Team % organization %',
      NEW."memberUserId", member_org_id, NEW."teamId", team_org_id
      USING ERRCODE = '23514';
  END IF;

  IF NEW."createdByUserId" IS NOT NULL THEN
    SELECT u."organizationId"
      INTO creator_org_id
      FROM public."User" AS u
     WHERE u."id" = NEW."createdByUserId"
     FOR SHARE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'TeamMembership createdBy User % does not exist', NEW."createdByUserId"
        USING ERRCODE = '23503';
    END IF;

    IF creator_org_id IS DISTINCT FROM team_org_id THEN
      RAISE EXCEPTION 'TeamMembership createdBy User % organization % does not match Team % organization %',
        NEW."createdByUserId", creator_org_id, NEW."teamId", team_org_id
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER trg_team_membership_validate_org
BEFORE INSERT OR UPDATE OF "teamId", "memberUserId", "createdByUserId"
ON public."TeamMembership"
FOR EACH ROW
EXECUTE FUNCTION public.nuweraa_validate_team_membership_org();

-- 8. TransferRequest same-organization consistency:
--    destinationTeam.organizationId == memberUser.organizationId == requesterUser.organizationId
--    (and optional sourceTeam.organizationId / decidedByUser.organizationId)
CREATE OR REPLACE FUNCTION public.nuweraa_validate_transfer_request_org()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
DECLARE
  dest_org_id uuid;
  source_org_id uuid;
  member_org_id uuid;
  requester_org_id uuid;
  decider_org_id uuid;
BEGIN
  SELECT t."organizationId"
    INTO dest_org_id
    FROM public."Team" AS t
   WHERE t."id" = NEW."destinationTeamId"
   FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'TransferRequest destination Team % does not exist', NEW."destinationTeamId"
      USING ERRCODE = '23503';
  END IF;

  IF NEW."sourceTeamId" IS NOT NULL THEN
    SELECT t."organizationId"
      INTO source_org_id
      FROM public."Team" AS t
     WHERE t."id" = NEW."sourceTeamId"
     FOR SHARE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'TransferRequest source Team % does not exist', NEW."sourceTeamId"
        USING ERRCODE = '23503';
    END IF;

    IF source_org_id IS DISTINCT FROM dest_org_id THEN
      RAISE EXCEPTION 'TransferRequest source Team % organization % does not match destination Team % organization %',
        NEW."sourceTeamId", source_org_id, NEW."destinationTeamId", dest_org_id
        USING ERRCODE = '23514';
    END IF;
  END IF;

  SELECT u."organizationId"
    INTO member_org_id
    FROM public."User" AS u
   WHERE u."id" = NEW."memberUserId"
   FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'TransferRequest member User % does not exist', NEW."memberUserId"
      USING ERRCODE = '23503';
  END IF;

  IF member_org_id IS DISTINCT FROM dest_org_id THEN
    RAISE EXCEPTION 'TransferRequest member User % organization % does not match destination Team % organization %',
      NEW."memberUserId", member_org_id, NEW."destinationTeamId", dest_org_id
      USING ERRCODE = '23514';
  END IF;

  SELECT u."organizationId"
    INTO requester_org_id
    FROM public."User" AS u
   WHERE u."id" = NEW."requesterUserId"
   FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'TransferRequest requester User % does not exist', NEW."requesterUserId"
      USING ERRCODE = '23503';
  END IF;

  IF requester_org_id IS DISTINCT FROM dest_org_id THEN
    RAISE EXCEPTION 'TransferRequest requester User % organization % does not match destination Team % organization %',
      NEW."requesterUserId", requester_org_id, NEW."destinationTeamId", dest_org_id
      USING ERRCODE = '23514';
  END IF;

  IF NEW."decidedByUserId" IS NOT NULL THEN
    SELECT u."organizationId"
      INTO decider_org_id
      FROM public."User" AS u
     WHERE u."id" = NEW."decidedByUserId"
     FOR SHARE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'TransferRequest decidedBy User % does not exist', NEW."decidedByUserId"
        USING ERRCODE = '23503';
    END IF;

    IF decider_org_id IS DISTINCT FROM dest_org_id THEN
      RAISE EXCEPTION 'TransferRequest decidedBy User % organization % does not match destination Team % organization %',
        NEW."decidedByUserId", decider_org_id, NEW."destinationTeamId", dest_org_id
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER trg_transfer_request_validate_org
BEFORE INSERT OR UPDATE OF "memberUserId", "sourceTeamId", "destinationTeamId", "requesterUserId", "decidedByUserId"
ON public."TransferRequest"
FOR EACH ROW
EXECUTE FUNCTION public.nuweraa_validate_transfer_request_org();
