# NUWERAA — Blueprint 03: Team Leader

**Canonical Role Blueprint | Version 1.3 | Status: Technically validated for review — supervisor/team approval pending; implementation evidence not implied**

> **Purpose:** This document defines the NUWERAA Team Leader role in enough implementation detail to derive UI screens, backend APIs, database behavior, UML diagrams, tests, and requirements traceability. It is intended to be used as a standalone context document by another AI platform.
>
> **Alignment rule:** Use this blueprint together with `NUWERAA_01_Super_Admin_Blueprint_v1.3.md`, `NUWERAA_02_Admin_Blueprint_v1.3.md`, and the shared canonical project rules. Role responsibilities must remain consistent across all four role documents.
>
> **Canonical role name:** **Team Leader**. The role manages the operational work of assigned active Team, not organization-wide governance.

---

## 0. How to interpret this document

- **MUST** = mandatory project rule.
- **MUST NOT** = prohibited behavior.
- **SHOULD** = recommended unless an explicit project decision overrides it.
- **MVP** = included in the initial implementation baseline.
- **Later phase** = not part of MVP unless explicitly approved.
- IDs such as `TL-F-001`, `TL-UC-001`, `TL-UI-001`, and `TL-AC-001` are traceability identifiers. Keep them stable when creating tickets, tests, and UML diagrams.
- API paths are proposed logical contracts, not claims that those endpoints already exist in code.
- Follow the approved Version 1.2 decision log. Do not invent Team Leader authority; any genuine scope expansion requires versioned approval.

## 1. Shared project context

### 1.1 Product overview

NUWERAA is an AI-enabled unified multi-source KPI dashboard and monitoring platform. It connects organization-owned data sources, validates raw inputs, maps physical fields to semantic variables, calculates KPI results deterministically, provides role-scoped monitoring, manages alerts and follow-up, and supplies AI-assisted explanations for human review.

### 1.2 Core functional backbone

**Organization Structure → Access Control → Organization-Owned Data Sources → Raw Data Validation → Semantic Variable Mapping → Deterministic KPI Calculation → Role-Scoped Monitoring → Alert/Acknowledgement → Root Cause/Follow-Up → AI Explanation → Human Decision → Audit**

AI never determines KPI truth. Missing, invalid, or stale data must not silently become a negative performance result.

### 1.3 Canonical roles and scopes

| Role | Scope | Primary responsibility |
|---|---|---|
| Super Admin | Organization-wide | Organization governance, Admin management, global security/source policy, KPI definition/formula governance |
| Admin | Assigned organizational scope | Team and user lifecycle, scoped KPI assignments/targets, authorized source access, transfer decisions, reports |
| Team Leader | Assigned Team or explicitly assigned Teams | Team activities, team/Member performance monitoring, alert acknowledgement, escalation, root cause, follow-up, transfer requests |
| Member | Own or explicitly authorized information | View authorized information and participate in permitted alert acknowledgement, context, evidence, and follow-up |

A Team Leader's scope comes from explicit Team Leader assignments and active Team memberships. It must not be inferred from a client-provided Team ID or from an assumed fixed organizational hierarchy.

### 1.4 Authorization rule

**Effective authorization = Role + Scope + Permission.**

Permission verbs:

`VIEW`, `CREATE`, `UPDATE`, `DELETE`, `EXPORT`, `ASSIGN`, `APPROVE`, `ADMINISTER`.

The Team Leader can only act on resources associated with their one active assigned Team, and only with the relevant permission. Backend authorization is mandatory for every protected API request. Hiding a button in the UI is not security.

### 1.5 Non-negotiable Team Leader boundaries

A Team Leader MUST be able to, when authorized:
- monitor Team and Member performance using deterministic KPI results;
- create and manage Team activities;
- acknowledge alerts for the assigned Team;
- record a root-cause category and root-cause note;
- maintain follow-up status;
- escalate alerts according to policy;
- request a Member transfer;
- inspect authorized Team/Member history and data-quality context;
- use AI explanations as advisory support;
- review Member-provided comments/evidence and authorized improvement/follow-up details.

A Team Leader MUST NOT:
- create, invite, promote, or deactivate user accounts as an account-administration action;
- create, edit, rename, or deactivate Teams;
- assign a person a role or change a person's organization/scope;
- approve/reject a transfer request or directly transfer a Member;
- create/edit KPI definitions, formulas, semantic-variable definitions, targets, or thresholds;
- change organization-wide data-source connector settings or access policy;
- bypass Admin/Super Admin configuration or grant access to another Team;
- treat AI suggestions as verified root causes;
- overwrite deterministic KPI values/statuses;
- treat `NO_DATA` or `STALE` as poor business performance;
- delete historical KPI, alert, follow-up, membership, or audit records.

### 1.6 Architecture baseline

```text
Web UI (React + TypeScript)
          |
       REST API
          |
 Modular Monolith Backend
          |
  +-------+-------------------+
  |       |                   |
PostgreSQL  Worker/Scheduler   AI Insights module/service
              |
       Connectors / Validation
```

- Prefer a modular monolith for MVP.
- PostgreSQL is the primary operational database.
- A background worker/scheduler handles ingestion, quality checks, deterministic KPI calculation, alert generation, and timed escalation checks.
- Formula execution uses a restricted DSL/parser, never unrestricted `eval()`.
- Kafka, Redis, a data warehouse, Kubernetes, or multiple microservices are not mandatory without a demonstrated need.
- Proposed technologies are not evidence that the implementation already exists.

### 1.7 KPI model and canonical statuses

Keep these concepts separate:
- `KPIDefinition`: approved KPI meaning, formula, unit, aggregation, and required semantic variables.
- `KPIAssignment`: assignment of an approved KPI to a Team/Member/scope.
- `KPITarget`: target and warning/critical configuration with effective dates/versioning.
- `KPIObservation`: deterministic result for a period.
- `KPIStatus`: canonical status for an assignment/period, derived from observation/configuration and able to represent `NO_DATA` without a usable observation.
- `KPIBreach`: recorded breach-detection event; alert acknowledgement/resolution is modeled separately.

Canonical statuses:

| Status | Display | Meaning |
|---|---|---|
| `ON_TRACK` | Green | Valid available observation meets the configured on-track rule |
| `WARNING` | Amber | Valid available observation meets the configured warning condition |
| `CRITICAL` | Red | Valid available observation meets the configured critical condition |
| `NO_DATA` | Gray | A usable observation is unavailable |
| `STALE` | Gray | The observation or required input is outdated |

`WARNING` and `CRITICAL` are not automatically `TARGET_MISSED`. A Team Leader monitors and acts on results; the role does not change the formula, target, threshold, or authoritative status. Historical observations must retain the configuration version used to calculate them.

Formula invariant: KPI formulas reference `SemanticVariable` identifiers, not vendor-specific physical columns. One KPI may use semantic variables mapped from multiple organization-owned data sources. Formula execution uses a restricted DSL/parser; unrestricted `eval()` is prohibited.

### 1.8 Data source and quality context

Data sources are organization-owned. A Team Leader does not own connectors and cannot change organization-wide source configuration. A Team Leader may see authorized freshness and quality indicators needed to interpret Team performance.

Lifecycle: `DRAFT → TESTING → ACTIVE`, with `FAILED` and `DISABLED` as additional states. Only `ACTIVE` sources may feed KPI processing.

Activation requires successful connection, required mappings, valid validation configuration, acceptable quality checks, and authorized activation. Raw-data quality dimensions include completeness, type/validity, duplicate/uniqueness, freshness, and range. OpenMetadata is used for raw-data profiling/validation. A full enterprise catalog rollout is not a mandatory onboarding dependency.

The Team Leader may report or escalate a data-quality issue, but MUST NOT bypass validation or reinterpret a source failure as a business-performance failure.

### 1.9 Alert, root cause, and follow-up model

Alert lifecycle: `OPEN → ACKNOWLEDGED → RESOLVED`. Acknowledgement is not resolution, and direct `OPEN → RESOLVED` transitions are not allowed. Members cannot resolve alerts. Team Leaders may resolve within their active Team, Admins within assigned scope, and Super Admins organization-wide when explicitly authorized. Resolution requires a reason; any follow-up marked required must be complete first.

Minimum lifecycle fields include `created_at`, `acknowledged_by`, `acknowledged_at`, `resolved_by`, `resolved_at`, and `escalation_level`.

Team Leader responsibilities:
- acknowledge alerts in the active assigned Team where permission grants the action;
- resolve acknowledged alerts in that Team with UPDATE permission, a reason, and required follow-up complete;
- record root-cause category + root-cause note;
- maintain follow-up status;
- escalate when acknowledgement or follow-up rules require it;
- inspect Member context and evidence where authorized.

Version 1.2 explicitly permits a Team Leader to resolve alerts within the assigned active Team when the resolve permission is present. Resolution must follow `OPEN → ACKNOWLEDGED → RESOLVED`, include a reason, and satisfy any required follow-up condition.

The Version 1.2 organization-scoped root-cause categories are: Resource shortage, Process delay, Data issue, Quality failure, Skill gap, External dependency, and Other. Admin manages permitted categories. Team Leader selects an available category and records the operational note; the Team Leader does not govern the category library.

MVP remediation remains lightweight: root-cause note + follow-up status. A separate detailed `RemediationAction` entity is not mandatory.

### 1.10 Member participation

Where permitted, a Member may:
- acknowledge an authorized alert;
- view root-cause and follow-up details;
- add contextual comments;
- submit supporting evidence;
- view improvement actions or authorized follow-up.

Member input is contextual evidence only. It cannot directly alter KPI formulas, observations, statuses, targets, or breach truth.

### 1.11 AI boundary

Approved AI responsibilities:
- summarize dashboard/KPI patterns;
- explain an authorized KPI result;
- suggest possible causes as **hypotheses**, not verified facts;
- detect basic anomalies for human review.

AI MUST NOT:
- calculate or overwrite authoritative KPI values/statuses;
- edit KPI definitions, formulas, targets, or thresholds;
- acknowledge/resolve an alert on the Team Leader's behalf without an approved deterministic policy;
- approve transfers or grant permissions;
- present a speculative cause as established fact.

The UI must distinguish deterministic KPI results, AI suggestions, and human-recorded root-cause notes.

### 1.12 MVP reporting and regulatory wording

MVP includes role-scoped dashboards, basic reporting/export when explicitly permitted, alerts/acknowledgement, root-cause/follow-up, and basic AI explanations. Scheduled email reports, advanced report templates, benchmarking, forecasting overlays, and advanced cross-Team analytics are later-phase candidates unless separately approved.

Use the wording **“supports configurable controls relevant to regulatory requirements.”** Do not claim full GDPR/HIPAA compliance without evidence.

---


### 1.13 Approved decision baseline — Version 1.2

The following decisions were explicitly approved for NUWERAA Version 1.2 and are binding across all roles. `NUWERAA_00_Decision_Log_v1.2.md` is the authoritative shared decision record.

1. **Super Admin bootstrap:** one-time trusted deployment bootstrap command, disabled after successful creation; no public self-registration; operator-verified and audited recovery.
2. **Invitation and activation:** email invitation; single-use token expires after 24 hours; resend rate-limited; activation requires password setup and TOTP enrollment.
3. **MFA:** authenticator-app TOTP for all four roles; one-time recovery codes; verified/audited recovery; operator-assisted Super Admin recovery.
4. **Admin scope:** assigned OrganizationUnits plus descendants; overlapping scopes combine; absent explicit permission means deny.
5. **Team cardinality:** one active Team per Team Leader and one primary active Team per Member; preserve membership history.
6. **KPI rules:** restricted DSL with arithmetic, parentheses, and allowlisted `SUM`, `AVG`, `MIN`, `MAX`, `COUNT`; no arbitrary code/`eval()`. Explicit effective-dated/versioned target per assignment; no implicit inheritance. Unavailable input → `NO_DATA`; outdated input → `STALE`; formula errors are processing errors. Threshold unit/operator/direction/inclusivity must be explicit in versioned KPI configuration.
7. **Data sources:** organization-owned; access explicitly scoped. Super Admin controls connector-wide policy/secrets and final activation/deactivation. Admin may configure permitted mappings/validation, test, and request activation. Only `ACTIVE` sources feed KPI processing.
8. **Alerts:** `OPEN → ACKNOWLEDGED → RESOLVED`; Members may acknowledge permitted alerts but cannot resolve; Team Leader resolves within active Team; Admin within assigned scope; Super Admin organization-wide. Resolution reason required; required follow-up must be complete.
9. **Escalation:** assigned Team Leader immediately; Admin after 60 unacknowledged minutes; Super Admin after a further 4 hours. Elapsed-time schedule; UTC storage and organization-timezone display.
10. **Root cause:** default categories are Resource shortage, Process delay, Data issue, Quality failure, Skill gap, External dependency, Other. Organization-scoped; Admin adds/deactivates; in-use category cannot be hard-deleted; Team Leader may revise note/follow-up until resolution, with audit.
11. **Evidence:** PDF/PNG/JPG/CSV/TXT, max 10 MB; private storage; malware scanning and quarantine until pass; replacement creates a new version; default retention 12 months after case resolution, configurable by organization policy. Relevant records are visible to Member, assigned Team Leader, and authorized scoped Admin.
12. **Reports/exports:** PDF summary and CSV tabular export; role/scope-filtered and audited; synchronous up to 10,000 rows, asynchronous above; download link expires after 15 minutes.
13. **Notifications/AI:** in-app + email, up to three retries. Configurable approved AI provider/model adapter; minimize context, never send credentials/unnecessary raw/evidence content; record provider/model, prompt version and output metadata; do not persist raw AI request payload after processing. AI never changes KPI truth.
14. **Operations:** modular monolith + PostgreSQL + background worker/scheduler; daily backups retained 30 days; audit records retained one year by default; secret manager or deployment-managed environment secrets; TLS in transit, basic monitoring and restore testing; configurable data retention/deletion.
15. **Regulatory wording:** initial deployment context Sri Lanka, subject to legal review. Use “supports configurable controls relevant to regulatory requirements”; do not claim full compliance without evidence.

