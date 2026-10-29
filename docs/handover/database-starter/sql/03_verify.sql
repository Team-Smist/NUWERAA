-- Run this after schema and demo seed. Expected: 1 org, 4 roles, 4 users, 1 KPI, 1 alert.
SELECT 'organizations' AS item,count(*) AS count FROM organizations
UNION ALL SELECT 'roles',count(*) FROM roles
UNION ALL SELECT 'users',count(*) FROM users
UNION ALL SELECT 'kpi_definitions',count(*) FROM kpi_definitions
UNION ALL SELECT 'kpi_assignments',count(*) FROM kpi_assignments
UNION ALL SELECT 'alerts',count(*) FROM alerts;
SELECT a.id,a.lifecycle_state,d.name AS kpi_name,s.period,s.status,o.value
FROM alerts a JOIN kpi_assignments ka ON a.assignment_id=ka.id
JOIN kpi_definitions d ON ka.kpi_definition_id=d.id
JOIN kpi_statuses s ON s.assignment_id=ka.id
LEFT JOIN kpi_observations o ON o.id=s.observation_id;
SELECT * FROM v_kpi_dashboard;
-- The following should return 0 rows; demo user accounts deliberately have no usable passwords or MFA.
SELECT id,email FROM users WHERE password_hash IS NOT NULL AND mfa_status='VERIFIED';
