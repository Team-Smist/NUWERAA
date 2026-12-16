# NUWERAA — Blueprint 04: Member

**Canonical Role Blueprint | Version 1.3 | Status: Technically validated for review — supervisor/team approval pending; v1.2 member permissions unchanged**

> **Purpose:** This document defines the NUWERAA Member role as an implementation-oriented specification for UI design, backend/API development, database design, UML diagrams, test planning, and requirements traceability. It is intended to be usable as a standalone context document by another AI platform.
>
> **Alignment rule:** Use this document with `NUWERAA_01_Super_Admin_Blueprint_v1.3.md`, `NUWERAA_02_Admin_Blueprint_v1.3.md`, `NUWERAA_03_Team_Leader_Blueprint_v1.3.md`, and the shared canonical project rules. All four role blueprints must be cross-validated before the overall specification is treated as final.
>
> **Canonical role name:** **Member**. “User” may describe an account generically, but it is not the canonical name of this product role.

---

## 0. How to interpret this document

- **MUST** = mandatory project rule.
- **MUST NOT** = prohibited behavior.
- **SHOULD** = recommended unless an explicit project decision overrides it.
- **MVP** = included in the initial implementation baseline.
- **Later phase** = not in MVP unless explicitly approved.
- IDs such as `MB-F-001`, `MB-UC-001`, `MB-UI-001`, and `MB-AC-001` are stable traceability identifiers. Reuse them in tickets, tests, and diagrams.
- API routes below are logical contract proposals, not a claim that those endpoints already exist.
- Follow the approved Version 1.2 decision log. Do not silently give the Member additional privileges; any genuine scope expansion requires versioned approval.

## 1. Shared project context

### 1.1 Product overview

NUWERAA is an AI-enabled unified multi-source KPI dashboard and monitoring platform. It connects organization-owned data sources, validates raw inputs, maps physical fields to semantic variables, calculates KPI results deterministically, presents role-scoped monitoring, manages alerts and follow-up, and provides AI-assisted explanations for human review.

### 1.2 Core functional backbone

**Organization Structure → Access Control → Organization-Owned Data Sources → Raw Data Validation → Semantic Variable Mapping → Deterministic KPI Calculation → Role-Scoped Monitoring → Alert/Acknowledgement → Root Cause/Follow-Up → AI Explanation → Human Decision → Audit**

AI never determines KPI truth. Missing, invalid, or stale data must not silently be treated as poor business performance.

### 1.3 Canonical roles and scopes

| Role | Scope | Primary responsibility |
|---|---|---|
| Super Admin | Organization-wide | Organization governance, Admin management, global security/source policy, KPI definition/formula governance |
| Admin | Assigned organizational scope | Team/user administration, permitted KPI assignments and targets, authorized data access, transfer decisions, scoped reporting |
| Team Leader | One active assigned Team | Team activities, Team/Member monitoring, alert acknowledgement/escalation, root cause, follow-up, transfer requests |
| Member | Own or explicitly authorized information | View authorized KPI/performance information, respond to permitted alerts, provide context/evidence, and view root-cause/follow-up details |

A Member’s access comes from explicit account, scope, Team membership, KPI assignment, and resource-level permission records. It must not be inferred from a client-provided Team ID or from a user-selected role/team.

### 1.4 Authorization rule

**Effective authorization = Role + Scope + Permission.**

Permission verbs:

`VIEW`, `CREATE`, `UPDATE`, `DELETE`, `EXPORT`, `ASSIGN`, `APPROVE`, `ADMINISTER`.

A Member normally has limited `VIEW` access and selected contextual `CREATE`/`UPDATE` actions for authorized records, such as comments, evidence submissions, and permitted alert acknowledgement. Every action still requires an explicit permission and backend scope check.

### 1.5 Non-negotiable Member boundaries

A Member MUST be able to, when authorized:
- sign in using mandatory MFA after account invitation/activation;
- view their own or explicitly authorized KPI/performance information;
- view applicable KPI status, target context, observation period, and safe data-freshness/quality indicators;
- view authorized alerts and their lifecycle;
- acknowledge an authorized alert where permitted;
- view root-cause and follow-up details relevant to an authorized alert;
- add contextual comments or KPI context where the workflow allows;
- submit supporting evidence to an authorized alert/follow-up record;
- view authorized improvement actions/follow-up progress;
- view permitted assigned Team activities or action items where such features are enabled;
- receive relevant notifications and view permitted history.

A Member MUST NOT:
- self-register into an organization;
- self-select or change their organization, role, scope, or Team;
- invite/create users or manage other accounts;
- create/edit/deactivate Teams or alter membership;
- create/edit KPI definitions, formulas, semantic variables, assignments, targets, or thresholds;
- manually change KPI observations or statuses;
- approve/reject/directly execute Member transfers;
- change organization-owned data sources, connector settings, mappings, validation configuration, or source lifecycle;
- manage root-cause category configuration;
- resolve alerts;
- access another Member’s information without explicit authorization;
- treat an AI suggestion, comment, or evidence item as authoritative KPI truth;
- delete historical KPI observations, alert records, root-cause/follow-up history, or audit records.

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
- Background jobs handle ingestion, validation, deterministic KPI processing, alert creation, and scheduled escalation.
- Configurable formulas use a restricted DSL/parser, never unrestricted `eval()`.
- Kafka, Redis, a warehouse, Kubernetes, or multiple microservices are not mandatory without a demonstrated requirement.
- Proposed technologies are not evidence that the implementation already exists.

### 1.7 KPI model and canonical statuses

Keep these concepts separate:
- `KPIDefinition`: approved KPI meaning, formula, unit, aggregation, and required semantic variables.
- `KPIAssignment`: association of an approved KPI with a permitted Team/Member/scope.
- `KPITarget`: target and warning/critical configuration, with effective dates/versioning.
- `KPIObservation`: deterministic calculated result for a period.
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

`WARNING` and `CRITICAL` are not automatically `TARGET_MISSED`. A Member cannot alter the KPI formula, target, threshold, observation, or authoritative status. Historical observations retain the configuration version used for calculation.

Formula invariant: KPI formulas reference `SemanticVariable` identifiers, not vendor-specific physical columns. One KPI may use semantic variables mapped from multiple organization-owned data sources. Formula execution uses a restricted DSL/parser; unrestricted `eval()` is prohibited.

### 1.8 Data-source and data-quality context

Data sources are organization-owned. Members do not own connectors and cannot change source settings. They may see safe freshness/quality context relevant to their authorized KPI view.

Lifecycle: `DRAFT → TESTING → ACTIVE`, with `FAILED` and `DISABLED` as additional states. Only `ACTIVE` sources may feed KPI processing.

Activation requires successful connection, required mappings, valid validation configuration, acceptable quality checks, and authorized activation. Raw-data quality dimensions include completeness, type/validity, duplicate/uniqueness, freshness, and range. OpenMetadata is used for raw-data profiling/validation. A full enterprise catalog rollout is not a mandatory onboarding dependency.

A Member may add context or report an apparent data issue where a workflow exists, but cannot bypass validation or change the resulting KPI status.

### 1.9 Alert lifecycle and Member participation

Alert lifecycle: `OPEN → ACKNOWLEDGED → RESOLVED`. Acknowledgement is not resolution, and direct `OPEN → RESOLVED` transitions are not allowed. Members cannot resolve alerts. Team Leaders may resolve within their active Team, Admins within assigned scope, and Super Admins organization-wide when explicitly authorized. Resolution requires a reason; any follow-up marked required must be complete first.

Minimum lifecycle fields include `created_at`, `acknowledged_by`, `acknowledged_at`, `resolved_by`, `resolved_at`, and `escalation_level`.

For MVP, the Member may, where permitted:
- acknowledge an alert they are authorized to access;
- view its lifecycle and relevant KPI context;
- view the human-recorded root-cause category/note and follow-up status;
- add contextual comments or KPI context;
- submit supporting evidence;
- view authorized improvement/follow-up information.

Member participation does not directly change KPI truth, automatically establish root cause, or resolve alerts. Acknowledgement is not resolution.

### 1.10 Root cause, follow-up, and evidence

Admin manages permitted root-cause categories. Team Leader records the operational category, root-cause note, and follow-up status. Member can view authorized records and add contextual information/evidence where allowed.

The Version 1.2 organization-scoped root-cause categories are Resource shortage, Process delay, Data issue, Quality failure, Skill gap, External dependency, and Other. The Member selects no category as a governance operation and cannot create/rename/deactivate category definitions.

MVP remediation remains lightweight: root-cause note plus follow-up status. A detailed `RemediationAction` entity is not mandatory. Evidence uploads use protected storage, resource-level authorization, PDF/PNG/JPG/CSV/TXT allowlisting, a 10 MB limit, malware scanning/quarantine, versioned replacement, and 12-month post-resolution default retention subject to organization policy.

### 1.11 AI boundary

Approved AI responsibilities:
- summarize dashboard/KPI patterns;
- explain an authorized KPI result;
- suggest possible causes as **hypotheses**, not verified facts;
- detect basic anomalies for human review.

AI MUST NOT:
- calculate or overwrite authoritative KPI values/statuses;
- edit KPI definitions, formulas, targets, or thresholds;
- acknowledge/resolve alerts on the Member’s behalf without an approved deterministic policy;
- grant permissions or approve transfers;
- automatically convert a Member comment/evidence into verified root cause;
- present a speculative cause as established fact.

AI output must be visibly distinct from deterministic KPI results and human-recorded root-cause/follow-up information.

### 1.12 MVP scope and regulatory wording

MVP includes role-scoped Member views, authorized alert acknowledgement, contextual comments, evidence submission, root-cause/follow-up visibility, basic notifications, and relevant performance/KPI information. Reports/export are available only where explicitly authorized.

Advanced personal analytics, social/team comparison, forecasting overlays, advanced benchmarking, scheduled email reports, and custom dashboard building are later-phase candidates unless separately approved.