These 15 decision groups are **closed for Version 1.2**. Vendor names (email, AI, hosting, secret manager), initial connector catalogue, and numeric quality thresholds are deployment/source configuration choices, not unresolved role-policy decisions. A source cannot be activated until its required thresholds and validation configuration are set.


## 2. Team Leader role definition

### 2.1 Role purpose

The Team Leader is responsible for day-to-day performance monitoring and operational follow-up for the assigned active Team. The role uses approved KPI definitions and targets to understand performance, coordinates Team activities, acknowledges, escalates, and resolves alerts when authorized, documents root causes, maintains follow-up, and requests transfers when a Member's assignment needs to change.

The Team Leader is an operational role, not an account administrator, KPI governance role, or organization-wide data administrator.

In addition to monitoring the performance of the assigned Team and its authorized Members, the Team Leader shall be able to monitor their own KPI performance through a dedicated personal performance interface.

The Team Leader may view KPI definitions assigned directly to their user account, corresponding observations, effective-dated targets, statuses, historical trends, and relevant data-quality information.

Personal KPI monitoring shall remain read-only. The Team Leader shall not be permitted to create or modify KPI definitions, formulas, assignments, targets, thresholds, observations, or calculated statuses.
### 2.2 Scope resolution

The backend must derive the Team Leader's effective Team scope from trusted, active assignment records.

- A Team Leader can view only assigned active Team, their eligible Members, assigned KPI results, authorized alerts, activities, and related follow-up.
- Knowing another Team's ID must not grant access.
- A Team Leader cannot add themselves to a Team or change their own scope.
- If a Team Leader assignment ends, access to that Team's current operational data must be revoked according to policy. Historical actions remain auditable.
- If a Member transfers, the previous Team Leader may retain only historical records allowed by the approved data-access policy; current access must follow the new active assignment.
- Cross-Team comparison is prohibited unless the Team Leader is explicitly authorized for every included Team and the comparison feature is approved.

### 2.3 Team Leader operating principles

1. **Observe before acting:** inspect the deterministic KPI value, period, target version, status, and data-quality context.
2. **Separate data issues from performance issues:** missing/stale/invalid inputs are not proof of poor performance.
3. **Acknowledge and own the workflow:** acknowledge alerts promptly and record relevant operational context.
4. **Record, do not fabricate:** root-cause notes reflect human-reviewed information; AI suggestions remain hypotheses.
5. **Follow up:** maintain follow-up status and escalate when policy requires.
6. **Request, do not self-authorize:** request Member transfers; Admin decides.
7. **Do not alter KPI truth:** no formula/target/threshold editing or manual status override.
8. **Preserve evidence:** retain history and audit; do not delete or rewrite prior records.

---

## 3. Team Leader feature inventory

Feature IDs are stable. All listed features are limited to the assigned active Team and explicit permissions.

### 3.1 Authentication, MFA, profile, and session

| ID | Feature | Expected behavior |
|---|---|---|
| `TL-F-001` | Sign in | Authenticate an existing, enabled Team Leader account. |
| `TL-F-002` | Mandatory MFA | Require a second factor; no password-only bypass. |
| `TL-F-003` | Invitation activation | Activate only a valid, unexpired, unrevoked invitation created by an authorized Admin. |
| `TL-F-004` | Secure session lifecycle | Support expiry, logout, and session revocation. |
| `TL-F-005` | Profile management | Update permitted personal fields only. |
| `TL-F-006` | Password recovery | Use a secure recovery flow that does not disclose account existence. |
| `TL-F-007` | MFA recovery | Use a controlled, audited recovery process; do not silently disable MFA. |
| `TL-F-008` | Access-denied handling | Return safe errors without leaking other Teams or restricted resources. |
| `TL-F-009` | Active Team context | Display single active Team resolved by the backend. |
| `TL-F-010` | Security notifications | Show relevant account/session security events according to policy. |

### 3.2 Team Leader dashboard and performance monitoring

| ID | Feature | Expected behavior |
|---|---|---|
| `TL-F-011` | Team dashboard | Show authorized KPI, Member, activity, alert, and follow-up summaries for assigned active Team. |
| `TL-F-012` | Team KPI summary | Display approved KPIs, observation period, value, unit, target context, and canonical status. |
| `TL-F-013` | Member performance overview | Show Member-level KPI observations only where assigned and authorized. |
| `TL-F-014` | Status distribution | Summarize ON_TRACK, WARNING, CRITICAL, NO_DATA, and STALE distinctly. |
| `TL-F-015` | Alert queue | List alerts assigned to/visible within the Team scope, including lifecycle and age. |
| `TL-F-016` | Follow-up queue | Show open, overdue, or blocked follow-up records and next action where available. |
| `TL-F-017` | Activity overview | Show Team activities, owners, due dates, and statuses. |
| `TL-F-018` | Data freshness overview | Show last-updated timestamps and distinguish stale/unavailable inputs from performance status. |
| `TL-F-019` | Trend view | View KPI trends across permitted periods without changing the calculation. |
| `TL-F-020` | Filter and drill-down | Filter by authorized KPI, Member, status, activity, and period. |
| `TL-F-021` | KPI detail drill-down | Open a KPI observation with its period, unit, target/configuration version, source quality context, and calculation metadata where authorized. |
| `TL-F-022` | AI dashboard summary | Show advisory summary of Team patterns, with limitations clearly stated. |
| `TL-F-023` | Data issue indicator | Identify missing, invalid, or stale data that needs investigation rather than treating it as poor performance. |
| `TL-F-024` | Work queue | Prioritize unacknowledged alerts, escalations, follow-up tasks, and transfer requests/responses. |

### 3.3 Team activity management

| ID | Feature | Expected behavior |
|---|---|---|
| `TL-F-025` | View Team activities | View activities belonging to assigned active Team. |
| `TL-F-026` | Create Team activity | Create an operational activity within the assigned Team, with title, description, owner, due date, and status as supported. |
| `TL-F-027` | Update Team activity | Update permitted fields/status for an activity in scope. |
| `TL-F-028` | Assign activity owner | Assign an activity to an eligible Member in the same Team, subject to permission. |
| `TL-F-029` | Update activity progress | Record progress, blockers, and completion state. |
| `TL-F-030` | Add activity comments | Add operational notes/comments to an activity with actor and timestamp. |
| `TL-F-031` | View overdue activities | Identify activities past their due date and prioritize follow-up. |
| `TL-F-032` | Cancel activity | Cancel an activity where policy permits; preserve history and reason. |
| `TL-F-033` | Activity filters | Filter by owner, status, due date, and Team. |
| `TL-F-034` | Audit activity changes | Record sensitive activity changes and status transitions. |
| `TL-F-035` | Prevent cross-Team assignment | Reject assignment of an activity to a Member outside the Team Leader's authorized scope. |

Team activities are operational coordination records. They do not modify KPI definitions, formulas, targets, thresholds, or observations.

### 3.4 Member monitoring and context

| ID | Feature | Expected behavior |
|---|---|---|
| `TL-F-036` | View Team Member list | Show Members in the assigned Team with permitted profile and assignment information. |
| `TL-F-037` | View Member KPI detail | Inspect authorized observations/statuses and trends for a Member in scope. |
| `TL-F-038` | View Member activity assignment | See Team activities assigned to a Member. |
| `TL-F-039` | View authorized Member context | Read Member-submitted comments/context relevant to a KPI, alert, or follow-up. |
| `TL-F-040` | View submitted evidence | Access evidence attached to authorized alerts/follow-up, subject to file permissions and security checks. |
| `TL-F-041` | Add Team Leader context | Add a timestamped operational note to a permitted record without changing KPI truth. |
| `TL-F-042` | View improvement/follow-up details | Show authorized improvement actions or follow-up status. |
| `TL-F-043` | View membership history | View relevant Team assignment history where permitted; do not alter the history. |
| `TL-F-044` | Avoid unauthorized personnel actions | No account creation, invitation, role change, suspension, deactivation, or direct Team membership change. |

### 3.5 KPI monitoring and interpretation

| ID | Feature | Expected behavior |
|---|---|---|
| `TL-F-045` | View assigned KPI library | View only approved KPI definitions assigned/available to the Team. |
| `TL-F-046` | View KPI definition metadata | Read description, unit, aggregation, and formula metadata where permission allows; no editing. |
| `TL-F-047` | View KPI observations | View deterministic values for authorized Team/Member periods. |
| `TL-F-048` | View target context | See the applicable target/threshold values and effective version where authorized. |
| `TL-F-049` | View KPI status | Display only the status derived by the deterministic KPI engine. |
| `TL-F-050` | View breach history | View relevant `KPIBreach` events and timestamps. |
| `TL-F-051` | Compare permitted periods | Compare a Team/Member's results across time using consistent units and periods. |
| `TL-F-052` | View source/data-quality context | Inspect available validation/freshness context relevant to a KPI result. |
| `TL-F-053` | Request KPI explanation | Request an AI explanation for an authorized observation. |
| `TL-F-054` | View AI possible causes | Display suggestions as hypotheses separate from human-recorded root cause. |
| `TL-F-055` | Record human interpretation | Add operational context where authorized, without overriding KPI value/status. |
| `TL-F-056` | Prevent KPI configuration mutation | Reject all Team Leader attempts to create/edit definitions, formulas, targets, thresholds, semantic variables, or global KPI configuration. |
| `TL-F-057` | Prevent manual status override | No manual setting of ON_TRACK/WARNING/CRITICAL/NO_DATA/STALE. |
| `TL-F-058` | Distinguish missing/stale data | Show NO_DATA and STALE as availability/freshness states, not as poor performance. |

### 3.6 Alert acknowledgement and escalation

| ID | Feature | Expected behavior |
|---|---|---|
| `TL-F-059` | View Team alerts | View alerts associated with authorized Team KPI assignments/observations. |
| `TL-F-060` | View alert detail | Show alert reason/type, related observation, lifecycle state, timestamps, escalation level, and follow-up context. |
| `TL-F-061` | Acknowledge alert | Transition OPEN to ACKNOWLEDGED when authorized; record actor and timestamp. |
| `TL-F-062` | Prevent duplicate/conflicting acknowledgement | Handle concurrent acknowledgement safely and idempotently. |
| `TL-F-063` | Add acknowledgement note | Add a short operational note if the workflow supports it; do not replace root-cause record. |
| `TL-F-064` | Monitor acknowledgement deadline | Show time remaining/overdue state using configured timeout and correct time zone. |
| `TL-F-065` | Escalate alert | Escalate according to policy when the issue needs higher-level attention or acknowledgement timeout is exceeded. |
| `TL-F-066` | Record escalation reason | Record reason, actor, timestamp, destination, and escalation level as applicable. |
| `TL-F-067` | View escalation history | Display previous escalation events without deleting history. |
| `TL-F-068` | Notify Admin | Notify the appropriate Admin/authorized escalation destination according to policy. |
| `TL-F-069` | View resolution state | View alert resolution performed by an authorized actor/service. |
| `TL-F-070` | Resolve alert within Team | Permit resolve only for an acknowledged alert in the active Team, with `UPDATE` permission on the Alert, a required reason, and any required follow-up completed. |
| `TL-F-071` | Keep alert and KPI truth separate | Acknowledgement/escalation does not change KPI observation or status. |
| `TL-F-072` | Preserve alert audit trail | Retain lifecycle, acknowledgement, escalation, and follow-up history. |

