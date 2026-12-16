# NUWERAA — Blueprint 02: Admin

**Canonical Role Blueprint | Version 1.3 | Status: Technically validated for review — supervisor/team approval pending; implementation evidence not implied**

> **Purpose:** This document is the implementation-oriented source of truth for the NUWERAA Admin role. It is intended to support UI development, backend/API development, database design, UML generation, test design, requirements traceability, and ingestion by another AI platform.
>
> **Alignment rule:** This blueprint must be implemented consistently with `NUWERAA_01_Super_Admin_Blueprint_v1.3.md` and the shared canonical project rules. Where a rule is shared across roles, this document repeats it so it remains usable as a standalone AI context file.
>
> **Naming decision:** The four canonical roles are **Super Admin, Admin, Team Leader, and Member**. “User” may be used as a generic account term, but the fourth product role is **Member**.

---

## 0. How to interpret this document

- **MUST** = mandatory project rule.
- **MUST NOT** = prohibited behavior.
- **SHOULD** = recommended unless a documented project decision overrides it.
- **MVP** = included in the initial implementation baseline.
- **Later phase** = outside the initial implementation baseline unless the team explicitly changes scope.
- IDs such as `AD-F-001`, `AD-UC-001`, and `AD-AC-001` are stable traceability identifiers. Reference them from UI tickets, API tests, UML diagrams, and related role blueprints; do not rename them casually.
- API paths below are **logical contract proposals**, not a claim that those endpoints already exist in code.
- Follow the approved Version 1.2 decision log for shared behavior. Do not silently invent a permission or bypass a role boundary; provider-specific selections may remain configurable.

## 1. Shared project context

### 1.1 Product overview

NUWERAA is an AI-enabled unified multi-source KPI dashboard and monitoring platform. It connects organization-owned data sources, validates raw inputs, maps physical fields to semantic variables, calculates KPI results deterministically, presents role-scoped monitoring, manages alerts and follow-up, and provides AI-assisted explanations to support human decisions.

### 1.2 Core functional backbone

**Organization Structure → Access Control → Organization-Owned Data Sources → Raw Data Validation → Semantic Variable Mapping → Deterministic KPI Calculation → Role-Scoped Monitoring → Alert/Acknowledgement → Root Cause/Follow-Up → AI Explanation → Human Decision → Audit**

AI never determines KPI truth. Invalid, missing, or stale input must not silently be treated as poor business performance.

### 1.3 Canonical roles and scopes

| Role | Authorized scope | Core responsibility |
|---|---|---|
| Super Admin | Organization-wide | Organization governance, Admin management, global configuration, KPI definition/formula governance, security configuration, and organization-wide oversight |
| Admin | Assigned organizational scope | Manage Teams, Team Leaders, Members, permitted KPI assignments/targets, scoped access, operational oversight, transfer decisions, and reports |
| Team Leader | Assigned Team | Team activities, team/Member monitoring, alert acknowledgement, root cause, follow-up, escalation, and transfer requests |
| Member | Own or explicitly authorized information | View authorized information and participate in permitted acknowledgement, context, evidence, and follow-up |

The Super Admin assigns one or more OrganizationUnit scopes to an Admin. Each assigned scope includes its descendants; overlapping scopes combine. Access is still limited to explicit permissions, and absence of a matching permission denies the action.

### 1.4 Authorization rule

**Effective authorization = Role + Scope + Permission.**

Use this permission vocabulary consistently:

`VIEW`, `CREATE`, `UPDATE`, `DELETE`, `EXPORT`, `ASSIGN`, `APPROVE`, `ADMINISTER`.

Every protected API operation MUST validate the authenticated identity, enabled account/session, role, assigned scope, requested resource, and required permission. UI hiding is not a security control. A direct URL or manually constructed API request must not bypass authorization.

### 1.5 Non-negotiable role boundaries

- Only Super Admin may create or invite Admin accounts.
- Admin may create/invite Team Leaders and Members within the Admin’s authorized scope.
- Admin MUST NOT create, invite, promote, or reassign a person into the Admin or Super Admin role.
- Recursive Admin/sub-Admin delegation is outside the MVP.
- Team Leader MUST NOT create users or Teams.
- Team Leader MUST NOT create or edit KPI definitions, formulas, targets, or thresholds.
- Admin may manage KPI assignments and permitted scope-specific targets, but MUST NOT edit KPI definitions or formulas.
- Admin may approve/reject transfer requests and perform direct Member transfers when authorized.
- Members MUST NOT self-register into an organization or self-select their role, organization, scope, or Team.
- MFA is mandatory for Super Admin, Admin, Team Leader, and Member.
- The backend assigns or validates role, organization, scope, Team, and permissions. Invitation recipients do not select privileged roles or scopes.
- Sensitive mutations must be audited.

### 1.6 Architecture baseline

```text
Web UI (React + TypeScript)
          |
       REST API
          |
 Modular Monolith Backend
          |
  +-------+------------------+
  |       |                  |
PostgreSQL  Worker/Scheduler  AI Insights module/service
              |
       Connectors / Validation
```

- Prefer a modular monolith for the MVP.
- PostgreSQL is the primary operational database.
- Background jobs handle ingestion, validation, deterministic KPI processing, alert generation, and scheduled work.
- KPI formulas use a restricted DSL/parser; never use unrestricted `eval()` for configurable formulas.
- Kafka, Redis, a data warehouse, Kubernetes, and many microservices are not mandatory without a demonstrated requirement.
- The technology list is a proposed baseline, not evidence that a component has already been implemented.

### 1.7 KPI truth and canonical statuses

Keep these entities conceptually separate:

- `KPIDefinition`: approved meaning, formula, unit, aggregation, and required semantic variables.
- `KPIAssignment`: association of an approved KPI with a permitted organizational scope, Team, or Member.
- `KPITarget`: target and warning/critical configuration, with effective dates or versioning.
- `KPIObservation`: deterministic calculated value for a period.
- `KPIStatus`: canonical status for an assignment/period, derived from observation/configuration and able to represent `NO_DATA` without a usable observation.
- `KPIBreach`: a detected breach event; the separate `Alert` entity owns acknowledgement/resolution lifecycle.

Canonical statuses:

| Status | Display | Interpretation |
|---|---|---|
| `ON_TRACK` | Green | Available valid observation meets the configured on-track rule |
| `WARNING` | Amber | Available valid observation meets the configured warning condition |
| `CRITICAL` | Red | Available valid observation meets the configured critical condition |
| `NO_DATA` | Gray | A usable observation is unavailable |
| `STALE` | Gray | The observation or required input is outdated |

`WARNING` and `CRITICAL` do not automatically mean `TARGET_MISSED`. Do not collapse data-quality status into business-performance status. A later target/configuration version must not silently reinterpret historical observations.

Formula invariant: KPI formulas reference `SemanticVariable` identifiers, not vendor-specific physical columns. One KPI may use semantic variables mapped from multiple organization-owned data sources. Formula execution uses a restricted DSL/parser; unrestricted `eval()` is prohibited.

### 1.8 Data-source lifecycle and quality

Data sources are organization-owned; access to use, configure, or inspect them is scoped separately.

Lifecycle: `DRAFT → TESTING → ACTIVE`, with additional states `FAILED` and `DISABLED`.

Only `ACTIVE` sources may feed KPI processing. Activation requires:
1. successful connection test;
2. all required physical-to-semantic mappings;
3. valid validation configuration;
4. acceptable quality checks;
5. actor authorization and audit record.

Raw-data quality checks include completeness, type/validity, duplicate/uniqueness, freshness, and range. OpenMetadata is used for raw-data profiling/validation. A full enterprise catalog rollout is not a mandatory onboarding dependency.

The Admin role must respect the source owner’s configuration policy. Organization ownership does not mean that every Admin may view credentials, change connector-wide settings, or access data outside the assigned scope.

### 1.9 Alerts, root cause, and follow-up

Alert lifecycle: `OPEN → ACKNOWLEDGED → RESOLVED`. Acknowledgement is not resolution, and direct `OPEN → RESOLVED` transitions are not allowed. Members cannot resolve alerts. Team Leaders may resolve within their active Team, Admins within assigned scope, and Super Admins organization-wide when explicitly authorized. Resolution requires a reason; any follow-up marked required must be complete first.

Record at minimum: `created_at`, `acknowledged_by`, `acknowledged_at`, `resolved_by`, `resolved_at`, and `escalation_level`.

Escalation is driven by an acknowledgement timeout, not by an AI-generated opinion. Admin can oversee scoped alerts and manage permitted root-cause categories. Team Leaders record the category, root-cause note, and follow-up status. Member comments/evidence provide context only and never directly alter KPI truth.

MVP remediation stays lightweight: root-cause note plus follow-up status. A separate detailed `RemediationAction` entity is not mandatory.

### 1.10 AI boundary and scope baseline

Approved AI responsibilities:
- summarize dashboard/KPI patterns;
- explain a KPI result using available data and configuration;
- suggest possible causes as **hypotheses**, not verified facts;
- identify basic anomalies for human review.

AI MUST NOT calculate or overwrite authoritative KPI values/statuses, edit targets, approve transfers, grant permissions, resolve alerts automatically without an approved deterministic policy, or present a speculative cause as established fact.

MVP includes core dashboards, role-scoped monitoring, alerts/acknowledgement, root-cause note and follow-up status, basic reporting/export, audit, raw-data validation, deterministic KPI processing, and approved basic AI capabilities. Member participation includes permitted alert acknowledgement, contextual comments, evidence submission, and visibility of root-cause/follow-up details.

Advanced benchmarking, forecasting overlays, advanced cross-Team analytics, advanced report templates, scheduled email distribution, SSO, and advanced masking configuration are later-phase candidates unless separately approved.

For regulatory language, say **“supports configurable controls relevant to regulatory requirements.”** Do not claim full GDPR/HIPAA compliance without evidence.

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


## 2. Admin role definition

### 2.1 Role purpose

Admin is the operational administrator for an explicitly assigned organizational scope. The Admin converts the organization-wide foundation established by the Super Admin into usable, access-controlled operational structures: Teams, Team Leaders, Members, scoped KPI assignments and targets, permitted data access, transfer decisions, scoped monitoring, and basic reporting.

Admin is not a platform-wide superuser and does not own the global KPI definition/formula layer.

### 2.2 Scope boundary

An Admin can act only on resources that fall within the Admin’s assigned organizational scope and only when the required permission is present. The backend must calculate scope membership from the organization structure and explicit assignments; do not trust a scope ID supplied by the browser.

- A resource inside the assigned scope may still be inaccessible if the Admin lacks the required permission.
- A resource outside the assigned scope is inaccessible even if the Admin knows its ID or URL.
- Cross-scope access requires an explicit authorized assignment/change, not an inferred relationship.
- An Admin’s scope can be narrowed or revoked by an authorized higher-level workflow. Existing sessions and API requests must not preserve revoked access indefinitely.

### 2.3 Admin MUST be able to

- sign in using mandatory MFA and manage permitted personal profile/session settings;
- view an Admin dashboard restricted to the assigned scope;
- inspect the organizational units and Teams within scope;
- create, update, and deactivate Teams within scope when authorized;
- invite, activate, update, suspend, and deactivate Team Leaders and Members within scope;
- assign Team Leaders to authorized Teams and Members to authorized Teams;
- manage scoped role assignments without granting Admin/Super Admin privileges;
- assign approved KPI definitions to permitted Teams/Members within scope;
- create and version permitted scope-specific KPI targets/thresholds without editing KPI definitions or formulas;
- inspect source health and authorized source/mapping/quality information within scope;
- configure scoped data mappings or request source changes where the granted permissions and source policy allow;
- monitor scoped KPI statuses, observations, breaches, alerts, and follow-up;
- review transfer requests from Team Leaders, approve/reject them, and perform authorized direct Member transfers;
- manage permitted root-cause categories for the authorized scope;
- export basic scoped reports while respecting field-level access and masking;
- review scoped permission, data-access, and KPI-access configuration;
- view permitted audit events and create audit records through sensitive mutations;
- use AI-generated summaries/explanations as advisory context;
- receive and manage relevant notifications.

### 2.4 Admin MUST NOT

