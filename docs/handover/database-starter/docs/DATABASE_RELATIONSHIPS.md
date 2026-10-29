# NUWERAA DB — quick relationship reference

This is **one shared database**; the four roles are projections or permissions, not separate database schemas.

| Relationship | Cardinality / purpose |
|---|---|
| Organization → OrganizationUnit | 1:N; unit may have a parent unit in the same organization |
| OrganizationUnit → Team | 1:N; Team belongs to an organization and unit |
| Organization → User | 1:N; organization partition for accounts |
| User ↔ Role | M:N via RoleAssignment with explicit organization/unit/team scope |
| Role ↔ Permission | M:N via RolePermission |
| Team ↔ User | M:N via TeamMembership (Member) or TeamLeaderAssignment (Leader) |
| Organization → DataSource | 1:N; source belongs to the organization |
| DataSource → DataQualityRule | 1:N; validation is separate from ingestion and KPI computation |
| DataSource ↔ SemanticVariable | M:N via FieldMapping (physical field + version) |
| KPIDefinition → KPIFormulaVersion | 1:N, historical governed formulas |
| KPIDefinition → KPIAssignment | 1:N; assignment explicitly identifies org/unit/team/member scope |
| KPIAssignment → KPITarget | 1:N; versioned, effective-dated; *no automatic inheritance* |
| KPIAssignment → KPIObservation | 1:N; calculated observations per period, config and formula versions |
| KPIAssignment → KPIStatus | 1:N; one current status per assignment + period; may be NO_DATA without observation |
| KPIObservation → KPIBreach | 1:N for detected breach conditions |
| KPIAssignment → Alert | 1:N; alert lifecycle is separate from KPIBreach |
| Alert → RootCauseRecord / FollowUpRecord / Evidence | 1:N; human investigation and supporting evidence |
| KPIObservation → AIInsight | 1:N; non-authoritative advisory interpretations |
| Organization → AuditEvent | 1:N; audit of relevant operations |

## Addendum v1.3 decisions implemented at data-model level

**Admin coverage:** `admin_coverage_assignments` stores time range, absent and covering Admin, selected units, permitted verbs, revocation and creator. Runtime intersection with the absent Admin's effective scope and permissions is **not implemented** by SQL schema alone.

**Team Leader personal KPIs:** `kpi_assignments.scope_type='MEMBER'` and `member_scope_id=the Team Leader's user id`. API routes must enforce authenticated ownership and cannot automatically aggregate these into team-wide results.

**Co-Super Admin:** no fifth role; a user gets `SUPER_ADMIN` RoleAssignment. Invitation supports `SUPER_ADMIN` for authorized Super Admins after launch. First operator bootstrap, login MFA and last-active-super-admin protections require API/deployment code.

**AI organization structure drafting:** optional `organization_structure_proposals` stores a reviewed proposal as JSON. The app must validate and only save the actual unit/team graph after a Super Admin explicit confirmation transaction. Never persist AI-proposed nodes automatically.

## Academic/demo checklist

A safe database demo should show the ERD, a database explorer listing tables, joined `v_kpi_dashboard` result, a failed FK insertion (rolled back), a `NO_DATA` status with no observation, and the demo alert linked to the synthetic warning KPI.