Use the wording **“supports configurable controls relevant to regulatory requirements.”** Do not claim full GDPR/HIPAA compliance without evidence.

---


### 1.13 Approved v1.2 operational defaults

- A Member has one primary active Team. A transfer preserves membership history and does not permit self-assignment or self-selection of scope.
- Members may acknowledge only alerts explicitly permitted by authorization policy; Members cannot resolve alerts. They may view authorized root-cause/follow-up information, add contextual comments, and submit evidence.
- Member comments and evidence never modify KPI values, formulas, targets, observations, statuses, or verified root cause automatically.
- Evidence types are PDF/PNG/JPG/CSV/TXT, maximum 10 MB per file. Private storage, malware scanning, quarantine until scan passes, and versioned replacement are required. Default retention is 12 months after case resolution, subject to organization policy.
- Member report/export access is limited to own or explicitly authorized data and requires `EXPORT` permission. Exports use PDF summaries or CSV tables, synchronous up to 10,000 rows, asynchronous above that, with 15-minute download links and audit records.
- AI explanations are advisory; raw request payloads are not persisted after processing. Generated explanations and metadata follow the related record's retention policy.


## 2. Member role definition

### 2.1 Role purpose

The Member is the individual contributor or employee whose own or explicitly authorized KPI/performance information is presented in NUWERAA. The Member can understand performance, respond to relevant alerts, provide context, submit evidence, and view authorized root-cause/follow-up information. The Member does not administer the organization or determine KPI truth.

### 2.2 Scope resolution

The backend resolves a Member’s access from trusted records such as active role assignment, explicit scope assignment, Team membership, KPI assignment, and resource-level grants.

- A Member sees only their own records and other information explicitly authorized by policy.
- Being a member of one Team does not grant access to every Team or every employee in the organization.
- Knowing a record ID or changing a URL must not reveal another Member’s records.
- A Member cannot add themselves to a Team, select a different organization, or widen their own scope.
- When a Team membership or KPI assignment ends, access to current records must follow the approved retention/history policy.
- Access revocation must be enforced by the backend, not only by removing a navigation link.

### 2.3 Member operating principles

1. **Understand the result:** review KPI value, period, unit, target context, status, and freshness.
2. **Recognize data limitations:** `NO_DATA` and `STALE` describe unavailable/outdated data, not proven poor performance.
3. **Respond to alerts:** acknowledge authorized alerts and provide relevant context when useful.
4. **Provide evidence, not KPI overrides:** comments/evidence help humans investigate but do not change KPI truth.
5. **Read follow-up:** understand authorized root-cause and improvement/follow-up details.
6. **Respect scope:** do not access or infer other Members’ private information.
7. **Do not self-administer:** organization, role, scope, Team, KPI assignment, and target changes require authorized Admin/Super Admin workflows.
8. **Preserve auditability:** submitted context and evidence should be attributable and timestamped.

---

## 3. Member feature inventory

Feature IDs are stable. Every feature is limited to the Member’s own or explicitly authorized information and explicit permissions.

### 3.1 Authentication, MFA, profile, and session

| ID | Feature | Expected behavior |
|---|---|---|
| `MB-F-001` | Sign in | Authenticate an existing, enabled Member account. |
| `MB-F-002` | Mandatory MFA | Require a second factor; no password-only bypass. |
| `MB-F-003` | Invitation activation | Activate only a valid, unexpired, unrevoked invitation created by an authorized Admin. |
| `MB-F-004` | Secure session lifecycle | Support expiry, logout, and session revocation. |
| `MB-F-005` | Profile management | Update permitted personal profile fields only. |
| `MB-F-006` | Password recovery | Use a secure recovery flow without disclosing arbitrary account existence. |
| `MB-F-007` | MFA recovery | Use a controlled, audited recovery process; do not silently disable MFA. |
| `MB-F-008` | Access-denied handling | Return a safe error without revealing restricted resource existence or data. |
| `MB-F-009` | View assigned role/scope | Display safe account role/Team context as read-only information. |
| `MB-F-010` | Security notifications | Show relevant sign-in/session/security events according to policy. |
| `MB-F-011` | Session/device controls | Provide supported logout/session controls without allowing role or scope changes. |
| `MB-F-012` | Account status display | Show whether the account is pending activation, active, suspended, or deactivated where appropriate. |

### 3.2 Personal dashboard and KPI visibility

| ID | Feature | Expected behavior |
|---|---|---|
| `MB-F-013` | Personal dashboard | Show the Member’s own or explicitly authorized KPI/performance summary. |
| `MB-F-014` | Assigned KPI list | List approved KPIs assigned to the Member and visible under current permissions. |
| `MB-F-015` | KPI detail | Display deterministic value, unit, observation period, status, and safe metadata. |
| `MB-F-016` | Target context | Display the applicable target/threshold context where the Member is authorized to see it. |
| `MB-F-017` | Status display | Show ON_TRACK, WARNING, CRITICAL, NO_DATA, and STALE consistently. |
| `MB-F-018` | KPI trend | View own/authorized historical trend for supported periods. |
| `MB-F-019` | Observation history | View authorized past observations without editing or deleting them. |
| `MB-F-020` | Data freshness indicator | Show last-updated/availability context where available. |
| `MB-F-021` | Data-quality context | Show safe completeness/validity/freshness issue indicators relevant to the displayed KPI. |
| `MB-F-022` | KPI period/filter | Filter authorized KPI data by supported period, KPI, and status. |
| `MB-F-023` | Related alert links | Open alerts related to an authorized observation. |
| `MB-F-024` | AI dashboard summary | View an advisory summary of own/authorized KPI patterns, if enabled. |
| `MB-F-025` | Accessible explanations | Provide clear labels, status meaning, and useful empty/error states for KPI views. |
| `MB-F-026` | Scope-safe dashboard | Never show another Member’s data unless an explicit permission grants access. |

### 3.3 Alert visibility and acknowledgement

| ID | Feature | Expected behavior |
|---|---|---|
| `MB-F-027` | View authorized alerts | List alerts linked to the Member or otherwise explicitly authorized. |
| `MB-F-028` | Alert detail | Display lifecycle, relevant KPI observation, timestamps, and authorized follow-up context. |
| `MB-F-029` | Acknowledge alert | Transition an authorized OPEN alert to ACKNOWLEDGED when policy grants the action. |
| `MB-F-030` | Acknowledgement confirmation | Show the new state and timestamp after successful acknowledgement. |
| `MB-F-031` | Prevent duplicate acknowledgement | Handle concurrent/repeated requests safely and idempotently. |
| `MB-F-032` | Acknowledgement note | Add an optional contextual note if the approved workflow supports it. |
| `MB-F-033` | View acknowledgement history | View relevant acknowledgement actor/time history where permitted. |
| `MB-F-034` | View escalation status | See escalation state/history for an alert where authorized. |
| `MB-F-035` | View resolution status | See whether an authorized actor has resolved the alert and when. |
| `MB-F-036` | No alert resolution | Member cannot resolve/close alerts; backend denial is mandatory. |
| `MB-F-037` | Alert-to-KPI navigation | Navigate from alert to the related authorized KPI observation. |
| `MB-F-038` | Alert data context | Distinguish data-quality problems from performance-related alert context. |
| `MB-F-039` | Preserve KPI truth | Acknowledgement and comments never change KPI observation/status. |

### 3.4 Root-cause and follow-up visibility

| ID | Feature | Expected behavior |
|---|---|---|
| `MB-F-040` | View root-cause category | View the category recorded by an authorized human actor for an accessible alert. |
| `MB-F-041` | View root-cause note | Read authorized human-recorded root-cause context. |
| `MB-F-042` | View follow-up status | View current follow-up status and relevant progress notes where authorized. |
| `MB-F-043` | View improvement actions | View authorized improvement/follow-up actions relevant to the Member. |
| `MB-F-044` | View follow-up history | View prior status changes/history where permission allows. |
| `MB-F-045` | Distinguish AI hypothesis | See AI possible causes clearly separated from verified/human-recorded root-cause information. |
| `MB-F-046` | Add Member context | Add contextual information to an authorized KPI/alert/follow-up record where permitted. |
| `MB-F-047` | Correct own submitted context | Edit or append to own context only if policy permits; retain history when changed. |
| `MB-F-048` | No category administration | Cannot create, rename, deactivate, or configure root-cause categories. |
| `MB-F-049` | No follow-up ownership override | Cannot assign themselves as follow-up owner or alter another actor’s workflow authority unless explicitly allowed. |

### 3.5 Contextual comments and KPI context

| ID | Feature | Expected behavior |
|---|---|---|
| `MB-F-050` | Add contextual comment | Submit a comment to an authorized KPI, alert, or follow-up record. |
| `MB-F-051` | Add KPI context | Explain relevant circumstances for a KPI period without editing the KPI value. |
| `MB-F-052` | View own comments | View own submitted comments and their submission status. |
| `MB-F-053` | View authorized discussion | View other comments only when the record’s visibility policy allows it. |
| `MB-F-054` | Edit own comment | Edit only if the approved policy permits; preserve edit history or record a revision. |
| `MB-F-055` | Withdraw own comment | Withdraw/delete only if the approved retention policy permits; audit and preserve required history. |
| `MB-F-056` | Input validation | Enforce length limits, required fields, safe text handling, and prohibited-content controls as defined by policy. |
| `MB-F-057` | Timestamp and attribution | Record author, timestamp, related resource, and visibility scope. |
| `MB-F-058` | Prevent KPI mutation | Comments/context cannot write KPI observations, statuses, targets, formulas, or thresholds. |
| `MB-F-059` | Context visibility notice | Tell the Member which authorized roles can see the submitted context where feasible. |

### 3.6 Evidence submission and access