- create/invite/promote another Admin or Super Admin;
- change their own role, scope, or permissions;
- bypass Super Admin-owned global policy or source-level restrictions;
- create/edit global KPI definitions, formulas, semantic-variable definitions, or formula-engine behavior;
- permit a Team Leader to edit KPI definitions, formulas, targets, or thresholds;
- give a user access outside the Admin’s assigned scope;
- treat a dashboard visibility decision as permission to expose all underlying fields;
- activate a data source before all activation gates pass;
- expose connector secrets or sensitive fields in API responses, logs, exports, or browser state;
- allow a Member to self-select a role, Team, or organizational scope;
- approve a transfer that would violate scope, permission, or organization integrity constraints;
- mark missing/stale/invalid data as poor business performance;
- use AI output as the sole basis for a KPI change, transfer decision, alert resolution, or disciplinary conclusion;
- delete audit evidence or rewrite historical KPI observations/configuration versions.

---

## 3. Admin feature inventory

Feature IDs are stable traceability identifiers. “Within scope” applies to every feature unless explicitly stated otherwise.

### 3.1 Authentication, MFA, profile, and session

| ID | Feature | Expected behavior |
|---|---|---|
| `AD-F-001` | Sign in | Authenticate an existing, enabled Admin account. |
| `AD-F-002` | Mandatory MFA | Require a second factor for Admin login; do not allow a password-only bypass. |
| `AD-F-003` | Invitation activation | Activate only a valid, unexpired, unrevoked invitation issued by the authorized inviter: Super Admin for Admin accounts, Admin for Team Leader/Member accounts. |
| `AD-F-004` | Session lifecycle | Support secure expiry, logout, and revocation; reject disabled accounts and revoked sessions. |
| `AD-F-005` | Profile management | Update permitted personal fields without changing role, scope, or permission assignments. |
| `AD-F-006` | Password recovery | Use a secure recovery flow; do not reveal whether arbitrary email addresses belong to accounts. |
| `AD-F-007` | MFA recovery | Use a controlled recovery process with identity verification and audit; do not silently disable MFA. |
| `AD-F-008` | Access-denied handling | Show a safe explanation without leaking restricted resource existence or data. |
| `AD-F-009` | Scope-aware session context | Resolve the current Admin’s active scope from trusted server-side assignments. |
| `AD-F-010` | Security notifications | Notify the Admin of relevant security/account events according to notification policy. |

### 3.2 Admin dashboard and scope overview

| ID | Feature | Expected behavior |
|---|---|---|
| `AD-F-011` | Scope dashboard | Show only KPIs, Teams, Members, source health, alerts, and reports authorized for the assigned scope. |
| `AD-F-012` | Organizational scope summary | Show the Admin’s assigned unit(s) and authorized descendant structure. |
| `AD-F-013` | Team overview | Show Team status, Team Leader assignment, Member count, and permitted KPI summary. |
| `AD-F-014` | KPI health overview | Display canonical statuses: ON_TRACK, WARNING, CRITICAL, NO_DATA, and STALE. |
| `AD-F-015` | Alert overview | Show scoped alert count, lifecycle, age, acknowledgement status, and escalation level. |
| `AD-F-016` | Data-source health overview | Show source state, last successful ingestion, freshness, and validation outcome without exposing credentials. |
| `AD-F-017` | Work queue | Surface invitations, transfer requests, source issues, configuration reviews, and follow-up items requiring action. |
| `AD-F-018` | Filter and drill-down | Permit filters and drill-downs only within the Admin’s scope and authorized fields. |
| `AD-F-019` | Data freshness indicator | Distinguish recent, stale, and unavailable data from business-performance status. |
| `AD-F-020` | AI summary panel | Display advisory summaries with relevant period/context and a clear indication that AI output is not authoritative KPI truth. |

### 3.3 Organization-unit and Team management

| ID | Feature | Expected behavior |
|---|---|---|
| `AD-F-021` | View organizational structure | Browse the authorized Organization → OrganizationUnit parent/child → Team structure. |
| `AD-F-022` | Create Team | Create a Team only under an organizational unit within the Admin’s assigned scope and with CREATE permission. |
| `AD-F-023` | Update Team | Edit permitted Team metadata without moving it outside the authorized scope. |
| `AD-F-024` | Deactivate Team | Deactivate a Team safely; check active memberships, assignments, alerts, and historical records first. |
| `AD-F-025` | Assign Team Leader | Assign an eligible Team Leader to a Team within scope. |
| `AD-F-026` | Assign Member to Team | Add an eligible Member to a Team within scope with valid membership dates/assignment history. |
| `AD-F-027` | Remove Member from Team | Remove or end a membership without deleting historical KPI observations or audit records. |
| `AD-F-028` | Prevent invalid hierarchy | Reject cycles, invalid parent-child relationships, duplicate constraints, and moves outside scope. |
| `AD-F-029` | Inspect Team dependencies | Show dependent assignments/memberships before a structural change. |
| `AD-F-030` | Audit structure changes | Record actor, target, before/after values, timestamp, and reason where appropriate. |

**Organization model:** Do not hard-code Branch/Division/Department. Use `Organization` → `OrganizationUnit(parent_id, type/name/metadata)` → `Team`. Organization units can be nested dynamically. Team membership and Team Leader assignment must be explicit and auditable.

### 3.4 Team Leader and Member lifecycle

| ID | Feature | Expected behavior |
|---|---|---|
| `AD-F-031` | Invite Team Leader | Create an invitation for the Team Leader role within an authorized scope and assign exactly one eligible active Team. |
| `AD-F-032` | Invite Member | Create an invitation for the Member role within an authorized scope and assign exactly one primary active Team. |
| `AD-F-033` | Validate invitee | Validate required invitee fields and duplicate/account conflict rules without exposing unnecessary account data. |
| `AD-F-034` | Assign role on invitation | Assign Team Leader or Member role server-side; the invitee cannot elevate or self-select scope. |
| `AD-F-035` | Assign scope/Team on invitation | Attach only scope/Team combinations the Admin is authorized to manage. |
| `AD-F-036` | Resend invitation | Resend or rotate a secure, single-use invitation token with a 24-hour expiry; rate-limit resend and invalidate superseded tokens. |
| `AD-F-037` | Revoke invitation | Revoke an unused invitation and prevent subsequent activation with its token. |
| `AD-F-038` | View invitation status | Show pending, accepted, expired, or revoked status without exposing raw invitation tokens. |
| `AD-F-039` | Update Team Leader profile assignment | Update permitted assignment details without granting Admin privileges. |
| `AD-F-040` | Update Member assignment | Update permitted Team/scope membership with history and authorization checks. |
| `AD-F-041` | Suspend account | Temporarily block sign-in/access when authorized; preserve records and audit history. |
| `AD-F-042` | Reactivate account | Restore an eligible account only after required checks and audit. |
| `AD-F-043` | Deactivate account | End active access while preserving historical KPI, alert, membership, and audit records. |
| `AD-F-044` | Inspect user access | Review assigned role, scope, Team membership, and effective permissions within the Admin’s authorized view. |
| `AD-F-045` | Prevent privilege escalation | Reject any attempt to create or assign Admin/Super Admin roles or alter the current Admin’s own authority. |
| `AD-F-046` | Enforce active Team cardinality | Enforce one active Team assignment per Team Leader and one primary active Team membership per Member; preserve ended records for history. |

Invitation activation must require a valid invitation and complete the configured authentication setup, including mandatory MFA. Public self-registration into an organization is not allowed.

### 3.5 Role, scope, and permission administration

| ID | Feature | Expected behavior |
|---|---|---|
| `AD-F-047` | View effective permissions | Show role, scope, resource, and permission information relevant to the Admin’s scope. |
| `AD-F-048` | Assign Team Leader to Team | Permit only authorized assignment of a Team Leader to a Team in scope. |
| `AD-F-049` | Assign Member to Team | Permit only authorized membership/assignment changes in scope. |
| `AD-F-050` | Apply permission templates | Use only approved role templates and allowed permission combinations; do not create an Admin role. |
| `AD-F-051` | Review Permissions | Review who can perform which actions within the Admin’s assigned scope. |
| `AD-F-052` | Review Data Access | Review which authorized sources/resources are accessible to roles/Teams in scope. |
| `AD-F-053` | Review KPI Access | Review KPI definitions, assignments, and target visibility for the Admin’s scope. |
| `AD-F-054` | Prevent scope widening | Reject a request that would grant a user or the Admin access beyond the actor’s own authority. |
| `AD-F-055` | Revoke scoped assignment | Revoke a scoped role/resource assignment and ensure backend authorization reflects it. |
| `AD-F-056` | Audit permission changes | Record changes to roles, scope assignments, Team memberships, and access grants/revocations. |

Security is **Role + Scope + Permission**. UI hiding alone is not authorization. The backend must derive effective access from trusted data and enforce it for reads, writes, exports, and background jobs.

### 3.6 KPI assignment and target administration

| ID | Feature | Expected behavior |
|---|---|---|
| `AD-F-057` | Browse approved KPI library | View/select only approved KPI definitions available to the organization. |
| `AD-F-058` | View KPI definition | Read definition metadata/formula as permitted; editing the definition/formula is not an Admin function. |
| `AD-F-059` | Assign KPI to Team | Assign an approved KPI to an eligible Team within the Admin’s scope. |
| `AD-F-060` | Assign KPI to eligible individual | Assign approved KPI to an eligible Member **or Team Leader** in Admin's effective authorized scope when definition/assignment policy permits; each individual assignment has explicit effective-dated target. |
| `AD-F-061` | Update KPI assignment | Change permitted assignment metadata/effective dates with history and audit. |
| `AD-F-062` | End KPI assignment | End an assignment without deleting historical observations, statuses, or breaches. |
| `AD-F-063` | Configure scoped target | Create/update a target for an authorized assignment when policy permits Admin target management. |
| `AD-F-064` | Configure warning/critical thresholds | Configure permitted thresholds for the assignment without editing the KPI formula or global definition. |
| `AD-F-065` | Effective dating/versioning | Preserve target/threshold versions with `effective_from`, `effective_to` or an equivalent version model. |
| `AD-F-066` | Validate target configuration | Validate numeric/type/unit compatibility, threshold ordering, effective-date overlaps, and required fields. |
| `AD-F-067` | Preview impact | Show which assignment(s)/scope(s) a target change affects before saving. |
| `AD-F-068` | Preserve historical interpretation | Keep prior observations linked to the definition/assignment/target version used at calculation time. |
| `AD-F-069` | View deterministic KPI results | View calculated values, periods, statuses, and data-quality context within scope. |
| `AD-F-070` | Prevent formula editing | Reject API/UI attempts by an Admin to create or change KPI formulas or semantic-variable definitions. |
| `AD-F-071` | Prevent Team Leader target editing | Ensure Team Leader cannot edit targets, thresholds, definitions, or formulas. |
| `AD-F-072` | Distinguish data and performance states | Show NO_DATA/STALE separately from ON_TRACK/WARNING/CRITICAL. |

**Governance boundary:** Super Admin governs KPI definitions, formulas, and target policy/templates; templates are not implicitly inherited by assignments. Admin governs assignments and permitted scope-specific targets. Team Leader can monitor and act operationally but cannot change definitions, formulas, targets, or thresholds.

Version 1.2 does not use implicit target inheritance. Each KPI assignment requires explicit effective-dated/versioned target configuration. Threshold unit, operator, direction, and inclusivity must be explicit in that configuration; no unstated default may be inferred.

**v1.3 personal KPI rule:** Individual Team Leader assignee is permitted for an approved definition when assignment policy and effective Admin scope permit it. The Admin must not infer implicit targets; record explicit effective-dated target/version. A Team Leader sees own individually assigned results **separately** from Team aggregate. An Admin cannot promote a Team Leader to Admin or Super Admin to accomplish this.

### 3.7 Data-source visibility and scoped configuration

| ID | Feature | Expected behavior |
|---|---|---|
| `AD-F-073` | View authorized sources | View only organization-owned data sources explicitly available to the Admin’s scope. |
| `AD-F-074` | Inspect source health | View lifecycle state, ingestion time, quality outcomes, freshness, and safe failure messages. |
| `AD-F-075` | View mappings | Inspect physical-field-to-semantic-variable mappings that affect the Admin’s authorized scope. |
| `AD-F-076` | Configure permitted mapping | Create/update mappings only when the source policy and explicit permission allow it; validate required variables and types. |
| `AD-F-077` | Configure permitted quality rules | Configure only approved scope-level quality settings when authorized; do not weaken mandatory baseline checks. |
| `AD-F-078` | Request source setup/change | Submit a source setup, credential rotation, connector-policy, or activation request when the Admin lacks authority to perform it directly. |
| `AD-F-079` | Run authorized test | Run connection/mapping/quality tests only where policy permits and never expose secret values in the response. |
| `AD-F-080` | View validation result | Distinguish completeness, type/validity, duplicate, freshness, and range failures. |
| `AD-F-081` | Respect activation gate | Do not feed non-ACTIVE sources into KPI processing; activation must satisfy all shared gates. |
| `AD-F-082` | Prevent cross-scope data access | Reject source queries and previews outside the Admin’s assigned scope. |
| `AD-F-083` | Protect connector credentials | Never return raw credentials/secrets to the browser, logs, exports, or ordinary audit detail. |
| `AD-F-084` | Preserve source ownership | Do not transfer organization-owned source ownership to an individual Admin or Team. |

