-- NUWERAA DEVELOPMENT ONLY! Synthetic demo data. Never run on a production database.
BEGIN;
INSERT INTO organizations(id,name,status,time_zone,launched_at) VALUES
('11111111-1111-4111-8111-111111111111','NUWERAA Demo Organization','ACTIVE','Asia/Colombo',now());
INSERT INTO organization_units(id,organization_id,name) VALUES
('22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','Operations');
INSERT INTO teams(id,organization_id,organization_unit_id,name) VALUES
('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','Service Team A');
INSERT INTO users(id,organization_id,display_name,email,account_status,mfa_status) VALUES
('44444444-4444-4444-8444-444444444441','11111111-1111-4111-8111-111111111111','Demo Super Admin','demo-super@nuweraa.local','ACTIVE','NOT_ENROLLED'),
('44444444-4444-4444-8444-444444444442','11111111-1111-4111-8111-111111111111','Demo Admin','demo-admin@nuweraa.local','ACTIVE','NOT_ENROLLED'),
('44444444-4444-4444-8444-444444444443','11111111-1111-4111-8111-111111111111','Demo Team Leader','demo-leader@nuweraa.local','ACTIVE','NOT_ENROLLED'),
('44444444-4444-4444-8444-444444444444','11111111-1111-4111-8111-111111111111','Demo Member','demo-member@nuweraa.local','ACTIVE','NOT_ENROLLED');
INSERT INTO roles(id,name) VALUES
('55555555-5555-4555-8555-555555555551','SUPER_ADMIN'),
('55555555-5555-4555-8555-555555555552','ADMIN'),
('55555555-5555-4555-8555-555555555553','TEAM_LEADER'),
('55555555-5555-4555-8555-555555555554','MEMBER');
INSERT INTO permissions(code,description) VALUES
('KPI_VIEW','View authorized KPIs'),('KPI_CONFIGURE','Configure authorized KPI assignments and targets'),
('ALERT_ACKNOWLEDGE','Acknowledge authorized alerts'),('ALERT_RESOLVE','Resolve authorized alerts'),
('SOURCE_CONFIGURE','Configure authorized organization data sources'),('ORG_GOVERN','Govern organization-wide settings');
INSERT INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE (r.name='SUPER_ADMIN')
 OR (r.name='ADMIN' AND p.code IN ('KPI_VIEW','KPI_CONFIGURE','ALERT_ACKNOWLEDGE','ALERT_RESOLVE','SOURCE_CONFIGURE'))
 OR (r.name='TEAM_LEADER' AND p.code IN ('KPI_VIEW','ALERT_ACKNOWLEDGE','ALERT_RESOLVE'))
 OR (r.name='MEMBER' AND p.code IN ('KPI_VIEW','ALERT_ACKNOWLEDGE'));