| ID | Feature | Expected behavior |
|---|---|---|
| `MB-F-060` | Upload supporting evidence | Upload evidence to an authorized alert/follow-up/context record when enabled. |
| `MB-F-061` | Validate file type | Accept only configured file types; reject disallowed types. |
| `MB-F-062` | Validate file size | Enforce configured per-file and per-request size limits. |
| `MB-F-063` | Malware/security scanning | Apply configured scanning/quarantine workflow before evidence becomes available. |
| `MB-F-064` | Upload status | Show pending scan, accepted, rejected, or failed status where applicable. |
| `MB-F-065` | View own evidence metadata | View metadata for evidence submitted by the Member. |
| `MB-F-066` | Access authorized evidence | View/download evidence only when current resource-level authorization permits it. |
| `MB-F-067` | Evidence description | Add a description/caption and link evidence to the intended authorized record. |
| `MB-F-068` | Remove/replace evidence | Remove/replace only if policy permits; preserve required audit/retention records. |
| `MB-F-069` | Protect evidence URLs | Do not expose permanent public URLs or allow access by guessing an ID. |
| `MB-F-070` | Evidence retention | Follow approved retention/deletion and access-expiry policies. |
| `MB-F-071` | Evidence audit | Audit upload, access, rejection, replacement, and deletion actions as required. |
| `MB-F-072` | Evidence is contextual only | Evidence cannot automatically change KPI truth or establish verified root cause. |

### 3.7 Activities, notifications, and reporting

| ID | Feature | Expected behavior |
|---|---|---|
| `MB-F-073` | View assigned activities | View Team activities/action items assigned or explicitly visible to the Member, if enabled. |
| `MB-F-074` | View activity detail | View title, description, owner, due date, status, and permitted comments. |
| `MB-F-075` | Submit activity progress | Update progress only if the approved activity workflow grants the Member that permission. |
| `MB-F-076` | Add activity comment | Add contextual activity comments where permitted. |
| `MB-F-077` | View activity due dates | Show due/overdue status without changing activity ownership or Team structure. |
| `MB-F-078` | In-app notifications | Receive relevant alerts, follow-up updates, evidence status, activities, and transfer/account notifications. |
| `MB-F-079` | Mark notification read | Mark own notification as read without changing the underlying alert or workflow state. |
| `MB-F-080` | Notification preferences | Set supported personal preferences but cannot suppress mandatory security notifications. |
| `MB-F-081` | View basic personal report | View basic reports for own/explicitly authorized KPI data where enabled. |
| `MB-F-082` | Export when authorized | Export only if explicit EXPORT permission is granted; otherwise remain view-only. |
| `MB-F-083` | Report scope and masking | Enforce field masking and resource filtering before report rendering/export. |
| `MB-F-084` | View own relevant history | View permitted history of own acknowledgement, comments, evidence, and workflow actions. |
| `MB-F-085` | Audit integrity boundary | Cannot edit/delete audit entries or historical KPI/alert/follow-up records. |

### 3.8 AI explanation and safe interpretation

| ID | Feature | Expected behavior |
|---|---|---|
| `MB-F-086` | Request KPI explanation | Request an explanation for an authorized KPI observation if the feature is enabled. |
| `MB-F-087` | View AI summary | View an accessible plain-language summary of the authorized result. |
| `MB-F-088` | View possible causes | View AI-suggested causes as hypotheses, not confirmed facts. |
| `MB-F-089` | View explanation context | Show the observation period, relevant target/configuration version, and safe supporting context where available. |
| `MB-F-090` | AI limitation notice | Clearly state that AI may be incomplete or incorrect and does not determine KPI truth. |
| `MB-F-091` | Keep human record separate | AI output is not automatically stored as a human root-cause note or Member comment. |
| `MB-F-092` | Prevent AI-driven mutation | AI responses cannot change KPI values/statuses, targets, alert lifecycle, permissions, or transfer decisions. |

**Version 1.3 AI parity clarification (no additional Member authority):** The Member may see an advisory summary of own/authorized KPI trends, an explanation of a deterministic observation, possible cause *hypotheses* and basic anomaly cues where enabled within existing scope. `NO_DATA`/`STALE` are never falsely called poor performance. AI cannot determine official root cause, edit human root-cause records or KPI truth, approve transfers, mutate alerts or see other Members' restricted data. Member **cannot** use organization-structure AI drafting/confirmation or Co-Super Admin invitation features. See cross-role AI matrix and test register.

### 3.9 Explicitly prohibited Member capabilities

| ID | Prohibited capability | Required enforcement |
|---|---|---|
| `MB-F-093` | Self-register into organization | No public organization enrollment flow; backend rejects unauthorized self-enrollment |
| `MB-F-094` | Self-select role/scope/Team | Role and scope are assigned by authorized invitation/admin workflow |
| `MB-F-095` | Create/invite users | No UI action and backend denial |
| `MB-F-096` | Create/edit/deactivate Team | Backend denial |
| `MB-F-097` | Change own role or permissions | Backend denial |
| `MB-F-098` | Change own organizational scope/Team | Backend denial; authorized Admin workflow required |
| `MB-F-099` | Edit KPI definitions/formulas | Backend denial |
| `MB-F-100` | Edit KPI assignments/targets/thresholds | Backend denial |
| `MB-F-101` | Edit KPI observation/status | Backend denial |
| `MB-F-102` | Manage data sources/mappings | Backend denial |
| `MB-F-103` | Approve/reject/direct transfer | Backend denial |
| `MB-F-104` | Manage root-cause categories | Backend denial |
| `MB-F-105` | Resolve alert | Backend denial for every Member route |
| `MB-F-106` | Access another Member’s private data | Backend scope/resource denial |
| `MB-F-107` | Delete audit/history | Backend denial |
| `MB-F-108` | Use AI to mutate business truth | AI/service and data layer must prevent it |

---

## 4. Member UI blueprint

### 4.1 Suggested navigation

1. **My Dashboard**
2. **My KPIs**
3. **My Alerts**
4. **Root Cause & Follow-up**
5. **My Context & Evidence**
6. **My Activities** (if enabled)
7. **Notifications**
8. **Reports** (only if authorized)
9. **Profile & Security**

Do not display Admin/Super Admin configuration navigation or Team Leader-only controls. UI visibility is not a substitute for backend authorization.

### 4.2 Required pages and IDs

| Page ID | Page | Required content/actions |
|---|---|---|
| `MB-UI-001` | Sign in/MFA | Sign-in, mandatory MFA, safe recovery entry points |
| `MB-UI-002` | Invitation activation | Validate invitation and complete account/MFA activation; no role/scope selection |
| `MB-UI-003` | My dashboard | Own/authorized KPI summary, alerts, freshness, and follow-up overview |
| `MB-UI-004` | My KPI list | Assigned KPIs, period/status filters, authorized target context |
| `MB-UI-005` | KPI detail | Value, unit, period, status, target version, freshness/quality, history |
| `MB-UI-006` | KPI history/trend | Authorized historical observations and supported period filters |
| `MB-UI-007` | My alerts | Authorized alert list and lifecycle state |
| `MB-UI-008` | Alert detail | Related KPI result, acknowledgement, root cause, follow-up, context/evidence |
| `MB-UI-009` | Acknowledge alert | Confirmation and optional note where supported |
| `MB-UI-010` | Root-cause/follow-up view | Human-recorded category/note, follow-up status, progress, AI hypotheses clearly separated |
| `MB-UI-011` | Add contextual comment | Related record, comment text, visibility notice, validation |
| `MB-UI-012` | KPI context form | Context tied to an authorized KPI/period without editing value/status |
| `MB-UI-013` | Evidence upload | Select file, add description, display scan/upload status |
| `MB-UI-014` | Evidence detail | Authorized metadata and secure file access |
| `MB-UI-015` | My activities | Assigned/visible activities, due dates, statuses if enabled |
| `MB-UI-016` | Activity detail | Activity context, permitted progress/comment actions |
| `MB-UI-017` | Notifications | Relevant alert, follow-up, evidence, activity, and security notifications |
| `MB-UI-018` | Basic report | Own/authorized data filters and export only if permitted |
| `MB-UI-019` | Profile/security | Permitted profile fields, MFA status, password/session controls |
| `MB-UI-020` | My history | Own permitted acknowledgement/comment/evidence/action history |
| `MB-UI-021` | AI explanation panel | Advisory explanation, possible causes, relevant context/limitations |
| `MB-UI-022` | Access denied | Safe error without revealing other Members’ data |

### 4.3 UI state and validation requirements

- Include loading, empty, success, validation-error, permission-denied, server-error, stale-data, unavailable-data, upload-pending, upload-rejected, and upload-failed states.
- Display `NO_DATA` and `STALE` as data availability/freshness states, not as negative performance verdicts.
- Show the observation period, unit, applicable target/configuration version, and last-updated timestamp where needed.
- Never provide editable formula, target, threshold, KPI status, role, scope, or Team controls to Members.
- Comments and evidence forms must identify the record receiving the input and show who may be able to see it where feasible.
- Evidence upload must show validation/scanning status; unapproved or quarantined files must not be presented as available evidence.
- Alert acknowledgement must show the resulting lifecycle state; it must not imply that the alert is resolved.
- Root-cause display must distinguish the human-recorded note from AI hypotheses and Member context.
- Do not expose permanent public evidence URLs, secret values, or other Members’ private information.
- If account/Team/KPI access is revoked, refresh cached data and deny subsequent API requests.

---

## 5. Member use-case inventory

### 5.1 Actors

- **Member** — primary actor.
- **Admin** — creates invitation and controls authorized account/scope assignments.
- **Team Leader** — monitors Team performance, acknowledges/escalates alerts, records root cause/follow-up, and reviews Member context/evidence.
- **Background Worker/Scheduler** — calculates KPI results, generates alerts, and checks acknowledgement timeouts.
- **AI Insights Service** — creates advisory summaries/explanations only.
- **Notification Service** — delivers authorized workflow notifications.
- **Protected Evidence Storage/Scanner** — stores and scans uploaded evidence if evidence upload is enabled.

### 5.2 Use cases

