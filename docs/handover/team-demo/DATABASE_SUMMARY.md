# NUWERAA — Comprehensive Database Summary & Data Dictionary

**Project:** NUWERAA — AI-Enabled Unified Multi-Source KPI Dashboard Platform  
**Target:** PostgreSQL 17.11 Container (Local Docker)  
**ORM:** Prisma 7.10.1  
**Author:** Team SMIST — University of Moratuwa  

---

## 1. Relational Architecture Overview

The NUWERAA database schema comprises **46 relational base tables** and **1 unified dashboard view** (`v_kpi_dashboard`) deployed in the `public` schema of PostgreSQL 17.

### Core Architectural Metrics
- **Base Tables:** 46
- **Views:** 1 (`v_kpi_dashboard`)
- **Primary Keys:** 46 (UUIDv4 via `gen_random_uuid()`)
- **Foreign Key Constraints:** 98 (Strict referential integrity, ON DELETE RESTRICT / CASCADE as appropriate)
- **CHECK Constraints:** 311 (Domain-level guarantees, state enums, positive numbers, SLA durations)
- **Unique Constraints:** 21 (Natural keys, compound tenant scoping)
- **Canonical Roles:** `SUPER_ADMIN`, `ADMIN`, `TEAM_LEADER`, `MEMBER`

---

## 2. Logical Domain Groups & Table Dictionary

The 46 tables are structured into **10 functional domain groups**:

```
1. Organization & Governance (7 tables)
2. Security, Authentication & Delegation (9 tables)
3. Data Sources, Connectors & Validation (7 tables)
4. Semantic Layer & Field Mapping (2 tables)
5. KPI Definitions, Versions & Targets (4 tables)
6. KPI Assignments & Scopes (1 table)
7. Observations, Statuses & Breaches (3 tables)
8. Alerts, Escalations & Notifications (4 tables)
9. Operational Feedback, Evidence & Activities (5 tables)
10. AI Advisory, Insights & Audit (4 tables)
```

---

### Group 1: Organization Structure & Governance (7 Tables)

| Table Name | Primary Key | Key Foreign Keys | Purpose & Business Logic |
|---|---|---|---|
| `organizations` | `id (UUID)` | None (Root tenant) | Top-level tenant container. Enforces unique organization boundary, status (`ACTIVE`, `SUSPENDED`, `ARCHIVED`), and timezone (`Asia/Colombo`). |
| `organization_units` | `id (UUID)` | `organization_id`, `parent_unit_id` | Hierarchical department/division structure supporting arbitrary tree depth via self-referencing `parent_unit_id`. |
| `teams` | `id (UUID)` | `organization_id`, `unit_id` | Operational teams within units. Scopes KPI targets, members, and team leader operational visibility. |
| `team_memberships` | `id (UUID)` | `team_id`, `user_id` | Association between users and teams. Compound uniqueness ensures user is added to a team only once. |
| `team_leader_assignments` | `id (UUID)` | `team_id`, `user_id` | Designates specific users as Team Leaders for a team, unlocking supervisory approval and alert follow-up privileges. |
| `transfer_requests` | `id (UUID)` | `member_id`, `source_team_id`, `dest_team_id`, `requester_id` | Stateful workflow (`PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`) for moving members between operational teams. |
| `organization_structure_proposals` | `id (UUID)` | `organization_id`, `proposer_id`, `reviewer_id` | Governance proposals for structural modifications requiring Super Admin review and approval before execution. |

---

### Group 2: Security, Authentication & Delegation (9 Tables)