INSERT INTO role_assignments(organization_id,user_id,role_id,scope_type,organization_scope_id,team_scope_id) VALUES
('11111111-1111-4111-8111-111111111111','44444444-4444-4444-8444-444444444441','55555555-5555-4555-8555-555555555551','ORGANIZATION','11111111-1111-4111-8111-111111111111',NULL),
('11111111-1111-4111-8111-111111111111','44444444-4444-4444-8444-444444444442','55555555-5555-4555-8555-555555555552','ORGANIZATION','11111111-1111-4111-8111-111111111111',NULL),
('11111111-1111-4111-8111-111111111111','44444444-4444-4444-8444-444444444443','55555555-5555-4555-8555-555555555553','TEAM',NULL,'33333333-3333-4333-8333-333333333333'),
('11111111-1111-4111-8111-111111111111','44444444-4444-4444-8444-444444444444','55555555-5555-4555-8555-555555555554','TEAM',NULL,'33333333-3333-4333-8333-333333333333');
INSERT INTO team_leader_assignments(team_id,team_leader_id) VALUES
('33333333-3333-4333-8333-333333333333','44444444-4444-4444-8444-444444444443');
INSERT INTO team_memberships(team_id,member_id,is_primary) VALUES
('33333333-3333-4333-8333-333333333333','44444444-4444-4444-8444-444444444444',true);
INSERT INTO data_sources(id,organization_id,name,connector_type,lifecycle_state) VALUES
('66666666-6666-4666-8666-666666666666','11111111-1111-4111-8111-111111111111','Example CSV Source','CSV','DRAFT');
INSERT INTO data_quality_rules(data_source_id,rule_type,parameters) VALUES
('66666666-6666-4666-8666-666666666666','COMPLETENESS','{"column":"completed_orders","min_fraction":0.98}');
INSERT INTO semantic_variables(id,organization_id,name,data_type,unit) VALUES
('77777777-7777-4777-8777-777777777777','11111111-1111-4111-8111-111111111111','completed_orders','NUMERIC','count');
INSERT INTO field_mappings(organization_id,data_source_id,semantic_variable_id,physical_field) VALUES
('11111111-1111-4111-8111-111111111111','66666666-6666-4666-8666-666666666666','77777777-7777-4777-8777-777777777777','completed_orders');
INSERT INTO kpi_definitions(id,organization_id,name,formula,unit,aggregation,status) VALUES
('88888888-8888-4888-8888-888888888888','11111111-1111-4111-8111-111111111111','Completed Orders','SUM(completed_orders)','orders','SUM','APPROVED');
INSERT INTO kpi_formula_versions(kpi_definition_id,version,formula,approved_by_id,approved_at) VALUES
('88888888-8888-4888-8888-888888888888',1,'SUM(completed_orders)','44444444-4444-4444-8444-444444444441',now());
INSERT INTO kpi_formula_variables(kpi_definition_id,semantic_variable_id) VALUES
('88888888-8888-4888-8888-888888888888','77777777-7777-4777-8777-777777777777');
INSERT INTO kpi_assignments(id,organization_id,kpi_definition_id,scope_type,team_scope_id) VALUES
('99999999-9999-4999-8999-999999999999','11111111-1111-4111-8111-111111111111','88888888-8888-4888-8888-888888888888','TEAM','33333333-3333-4333-8333-333333333333');
INSERT INTO kpi_targets(assignment_id,target,warning_threshold,critical_threshold,threshold_unit,direction,version,effective_from) VALUES
('99999999-9999-4999-8999-999999999999',100,90,75,'orders','HIGHER_BETTER',1,now()-interval '30 days');
-- Values below are deliberately synthetic observation records for frontend demos; no engine executed.
INSERT INTO kpi_observations(id,assignment_id,period,value,data_freshness,config_version,formula_version) VALUES
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','99999999-9999-4999-8999-999999999999','2026-10',85,'FRESH',1,1);
INSERT INTO kpi_statuses(assignment_id,observation_id,period,status,config_version) VALUES
('99999999-9999-4999-8999-999999999999','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2026-10','WARNING',1);
INSERT INTO kpi_breaches(id,observation_id,breach_type,config_version) VALUES
('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','BELOW_WARNING',1);
INSERT INTO alerts(id,assignment_id,observation_id,kpi_breach_id) VALUES
('cccccccc-cccc-4ccc-8ccc-cccccccccccc','99999999-9999-4999-8999-999999999999','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
INSERT INTO notifications(recipient_id,alert_id,type) VALUES
('44444444-4444-4444-8444-444444444443','cccccccc-cccc-4ccc-8ccc-cccccccccccc','KPI_WARNING');
INSERT INTO audit_events(organization_id,actor_id,action,resource_type,resource_id,outcome) VALUES
('11111111-1111-4111-8111-111111111111','44444444-4444-4444-8444-444444444441','DEMO_SEED','Organization','11111111-1111-4111-8111-111111111111','SUCCESS');
COMMIT;