### 3.7 Root-cause recording and follow-up

| ID | Feature | Expected behavior |
|---|---|---|
| `TL-F-073` | View root-cause categories | Select from the active category library configured by an authorized Admin. |
| `TL-F-074` | Record root-cause category | Record one approved category for an authorized alert/incident as the workflow permits. |
| `TL-F-075` | Record root-cause note | Capture concise, factual operational context, including unknowns where relevant. |
| `TL-F-076` | Edit root-cause record | Update a record only while policy permits; retain version/history and audit. |
| `TL-F-077` | Set follow-up status | Set/maintain supported follow-up status using the canonical statuses `NOT_STARTED`, `IN_PROGRESS`, `BLOCKED`, or `COMPLETED`. |
| `TL-F-078` | Record follow-up update | Add progress note, blocker, owner/context, and update timestamp where supported. |
| `TL-F-079` | Identify overdue follow-up | Highlight items past their configured due date or SLA. |
| `TL-F-080` | Escalate blocked follow-up | Escalate a blocked/overdue follow-up according to policy. |
| `TL-F-081` | Review Member context | Read Member comments/evidence associated with the alert or follow-up. |
| `TL-F-082` | Separate AI and human causes | Keep AI suggestions separate from the selected category and human-written note. |
| `TL-F-083` | Preserve follow-up history | Retain prior notes/statuses and record who changed them. |
| `TL-F-084` | Manage category library boundary | Cannot create, rename, or deactivate root-cause categories; request Admin changes instead. |
| `TL-F-085` | Keep remediation lightweight | Use root-cause note + follow-up status for MVP; no mandatory detailed remediation-plan entity. |

Canonical follow-up status values are `NOT_STARTED`, `IN_PROGRESS`, `BLOCKED`, and `COMPLETED`. A follow-up marked required for alert resolution must be `COMPLETED` before the alert can be resolved.

### 3.8 Member transfer request

| ID | Feature | Expected behavior |
|---|---|---|
| `TL-F-086` | Start transfer request | Submit a request to move a Member from the current Team to an eligible destination Team. |
| `TL-F-087` | Select destination | Choose only destinations visible/eligible under the approved transfer policy; do not bypass scope restrictions. |
| `TL-F-088` | Record transfer reason | Provide a required reason and optional context. |
| `TL-F-089` | Submit request | Create a pending request for Admin review; Team Leader cannot approve it. |
| `TL-F-090` | View request status | View pending/approved/rejected/cancelled status for requests the Team Leader is allowed to see. |
| `TL-F-091` | Cancel pending request | Cancel only if policy allows and no decision has been applied. |
| `TL-F-092` | View decision reason | View the Admin decision/reason where policy permits. |
| `TL-F-093` | Prevent direct transfer | Team Leader cannot change the Member's active Team membership directly. |
| `TL-F-094` | Prevent self-approval | Team Leader cannot approve/reject their own or another Team Leader's transfer request. |
| `TL-F-095` | Notify affected parties | Show relevant status notifications without exposing destination data outside authorization. |
| `TL-F-096` | Preserve transfer history | Transfer request records remain auditable after decision/cancellation. |

### 3.9 Notifications, reporting, and audit

| ID | Feature | Expected behavior |
|---|---|---|
| `TL-F-097` | In-app notifications | Show relevant alerts, escalations, follow-up reminders, activity changes, transfer decisions, and security events. |
| `TL-F-098` | Notification preferences | Allow supported personal preferences but not suppression of mandatory security events. |
| `TL-F-099` | View basic Team report | View a basic report for assigned active Team and permitted periods. |
| `TL-F-100` | Export when authorized | Export only when EXPORT permission is explicitly granted; otherwise view-only. |
| `TL-F-101` | Report scope filtering | Enforce Team scope and field masking at API/query layer. |
| `TL-F-102` | View permitted audit history | View relevant operational history if the role is granted access; no unrestricted audit administration. |
| `TL-F-103` | Audit Team Leader actions | Audit acknowledgements, escalations, root-cause/follow-up changes, activity mutations, transfer requests, and exports. |
| `TL-F-104` | View action history | Inspect who did what and when for authorized Team records. |
| `TL-F-105` | Prevent audit tampering | Cannot edit/delete historical audit entries. |
| `TL-F-106` | Show AI limitations | Keep AI explanation advisory and display deterministic values separately. |

### 3.10 Explicitly prohibited Team Leader capabilities

| ID | Prohibited capability | Required enforcement |
|---|---|---|
| `TL-F-107` | Create/invite users | No UI action and backend denial |
| `TL-F-108` | Create/edit/deactivate Teams | No UI action and backend denial |
| `TL-F-109` | Change roles/scopes/permissions | Backend denial |
| `TL-F-110` | Create/edit KPI definitions/formulas | Backend denial |
| `TL-F-111` | Create/edit targets/thresholds | Backend denial |
| `TL-F-112` | Directly transfer Member | Backend denial; request-only workflow |
| `TL-F-113` | Approve/reject transfer | Backend denial |
| `TL-F-114` | Change data-source lifecycle/configuration | Backend denial; source lifecycle/configuration is not a Team Leader capability |
| `TL-F-115` | Access another Team's data | Backend scope denial |
| `TL-F-116` | Override KPI status or observation | Backend denial |
| `TL-F-117` | Resolve alert outside scope or without preconditions | Backend denial; resolve is allowed only within the active Team when permission, reason, and required follow-up conditions pass |
| `TL-F-118` | Delete historical/audit records | Backend denial |
| `TL-F-119` | Use AI to mutate KPI truth | AI endpoint and data layer must prevent it |



---

### 3.11 Personal KPI monitoring (approved v1.3 extension)

| ID | Feature | Expected behavior |
|---|---|---|
| `TL-F-120` | View My Performance Dashboard | Display KPI information directly assigned to the authenticated Team Leader. |
| `TL-F-121` | View My KPI Assignments | List active and authorized historical KPI assignments belonging to the Team Leader. |
| `TL-F-122` | View My KPI Details | Display observed value, unit, reporting period, applicable target/configuration version, status, and data-quality context. |
| `TL-F-123` | View My KPI Trends | Display historical observations and trends for the Team Leader's own KPI assignments. |
| `TL-F-124` | Request AI Explanation for My KPI | Request an advisory explanation of an authorized personal KPI result without changing KPI truth. |
| `TL-F-125` | Enforce Personal KPI Read Authorization | Prevent access to another user's personal KPI assignments through client-side identifier manipulation or unauthorized requests. |

**Scope boundary:** Personal KPIs = assignments whose `assignee_user_id` equals authenticated Team Leader principal, subject to role/scope/VIEW; **not** the Team KPI aggregate. No automatic roll-up, no TL mutation of formulas, targets, assignments, observations or status. User-authorized change `NUW-D-017`, recorded in the v1.3 addendum.

## 4. Team Leader UI blueprint

### 4.1 Suggested navigation

1. My Team Workspace
2. My Performance
3. Team Performance
4. Members
5. Team Activities
6. Alerts
7. Root Cause & Follow-up
8. Transfer Requests
9. Reports (if authorized)
10. Notifications
11. Profile & Security

Do not display Admin/Super Admin configuration navigation. The absence of a menu item does not replace backend authorization.

### 4.2 Required pages and IDs

| Page ID | Page | Required content/actions |
|---|---|---|
| `TL-UI-001` | Sign in/MFA | Sign-in, mandatory MFA, safe recovery entry points |
| `TL-UI-002` | Team Leader dashboard | Assigned Team KPI summary, alert queue, activity/follow-up queue, freshness context |
| `TL-UI-003` | Team performance | KPI status distribution, trends, filters, permitted comparisons |
| `TL-UI-004` | KPI detail | Value, unit, period, target version, status, data quality, observation metadata |
| `TL-UI-005` | Member directory | Assigned Team Members, permitted profile/assignment data |
| `TL-UI-006` | Member performance | Authorized KPI trends, alert/follow-up context, Member comments/evidence |
| `TL-UI-007` | Activity list | Team activities, owner, status, due date, blockers |
| `TL-UI-008` | Create/edit activity | Title, description, owner, due date, status, confirmation |
| `TL-UI-009` | Activity detail | Progress notes, comments, history, completion/cancellation actions |
| `TL-UI-010` | Alert inbox | OPEN/ACKNOWLEDGED/RESOLVED state, age, escalation, acknowledge/resolve actions when authorized, due/overdue status |
| `TL-UI-011` | Alert detail | Related KPI observation, acknowledgement, escalation, root cause, follow-up |
| `TL-UI-012` | Root-cause form | Approved category selector, root-cause note, save/update history |
| `TL-UI-013` | Follow-up detail | Status, progress note, blocker, due/overdue state, escalation action |
| `TL-UI-014` | Transfer request form | Member, eligible destination, reason, confirmation |
| `TL-UI-015` | Transfer request list/detail | Request status, decision reason, cancellation if allowed |
| `TL-UI-016` | AI explanation panel | Advisory explanation, possible causes, relevant evidence/limitations |
| `TL-UI-017` | Basic report | Team/period filters, preview; export only if authorized |
| `TL-UI-018` | Notifications | Alerts, escalations, follow-up reminders, transfer decisions |
| `TL-UI-019` | Profile/security | Permitted profile fields, session controls, MFA status |
| `TL-UI-020` | Access denied | Safe error without revealing other Team data |
| `TL-UI-021` | My Performance | Personal KPI summary, own KPI assignments, observations, current status, applicable targets, historical trends, data-quality indicators, and authorized AI explanations. |

The My Performance page shall show only KPIs assigned directly to the authenticated Team Leader, not every KPI belonging to the assigned Team.

Existing KPI detail components may be reused for personal KPI drill-downs, provided the requested observation belongs to an authorized assignment.


### 4.3 UI state and validation requirements

- Include loading, empty, success, validation error, permission denied, server error, stale data, and unavailable data states.
- `NO_DATA` and `STALE` must not be styled or described as poor business performance.
- Display the observation period, unit, applicable target/version, and last-updated timestamp wherever necessary to interpret a KPI.
- Never provide editable target/threshold/formula controls to Team Leaders.
- Root-cause form must separate selected category, human note, AI suggestion, and Member-provided context.
- Acknowledge and escalate controls must show lifecycle changes and relevant confirmation.
- Transfer UI submits a request; it must not update the active Team membership directly.
- Activity ownership selector must be limited to eligible Members of the assigned Team.
- Evidence links must be access-controlled and must not expose private file URLs to unauthorized users.
- AI explanations must be visually distinct from authoritative KPI values and statuses.
- Any stale authorization cache must be refreshed when Team assignment changes or is revoked.

---

## 5. Team Leader use-case inventory

### 5.1 Actors

- **Team Leader** — primary actor.
- **Admin** — receives escalation/transfer requests and handles authorized transfer decisions or configuration requests.
- **Member** — receives activities, contributes context/evidence, and may acknowledge authorized alerts.
- **Background Worker/Scheduler** — calculates KPIs, generates alerts, checks acknowledgement timeouts, and triggers escalations.
- **AI Insights Service** — generates advisory summaries/explanations.
- **Notification Service** — delivers authorized alerts and workflow notifications.

### 5.2 Use cases

| ID | Use case | Primary actor | Preconditions/outcome |
|---|---|---|---|
| `TL-UC-001` | Sign in with MFA | Team Leader | Enabled account; mandatory MFA succeeds |
| `TL-UC-002` | View Team dashboard | Team Leader | Only assigned Team data is returned |
| `TL-UC-003` | Monitor Team KPI performance | Team Leader | Approved definitions and deterministic observations are available |
| `TL-UC-004` | View Member performance | Team Leader | Member belongs to assigned Team and access is permitted |
| `TL-UC-005` | Create/manage Team activity | Team Leader | Team activity permission and scope check pass |
| `TL-UC-006` | Assign activity to Member | Team Leader | Member is eligible and in the same authorized Team |
| `TL-UC-007` | Acknowledge alert | Team Leader | Alert is in scope and acknowledgement is permitted |
| `TL-UC-008` | Escalate alert | Team Leader | Escalation policy allows the action |
| `TL-UC-009` | Record root cause | Team Leader | Approved category and authorized alert/incident |
| `TL-UC-010` | Maintain follow-up | Team Leader | Follow-up record is in scope |
| `TL-UC-011` | View Member context/evidence | Team Leader | Resource is authorized and file policy passes |
| `TL-UC-012` | Request Member transfer | Team Leader | Eligible Member and permitted destination; request awaits Admin decision |
| `TL-UC-013` | View transfer decision | Team Leader | Request is visible to the requester |
| `TL-UC-014` | Request AI explanation | Team Leader | Authorized KPI observation; response is advisory |
| `TL-UC-015` | View basic Team report | Team Leader | Scope filtering applied |
| `TL-UC-016` | Export report | Team Leader | Explicit EXPORT permission is present |
| `TL-UC-017` | View notifications | Team Leader | Recipient is authorized |
| `TL-UC-018` | View action history | Team Leader | Audit/history permission allows access |
| `TL-UC-019` | Run KPI calculation | Background Worker | Not a Team Leader action; worker uses approved engine/configuration |
| `TL-UC-020` | Check acknowledgement timeout | Background Worker | Scheduled policy check creates/escalates notification as configured |
| `TL-UC-021` | Generate AI explanation | AI Insights Service | Receives minimized authorized context and cannot mutate KPI truth |
| `TL-UC-022` | Resolve alert | Team Leader | Acknowledged alert is in the active Team; UPDATE permission, reason, and required follow-up checks pass |
| `TL-UC-023` | View My KPI Performance | Team Leader | Authenticated with MFA and VIEW permission; show own authorized individual assignments/observations/targets/status/trends **or a valid empty state when none are assigned**. Read-only. |