| Table Name | Primary Key | Key Foreign Keys | Purpose & Business Logic |
|---|---|---|---|
| `users` | `id (UUID)` | `organization_id` | User accounts. Enforces globally unique email, Argon2 password hash, account status (`INVITED`, `ACTIVE`, `SUSPENDED`, `LOCKED`), and MFA status. |
| `roles` | `id (UUID)` | None | Canonical system roles: `SUPER_ADMIN`, `ADMIN`, `TEAM_LEADER`, `MEMBER`. Enforced by CHECK constraint. |
| `permissions` | `id (UUID)` | None | Granular system capabilities (e.g. `kpi:create`, `kpi:approve`, `alert:acknowledge`, `audit:read`). |
| `role_permissions` | `id (UUID)` | `role_id`, `permission_id` | Maps permissions to canonical roles. |
| `role_assignments` | `id (UUID)` | `user_id`, `role_id`, `organization_id`, `unit_scope_id`, `team_scope_id` | Binds users to roles within specific organizational scopes (Org-wide, Unit-wide, Team-wide, or Member-wide). |
| `invitations` | `id (UUID)` | `organization_id`, `invited_by_id`, `role_id` | Tokenized email onboarding workflow with expiration and state tracking (`PENDING`, `ACCEPTED`, `EXPIRED`, `REVOKED`). |
| `mfa_credentials` | `id (UUID)` | `user_id` | Stores TOTP seed secrets, enrollment status, and last used counter to prevent replay attacks. |
| `mfa_recovery_codes` | `id (UUID)` | `mfa_credential_id` | Single-use cryptographically hashed backup codes for account recovery. |
| `admin_coverage_assignments` | `id (UUID)` | `organization_id`, `absent_admin_id`, `covering_admin_id` | Temporary delegation of administrative authority during leave, bounded by mandatory start and end timestamps. |

---

### Group 3: Data Sources, Connectors & Validation (7 Tables)

| Table Name | Primary Key | Key Foreign Keys | Purpose & Business Logic |
|---|---|---|---|
| `connector_policies` | `id (UUID)` | `organization_id` | Organization-level connector governance: rate limits, retry backoff algorithms, timeout thresholds, and SSL requirements. |
| `data_sources` | `id (UUID)` | `organization_id`, `connector_policy_id` | Registered data ingestion endpoints (`REST_API`, `POSTGRESQL`, `MYSQL`, `CSV_UPLOAD`, `GOOGLE_SHEETS`). |
| `data_source_access_grants` | `id (UUID)` | `data_source_id`, `user_id` | Granular credentials access granting specific admins rights to configure or refresh credentials. |
| `data_quality_rules` | `id (UUID)` | `data_source_id` | Declarative pre-flight validation rules: `NOT_NULL`, `NUMERIC_RANGE`, `REGEX_MATCH`, `DATE_FORMAT`, `CUSTOM_SQL`. |
| `source_validation_runs` | `id (UUID)` | `data_source_id` | Execution logs of automated quality checks (`RUNNING`, `PASSED`, `FAILED`, `WARNING`). |
| `source_validation_results` | `id (UUID)` | `run_id`, `rule_id` | Granular assertion-level results: records checked, error counts, and failure sample diagnostics. |
| `ingestion_runs` | `id (UUID)` | `data_source_id` | Ingestion batch tracking: start time, finish time, records fetched, bytes processed, and status (`SUCCESS`, `PARTIAL`, `FAILED`). |

---

### Group 4: Semantic Layer & Field Mapping (2 Tables)

| Table Name | Primary Key | Key Foreign Keys | Purpose & Business Logic |
|---|---|---|---|
| `semantic_variables` | `id (UUID)` | `organization_id` | Canonical standardized business variables (e.g. `completed_orders`, `revenue_usd`, `incident_duration_minutes`). Decouples physical source columns from KPI formulas. |
| `field_mappings` | `id (UUID)` | `organization_id`, `data_source_id`, `semantic_variable_id` | Maps vendor payload JSON paths or database columns (e.g. `payload.orders.count`) to canonical semantic variables with transformation rules. |

---

### Group 5: KPI Definitions, Versions & Targets (4 Tables)