| ID | Use case | Primary actor | Preconditions/outcome |
|---|---|---|---|
| `MB-UC-001` | Activate invited account | Member | Valid invitation issued by authorized Admin; role/scope are server-assigned |
| `MB-UC-002` | Sign in with MFA | Member | Enabled account and mandatory MFA |
| `MB-UC-003` | View personal dashboard | Member | Only own/explicitly authorized data returned |
| `MB-UC-004` | View assigned KPI | Member | Approved KPI assignment and visibility permission |
| `MB-UC-005` | View KPI history | Member | Historical observations are authorized and immutable |
| `MB-UC-006` | View alert | Member | Alert is linked/explicitly authorized |
| `MB-UC-007` | Acknowledge alert | Member | Alert is OPEN and acknowledgement permission is present |
| `MB-UC-008` | View root cause/follow-up | Member | Authorized root-cause/follow-up record exists |
| `MB-UC-009` | Add contextual comment | Member | Comment permission for the target record |
| `MB-UC-010` | Submit KPI context | Member | Context is linked to an authorized KPI/period |
| `MB-UC-011` | Upload supporting evidence | Member | Evidence upload enabled and target record authorized |
| `MB-UC-012` | View evidence status | Member | Evidence belongs to Member or is explicitly visible |
| `MB-UC-013` | View improvement/follow-up details | Member | Visibility permission is present |
| `MB-UC-014` | View assigned activity | Member | Activity is assigned/visible under policy |
| `MB-UC-015` | Update activity progress | Member | Only if activity policy explicitly permits it |
| `MB-UC-016` | View notifications | Member | Notification recipient is the Member |
| `MB-UC-017` | View basic report | Member | Report limited to own/explicitly authorized information |
| `MB-UC-018` | Export report | Member | Explicit EXPORT permission is present |
| `MB-UC-019` | Request AI explanation | Member | Authorized KPI observation; AI response is advisory |
| `MB-UC-020` | View own action history | Member | History visibility policy allows access |
| `MB-UC-021` | Calculate KPI deterministically | Background Worker | Not a Member action; worker uses approved formula/configuration |
| `MB-UC-022` | Scan evidence | Evidence Scanner | Not a Member action; file access depends on scan/security policy |
| `MB-UC-023` | Generate AI explanation | AI Insights Service | Receives minimized authorized context and cannot mutate KPI truth |

### 5.3 Common preconditions

- Member account is enabled and mandatory MFA has been completed.
- Session is valid.
- Role, Team membership, KPI assignment, and resource-level grants are resolved server-side.
- The target resource is linked to the Member or explicitly authorized.
- The required permission is present.
- The requested lifecycle transition is valid.
- For evidence, the upload target and storage workflow are authorized and enabled.

### 5.4 Common postconditions

- Successful comments, acknowledgements, and evidence metadata are attributed and timestamped.
- Sensitive actions are audited.
- KPI values, formulas, targets, thresholds, and statuses remain unchanged by Member input.
- Alert acknowledgement does not imply resolution.
- Evidence is unavailable until required validation/scanning completes.
- Historical KPI, alert, follow-up, and audit records remain preserved.
- No out-of-scope Member data is returned by list/detail/export/AI endpoints.

---

## 6. Detailed workflows

### 6.1 Invitation activation and first sign-in

1. Admin creates an invitation for the Member and assigns the authorized organization/scope and exactly one primary active Team.
2. Backend generates a single-use invitation token with a 24-hour expiry, stores only a secure hash, and never returns the raw token in ordinary APIs.
3. Member opens the invitation link.
4. Backend validates token expiry, revocation, invitation status, and intended role/scope.
5. Member completes the configured account activation steps.
6. Member enrolls/confirms mandatory MFA.
7. Backend activates the account with the role/scope assigned by Admin; the Member cannot change these values during activation.
8. Backend records activation and audit events.
9. Member signs in using the required authentication and MFA flow.
10. Expired/revoked/reused tokens are rejected safely.

### 6.2 View a KPI and understand its status

1. Member opens My Dashboard or My KPIs.
2. Backend resolves the Member’s active identity, assignments, and visibility grants.
3. UI displays authorized KPI values, units, observation periods, status, target context, and safe freshness/quality metadata.
4. Member opens a KPI detail or history view.
5. Backend returns only the authorized observation/configuration references.
6. If the status is `NO_DATA` or `STALE`, UI explains that usable or current input is unavailable/outdated; it does not label the Member as a performance failure.
7. If the status is `WARNING` or `CRITICAL`, Member may review authorized context and related alerts.
8. Member may add contextual information or request an AI explanation if enabled.
9. No Member action changes the KPI observation/status/target/formula.

### 6.3 Acknowledge an alert

1. Member opens My Alerts and selects an accessible OPEN alert.
2. Backend checks the alert’s relationship to the Member, permission, and current lifecycle state.
3. UI shows related KPI context, alert state, and relevant root-cause/follow-up details if available.
4. Member selects Acknowledge and optionally enters a note if supported.
5. Backend performs a concurrency-safe transition from OPEN to ACKNOWLEDGED.
6. `acknowledged_by` and `acknowledged_at` are recorded and an audit event is written.
7. If the alert has already changed state, the API returns the current state without creating a duplicate transition.
8. UI confirms acknowledgement but clearly indicates that the alert is not necessarily resolved.
9. Team Leader/Admin workflows continue as required; Member cannot resolve alerts.

### 6.4 View root cause and follow-up

1. Member opens an authorized alert or follow-up view.
2. Backend validates resource-level visibility.
3. UI displays the human-recorded root-cause category/note and current follow-up status where available.
4. AI-generated possible causes are shown in a separate advisory area, not as confirmed root cause.
5. Member may view authorized improvement actions and progress notes.
6. If allowed, Member can add contextual comments or evidence to help the Team Leader investigate.
7. Member input does not replace the root-cause record or directly change KPI truth.
8. Access is filtered/masked and logged according to policy.

### 6.5 Add contextual comment or KPI context

1. Member opens an authorized KPI observation, alert, or follow-up record.
2. UI identifies the record and indicates its visibility scope.
3. Member enters contextual information.
4. Backend validates the Member’s permission, target resource, text length, and input safety.
5. Backend stores the comment/context with actor, timestamp, and related resource.
6. If editing is permitted, the system preserves revision history or records an audit event.
7. The comment becomes visible only to authorized roles under the record’s visibility policy.
8. The comment does not update KPI values, status, target, formula, or threshold.

### 6.6 Submit supporting evidence

1. Member opens an authorized alert/follow-up/context record and selects Add Evidence.
2. Backend validates resource access and whether evidence upload is enabled.
3. Member selects a file and adds an optional/required description.
4. Backend validates file type, size, upload authorization, and rate limits.
5. File is stored in protected storage with a non-public key.
6. Configured malware/security scanning runs; evidence remains pending/quarantined until accepted.
7. UI shows pending, accepted, rejected, or failed status.
8. On acceptance, authorized Team Leader/Admin users can access the evidence according to resource policy.
9. Evidence access/download is authorized per request and audited where required.
10. Evidence does not automatically establish root cause or modify KPI truth.

### 6.7 Request an AI explanation

1. Member selects Explain KPI for an authorized observation.
2. Backend validates scope and sends only the minimum necessary observation, applicable target/configuration version, safe data-quality context, and approved context to the AI module.
3. AI returns a plain-language summary and possible causes with limitations/uncertainty where feasible.
4. Backend validates output shape and prevents any response from being treated as a KPI mutation command.
5. UI shows the deterministic KPI value/status separately from the AI explanation.
6. Member may add separate contextual information if permitted.
7. AI output is not automatically saved as a human root-cause record and cannot change the alert lifecycle, target, formula, or observation.

### 6.8 Handle NO_DATA or STALE

1. Member opens a KPI with `NO_DATA` or `STALE`.
2. UI explains that data is unavailable or outdated and shows safe last-update/quality context if available.
3. Member does not treat the status alone as proof of poor performance.
4. Member may add context or use an available issue-reporting workflow.
5. Authorized Admin/Super Admin/data operators investigate source, mapping, and validation configuration.
6. Only ACTIVE sources with valid required inputs feed KPI processing.
7. A new valid observation is calculated deterministically; Member cannot manually set the status.

### 6.9 View/update an assigned activity (if enabled)

1. Member opens My Activities.
2. Backend returns only activities assigned/visible to the Member.
3. Member views description, due date, owner, status, and permitted comments.
4. If policy grants progress updates, Member submits a progress note/status.
5. Backend validates assignment and allowed transition, persists the update, and audits it.
6. Team Leader can review the progress and follow up.
7. Activity updates do not change KPI truth or Team membership.
8. If Member progress updates are not approved for MVP, the page is read-only.

---

## 7. Backend/API contract baseline

### 7.1 API conventions

- REST-style logical endpoints under `/api/v1`.
- Mandatory MFA for all Member accounts.
- Every protected endpoint enforces role + scope + permission server-side.
- Resolve Member identity from the authenticated principal; do not accept an arbitrary `memberId` as proof of ownership.
- Intersect all list filters with own/explicitly authorized resources.
- Validate lifecycle transitions and use concurrency controls for alert acknowledgement.
- Apply field masking before rendering/export and minimize AI context.
- Evidence storage must be protected; never return permanent public URLs.
- Do not expose raw invitation tokens, credentials, MFA recovery secrets, stack traces, or restricted fields.
- Sensitive mutations create audit events.
- The endpoint names below are logical proposals and may be adapted without weakening the policy.

### 7.2 Authentication, profile, dashboard

| Method | Logical endpoint | Purpose / authorization |
|---|---|---|
| `POST` | `/api/v1/auth/login` | Begin sign-in; MFA remains required |
| `POST` | `/api/v1/auth/mfa/verify` | Complete mandatory MFA |
| `POST` | `/api/v1/auth/logout` | End/revoke session |
| `GET` | `/api/v1/me` | Return current identity, role, safe profile, and scope summary |
| `PATCH` | `/api/v1/me/profile` | Update permitted personal profile fields only |
| `POST` | `/api/v1/auth/password-recovery` | Start safe recovery process |
| `POST` | `/api/v1/auth/mfa/recovery` | Controlled MFA recovery |
| `POST` | `/api/v1/invitations/activate` | Validate/activate invited Member account; role/scope remain server-assigned |
| `GET` | `/api/v1/member/dashboard` | Return own/explicitly authorized dashboard |
| `GET` | `/api/v1/member/notifications` | List notifications addressed to the Member |