**Use-case optional actions:** From `TL-UC-023` the Team Leader may select personal KPI detail/history and optionally `TL-F-124` AI explanation. All are separately owner-authorized. Lack of a personal assignment is **not** a failed precondition; no fabricated observation is generated.

### 5.3 Common preconditions

- Team Leader account is enabled and mandatory MFA has been completed.
- Session is valid.
- Team Leader's active Team assignment is resolved server-side.
- Target resource belongs to an assigned Team and is in a valid lifecycle state.
- Required permission is present.
- For KPI views, the observation and applicable target/configuration versions are available.
- For alert actions, the alert lifecycle permits the requested transition.
- For transfer requests, the Member and destination satisfy transfer policy.

### 5.4 Common postconditions

- Mutations are persisted transactionally where needed.
- Sensitive actions are audited.
- KPI observations/statuses remain unchanged by comments, acknowledgement, escalation, follow-up, and AI explanations.
- Transfer requests remain pending until an authorized Admin decision.
- Historical alert, root-cause, activity, and membership records are preserved.
- Cross-Team data is not returned by list, detail, export, or AI endpoints.

---

## 6. Detailed workflows

**Personal KPI read path (NUW-D-017):** Team Leader opens `TL-UI-021 My Performance` → backend derives own identity from verified session → checks VIEW, individual assignee ownership and effective dates → returns personal KPI assignments and deterministic observation/status/explicit target versions → supports period/history or advisory AI explanation as authorized. If zero assignments, show empty state. No personal KPI roll-up into Team KPI metrics.

**Temporary Admin coverage notification routing (NUW-D-016):** Team Leader never receives temporary Admin powers. Background scheduler continues 60-minute and additional 4-hour UTC-based unacknowledged escalation; eligible covering Admin may be recipient for covered Team/units if grant is active. A revoked/expired coverage never changes Team Leader's team or ability to escalate.

### 6.1 Monitor a KPI and interpret its status

1. Team Leader opens the dashboard or Team Performance page.
2. Backend resolves the Team Leader's active Team assignment and filters KPI assignments by scope.
3. UI shows KPI name, observation period, value, unit, status, target/configuration version, and last-updated/data-quality context.
4. Team Leader opens a KPI detail if more context is needed.
5. Backend returns only the authorized observation and related safe metadata.
6. If status is `NO_DATA` or `STALE`, the UI indicates unavailable/outdated input and directs the Team Leader toward a data issue workflow rather than labeling it poor performance.
7. If status is `WARNING` or `CRITICAL`, the Team Leader reviews the deterministic result and relevant alert.
8. Team Leader may add permitted operational context or request an AI explanation.
9. AI output is displayed as advisory hypotheses; no KPI fields are changed.
10. The view/drill-down is logged where the audit/access policy requires it.

### 6.2 Create and manage a Team activity

1. Team Leader opens Team Activities and selects Create Activity.
2. Backend validates Team Leader scope and CREATE permission for Team activities.
3. Team Leader enters title, description, eligible Member owner, due date, and initial status.
4. Backend validates the owner belongs to an assigned Team and validates dates/required fields.
5. Activity is created with actor, timestamp, Team ID, and status history.
6. Team Leader can update progress, add comments, record blockers, or cancel/complete the activity as permitted.
7. Updates are audited and relevant Members are notified according to policy.
8. Activity changes do not alter KPI definitions, formulas, targets, observations, or statuses.

### 6.3 Acknowledge an alert

1. Team Leader opens the alert inbox and selects an OPEN alert within the one active assigned Team.
2. Backend validates Team scope, permission, and current lifecycle state.
3. UI shows the related KPI observation, alert age, acknowledgement deadline, and safe data-quality context.
4. Team Leader selects Acknowledge and optionally enters a short note if the workflow supports it.
5. Backend performs a concurrency-safe transition from OPEN to ACKNOWLEDGED.
6. `acknowledged_by` and `acknowledged_at` are recorded, along with audit history.
7. If the alert was already acknowledged/resolved by another authorized actor, return the current state rather than creating duplicate transitions.
8. The acknowledgement does not resolve the alert or change KPI truth.
9. If action is still needed, Team Leader records root cause/follow-up and/or escalates.

### 6.4 Escalate an alert

1. Team Leader opens an alert and reviews its lifecycle, urgency, and existing escalation history.
2. Backend confirms the alert is in scope and the Team Leader has escalation permission.
3. Team Leader selects Escalate and supplies a reason/context.
4. Backend checks escalation policy, current escalation level, duplicate escalation conditions, and recipient authorization.
5. Backend records escalation event, actor, timestamp, reason, and next level/destination.
6. Notification is sent to the configured Admin/authorized recipient.
7. The UI displays the new escalation level and history.
8. Escalation does not change KPI value/status and does not automatically resolve the alert.

#### Resolve an alert

1. Team Leader selects an `ACKNOWLEDGED` alert belonging to the one active assigned Team.
2. Backend verifies `UPDATE` permission on the Alert, active Team scope, and current lifecycle state.
3. Team Leader supplies a resolution reason.
4. Backend checks whether follow-up is marked required; if so, its status must be `COMPLETED`.
5. Backend performs the transition to `RESOLVED`, records `resolved_by`/`resolved_at`, writes an audit event, and notifies authorized recipients.
6. Attempts from another Team, invalid state, missing reason, missing permission, or incomplete required follow-up are rejected without mutating the alert or KPI truth.

### 6.5 Record root cause and maintain follow-up

1. Team Leader opens the alert/follow-up record.
2. Backend validates Team scope and update permission.
3. Team Leader selects an active root-cause category provided by Admin configuration.
4. Team Leader writes a factual note, distinguishing confirmed observations from assumptions or unknowns.
5. Team Leader reviews Member context/evidence and AI suggestions, if available.
6. AI suggestions remain separate and are not automatically copied as verified causes.
7. Team Leader saves the record and selects/updates the supported follow-up status.
8. Backend stores actor, timestamps, status version, and audit event.
9. Team Leader adds progress notes and identifies blockers/overdue follow-up.
10. If the follow-up is blocked, overdue, or needs higher authority, Team Leader escalates according to policy.
11. The alert remains in its current lifecycle state unless an authorized alert action changes it.

### 6.6 Request a Member transfer

1. Team Leader opens the Member detail for a Member in the assigned Team.
2. Team Leader selects Request Transfer.
3. UI lists only destinations permitted by the approved transfer policy.
4. Team Leader selects destination and records a reason/context.
5. Backend validates requester scope, Member's active membership, destination eligibility, and duplicate pending requests.
6. Backend creates a pending `TransferRequest`; it does not update active membership.
7. The request is routed to the authorized Admin for review.
8. Team Leader sees pending status and may cancel only if policy permits and no decision has been applied.
9. Admin approves/rejects the request and records the decision.
10. Team Leader receives the decision/status if authorized; only the Admin's approved transfer workflow changes membership.
11. Request and decision history are preserved and audited.

### 6.7 Review Member context and evidence

1. Team Leader opens an authorized alert, KPI context, or follow-up record.
2. Backend checks the Member's relationship to the assigned Team and the context/evidence permission.
3. UI lists permitted comments/evidence metadata.
4. Team Leader opens an item; backend verifies access to the specific file/resource.
5. Accepted types are PDF/PNG/JPG/CSV/TXT, maximum 10 MB per file. Private storage and malware scanning are mandatory; quarantine files until scanning passes. Replacement creates a new version. Default retention is 12 months after case resolution, subject to organization policy.
6. Team Leader may add a factual response or operational note where permitted.
7. Member context and evidence do not directly change KPI values/statuses or automatically establish root cause.
8. Access and sensitive file operations are audited according to policy.

### 6.8 Request an AI explanation

1. Team Leader selects Explain KPI for an authorized observation.
2. Backend validates scope and sends only the minimum necessary observation, target/configuration version, relevant quality metadata, and approved context to the AI module.
3. AI returns a summary, explanation, and possible causes with limitations/uncertainty represented where feasible.
4. Backend validates output shape and prevents it from being used as a KPI update command.
5. UI labels the response as AI-generated advisory content and keeps the deterministic observation/status visible.
6. Team Leader may record a separate human note or follow-up action.
7. AI output is not automatically saved as a human root-cause record and does not change alert lifecycle or KPI truth.

### 6.9 Handle NO_DATA or STALE input

1. Team Leader opens a KPI with `NO_DATA` or `STALE`.
2. UI shows the missing/outdated observation and relevant last-successful-ingestion/quality metadata if authorized.
3. Team Leader does not treat the status as proof of poor Member performance.
4. Team Leader records context or raises/escalates a data issue through the available operational workflow.
5. Authorized data administrators investigate the source, mapping, or validation configuration.
6. The worker resumes calculation only from ACTIVE sources with valid required inputs.
7. A new valid observation is calculated deterministically; the Team Leader cannot manually override the status.

---

## 7. Backend/API contract baseline

### 7.1 API conventions

- REST-style logical endpoints under `/api/v1`.
- Mandatory MFA for Team Leader accounts.
- Every protected endpoint enforces role + Team scope + permission server-side.
- Team scope is derived from trusted assignment records; do not trust `teamId`, `memberId`, or `organizationUnitId` sent by the browser without validation.
- List filters are intersected with the Team Leader's effective scope.
- Use transactions for activity changes that affect multiple records and for lifecycle transitions.
- Use idempotency/concurrency controls for alert acknowledgement, escalation, and transfer requests.
- Mask sensitive fields before UI rendering, export, and AI context construction.
- Do not expose raw credentials, invitation tokens, MFA recovery secrets, private evidence URLs, or stack traces.
- Sensitive mutations create audit events.
- Endpoints below are proposed logical contracts and may be adapted without weakening behavior.

### 7.2 Authentication, profile, dashboard

| Method | Logical endpoint | Purpose / authorization |
|---|---|---|
| `POST` | `/api/v1/auth/login` | Begin sign-in; MFA remains required |
| `POST` | `/api/v1/auth/mfa/verify` | Complete mandatory MFA |
| `POST` | `/api/v1/auth/logout` | End/revoke session |
| `GET` | `/api/v1/me` | Return current identity and safe profile/Team scope summary |
| `PATCH` | `/api/v1/me/profile` | Update permitted personal fields only |
| `POST` | `/api/v1/auth/password-recovery` | Start safe recovery process |
| `POST` | `/api/v1/auth/mfa/recovery` | Controlled MFA recovery |
| `GET` | `/api/v1/team-leader/dashboard` | Team-scoped dashboard |
| `GET` | `/api/v1/team-leader/work-queue` | Scoped alerts, overdue follow-up, activities, and transfer status |

### 7.3 Team and Member monitoring

| Method | Logical endpoint | Purpose / authorization |
|---|---|---|
| `GET` | `/api/v1/team-leader/teams` | List assigned active Team |
| `GET` | `/api/v1/team-leader/teams/{teamId}` | Team detail after scope check |
| `GET` | `/api/v1/team-leader/teams/{teamId}/members` | List eligible Members in Team |
| `GET` | `/api/v1/team-leader/members/{memberId}` | Member detail if assigned/in scope |
| `GET` | `/api/v1/team-leader/kpi-observations` | Query authorized observations |
| `GET` | `/api/v1/team-leader/kpi-observations/{observationId}` | View observation and safe calculation/quality context |
| `GET` | `/api/v1/team-leader/kpi-breaches` | List relevant breaches |
| `GET` | `/api/v1/team-leader/data-quality-context` | View safe quality/freshness indicators relevant to Team KPIs |