**Source authority boundary (v1.2):** Super Admin establishes organization-wide connector/source policy, manages connector secrets, and alone performs final source activation/deactivation. An Admin may configure permitted mappings and validation settings within the assigned scope, run authorized tests, and submit activation/setup/credential/policy requests. Admin APIs must not expose final activation/deactivation mutations.

### 3.8 Transfer management

| ID | Feature | Expected behavior |
|---|---|---|
| `AD-F-085` | View transfer requests | View pending transfer requests affecting the Admin’s authorized scope. |
| `AD-F-086` | Inspect transfer context | Review Member, current Team/scope, requested destination, reason, and relevant operational context. |
| `AD-F-087` | Approve transfer | Approve only if the actor has APPROVE permission and both source/destination rules are satisfied. |
| `AD-F-088` | Reject transfer | Reject with a recorded reason when required by policy. |
| `AD-F-089` | Direct Member transfer | Transfer a Member directly when explicitly authorized; do not use this to bypass scope/approval policy. |
| `AD-F-090` | Validate destination | Ensure the destination Team/unit exists, is active, and is within the authorized transfer policy. |
| `AD-F-091` | Apply transfer atomically | Update active membership/assignment consistently; avoid partial transfers if any dependent write fails. |
| `AD-F-092` | Preserve history | Preserve old Team membership, KPI observations, alerts, root-cause records, and audit history. |
| `AD-F-093` | Notify affected users | Notify the Member, relevant Team Leaders, and authorized Admins according to notification policy. |
| `AD-F-094` | Prevent self-approval conflict | Enforce any configured separation-of-duties rule; use the approved least-privilege rule and record any exception as a versioned change request. |
| `AD-F-095` | Audit transfer decision | Record requester, reviewer/actor, source, destination, decision, reason, and timestamps. |

A Team Leader can request a transfer but cannot approve it or directly transfer a Member. Admin can approve/reject requests and directly transfer Members when authorized.

### 3.9 Alerts, root cause, follow-up, and escalation oversight

| ID | Feature | Expected behavior |
|---|---|---|
| `AD-F-096` | View scoped alerts | View alerts for authorized KPIs/Teams/Members. |
| `AD-F-097` | Inspect alert lifecycle | Display OPEN, ACKNOWLEDGED, or RESOLVED with lifecycle timestamps and escalation level. |
| `AD-F-098` | Monitor acknowledgement timeout | Identify alerts that exceed the configured acknowledgement timeout. |
| `AD-F-099` | Escalation oversight | View escalated alerts and route them according to configured escalation policy. |
| `AD-F-100` | Manage root-cause categories | Create/update/deactivate permitted categories for the authorized scope, with audit and dependency checks. |
| `AD-F-101` | View root-cause notes | View Team Leader-recorded root-cause category, note, and follow-up status within scope. |
| `AD-F-102` | Review follow-up status | Identify open/overdue follow-up items without inventing a cause or changing KPI truth. |
| `AD-F-103` | Acknowledge alert where authorized | Permit Admin acknowledgement only when the Admin’s policy grants that action; record actor and timestamp. |
| `AD-F-104` | Resolve alert within scope | Require acknowledged state, `UPDATE` permission, assigned-scope check, resolution reason, and completion of any follow-up marked required; record actor/time and audit. |
| `AD-F-105` | AI cause suggestions | Show AI-generated possible causes as hypotheses, separate from recorded human root-cause notes. |
| `AD-F-106` | Preserve alert audit trail | Never delete alert history or overwrite prior acknowledgement/root-cause/follow-up records without versioned audit. |

The baseline lifecycle is `OPEN → ACKNOWLEDGED → RESOLVED`. Resolution authority is fixed by v1.2: Team Leader within active Team, Admin within assigned scope, Super Admin organization-wide; Member cannot resolve. A reason is required and follow-up marked required must be complete.

### 3.10 Reporting, export, and dashboard analysis

| ID | Feature | Expected behavior |
|---|---|---|
| `AD-F-107` | Generate basic report | Generate a report for a selected period and authorized scope. |
| `AD-F-108` | Export KPI results | Export authorized KPI values/statuses with period, units, and data-quality context. |
| `AD-F-109` | Export Team/member summary | Export only fields and records the Admin is authorized to view/export. |
| `AD-F-110` | Filter report | Filter by permitted Team, organizational unit, KPI, status, and period. |
| `AD-F-111` | Apply field masking | Mask sensitive fields at API/query layer before rendering/exporting. |
| `AD-F-112` | Audit exports | Record actor, time, scope, report/export type, and filters; do not log secret values or unnecessarily duplicate sensitive payloads. |
| `AD-F-113` | Explain KPI result | Request an AI explanation for an authorized KPI observation and show its evidence/context where available. |
| `AD-F-114` | Show AI limitations | Clearly label AI output as advisory; allow users to inspect the deterministic result separately. |
| `AD-F-115` | Compare within scope | Compare permitted Teams/periods without leaking out-of-scope data or presenting incomparable KPIs as equivalent. |
| `AD-F-116` | Later-phase reporting boundary | Do not treat scheduled email delivery, advanced templates, benchmarking, forecasting overlays, or advanced cross-Team analytics as MVP requirements unless approved. |

### 3.11 Notifications and audit visibility

| ID | Feature | Expected behavior |
|---|---|---|
| `AD-F-117` | In-app notifications | Show relevant invitation, transfer, source-health, alert, and configuration notifications. |
| `AD-F-118` | Notification preferences | Allow only supported personal notification preferences; cannot suppress mandatory security/audit events. |
| `AD-F-119` | View scoped audit events | View audit entries relevant to the Admin’s scope where permission allows. |
| `AD-F-120` | Audit sensitive mutations | Create audit events for account, Team, membership, KPI assignment/target, transfer, source mapping, permission, export, and alert-policy changes. |
| `AD-F-121` | Protect audit integrity | Do not allow ordinary Admin operations to edit/delete historical audit entries. |
| `AD-F-122` | Safe audit display | Mask secrets and sensitive fields while preserving enough metadata to review the event. |

---

### 3.12 Temporary Admin Coverage and scoped AI cross-role consistency (v1.3)

| ID | Feature | Expected behavior |
|---|---|---|
| `AD-F-123` | View effective permanent + temporary scope | Show valid scoped grants resulting from an active Super Admin-authorized AdminCoverageAssignment, with expiry and attribution. |
| `AD-F-124` | Operate within temporary delegated subset | Backend allows only explicitly granted verbs/resources within absent Admin's *current* authority and valid UTC interval; never impersonates absent Admin. |
| `AD-F-125` | Respect coverage revocation and expiry | Every API/query revalidates coverage status; expired/revoked permission does not survive through session or cache. |
| `AD-F-126` | Receive covered Admin escalation | Admin-level alert escalation can route to eligible covering Admin for covered scope without changing 60-minute + 4-hour timeouts. |
| `AD-F-127` | Preserve authorization boundary | Admin never creates Admin/Co-Super Admin, authorizes own coverage, accesses Super Admin-only structure AI creation, or receives AI-based extra rights. |
| `AD-F-128` | AI support within effective scope | Advisory scoped dashboard summaries, KPI explanations, root-cause hypotheses, basic anomaly indicators; no AI mutation and no unauthorized underlying data. |

`AdminCoverageAssignment` is **created/revoked only by Super Admin**; Admin is recipient, not grantor. The permissions model selected by the user is **all-scoped subset** (including permitted assignments, targets, transfers and alerts), never automatic whole-role transfer.

## 4. Admin UI blueprint

### 4.1 Persistent navigation

Suggested navigation, shown only when the Admin has the relevant permission:

1. **Dashboard**
2. **Organization & Teams**
3. **Team Leaders & Members**
4. **KPI Assignments**
5. **Targets & Thresholds**
6. **Data Sources** (authorized view/configuration only)
7. **Alerts & Follow-up**
8. **Transfers**
9. **Reports & Export**
10. **Access Review**
11. **Audit**
12. **Profile & Security**

The presence of a navigation item is not a security boundary. Every page/API still validates role, scope, and permission.

### 4.2 Required pages and page IDs

| Page ID | Page | Required content/actions |
|---|---|---|
| `AD-UI-001` | Sign in/MFA | Sign-in, second factor, error handling, recovery entry points |
| `AD-UI-002` | Admin dashboard | Scoped KPI, Team, alert, source-health, transfer, and work-queue summaries |
| `AD-UI-003` | Organization structure | Dynamic unit tree and Teams; scoped create/update/deactivate actions |
| `AD-UI-004` | Team detail | Team metadata, Team Leader, membership, assigned KPIs, history |
| `AD-UI-005` | User directory | Search/filter scoped Team Leaders and Members; safe status display |
| `AD-UI-006` | Invite Team Leader | Invitee details, Team assignment, confirmation, validation |
| `AD-UI-007` | Invite Member | Invitee details, authorized Team/scope, confirmation, validation |
| `AD-UI-008` | User detail | Role, current scope/Team, invitation/account status, assignments, audit summary |
| `AD-UI-009` | KPI library | Approved KPI definitions, units, descriptions, formula read-only view as permitted |
| `AD-UI-010` | KPI assignment | Select approved KPI, target Team/Member, effective period, preview impact |
| `AD-UI-011` | Target editor | Target and permitted thresholds, validation, version/effective dates, change preview |
| `AD-UI-012` | Source health | Authorized sources, lifecycle, ingestion freshness, validation summary, safe errors |
| `AD-UI-013` | Semantic mapping | Physical field to semantic variable mapping where the Admin has permission |
| `AD-UI-014` | Transfer inbox | Request context, approve/reject, reason, direct-transfer action if authorized |
| `AD-UI-015` | Alerts | Scoped alerts, lifecycle, acknowledgement/escalation/follow-up details |
| `AD-UI-016` | Root-cause categories | Manage permitted categories and inspect dependency impacts |
| `AD-UI-017` | Reports | Select report, period, scope filters, preview, export |
| `AD-UI-018` | Access review | Review Permissions, Review Data Access, Review KPI Access |
| `AD-UI-019` | Audit viewer | Scoped event list, filters, safe before/after detail |
| `AD-UI-020` | Profile/security | Profile, password/session actions, MFA status/recovery entry point |
| `AD-UI-021` | Notifications | Transfer, invitation, source, alert, and security notification inbox |
| `AD-UI-022` | Access denied | Safe error page without exposing restricted records |

### 4.3 UI state and validation requirements

- Loading, empty, success, validation-error, permission-denied, server-error, stale-data, and unavailable-data states must be distinguishable.
- Display `NO_DATA` and `STALE` as data availability/freshness states, not as red business-performance failures.
- Do not present a disabled button as the only enforcement for forbidden operations; backend denial is mandatory.
- Before Team deactivation, membership change, transfer, KPI reassignment, target update, or source mapping change, show affected records and consequences.
- Use confirmation for destructive or high-impact actions; require a reason for transfer rejection and other policy-defined decisions.
- Show effective dates/version identifiers for target changes.
- Do not display raw invitation tokens, connector secrets, password hashes, MFA recovery secrets, or unmasked restricted fields.
- On scope change/revocation, refresh page data and invalidate cached results that are no longer authorized.
- AI explanation must be visually distinct from deterministic KPI value/status and human-recorded root cause.

---

## 5. Admin use-case inventory

### 5.1 Actors

- **Admin** — primary actor for this blueprint.
- **Super Admin** — appears where organization-wide policy, Admin scope, or global configuration is managed.
- **Team Leader** — requests transfers, manages team operations, records root cause/follow-up, and acknowledges alerts according to policy.
- **Member** — accepts an invitation, participates in permitted alert/context/evidence/follow-up actions, and receives transfer-related notifications.
- **Background Worker/Scheduler** — ingests and validates data, calculates KPIs deterministically, creates alerts, and processes scheduled jobs.
- **AI Insights Service** — produces advisory summaries/explanations only.

### 5.2 Use cases

