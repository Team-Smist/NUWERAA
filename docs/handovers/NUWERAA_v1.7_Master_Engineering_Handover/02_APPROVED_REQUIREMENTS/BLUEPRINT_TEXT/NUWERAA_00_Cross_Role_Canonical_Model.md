# NUWERAA — Cross-Role Canonical Model

**Version 1.2 | Status: Finalized approved requirements baseline — implementation evidence not implied**

This file consolidates the shared rules that must remain consistent across the four role blueprints. It is a logical contract, not evidence that these features already exist in code. The four role-specific blueprints define UI/API workflows; they must not contradict this shared model or the approved Version 1.2 decision log.

## 1. Functional backbone

Organization Structure → Access Control → Organization-Owned Data Sources → Raw Data Validation → Semantic Variable Mapping → Deterministic KPI Calculation → Role-Scoped Monitoring → Alert/Acknowledgement → Root Cause/Follow-Up → AI Explanation → Human Decision → Audit.

AI never determines KPI truth.


### Approved v1.2 defaults

- First Super Admin: one-time trusted bootstrap command, disabled after use; operator-verified/audited recovery.
- Invitations: email, single-use 24-hour token, rate-limited resend, password setup, mandatory TOTP enrollment.
- MFA: authenticator-app TOTP for all roles, one-time recovery codes, verified/audited recovery.
- Admin scope: assigned OrganizationUnits plus descendants; overlapping scopes combine; missing explicit permission denies.
- Team cardinality: one active Team per Team Leader and one primary active Team per Member; retain history.
- KPI formulas: restricted DSL, allowlisted arithmetic and `SUM`/`AVG`/`MIN`/`MAX`/`COUNT`; explicit effective-dated/versioned targets, no implicit inheritance; missing/outdated input maps to `NO_DATA`/`STALE`.
- Sources: Super Admin controls connector-wide secrets and final activation/deactivation; scoped Admins configure permitted mappings/validation, test, and request activation; only `ACTIVE` feeds KPIs.
- Alerts: Member acknowledge-only when permitted; Team Leader resolves in active Team; Admin resolves in assigned scope; Super Admin resolves organization-wide. Reason required; required follow-up must be complete.
- Escalation: Team Leader immediately, Admin after 60 minutes unacknowledged, Super Admin after a further 4 hours; elapsed time, UTC storage, organization-timezone display.
- Root cause: organization-scoped default categories; Admin add/deactivate, no hard-delete in-use category; Team Leader edits notes/follow-up until resolution with audit.
- Evidence: PDF/PNG/JPG/CSV/TXT, 10 MB maximum, private storage, malware scan/quarantine, versioned replacement, 12-month post-resolution default retention.
- Export: PDF summaries/CSV tables; role/scope filtered; 10,000 synchronous row cap, larger asynchronous; 15-minute link expiry; audit.
- Notifications/AI: in-app + email, up to three retries; approved configurable AI adapter, context minimization, metadata recorded, raw request payload not persisted after processing, AI advisory only.
- Operations: modular monolith, PostgreSQL, worker/scheduler, daily backup/30-day retention, audit/one-year default retention, managed deployment secrets, TLS, monitoring, restore test.
- Regulatory wording: Sri Lanka initial context subject to legal review; “supports configurable controls relevant to regulatory requirements.”


## 2. Roles and authorization

Effective authorization is **Role + Scope + Permission**. Enforce it at the backend/API/query layer for every protected read, mutation, export, evidence retrieval, and AI request. UI hiding is not security. Mask sensitive fields before rendering/export and audit sensitive mutations.

Permission verbs: `VIEW`, `CREATE`, `UPDATE`, `DELETE`, `EXPORT`, `ASSIGN`, `APPROVE`, `ADMINISTER`.

| Role | Scope | Canonical authority |
|---|---|---|
| Super Admin (including Co-Super Admin designation) | Organization-wide | Equal Super Admin permissions for each activated account; organization governance, Super Admin/Admin lifecycle, security policy, KPI definitions/formulas, global configuration and oversight; operator bootstrap remains deployment-only |
| Admin | Assigned organizational scope | Create/invite Team Leaders and Members; manage Teams/users within scope; assign approved KPIs; configure permitted scope-specific targets; resolve alerts within scope when authorized; approve/reject transfers and directly transfer Members when authorized; manage permitted root-cause categories |
| Team Leader | One active assigned Team | Team activities, Team/Member monitoring, alert acknowledgement/escalation and authorized resolution, root-cause category + note + follow-up status, transfer requests |
| Member | Own or explicitly authorized information | View permitted KPI/performance information, acknowledge authorized alerts where allowed, view root cause/follow-up, submit context/comments/evidence and view permitted improvement actions |