Personal KPI endpoints MUST derive the Team Leader's identity from the authenticated session. The backend MUST enforce Role + Scope + Permission and verify that the requested KPIAssignment belongs to the authenticated Team Leader. Client-supplied identifiers MUST NOT override these checks.


No Team Leader endpoint may create or update KPI definitions, formulas, targets, thresholds, or semantic-variable definitions.

**v1.3 self-owned personal KPI endpoint contract:**

| Method | Endpoint | Required authorization |
|---|---|---|
| `GET` | `/api/v1/team-leader/me/kpis` | Authenticated Team Leader VIEW; filter exact `assignee_user_id` and effective-date policy, return empty list if none. |
| `GET` | `/api/v1/team-leader/me/kpis/{assignmentId}` | Server-side ownership + org/effective-date checks, immutable deterministic status and explicit target version. |
| `GET` | `/api/v1/team-leader/me/kpis/{assignmentId}/history` | Historical own assignment observation/targets only, preserve ended assignment rules. |
| `POST` | `/api/v1/team-leader/ai/kpi-explanations` | Accept authorized own or assigned-Team observation only; minimize context, advisory output, no mutation. |

These logical endpoints must not be duplicated by conflicting older routes; do not accept a client-controlled `userId` to widen own view.

### 7.4 Team activities

| Method | Logical endpoint | Purpose / authorization |
|---|---|---|
| `GET` | `/api/v1/team-leader/activities` | List activities in assigned active Team |
| `POST` | `/api/v1/team-leader/activities` | Create activity in scope |
| `GET` | `/api/v1/team-leader/activities/{activityId}` | View activity detail after scope check |
| `PATCH` | `/api/v1/team-leader/activities/{activityId}` | Update permitted activity fields |
| `POST` | `/api/v1/team-leader/activities/{activityId}/comments` | Add comment/progress note |
| `POST` | `/api/v1/team-leader/activities/{activityId}/cancel` | Cancel if policy allows; retain history |
| `POST` | `/api/v1/team-leader/activities/{activityId}/complete` | Mark complete if lifecycle permits |

### 7.5 Alerts, escalation, root cause, follow-up

| Method | Logical endpoint | Purpose / authorization |
|---|---|---|
| `GET` | `/api/v1/team-leader/alerts` | List alerts in assigned Team scope |
| `GET` | `/api/v1/team-leader/alerts/{alertId}` | View alert detail |
| `POST` | `/api/v1/team-leader/alerts/{alertId}/acknowledge` | Acknowledge when permitted |
| `POST` | `/api/v1/team-leader/alerts/{alertId}/escalations` | Create an escalation event |
| `GET` | `/api/v1/team-leader/alerts/{alertId}/escalations` | View escalation history |
| `GET` | `/api/v1/team-leader/root-cause-categories` | List active categories configured by Admin |
| `GET` | `/api/v1/team-leader/alerts/{alertId}/root-cause` | View current root-cause record |
| `PUT` | `/api/v1/team-leader/alerts/{alertId}/root-cause` | Create/update authorized human root-cause record |
| `GET` | `/api/v1/team-leader/alerts/{alertId}/follow-up` | View follow-up status/history |
| `PUT` | `/api/v1/team-leader/alerts/{alertId}/follow-up` | Update follow-up status/note |
| `POST` | `/api/v1/team-leader/alerts/{alertId}/follow-up/escalate` | Escalate blocked/overdue follow-up |
| `POST` | `/api/v1/team-leader/alerts/{alertId}/resolve` | Resolve an acknowledged alert within the active Team when `UPDATE`/resolve permission is present; reason and required follow-up checks apply |

The backend must validate alert lifecycle transitions and record actor/timestamps. An acknowledgement must not implicitly resolve an alert. Resolution requires an explicit resolve action, a reason, and completion of any follow-up marked required.

### 7.6 Member context and evidence

| Method | Logical endpoint | Purpose / authorization |
|---|---|---|
| `GET` | `/api/v1/team-leader/members/{memberId}/context` | View permitted Member context |
| `GET` | `/api/v1/team-leader/alerts/{alertId}/evidence` | List evidence metadata the Team Leader may access |
| `GET` | `/api/v1/team-leader/evidence/{evidenceId}` | Access specific evidence after authorization |
| `POST` | `/api/v1/team-leader/alerts/{alertId}/comments` | Add a permitted Team Leader context note |

File delivery must use authenticated access or short-lived authorized links, not public permanent URLs.

### 7.7 Transfer requests

| Method | Logical endpoint | Purpose / authorization |
|---|---|---|
| `GET` | `/api/v1/team-leader/transfer-requests` | List requests visible to requester/in-scope Team |
| `POST` | `/api/v1/team-leader/transfer-requests` | Create request; no membership mutation |
| `GET` | `/api/v1/team-leader/transfer-requests/{requestId}` | View request and permitted decision status |
| `POST` | `/api/v1/team-leader/transfer-requests/{requestId}/cancel` | Cancel pending request if policy permits |

No Team Leader route may approve/reject a transfer or directly update active membership.

### 7.8 AI, reports, notifications, audit

| Method | Logical endpoint | Purpose / authorization |
|---|---|---|
| `POST` | `/api/v1/team-leader/ai/kpi-explanations` | Generate advisory explanation for authorized observation |
| `GET` | `/api/v1/team-leader/reports` | View basic Team report data |
| `POST` | `/api/v1/team-leader/exports` | Export only if EXPORT permission is explicitly granted |
| `GET` | `/api/v1/team-leader/notifications` | List authorized notifications |
| `POST` | `/api/v1/team-leader/notifications/{notificationId}/read` | Mark own notification as read |
| `GET` | `/api/v1/team-leader/audit-events` | View relevant operational history if explicitly authorized |

### 7.9 Standard error conditions

- `401 Unauthorized`: missing/invalid authentication or invalid session.
- `403 Forbidden`: role, scope, permission, MFA/session state, or policy denies the operation.
- `404 Not Found`: use consistently to avoid leaking resources outside Team scope where appropriate.
- `409 Conflict`: already-acknowledged alert, duplicate pending transfer, concurrent update, or invalid lifecycle transition.
- `422 Unprocessable Entity`: invalid activity, root-cause, follow-up, transfer, or escalation input.
- `429 Too Many Requests`: rate-limited authentication, evidence, export, or AI requests.
- `500 Internal Server Error`: generic safe response; detailed diagnostics remain in protected logs.

---

## 8. Logical data model and integrity requirements

This is a logical mapping, not a final physical schema. Shared domain entities must be reused across role blueprints.

### 8.1 Team Leader-relevant entities

| Entity | Important fields/relationships | Team Leader rule |
|---|---|---|
| `User` | `id`, profile, status, auth fields | No account-administration authority |
| `RoleAssignment` | `user_id`, role, effective dates | Team Leader cannot alter roles |
| `TeamLeaderAssignment` | `team_id`, `team_leader_id`, start/end, status | Trusted source of Team scope; only one active assignment per Team Leader |
| `Team` | `id`, `organization_unit_id`, name, status | Read/operate within assigned Team; cannot create/edit Team |
| `TeamMembership` | `team_id`, `member_id`, start/end, status | Read eligible Members; one primary active Team per Member; cannot directly change membership |
| `TeamActivity` | Team, creator, owner, due date, status | Team Leader can manage within scope |
| `ActivityComment` | activity, actor, body, created_at | Append/update per activity policy; audit changes |
| `KPIDefinition` | formula/version, unit, aggregation, status | Read-only |
| `KPIAssignment` | KPI definition, eligible assignee (including an individual Team Leader), assignment scope, effective dates | Read-only; Team Leader may view their own directly assigned personal KPIs and authorized Team KPI assignments. |
| `KPITarget` | KPI assignment, explicit effective-dated target, thresholds, configuration version | Read-only; Team Leader may view the applicable target and version for their own KPI assignments but cannot modify them. |
| `KPIObservation` | assignment, period, value, calculated_at | Deterministic result; never manually edited by Team Leader |
| `KPIStatus` | assignment, period, optional observation, canonical status, config version | Derived only; supports `NO_DATA` without a usable observation |
| `KPIBreach` | observation, type, detected_at, config version | View relevant immutable detection events; alert resolution is separate |
| `DataSource` | organization owner, lifecycle state | No ownership/connector administration |
| `DataQualityResult` | source/run/dimension/outcome/time | Read safe authorized context |
| `Alert` | assignment/observation, lifecycle, escalation level | Acknowledge/escalate/resolve within active Team if authorized; reason and required follow-up checks apply |
| `AlertAcknowledgement` or alert fields | actor, timestamp, note | Audited transition |
| `AlertEscalation` | alert, actor, destination, level, reason, timestamp | Audited append-only event/history |
| `RootCauseCategory` | name, status, scope/global applicability | Read/select active categories; cannot administer library |
| `RootCauseRecord` | alert, category, note, actor, timestamp/version | Team Leader records human operational cause |
| `FollowUpRecord` | alert/root cause, status, notes, updated_by, timestamp | Maintain follow-up; retain history |
| `MemberComment` | Member, related alert/KPI/follow-up, body, timestamp | Read if authorized; no direct KPI effect |
| `Evidence` | uploader, resource, storage key, type, size, scan status | Access only after authorization |
| `TransferRequest` | Member, source/destination, requester, reason, status | Create/request only; no approval or direct transfer |
| `Notification` | recipient, type, resource, status, created_at | View authorized notifications |
| `AuditEvent` | actor, action, resource, before/after metadata, timestamp | View only if permitted; cannot alter/delete |
| `AIInsight` | input refs, summary, limitations, created_at | Advisory; no KPI mutation |

### 8.2 Integrity rules

1. Team Leader scope must be derived from active server-side Team Leader assignments.
2. Every Team, Member, alert, activity, observation, evidence item, and transfer request must be scope-checked.
3. Team Leader cannot create/edit/deactivate Teams or change membership directly.
4. Team activity owner must be an eligible Member in the relevant Team.
5. KPI observations/statuses are written by the deterministic calculation process, not Team Leader actions.
6. KPI definitions, formulas, semantic variables, targets, and thresholds are immutable to Team Leader APIs.
7. Alert lifecycle transitions must be validated and concurrency-safe.
8. Acknowledgement records actor/time and does not resolve the alert.
9. Escalation records actor/time/reason/destination and does not change KPI truth.
10. Root-cause category must reference an active permitted category.
11. Root-cause and follow-up updates preserve history or version prior content.
12. Transfer request creation does not change active membership; only an authorized Admin decision workflow can do that.
13. Member comments/evidence cannot directly alter KPI observations/statuses.
14. Evidence access requires resource-level authorization and configured storage security.
15. Exports and AI requests enforce scope and field masking at the API/query layer.
16. AI-generated possible causes remain separate from human-recorded root-cause data.
17. Ordinary Team Leader actions cannot edit/delete audit events or historical KPI records.

18. A Team Leader may be an eligible individual assignee of a KPIAssignment under the approved KPI definition and assignment policy.
19. Every personal KPI assignment MUST have an explicit effective-dated target.
20. Personal KPI observations and statuses MUST be generated by the existing deterministic KPI calculation engine.
21. A Team Leader may view their own directly assigned personal KPI records only when authorized by Role + Scope + Permission.
22. Team Leaders MUST NOT create or modify their own KPI assignments, targets, thresholds, formulas, observations, or calculated statuses.
23. Personal KPI history MUST preserve effective dates, applicable configuration versions, and authorization boundaries.


---

## 9. Team Leader authorization matrix

| Resource/action | Super Admin | Admin | Team Leader | Member |
|---|---|---|---|---|
| Create/invite users | Organization-wide policy as applicable | Team Leaders/Members within scope | **Forbidden** | Forbidden |
| Create/update/deactivate Team | Organization-wide governance as applicable | Within assigned scope | **Forbidden** | Forbidden |
| Assign Team Leader/Member to Team | Organization-wide governance | Within assigned scope | **Forbidden** | Forbidden |
| View Team KPI results | Organization-wide as authorized | Assigned organizational scope | Assigned active Team | Own/explicitly authorized |
| Edit KPI definitions/formulas | Allowed under KPI governance | **Forbidden** | **Forbidden** | Forbidden |
| Assign KPI | Organization-wide governance | Within scope | **Forbidden** | Forbidden |
| Edit targets/thresholds | KPI target policy/templates; no implicit assignment inheritance | Permitted scoped targets | **Forbidden** | Forbidden |
| Create/manage Team activity | As policy permits | As policy permits | Allowed in assigned Team | Participate if authorized |
| Acknowledge alert | As policy permits | As policy permits | Allowed in assigned Team when authorized | Allowed for authorized alert when permitted |
| Escalate alert | Oversight/policy | Oversight/escalation destination | Allowed under policy | May request help if a feature is approved |
| Record root cause/follow-up | Oversight | Oversight/category governance | Primary operational responsibility | Context/comments/evidence only |
| Manage root-cause category library | Organization-wide policy | Permitted categories in scope | **Forbidden** | Forbidden |
| Request Member transfer | As policy permits | May initiate where policy permits | Allowed | Not in baseline unless approved |
| Approve/reject transfer | As policy permits | Allowed when authorized | **Forbidden** | Forbidden |
| Directly transfer Member | As policy permits | Allowed when explicitly authorized | **Forbidden** | Forbidden |
| Change source configuration | Organization-wide source policy | Permitted scoped actions | **Forbidden** | Forbidden |
| View source/data-quality context | As authorized | Assigned scope | Relevant authorized context only | Relevant context if permitted |
| Export report | Authorized scope | Authorized scope | Only with explicit EXPORT permission | Own/explicitly authorized if permitted |
| View audit | Organization-wide according to policy | Relevant scope/permission | Relevant operational events if permitted | Limited own events if permitted |