### 7.3 KPI views and history

| Method | Logical endpoint | Purpose / authorization |
|---|---|---|
| `GET` | `/api/v1/member/kpis` | List assigned/visible KPIs |
| `GET` | `/api/v1/member/kpis/{kpiAssignmentId}` | View authorized assignment metadata |
| `GET` | `/api/v1/member/kpi-observations` | Query own/authorized observations |
| `GET` | `/api/v1/member/kpi-observations/{observationId}` | View observation, status, period, safe context |
| `GET` | `/api/v1/member/kpi-observations/{observationId}/history` | View authorized history |
| `GET` | `/api/v1/member/kpi-observations/{observationId}/data-quality` | View safe quality/freshness context |
| `POST` | `/api/v1/member/ai/kpi-explanations` | Request advisory explanation for authorized observation |

No Member endpoint may create/update KPI definitions, formulas, assignments, targets, thresholds, observations, or statuses.

### 7.4 Alerts, root cause, follow-up, context

| Method | Logical endpoint | Purpose / authorization |
|---|---|---|
| `GET` | `/api/v1/member/alerts` | List accessible alerts |
| `GET` | `/api/v1/member/alerts/{alertId}` | View authorized alert detail |
| `POST` | `/api/v1/member/alerts/{alertId}/acknowledge` | Acknowledge if explicitly permitted |
| `GET` | `/api/v1/member/alerts/{alertId}/root-cause` | View authorized human-recorded root cause |
| `GET` | `/api/v1/member/alerts/{alertId}/follow-up` | View authorized follow-up status/history |
| `GET` | `/api/v1/member/alerts/{alertId}/improvement-actions` | View authorized improvement/follow-up information |
| `GET` | `/api/v1/member/context` | List own/authorized contextual records |
| `POST` | `/api/v1/member/context` | Add contextual note linked to authorized resource |
| `PATCH` | `/api/v1/member/context/{contextId}` | Edit own context only if policy allows and history is preserved |
| `POST` | `/api/v1/member/alerts/{alertId}/comments` | Add a comment to an authorized alert |
| `GET` | `/api/v1/member/alerts/{alertId}/comments` | View comments allowed by visibility policy |

No Member route may resolve alerts or update another actor’s root-cause/follow-up record. Member context/comment/evidence routes remain limited to the Member’s own authorized submissions.

### 7.5 Evidence

| Method | Logical endpoint | Purpose / authorization |
|---|---|---|
| `POST` | `/api/v1/member/evidence/uploads` | Create authorized upload session/metadata |
| `POST` | `/api/v1/member/evidence/{evidenceId}/complete` | Complete upload and start validation/scanning |
| `GET` | `/api/v1/member/evidence` | List own/explicitly authorized evidence metadata |
| `GET` | `/api/v1/member/evidence/{evidenceId}` | View evidence metadata after authorization |
| `POST` | `/api/v1/member/evidence/{evidenceId}/access` | Obtain short-lived authorized access if supported |
| `POST` | `/api/v1/member/evidence/{evidenceId}/withdraw` | Withdraw/remove only if policy permits; audit and retention rules apply |

The exact upload mechanism depends on the chosen storage provider. Do not implement public permanent file URLs or trust client-supplied storage keys.

### 7.6 Activities, notifications, reports, audit

| Method | Logical endpoint | Purpose / authorization |
|---|---|---|
| `GET` | `/api/v1/member/activities` | List assigned/visible activities if enabled |
| `GET` | `/api/v1/member/activities/{activityId}` | View authorized activity detail |
| `POST` | `/api/v1/member/activities/{activityId}/progress` | Submit progress only if policy grants it |
| `POST` | `/api/v1/member/activities/{activityId}/comments` | Add permitted activity comment |
| `POST` | `/api/v1/member/notifications/{notificationId}/read` | Mark own notification as read |
| `PATCH` | `/api/v1/member/notification-preferences` | Update supported personal preferences |
| `GET` | `/api/v1/member/reports` | View basic own/authorized reports |
| `POST` | `/api/v1/member/exports` | Export only if explicit EXPORT permission is present |
| `GET` | `/api/v1/member/history` | View permitted own action history |
| `GET` | `/api/v1/member/audit-events` | Only if explicit permission/policy allows a limited view |

### 7.7 Standard error conditions

- `401 Unauthorized`: missing/invalid authentication or invalid session.
- `403 Forbidden`: role, scope, permission, MFA/session state, or policy denies the operation.
- `404 Not Found`: use consistently to avoid leaking resources outside Member scope.
- `409 Conflict`: alert already acknowledged, invalid lifecycle transition, upload state conflict, or stale revision.
- `413 Payload Too Large`: evidence upload exceeds configured size limit.
- `415 Unsupported Media Type`: disallowed evidence type.
- `422 Unprocessable Entity`: invalid comment, context, metadata, or workflow input.
- `429 Too Many Requests`: rate-limited authentication, comment, upload, export, or AI request.
- `500 Internal Server Error`: generic safe response; detailed diagnostics remain in protected logs.

---

## 8. Logical data model and integrity requirements

This is a logical mapping, not a final physical schema. Reuse shared domain entities across all role blueprints.

### 8.1 Member-relevant entities

| Entity | Important fields/relationships | Member rule |
|---|---|---|
| `User` | `id`, profile, status, auth fields | Can update only permitted profile fields |
| `RoleAssignment` | `user_id`, role, effective dates | Member cannot alter role |
| `ScopeAssignment` | `user_id`, scope, effective dates | Member cannot widen own scope |
| `TeamMembership` | `team_id`, `member_id`, start/end, status | Read own/relevant membership only; one primary active Team per Member; no direct changes |
| `KPIAssignment` | definition, target scope, effective dates | Read only when assigned/authorized |
| `KPIDefinition` | formula/version, unit, aggregation, status | Read-only metadata as permitted |
| `KPITarget` | assignment, target/thresholds, version/effective dates | Read-only context as permitted |
| `KPIObservation` | assignment, period, value, calculated_at | Deterministic result; never Member-edited |
| `KPIStatus` | assignment, period, optional observation, canonical status, config version | Derived only; supports `NO_DATA` without a usable observation |
| `KPIBreach` | observation, type, detected_at, config version | View relevant immutable detection events; alert resolution is separate |
| `Alert` | assignment/observation, lifecycle, escalation level | View/acknowledge only when permitted |
| `AlertAcknowledgement` or alert fields | actor, timestamp, note | Record Member acknowledgement and audit |
| `RootCauseCategory` | name, status, applicability | Read/select is not category administration |
| `RootCauseRecord` | alert, category, note, actor, timestamp/version | View authorized human record; Member context stays separate |
| `FollowUpRecord` | alert/root cause, status, notes, updated_by, timestamp | View authorized status/history |
| `MemberContext` | Member, related resource, body, visibility, created_at | Member can submit context within scope |
| `Comment` | actor, resource, body, revision metadata | Visibility and edit rules enforced server-side |
| `Evidence` | uploader, resource, storage key, type, size, scan status | Protected storage and resource-level access |
| `TeamActivity` | Team, owner, due date, status | View assigned/visible records; progress only if permitted |
| `ActivityComment` | activity, actor, body, timestamp | Add only if authorized |
| `Notification` | recipient, type, resource, status, created_at | Member reads/updates own notification state |
| `ReportExport` | actor, scope, filters, format, created_at | Export requires explicit permission and masking |
| `AIInsight` | input references, summary, limitations, created_at | Advisory only; no KPI mutation |
| `AuditEvent` | actor, action, resource, metadata, timestamp | View only if explicitly permitted; cannot edit/delete |

### 8.2 Integrity rules

1. Member identity must come from the authenticated principal, not an arbitrary client-provided ID.
2. All resources must be checked against the Member’s current own/explicitly authorized scope.
3. Members cannot self-register into an organization or choose role/scope/Team during activation.
4. Member APIs cannot create/change role assignments, scope assignments, Team memberships, or KPI assignments.
5. KPI observations/statuses are written by the deterministic KPI processing service.
6. Member context/comments/evidence must not update KPI truth.
7. Alert acknowledgement must validate current state and be concurrency-safe.
8. Acknowledgement does not imply resolution.
9. Root-cause records remain attributable to their human author; Member context is a separate record type or clearly separated field with its own attribution.
10. Evidence must be stored with non-public identifiers and protected resource access.
11. Evidence is not exposed until required validation/security scanning is complete.
12. Report/export and AI endpoints must filter data to the Member’s scope and apply field masking.
13. AI output must not be executed as an instruction to mutate business data.
14. Ordinary Member actions cannot delete audit events, KPI observations, or historical alert/follow-up records.
15. Access revocation must apply to direct API calls, downloads, and cached data according to the session/cache policy.

---

## 9. Member authorization matrix