| Table Name | Primary Key | Key Foreign Keys | Purpose & Business Logic |
|---|---|---|---|
| `kpi_definitions` | `id (UUID)` | `organization_id` | Master KPI registry. Defines name, description, mathematical formula syntax, unit of measure, aggregation type (`SUM`, `AVG`, `MIN`, `MAX`, `RATIO`), version, and lifecycle status (`DRAFT`, `APPROVED`, `DEPRECATED`). |
| `kpi_formula_variables` | `id (UUID)` | `kpi_definition_id`, `semantic_variable_id` | Links KPI formulas to required semantic inputs. |
| `kpi_formula_versions` | `id (UUID)` | `kpi_definition_id` | Full version history of KPI formula changes for auditability and reproducible calculations. |
| `kpi_targets` | `id (UUID)` | `assignment_id` | Multi-threshold performance targets for a scoped KPI: Target Value, Warning Threshold, Critical Threshold, and direction (`HIGHER_IS_BETTER`, `LOWER_IS_BETTER`). |

---

### Group 6: KPI Assignments & Scopes (1 Table)

| Table Name | Primary Key | Key Foreign Keys | Purpose & Business Logic |
|---|---|---|---|
| `kpi_assignments` | `id (UUID)` | `organization_id`, `kpi_definition_id`, `organization_scope_id`, `unit_scope_id`, `team_scope_id`, `member_scope_id` | Binds a KPI definition to a specific operational scope (`ORGANIZATION`, `UNIT`, `TEAM`, `MEMBER`). Compound unique index guarantees no duplicate assignment per scope. |

---

### Group 7: Observations, Statuses & Breaches (3 Tables)

| Table Name | Primary Key | Key Foreign Keys | Purpose & Business Logic |
|---|---|---|---|
| `kpi_observations` | `id (UUID)` | `assignment_id`, `validation_run_id` | Periodic calculated numeric values (e.g. period `2026-10`, value `85.000000`). Records calculation timestamp and data freshness (`FRESH`, `STALE`, `NO_DATA`). |
| `kpi_statuses` | `id (UUID)` | `assignment_id`, `observation_id` | Evaluated operational performance status: `ON_TRACK`, `WARNING`, `CRITICAL`, `EXCEEDED`, `NO_DATA`. |
| `kpi_breaches` | `id (UUID)` | `assignment_id`, `observation_id`, `target_id` | Created automatically when an observation breaches Warning or Critical thresholds. Records variance, percentage deviation, and breach timestamp. |

---

### Group 8: Alerts, Escalations & Notifications (4 Tables)

| Table Name | Primary Key | Key Foreign Keys | Purpose & Business Logic |
|---|---|---|---|
| `alerts` | `id (UUID)` | `assignment_id`, `observation_id`, `kpi_breach_id`, `acknowledged_by_id`, `resolved_by_id` | Stateful alert engine. FSM lifecycle: `OPEN` → `ACKNOWLEDGED` → `ESCALATED` → `RESOLVED` → `CLOSED`. Tracks acknowledgement timestamps and resolution summaries. |
| `alert_escalations` | `id (UUID)` | `alert_id` | Escalation timer events. Triggered when alerts remain unacknowledged beyond SLA windows. |
| `notifications` | `id (UUID)` | `alert_id`, `recipient_id` | Notification dispatch records: channel (`IN_APP`, `EMAIL`, `WEBHOOK`), delivery status (`PENDING`, `SENT`, `FAILED`), and dispatch timestamps. |
| `report_exports` | `id (UUID)` | `organization_id`, `requester_id` | Scheduled or on-demand KPI report generation records (`PDF`, `CSV`, `EXCEL`). |

---

### Group 9: Operational Feedback, Evidence & Activities (5 Tables)

