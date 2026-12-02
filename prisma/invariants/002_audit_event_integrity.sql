-- NUWERAA AuditEvent-specific cross-row integrity and immutability.
-- Companion fragment: requires the canonical initial schema and
-- prisma/invariants/001_row_local_checks.sql to be installed first.
-- Apply only through the reviewed ordered migration stream on a disposable DB.
-- No generic trigger framework, RLS, or denormalized tenant columns are introduced.
--
-- The actor-domain CHECK remains in 001_row_local_checks.sql and preserves the
-- v1.6.1 SYSTEM initiating-user exception. This fragment enforces only the
-- cross-row facts that CHECK cannot express and protects historical events.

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

DROP TRIGGER IF EXISTS trg_audit_event_validate_scope ON public."AuditEvent";
CREATE TRIGGER trg_audit_event_validate_scope
BEFORE INSERT OR UPDATE OF "actorDomain", "actorUserId", "actorPlatformOperatorId",
  "systemActorKey", "tenantId", "organizationId"
ON public."AuditEvent"
FOR EACH ROW
EXECUTE FUNCTION public.nuweraa_validate_audit_event_scope();

-- Parent-side protection: an existing immutable audit record must never become
-- inconsistent because its Organization tenant or initiating User organization
-- is later reassigned. FK ON UPDATE RESTRICT alone does not protect a different
-- valid child FK target or non-key ownership column updates.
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

DROP TRIGGER IF EXISTS trg_audit_event_protect_organization_tenant ON public."Organization";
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

DROP TRIGGER IF EXISTS trg_audit_event_protect_user_organization ON public."User";
CREATE TRIGGER trg_audit_event_protect_user_organization
BEFORE UPDATE OF "organizationId" ON public."User"
FOR EACH ROW
EXECUTE FUNCTION public.nuweraa_prevent_audited_user_organization_change();

-- Protect all ordinary row-level mutation paths, including TRUNCATE. Database
-- ownership/superuser can disable triggers; therefore the runtime role MUST NOT
-- own this table/schema and MUST NOT have trigger/DDL privileges. Grant design
-- is intentionally separate because the repository has not yet established
-- the approved least-privilege runtime role name.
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

DROP TRIGGER IF EXISTS trg_audit_event_append_only_row ON public."AuditEvent";
CREATE TRIGGER trg_audit_event_append_only_row
BEFORE UPDATE OR DELETE ON public."AuditEvent"
FOR EACH ROW
EXECUTE FUNCTION public.nuweraa_reject_audit_event_mutation();

DROP TRIGGER IF EXISTS trg_audit_event_append_only_truncate ON public."AuditEvent";
CREATE TRIGGER trg_audit_event_append_only_truncate
BEFORE TRUNCATE ON public."AuditEvent"
FOR EACH STATEMENT
EXECUTE FUNCTION public.nuweraa_reject_audit_event_mutation();