| Resource/action | Super Admin | Admin | Team Leader | Member |
|---|---|---|---|---|
| Create/invite Member | Not the ordinary workflow; explicit override only if separately approved | Within assigned scope | **Forbidden** | **Forbidden** |
| Self-register into organization | Not applicable to ordinary admin workflow | Not applicable | Not applicable | **Forbidden** |
| Change own role/scope/Team | Not via self-service; controlled bootstrap/recovery only | Forbidden for own account; may change assigned users only within scope | **Forbidden** | **Forbidden** |
| View KPI definitions/formulas | Organization-wide as authorized | Read-only | Read-only | Read-only only if needed/authorized |
| Edit KPI definitions/formulas | Allowed under KPI governance | **Forbidden** | **Forbidden** | **Forbidden** |
| Assign KPI/set target | Organization-wide governance | Permitted scope-level assignment/targets | **Forbidden** | **Forbidden** |
| View KPI results | Organization-wide as authorized | Assigned scope | One active assigned Team | Own/explicitly authorized |
| Acknowledge alert | As policy permits | As policy permits | Assigned Team when authorized | Own/explicitly authorized alert when permitted |
| Resolve alert | Allowed organization-wide with UPDATE permission, reason, and required follow-up complete | Allowed within assigned scope with UPDATE permission, reason, and required follow-up complete | Allowed within active Team with UPDATE permission, reason, and required follow-up complete | Forbidden |
| Record root cause | Oversight | Category governance/oversight | Primary operational responsibility | Context only; not authoritative root-cause owner |
| View root cause/follow-up | Organization-wide as authorized | Assigned scope | Assigned Team | Own/explicitly authorized records |
| Add contextual comment | As policy permits | As policy permits | As policy permits | Authorized records only |
| Submit evidence | As policy permits | As policy permits | As policy permits | Authorized records only |
| Manage connector-wide policy/secrets and source lifecycle | Organization-wide policy | **Forbidden; may request changes from Super Admin** | **Forbidden** | **Forbidden** |
| Manage permitted source mappings/quality configuration | Organization-wide policy | Within assigned scope only when explicitly authorized | **Forbidden** | **Forbidden** |
| View authorized source health/quality context | Organization-wide as authorized | Assigned scope only | Safe context only when authorized | Safe context only when authorized |
| Request/approve transfer | As policy permits | Approve/reject or direct transfer when authorized | Request only | No transfer authority in baseline |
| Create/manage Team activity | As policy permits | As policy permits | Assigned Team | View; progress/comment only if approved |
| Export report | Authorized scope | Authorized scope | Explicit EXPORT permission | Explicit EXPORT permission |
| View audit | Organization-wide according to policy | Relevant scope/permission | Relevant operational history if permitted | Limited own history only if permitted |

“Allowed” never means unbounded access. Backend scope, permission, lifecycle, and data policy checks always apply.

---

**Version 1.3 cross-role authorization boundary:** Member's own KPI/AI/evidence permissions remain the v1.2 role rules. Member never inherits Team Leader personally assigned KPI data merely because both are members of the same organizational unit; any explicit authorized shared view needs the existing VIEW/Scope policy. Admin coverage and Co-Super Admin creation do not change Member self-service permissions; Member cannot grant coverage or invite privileged roles, and cannot confirm AI-generated organization structure.

## 10. Security, audit, and privacy requirements

### 10.1 Backend authorization sequence

For each protected read/write/export/comment/evidence/AI request:

1. authenticate the principal and validate session;
2. confirm account is enabled and mandatory MFA is satisfied;
3. resolve role and active scope/Team membership from trusted server-side records;
4. load the target resource and establish its relationship to the Member;
5. evaluate the required permission;
6. validate lifecycle and allowed state transition;
7. apply field-level filtering/masking;
8. execute the operation transactionally where needed;
9. write an audit event for sensitive actions;
10. return only authorized fields or an authorized file stream.

Never trust client-provided Member IDs, Team IDs, hidden form fields, or UI visibility alone.

### 10.2 Audit events required at minimum

Audit:
- invitation activation and relevant authentication/MFA security events;
- alert acknowledgement;
- comment/context creation and permitted edits/withdrawals;
- evidence upload, scan rejection, access, replacement, and withdrawal/deletion where required;
- activity progress updates where enabled;
- report generation/export;
- profile/security changes and MFA recovery;
- AI explanation requests if required by the approved audit/privacy policy.

Recommended fields: actor ID, role, action, resource type/ID, timestamp, outcome, correlation/request ID, scope, and minimal before/after metadata. Never store passwords, raw tokens, MFA secrets, unnecessary evidence content, or raw connector secrets in audit payloads.

### 10.3 Evidence and privacy safeguards

- Store evidence outside public static paths or in protected object storage.
- Use authenticated resource access or short-lived authorized links.
- Enforce configured file-type and size limits.
- Scan uploaded files for malware/security risks according to the approved policy.
- Quarantine rejected/pending files and prevent unauthorized downloads.
- Check authorization for evidence metadata and the actual file bytes.
- Apply data minimization to AI inputs; do not send unrelated Member records.
- Let the Member know who can see a comment/evidence item where feasible.
- Define retention, deletion, and legal-hold behavior before production use.
- Use generic errors where detailed errors would disclose other Members’ records.
- Rate-limit authentication, recovery, uploads, comments, exports, and AI requests.

### 10.4 Required security tests

- Member cannot access another Member’s data by changing a URL/body ID.
- Member cannot self-register or change role/scope/Team during activation.
- Member cannot invite users, create Teams, or manage membership.
- Member cannot edit KPI definitions, formulas, assignments, targets, thresholds, observations, or statuses.
- Member cannot read another Member’s private context/evidence without explicit authorization.
- Member cannot resolve alerts.
- Acknowledgement is valid only for authorized alerts and valid lifecycle state.
- Duplicate acknowledgement requests do not create inconsistent lifecycle history.
- Comments/evidence cannot mutate KPI truth.
- Evidence is not accessible before required scanning/acceptance.
- Permanent public evidence URLs are not exposed.
- AI requests filter scope and AI output cannot mutate data.
- Exports require explicit permission and enforce masking.
- Revoked membership/permission stops authorizing future API and file requests.
- Audit history cannot be edited/deleted through ordinary Member endpoints.
- `NO_DATA`/`STALE` are not shown as automatic performance failures.

---

## 11. UML diagram source inventory

PlantUML source below is a baseline. Adjust layout without changing role boundaries. Use `«include»` and `«extend»` only where justified; do not add unjustified relationships.

### 11.1 Member use-case diagram

```plantuml
@startuml
left to right direction
actor Member
actor Admin
actor "Team Leader" as TL
actor "Background Worker" as Worker
actor "AI Insights Service" as AI
actor "Evidence Scanner" as Scanner

rectangle NUWERAA {
  usecase "Activate invited account" as UC1
  usecase "Sign in with MFA" as UC2
  usecase "View personal dashboard" as UC3
  usecase "View assigned KPI/history" as UC4
  usecase "View authorized alert" as UC5
  usecase "Acknowledge alert" as UC6
  usecase "View root cause/follow-up" as UC7
  usecase "Add contextual comment" as UC8
  usecase "Submit supporting evidence" as UC9
  usecase "View assigned activity" as UC10
  usecase "View basic report" as UC11
  usecase "Export if authorized" as UC12
  usecase "Request AI explanation" as UC13
  usecase "Calculate KPI deterministically" as UC14
  usecase "Scan uploaded evidence" as UC15
}
Member --> UC1
Member --> UC2
Member --> UC3
Member --> UC4
Member --> UC5
Member --> UC6
Member --> UC7
Member --> UC8
Member --> UC9
Member --> UC10
Member --> UC11
Member --> UC12
Member --> UC13
Worker --> UC14
Scanner --> UC15
AI --> UC13
Admin --> UC1 : issues invitation
TL --> UC7 : records root cause/follow-up
TL --> UC8 : reviews Member context
note bottom of UC8
Comments provide context only;
they do not change KPI truth.
end note
note bottom of UC9
Evidence is protected and scanned
according to the approved policy.
end note
note bottom of UC13
AI may explain authorized KPI observations and possible causes;
all output is advisory. Member cannot confirm AI organization
structure, grant roles, or write official root cause/KPI status.
end note
@enduml
```

### 11.2 Invitation activation activity diagram

```plantuml
@startuml
start
:Member opens invitation link;
:Backend validates token and invitation status;
if (Valid, unexpired, not revoked?) then (yes)
  :Load server-assigned role, organization, scope, Team;
  :Member completes activation steps;
  :Enroll/confirm mandatory MFA;
  if (Activation requirements pass?) then (yes)
    :Activate account with assigned role/scope;
    :Record activation and audit event;
    :Allow sign-in with MFA;
  else (no)
    :Keep account inactive and show safe error;
  endif
else (no)
  :Reject token without revealing sensitive details;
endif
stop
@enduml
```

### 11.3 Alert acknowledgement activity diagram

```plantuml
@startuml
start
:Member opens authorized alert;
:Backend checks Member/resource scope;
if (Authorized and permitted?) then (yes)
  :Check current alert lifecycle;
  if (Alert is OPEN?) then (yes)
    :Member confirms acknowledgement;
    :Transition OPEN to ACKNOWLEDGED;
    :Record acknowledged_by and acknowledged_at;
    :Write audit event;
    :Display acknowledgement result;
    :Keep alert open until authorized resolution;
  else (no)
    :Return current state; prevent duplicate transition;
  endif
else (no)
  :Deny request safely;
endif
stop
@enduml
```

### 11.4 Context and evidence submission sequence

```plantuml
@startuml
actor Member
participant UI
participant "REST API" as API
participant "Authorization Service" as AuthZ
database PostgreSQL as DB
participant "Protected Evidence Storage" as Storage
participant "File Scanner" as Scanner

Member -> UI: Add context/evidence
UI -> API: Submit context or upload metadata
API -> AuthZ: Validate Member + resource scope
AuthZ --> API: Allow/deny
alt context submission allowed
  API -> DB: Store attributed context and audit
  DB --> API: Context ID
  API --> UI: Saved status
else evidence upload allowed
  API -> DB: Create pending evidence record
  API -> Storage: Store file using protected key
  Storage --> API: Storage reference
  API -> Scanner: Scan file
  Scanner --> API: Accepted/rejected result
  API -> DB: Update scan status + audit
  API --> UI: Upload/scan status
else denied
  API --> UI: Safe authorization error
end
@enduml
```

### 11.5 AI explanation sequence