| Table Name | Primary Key | Key Foreign Keys | Purpose & Business Logic |
|---|---|---|---|
| `team_activities` | `id (UUID)` | `team_id`, `author_id` | Operational log entries documenting events, shift notes, and process bottlenecks influencing KPI performance. |
| `activity_comments` | `id (UUID)` | `activity_id`, `author_id` | Collaborative discussion threads attached to team operational activity notes. |
| `member_contexts` | `id (UUID)` | `alert_id`, `member_id` | Qualitative contextual explanations submitted by individual members explaining metric deviations. |
| `evidence` | `id (UUID)` | `alert_id`, `uploader_id` | Supporting documentation (file attachments, URLs, logs) corroborating root-cause explanations. |
| `follow_up_records` | `id (UUID)` | `alert_id`, `assignee_id` | Action items and follow-up remediation tasks assigned to resolve root causes of KPI breaches. |

---

### Group 10: AI Advisory, Insights & Audit (4 Tables)

| Table Name | Primary Key | Key Foreign Keys | Purpose & Business Logic |
|---|---|---|---|
| `root_cause_categories` | `id (UUID)` | `organization_id` | Standardized root cause taxonomy (e.g. `SUPPLY_CHAIN_DELAY`, `INFRASTRUCTURE_OUTAGE`, `STAFFING_SHORTAGE`). |
| `root_cause_records` | `id (UUID)` | `alert_id`, `category_id`, `investigator_id` | Verified root-cause attribution linking breaches to taxonomy categories. |
| `ai_insights` | `id (UUID)` | `observation_id`, `alert_id` | Read-only AI advisory outputs: anomaly explanations, trend analyses, and recommended remediation action plans. Strictly isolated from calculation formulas. |
| `audit_events` | `id (UUID)` | `organization_id`, `actor_id` | Append-only system audit log. Immutably records actor, IP address, user agent, entity type, action (`CREATE`, `UPDATE`, `DELETE`, `EXECUTE`), and pre/post JSON payload diffs. |

---

## 3. High-Performance KPI Dashboard View (`v_kpi_dashboard`)

The schema defines a canonical SQL view designed to serve dashboard queries with sub-millisecond latency:

```sql
CREATE OR REPLACE VIEW v_kpi_dashboard AS
SELECT 
    a.organization_id,
    a.id AS assignment_id,
    d.name AS kpi_name,
    a.scope_type,
    a.team_scope_id,
    a.member_scope_id,
    s.period,
    s.status,
    o.value,
    o.data_freshness,
    o.calculated_at
FROM kpi_assignments a
JOIN kpi_definitions d ON d.id = a.kpi_definition_id
JOIN kpi_statuses s ON s.assignment_id = a.id
LEFT JOIN kpi_observations o ON o.id = s.observation_id;
```

### Why this View is Superior to Application-Side Joins:
1. **Single Round-Trip:** The NestJS API queries `SELECT * FROM v_kpi_dashboard WHERE organization_id = $1` in one round-trip rather than executing 4 nested Prisma relational includes.
2. **PostgreSQL Query Planner Optimization:** The planner leverages existing btree indexes (`idx_kpi_observation_period`, compound PKs) to join tables in kernel space.
3. **Encapsulated Business Logic:** Joins between definitions, assignments, statuses, and observations are maintained in SQL, preventing formula drift across different backend endpoints.

---

## 4. Key Design Patterns & Guarantees

1. **UUIDv4 Primary Keys Everywhere:** Generated by `gen_random_uuid()` from PostgreSQL `pgcrypto` extension, preventing sequential ID enumeration attacks.
2. **Explicit CHECK Constraints Over Hard-Coded Enums:** Status and state enums use PostgreSQL CHECK constraints (e.g. `CHECK (account_status IN ('INVITED', 'ACTIVE', 'SUSPENDED', 'LOCKED'))`). This provides strict type validation while allowing frictionless zero-downtime schema migrations without table rewrites.
3. **Multi-Column Tenant Uniqueness:** Tables enforce compound uniqueness combining tenant ID with natural business keys, ensuring complete data isolation in multi-tenant operations.
4. **Deterministic Calculation vs. Generative Advisory Separation:** KPI mathematical evaluation is 100% deterministic code. Generative LLMs interact purely via read-only advisory tables (`ai_insights`), completely preventing hallucinations in operational metrics.