Non-negotiable boundaries:
- Only an authenticated Super Admin (including a Co-Super Admin after activation) may invite Admins or additional Co-Super Admins after initial launch. Only the deployment operator executes the original **one-time** first Super Admin bootstrap. Admin cannot create/invite/promote/reassign anyone into Admin or Super Admin.
- In Version 1.2, Admin is the inviter for Team Leaders and Members within assigned scope. Super Admin does not invite Team Leaders or Members in the ordinary role workflow; only Super Admin creates/invites Admins.
- Team Leader cannot create users or Teams and cannot edit KPI definitions, formulas, targets, thresholds, semantic-variable definitions, assignments, observations, or authoritative statuses.
- Member cannot self-register into an organization or self-select/change role, organization, scope, or Team; Member cannot manage accounts, Teams, KPI configuration, data sources, transfers, root-cause categories, or audit history.
- MFA is mandatory for all four canonical roles, including accounts designated Co-Super Admin; bootstrap/invitation activation requires verified authenticator-app TOTP. Super Admin recovery remains operator-assisted; no MFA-disable self-service.

**Version 1.3 effective authorization extensions:** `AdminCoverageAssignment` temporarily augments a covering **existing Admin** with an expressly permitted, time-bounded subset of another existing Admin's current authority (scope/verbs) under `NUW-D-016`. On every request, validate organization, role, actor, target, scope inheritance, effective UTC interval, revocation and any changed underlying permissions. Never impersonate the absent Admin, delegate Super Admin privileges, or bypass backend audit. Admin-level escalation is routed to eligible covering Admins only for covered scopes, without modifying baseline D-09 deadlines. `Co-Super Admin` is an account designation for the same `Super Admin` RBAC role, **not** a fifth role or a temporary coverage assignment; it has full Super Admin authority after invite/password/TOTP activation and initial launch.

## 3. Organization model

Use dynamic `Organization → OrganizationUnit(parent/child) → Team`. `OrganizationUnit` is self-referential; prevent cross-organization parent links and cycles. Do not hard-code a fixed Branch/Division/Department hierarchy.

`RoleAssignment` is the source of role and administrative scope. `TeamLeaderAssignment` and `TeamMembership` describe operational Team relationships. Version 1.2 allows one active Team assignment per Team Leader and one primary active Team per Member; enforce this with backend/database uniqueness constraints over active records and retain ended records for history. If a separate `ScopeAssignment` entity is retained, its semantics must be distinct (explicit resource-level grants) and must not duplicate or conflict with `RoleAssignment`.

**Version 1.3 onboarding:** Once the deployment-bootstrapped first Super Admin has configured and launched the organization, active Super Admins may issue audited 24-hour single-use invitations for additional Co-Super Admins. They are role-assigned `Super Admin` at activation, with equal org-wide application privileges; no public registration. Reject attempts to deactivate the last active Super Admin. Organization Structure may be manually authored or optionally **AI-drafted**; only Super Admin review, explicit confirmation and deterministic validated, audited persistence creates OrganizationUnits/Teams. AI never writes organization structure directly.

## 4. Canonical KPI model

Keep separate:
- `KPIDefinition`: business meaning, formula, unit, aggregation, required semantic variables, version/status.
- `KPIAssignment`: an approved KPI for a Team, Member, eligible individual Team Leader, or explicitly authorized organizational scope; includes `organization_id`, assignee target type/reference, ownership, effective dates and versioning. Personal Team Leader assignments never automatically roll up into Team KPI calculations.
- `KPITarget`: target and warning/critical configuration with effective dates/versioning.
- `KPIObservation`: deterministic calculated result for a period, with calculation and configuration metadata.
- `KPIStatus`: canonical status for a KPI assignment and period.
- `KPIBreach`: detected breach event; it is not the alert lifecycle.

Canonical statuses:

| Status | Color | Meaning |
|---|---|---|
| `ON_TRACK` | Green | Valid available observation meets the configured on-track rule |
| `WARNING` | Amber | Valid available observation meets the configured warning condition |
| `CRITICAL` | Red | Valid available observation meets the configured critical condition |
| `NO_DATA` | Gray | Required input/usable observation is unavailable |
| `STALE` | Gray | Required input/observation is outdated |

