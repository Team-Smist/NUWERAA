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