“Allowed” means the action is within the role’s possible responsibility, not unrestricted access. Scope, permission, lifecycle, and data-policy checks always apply.

---

**Personal KPI and temporary coverage authorization matrix (v1.3):**

| Action | Super Admin (incl Co) | Admin | Team Leader | Member |
|---|---|---|---|---|
| Assign approved KPI to eligible Team Leader | Governance/ASSIGN as permitted | Authorized current effective scope; explicit target | **Forbidden** | Forbidden |
| View Team Leader's own individually assigned KPI | As authorized | Effective assigned scope as authorized | Exact authenticated personal assignment + VIEW | No access unless separately, explicitly authorized |
| Edit TL individual KPI target/formula/observation | Formula governance only for SA; scoped targets only via permitted rights | Scoped target only, not formula or observation | **Forbidden** | Forbidden |
| Create/revoke temporary Admin coverage | Authorized | Forbidden | Forbidden | Forbidden |
| Invite Co-Super Admin / AI structure confirm | Authorized | Forbidden | Forbidden | Forbidden |

**Personal KPI security test boundary:** Guessing another Team Leader `assignmentId` must return a safe denial, even when both leaders belong to a Team in same unit. Assignment ownership, not dashboard visibility, defines the `/me/kpis/*` path. Team Leader's own KPI and Team KPI remain disjoint unless a future explicitly approved deterministic aggregation is configured.

## 10. Security, audit, and privacy requirements

### 10.1 Backend authorization sequence

For each protected read/write/export/evidence/AI request:

1. authenticate the principal and validate session;
2. confirm the account is enabled and mandatory MFA is satisfied;
3. resolve current role and active Team assignment from trusted server-side records;
4. load the target resource and determine its Team/organization relationship;
5. evaluate the required permission;
6. validate resource lifecycle and allowed state transition;
7. apply field-level filtering/masking;
8. execute the operation transactionally when needed;
9. write an audit event for sensitive actions;
10. return only authorized fields.

Never trust client-provided Team IDs, role claims, hidden inputs, or UI visibility alone.

### 10.2 Audit events required at minimum

Audit:
- sign-in/security events as defined by policy;
- Team activity creation/update/cancel/complete and owner changes;
- alert acknowledgement and escalation;
- root-cause category selection, note creation/update, and follow-up status changes;
- transfer request creation/cancellation;
- report generation/export;
- evidence access and sensitive evidence operations where required;
- profile/security changes and MFA recovery;
- AI explanation requests if required by the audit/privacy policy.

Recommended fields: actor ID, role, action, resource type/ID, timestamp, outcome, correlation/request ID, Team scope, reason where required, and minimal before/after metadata. Never store passwords, raw tokens, MFA secrets, or unnecessary evidence contents in audit payloads.

### 10.3 Evidence and sensitive data

- Evidence must be stored outside public static paths or in protected object storage.
- Use authenticated resource access or short-lived authorized links.
- Apply file type/size limits and malware scanning according to the approved evidence policy.
- Verify authorization for both evidence metadata and file retrieval.
- Do not expose another Member's evidence through predictable IDs or URLs.
- Mask sensitive fields at API/query layer before rendering/export.
- Apply data minimization to AI inputs and do not send unrelated Member records.
- Evidence defaults to 12 months after case resolution, subject to organization policy. Legal-hold management is outside MVP; retention/deletion must preserve required audit history.

### 10.4 Required security tests

- Team Leader cannot access another Team by changing a URL/body ID.
- Team Leader cannot create/invite users or create/edit/deactivate Teams.
- Team Leader cannot change role, scope, or permissions.
- Team Leader cannot create/edit KPI definitions, formulas, semantic variables, targets, or thresholds.
- Team Leader cannot approve/reject or directly execute a transfer.
- Team Leader may resolve an acknowledged alert only within the active Team, with `UPDATE` permission, a reason, and required follow-up complete.
- Team Leader cannot edit KPI observations/statuses or change them via AI/context/evidence.
- Team Leader cannot read unauthorized Member context/evidence.
- Team activity assignment rejects Members outside the Team.
- Alert acknowledgement and escalation are concurrency-safe and audited.
- Revoked Team assignments immediately stop authorizing subsequent requests.
- Export and AI endpoints filter data to the assigned active Team.
- Audit history cannot be edited/deleted through ordinary endpoints.
- `NO_DATA`/`STALE` are not silently converted into negative performance results.

---

## 11. UML diagram source inventory

The PlantUML below is a baseline. Layout may be adjusted, but role boundaries and arrow directions must be preserved. Use `«include»` and `«extend»` only where justified; do not add relationships merely to make a diagram look complete.

### 11.1 Team Leader use-case diagram

```plantuml
@startuml
left to right direction
actor "Team Leader" as TL
actor Admin
actor Member
actor "Background Worker" as Worker
actor "AI Insights Service" as AI
actor "Notification Service" as Notify

rectangle NUWERAA {
  usecase "Sign in with MFA" as UC1
  usecase "View Team dashboard" as UC2
  usecase "Monitor Team/Member KPIs" as UC3
  usecase "Create/manage Team activity" as UC4
  usecase "Acknowledge alert" as UC5
  usecase "Escalate alert" as UC6
  usecase "Record root cause" as UC7
  usecase "Maintain follow-up" as UC8
  usecase "Review Member context/evidence" as UC9
  usecase "Request Member transfer" as UC10
  usecase "Request AI explanation" as UC11
  usecase "View basic report" as UC12
  usecase "Export report if authorized" as UC13
  usecase "Calculate KPI deterministically" as UC14
  usecase "Check acknowledgement timeout" as UC15
  usecase "Resolve alert" as UC16
  usecase "View My KPI Performance" as UC17
  usecase "View My KPI Detail" as UC18
  usecase "View My KPI History" as UC19
  usecase "Explain My KPI with AI" as UC20
}
TL --> UC1
TL --> UC2
TL --> UC3
TL --> UC4
TL --> UC5
TL --> UC6
TL --> UC7
TL --> UC8
TL --> UC9
TL --> UC10
TL --> UC11
TL --> UC12
TL --> UC13
TL --> UC16
TL --> UC17
UC18 ..> UC17 : <<extend>>
UC19 ..> UC17 : <<extend>>
UC20 ..> UC18 : <<extend>>
note bottom of UC17
Only directly assigned personal KPI(s) of authenticated TL.
Valid empty state when no assignment exists.
No automatic aggregation into Team KPI.
end note
Worker --> UC14
Worker --> UC15
AI --> UC11
Admin --> UC10 : reviews request
Member --> UC9 : contributes context/evidence
Notify --> UC6 : delivers escalation
note bottom of UC10
Team Leader requests transfer only.
Admin decides; Team Leader cannot approve.
end note
note bottom of UC3
KPI definitions, formulas, targets,
thresholds and statuses are not editable.
end note
@enduml
```

### 11.2 Alert acknowledgement activity diagram

```plantuml
@startuml
start
:Team Leader opens alert inbox;
:Backend resolves assigned Team scope;
:Select alert;
if (Alert is in scope?) then (yes)
  :Check permission and current lifecycle;
  if (Alert is OPEN?) then (yes)
    :Team Leader confirms acknowledgement;
    :Persist ACKNOWLEDGED state;
    :Record acknowledged_by and acknowledged_at;
    :Write audit event;
    :Show updated lifecycle;
    if (Further action needed?) then (yes)
      :Record root cause/follow-up or escalate;
    else (no)
      :Continue monitoring;
    endif
  else (no)
    :Return current state; prevent duplicate transition;
  endif
else (no)
  :Deny without leaking restricted alert details;
endif
stop
@enduml
```

### 11.3 Root cause and follow-up activity diagram

```plantuml
@startuml
start
:Open authorized alert/follow-up;
:Load active root-cause categories;
:Review KPI observation and data-quality context;
if (Root cause known enough to record?) then (yes)
  :Select approved category;
  :Write factual human note;
else (no)
  :Record uncertainty/data issue and request investigation;
endif
:Review Member context/evidence if authorized;
:Keep AI suggestions separate as hypotheses;
:Save root-cause record and audit event;
:Update follow-up status and progress note;
if (Blocked or overdue?) then (yes)
  :Escalate according to policy;
else (no)
  :Continue follow-up;
endif
:Preserve prior history;
stop
@enduml
```

### 11.4 Request transfer sequence diagram

```plantuml
@startuml
actor "Team Leader" as TL
participant "Web UI" as UI
participant "REST API" as API
participant "Authorization Service" as AuthZ
participant "Transfer Service" as TS
database PostgreSQL as DB
actor Admin

TL -> UI: Select Member and request transfer
UI -> API: POST transfer request
API -> AuthZ: Check Team scope + CREATE
AuthZ --> API: Allow/deny
alt allowed
  API -> TS: Validate Member, destination, reason
  TS -> DB: Check active membership and pending requests
  DB --> TS: Validation result
  TS -> DB: Create PENDING request + audit
  DB --> TS: Request ID
  TS --> API: Pending status
  API --> UI: Request submitted
  Admin -> API: Review/approve/reject request
  API -> AuthZ: Check Admin APPROVE + scope
  AuthZ --> API: Allow/deny
  note over API,DB
  Only the authorized Admin decision workflow
  may change active membership.
  end note
else denied
  API --> UI: Safe authorization error
end
@enduml
```

### 11.5 AI explanation sequence diagram

```plantuml
@startuml
actor "Team Leader" as TL
participant UI
participant "REST API" as API
participant "Authorization Service" as AuthZ
database PostgreSQL as DB
participant "AI Insights Service" as AI

TL -> UI: Request KPI explanation
UI -> API: POST AI explanation request
API -> AuthZ: Validate Team scope and VIEW permission
AuthZ --> API: Allow/deny
alt allowed
  API -> DB: Load observation and applicable target/config version
  DB --> API: Authorized minimal context
  API -> AI: Explain result; no mutation permission
  AI --> API: Summary + possible causes + limitations
  API -> API: Validate response and strip unsupported claims
  API --> UI: Advisory explanation + deterministic result
else denied
  API --> UI: Safe 403/404 response
end
note over UI,AI
AI output must never update KPI value,
status, target, alert lifecycle, or transfer outcome.
end note
@enduml
```

### 11.6 Role-relevant logical domain projection

This is a role-oriented projection, not a separate canonical schema. Shared entity names and semantics follow the common model in Section 1 and the cross-role canonical model delivered with this blueprint set. Omitted classes are outside this role view; they must not be redefined differently in implementation.

