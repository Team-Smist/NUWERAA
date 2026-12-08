# NUWERAA Master Project Rules — v1.6

This is a compact, implementation-facing summary of the approved architecture and governance. The full source requirements remain under `02_APPROVED_REQUIREMENTS/BLUEPRINT_TEXT/` and original archives.

## 1. Functional backbone

Organization Structure → Access Control → Organization-Owned Data Sources → Raw Data Validation → Semantic Variable Mapping → Deterministic KPI Calculation → Role-Scoped Monitoring → Alert/Acknowledgement → Root Cause/Follow-Up → AI Explanation → Human Decision → Audit.

## 2. Identity domains and roles

### Customer application roles

- **Customer Super Admin:** organization-wide governance; creates/invites Admins; governs KPI definitions/formulas and source policies.
- **Admin:** assigned OrganizationUnit scopes (with child-scope inheritance); creates/invites Team Leaders and Members; manages authorized users, Teams, assignments, targets/thresholds, sources, transfers and reports. Admin cannot create another Admin.
- **Team Leader:** assigned Team; manages activities/performance; acknowledges, escalates and resolves authorized alerts; records root cause/follow-up; requests transfers. Cannot create users/Teams or edit KPI definitions/formulas/targets/thresholds.
- **Member:** own/authorized information; may acknowledge permitted alerts, view root cause/follow-up, add context/comments, submit evidence and view authorized improvement actions. Cannot self-register or choose role/scope/Team.

### Platform Control Layer roles

- **Platform Super Admin:** platform-wide governance, operator management, tenant lifecycle, plans/subscriptions, deletion approval and audit oversight.
- **Support Agent:** authorized support queue/cases, ticket triage/assignment/updates/closure; coordinates recovery cases but does not bypass Member 01 identity enforcement or access credentials.
- **Operations Agent:** authorized API/database/worker/scheduler health and incidents; allowlisted worker/scheduler retry/restart only. No default customer business-data/raw/evidence/credential access.

Customer `User` and platform `PlatformOperator` are separate identity domains with separate roles, invitations, MFA/recovery and sessions. Never merge them into one shared auth identity.

## 3. Authorization

Authorization = Role + Scope + Permission. Supported verbs: `VIEW`, `CREATE`, `UPDATE`, `DELETE`, `EXPORT`, `ASSIGN`, `APPROVE`, `ADMINISTER`. Enforce default deny on backend/API/query paths; frontend hiding is not security. Resolve tenant, organization, role, scopes and permission from trusted server-side identity. Never trust browser-supplied tenant IDs or role claims.

Customer scopes use `RoleAssignment` + `RoleAssignmentScope`; do not add a generic `ScopeAssignment`. Team Leader assignment and Member Team membership are separate historical records. All roles require MFA. Invitation tokens are single-use and expire after 24 hours; activation sets password and enrolls authenticator-app TOTP. Store only encrypted secrets/hashes; recovery codes are one-time and recovery is verified/audited.

## 4. Organization and tenant

Use Tenant → Organization (1:1; IDs remain distinct) → dynamic OrganizationUnit(parent/child) → Team. Never hard-code Branch/Division/Department. Admin scope may cover multiple OrganizationUnits with child-scope inheritance; deny unless authorized. MVP permits one active Team Leader team and one primary active Team per Member; preserve history.

Tenant lifecycle: `PENDING` → `PROVISIONING` → `ACTIVE` → `SUSPENDED` → `DEACTIVATED`; `DEACTIVATED` is terminal. Tenant lifecycle is separate from Organization lifecycle and Subscription status. Do not infer tenant state from billing fields.

For SUSPENDED tenants, previously authorized customer roles retain masked, read-only access only to permitted KPI values/statuses/targets/trends/history and non-sensitive data-quality summaries. Block mutations, exports, raw records, private evidence, uploads, credentials and AI requests across API/query/serializer/jobs/exports.

## 5. Data source and quality

Data sources are organization-owned; access is separately scoped. Lifecycle: `DRAFT` → `TESTING` → `ACTIVE`, plus `FAILED` and `DISABLED`. Only ACTIVE sources feed KPI processing. Activation requires connection success, required mappings, validation configuration, acceptable data quality and authorization; Admin requests activation and Super Admin reviews per the approved workflow.

