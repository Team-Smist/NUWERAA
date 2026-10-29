-- NUWERAA v1.3 — PostgreSQL starter schema
-- SOURCE: 4 role ERDs + v1.2 canonical model + v1.3 addendum.
-- DEVELOPMENT/DEMO SCHEMA. Does NOT, by itself, enforce backend RBAC, MFA, or RLS.
-- Database: PostgreSQL 15+
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Organization hierarchy
CREATE TABLE organizations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name varchar(200) NOT NULL,
 status varchar(24) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','SUSPENDED','ARCHIVED')),
 time_zone varchar(64) NOT NULL DEFAULT 'Asia/Colombo',
 launched_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE organization_units (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id),
 parent_unit_id uuid, name varchar(200) NOT NULL, status varchar(24) NOT NULL DEFAULT 'ACTIVE',
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(id,organization_id),
 FOREIGN KEY(parent_unit_id, organization_id) REFERENCES organization_units(id,organization_id),
 CHECK(parent_unit_id IS DISTINCT FROM id)
);
CREATE TABLE teams (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id),
 organization_unit_id uuid NOT NULL, name varchar(160) NOT NULL,
 status varchar(24) NOT NULL DEFAULT 'ACTIVE', created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(id,organization_id),
 FOREIGN KEY(organization_unit_id,organization_id) REFERENCES organization_units(id,organization_id)
);
CREATE TABLE users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id),
 display_name varchar(160) NOT NULL, email varchar(254) NOT NULL UNIQUE,
 password_hash varchar(255), account_status varchar(24) NOT NULL DEFAULT 'INVITED'
 CHECK(account_status IN ('INVITED','ACTIVE','SUSPENDED','DEACTIVATED')),
 mfa_status varchar(24) NOT NULL DEFAULT 'NOT_ENROLLED'
 CHECK(mfa_status IN ('NOT_ENROLLED','PENDING','VERIFIED','RECOVERY_REQUIRED')),
 created_at timestamptz NOT NULL DEFAULT now(), activated_at timestamptz, last_login_at timestamptz,
 UNIQUE(id,organization_id)
);
-- Roles are the SAME four canonical roles across all organizations.
CREATE TABLE roles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name varchar(32) NOT NULL UNIQUE
 CHECK(name IN ('SUPER_ADMIN','ADMIN','TEAM_LEADER','MEMBER'))
);
CREATE TABLE permissions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code varchar(100) NOT NULL UNIQUE, description text
);
CREATE TABLE role_permissions (
 role_id uuid NOT NULL REFERENCES roles(id), permission_id uuid NOT NULL REFERENCES permissions(id),
 PRIMARY KEY(role_id,permission_id)
);
CREATE TABLE role_assignments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id),
 user_id uuid NOT NULL, role_id uuid NOT NULL REFERENCES roles(id),
 scope_type varchar(24) NOT NULL CHECK(scope_type IN ('ORGANIZATION','UNIT','TEAM')),
 organization_scope_id uuid REFERENCES organizations(id), unit_scope_id uuid,
 team_scope_id uuid, status varchar(24) NOT NULL DEFAULT 'ACTIVE',
 effective_from timestamptz NOT NULL DEFAULT now(), effective_to timestamptz,
 FOREIGN KEY(user_id,organization_id) REFERENCES users(id,organization_id),
 FOREIGN KEY(unit_scope_id,organization_id) REFERENCES organization_units(id,organization_id),
 FOREIGN KEY(team_scope_id,organization_id) REFERENCES teams(id,organization_id),
 CHECK((scope_type='ORGANIZATION' AND organization_scope_id IS NOT NULL AND unit_scope_id IS NULL AND team_scope_id IS NULL)
   OR (scope_type='UNIT' AND unit_scope_id IS NOT NULL AND organization_scope_id IS NULL AND team_scope_id IS NULL)
   OR (scope_type='TEAM' AND team_scope_id IS NOT NULL AND organization_scope_id IS NULL AND unit_scope_id IS NULL)),
 CHECK (organization_scope_id IS NULL OR organization_scope_id=organization_id),
 CHECK (effective_to IS NULL OR effective_to>effective_from)
);
CREATE TABLE invitations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id),
 invited_by_id uuid NOT NULL, activated_user_id uuid, invitee_email varchar(254) NOT NULL,
 intended_role varchar(32) NOT NULL CHECK(intended_role IN ('SUPER_ADMIN','ADMIN','TEAM_LEADER','MEMBER')),
 scope_type varchar(24) NOT NULL CHECK(scope_type IN ('ORGANIZATION','UNIT','TEAM')),
 unit_scope_id uuid, team_scope_id uuid, token_hash varchar(255) NOT NULL UNIQUE,
 status varchar(24) NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','ACCEPTED','EXPIRED','REVOKED')),
 expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
 consumed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(invited_by_id,organization_id) REFERENCES users(id,organization_id),
 FOREIGN KEY(activated_user_id,organization_id) REFERENCES users(id,organization_id),
 FOREIGN KEY(unit_scope_id,organization_id) REFERENCES organization_units(id,organization_id),
 FOREIGN KEY(team_scope_id,organization_id) REFERENCES teams(id,organization_id)
);
CREATE TABLE mfa_credentials (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id),
 totp_secret_ref varchar(255) NOT NULL, status varchar(32) NOT NULL DEFAULT 'PENDING',
 enrolled_at timestamptz NOT NULL DEFAULT now(), verified_at timestamptz
);
CREATE TABLE mfa_recovery_codes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), credential_id uuid NOT NULL REFERENCES mfa_credentials(id) ON DELETE CASCADE,
 code_hash varchar(255) NOT NULL UNIQUE, used_at timestamptz
);
CREATE TABLE team_memberships (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), team_id uuid NOT NULL REFERENCES teams(id),
 member_id uuid NOT NULL REFERENCES users(id), start_at timestamptz NOT NULL DEFAULT now(),
 end_at timestamptz, is_primary boolean NOT NULL DEFAULT false,
 status varchar(24) NOT NULL DEFAULT 'ACTIVE',
 CHECK(end_at IS NULL OR end_at>start_at), UNIQUE(team_id,member_id,start_at)
);
CREATE UNIQUE INDEX uq_active_team_member ON team_memberships(team_id,member_id) WHERE status='ACTIVE' AND end_at IS NULL;
CREATE TABLE team_leader_assignments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), team_id uuid NOT NULL REFERENCES teams(id),
 team_leader_id uuid NOT NULL REFERENCES users(id), start_at timestamptz NOT NULL DEFAULT now(),
 end_at timestamptz, status varchar(24) NOT NULL DEFAULT 'ACTIVE', CHECK(end_at IS NULL OR end_at>start_at)
);
CREATE TABLE transfer_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), member_id uuid NOT NULL REFERENCES users(id),
 source_team_id uuid NOT NULL REFERENCES teams(id), destination_team_id uuid NOT NULL REFERENCES teams(id),
 requester_id uuid NOT NULL REFERENCES users(id), decided_by_id uuid REFERENCES users(id), reason text NOT NULL,
 status varchar(24) NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','REJECTED','CANCELLED')),
 created_at timestamptz NOT NULL DEFAULT now(), decided_at timestamptz,
 CHECK(source_team_id<>destination_team_id)
);
-- v1.3 D-016: bounded delegation; API must INTERSECT these values with absent Admin's live permissions.
CREATE TABLE admin_coverage_assignments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id),
 absent_admin_id uuid NOT NULL, covering_admin_id uuid NOT NULL, created_by_id uuid NOT NULL,
 permitted_unit_ids uuid[] NOT NULL, allowed_verbs text[] NOT NULL,
 starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL,
 revoked_at timestamptz, reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(absent_admin_id,organization_id) REFERENCES users(id,organization_id),
 FOREIGN KEY(covering_admin_id,organization_id) REFERENCES users(id,organization_id),
 FOREIGN KEY(created_by_id,organization_id) REFERENCES users(id,organization_id),
 CHECK(absent_admin_id<>covering_admin_id), CHECK(starts_at<ends_at),
 CHECK(cardinality(permitted_unit_ids)>0 AND cardinality(allowed_verbs)>0)
);