```plantuml
@startuml
actor Member
participant UI
participant "REST API" as API
participant "Authorization Service" as AuthZ
database PostgreSQL as DB
participant "AI Insights Service" as AI

Member -> UI: Request KPI explanation
UI -> API: POST AI explanation request
API -> AuthZ: Validate resource scope + VIEW
AuthZ --> API: Allow/deny
alt allowed
  API -> DB: Load authorized observation/configuration version
  DB --> API: Minimized context
  API -> AI: Explain result; no mutation permission
  AI --> API: Summary + hypotheses + limitations
  API -> API: Validate response and prevent mutation
  API --> UI: Advisory explanation + deterministic result
else denied
  API --> UI: Safe 403/404 response
end
note over UI,AI
AI output cannot update KPI value/status,
target, alert lifecycle, or transfer decision.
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
  name
  status
}
class TeamMembership {
  team_id
  member_id
  start_at
  end_at
}
note right of TeamMembership
At most one primary active Team per Member.
Keep ended memberships for history.
end note
class KPIAssignment {
  id
  kpi_definition_id
  target_type
  target_id
}
class KPIDefinition {
  id
  formula_version
  status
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
class MemberContext {
  id
  member_id
  resource_id
  body
  created_at
}
class Comment {
  id
  actor_id
  resource_id
  body
  created_at
}
class Evidence {
  id
  uploader_id
  resource_id
  storage_key
  scan_status
}
class TeamActivity {
  id
  team_id
  owner_id
  due_at
  status
}
class Notification {
  id
  recipient_id
  type
  status
}
class AIInsight {
  id
  observation_id
  created_at
}
class AuditEvent {
  id
  actor_id
  action
  created_at
}

User "1" -- "*" TeamMembership
Team "1" -- "*" TeamMembership
KPIDefinition "1" -- "*" KPIAssignment
KPIAssignment "1" -- "*" KPITarget
KPIAssignment "1" -- "*" KPIObservation
KPIAssignment "1" -- "*" KPIStatus : status by period
KPIObservation "0..1" -- "0..1" KPIStatus : optional usable observation
KPIObservation "1" -- "*" KPIBreach
KPIAssignment "1" -- "*" Alert
KPIObservation "0..1" -- "*" Alert : observation context
KPIBreach "0..1" -- "*" Alert : may trigger
Alert "1" -- "*" RootCauseRecord
Alert "1" -- "*" FollowUpRecord
User "1" -- "*" MemberContext
User "1" -- "*" Comment
User "1" -- "*" Evidence : uploader
Team "1" -- "*" TeamActivity
User "1" -- "*" TeamActivity : owner
User "1" -- "*" Notification : recipient
KPIObservation "1" -- "*" AIInsight
User "1" -- "*" AuditEvent : actor

note right of MemberContext
Context is not authoritative KPI data.
end note
note right of Evidence
Protected storage; access is
checked for every retrieval.
end note
@enduml
```

### 11.7 Alert state machine

```plantuml
@startuml
[*] --> OPEN : deterministic alert created
OPEN --> ACKNOWLEDGED : authorized acknowledgement
ACKNOWLEDGED --> RESOLVED : Team Leader/Admin/Super Admin within scope + UPDATE
RESOLVED --> [*]
note right of ACKNOWLEDGED
Member cannot resolve alerts.
RESOLVED is reachable only after ACKNOWLEDGED.
Resolution requires a reason and any required follow-up must be COMPLETED.
end note
@enduml
```

### 11.8 Component diagram

```plantuml
@startuml
component "React Member UI" as UI
component "REST API / Modular Monolith" as API
component "Authentication + MFA" as Auth
component "Authorization (Role+Scope+Permission)" as AuthZ
component "Member Dashboard/KPI Read Module" as KPI
component "Alert/Acknowledgement Module" as Alerts
component "Context/Comment Module" as Context
component "Evidence Module" as Evidence
component "Activity Read/Progress Module" as Activities
component "Reports/Export Module" as Reports
component "Notification Module" as Notify
component "Audit Module" as Audit
component "AI Insights Module" as AI
component "Background Worker/Scheduler" as Worker
database "PostgreSQL" as DB
component "Protected Evidence Storage" as Storage
component "File Scanner" as Scanner

UI --> API
API --> Auth
API --> AuthZ
API --> KPI
API --> Alerts
API --> Context
API --> Evidence
API --> Activities
API --> Reports
API --> Notify
API --> Audit
API --> AI
KPI --> DB
Alerts --> DB
Context --> DB
Evidence --> DB
Evidence --> Storage
Evidence --> Scanner
Activities --> DB
Reports --> DB
Notify --> DB
Audit --> DB
AI --> DB : authorized/minimized context
Worker --> DB
Worker --> KPI
Worker --> Alerts
@enduml
```

### 11.9 Deployment diagram

```plantuml
@startuml
node "Client Device" {
  artifact "Browser / Member UI"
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
  node "Evidence Processing" {
    artifact "Upload Handler / Scanner"
  }
}
database "PostgreSQL" as DB
node "Protected Evidence Storage" as Storage
cloud "Notification Provider" as Notify
cloud "Organization Data Sources" as Sources

"Browser / Member UI" --> "Modular Monolith REST API" : HTTPS
"Modular Monolith REST API" --> DB : private connection
"Worker/Scheduler" --> DB : private connection
"Worker/Scheduler" --> Sources : authorized ingestion
"Modular Monolith REST API" --> "AI Insights module/service" : minimized context
"Upload Handler / Scanner" --> Storage : protected file operations
"Upload Handler / Scanner" --> DB : evidence metadata/status
"Modular Monolith REST API" --> Notify
@enduml
```

---

## 12. Acceptance criteria

### 12.1 Authentication and account activation

- [ ] Member cannot self-register into an organization.
- [ ] Invitation activation requires a valid, unexpired, unrevoked invitation.
- [ ] Member cannot change role, organization, scope, or Team during activation.
- [ ] Mandatory MFA is required before protected access.
- [ ] Disabled accounts and revoked sessions are rejected.

### 12.2 Scope and KPI visibility

- [ ] Dashboard, KPI, alert, context, evidence, report, and history responses are server-filtered to own/explicitly authorized records.
- [ ] Changing a resource ID cannot reveal another Member’s records.
- [ ] Member cannot edit KPI definitions, formulas, assignments, targets, thresholds, observations, or statuses.
- [ ] `NO_DATA` and `STALE` are distinct from performance failure.
- [ ] Historical observations preserve their calculation/configuration versions.

### 12.3 Alerts and follow-up

- [ ] Member can acknowledge an authorized OPEN alert where permission is granted.
- [ ] Acknowledgement records actor/time and does not resolve the alert.
- [ ] Member can view authorized root-cause/follow-up details.
- [ ] Member comments remain contextual and do not change KPI truth.
- [ ] AI possible causes are separated from human-recorded root cause.

### 12.4 Evidence and context

- [ ] Member can submit evidence only to an authorized record.
- [ ] File type/size and security scanning policy is enforced.
- [ ] Evidence remains inaccessible until required checks pass.
- [ ] Evidence is not served from a permanent public URL.
- [ ] Evidence/context cannot directly alter KPI values/statuses.
- [ ] Comments/evidence are attributed and audited according to policy.

### 12.5 Reporting, AI, and audit

- [ ] Report/export endpoints enforce scope and field masking.
- [ ] Export is unavailable unless explicit EXPORT permission is granted.
- [ ] AI explanations are advisory and cannot mutate KPI truth.
- [ ] Member cannot edit/delete historical KPI, alert, follow-up, or audit records.
- [ ] Revoked access stops subsequent API and evidence retrieval.

---

## 13. Test inventory

### 13.1 Positive tests

1. Member activates a valid invitation without changing assigned role/scope.
2. Member signs in and completes MFA.
3. Member views their dashboard and assigned KPI results.
4. Member opens KPI history and sees period/unit/status/target context.
5. Member sees NO_DATA/STALE as availability/freshness states.
6. Member views an authorized alert.
7. Member acknowledges an authorized OPEN alert.
8. Member views human-recorded root cause and follow-up.
9. Member adds contextual comment to an authorized record.
10. Member submits KPI context without changing the observation.
11. Member uploads evidence and sees scanning status.
12. Accepted evidence is available only to authorized viewers.
13. Member views assigned activity where the feature is enabled.
14. Member submits activity progress only when permission is granted.
15. Member views relevant notifications and marks own notification read.
16. Member requests an AI explanation for an authorized observation.
17. Member views a basic report for own/authorized data.
18. Member views permitted own action history.

### 13.2 Negative/security tests

1. Member attempts public self-registration into an organization.
2. Member attempts to change role/scope/Team during invitation activation.
3. Member uses another Member’s ID in dashboard/KPI APIs.
4. Member attempts to create/invite a user.
5. Member attempts to create/edit a Team or alter membership.
6. Member attempts to edit KPI formula/definition.
7. Member attempts to change KPI target/threshold/assignment.
8. Member attempts to update an observation/status directly.
9. Member acknowledges an alert outside scope.
10. Member attempts to resolve an acknowledged alert → backend denial; alert lifecycle remains unchanged.
11. Member attempts to edit a root-cause record owned by a Team Leader.
12. Member attempts to create/rename a root-cause category.
13. Member uploads a disallowed file type or oversized file.
14. Member tries to access evidence before scanning completes.
15. Member guesses another Member’s evidence ID or URL.
16. Member submits HTML/script or oversized text in a comment.
17. Member attempts to use comment/evidence payload to alter KPI truth.
18. Member requests AI explanation for an out-of-scope observation.
19. AI output attempts to mutate KPI status or alert lifecycle.
20. Member exports data without EXPORT permission.
21. Member attempts to view another Member’s private comments/context.
22. Revoked membership still grants access through cached data.
23. Member attempts to edit/delete audit or historical KPI records.
24. Duplicate acknowledgement requests race; lifecycle remains consistent.
25. Member tries to change notification preferences to suppress mandatory security events.

### 13.2.1 Version 1.3 Member AI and privileged-access denial tests

| ID | Scenario | Expected result |
|---|---|---|
| `MB-T-109` | AI personal KPI summary/explanation/basic anomaly cues | Only own/authorized records, clearly advisory; no KPI/status mutation |
| `MB-T-110` | View AI root-cause hypothesis and submit human comment | Explanation remains hypothesis; only Member comment is recorded |
| `MB-T-111` | Member attempts to request another Team Leader's personal KPI or AI context | Authorization denial before AI call |
| `MB-T-112` | Member calls Co-Super Admin invitation, temporary coverage or AI structure endpoint | Authorization denial and audit as required |
| `MB-T-113` | MFA absent/expired or repeated recovery code | No authorized session or data access |