`WARNING` and `CRITICAL` are not automatically `TARGET_MISSED`. Version 1.2 requires an explicit effective-dated/versioned target configuration for each KPI assignment; implicit target inheritance is not used. Threshold unit, operator, direction, and inclusivity must be explicit in that version.

**Status representation requirement:** `KPIStatus` must be addressable by `KPIAssignment + period`, and may reference a usable `KPIObservation` when one exists. It must not require a non-null observation because `NO_DATA` must be representable without one. A `STALE` status may reference the outdated observation. Persist the applicable configuration/version so history is reproducible.

**Formula/data abstraction:** Physical Field → Semantic Variable → KPI Formula. Formula definitions reference semantic variables, never vendor-specific physical columns. One KPI may use semantic variables mapped from multiple organization-owned sources. Use a restricted DSL/parser; never unrestricted `eval()`.

**Personal KPI visibility:** A Team Leader may VIEW only their own directly assigned individual KPIAssignment via authenticated self-service API, with valid target/status/history and data-quality context. Authorized scoped Admin creates/changes the assignment/target. Personal KPI and Team KPI views remain separate: no implicit aggregation. No personal KPI dedicated formula engine. No auto-inherited targets. No edit rights for Team Leader.

## 5. Data sources and data quality

Data sources are organization-owned; access/configuration permissions are scoped separately. Scope access is explicit; absent a grant, access is denied. Required quality thresholds must be configured per source before activation. Lifecycle: `DRAFT → TESTING → ACTIVE`, with additional `FAILED` and `DISABLED` states. Only `ACTIVE` sources feed KPI processing.

Activation requires successful connection, required physical-to-semantic mappings, valid validation configuration, explicitly configured and acceptable quality checks, and final activation by Super Admin with an audit record. Scoped Admins may configure permitted mappings/validation, test, and request activation; they do not perform final activation/deactivation in Version 1.2. `OpenMetadata` is used for raw-data profiling/validation; a full enterprise catalog rollout is not a mandatory onboarding dependency.

Quality dimensions: completeness, type/validity, duplicate/uniqueness, freshness, and range. Required quality thresholds must be configured per source before activation. Missing, invalid, or stale inputs must not silently become poor business performance.

## 6. Alerts, breach events, and follow-up

`KPIBreach` records detection (`observation_id`, `breach_type`, `detected_at`, applicable configuration/version). It must not own the `Alert` acknowledgement/resolution lifecycle. Alert resolution is represented on `Alert`.

Canonical alert transition: **`OPEN → ACKNOWLEDGED → RESOLVED`**. Direct `OPEN → RESOLVED` is not allowed. Acknowledgement is not resolution. Minimum lifecycle metadata: `created_at`, `acknowledged_by`, `acknowledged_at`, `resolved_by`, `resolved_at`, `escalation_level`. Escalation uses acknowledgement timeout. Version 1.2 resolution authority: Member cannot resolve; Team Leader may resolve within the active Team; Admin within assigned scope; Super Admin organization-wide, always subject to explicit permission. Resolution requires `UPDATE` permission on the Alert resource, a reason, and completion of any follow-up marked required. `RESOLVE` is an action, not an additional permission verb. Escalation: assigned Team Leader immediately, Admin after 60 unacknowledged minutes, Super Admin after a further 4 hours. Use elapsed time; store UTC and display organization timezone.

Team Leader records the operational root-cause category, note, and follow-up status (`NOT_STARTED`, `IN_PROGRESS`, `BLOCKED`, `COMPLETED`) and may revise note/follow-up until alert resolution; revisions are audited. A follow-up marked required for resolution must be `COMPLETED` before the alert can resolve. Admin manages organization-scoped categories: Resource shortage, Process delay, Data issue, Quality failure, Skill gap, External dependency, Other. In-use categories may be deactivated but not hard-deleted. Member context/comments/evidence are separate human inputs and never automatically become verified root cause or KPI truth. MVP remediation is root-cause note + follow-up status; a separate detailed `RemediationAction` entity is not mandatory.