-- 2. Data sources, validation, mapping
CREATE TABLE connector_policies (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id),
 connector_type varchar(64) NOT NULL, policy jsonb NOT NULL DEFAULT '{}'::jsonb,
 status varchar(24) NOT NULL DEFAULT 'ACTIVE', version integer NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(organization_id,connector_type,version)
);
CREATE TABLE data_sources (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id),
 connector_policy_id uuid REFERENCES connector_policies(id), name varchar(160) NOT NULL,
 connector_type varchar(64) NOT NULL CHECK(connector_type IN ('CSV','DATABASE','REST_API')),
 lifecycle_state varchar(32) NOT NULL DEFAULT 'DRAFT'
 CHECK(lifecycle_state IN ('DRAFT','TESTING','READY','ACTIVE','PAUSED','FAILED','ARCHIVED')),
 secret_ref varchar(255), config jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(id,organization_id)
);
CREATE TABLE data_source_access_grants (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), data_source_id uuid NOT NULL REFERENCES data_sources(id),
 scope_type varchar(24) NOT NULL CHECK(scope_type IN ('UNIT','TEAM')),
 unit_scope_id uuid REFERENCES organization_units(id), team_scope_id uuid REFERENCES teams(id),
 permission varchar(32) NOT NULL, status varchar(24) NOT NULL DEFAULT 'ACTIVE',
 CHECK((scope_type='UNIT' AND unit_scope_id IS NOT NULL AND team_scope_id IS NULL)
 OR (scope_type='TEAM' AND team_scope_id IS NOT NULL AND unit_scope_id IS NULL))
);
CREATE TABLE data_quality_rules (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), data_source_id uuid NOT NULL REFERENCES data_sources(id),
 rule_type varchar(48) NOT NULL CHECK(rule_type IN ('COMPLETENESS','TYPE','UNIQUENESS','FRESHNESS','RANGE')),
 parameters jsonb NOT NULL DEFAULT '{}'::jsonb, is_required boolean NOT NULL DEFAULT true,
 status varchar(24) NOT NULL DEFAULT 'ACTIVE', version integer NOT NULL DEFAULT 1
);
CREATE TABLE source_validation_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), data_source_id uuid NOT NULL REFERENCES data_sources(id),
 started_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz,
 overall_status varchar(24) NOT NULL DEFAULT 'RUNNING'
 CHECK(overall_status IN ('RUNNING','PASSED','FAILED','WARNING'))
);
CREATE TABLE source_validation_results (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), run_id uuid NOT NULL REFERENCES source_validation_runs(id),
 rule_id uuid NOT NULL REFERENCES data_quality_rules(id), check_kind varchar(64) NOT NULL,
 outcome varchar(24) NOT NULL CHECK(outcome IN ('PASSED','FAILED','WARNING')),
 details jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE TABLE ingestion_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), data_source_id uuid NOT NULL REFERENCES data_sources(id),
 started_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz,
 status varchar(24) NOT NULL DEFAULT 'RUNNING', accepted_count integer NOT NULL DEFAULT 0,
 rejected_count integer NOT NULL DEFAULT 0, CHECK(accepted_count>=0 AND rejected_count>=0)
);
CREATE TABLE semantic_variables (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id),
 name varchar(160) NOT NULL, data_type varchar(64) NOT NULL, unit varchar(40),
 description text, UNIQUE(organization_id,name), UNIQUE(id,organization_id)
);
CREATE TABLE field_mappings (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id),
 data_source_id uuid NOT NULL, semantic_variable_id uuid NOT NULL,
 physical_field varchar(255) NOT NULL, transform_rule jsonb NOT NULL DEFAULT '{}'::jsonb,
 version integer NOT NULL DEFAULT 1, status varchar(24) NOT NULL DEFAULT 'ACTIVE',
 FOREIGN KEY(data_source_id,organization_id) REFERENCES data_sources(id,organization_id),
 FOREIGN KEY(semantic_variable_id,organization_id) REFERENCES semantic_variables(id,organization_id),
 UNIQUE(data_source_id,physical_field,semantic_variable_id,version)
);