### 13.3 Test levels

- **Unit:** identity-to-scope resolver, permission evaluator, alert transition validation, comment validation, evidence metadata validation, export masking, AI output boundary.
- **Integration:** API + PostgreSQL, evidence storage/scanner, audit creation, notification updates, AI context minimization.
- **End-to-end:** invitation activation/MFA, dashboard, alert acknowledgement, root-cause/follow-up view, comment/evidence submission, AI explanation.
- **Security:** IDOR/BOLA, privilege escalation, file upload abuse, public URL exposure, scope escape, masking, audit tampering, MFA bypass.
- **Data correctness:** deterministic KPI display, target version context, NO_DATA/STALE semantics, AI/human separation.

---

## 14. Cross-role handoffs and dependencies

| Handoff | From | To | Contract |
|---|---|---|---|
| Member onboarding | Admin | Member | Admin invites and assigns role/scope/Team; Member activates but cannot self-select |
| KPI governance | Super Admin | Admin/Member | Super Admin governs definitions/formulas; Admin assigns KPI/targets; Member views authorized results |
| KPI processing | Worker | Member | Worker validates data and calculates KPI deterministically; Member sees only authorized output |
| Alert acknowledgement | Worker/Admin/Team Leader | Member | Member may acknowledge an authorized alert; acknowledgement does not equal resolution |
| Root cause/follow-up | Team Leader | Member | Team Leader records human cause/follow-up; Member views authorized details and contributes context |
| Context/evidence | Member | Team Leader/Admin | Member submits context/evidence; authorized operators review it; it never directly changes KPI truth |
| Transfer | Team Leader | Admin | Team Leader requests transfer; Admin decides; Member cannot change own Team |
| Source/data-quality issue | Worker/source | Authorized operator → Member view | Member sees safe data-quality context; cannot change source configuration |
| AI explanation | KPI engine | Member | AI explains authorized deterministic results; output is advisory |
| Audit | Member/services | Authorized reviewers | Sensitive actions are logged; Member cannot alter audit evidence |

### 14.1 Shared service dependencies

The Member implementation depends on:
- authentication, mandatory MFA, secure invitation activation, and session revocation;
- dynamic organization hierarchy and explicit Team membership;
- central backend authorization using Role + Scope + Permission;
- KPI definition/assignment/target/observation/status/breach separation;
- source lifecycle, raw-data validation, semantic mapping, and deterministic KPI calculation;
- alert lifecycle and acknowledgement concurrency control;
- root-cause/follow-up records and visibility rules;
- protected evidence storage/scanning if evidence upload is enabled;
- notification delivery, report masking, AI advisory boundary, and audit logging.

Do not implement independent authorization logic in each Member page. Reuse common backend policy services and tests.

---

## 15. Requirements traceability

| Requirement group | Feature IDs | Main UI pages | Main APIs | Key tests |
|---|---|---|---|---|
| Authentication/MFA | `MB-F-001`–`MB-F-012` | `MB-UI-001`, `MB-UI-002`, `MB-UI-019` | `/auth/*`, `/me`, `/invitations/activate` | MFA bypass, role/scope tampering |
| Dashboard/KPI | `MB-F-013`–`MB-F-026` | `MB-UI-003`–`MB-UI-006` | `/member/dashboard`, `/member/kpis`, `/member/kpi-observations` | scope filtering, KPI immutability |
| Alerts | `MB-F-027`–`MB-F-039` | `MB-UI-007`–`MB-UI-009` | `/member/alerts/*` | acknowledgement lifecycle, IDOR |
| Root cause/follow-up | `MB-F-040`–`MB-F-049` | `MB-UI-008`, `MB-UI-010` | `/root-cause`, `/follow-up` | visibility, AI/human separation |
| Context/comments | `MB-F-050`–`MB-F-059` | `MB-UI-011`, `MB-UI-012` | `/member/context`, `/comments` | validation, no KPI mutation |
| Evidence | `MB-F-060`–`MB-F-072` | `MB-UI-013`, `MB-UI-014` | `/member/evidence/*` | file scanning, private URL access |
| Activities/notifications/reports | `MB-F-073`–`MB-F-085` | `MB-UI-015`–`MB-UI-020` | `/activities`, `/notifications`, `/reports`, `/exports` | permission, masking, audit |
| AI | `MB-F-086`–`MB-F-092` | `MB-UI-021` | `/member/ai/kpi-explanations` | AI cannot mutate KPI truth |
| Forbidden capabilities | `MB-F-093`–`MB-F-108` | All relevant pages/APIs | No privileged mutation endpoints | privilege escalation tests |

| v1.3 AI/MFA compatibility and privileged-feature denials | Existing `MB-F-001`–`MB-F-012`, `MB-F-086`–`MB-F-108` | Own KPI/AI panel, denied state | `/member/ai/kpi-explanations`, `/auth/*` | `MB-T-109`–`MB-T-113`, `AI-T-06`–`AI-T-10` |

---

**Traceability row above extends the §15 table; no extra Member permission is granted.**

## 16. Preserved Version 1.2 Member role and Version 1.3 integration

The 15 decision groups are **closed for Version 1.2** and are recorded in `NUWERAA_00_Decision_Log_v1.2.md`. Members may acknowledge permitted alerts but cannot resolve them; may view authorized root-cause/follow-up information and submit context/evidence; and cannot change KPI truth, roles, scopes, Teams, KPI configuration, or source configuration.

### Provider-neutral implementation selections

Email and AI providers, hosting and secret-management products, connector catalogue, and per-source quality thresholds are deployment/configuration selections. Member access remains restricted to own or explicitly authorized resources regardless of these choices.

### Decisions outside the approved 15 groups

Any additional profile fields, activity-progress behavior, or expanded historical visibility must use existing least-privilege rules and a versioned project change approval. This section does not re-open the approved v1.2 decisions.

---


## 17. Cross-blueprint consistency checklist

Use this checklist as a regression suite for future changes; the Version 1.2 baseline has been cross-validated across all four documents:

- [ ] Canonical roles are Super Admin, Admin, Team Leader, and Member.
- [ ] Only Super Admin creates/invites Admins.
- [ ] Admin creates/invites Team Leaders and Members within assigned scope.
- [ ] Member cannot self-register into an organization or self-select role/scope/Team.
- [ ] MFA is mandatory for all four roles.
- [ ] Authorization is Role + Scope + Permission and is enforced at backend/API/query layer.
- [ ] Organization structure is dynamic: Organization → OrganizationUnit(parent/child) → Team.
- [ ] KPI entities remain separate: KPIDefinition, KPIAssignment, KPITarget, KPIObservation, KPIStatus, KPIBreach.
- [ ] Canonical statuses remain ON_TRACK, WARNING, CRITICAL, NO_DATA, STALE.
- [ ] WARNING/CRITICAL are not automatically TARGET_MISSED.
- [ ] Effective-dated/versioned target configuration preserves historical interpretation.
- [ ] Data sources are organization-owned and access is separately scoped.
- [ ] Only ACTIVE sources feed KPI processing and activation gates are consistent.
- [ ] Data-quality problems are not confused with poor business performance.
- [ ] Alert lifecycle is OPEN → ACKNOWLEDGED → RESOLVED; acknowledgement is not resolution.
- [ ] Team Leader records root cause/follow-up; Admin manages permitted category configuration.
- [ ] Member may acknowledge permitted alerts, view root cause/follow-up, add context, and submit evidence.
- [ ] Member context/evidence never directly changes KPI truth.
- [ ] AI possible causes are hypotheses and AI never changes deterministic KPI truth.
- [ ] Member cannot administer users, Teams, KPI definitions, targets, or data sources.
- [ ] Reports/export are permission- and scope-filtered with field masking.
- [ ] Evidence is protected, scanned according to policy, and resource-authorized.
- [ ] “Review Configuration” uses Review Permissions, Review Data Access, Review KPI Access.
- [ ] Regulatory wording avoids unsupported full-compliance claims.
- [ ] UML uses justified relationships and correct `«include»`/`«extend»` spelling/direction.
- [ ] API scope enforcement, masking, audit, and transaction rules match all other role blueprints.
- [ ] Approved v1.2 decisions are applied consistently; provider-specific selections remain configurable without changing role permissions.

---

## 18. Instructions for another AI platform

Use this document as the **Member role specification** for NUWERAA.

1. Treat MUST/MUST NOT rules and shared canonical project rules as binding.
2. Treat Member as the official fourth role; “User” is only a generic account term.
3. Do not add public self-registration or Member-controlled role/scope/Team selection.
4. Require MFA for all Members.
5. Keep all views and mutations within own/explicitly authorized scope.
6. Implement the selected MVP participation features: alert acknowledgement where permitted, root-cause/follow-up visibility, contextual comments, and evidence submission.
7. Treat comments/evidence as context only; never allow them to mutate KPI truth.
8. Enforce authorization at backend/API/query and evidence-storage layers; UI hiding is not security.
9. Preserve source lifecycle, raw-data validation, semantic mapping, deterministic KPI calculation, versioning, and audit.
10. Treat AI explanations/possible causes as advisory, not verified fact.
11. Use feature/page/use-case IDs for traceability across UI, APIs, data model, UML, and tests.
12. Do not claim proposed APIs, technologies, or diagrams are already implemented.
13. For provider-specific selections, use the shared decision log; for any new policy change, require versioned project approval.
14. When reviewing code or diagrams, test scope boundaries, privilege escalation, evidence access, lifecycle transitions, masking, audit, and cross-role consistency.

---

**Document status:** Version 1.2 finalized approved requirements baseline. The four role blueprints and shared decision log must be treated as one specification. This document is not evidence that the proposed software has already been implemented.