```plantuml
@startuml
hide methods
skinparam classAttributeIconSize 0

class User {
  id
  email
  status
}
class Team {
  id
  organization_unit_id
  name
  status
}
class TeamLeaderAssignment {
  team_id
  team_leader_id
  start_at
  end_at
  status
}
class TeamMembership {
  team_id
  member_id
  start_at
  end_at
  status
}
class TeamActivity {
  id
  team_id
  owner_id
  title
  due_at
  status
}
class ActivityComment {
  id
  activity_id
  actor_id
  created_at
}
class KPIDefinition {
  id
  formula_version
  status
}
class KPIAssignment {
  id
  kpi_definition_id
  target_type: Team / Member / Team Leader / Scope
  target_id
}
class KPITarget {
  id
  assignment_id
  version
  effective_from
  effective_to
}
class KPIObservation {
  id
  assignment_id
  period
  value
  config_version
}
class KPIStatus {
  id
  assignment_id
  period
  observation_id?
  status
  config_version
  evaluated_at
}
class KPIBreach {
  id
  observation_id
  breach_type
  detected_at
  config_version
}
class Alert {
  id
  assignment_id
  observation_id?
  kpi_breach_id?
  lifecycle_state
  created_at
  acknowledged_by?
  acknowledged_at?
  resolved_by?
  resolved_at?
  escalation_level
}
class AlertEscalation {
  id
  alert_id
  actor_id
  reason
  created_at
}
class RootCauseCategory {
  id
  name
  status
}
class RootCauseRecord {
  id
  alert_id
  category_id
  note
  actor_id
}
class FollowUpRecord {
  id
  alert_id
  status
  updated_at
}
class MemberComment {
  id
  member_id
  related_resource_id
  created_at
}
class Evidence {
  id
  uploader_id
  storage_key
  scan_status
}
class TransferRequest {
  id
  member_id
  source_team_id
  destination_team_id
  requester_id
  status
}
class AIInsight {
  id
  related_observation_id
  created_at
}
class AuditEvent {
  id
  actor_id
  action
  created_at
}

User "1" -- "*" TeamLeaderAssignment
Team "1" -- "*" TeamLeaderAssignment
User "1" -- "*" TeamMembership
Team "1" -- "*" TeamMembership
Team "1" -- "*" TeamActivity
User "1" -- "*" TeamActivity : owner/creator
TeamActivity "1" -- "*" ActivityComment
User "1" -- "*" ActivityComment : actor
KPIDefinition "1" -- "*" KPIAssignment
KPIAssignment "1" -- "*" KPITarget
KPIAssignment "1" -- "*" KPIObservation
KPIAssignment "1" -- "*" KPIStatus : status by period
KPIObservation "0..1" -- "0..1" KPIStatus : optional usable observation
KPIObservation "1" -- "*" KPIBreach
KPIAssignment "1" -- "*" Alert
KPIObservation "0..1" -- "*" Alert : observation context
KPIBreach "0..1" -- "*" Alert : may trigger
Alert "1" -- "*" AlertEscalation
Alert "1" -- "*" RootCauseRecord
RootCauseCategory "1" -- "*" RootCauseRecord
Alert "1" -- "*" FollowUpRecord
User "1" -- "*" MemberComment
User "1" -- "*" Evidence : uploader
Alert "1" -- "*" Evidence
User "1" -- "*" TransferRequest : requester
Team "1" -- "*" TransferRequest : source/destination
KPIObservation "1" -- "*" AIInsight
User "1" -- "*" AuditEvent : actor

note right of TeamLeaderAssignment
At most one active Team assignment per Team Leader.
Keep ended assignments for history.
end note
note right of TeamMembership
At most one primary active Team per Member.
Keep ended memberships for history.
end note
note right of KPIDefinition
Team Leader has read-only access. KPI targets are explicit per assignment; no implicit inheritance.
end note
note right of TransferRequest
Request only. Admin decision changes membership.
end note
note bottom of KPIAssignment
My Performance uses exact individual Team Leader
user ownership; no Team-level KPI roll-up.
All calculation/target/status records are read-only.
end note
@enduml
```

### 11.7 Alert state machine

```plantuml
@startuml
[*] --> OPEN : deterministic alert created
OPEN --> ACKNOWLEDGED : authorized Team Leader/Admin/Member action
ACKNOWLEDGED --> RESOLVED : Team Leader/Admin/Super Admin in scope with UPDATE
ACKNOWLEDGED --> ACKNOWLEDGED : escalation event does not change state
RESOLVED --> [*]
note right of ACKNOWLEDGED
Acknowledgement and escalation are distinct.
RESOLVED is reachable only after ACKNOWLEDGED.
Notify Team Leader immediately; after 60 unacknowledged minutes notify Admin;
after a further 4 hours notify Super Admin.
Team Leader may resolve only within the active Team, after acknowledgement,
with `UPDATE` permission on Alert, a reason, and required follow-up complete.
end note
@enduml
```

### 11.8 Component diagram

```plantuml
@startuml
component "React Team Leader UI" as UI
component "REST API / Modular Monolith" as API
component "Authentication + MFA" as Auth
component "Authorization (Role+Scope+Permission)" as AuthZ
component "Team/Member Query Module" as Team
component "Team Activity Module" as Activities
component "KPI Read/Monitoring Module" as KPI
component "Alert/Acknowledgement Module" as Alerts
component "Root Cause & Follow-up Module" as Followup
component "Transfer Request Module" as Transfer
component "Reports/Export Module" as Reports
component "Audit Module" as Audit
component "AI Insights Module" as AI
component "Background Worker/Scheduler" as Worker
database "PostgreSQL" as DB
component "Notification Service" as Notify

UI --> API
API --> Auth
API --> AuthZ
API --> Team
API --> Activities
API --> KPI
API --> Alerts
API --> Followup
API --> Transfer
API --> Reports
API --> Audit
API --> AI
API --> Notify
Team --> DB
Activities --> DB
KPI --> DB
Alerts --> DB
Followup --> DB
Transfer --> DB
Reports --> DB
Audit --> DB
AI --> DB : authorized/minimized context
Worker --> DB
Worker --> KPI
Worker --> Alerts
Worker --> Notify
@enduml
```

### 11.9 Deployment diagram

```plantuml
@startuml
node "Client Device" {
  artifact "Browser / Team Leader UI"
}
node "Application Environment" {
  node "Web/API Runtime" {
    artifact "Frontend"
    artifact "Modular Monolith REST API"
  }
  node "Background Runtime" {
    artifact "Worker/Scheduler"
  }
  node "AI Runtime (optional separate service)" {
    artifact "AI Insights module/service"
  }
}
database "PostgreSQL" as DB
node "Protected Evidence Storage (if enabled)" as Storage
cloud "External Connector/Data Systems" as Sources
cloud "Notification Provider" as Notify

"Browser / Team Leader UI" --> "Modular Monolith REST API" : HTTPS
"Modular Monolith REST API" --> DB : private connection
"Worker/Scheduler" --> DB : private connection
"Worker/Scheduler" --> Sources : authorized connectors
"Modular Monolith REST API" --> "AI Insights module/service" : minimized context
"Modular Monolith REST API" --> Storage : authorized evidence access
"Modular Monolith REST API" --> Notify
@enduml
```

---

**Version 1.3 AI scope:** Team Leader sees optional AI Team dashboard summary, own/Team KPI explanation, human-review-only possible cause hypotheses and basic authorized anomaly indicators. The AI adapter receives only current permitted scope. `NO_DATA`/`STALE` stay unavailable/stale, not bad performance. No AI permission to resolve alerts, select root cause as fact, edit KPI truth or cause Team aggregation. See `NUWERAA_00_AI_Capability_Matrix_v1.3.md`.

### 11.10 My Performance personal KPI authorized-read sequence (v1.3)

```plantuml
@startuml TL_PersonalKPIMonitoringSequence
actor "Team Leader" as TL
boundary "My Performance UI" as UI
participant "REST API" as API
participant "Role / Scope / Permission" as AUTH
database PostgreSQL as DB
participant "Deterministic KPI Engine" as KPI
participant "AI Adapter (optional)" as AI
TL -> UI: Open My Performance
UI -> API: GET /api/v1/team-leader/me/kpis
API -> AUTH: Authenticate + verify MFA; VIEW + own assignee ID
AUTH -> DB: Query KPIAssignment owned by authenticated Team Leader
alt No personal KPI assignment
  DB --> UI: Empty list (valid empty state)
else Owned, in-scope assignment
  DB --> API: Assignments and applicable versioned targets
  KPI -> DB: Persist authoritative observations/status via worker only
  API -> DB: Get deterministic observation/status/history
  DB --> UI: Read-only personal KPI metrics, versions, statuses, history
  opt Team Leader requests AI explanation
    UI -> API: Request advisory explanation of owned observation
    API -> AUTH: Re-check individual assignment ownership and VIEW
    AUTH -> AI: Minimized authorized context, no secrets/evidence
    AI --> UI: Advisory explanation; no KPI/target/status mutation
  end
end
note bottom
Personal Team Leader KPI is never automatically rolled up into Team KPI.
Admin configures approved assignment and explicit target; TL only views.
end note
@enduml
```

## 12. Acceptance criteria

### 12.1 Authentication and scope

- [ ] Team Leader cannot access protected pages/APIs before successful authentication and mandatory MFA.
- [ ] Disabled accounts and revoked sessions are rejected.
- [ ] Team scope is resolved from trusted server-side assignments.
- [ ] Changing a Team/Member/alert/observation ID cannot expose another Team's records.
- [ ] Revoking Team assignment stops current access according to the session/cache invalidation policy.

### 12.2 Team operations

- [ ] Team Leader can create/update permitted Team activities.
- [ ] Activity owner must be an eligible Member in the authorized Team.
- [ ] Team Leader cannot create/edit/deactivate Teams or manage user accounts.
- [ ] Activity history is retained and sensitive mutations are audited.

### 12.3 KPI monitoring

- [ ] Team Leader can view authorized deterministic KPI observations, statuses, periods, and target versions.
- [ ] Team Leader cannot edit KPI definitions, formulas, targets, thresholds, or semantic variables.
- [ ] `NO_DATA` and `STALE` are distinct from business-performance states.
- [ ] AI explanations cannot change KPI observations/statuses.
- [ ] Historical KPI results remain reproducible using the configuration version used at calculation time.

- [ ] Team Leader can access the My Performance page to view their own directly assigned KPI records.
- [ ] My Performance displays the Team Leader's personal KPI assignments, observations, applicable targets, statuses, reporting periods, and historical trends.
- [ ] Personal KPI observations are calculated using the deterministic KPI calculation engine.
- [ ] Personal KPI assignments have explicit effective-dated targets and configuration versions.
- [ ] ON_TRACK, WARNING, CRITICAL, NO_DATA, and STALE are displayed correctly.
- [ ] Team Leader cannot create or modify personal KPI definitions, assignments, formulas, targets, thresholds, observations, or statuses.
- [ ] Unauthorized requests for another user's personal KPI assignments are denied by backend authorization.
- [ ] When no personal KPI assignment exists, My Performance displays an appropriate empty state without fabricated results.
- [ ] AI explanations for personal KPIs are advisory and cannot modify deterministic KPI truth.
- [ ] Historical personal KPI records respect effective dates and authorization policies.


### 12.4 Alerts and follow-up

- [ ] Team Leader can acknowledge authorized OPEN alerts.
- [ ] Acknowledgement records actor/time and does not resolve the alert.
- [ ] Escalation records actor, reason, time, destination/level, and audit event.
- [ ] Team Leader can record an approved root-cause category, factual note, and follow-up status.
- [ ] AI suggestions are separate from human-recorded root cause.
- [ ] Team Leader may resolve acknowledged alerts within the active Team when authorized; reason and required follow-up checks apply.
- [ ] Root-cause and follow-up history is preserved.

### 12.5 Transfer and Member participation

- [ ] Team Leader can submit a transfer request with a reason.
- [ ] Transfer request does not change active membership.
- [ ] Team Leader cannot approve/reject or directly execute a transfer.
- [ ] Member comments/evidence are visible only to authorized actors.
- [ ] Member context/evidence does not directly alter KPI truth.

### 12.6 Reporting, audit, and AI

- [ ] Report views and exports enforce Team scope and field masking server-side.
- [ ] Export is unavailable unless EXPORT permission is explicitly granted.
- [ ] AI requests receive only authorized/minimized context.
- [ ] Audit records cannot be edited/deleted through ordinary Team Leader endpoints.

---

## 13. Test inventory

### 13.1 Positive tests

1. Team Leader signs in and completes MFA.
2. Team Leader views the dashboard for the one assigned active Team.
3. Team Leader drills into a KPI observation and sees period/unit/status/quality context.
4. Team Leader creates an activity and assigns it to an eligible Member in the same Team.
5. Team Leader updates activity progress and adds a comment.
6. Team Leader views Member context/evidence when authorized.
7. Team Leader acknowledges an OPEN alert and actor/timestamp are recorded.
8. Team Leader escalates an alert according to the approved timeout policy.
9. Team Leader resolves an acknowledged in-scope alert with UPDATE permission, reason, and required follow-up complete.
10. Team Leader records a root-cause category and note.
11. Team Leader updates follow-up status and progress note.
12. Team Leader submits a Member transfer request with reason.
13. Team Leader sees the request status/decision where authorized.
14. Team Leader requests an AI explanation for an authorized KPI observation.
15. Team Leader views a basic report for the assigned active Team.
16. Team Leader exports only when explicitly granted EXPORT permission.
17. Team Leader sees NO_DATA/STALE distinctly from performance states.
18. Team Leader views relevant action history if authorized.

### 13.2 Negative/security tests