-- 3. Canonical KPI model: separate definition, assignment, target, observation, status, breach.
CREATE TABLE kpi_definitions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id),
 name varchar(160) NOT NULL, description text, formula text NOT NULL,
 unit varchar(40), aggregation varchar(32) NOT NULL DEFAULT 'AVG',
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 status varchar(24) NOT NULL DEFAULT 'DRAFT', created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(id,organization_id)
);
CREATE TABLE kpi_formula_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kpi_definition_id uuid NOT NULL REFERENCES kpi_definitions(id),
 version integer NOT NULL CHECK(version>0), formula text NOT NULL,
 approved_by_id uuid REFERENCES users(id), approved_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(kpi_definition_id,version)
);
CREATE TABLE kpi_formula_variables (
 kpi_definition_id uuid NOT NULL REFERENCES kpi_definitions(id), semantic_variable_id uuid NOT NULL REFERENCES semantic_variables(id),
 PRIMARY KEY(kpi_definition_id,semantic_variable_id)
);
CREATE TABLE kpi_assignments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id),
 kpi_definition_id uuid NOT NULL, scope_type varchar(24) NOT NULL
 CHECK(scope_type IN ('ORGANIZATION','UNIT','TEAM','MEMBER')),
 organization_scope_id uuid REFERENCES organizations(id), unit_scope_id uuid,
 team_scope_id uuid, member_scope_id uuid,
 status varchar(24) NOT NULL DEFAULT 'ACTIVE',
 effective_from timestamptz NOT NULL DEFAULT now(), effective_to timestamptz,
 FOREIGN KEY(kpi_definition_id,organization_id) REFERENCES kpi_definitions(id,organization_id),
 FOREIGN KEY(unit_scope_id,organization_id) REFERENCES organization_units(id,organization_id),
 FOREIGN KEY(team_scope_id,organization_id) REFERENCES teams(id,organization_id),
 FOREIGN KEY(member_scope_id,organization_id) REFERENCES users(id,organization_id),
 CHECK((scope_type='ORGANIZATION' AND organization_scope_id IS NOT NULL AND unit_scope_id IS NULL AND team_scope_id IS NULL AND member_scope_id IS NULL)
 OR (scope_type='UNIT' AND unit_scope_id IS NOT NULL AND organization_scope_id IS NULL AND team_scope_id IS NULL AND member_scope_id IS NULL)
 OR (scope_type='TEAM' AND team_scope_id IS NOT NULL AND organization_scope_id IS NULL AND unit_scope_id IS NULL AND member_scope_id IS NULL)
 OR (scope_type='MEMBER' AND member_scope_id IS NOT NULL AND organization_scope_id IS NULL AND unit_scope_id IS NULL AND team_scope_id IS NULL)),
 CHECK(organization_scope_id IS NULL OR organization_scope_id=organization_id),
 CHECK(effective_to IS NULL OR effective_to>effective_from)
);
CREATE TABLE kpi_targets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), assignment_id uuid NOT NULL REFERENCES kpi_assignments(id),
 target numeric(20,6) NOT NULL, warning_threshold numeric(20,6), critical_threshold numeric(20,6),
 threshold_unit varchar(40), direction varchar(16) NOT NULL CHECK(direction IN ('HIGHER_BETTER','LOWER_BETTER')),
 comparison_operator varchar(12) NOT NULL DEFAULT '>=', is_inclusive boolean NOT NULL DEFAULT true,
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 effective_from timestamptz NOT NULL, effective_to timestamptz,
 CHECK(effective_to IS NULL OR effective_to>effective_from), UNIQUE(assignment_id,version)
);
CREATE TABLE kpi_observations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), assignment_id uuid NOT NULL REFERENCES kpi_assignments(id),
 period varchar(64) NOT NULL, value numeric(20,6),
 calculated_at timestamptz NOT NULL DEFAULT now(),
 data_freshness varchar(24) NOT NULL DEFAULT 'FRESH'
 CHECK(data_freshness IN ('FRESH','STALE','NO_DATA')),
 config_version integer NOT NULL, formula_version integer NOT NULL,
 validation_run_id uuid REFERENCES source_validation_runs(id),
 UNIQUE(assignment_id,period,config_version,formula_version)
);
CREATE TABLE kpi_statuses (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), assignment_id uuid NOT NULL REFERENCES kpi_assignments(id),
 observation_id uuid REFERENCES kpi_observations(id), period varchar(64) NOT NULL,
 status varchar(16) NOT NULL CHECK(status IN ('ON_TRACK','WARNING','CRITICAL','NO_DATA','STALE')),
 config_version integer NOT NULL, evaluated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(assignment_id,period)
);
CREATE TABLE kpi_breaches (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), observation_id uuid NOT NULL REFERENCES kpi_observations(id),
 breach_type varchar(40) NOT NULL, detected_at timestamptz NOT NULL DEFAULT now(),
 config_version integer NOT NULL, UNIQUE(observation_id,breach_type)
);
-- 4. Alerts, human follow-up, evidence, AI advisory, audit
CREATE TABLE alerts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), assignment_id uuid NOT NULL REFERENCES kpi_assignments(id),
 observation_id uuid REFERENCES kpi_observations(id), kpi_breach_id uuid REFERENCES kpi_breaches(id),
 lifecycle_state varchar(20) NOT NULL DEFAULT 'OPEN'
 CHECK(lifecycle_state IN ('OPEN','ACKNOWLEDGED','ESCALATED','RESOLVED','CLOSED')),
 created_at timestamptz NOT NULL DEFAULT now(), acknowledged_by_id uuid REFERENCES users(id),
 acknowledged_at timestamptz, resolved_by_id uuid REFERENCES users(id), resolved_at timestamptz,
 resolution_reason text, escalation_level integer NOT NULL DEFAULT 0 CHECK(escalation_level>=0)
);
CREATE TABLE alert_escalations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), alert_id uuid NOT NULL REFERENCES alerts(id),
 actor_id uuid REFERENCES users(id), level integer NOT NULL, reason text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE root_cause_categories (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id),
 name varchar(160) NOT NULL, status varchar(24) NOT NULL DEFAULT 'ACTIVE',
 UNIQUE(organization_id,name)
);
CREATE TABLE root_cause_records (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), alert_id uuid NOT NULL REFERENCES alerts(id),
 category_id uuid REFERENCES root_cause_categories(id), actor_id uuid NOT NULL REFERENCES users(id),
 note text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE follow_up_records (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), alert_id uuid NOT NULL REFERENCES alerts(id),
 actor_id uuid NOT NULL REFERENCES users(id), status varchar(24) NOT NULL DEFAULT 'OPEN'
 CHECK(status IN ('OPEN','IN_PROGRESS','DONE','CANCELLED')),
 required_for_resolution boolean NOT NULL DEFAULT false, progress_note text,
 due_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE member_contexts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), member_id uuid NOT NULL REFERENCES users(id),
 alert_id uuid REFERENCES alerts(id), resource_type varchar(40), resource_id uuid,
 body text NOT NULL, visibility varchar(32) NOT NULL DEFAULT 'TEAM',
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE evidence (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), uploader_id uuid NOT NULL REFERENCES users(id),
 alert_id uuid REFERENCES alerts(id), previous_evidence_id uuid REFERENCES evidence(id),
 storage_key varchar(512) NOT NULL, mime_type varchar(90) NOT NULL, byte_size bigint NOT NULL,
 version integer NOT NULL DEFAULT 1, scan_status varchar(24) NOT NULL DEFAULT 'PENDING'
 CHECK(scan_status IN ('PENDING','CLEAN','INFECTED','FAILED')),
 created_at timestamptz NOT NULL DEFAULT now(), CHECK(byte_size>0)
);
CREATE TABLE ai_insights (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), observation_id uuid REFERENCES kpi_observations(id),
 requested_by_id uuid NOT NULL REFERENCES users(id), insight_type varchar(40) NOT NULL,
 summary text NOT NULL, limitations text, provider_model varchar(150), prompt_version varchar(40),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE organization_structure_proposals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id),
 requested_by_id uuid NOT NULL REFERENCES users(id),
 proposed_hierarchy jsonb NOT NULL, status varchar(24) NOT NULL DEFAULT 'DRAFT'
 CHECK(status IN ('DRAFT','REVIEWED','APPLIED','REJECTED')),
 confirmed_by_id uuid REFERENCES users(id), confirmed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE team_activities (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), team_id uuid NOT NULL REFERENCES teams(id),
 owner_id uuid REFERENCES users(id), title varchar(255) NOT NULL, description text,
 due_at timestamptz, status varchar(24) NOT NULL DEFAULT 'OPEN'
);
CREATE TABLE activity_comments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), activity_id uuid NOT NULL REFERENCES team_activities(id),
 actor_id uuid NOT NULL REFERENCES users(id), body text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE notifications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), recipient_id uuid NOT NULL REFERENCES users(id),
 alert_id uuid REFERENCES alerts(id), channel varchar(16) NOT NULL DEFAULT 'IN_APP'
 CHECK(channel IN ('IN_APP','EMAIL')),
 type varchar(50) NOT NULL, status varchar(24) NOT NULL DEFAULT 'PENDING',
 attempt_count integer NOT NULL DEFAULT 0 CHECK(attempt_count BETWEEN 0 AND 3),
 created_at timestamptz NOT NULL DEFAULT now(), read_at timestamptz
);
CREATE TABLE report_exports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id),
 actor_id uuid NOT NULL REFERENCES users(id), format varchar(12) NOT NULL CHECK(format IN ('PDF','CSV')),
 scope_filter jsonb NOT NULL DEFAULT '{}'::jsonb, status varchar(24) NOT NULL DEFAULT 'PENDING',
 storage_key varchar(512), link_expires_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE audit_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id),
 actor_id uuid REFERENCES users(id), action varchar(100) NOT NULL, resource_type varchar(64) NOT NULL,
 resource_id uuid, outcome varchar(24) NOT NULL, details jsonb NOT NULL DEFAULT '{}'::jsonb,
 occurred_at timestamptz NOT NULL DEFAULT now()
);