**Evidence and export defaults:** Evidence accepts PDF, PNG, JPG, CSV, and TXT up to 10 MB per file. Store evidence privately, scan for malware, quarantine until scanning passes, version replacements, and retain by default for 12 months after case resolution (organization policy may override). PDF is the summary-report format; CSV is the tabular export format. Exports require `EXPORT`, apply scope/field masking, are audited, run synchronously up to 10,000 rows and asynchronously above that, and have 15-minute download links.

**Version 1.3 temporary coverage escalation:** During a valid coverage interval, route covered Admin-level notifications/escalations to the authorized covering Admin according to scope and existing deadlines; falling back to valid original Admin recipients if no eligible coverage applies. Preserve notification/audit provenance; expiry or revocation instantly removes covering access. See `NUWERAA_00_Decision_Log_v1.3_Addendum.md`.

## 7. AI boundary

Approved AI responsibilities: dashboard summarization, KPI explanation, possible root-cause suggestions as hypotheses, and basic anomaly detection for human review. AI cannot calculate/overwrite KPI values or statuses, edit formulas/targets/thresholds, grant permissions, approve transfers, or mutate alert lifecycle. AI explanations must be distinct from deterministic KPI values and human-recorded root-cause/follow-up information. Version 1.2 uses in-app and email notifications with up to three delivery retries. AI provider/model is configurable through an approved adapter; raw request payloads are not persisted after processing, while output metadata is recorded.

**Operations defaults:** modular monolith + PostgreSQL + background worker/scheduler; daily backups retained 30 days; audit records retained one year by default; TLS in transit, basic health/error monitoring, and restore testing are required. Secrets use a secret manager or deployment-managed environment secrets and must never be committed to source control.

**Version 1.3 AI structure addition:** `NUW-D-019` permits only the Super Admin / Co-Super Admin **to request an advisory organizational-hierarchy draft** from approved AI. After review, a separate explicit human confirmation invokes deterministic, authorized, audited structure persistence; no AI write access. For all roles, approved v1.2 dashboard summaries, KPI explanations, root-cause hypotheses and basic anomaly signals remain advisory, subject to each user's own permissions. Full matrix and tests: `NUWERAA_00_AI_Capability_Matrix_v1.3.md`.

## 8. Security and compliance language

- Enforce role + scope + permission on the backend/API/query layer; never trust client-supplied scope IDs.
- Mask sensitive fields at API/query layer; protect connector secrets and evidence; audit sensitive mutations.
- Use “Review Configuration” with “Review Permissions”, “Review Data Access”, and “Review KPI Access”. Do not use “Final Security Review”.
- Use the wording: **“supports configurable controls relevant to regulatory requirements.”** Do not claim full GDPR/HIPAA compliance without evidence.

## 9. Approved decision log and configuration boundaries

The 15 approved decision groups are closed for Version 1.2. Their full, normative decisions are recorded in `NUWERAA_00_Decision_Log_v1.2.md`; all four role blueprints must follow that log. No role blueprint may re-open or weaken those rules.

Vendor names (email, AI, hosting, secret manager), initial connector catalogue, and source-specific numeric quality thresholds are deployment/source configuration selections. They do not change role-policy decisions. A source cannot be activated until required thresholds and validation configuration are set.

Policy summary: one active Team per Team Leader and one primary active Team per Member; Admin scope includes assigned OrganizationUnits and descendants; no implicit KPI target inheritance; Super Admin controls final source activation/deactivation; alert resolver authority and escalation timing are fixed; evidence and export constraints are fixed; audit and backup retention defaults are fixed; regulatory claims use the approved cautious wording.

Version 1.3 decisions `NUW-D-016` through `NUW-D-019` are logged in `NUWERAA_00_Decision_Log_v1.3_Addendum.md`. Source-of-truth authority is not inferred from file names. MFA activation/recovery steps are in `NUWERAA_00_MFA_Activation_And_Recovery_v1.3.md`; cross-role AI paths are in `NUWERAA_00_AI_Capability_Matrix_v1.3.md`. **Status: technically validated for review when checks pass; supervisor/team approval pending.**

## 10. Role blueprint set

- `NUWERAA_01_Super_Admin_Blueprint_v1.3.md`
- `NUWERAA_02_Admin_Blueprint_v1.3.md`
- `NUWERAA_03_Team_Leader_Blueprint_v1.3.md`
- `NUWERAA_04_Member_Blueprint_v1.3.md`

Role-specific UML class diagrams are projections of the shared model. They may omit entities outside a role's view but must not redefine shared entity semantics or lifecycle rules.