Use profiling for completeness, validity/type, duplicates/uniqueness, freshness and range. A data-quality failure, missing input or stale input is not poor KPI performance.

## 6. Semantic mapping and deterministic KPI truth

Use Physical Field → Semantic Variable → KPI Formula. Formulas reference semantic variables, never vendor-specific physical column names. Support multi-source KPI inputs. Use a restricted DSL/parser: allowlisted arithmetic, parentheses and approved functions such as `SUM`, `AVG`, `MIN`, `MAX`, `COUNT`. Never use unrestricted `eval()`, `Function()`, imports or arbitrary code.

Keep separate `KPIDefinition`, `KPIAssignment`, `KPITarget`, `KPIObservation`, `KPIStatus` and `KPIBreach`. Each assignment needs an explicit effective-dated target; no implicit target inheritance. Statuses: `ON_TRACK` (Green), `WARNING` (Amber), `CRITICAL` (Red), `NO_DATA` (Gray), `STALE` (Gray). Missing required inputs → NO_DATA; outdated inputs → STALE; formula failures are processing errors, not poor performance. WARNING/CRITICAL do not automatically mean TARGET_MISSED. KPI truth is deterministic; AI never determines or changes it.

## 7. Alerts, root cause and follow-up

KPIBreach records detection; Alert manages workflow: `OPEN` → `ACKNOWLEDGED` → `RESOLVED`. No direct OPEN → RESOLVED transition. Member cannot resolve; Team Leader resolves within Team; Admin within authorized scope; Customer Super Admin organization-wide. Resolution requires reason and mandatory follow-up completed.

Escalation uses UTC elapsed time: notify Team Leader immediately; after 60 minutes without acknowledgement escalate to assigned Admin; after another four hours escalate to Super Admin. Mutations/transitions are audited. Root-cause categories may be deactivated but not hard-deleted if referenced.

## 8. Evidence, reports, notifications and AI

Member context/comments/evidence never change KPI truth. Evidence types: PDF, PNG, JPG, CSV, TXT; max 10 MB/file; private storage; malware scan required before access; replacements create new versions. Default retention is 12 months after case resolution, subject to policy.

Reports: PDF summaries and CSV tables; scope by role; synchronous up to 10,000 rows; larger exports asynchronous; export links expire after 15 minutes; audit exports. MVP notifications are in-app/email with up to three retries.

AI may summarize dashboards, explain KPIs, suggest possible causes as hypotheses and detect basic anomalies. Use approved configurable adapter, send minimum necessary context, never credentials or unnecessary raw/evidence. AI cannot bypass permissions, change KPI truth, approve transfers, alter formulas/targets or autonomously resolve alerts. Human decision remains mandatory.

## 9. Architecture and operations

React + Vite + TypeScript Customer Web and Control Console; NestJS modular-monolith REST API; PostgreSQL; one canonical Prisma schema and one ordered migration stream; background worker/scheduler; OpenMetadata integration; optional approved AI adapter; PayHere; private file storage and malware scanning. Do not introduce Kafka, Redis, a warehouse or multiple microservices without a concrete approved need. Use managed secrets, no sensitive logs, daily backups and 30-day backup retention; restore testing required.

Use wording “supports configurable controls relevant to regulatory requirements.” Never claim full GDPR/HIPAA compliance without verified evidence.

## 10. Implementation and status caveat

This document defines the approved project rules; it is not proof that every rule is implemented. The ZIP's `CURRENT_PROJECT_STATE.md`, implementation matrix, member work-pack issue states, open-gates document and release checklist are dated package snapshots, not daily-updated records.

For live implementation status, inspect the latest GitHub `main`, relevant Issues and PRs, and CI/test runs. Check whether the proposed `docs/project-control/` files actually exist before using them. See `06_SHARED_WORKFLOW/LIVE_STATUS_AUTOMATION_SPEC.md` for the status automation design specification; do not treat that specification as an implemented workflow.