-- Dashboard query support. Indexes use FK + most frequent filters.
CREATE INDEX idx_users_org ON users(organization_id);
CREATE INDEX idx_units_org_parent ON organization_units(organization_id,parent_unit_id);
CREATE INDEX idx_teams_org_unit ON teams(organization_id,organization_unit_id);
CREATE INDEX idx_role_assignment_user ON role_assignments(user_id,status,effective_to);
CREATE INDEX idx_membership_member ON team_memberships(member_id,status);
CREATE INDEX idx_coverage_period ON admin_coverage_assignments(organization_id,starts_at,ends_at) WHERE revoked_at IS NULL;
CREATE INDEX idx_sources_org_state ON data_sources(organization_id,lifecycle_state);
CREATE INDEX idx_validation_source ON source_validation_runs(data_source_id,started_at DESC);
CREATE INDEX idx_kpi_assignment_org_scope ON kpi_assignments(organization_id,scope_type,status);
CREATE INDEX idx_kpi_assignment_member ON kpi_assignments(member_scope_id) WHERE member_scope_id IS NOT NULL;
CREATE INDEX idx_kpi_observation_period ON kpi_observations(assignment_id,period);
CREATE INDEX idx_kpi_status_status ON kpi_statuses(status);
CREATE INDEX idx_alert_open ON alerts(lifecycle_state,created_at DESC);
CREATE INDEX idx_alert_assignment ON alerts(assignment_id);
CREATE INDEX idx_notifications_user ON notifications(recipient_id,created_at DESC);
CREATE INDEX idx_audit_org_time ON audit_events(organization_id,occurred_at DESC);

-- Query-only dashboard view; backend MUST filter by authenticated org and effective authorization.
CREATE VIEW v_kpi_dashboard AS
SELECT a.organization_id,a.id AS assignment_id, d.name AS kpi_name,
 a.scope_type,a.team_scope_id,a.member_scope_id,s.period,s.status,o.value,
 o.data_freshness,o.calculated_at
FROM kpi_assignments a
JOIN kpi_definitions d ON d.id=a.kpi_definition_id
JOIN kpi_statuses s ON s.assignment_id=a.id
LEFT JOIN kpi_observations o ON o.id=s.observation_id;
COMMIT;