| ID | Use case | Primary actor | Preconditions/outcome |
|---|---|---|---|
| `AD-UC-001` | Sign in with MFA | Admin | Enabled account; valid authentication and MFA required |
| `AD-UC-002` | View scoped dashboard | Admin | Shows only authorized scope/data |
| `AD-UC-003` | View organizational structure | Admin | Scope assignments resolved server-side |
| `AD-UC-004` | Create/update/deactivate Team | Admin | Authorized unit in scope; dependencies validated |
| `AD-UC-005` | Invite Team Leader | Admin | Admin has CREATE/ASSIGN within scope; role fixed server-side |
| `AD-UC-006` | Invite Member | Admin | Admin has CREATE/ASSIGN within scope; role fixed server-side |
| `AD-UC-007` | Manage scoped user assignment | Admin | User and destination scope are eligible |
| `AD-UC-008` | Suspend/reactivate/deactivate account | Admin | Permission and policy conditions pass; history retained |
| `AD-UC-009` | Assign approved KPI | Admin | Approved definition; eligible Team/Member/**Team Leader** assignee in effective authorized scope with explicit versioned target |
| `AD-UC-010` | Set scoped target/threshold | Admin | Policy permits scope-level override; version created |
| `AD-UC-011` | Inspect data-source health | Admin | Source explicitly accessible in scope |
| `AD-UC-012` | Configure permitted mapping | Admin | Mapping permission and source policy allow operation |
| `AD-UC-013` | Review access configuration | Admin | Reviews Permissions, Data Access, KPI Access |
| `AD-UC-014` | Review transfer request | Admin | Pending request in scope; approve/reject audited |
| `AD-UC-015` | Directly transfer Member | Admin | Explicit permission and transfer policy pass |
| `AD-UC-016` | Monitor alerts/follow-up | Admin | Alert is within authorized scope |
| `AD-UC-017` | Manage root-cause categories | Admin | Category management permission; dependencies checked |
| `AD-UC-018` | Generate/export report | Admin | EXPORT permission; fields/scope filtered at backend |
| `AD-UC-019` | Request AI explanation | Admin | Authorized observation; AI response remains advisory |
| `AD-UC-020` | View scoped audit | Admin | Audit-view permission and masking policy applied |
| `AD-UC-021` | Receive notifications | Admin | Notification is relevant and recipient is authorized |
| `AD-UC-022` | Process ingestion/KPI job | Background Worker | Only ACTIVE sources; deterministic calculation and audit |
| `AD-UC-023` | Generate AI insight | AI Insights Service | Receives only authorized/minimized context; no KPI mutation |
| `AD-UC-024` | Resolve scoped alert | Admin | Acknowledged alert is in scope; UPDATE permission, reason, and required follow-up checks pass |

**Additional Admin v1.3 use cases**

| ID | Use case | Primary actor | Preconditions/outcome |
|---|---|---|---|
| `AD-UC-025` | Assign KPI to individual Team Leader | Admin | Approved definition, explicit effective-dated target, eligible TL user and effective authorized scope. |
| `AD-UC-026` | Operate during approved temporary coverage | Admin | Active, bounded `AdminCoverageAssignment` provides requested verb/scope; original role unaffected. |
| `AD-UC-027` | View AI scoped anomaly/summary/hypotheses | Admin | Only current effective authorized observations; advisory result, no side effect. |

### 5.3 Common preconditions

- The Admin account is enabled and has completed mandatory MFA.
- The request is authenticated and the current session is valid.
- The requested resource belongs to the Admin’s assigned scope.
- The Admin has the exact permission needed for the operation.
- Organization, Team, user, KPI, and source records are in valid lifecycle states.
- Relevant configuration versions and effective dates are available.

### 5.4 Common postconditions

- Successful mutations persist transactionally.
- Sensitive mutations generate an audit record.
- Scope/permission changes take effect in backend authorization promptly.
- Historical KPI observations, alerts, membership history, and audit records are preserved.
- Failures do not leave partially applied Team transfers or assignments.
- AI output cannot mutate deterministic KPI values/statuses.

---

## 6. Detailed workflows

### 6.1 Invite a Team Leader or Member

1. Admin opens the scoped user directory and selects **Invite Team Leader** or **Invite Member**.
2. Backend confirms the Admin is enabled, authenticated with MFA, and authorized to CREATE/ASSIGN in the relevant scope.
3. Admin enters the invitee’s required details and chooses only Teams/scopes within their authority.
4. Backend fixes the invited role from the selected authorized workflow; it does not accept an arbitrary privileged role from the request payload.
5. Backend validates required fields, invitation/account conflicts, active Team/scope status, and membership rules.
6. Backend creates a single-use invitation token with a 24-hour expiry, stores only a secure hash, rate-limits resend, and sends the invitation through the configured email provider adapter.
7. UI displays pending status but never the raw token.
8. Invitee follows the link, token is validated, account activation requirements are completed, and mandatory MFA is enrolled/confirmed.
9. Backend activates the account with the authorized role and scope assignment; it records invitation acceptance and audit events.
10. Expired/revoked/superseded invitations are rejected. The invitee cannot change the role or scope during activation.

### 6.2 Create or update a Team

1. Admin selects an organizational unit from the authorized structure.
2. Backend verifies the unit is within scope and the Admin has CREATE or UPDATE permission.
3. Admin enters Team metadata and optional initial Team Leader assignment.
4. Backend validates uniqueness rules, parent unit, active state, and assignment eligibility.
5. Backend saves the Team and assignments transactionally.
6. UI shows the new structure and related access/assignment implications.
7. Audit records actor, unit, Team, operation, and relevant before/after values.
8. If deactivating a Team, the system checks active Members, Team Leader assignments, KPI assignments, pending transfers, and unresolved operational dependencies. It must not silently delete history.

### 6.3 Assign an approved KPI and configure a scoped target

1. Admin opens the approved KPI library.
2. Backend returns only definitions available for the Admin’s organization/scope.
3. Admin selects a KPI and eligible Team or Member assignment.
4. Backend verifies the definition is approved and the target resource is within scope.
5. Admin configures assignment period and, if allowed by policy, the scope-specific target/threshold values.
6. Backend validates unit/type compatibility, threshold relationships, effective dates, overlapping versions, and explicit target configuration; no implicit target inheritance is allowed.
7. UI previews the impacted scope and active period.
8. On confirmation, backend creates/updates `KPIAssignment` and a new versioned `KPITarget`; it does not modify `KPIDefinition.formula`.
9. Audit records the change. Existing observations retain the configuration version used for their calculation.
10. Worker processes future observations deterministically according to the effective configuration.

### 6.4 Review a transfer request

1. Team Leader submits a Member transfer request with a destination and reason.
2. Backend validates the requester’s Team and creates a pending request; the Team Leader cannot approve it.
3. Admin sees the request only if it affects an authorized scope.
4. Admin reviews current membership, destination Team/unit, reason, and relevant operational dependencies.
5. Admin selects Approve or Reject and supplies required decision context.
6. Backend checks APPROVE permission, source/destination policy, active destination, conflict rules, and any separation-of-duties policy.
7. Approval applies the membership change transactionally; rejection records a decision reason.
8. System preserves prior memberships and KPI/alert history and notifies affected authorized parties.
9. Audit records requester, decision-maker, source/destination, decision, reason, and timestamps.

### 6.5 Directly transfer a Member

1. Admin opens the Member’s assignment and chooses **Transfer Member**.
2. Backend confirms explicit authority for direct transfer and verifies both source and destination are within the permitted transfer policy.
3. Admin selects the destination and enters the required reason/context.
4. Backend previews affected Team memberships, Team Leader relationships, KPI assignments, open alerts, and follow-up ownership.
5. Admin confirms.
6. Backend executes the transfer atomically; it must not partially update membership and leave inconsistent assignments.
7. Historical observations and operational records remain linked to their original context.
8. Relevant users are notified and the action is audited.
9. If destination eligibility or any dependency check fails, no transfer is applied and a safe actionable error is returned.

### 6.6 Inspect a data source and handle a quality issue

1. Admin opens Data Sources and the backend filters sources to those explicitly accessible in the assigned scope.
2. UI displays lifecycle state, last ingestion, freshness, validation outcome, and safe failure details.
3. Admin inspects the quality dimensions: completeness, type/validity, duplicate/uniqueness, freshness, and range.
4. If permitted, Admin updates a scoped mapping/quality configuration; otherwise the UI offers a request/escalation workflow.
5. The system runs tests in `TESTING` where authorized and records the results.
6. A source is not treated as ACTIVE until all activation gates pass and the authorized actor/policy permits activation.
7. Only ACTIVE sources feed KPI processing.
8. KPI monitoring distinguishes invalid/missing/stale input (`NO_DATA`/`STALE` as appropriate) from valid observations that indicate business performance.
9. Source/configuration changes and failures are audited.

### 6.7 Review configuration before operational use

1. Admin opens **Access Review**.
2. Admin reviews **Review Permissions**, **Review Data Access**, and **Review KPI Access** for the assigned scope.
3. UI lists role/Team/user assignments, accessible sources, KPI assignments, target visibility, and notable scope overlaps.
4. Backend computes effective access; the review does not rely only on UI role labels.
5. Admin corrects permitted local configuration issues or raises a request to the Super Admin for organization-wide policy changes.
6. Backend validates each change and audits sensitive mutations.
7. The review result and unresolved items are recorded according to the chosen audit/configuration-review model.

### 6.8 Generate a report and request an AI explanation

1. Admin chooses a basic report, period, KPI/Team filters, and output format supported by MVP.
2. Backend validates EXPORT permission and intersects every filter with the Admin’s effective scope.
3. Sensitive fields are masked/omitted before report generation.
4. Report shows KPI values, units, status, period, and relevant data freshness/quality context.
5. Export event is audited.
6. For an AI explanation, backend supplies only the authorized observation, relevant target/configuration, and minimized context.
7. AI returns an advisory explanation and possible causes, with uncertainty and evidence limitations represented where possible.
8. The UI keeps the deterministic KPI value/status distinct from the AI text and from a human-recorded root-cause note.
9. AI output does not change the observation, target, status, alert lifecycle, or transfer outcome.

---

## 7. Backend/API contract baseline

### 7.1 API conventions

- REST-style endpoints under `/api/v1`.
- Authentication via the configured secure session/token mechanism; all Admin accounts require MFA.
- Server-side authorization on every endpoint using role + scope + permission.
- Validate request schemas and identifiers; never trust a client-provided organization/scope ID without resolving it against server-side assignments.
- Return safe error messages and consistent HTTP status codes.
- Use pagination and filtering for lists; filters must be intersected with authorized scope.
- Use transactions for multi-entity transfers, Team deactivation, and coupled assignment changes.
- Use idempotency protection where retries could create duplicate invitations or duplicate transfer operations.
- Do not expose connector secrets, invitation tokens, MFA recovery secrets, or internal stack traces.
- Sensitive writes must create audit events.
- API examples below are logical contracts and may be adjusted to the chosen implementation while preserving behavior.

### 7.2 Authentication, profile, and dashboard

| Method | Logical endpoint | Purpose / authorization |
|---|---|---|
| `POST` | `/api/v1/auth/login` | Begin sign-in; does not bypass MFA |
| `POST` | `/api/v1/auth/mfa/verify` | Complete required MFA |
| `POST` | `/api/v1/auth/logout` | Revoke/end session |
| `GET` | `/api/v1/me` | Return current identity, role, effective scope summary, and safe profile fields |
| `PATCH` | `/api/v1/me/profile` | Update permitted profile fields only |
| `POST` | `/api/v1/auth/password-recovery` | Start safe recovery flow |
| `POST` | `/api/v1/auth/mfa/recovery` | Controlled MFA recovery, subject to approved process |
| `GET` | `/api/v1/admin/dashboard` | Return authorized scoped summary |
| `GET` | `/api/v1/admin/work-queue` | Return scoped invitations, transfers, alerts, source issues, and review items |

**Admin effective-scope API enforcement (all resources):** Evaluate `effective_scope = permanent Admin scope + active, non-revoked, time-bounded subset from AdminCoverageAssignment` intersected with absent Admin's current valid authority. Check before data read, reporting/export, KPI assignment, transfer decisions, evidence and AI calls. Provide `GET /api/v1/admin/me/effective-scopes` returning filtered, expiry-labelled *view* of current grants (never a grant-edit endpoint). Audit privilege source on mutations. Always deny Admin attempts to invoke `/api/v1/super-admin/super-admin-invitations` or AI organization draft endpoints.

### 7.3 Organization structure and Teams

| Method | Logical endpoint | Purpose / authorization |
|---|---|---|
| `GET` | `/api/v1/admin/organization-structure` | Return only assigned units and authorized descendants |
| `GET` | `/api/v1/admin/teams` | List Teams in scope |
| `POST` | `/api/v1/admin/teams` | Create Team under an authorized unit |
| `GET` | `/api/v1/admin/teams/{teamId}` | View Team detail after scope check |
| `PATCH` | `/api/v1/admin/teams/{teamId}` | Update permitted Team metadata |
| `POST` | `/api/v1/admin/teams/{teamId}/deactivate` | Deactivate after dependency checks |
| `POST` | `/api/v1/admin/teams/{teamId}/memberships` | Add eligible Member to Team |
| `PATCH` | `/api/v1/admin/memberships/{membershipId}` | Update permitted membership dates/status |
| `POST` | `/api/v1/admin/memberships/{membershipId}/end` | End membership while preserving history |
| `POST` | `/api/v1/admin/teams/{teamId}/team-leader` | Assign eligible Team Leader |

### 7.4 Invitations and account lifecycle

| Method | Logical endpoint | Purpose / authorization |
|---|---|---|
| `GET` | `/api/v1/admin/users` | List Team Leaders/Members in scope with pagination |
| `POST` | `/api/v1/admin/invitations/team-leaders` | Invite Team Leader; never accept Admin/Super Admin role |
| `POST` | `/api/v1/admin/invitations/members` | Invite Member |
| `GET` | `/api/v1/admin/invitations` | List invitation metadata/status; never return raw token |
| `POST` | `/api/v1/admin/invitations/{invitationId}/resend` | Resend/rotate token subject to policy |
| `POST` | `/api/v1/admin/invitations/{invitationId}/revoke` | Revoke pending invitation |
| `GET` | `/api/v1/admin/users/{userId}` | View permitted user/assignment details |
| `PATCH` | `/api/v1/admin/users/{userId}/assignment` | Update Team/scope assignment when authorized |
| `POST` | `/api/v1/admin/users/{userId}/suspend` | Suspend eligible account |
| `POST` | `/api/v1/admin/users/{userId}/reactivate` | Reactivate eligible account |
| `POST` | `/api/v1/admin/users/{userId}/deactivate` | Deactivate while preserving history |

### 7.5 KPI assignments and targets

| Method | Logical endpoint | Purpose / authorization |
|---|---|---|
| `GET` | `/api/v1/admin/kpi-definitions` | Browse approved definitions; read-only for Admin |
| `GET` | `/api/v1/admin/kpi-definitions/{kpiId}` | View authorized definition metadata/formula read-only |
| `GET` | `/api/v1/admin/kpi-assignments` | List assignments in scope |
| `POST` | `/api/v1/admin/kpi-assignments` | Assign approved KPI to eligible Team, Member, **or individual Team Leader** within permanent or valid coverage scope; verify target_type/assignee ownership, explicit effective-dated target and allowed definition policy. |
| `PATCH` | `/api/v1/admin/kpi-assignments/{assignmentId}` | Update permitted assignment metadata |
| `POST` | `/api/v1/admin/kpi-assignments/{assignmentId}/end` | End assignment and preserve history |
| `GET` | `/api/v1/admin/kpi-assignments/{assignmentId}/targets` | List target versions |
| `POST` | `/api/v1/admin/kpi-assignments/{assignmentId}/targets` | Create permitted scoped target version |
| `PATCH` | `/api/v1/admin/targets/{targetId}` | Correct/update target only under versioning policy |
| `GET` | `/api/v1/admin/kpi-observations` | Query authorized deterministic results |
| `GET` | `/api/v1/admin/kpi-breaches` | Query authorized breaches |

The backend MUST reject Admin attempts to mutate `KPIDefinition.formula`, semantic-variable definitions, or global formula-engine behavior, even if the request is manually constructed.

### 7.6 Data sources, mapping, and quality

| Method | Logical endpoint | Purpose / authorization |
|---|---|---|
| `GET` | `/api/v1/admin/data-sources` | List sources accessible in the Admin’s scope |
| `GET` | `/api/v1/admin/data-sources/{sourceId}` | View safe source metadata/health |
| `GET` | `/api/v1/admin/data-sources/{sourceId}/mappings` | View authorized mappings |
| `PATCH` | `/api/v1/admin/data-sources/{sourceId}/mappings` | Update mapping only if explicitly permitted |
| `GET` | `/api/v1/admin/data-sources/{sourceId}/quality-results` | View validation result dimensions |
| `POST` | `/api/v1/admin/data-sources/{sourceId}/test` | Run test only if policy grants permission |
| `POST` | `/api/v1/admin/data-source-requests` | Request setup, activation, credential rotation, or policy change |
| `GET` | `/api/v1/admin/data-source-requests` | View requests in scope |

Only Super Admin APIs may perform final source activation/deactivation. Admin APIs expose scoped mapping/validation operations, tests, and requests only. No endpoint may return raw secrets. Non-ACTIVE sources must not feed KPI jobs.

### 7.7 Transfers

| Method | Logical endpoint | Purpose / authorization |
|---|---|---|
| `GET` | `/api/v1/admin/transfers` | List requests visible in scope |
| `GET` | `/api/v1/admin/transfers/{transferId}` | View transfer context after scope check |
| `POST` | `/api/v1/admin/transfers/{transferId}/approve` | Approve with permission and policy checks |
| `POST` | `/api/v1/admin/transfers/{transferId}/reject` | Reject with recorded reason |
| `POST` | `/api/v1/admin/member-transfers` | Direct transfer when explicitly authorized |

### 7.8 Alerts, root cause, reporting, access review, audit

| Method | Logical endpoint | Purpose / authorization |
|---|---|---|
| `GET` | `/api/v1/admin/alerts` | List scoped alerts |
| `GET` | `/api/v1/admin/alerts/{alertId}` | View alert lifecycle and follow-up |
| `POST` | `/api/v1/admin/alerts/{alertId}/acknowledge` | Acknowledge only if policy grants it |
| `POST` | `/api/v1/admin/alerts/{alertId}/resolve` | Requires `UPDATE` on Alert, assigned-scope check, acknowledgement, reason, and required follow-up complete |
| `GET` | `/api/v1/admin/root-cause-categories` | List categories available in scope |
| `POST` | `/api/v1/admin/root-cause-categories` | Create category when authorized |
| `PATCH` | `/api/v1/admin/root-cause-categories/{categoryId}` | Update category when authorized |
| `POST` | `/api/v1/admin/root-cause-categories/{categoryId}/deactivate` | Deactivate with dependency checks |
| `POST` | `/api/v1/admin/reports` | Generate basic report for authorized scope |
| `POST` | `/api/v1/admin/exports` | Export authorized data; audit required |
| `GET` | `/api/v1/admin/access-review/permissions` | Review Permissions |
| `GET` | `/api/v1/admin/access-review/data-access` | Review Data Access |
| `GET` | `/api/v1/admin/access-review/kpi-access` | Review KPI Access |
| `GET` | `/api/v1/admin/audit-events` | View permitted scoped audit events |
| `POST` | `/api/v1/admin/ai/kpi-explanations` | Request advisory explanation for authorized observation |

### 7.9 Standard error conditions

- `401 Unauthorized`: missing/invalid authentication or invalid session.
- `403 Forbidden`: role, scope, permission, MFA/session state, or policy does not allow the operation.
- `404 Not Found`: use consistently to avoid leaking the existence of resources outside scope where appropriate.
- `409 Conflict`: duplicate invitation, invalid lifecycle transition, stale version, overlapping effective dates, or concurrent transfer conflict.
- `422 Unprocessable Entity`: invalid field, target, threshold, mapping, or workflow input.
- `429 Too Many Requests`: rate-limited authentication, invitation, recovery, or export operations.
- `500 Internal Server Error`: generic safe response; detailed diagnostics belong in protected logs.

---

## 8. Logical data model and integrity requirements

This is a role-relevant logical mapping, not a final physical schema. Reuse shared entities across role blueprints rather than creating separate copies for each role.

### 8.1 Core entities

| Entity | Important fields/relationships | Admin-specific rule |
|---|---|---|
| `Organization` | `id`, `name`, `status`, metadata | Admin cannot change global ownership or organization-wide policy unless explicitly granted |
| `OrganizationUnit` | `id`, `organization_id`, `parent_id`, `name`, `type/metadata`, `status` | Admin can manage only permitted units; no hard-coded hierarchy |
| `Team` | `id`, `organization_unit_id`, `name`, `status` | Create/update/deactivate only within scope and with permission |
| `User` | `id`, profile, status, auth fields | Never expose credential/MFA secrets |
| `RoleAssignment` | `user_id`, `role`, effective dates, actor | Admin may assign Team Leader/Member only, never Admin/Super Admin |
| `ScopeAssignment` | `user_id`, resource/scope, effective dates, actor | Must be explicit and server-enforced |
| `TeamMembership` | `team_id`, `member_id`, start/end, status | Enforce one primary active Team per Member; preserve ended membership history |
| `TeamLeaderAssignment` | `team_id`, `team_leader_id`, start/end, status | Enforce one active Team per Team Leader; preserve ended assignment history |
| `Invitation` | token hash, role, scope, Team, expiry, status | Token never returned in list/detail APIs |
| `KPIDefinition` | formula, unit, aggregation, variables, version/status | Read-only to Admin |
| `KPIAssignment` | definition, organization, typed assignee (`Team`/`Member`/`TeamLeader`/authorized scope), owner, effective dates | Authorized Admin may assign to eligible TL/Member/Team in effective scope; enforce personal-ownership lookups. |
| `KPITarget` | assignment, target, thresholds, effective dates/version | Scope-specific change only when policy permits |
| `KPIObservation` | assignment, value, period, calculated_at, config versions | Immutable/reproducible result record |
| `KPIStatus` | assignment, period, optional observation, canonical status, config version | Derived deterministically; supports `NO_DATA` without a usable observation |
| `KPIBreach` | type, detected_at, related observation/config version | Preserve the detected event; alert resolution is separate |
| `DataSource` | organization owner, connector type, lifecycle state, metadata | Source ownership remains organization-level |
| `SourceScopeAccess` | source, scope/Team, allowed operations | Explicitly determines Admin access |
| `PhysicalFieldMapping` | source, physical field, semantic variable, version | Admin may edit only if authorized |
| `SemanticVariable` | stable semantic name/type/description | Definition governance is not an Admin formula-editing permission |
| `DataQualityResult` | source, run, dimension, outcome, timestamp | Must distinguish source/data quality from KPI performance |
| `Alert` | KPI assignment/observation, lifecycle, escalation level | Scope-filtered; lifecycle transitions validated |
| `RootCauseCategory` | name, status, scope/global applicability | Admin manages only permitted categories |
| `RootCauseRecord` | alert, category, note, actor, timestamp | Team Leader is the primary operational recorder |
| `FollowUpStatus` | alert/record, status, updated_by, timestamp | Keep MVP lightweight |
| `TransferRequest` | Member, source, destination, requester, decision, reason, status | Admin can approve/reject/direct-transfer only when authorized |
| `ReportExport` | actor, scope, filters, format, created_at | Export permission and masking required |
| `Notification` | recipient, type, resource, status, created_at | Never notify unauthorized recipients with restricted content |
| `AuditEvent` | actor, action, resource, before/after metadata, timestamp | Append-only through normal application workflow |
| `AIInsight` | input references, summary, confidence/limitations, created_at | Advisory only; no KPI truth mutation |

| `AdminCoverageAssignment` | organization, absent/covering existing Admin, covered units, verbs, UTC start/end, revocation, audit refs | Read-only to Admin; per-request valid effective rights, bounded by absent Admin's current authorization; permanent RoleAssignment is immutable via coverage. |

**KPI owner check:** For an individual Team Leader assignment, backend validates `assignee_type=TEAM_LEADER`, `assignee_user_id` is currently eligible and located in a Team covered by effective Admin scope, plus definition policy and explicit target. No automatic aggregate into Team KPI.

### 8.2 Integrity rules

1. Every scope-sensitive resource is associated with an organization and/or an explicit scope path.
2. Every mutation validates the actor’s current scope and permission in the backend.
3. A Team must belong to an `OrganizationUnit` in the same organization.
4. Organization-unit parent relationships must be acyclic.
5. A Team Leader assignment must reference an enabled user with the Team Leader role.
6. A Team membership must reference an eligible Member and an active/allowed Team.
7. An Admin cannot create or change a role assignment to Admin/Super Admin.
8. Invitation tokens must be random, time-limited, revocable, and stored safely (prefer token hash).
9. KPI assignments must reference approved definitions and eligible scopes.
10. Target versions must not overlap unless an explicit precedence policy allows it.
11. Historical KPI observations must retain the relevant formula/configuration/target version references.
12. Only ACTIVE sources may feed KPI processing.
13. Source quality failures must not be re-labelled as poor business performance.
14. Transfers must preserve history and be atomic.
15. Audit events must not be editable/deletable by ordinary Admin actions.
16. Exports and AI requests must be filtered/masked at the API/query boundary.
17. Background jobs must enforce the same scope and source-state rules as interactive requests.
18. Root-cause categories with existing records cannot be hard-deleted if doing so would break history; use deactivation or versioning.

---

## 9. Admin authorization matrix

The table is a baseline. Every row still requires the explicit permission and scope check.

| Resource/action | Super Admin | Admin | Team Leader | Member |
|---|---|---|---|---|
| Create/invite Admin | Allowed | **Forbidden** | Forbidden | Forbidden |
| Create/invite Team Leader | **Forbidden in v1.2; Admin is the inviter** | Allowed within assigned scope | Forbidden | Forbidden |
| Create/invite Member | **Forbidden in v1.2; Admin is the inviter** | Allowed within assigned scope | Forbidden | Forbidden |
| Create/update Team | Organization-wide oversight/configuration | Allowed within assigned scope | Forbidden | Forbidden |
| Assign Team Leader/Member to Team | Organization-wide governance | Allowed within assigned scope | Forbidden | Forbidden |
| Create/edit KPI definition/formula | Allowed under KPI governance | **Forbidden** | Forbidden | Forbidden |
| Assign approved KPI | Organization-wide governance | Allowed within scope | **Forbidden** | Forbidden |
| Set permitted scoped target/threshold | KPI target policy/templates; no implicit assignment inheritance | Allowed within scope and policy | **Forbidden** | Forbidden |
| View KPI data | Organization-wide subject to data policy | Assigned scope only | Assigned Team | Own/explicitly authorized |
| Manage source connector-wide policy/secrets | Organization-wide role/policy only | **Forbidden; request changes from Super Admin** | Forbidden | Forbidden |
| View authorized source health/mappings | Organization-wide as authorized | Assigned scope only | Only if explicitly authorized for Team operations | Only if explicitly authorized |
| Approve/reject Member transfer | Organization-wide policy as authorized | Allowed when scope/permission policy permits | Forbidden | Forbidden |
| Directly transfer Member | As policy permits | Allowed when explicitly authorized | Forbidden | Forbidden |
| Request transfer | Not an ordinary operational request | Not applicable to self-admin authority; may initiate if policy permits | Allowed | Not in baseline unless separately approved |
| Manage root-cause categories | Organization-wide categories/policy | Permitted categories in scope | Record cause, not category governance | Context only |
| Acknowledge alert | As configured | If policy grants it | Allowed for assigned Team according to policy | Allowed for authorized alert if permitted |
| Record root cause/follow-up | Oversight | View/oversight; operational record as explicitly permitted | Primary operational responsibility | Context/comments/evidence only |
| Export report | Authorized organization-wide | Authorized scope only | Team-scope if explicitly permitted | Own/explicitly authorized if permitted |
| View audit | Organization-wide according to policy | Relevant scope and permission only | Limited operational events if permitted | Limited own relevant events if permitted |

**Important:** “Allowed” never means unbounded access. It means the action is in the role’s potential responsibility; the backend still enforces permission, scope, lifecycle, and data policy.

---

**v1.3 authorization additions:**

| Resource/action | Admin | Super Admin | TL | Member |
|---|---|---|---|---|
| Assign approved KPI to individual Team Leader + explicit scoped target | Allowed under effective scope/ASSIGN/target policy | Governance as authorized | Forbidden | Forbidden |
| View own individual TL KPI | Admin may view only authorized scoped assignment | Organization-wide under policy | Exact authenticated TL own assignment + VIEW | Only own/explicitly authorized different record |
| Grant/revoke Admin temporary coverage | Forbidden | Allowed and audited | Forbidden | Forbidden |
| Use temporarily delegated Admin permissions | Valid time/scope/verb subset only | Not applicable | Forbidden | Forbidden |
| Invite Co-Super Admin or approve AI structure draft | Forbidden | Authorized | Forbidden | Forbidden |

**High-risk denials:** prevent role elevation through coverage; unauthorized Team Leader assignee IDs, foreign-organization assignment, expired/revoked grants, stale covering Admin recipient, and forgery of absent Admin identity.

## 10. Security, audit, and privacy requirements

### 10.1 Backend authorization

For every protected read/write/export/AI request:

1. authenticate the principal and validate the session;
2. confirm the account is enabled and mandatory MFA is satisfied;
3. resolve role assignments and effective scope from trusted server-side records;
4. load the target resource and its organization/scope relationship;
5. evaluate the required permission;
6. validate lifecycle and business constraints;
7. apply field-level filtering/masking;
8. execute the operation transactionally when multiple records change;
9. write the audit event for sensitive operations;
10. return only authorized fields.

Do not rely on route names, UI visibility, hidden form fields, or client-provided scope claims alone.

### 10.2 Audit events required at minimum

Audit:
- invitation create/resend/revoke/accept;
- user suspension/reactivation/deactivation;
- Team create/update/deactivation;
- Team Leader/Member assignment changes;
- role/scope/permission changes;
- KPI assignment and target/threshold version changes;
- source mapping/quality configuration and source action requests;
- transfer request creation, approval, rejection, and direct transfer;
- root-cause category changes;
- alert acknowledgement/resolution when performed by Admin;
- report generation/export;
- access-review changes and security-sensitive actions;
- MFA recovery and relevant authentication security events.

Recommended fields: actor ID, actor role, action, resource type/ID, timestamp, outcome, request/correlation ID, scope, reason where required, and minimal before/after metadata. Never store passwords, raw tokens, MFA secrets, or connector secrets in audit payloads.

### 10.3 Sensitive-field protection

- Mask sensitive fields at API/query layer before UI rendering and export.
- Never return raw connector credentials or invitation tokens.
- Restrict access to identity and operational data by purpose and scope.
- Apply rate limiting to authentication, recovery, invitation, and export endpoints.
- Protect session cookies/tokens according to the selected authentication design.
- Use secure transport and secret storage appropriate to the deployment.
- Use generic errors where detailed errors would expose account/resource existence.
- Retain only data required by the approved retention policy; default retention is one year for audit records and 12 months after case resolution for evidence; organization-configurable data-retention rules apply to other records.

### 10.4 Required security tests

- Admin cannot invite or promote Admin/Super Admin.
- Admin cannot change their own role/scope.
- Admin cannot access another Admin’s unrelated scope.
- Direct API requests cannot bypass Team, KPI, source, transfer, or export scope restrictions.
- Admin cannot modify KPI definitions/formulas or semantic-variable definitions.
- Team Leader cannot modify KPI definitions, formulas, targets, or thresholds.
- Invitation tokens expire/revoke and cannot be reused after invalidation.
- MFA cannot be bypassed by direct endpoint access.
- Export and AI endpoints enforce scope and field masking.
- Source credentials never appear in responses/logs.
- Transfer writes are atomic and audit the decision.
- Revoked scope/permissions stop authorizing subsequent requests.
- Audit entries cannot be edited/deleted through ordinary application endpoints.

---

## 11. UML diagram source inventory

Use PlantUML or another approved UML tool. The source below is a baseline to derive diagrams from; adapt layout without changing the role rules. Use `«include»` and `«extend»` with correct spelling and arrow direction. Do not create unjustified relationships.

### 11.1 Admin use-case diagram

```plantuml
@startuml
left to right direction
actor Admin
actor "Super Admin" as SA
actor "Team Leader" as TL
actor Member
actor "Background Worker" as Worker
actor "AI Insights Service" as AI

rectangle NUWERAA {
  usecase "Sign in with MFA" as UC1
  usecase "View scoped dashboard" as UC2
  usecase "Manage Teams in scope" as UC3
  usecase "Invite Team Leader" as UC4
  usecase "Invite Member" as UC5
  usecase "Manage scoped assignments" as UC6
  usecase "Assign approved KPI" as UC7
  usecase "Configure scoped target" as UC8
  usecase "Inspect source health" as UC9
  usecase "Configure permitted mapping" as UC10
  usecase "Review Permissions" as UC11
  usecase "Review Data Access" as UC12
  usecase "Review KPI Access" as UC13
  usecase "Approve/reject transfer" as UC14
  usecase "Directly transfer Member" as UC15
  usecase "Monitor alerts/follow-up" as UC16
  usecase "Manage root-cause categories" as UC17
  usecase "Generate/export report" as UC18
  usecase "Request AI explanation" as UC19
  usecase "View scoped audit events" as UC20
  usecase "Validate/ingest data" as UC21
  usecase "Calculate KPI deterministically" as UC22
  usecase "Resolve scoped alert" as UC23
  usecase "Assign KPI to eligible Team Leader" as UC24
  usecase "Use valid temporary Admin coverage" as UC25
  usecase "View AI anomaly/hypothesis (advisory)" as UC26
}
Admin --> UC1
Admin --> UC2
Admin --> UC3
Admin --> UC4
Admin --> UC5
Admin --> UC6
Admin --> UC7
Admin --> UC8
Admin --> UC9
Admin --> UC10
Admin --> UC11
Admin --> UC12
Admin --> UC13
Admin --> UC14
Admin --> UC15
Admin --> UC16
Admin --> UC17
Admin --> UC18
Admin --> UC19
Admin --> UC20
Worker --> UC21
Worker --> UC22
Admin --> UC23
Admin --> UC24
Admin --> UC25
Admin --> UC26
note bottom of UC25
Coverage is bounded to absent Admin current rights;
no Super Admin privileges and no impersonation.
end note
AI --> UC19
TL --> UC14 : submits request
SA --> UC11 : organization-wide policy
note bottom of UC7
KPI definition/formula is read-only to Admin.
end note
note bottom of UC15
Only with explicit transfer authority.
end note
@enduml
```

### 11.2 Invitation activity diagram

```plantuml
@startuml
start
:Admin selects Team Leader or Member invitation;
:Backend authenticates Admin and checks MFA/session;
:Resolve Admin role, scope, and CREATE/ASSIGN permission;
if (Authorized in requested scope?) then (yes)
  :Validate invitee fields and Team/scope;
  :Fix role server-side;
  if (No conflicting active account/invitation?) then (yes)
    :Create expiring invitation token safely;
    :Send invitation using configured provider;
    :Display pending status without raw token;
    :Invitee validates invitation;
    :Complete account activation and mandatory MFA;
    :Activate account with assigned role/scope;
    :Audit invitation and activation;
  else (no)
    :Return safe conflict response;
  endif
else (no)
  :Deny request and record security event as required;
endif
stop
@enduml
```

### 11.3 Invite Member sequence diagram

```plantuml
@startuml
actor Admin
participant "Web UI" as UI
participant "REST API" as API
participant "Authorization Service" as AuthZ
database PostgreSQL as DB
participant "Invitation Provider" as Mail

Admin -> UI: Enter invitee and Team
UI -> API: POST /admin/invitations/members
API -> AuthZ: Check role + scope + CREATE/ASSIGN
AuthZ --> API: Allow/deny
alt allowed
  API -> DB: Validate Team, duplicate rules, create invitation
  DB --> API: Invitation metadata
  API -> Mail: Send secure invitation
  Mail --> API: Delivery result
  API -> DB: Record audit event/status
  API --> UI: Pending invitation status
else denied
  API --> UI: Safe 403/404 response
end
@enduml
```

### 11.4 KPI assignment and target sequence

```plantuml
@startuml
actor Admin
participant UI
participant "REST API" as API
participant "Authorization Service" as AuthZ
participant "KPI Assignment Service" as KPI
database PostgreSQL as DB
participant "KPI Worker" as Worker

Admin -> UI: Select approved KPI and eligible Team/Member/Team Leader assignee
note over Admin,UI
For personal TL assignee, verify eligible user in currently authorized
permanent or valid temporary coverage scope. No implicit Team roll-up.
end note
UI -> API: Create assignment + target request
API -> AuthZ: Validate role, effective scope/coverage, ASSIGN/UPDATE
AuthZ --> API: Decision
alt allowed
  API -> KPI: Validate definition, assignee type/owner, unit, dates
  KPI -> DB: Load definition and target versions
  DB --> KPI: Current configuration
  KPI -> KPI: Require explicit assignment target, effective dates/versions
  KPI -> DB: Transaction: create assignment and target version
  DB --> KPI: Commit
  KPI --> API: Assignment and version IDs
  API --> UI: Success + effective date/version
  Worker -> DB: Load ACTIVE sources and applicable configuration
  Worker -> Worker: Deterministic calculation
  Worker -> DB: Persist observation/status/breach
else denied or invalid
  API --> UI: Safe authorization/validation error
end
@enduml
```

### 11.5 Transfer approval sequence

```plantuml
@startuml
actor "Team Leader" as TL
actor Admin
participant UI
participant "REST API" as API
participant "Transfer Service" as TS
participant "Authorization Service" as AuthZ
database PostgreSQL as DB
participant "Notification Service" as Notify

TL -> API: Submit transfer request
API -> TS: Validate requester and destination
TS -> DB: Store pending request
DB --> TS: Request ID
TS --> API: Pending
API --> TL: Request status

Admin -> UI: Review request
UI -> API: Approve/reject transfer
API -> AuthZ: Check APPROVE + scope
AuthZ --> API: Allow/deny
alt allowed and valid
  API -> TS: Execute decision
  TS -> DB: Transaction: update membership/history + request + audit
  DB --> TS: Commit
  TS -> Notify: Notify authorized affected users
  TS --> API: Final status
  API --> UI: Success
else denied or invalid
  API --> UI: Safe error; no partial transfer
end
@enduml
```

### 11.6 Role-relevant logical domain projection

This is a role-oriented projection, not a separate canonical schema. Shared entity names and semantics follow the common model in Section 1 and the cross-role canonical model delivered with this blueprint set. Omitted classes are outside this role view; they must not be redefined differently in implementation.

```plantuml
@startuml
hide methods
skinparam classAttributeIconSize 0

class Organization {
  id
  name
  status
}
class OrganizationUnit {
  id
  organization_id
  parent_id
  name
  status
}
class Team {
  id
  organization_unit_id
  name
  status
}
class User {
  id
  email
  status
}
class RoleAssignment {
  user_id
  role
  effective_from
  effective_to
}
class ScopeAssignment {
  user_id
  scope_type
  scope_id
  effective_from
  effective_to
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
class Invitation {
  id
  role
  status
  expires_at
}
class KPIDefinition {
  id
  formula_version
  status
}
class KPIAssignment {
  id
  kpi_definition_id
  target_type (Team, Member, Team Leader, Scope)
  target_id
  status
}
class KPITarget {
  id
  assignment_id
  target_value
  warning_threshold
  critical_threshold
  effective_from
  effective_to
}
class KPIObservation {
  id
  assignment_id
  period
  value
  calculated_at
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
class DataSource {
  id
  organization_id
  lifecycle_state
}
class PhysicalFieldMapping {
  id
  source_id
  semantic_variable_id
  version
}
class SemanticVariable {
  id
  name
  data_type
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
}
class TransferRequest {
  id
  member_id
  source_team_id
  destination_team_id
  status
}
class AuditEvent {
  id
  actor_id
  action
  created_at
}

Organization "1" o-- "*" OrganizationUnit
OrganizationUnit "1" o-- "*" OrganizationUnit : parent/child
OrganizationUnit "1" o-- "*" Team
User "1" -- "*" RoleAssignment
User "1" -- "*" ScopeAssignment
User "1" -- "*" TeamMembership
Team "1" -- "*" TeamMembership
User "1" -- "*" Invitation : invitee/actor references
KPIDefinition "1" -- "*" KPIAssignment
KPIAssignment "1" -- "*" KPITarget
KPIAssignment "1" -- "*" KPIObservation
KPIAssignment "1" -- "*" KPIStatus : status by period
KPIObservation "0..1" -- "0..1" KPIStatus : optional usable observation
KPIObservation "1" -- "*" KPIBreach
Organization "1" -- "*" DataSource : owns
DataSource "1" -- "*" PhysicalFieldMapping
SemanticVariable "1" -- "*" PhysicalFieldMapping
KPIAssignment "1" -- "*" Alert
KPIObservation "0..1" -- "*" Alert : observation context
KPIBreach "0..1" -- "*" Alert : may trigger
Alert "1" -- "*" RootCauseRecord
RootCauseCategory "1" -- "*" RootCauseRecord
User "1" -- "*" TransferRequest : requester/decision actor
Team "1" -- "*" TransferRequest : source/destination
User "1" -- "*" AuditEvent : actor
note right of KPIDefinition
Admin cannot create/edit formula.
end note
note right of KPITarget
Admin may manage scoped target
versions when policy permits.
end note
class AdminCoverageAssignment {
  id
  absent_admin_id
  covering_admin_id
  scope_units
  allowed_verbs
  starts_at_utc
  ends_at_utc
  revoked_at?
}
AdminCoverageAssignment "*" --> "1" User : covering/absent Admin
note right of AdminCoverageAssignment
Effective only for the current bounded subset
of absent Admin permissions. Never impersonation.
end note
@enduml
```

### 11.7 Transfer-request state machine

```plantuml
@startuml
[*] --> PENDING : Team Leader submits
PENDING --> APPROVED : authorized Admin approves
PENDING --> REJECTED : authorized Admin rejects
PENDING --> CANCELLED : requester cancels if policy allows
APPROVED --> [*]
REJECTED --> [*]
CANCELLED --> [*]
note right of APPROVED
Membership change must be atomic
and historical membership is retained.
end note
@enduml
```

### 11.8 Component diagram

```plantuml
@startuml
component "React Admin UI" as UI
component "REST API / Modular Monolith" as API
component "Authentication + MFA" as Auth
component "Authorization (Role+Scope+Permission)" as AuthZ
component "Organization & Team Module" as Org
component "User & Invitation Module" as Users
component "KPI Assignment & Target Module" as KPI
component "Data Source / Mapping Module" as Data
component "Transfer Module" as Transfer
component "Alerts & Follow-up Module" as Alerts
component "Reports & Export Module" as Reports
component "Audit Module" as Audit
component "AI Insights Module" as AI
database "PostgreSQL" as DB
component "Background Worker/Scheduler" as Worker

UI --> API
API --> Auth
API --> AuthZ
API --> Org
API --> Users
API --> KPI
API --> Data
API --> Transfer
API --> Alerts
API --> Reports
API --> Audit
API --> AI
Auth --> DB
AuthZ --> DB
Org --> DB
Users --> DB
KPI --> DB
Data --> DB
Transfer --> DB
Alerts --> DB
Reports --> DB
Audit --> DB
AI --> DB : authorized/minimized context
Worker --> DB
Worker --> Data
Worker --> KPI
Worker --> Alerts
@enduml
```

---

### 11.9 Temporary Admin Coverage authorization and escalation sequence (v1.3)

```plantuml
@startuml AD_TemporaryCoverageAuthorizationSequence
actor "Covering Admin" as ADMIN
participant "REST API" as API
participant "Authorization Service" as AUTH
participant "Admin Coverage Resolver" as COV
database PostgreSQL as DB
participant "Alert Scheduler" as ALERT
ADMIN -> API: Request scoped Admin operation
API -> AUTH: Validate session, MFA, Role + Scope + Permission
AUTH -> COV: Resolve current permanent + valid temporary rights
COV -> DB: Load absent Admin current entitlement, interval/revocation
DB --> COV: Effective bounded covering authorization
alt Eligible scope and action at current UTC time
  COV --> AUTH: Allow permitted subset
  AUTH --> API: Allowed; audit grant source on mutations
  ALERT -> COV: Request Admin escalation recipient after 60m
  COV --> ALERT: Eligible covering Admin for covered scope
else Expired, revoked, invalid account or beyond absent Admin rights
  COV --> AUTH: Deny
  AUTH --> API: Safe denied result
end
note bottom
Temporary coverage never changes permanent Admin RoleAssignment,
never impersonates absent Admin, never grants Super Admin authority.
end note
@enduml
```

## 12. Acceptance criteria

### 12.1 Authentication and account management

- [ ] Admin cannot access protected pages/APIs before successful authentication and mandatory MFA.
- [ ] Disabled/suspended accounts and revoked sessions are rejected.
- [ ] Admin can invite Team Leaders and Members only within the authorized scope.
- [ ] Invitation recipients cannot change their assigned role, organization, or scope.
- [ ] Expired/revoked invitation tokens cannot activate accounts.
- [ ] Admin cannot create/invite/promote an Admin or Super Admin.
- [ ] User deactivation preserves historical records.

### 12.2 Scope and organization structure

- [ ] Dashboard, directory, Team, KPI, source, transfer, audit, and export results are server-filtered to scope.
- [ ] Changing an ID in a URL/body cannot expose another scope’s resource.
- [ ] Dynamic OrganizationUnit nesting works without hard-coded Branch/Division/Department levels.
- [ ] Invalid hierarchy cycles and cross-organization Team links are rejected.
- [ ] Team deactivation checks dependencies and does not delete history.

### 12.3 KPI governance

- [ ] Admin can assign approved KPI definitions within scope when authorized.
- [ ] Admin can manage permitted scope-specific target versions.
- [ ] Admin resolves an acknowledged alert only within assigned scope, with UPDATE permission, reason, and required follow-up complete.
- [ ] Admin cannot edit KPI formulas, global definitions, or semantic-variable definitions.
- [ ] Team Leader cannot edit KPI definitions, formulas, targets, or thresholds.
- [ ] Historical observations preserve the configuration version used.
- [ ] `NO_DATA` and `STALE` remain distinct from business-performance statuses.

### 12.4 Data sources

- [ ] Admin can view only authorized source metadata and health.
- [ ] Raw credentials/secrets never appear in the UI, API responses, exports, or ordinary logs.
- [ ] Only ACTIVE sources feed KPI processing.
- [ ] Activation cannot bypass connection, mapping, validation, quality, authorization, or audit gates.
- [ ] Source-quality failures are not automatically classified as poor KPI performance.

### 12.5 Transfers, alerts, and reports

- [ ] Team Leader can request a transfer but cannot approve it.
- [ ] Admin approval/rejection/direct transfer is permission- and scope-checked.
- [ ] Transfer updates are atomic and preserve historical memberships and KPI/alert records.
- [ ] Alert lifecycle transitions are validated and timestamped.
- [ ] Reports and exports enforce field masking and scope filtering server-side.
- [ ] AI explanations are clearly advisory and do not mutate KPI truth.
- [ ] Sensitive actions generate audit events.

---

- [ ] Authorized scoped Admin may assign an approved KPI to eligible individual Team Leader with explicit effective-dated target; read-only TL retrieval stays owner-scoped.
- [ ] Temporary Admin coverage preserves permanent scope and only adds valid bounded rights with expiry/revocation checked on each API call.
- [ ] Covered Admin receives scoped Admin-level escalation while active; canonical elapsed timers remain unchanged.
- [ ] Admin receives only authorized AI summary, explanation, hypothesis and basic anomaly insights; it cannot request AI organizational structure creation or trigger AI-driven KPI mutation.

## 13. Test inventory

### 13.1 Positive tests

1. Admin signs in and completes MFA.
2. Admin views the scoped dashboard and sees only authorized Teams/KPIs/alerts.
3. Admin creates a Team under an authorized organizational unit.
4. Admin invites a Team Leader and assigns an eligible Team.
5. Admin invites a Member and assigns an eligible Team.
6. Invitee activates the account and completes mandatory MFA.
7. Admin assigns an approved KPI to a Team within scope.
8. Admin creates a valid scope-specific target version.
9. Admin inspects authorized source health and quality outcomes.
10. Admin updates a mapping where permission and source policy allow it.
11. Admin reviews Permissions, Data Access, and KPI Access.
12. Admin approves a valid transfer and history is retained.
13. Admin rejects a transfer with a recorded reason.
14. Admin performs a direct transfer where explicitly authorized.
15. Admin generates and exports a permitted basic report.
16. Admin requests an AI explanation and deterministic KPI fields remain unchanged.
17. Admin views permitted scoped audit events.
18. Admin resolves an acknowledged alert within assigned scope with UPDATE permission, reason, and required follow-up complete.

### 13.2 Negative/security tests

1. Admin attempts to invite an Admin.
2. Admin attempts to assign Super Admin role through a modified payload.
3. Admin attempts to change their own role or scope.
4. Admin requests a Team outside scope by changing its ID.
5. Admin attempts to create a Team under an out-of-scope unit.
6. Admin attempts to read or mutate another scope’s KPI assignment.
7. Admin attempts to edit a KPI formula or semantic-variable definition.
8. Admin attempts to change a target version outside policy or with overlapping effective dates.
9. Team Leader attempts to edit a target/threshold.
10. Admin attempts to read connector secrets.
11. Admin attempts final source activation even after validation passes → denied; only Super Admin may activate/deactivate.
12. Admin attempts to activate an unvalidated/non-ACTIVE source without authority.
13. A background job attempts to process a non-ACTIVE source.
14. Admin exports a field they are not allowed to view.
15. Admin calls the AI endpoint with an out-of-scope observation ID.
16. Team Leader attempts to approve their own transfer request.
17. Transfer destination becomes invalid between review and commit.
18. Concurrent transfer requests attempt to change the same Member’s active membership.
19. Admin tries to delete historical KPI observations, alert records, or audit events.
20. Revoked scope is still present in a cached dashboard/API response.
21. An AI response is incorrectly written back as a KPI value/status.
22. Invitation token is expired, revoked, reused, or superseded.
23. MFA recovery is attempted without the approved verification flow.

### 13.3 Test levels

- **Unit:** permission evaluator, scope resolver, invitation token validation, target-version validation, transfer policy, masking rules.
- **Integration:** REST API + PostgreSQL transactions, audit creation, notification dispatch, data-source lifecycle, KPI assignment/target versioning.
- **End-to-end:** Admin sign-in/MFA, Team creation, invite activation, KPI assignment, transfer review, report export.
- **Security:** IDOR/BOLA tests, privilege escalation, scope escape, secrets leakage, CSRF/session protection as applicable, rate limits, audit tampering.
- **Data correctness:** invalid/missing/stale inputs, deterministic repeatability, effective-date selection, source state gating.

---

### 13.4 Version 1.3 coverage / Team Leader KPI tests

| Test ID | Test | Expected result |
|---|---|---|
| `AD-T-123` | Assign KPI to eligible Team Leader within effective scope | Valid individual assignee and explicit versioned target, audited |
| `AD-T-124` | Assign TL outside permanent+temporary scope / another organization | Denied, no observation leakage |
| `AD-T-125` | Grant expires / revoked during cached Admin session | Delegated API permission removed immediately |
| `AD-T-126` | Original absent Admin's scope shrinks during coverage | Covering effective rights shrink accordingly |
| `AD-T-127` | Valid covering Admin handles allowed transfer/KPI assignment/alert | Within delegated verbs+units only, permanent role unchanged |
| `AD-T-128` | Admin attempts inviting Co-Super Admin or AI structure confirm | Backend denial |
| `AD-T-129` | Admin requests AI explanation/summary/anomaly with unauthorized KPI | Blocked before AI call, no content leak |
| `AD-T-130` | Coverage recipient and D-09 escalation time check | Correct Admin-level covered recipient, UTC elapsed time unchanged |

## 14. Cross-role handoffs and dependencies

| Handoff | From | To | Contract |
|---|---|---|---|
| Admin account setup | Super Admin | Admin | Super Admin assigns Admin role and scope; Admin cannot create another Admin |
| Team Leader onboarding | Admin | Team Leader | Admin creates invitation and assigns authorized Team; Team Leader cannot create users/Teams |
| Member onboarding | Admin | Member | Admin creates invitation and assigns role/scope/Team; Member cannot self-select |
| KPI governance | Super Admin | Admin | Super Admin publishes approved KPI definitions/formulas; Admin assigns approved KPIs and manages permitted scoped targets |
| Operational monitoring | Admin | Team Leader | Admin creates Team/assignments; Team Leader monitors and manages operational follow-up |
| Transfer request | Team Leader | Admin | Team Leader submits request; Admin approves/rejects or performs authorized direct transfer |
| Root cause/follow-up | Team Leader | Admin | Team Leader records operational root cause and follow-up; Admin oversees scoped status and permitted category governance |
| Member participation | Team Leader/Admin | Member | Member may acknowledge permitted alerts, add context, submit evidence, and view authorized follow-up; never changes KPI truth |
| Source configuration | Super Admin | Admin | Super Admin controls org-wide source policy; Admin works with scoped source access/mappings only when authorized |
| KPI processing | Active sources/worker | All authorized roles | Worker validates inputs and calculates deterministic KPI values; role-based views filter results |
| AI explanation | KPI engine | Admin/Team Leader/Member | AI explains authorized results; output is advisory and cannot mutate KPI truth |
| Audit | All roles/services | Authorized reviewers | Sensitive mutations generate auditable events; visibility is scoped |

### 14.1 Shared dependency contract

The Admin blueprint depends on the shared implementation of:
- identity, authentication, mandatory MFA, and session revocation;
- dynamic organization hierarchy and scope resolution;
- central backend authorization using Role + Scope + Permission;
- invitation lifecycle and secure token handling;
- KPI definition/assignment/target/observation/status/breach separation;
- organization-owned data sources and source lifecycle gates;
- raw-data validation and semantic mapping;
- deterministic KPI calculation;
- alert lifecycle and audit logging;
- safe report/export and AI advisory boundaries.

Do not implement independent authorization logic separately inside each Admin page. Reuse shared authorization/domain services.

---

## 15. Requirements traceability

| Requirement group | Feature IDs | Main UI pages | Main APIs | Key tests |
|---|---|---|---|---|
| Authentication/MFA | `AD-F-001`–`AD-F-010` | `AD-UI-001`, `AD-UI-020` | `/auth/*`, `/me` | MFA bypass, revoked session, recovery |
| Dashboard/scope | `AD-F-011`–`AD-F-020` | `AD-UI-002` | `/admin/dashboard`, `/admin/work-queue` | Scope filtering, stale data |
| Structure/Teams | `AD-F-021`–`AD-F-030` | `AD-UI-003`, `AD-UI-004` | `/admin/organization-structure`, `/admin/teams/*` | hierarchy integrity, scope escape |
| User lifecycle | `AD-F-031`–`AD-F-046` | `AD-UI-005`–`AD-UI-008` | `/admin/invitations/*`, `/admin/users/*` | invitation expiry, privilege escalation |
| Access review | `AD-F-047`–`AD-F-056` | `AD-UI-018` | `/admin/access-review/*` | backend authorization, revocation |
| KPI assignment/targets | `AD-F-057`–`AD-F-072` | `AD-UI-009`–`AD-UI-011` | `/admin/kpi-assignments/*`, `/admin/targets/*` | formula protection, versioning |
| Data sources | `AD-F-073`–`AD-F-084` | `AD-UI-012`, `AD-UI-013` | `/admin/data-sources/*`, `/admin/data-source-requests` | source state gate, secret masking |
| Transfers | `AD-F-085`–`AD-F-095` | `AD-UI-014` | `/admin/transfers/*`, `/admin/member-transfers` | atomicity, approval authority |
| Alerts/root cause | `AD-F-096`–`AD-F-106` | `AD-UI-015`, `AD-UI-016` | `/admin/alerts/*`, `/admin/root-cause-categories/*` | lifecycle, AI/human separation |
| Reporting/AI | `AD-F-107`–`AD-F-116` | `AD-UI-017` | `/admin/reports`, `/admin/exports`, `/admin/ai/*` | masking, scope-filtered export |
| Notifications/audit | `AD-F-117`–`AD-F-122` | `AD-UI-019`, `AD-UI-021` | `/admin/audit-events` | audit immutability, safe display |

| Team Leader individual KPI assignment | `AD-F-060`–`AD-F-068`, `AD-UC-025` | KPI assignment form/target editor | `/api/v1/admin/kpi-assignments`, `/targets` | `AD-T-123`, `AD-T-124` |
| Temporary Admin Coverage | `AD-F-123`–`AD-F-127`, `AD-UC-026` | Effective-scope badge/expiry in Admin UI | `/api/v1/admin/me/effective-scopes`, all protected APIs | `AD-T-125`–`AD-T-128`, `AD-T-130` |
| Scoped AI advisory support | `AD-F-128`, `AD-UC-027` | Scoped dashboard/AI insight | Existing `/api/v1/admin/ai/*` | `AD-T-129`, `AI-T-06`, `AI-T-07` |

---

**Traceability additions above extend the §15 table.** All implementation and security tests remain to be executed.

## 16. Preserved Version 1.2 decisions and Version 1.3 Admin additions

The 15 cross-role decision groups in `NUWERAA_00_Decision_Log_v1.2.md` are approved and closed. In particular: Admin scope includes assigned OrganizationUnits and descendants; overlapping scopes combine; missing explicit permission denies; Team Leaders and Members are the only roles Admin may invite; targets are explicit/effective-dated/versioned; source activation/deactivation remains Super Admin-controlled; Admin may resolve only scoped alerts with a reason and required follow-up complete; exports are scoped and audited.

### Provider-neutral implementation selections

Email provider, AI provider/model, hosting provider, secret-manager product, initial connector catalogue, and source-specific quality thresholds remain deployment/source configuration choices. Do not enable a source until its quality thresholds and validation configuration are explicitly set. These choices do not expand Admin permissions.

### Decisions outside the approved 15 groups

Transfer edge cases and account suspension/reactivation details must follow least privilege and the existing Role + Scope + Permission rule. Do not add cross-scope transfer or account-management authority without a versioned project change approval. This section does not re-open any approved v1.2 decision.

---


## 17. Cross-blueprint consistency checklist

The cross-role validation baseline is recorded in the Version 1.2 decision log and final validation report; any subsequent change must be propagated to all affected blueprints.

- [ ] Role names are exactly Super Admin, Admin, Team Leader, and Member.
- [ ] Only Super Admin creates/invites Admins.
- [ ] Admin creates/invites Team Leaders and Members only within authorized scope.
- [ ] Admin cannot create another Admin or promote users to Admin/Super Admin.
- [ ] Team Leader cannot create users/Teams or edit KPI definitions, formulas, targets, or thresholds.
- [ ] Member cannot self-register into an organization or self-select role/scope/Team.
- [ ] MFA is mandatory for all four roles.
- [ ] Authorization is Role + Scope + Permission and enforced in the backend.
- [ ] Organization structure is dynamic: Organization → OrganizationUnit(parent/child) → Team.
- [ ] KPI entities remain separated: definition, assignment, target, observation, status, breach.
- [ ] KPI status meanings are consistent: ON_TRACK, WARNING, CRITICAL, NO_DATA, STALE.
- [ ] WARNING/CRITICAL are not automatically TARGET_MISSED.
- [ ] Target/configuration versioning preserves historical interpretation.
- [ ] Organization-owned data source ownership is distinct from scoped access.
- [ ] Only ACTIVE sources feed KPI processing and activation gates are consistent.
- [ ] Data-quality failures are not confused with business-performance failures.
- [ ] Team Leader requests transfers; Admin approves/rejects or directly transfers only when authorized.
- [ ] Alert lifecycle is OPEN → ACKNOWLEDGED → RESOLVED.
- [ ] AI causes are hypotheses; AI never changes deterministic KPI truth.
- [ ] Member acknowledgement/context/evidence/follow-up never directly changes KPI truth.
- [ ] “Review Configuration” uses Review Permissions, Review Data Access, Review KPI Access.
- [ ] Regulatory wording avoids unsupported full-compliance claims.
- [ ] UML relationship labels use `«include»` and `«extend»` correctly and arrows are checked.
- [ ] API scope enforcement, masking, audit, and transaction requirements match all role blueprints.
- [ ] Any remaining ambiguity is listed in the decision log, not silently resolved.

---

## 18. Instructions for another AI platform

Use this document as the **Admin role specification** for NUWERAA, not as permission to rewrite the whole project architecture.

1. Treat the MUST/MUST NOT rules and shared canonical rules as binding.
2. Keep Admin behavior inside its assigned organizational scope and explicit permissions.
3. Do not grant Admin the ability to create or promote Admin/Super Admin accounts.
4. Do not grant Admin the ability to edit KPI definitions, formulas, or semantic-variable definitions.
5. Allow Admin to manage approved KPI assignments and permitted scope-specific target versions.
6. Keep Team Leader and Member responsibilities distinct.
7. Enforce authorization in backend APIs and data queries; never rely on UI hiding.
8. Preserve source lifecycle gates, raw-data validation, semantic mapping, deterministic KPI calculation, versioning, and audit.
9. Treat AI explanations/root-cause suggestions as advisory and never as authoritative KPI truth.
10. Use the feature IDs, page IDs, use-case IDs, API groups, and test cases for traceability.
11. Do not claim that proposed APIs, technologies, or diagrams are already implemented.
12. If a genuinely new requirement conflicts with the approved baseline, record the exact conflict and request a versioned project change; do not silently change role authority.
13. When generating UML, use justified relationships, correct `«include»`/`«extend»` notation, and correct arrow directions.
14. When reviewing implementation, explicitly test scope boundaries, privilege escalation, sensitive-field masking, audit behavior, and consistency with all other role blueprints.

---

**Document status:** Version 1.2 finalized approved requirements baseline. The four role blueprints and shared decision log form one specification. This document is not evidence that the proposed software has already been implemented.