1. Team Leader attempts to invite/create a user.
2. Team Leader attempts to create/edit/deactivate a Team.
3. Team Leader attempts to change own role/scope/permissions.
4. Team Leader requests another Team's dashboard by changing Team ID.
5. Team Leader reads a Member outside the assigned Team.
6. Team Leader tries to edit KPI formula/definition.
7. Team Leader tries to create/update target/threshold.
8. Team Leader tries to mutate a KPI observation/status.
9. Team Leader tries to access raw source credentials or alter source lifecycle.
10. Team Leader attempts to approve/reject a transfer request.
11. Team Leader attempts direct Member transfer.
12. Team Leader attempts alert resolution outside the active Team → denied.
13. Team Leader attempts resolution without UPDATE permission, reason, or required follow-up completion → denied.
14. Team Leader acknowledges an already-resolved alert; no invalid transition occurs.
15. Concurrent acknowledgement requests do not create duplicate lifecycle events.
16. Team Leader attempts to read another Member's evidence by guessing an ID/URL.
17. Team Leader exports an out-of-scope KPI or sensitive field.
18. AI request includes an out-of-scope observation ID.
19. AI response is malicious/invalid and attempts to trigger a KPI mutation.
20. Revoked Team assignment remains cached and grants access.
21. Audit event update/delete is attempted.
22. A NO_DATA or STALE observation is presented as CRITICAL by mistake.

### 13.2.1 Additional Version 1.3 personal KPI and AI tests

| ID | Scenario | Expected result |
|---|---|---|
| `TL-T-120` | Own active personal KPI assignment list/detail/history | Correct observation, unit, period, target/config version, deterministic status |
| `TL-T-121` | Team Leader has no individually assigned KPI | Valid empty state; no fabricated value |
| `TL-T-122` | Own historical ended assignment | Authorized history obeys effective dates and versioning |
| `TL-T-123` | Try another TL's `assignmentId` / cross-org or client-forged ID | Backend denial before any response or AI call |
| `TL-T-124` | Try TL personal target/formula/assignment/observation mutation | Backend denial and no KPI truth change |
| `TL-T-125` | `NO_DATA` and `STALE` personal observation | Separate correct statuses, never treated as target-missed |
| `TL-T-126` | Personal KPI AI explanation and basic anomaly cue | Minimum authorized context; advisory, no mutation or Team KPI roll-up |
| `TL-T-127` | Team Leader escalation during Admin Coverage | Correct eligible covering Admin recipient; D-09 timer unchanged |
| `TL-T-128` | Co-Super Admin / AI structure draft endpoint as TL | Backend denied |

### 13.3 Test levels

- **Unit:** Team scope resolver, activity owner validation, alert lifecycle transition, escalation policy, root-cause validation, follow-up history, transfer request policy, AI output boundary.
- **Integration:** API + PostgreSQL transactions, audit writes, notification delivery, evidence authorization, KPI observation retrieval.
- **End-to-end:** sign-in/MFA, dashboard, activity creation, alert acknowledgement, escalation, root-cause/follow-up, transfer request, AI explanation.
- **Security:** IDOR/BOLA, privilege escalation, cross-Team leakage, evidence URL access, export masking, audit tampering, MFA bypass.
- **Data correctness:** deterministic KPI display, configuration-version selection, NO_DATA/STALE semantics, AI/human data separation.

---

## 14. Cross-role handoffs and dependencies

| Handoff | From | To | Contract |
|---|---|---|---|
| Team Leader account | Admin | Team Leader | Admin creates invitation and assigns Team scope; Team Leader cannot self-select scope |
| Team/Member structure | Admin | Team Leader | Admin creates Teams and manages membership; Team Leader operates only within assigned active Team |
| KPI governance | Super Admin | Admin/Team Leader | Super Admin governs definitions/formulas; Admin assigns KPI/targets; Team Leader monitors only |
| Alert acknowledgement | Worker | Team Leader | Worker creates deterministic alert; Team Leader acknowledges and acts operationally |
| Root cause/follow-up | Team Leader | Admin | Team Leader records category/note/status; Admin oversees and manages permitted category library |
| Member participation | Team Leader/Admin | Member | Member can acknowledge permitted alerts, add context, submit evidence, and view authorized follow-up |
| Transfer request | Team Leader | Admin | Team Leader requests; Admin approves/rejects or performs authorized transfer |
| Data-quality issue | Worker/Source | Team Leader → Admin | Team Leader identifies/escalates; authorized source administrator fixes source/mapping/configuration |
| AI explanation | KPI engine | Team Leader | AI explains authorized deterministic results; it cannot modify KPI truth |
| Audit | Team Leader/services | Authorized reviewers | Sensitive actions are logged; access to audit views is scoped |

### 14.1 Shared service dependencies

The Team Leader implementation depends on:
- authentication, mandatory MFA, and session revocation;
- dynamic organization hierarchy and explicit Team assignment;
- central authorization service enforcing Role + Scope + Permission;
- Team/Member query services;
- KPI definition/assignment/target/observation/status/breach separation;
- source lifecycle, validation, semantic mapping, and deterministic KPI engine;
- alert lifecycle and acknowledgement timeout/escalation worker;
- root-cause/follow-up records and history;
- transfer request/decision workflow;
- protected evidence storage if evidence upload is enabled;
- notifications, report masking, AI advisory boundary, and audit logging.

Do not duplicate authorization logic inside individual pages. Use shared backend services and common policy tests.

---

## 15. Requirements traceability

| Requirement group | Feature IDs | Main UI pages | Main APIs | Key tests |
|---|---|---|---|---|
| Authentication/MFA | `TL-F-001`–`TL-F-010` | `TL-UI-001`, `TL-UI-019` | `/auth/*`, `/me` | MFA bypass, session revocation |
| Dashboard/KPI monitoring | `TL-F-011`–`TL-F-024`, `TL-F-045`–`TL-F-058` | `TL-UI-002`–`TL-UI-006` | `/team-leader/dashboard`, `/kpi-observations` | scope filtering, KPI immutability |
| Team Leader personal KPI monitoring | `TL-F-120`–`TL-F-125` | `TL-UI-021` | `/team-leader/me/kpis`, `/team-leader/me/kpis/{assignmentId}`, `/team-leader/me/kpis/{assignmentId}/history` | `TL-T-120`–`TL-T-126`, owner IDOR, versioning and no roll-up |
| Activities | `TL-F-025`–`TL-F-035` | `TL-UI-007`–`TL-UI-009` | `/team-leader/activities/*` | owner scope, audit/history |
| Member context | `TL-F-036`–`TL-F-044` | `TL-UI-005`, `TL-UI-006` | `/members/*/context`, `/evidence/*` | IDOR/evidence access |
| Alerts/escalation | `TL-F-059`–`TL-F-072` | `TL-UI-010`, `TL-UI-011` | `/alerts/*`, `/escalations` | lifecycle, concurrency, audit |
| Root cause/follow-up | `TL-F-073`–`TL-F-085` | `TL-UI-012`, `TL-UI-013` | `/root-cause`, `/follow-up` | versioning, AI/human separation |
| Transfer requests | `TL-F-086`–`TL-F-096` | `TL-UI-014`, `TL-UI-015` | `/transfer-requests/*` | no direct transfer/approval |
| Reports/notifications/audit | `TL-F-097`–`TL-F-106` | `TL-UI-017`–`TL-UI-019` | `/reports`, `/exports`, `/notifications`, `/audit-events` | scope/masking/audit |
| Forbidden capabilities | `TL-F-107`–`TL-F-119` | All relevant pages/APIs | No privileged mutation endpoints | privilege escalation tests |

| Covered Admin escalation recipient | Existing `TL-F-059`–`TL-F-072` | `TL-UI-010`, `TL-UI-011`, `TL-UI-018` | `/alerts/*`, `/escalations` | `TL-T-127` |
| Forbidden privileged role/AI structure | `TL-F-107`–`TL-F-119` | Access denied | `/api/v1/super-admin/*` | `TL-T-128` |

---

**Rows above extend the §15 traceability table** for v1.3; all software tests remain unexecuted until implementation.

## 16. Preserved Version 1.2 decisions and Version 1.3 Team Leader additions

The 15 cross-role decision groups in `NUWERAA_00_Decision_Log_v1.2.md` are approved and closed. A Team Leader has one active Team; can acknowledge/escalate/resolve alerts only within that Team and with `UPDATE` permission on the Alert; must provide a resolution reason; must complete any follow-up marked required before resolution; and cannot create users/Teams, administer sources, approve transfers, or edit KPI definitions/formulas/targets/thresholds.

### Provider-neutral implementation selections

Email and AI providers, hosting and secret-management products, connector catalogue, and per-source quality thresholds are deployment/configuration selections. They do not change Team Leader scope or grant new permissions.

### Decisions outside the approved 15 groups

Transfer destination edge cases and any expansion of Team/activity permissions must follow the current least-privilege rules and require versioned approval before implementation. This section does not re-open the approved v1.2 decisions.

---


## 17. Cross-blueprint consistency checklist

The cross-role validation baseline is recorded in the Version 1.2 decision log and final validation report; any subsequent change must be propagated to all affected blueprints.

- [ ] Role names are exactly Super Admin, Admin, Team Leader, and Member.
- [ ] Only Super Admin creates/invites Admins.
- [ ] Admin creates/invites Team Leaders and Members within assigned scope.
- [ ] Team Leader cannot create users or Teams.
- [ ] Team Leader cannot create/edit KPI definitions, formulas, targets, or thresholds.
- [ ] Team Leader can manage Team activities, monitor Team/Member performance, acknowledge alerts, escalate, record root cause/follow-up, and request transfers.
- [ ] Team Leader cannot approve/reject transfers or directly transfer Members.
- [ ] Member cannot self-register into an organization or self-select role/scope/Team.
- [ ] MFA is mandatory for all four roles.
- [ ] Authorization is Role + Scope + Permission and enforced at backend/API/query layer.
- [ ] Organization structure is dynamic: Organization → OrganizationUnit(parent/child) → Team.
- [ ] KPI entities remain separate: KPIDefinition, KPIAssignment, KPITarget, KPIObservation, KPIStatus, KPIBreach.
- [ ] Canonical statuses remain ON_TRACK, WARNING, CRITICAL, NO_DATA, STALE.
- [ ] WARNING/CRITICAL are not automatically TARGET_MISSED.
- [ ] KPI target/configuration versioning preserves historical interpretation.
- [ ] Data sources are organization-owned; access is separately scoped.
- [ ] Only ACTIVE sources feed KPI processing.
- [ ] Data-quality problems are not confused with poor business performance.
- [ ] Alert lifecycle is OPEN → ACKNOWLEDGED → RESOLVED; acknowledgement is not resolution.
- [ ] Team Leader resolution is limited to the active Team and requires explicit permission, reason, and any required follow-up completion.
- [ ] Admin manages permitted root-cause categories; Team Leader records category + note + follow-up.
- [ ] Member comments/evidence never directly change KPI truth.
- [ ] AI possible causes are hypotheses; AI never changes deterministic KPI truth.
- [ ] Basic reporting/export and later-phase reporting are consistently scoped.
- [ ] “Review Configuration” uses Review Permissions, Review Data Access, Review KPI Access.
- [ ] Regulatory wording does not claim unsupported full compliance.
- [ ] UML uses justified relationships and correct `«include»`/`«extend»` spelling/direction.
- [ ] API scope enforcement, masking, audit, and transaction rules match the other role blueprints.
- [ ] Approved v1.2 decisions are applied consistently; provider-specific selections remain configurable without changing role permissions.

---

## 18. Instructions for another AI platform

Use this document as the **Team Leader role specification** for NUWERAA.

1. Treat MUST/MUST NOT rules and shared canonical rules as binding.
2. Keep every action inside the Team Leader's active assigned Team scope and explicit permissions.
3. Do not grant user/Team administration, KPI configuration, target editing, transfer approval, or direct transfer capabilities.
4. Implement Team activities, Team/Member monitoring, alert acknowledgement/escalation, root-cause/follow-up, and transfer requests.
5. Enforce scope and permissions in backend APIs and database queries; UI hiding is not security.
6. Preserve data-source lifecycle, raw-data validation, semantic mapping, deterministic KPI calculation, versioning, and audit.
7. Treat AI explanations and possible causes as advisory; never use AI to mutate KPI truth.
8. Keep Member comments/evidence as contextual inputs, not authoritative KPI data.
9. Use feature/page/use-case IDs for traceability across UI, API, database, UML, and tests.
10. Do not claim proposed APIs, technologies, or diagrams are already implemented.
11. For provider-specific selections, use the shared decision log; for any new policy change, require versioned project approval.
12. When reviewing code/diagrams, check scope boundaries, privilege escalation, cross-Team data leaks, lifecycle transitions, audit history, and consistency with all other role blueprints.

---

**Document status:** Version 1.2 finalized approved requirements baseline. The four role blueprints and shared decision log must be treated as one specification. This document is not evidence that the proposed software has already been implemented.
