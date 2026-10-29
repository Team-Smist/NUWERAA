# NUWERAA --- Blueprint 01: Super Admin

**Canonical Role Blueprint | Version 1.2 | Status: Finalized approved requirements baseline — implementation evidence not implied**

> **Purpose:** This document is the implementation-oriented source of
> truth for the NUWERAA Super Admin role. It is intended to support UI
> development, backend/API development, database design, UML generation,
> test design, and ingestion by another AI platform.
>
> **Naming decision:** The four canonical roles are **Super Admin,
> Admin, Team Leader, and Member**. "User" may be used as a generic term
> for an account, but the fourth role is named **Member** in the product
> model.
>
> **Scope note:** This blueprint defines the Super Admin's
> responsibilities and the shared rules required to make the four role
> blueprints consistent. It does not grant Super Admin functions to
> other roles merely because they appear in a shared workflow.

------------------------------------------------------------------------

## 0. How to interpret this document

-   **MUST** = mandatory project rule.
-   **MUST NOT** = prohibited behavior.
-   **SHOULD** = recommended unless a documented project decision
    overrides it.
-   **MVP** = included in the initial implementation baseline.
-   **Later phase** = explicitly outside the initial implementation
    baseline unless the team changes scope.
-   IDs such as `SA-F-001`, `SA-UC-001`, and `SA-AC-001` are stable
    traceability identifiers. Do not rename them casually; reference
    them from UI tickets, API tests, UML diagrams, and other role
    blueprints.
-   Follow the approved Version 1.2 decision log for shared behavior. Vendor-specific choices remain configurable. If a genuine requirement conflict appears, document it and obtain versioned approval rather than inventing authority.

## 1. Project context shared by all four role blueprints

### 1.1 Product overview

NUWERAA is an AI-enabled unified multi-source KPI dashboard and
monitoring platform. It connects organization-owned data sources,
validates raw inputs, maps physical fields to semantic variables,
calculates KPI results deterministically, presents role-scoped
monitoring, manages alerts and follow-up, and provides AI-assisted
explanations to support human decisions.

### 1.2 Core functional backbone

**Organization Structure → Access Control → Organization-Owned Data
Sources → Raw Data Validation → Semantic Variable Mapping →
Deterministic KPI Calculation → Role-Scoped Monitoring →
Alert/Acknowledgement → Root Cause/Follow-Up → AI Explanation → Human
Decision → Audit**

The ordering is important. AI does not determine KPI truth, and
invalid/unavailable/stale input must not silently be treated as poor
business performance.

### 1.3 Canonical roles and scopes

  -----------------------------------------------------------------------
  Role                    Authorized scope        Core responsibility
  ----------------------- ----------------------- -----------------------
  Super Admin             Organization-wide       Organization
                                                  governance, global
                                                  configuration, Admin
                                                  management, security
                                                  configuration, KPI
                                                  governance, and
                                                  organization-wide
                                                  oversight

  Admin                   Assigned organizational Manage Teams, Team
                          scope                   Leaders, Members, and
                                                  permitted KPI/data
                                                  access within the
                                                  assigned scope

  Team Leader             Assigned Team           Operational monitoring,
                                                  activities, alerts,
                                                  root cause, follow-up,
                                                  escalation, and
                                                  transfer requests

  Member                  Own or explicitly       View authorized
                          authorized information  information and
                                                  contribute permitted
                                                  acknowledgement,
                                                  context, evidence, and
                                                  follow-up participation
  -----------------------------------------------------------------------

### 1.4 Authorization rule

**Effective authorization = Role + Scope + Permission.**

Use one permission vocabulary across resource types:

`VIEW`, `CREATE`, `UPDATE`, `DELETE`, `EXPORT`, `ASSIGN`, `APPROVE`,
`ADMINISTER`.

Authorization MUST be checked by the backend/API on every protected
operation. Hiding a button in the UI is not a security control.

### 1.5 Non-negotiable role boundaries

-   Only Super Admin may create/invite Admins.
-   Admin may create/invite Team Leaders and Members within the Admin's
    assigned scope.
-   Admin MUST NOT create another Admin. Recursive Admin/sub-Admin
    delegation is outside MVP scope.
-   Team Leader MUST NOT create users or Teams.
-   Team Leader MUST NOT create/edit KPI definitions, formulas, targets,
    or thresholds.
-   Team Leader may manage team activities, monitor team/member
    performance, acknowledge alerts, record root cause, maintain
    follow-up, escalate, and request Member transfers.
-   Admin may approve/reject transfer requests and perform a direct
    transfer when authorized.
-   Members MUST NOT self-register into an organization or self-select
    their role, organization, scope, or Team.
-   MFA is mandatory for all four roles.
-   A user supplies profile details; the system/authorized administrator
    assigns role, organization, scope, Team, and permissions.

### 1.6 Architecture baseline

``` text
Web UI (React + TypeScript; design prototype in Figma)
                    |
                 REST API
                    |
        Modular Monolith Backend
                    |
      +-------------+----------------+
      |             |                |
 PostgreSQL   Background Worker   AI Insights
               / Scheduler       (advisory)
                    |
       Data Connectors / Quality Validation
```

-   Prefer a **modular monolith** rather than mandatory microservices.
-   PostgreSQL is the primary operational database.
-   Background jobs/scheduled jobs handle ingestion, validation, KPI
    processing, alert generation, and scheduled work.
-   Use a restricted KPI formula DSL/parser; never unrestricted `eval()`
    for user-configurable formulas.
-   Kafka, Redis, a warehouse, and Kubernetes are not mandatory MVP
    dependencies without a concrete measured need.
-   The UI may be implemented with React/TypeScript, and the backend may
    use NestJS/TypeScript as the proposed stack. These are
    implementation choices, not authorization rules.

### 1.7 KPI truth and canonical status

Separate the following concepts:

-   `KPIDefinition`: business meaning and formula.
-   `KPIAssignment`: where/who the KPI applies to.
-   `KPITarget`: target and thresholds with effective dates/versions.
-   `KPIObservation`: measured value for a period and calculation
    metadata.
-   `KPIStatus`: canonical status for an assignment/period; it may reference a usable observation but must also represent `NO_DATA` without one.
-   `KPIBreach`: a detected breach event.

Canonical status mapping:

  -----------------------------------------------------------------------
  Status                  UI color                Meaning
  ----------------------- ----------------------- -----------------------
  `ON_TRACK`              Green                   Current result is
                                                  within the configured
                                                  acceptable condition

  `WARNING`               Amber                   Warning
                                                  condition/threshold
                                                  crossed

  `CRITICAL`              Red                     Critical
                                                  condition/threshold
                                                  crossed

  `NO_DATA`               Gray                    Required input is
                                                  unavailable

  `STALE`                 Gray                    Required input is
                                                  outdated
  -----------------------------------------------------------------------

`WARNING` and `CRITICAL` do not automatically mean `TARGET_MISSED`.
Unavailable input maps to `NO_DATA`; outdated input maps to `STALE`.

Formula invariant: KPI formulas reference `SemanticVariable` identifiers, not
vendor-specific physical columns. One KPI may use semantic variables mapped
from multiple organization-owned data sources. Formula execution uses a
restricted DSL/parser; unrestricted `eval()` is prohibited.

### 1.8 Data-source lifecycle and quality

Lifecycle states:

`DRAFT → TESTING → ACTIVE`

Additional operational states: `FAILED`, `DISABLED`.

Only `ACTIVE` sources may feed KPI processing. Activation requires: 1.
successful connection test; 2. required mappings present; 3. valid
validation configuration; 4. acceptable quality checks; 5. explicit
authorized activation.

Baseline data-quality checks: completeness, type validity,
duplicate/uniqueness, freshness, and range validation. OpenMetadata is used for raw-data profiling/validation. A full
enterprise governance/catalog rollout is not a mandatory onboarding
dependency for the MVP.

Data sources are **organization-owned**; access is scoped separately.
Super Admin can establish organization-wide connector/configuration
foundations. Admins work only within their assigned scope and
permissions.

### 1.9 AI boundary

Approved AI responsibilities: - dashboard summarization; - KPI
explanation; - possible root-cause suggestions; - basic anomaly
detection.

AI outputs about causes are **hypotheses, not verified facts**. AI must
not calculate or modify deterministic KPI values, statuses, targets,
thresholds, or breach truth. Human users make operational decisions.

### 1.10 Scope decision baseline

-   MVP includes core dashboards, role-scoped monitoring,
    alerts/acknowledgement, root-cause note and follow-up status, basic
    reporting/export, audit, data validation, deterministic KPI
    processing, and the approved basic AI capabilities.
-   Member participation includes permitted alert acknowledgement,
    contextual comments, evidence submission, and visibility of
    root-cause/follow-up details. These inputs do not directly alter KPI
    truth.
-   Keep remediation lightweight for MVP: root-cause note + follow-up
    status. A separate detailed `RemediationAction` model is not
    mandatory.
-   Advanced benchmarking, forecasting overlays, advanced cross-team
    analytics, advanced report templates, scheduled email distribution,
    enterprise governance catalog integrations, SSO, and advanced
    masking configuration are later-phase candidates unless separately
    approved.
-   Use the wording **“supports configurable controls relevant to regulatory requirements.”** Do not claim full GDPR/HIPAA compliance without evidence.

------------------------------------------------------------------------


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


## 2. Super Admin role definition

### 2.1 Role purpose

Super Admin is the organization-wide governance role. It establishes and
maintains the organization configuration, invites Admins, controls
organization-wide KPI and data-source foundations, configures
access/security policies, reviews readiness, and oversees
organization-wide monitoring and audit information.

### 2.2 Super Admin scope

Super Admin's scope is organization-wide within the NUWERAA
deployment/tenant model. It is not an unrestricted bypass of audit,
validation, or data-integrity rules. Sensitive actions still require
backend authorization and audit recording.

### 2.3 Super Admin MUST be able to

-   create/configure the organization profile;
-   configure a flexible organizational structure using parent/child
    `OrganizationUnit` records and Teams;
-   configure industry and suggested monitoring areas;
-   review/edit/accept monitoring-area suggestions;
-   browse/select/create approved KPI definitions according to the
    project's KPI governance rules;
-   invite and manage Admin accounts;
-   configure organization-wide security and authorization settings;
-   review permissions, data access, and KPI access before launch and
    when configuration changes;
-   establish organization-owned data-source connector configuration and
    oversee lifecycle/health;
-   configure organization-level alerts, acknowledgement timeout,
    recipients, and escalation chains;
-   inspect organization-wide dashboards, source health, KPI statuses,
    breaches, alerts, and audit events within authorized data policies;
-   view AI-generated explanations as advisory information;
-   record important configuration changes in an immutable audit trail.

### 2.4 Super Admin MUST NOT

-   allow public self-registration as Super Admin;
-   allow a user to self-select Super Admin/Admin role or organizational
    scope;
-   create a recursive Admin/sub-Admin hierarchy in the MVP;
-   bypass backend authorization or audit logging;
-   activate a data source before the activation gate passes;
-   treat missing/stale/invalid data as proof of poor business
    performance;
-   let AI change KPI values/statuses or assert unverified root causes
    as facts;
-   permit a Team Leader to edit KPI definitions, formulas, targets, or
    thresholds;
-   expose sensitive data solely because a user can see a dashboard;
    field-level authorization/masking still applies.

------------------------------------------------------------------------

## 3. Super Admin feature inventory

### 3.1 Account access and authentication

  -----------------------------------------------------------------------
  ID                      Feature                 Expected behavior
  ----------------------- ----------------------- -----------------------
  `SA-F-001`              Sign in                 Authenticate an
                                                  existing, enabled Super
                                                  Admin account.

  `SA-F-002`              Mandatory MFA           Require MFA for every
                                                  Super Admin login
                                                  according to the
                                                  configured
                                                  authentication flow.

  `SA-F-003`              Session lifecycle       Support secure session
                                                  expiry and logout;
                                                  reject disabled/revoked
                                                  sessions.

  `SA-F-004`              Profile management      Allow permitted
                                                  personal
                                                  profile/contact updates
                                                  without allowing
                                                  self-assignment of
                                                  role/scope.

  `SA-F-005`              Password recovery       Provide a secure
                                                  recovery flow if
                                                  enabled by the
                                                  platform's
                                                  authentication policy;
                                                  never reveal whether a
                                                  secret is valid.

  `SA-F-006`              Access-denied handling  Show a safe error and
                                                  record
                                                  security-relevant
                                                  denied actions
                                                  according to audit
                                                  policy.
  -----------------------------------------------------------------------

**Bootstrap rule (v1.2):** provision the first Super Admin through a one-time trusted deployment bootstrap command. Disable the bootstrap path after successful creation. It is not created by public self-registration. Recovery requires operator verification and an audit record.

### 3.2 Organization onboarding

  -----------------------------------------------------------------------
  ID                      Feature                 Expected behavior
  ----------------------- ----------------------- -----------------------
  `SA-F-010`              Create organization     Capture required
                          profile                 organization name and
                                                  permitted profile
                                                  metadata.

  `SA-F-011`              Edit organization       Update authorized
                          profile                 organization metadata
                                                  and audit the change.

  `SA-F-012`              Industry selection      Select the
                                                  organization's
                                                  industry/domain from
                                                  the supported
                                                  configuration list.

  `SA-F-013`              Suggest monitoring      Generate/show relevant
                          areas                   monitoring-area
                                                  suggestions based on
                                                  the organization
                                                  profile/industry.

  `SA-F-014`              Review monitoring areas Super Admin can accept,
                                                  remove, or edit
                                                  suggestions before
                                                  applying them.

  `SA-F-015`              KPI library filtering   Filter the available
                                                  KPI library by accepted
                                                  monitoring areas and
                                                  relevant metadata.

  `SA-F-016`              Onboarding progress     Show completion,
                                                  missing requirements,
                                                  and validation errors
                                                  per onboarding stage.
  -----------------------------------------------------------------------

Approved relationship:

`Organization Profile → Industry → Suggested Monitoring Areas → Super Admin edits/accepts → Relevant KPI library filtered → Select/Create KPI`

Suggestions are aids. They must not silently create KPI definitions or
activate monitoring without Super Admin confirmation.

### 3.3 Organization structure

  -----------------------------------------------------------------------
  ID                      Feature                 Expected behavior
  ----------------------- ----------------------- -----------------------
  `SA-F-020`              Create OrganizationUnit Create a unit under an
                                                  organization and
                                                  optionally under a
                                                  parent unit.

  `SA-F-021`              Edit OrganizationUnit   Update permitted unit
                                                  metadata and parent
                                                  relationship with
                                                  hierarchy validation.

  `SA-F-022`              View hierarchy          Display the current
                                                  organization-unit tree
                                                  and associated Teams.

  `SA-F-023`              Create Team             Create a Team under a
                                                  valid organizational
                                                  unit.

  `SA-F-024`              Edit Team metadata      Update Team
                                                  name/metadata subject
                                                  to assignment and audit
                                                  rules.

  `SA-F-025`              Validate hierarchy      Prevent invalid parent
                                                  references, cycles, and
                                                  assignments outside the
                                                  organization.

  `SA-F-026`              Deactivation safeguards Prevent
                                                  deletion/deactivation
                                                  that would orphan
                                                  active users, KPI
                                                  assignments, or source
                                                  scopes without an
                                                  explicit
                                                  reassignment/archive
                                                  flow.
  -----------------------------------------------------------------------

Do not hard-code `Branch → Division → Department`. Use a flexible
parent/child `OrganizationUnit` model, with Teams as operational groups.

### 3.4 Admin invitation and management

  --------------------------------------------------------------------------
  ID                      Feature                 Expected behavior
  ----------------------- ----------------------- --------------------------
  `SA-F-030`              Invite Admin            Create an invitation for a
                                                  new Admin within the
                                                  organization.

  `SA-F-031`              One-time invitation     Generate a signed,
                          token                   single-use, expiring
                                                  invitation token.

  `SA-F-032`              Resend/revoke           Resend or revoke a pending
                          invitation              invitation according to
                                                  policy; invalidate old
                                                  tokens where required.

  `SA-F-033`              View Admin status       View invited, active,
                                                  disabled, or revoked Admin
                                                  account status.

  `SA-F-034`              Disable/enable Admin    Change account state when
                                                  authorized and audit the
                                                  change.

  `SA-F-035`              Assign Admin scope      Assign an Admin to the
                                                  authorized organizational
                                                  scope; do not allow the
                                                  invitee to select their
                                                  own scope.

  `SA-F-036`              Prevent sub-Admin       Reject any attempt by an
                          creation                Admin to create/invite
                                                  another Admin.

  `SA-F-037`              Invitation activation   Track
                          monitoring              pending/expired/accepted
                                                  invitations without
                                                  exposing token secrets.
  --------------------------------------------------------------------------

Invitation activation flow:

`Invitation Email → One-time Signed Token → Verify Invitation → Set Own Password → Enrol MFA → Activate Account`

MFA is mandatory. A temporary shared password is not the preferred flow.

### 3.5 KPI governance and configuration

  ---------------------------------------------------------------------------------
  ID                      Feature                     Expected behavior
  ----------------------- --------------------------- -----------------------------
  `SA-F-040`              Browse KPI library          Search/filter reusable KPI
                                                      definitions.

  `SA-F-041`              Create KPI definition       Create a definition with
                                                      name, description, formula,
                                                      unit, aggregation, and
                                                      semantic variables.

  `SA-F-042`              Edit KPI definition         Update authorized definition
                                                      fields with version/audit
                                                      controls.

  `SA-F-043`              Validate KPI formula        Parse and validate formula
                                                      using a restricted
                                                      DSL/parser; never
                                                      unrestricted `eval()`.

  `SA-F-044`              Configure semantic          Define logical variables
                          variables                   independent of
                                                      vendor-specific physical
                                                      field names.

  `SA-F-045`              Multi-source KPI definition Permit a KPI to use multiple
                                                      semantic variables that may
                                                      map to different
                                                      organization-owned sources.

  `SA-F-046`              KPI assignment governance   Assign approved KPIs to
                                                      permitted scopes/Teams/users
                                                      according to assignment
                                                      policy.

  `SA-F-047`              Target/threshold governance Manage target policy/templates; no implicit inheritance
                                                      and threshold versions when
                                                      authorized; scope-specific
                                                      targets may be administered
                                                      by an authorized Admin within
                                                      the assigned scope.

  `SA-F-048`              Effective-date/versioning   Preserve
                                                      effective_from/effective_to
                                                      or version history for
                                                      targets/configuration so
                                                      historical observations
                                                      remain interpretable.

  `SA-F-049`              Review KPI access           Show which scopes/roles can
                                                      view each KPI/assignment
                                                      before launch and after
                                                      material changes.

  `SA-F-050`              Protect KPI truth           KPI values/statuses are
                                                      produced by deterministic
                                                      processing, not by the AI
                                                      module.
  ---------------------------------------------------------------------------------

KPI model:

-   `KPIDefinition(name, description, formula, unit, aggregation, variables)`
-   `KPIAssignment(kpi_id, scope/team/user, owner)`
-   `KPITarget(target, warning_threshold, critical_threshold, effective_from, effective_to/version)`
-   `KPIObservation(assignment_id, measured_value, period, calculated_at, data_freshness)`
-   `KPIStatus(assignment_id, period, status, observation_id?, config_version, evaluated_at)`
-   `KPIBreach(observation_id, breach_type, detected_at, config_version)`

Target/threshold configuration changes must be versioned. Historical
observations must not silently be reinterpreted using a later
configuration version.

### 3.6 Data-source administration

  ------------------------------------------------------------------------
  ID                      Feature                 Expected behavior
  ----------------------- ----------------------- ------------------------
  `SA-F-060`              Register                Create a source record
                          organization-owned      owned by the
                          source                  organization; access is
                                                  separately scoped.

  `SA-F-061`              Configure connector     Configure supported
                                                  connector metadata and
                                                  secure credentials using
                                                  a secrets-safe
                                                  mechanism.

  `SA-F-062`              Test connection         Verify connectivity
                                                  without activating the
                                                  source.

  `SA-F-063`              Configure mappings      Map physical fields to
                                                  semantic variables and
                                                  validate required
                                                  mappings.

  `SA-F-064`              Configure quality       Configure required
                          checks                  completeness, type,
                                                  duplicate/uniqueness,
                                                  freshness, and range
                                                  checks.

  `SA-F-065`              Test source             Run connection, mapping,
                                                  and quality checks in
                                                  `TESTING`.

  `SA-F-066`              Activate source         Only Super Admin may perform
                                                  final transition to `ACTIVE`,
                                                  after all connection, mapping,
                                                  validation, configured quality,
                                                  and authorization gates pass.

  `SA-F-067`              Inspect source health   View current state, last
                                                  successful ingestion,
                                                  validation outcome,
                                                  freshness, and failure
                                                  reason.

  `SA-F-068`              Disable source          Only Super Admin may deactivate
                                                  a source; pause ingestion without
                                                  deleting source configuration.

  `SA-F-069`              Handle failure          Mark a source `FAILED`
                                                  when a defined
                                                  operational/validation
                                                  failure requires
                                                  intervention.

  `SA-F-070`              Re-test/recover source  Permit a failed/disabled
                                                  source to be corrected
                                                  and tested before
                                                  reactivation.

  `SA-F-071`              Protect credentials     Never return raw
                                                  connector secrets in API
                                                  responses, logs, or UI.
  ------------------------------------------------------------------------

Source lifecycle:

`DRAFT → TESTING → ACTIVE`; additional states: `FAILED`, `DISABLED`.

Only `ACTIVE` sources may feed KPI processing. Data-source ownership
remains organization-level even when use/configuration access is scoped
to units/Teams.

### 3.7 Security and access configuration

  -------------------------------------------------------------------------
  ID                      Feature                 Expected behavior
  ----------------------- ----------------------- -------------------------
  `SA-F-080`              Configure authorization Manage permitted
                          policy                  role/scope/permission
                                                  configuration within
                                                  platform policy.

  `SA-F-081`              Review Permissions      Review role assignments
                                                  and allowed actions.

  `SA-F-082`              Review Data Access      Review source/resource
                                                  access across
                                                  organizational scopes.

  `SA-F-083`              Review KPI Access       Review KPI
                                                  definitions/assignments
                                                  visible to each
                                                  role/scope.

  `SA-F-084`              Sensitive-field policy  Configure/review
                                                  sensitive field
                                                  classifications and
                                                  masking policies where
                                                  supported.

  `SA-F-085`              MFA policy              Enforce mandatory MFA for
                                                  Super Admin, Admin, Team
                                                  Leader, and Member.

  `SA-F-086`              Session/security policy Review supported session,
                                                  invitation expiry, and
                                                  account-disable behavior.

  `SA-F-087`              Review Configuration    Provide a combined review
                                                  stage containing Review
                                                  Permissions, Review Data
                                                  Access, and Review KPI
                                                  Access.

  `SA-F-088`              Backend enforcement     Every protected API
                                                  request must validate
                                                  role + scope +
                                                  permission; frontend
                                                  hiding alone is
                                                  insufficient.
  -------------------------------------------------------------------------

Security is continuous. "Review Configuration" is used instead of "Final
Security Review." The review stage is a checkpoint, not the only point
at which security is enforced.

### 3.8 Alerts and escalation configuration

  -----------------------------------------------------------------------------------
  ID                      Feature                 Expected behavior
  ----------------------- ----------------------- -----------------------------------
  `SA-F-090`              Resolve escalation      Resolve recipient identity from
                          recipients              the assigned Team, scope, and
                                                  organization; v1.2 recipient roles
                                                  are fixed.

  `SA-F-091`              Enforce acknowledgement Enforce the v1.2 elapsed-time
                          timeout                 schedule: 60 minutes to Admin,
                                                  then a further 4 hours to Super Admin.

  `SA-F-092`              Enforce escalation      Enforce Team Leader → Admin →
                          chain                   Super Admin ordering; timing/roles
                                                  change only through versioned
                                                  decision-log approval.

  `SA-F-093`              View alert state        View alert status and
                                                  acknowledgement/resolution metadata
                                                  within authorized scope.

  `SA-F-094`              Audit alert policy      Record actor, timestamp, changed
                          changes                 resource, and relevant before/after
                                                  metadata.

  `SA-F-095`              Respect alert lifecycle Use
                                                  `OPEN → ACKNOWLEDGED → RESOLVED`;
                                                  direct `OPEN → RESOLVED` is not allowed.
                                                  Escalation is driven by
                                                  acknowledgement timeout, not an
                                                  ambiguous "action taken" signal.

  `SA-F-096`              Resolve alert           Resolve an acknowledged alert
                                                  organization-wide only with
                                                  `UPDATE` permission, a reason,
                                                  and required follow-up complete.
  -----------------------------------------------------------------------------------

Minimum alert fields: `created_at`, `acknowledged_by`,
`acknowledged_at`, `resolved_by`, `resolved_at`, `escalation_level`.

### 3.9 Root-cause category configuration

  -----------------------------------------------------------------------
  ID                      Feature                 Expected behavior
  ----------------------- ----------------------- -----------------------
  `SA-F-100`              Manage root-cause       Add/edit/deactivate
                          categories              categories where
                                                  permitted.

  `SA-F-101`              Provide baseline        Seed categories such as
                          categories              Resource shortage,
                                                  Process delay, Data
                                                  issue, Quality failure,
                                                  Skill gap, External
                                                  dependency, and Other.

  `SA-F-102`              Protect referenced      Prevent destructive
                          categories              deletion of a category
                                                  already referenced by
                                                  historical records;
                                                  prefer deactivation.
  -----------------------------------------------------------------------

Team Leaders select a category and record a note/follow-up. They do not
administer the category catalogue unless a separate permission is
explicitly approved.

### 3.10 Dashboard, reports, AI and audit

  -----------------------------------------------------------------------
  ID                      Feature                 Expected behavior
  ----------------------- ----------------------- -----------------------
  `SA-F-110`              Organization-wide       Summarize permitted
                          dashboard               organization-wide KPI
                                                  statuses, breaches,
                                                  source health, and
                                                  alerts.

  `SA-F-111`              Data-quality visibility Distinguish
                                                  quality/source problems
                                                  from business
                                                  performance conditions.

  `SA-F-112`              Basic reporting/export  Provide authorized
                                                  basic reports and
                                                  exports in the MVP.

  `SA-F-113`              AI dashboard summary    Generate an advisory
                                                  summary from
                                                  authorized,
                                                  already-calculated
                                                  data.

  `SA-F-114`              AI KPI explanation      Explain observed
                                                  changes and relevant
                                                  context without
                                                  changing KPI truth.

  `SA-F-115`              Possible cause          Label cause suggestions
                          suggestions             as hypotheses, not
                                                  verified facts.

  `SA-F-116`              Basic anomaly detection Flag potentially
                                                  unusual patterns for
                                                  human review.

  `SA-F-117`              Audit log viewer        Search/filter permitted
                                                  audit events.

  `SA-F-118`              Immutable audit events  Sensitive events must
                                                  not be silently edited
                                                  or deleted by normal
                                                  application workflows.

  `SA-F-119`              Configuration history   Inspect historical
                                                  changes to permissions,
                                                  sources, KPI
                                                  configuration, and
                                                  alert policies.
  -----------------------------------------------------------------------

Later-phase candidates include advanced report templates, scheduled
email distribution, advanced benchmarking, forecasting overlays,
advanced cross-team analytics, and enterprise governance integrations
unless the scope is explicitly expanded.

------------------------------------------------------------------------

## 4. Super Admin onboarding stages and UI blueprint

The onboarding flow is grouped into seven stages.

  -------------------------------------------------------------------------------------------
  Stage          Screen ID        Main page content         Main actions    Gate before
                                                                            continuing
  -------------- ---------------- ------------------------- --------------- -----------------
  1\.            `SA-UI-ORG`      Organization profile,     Save, continue  Required
  Organization                    industry, profile                         organization
                                  validation                                fields valid

  2\. Structure  `SA-UI-STRUCT`   OrganizationUnit tree,    Add/edit units, Valid hierarchy;
  & Users                         Teams, Admin invitations  create Teams,   required
                                                            invite Admins   admin/scope setup

  3\. KPIs       `SA-UI-KPI`      Monitoring areas,         Accept/edit     Formula and
                                  filtered KPI library, KPI monitoring      required semantic
                                  definitions/assignments   areas,          variables
                                                            select/create   validate for
                                                            KPI             configured KPI

  4\. Data       `SA-UI-DATA`     Sources, connector        Add source,     Source activation
  Connections                     config, field mapping,    test, map,      gate passes
                                  validation results        activate        

  5\. Access &   `SA-UI-SEC`      Role/scope/permission     Review/update   No unresolved
  Security                        review, MFA, masking      permitted       mandatory
                                  policy                    settings        access/security
                                                                            checks

  6\. Alerts &   `SA-UI-ALERT`    Recipients,               Configure alert Required alert
  Reports                         acknowledgement timeout,  rules, preview  settings valid
                                  escalation chain, basic   reports         
                                  reports                                   

  7\. Review &   `SA-UI-REVIEW`   Summary of organization,  Review, go      All required
  Launch                          users, KPIs, data,        back, launch    launch gates pass
                                  permissions, alerts                       
  -------------------------------------------------------------------------------------------

### 4.1 Persistent application navigation

After onboarding, the Super Admin application should expose:

1.  Overview Dashboard
2.  Organization Profile
3.  Organization Structure
4.  Admins & Invitations
5.  KPI Library / KPI Definitions
6.  KPI Assignments / Targets
7.  Data Sources
8.  Semantic Mappings
9.  Data Quality / Source Health
10. Access & Security
11. Alerts & Escalation
12. Root-Cause Categories
13. Reports & Exports
14. Audit Log
15. Profile / Session

Navigation items do not themselves grant access. Every screen action
must be authorized by the backend.

### 4.2 Required UI states

Every data-driven screen must specify: - initial/loading state; -
success state; - empty state; - validation error state; -
permission-denied state; - network/server error state; - stale or
partial data state where applicable; - confirmation state for
destructive/high-impact actions.

### 4.3 UI validation rules

-   Never display raw secrets or connector credentials after save.
-   Do not enable "Activate Source" until the activation gate passes.
-   Show exact failed checks and remediation guidance.
-   Display KPI status colors consistently: Green `ON_TRACK`, Amber
    `WARNING`, Red `CRITICAL`, Gray `NO_DATA`, Gray `STALE`.
-   Label AI output "AI-generated explanation" or "Possible cause
    (hypothesis)."
-   Use confirmation and audit for high-impact operations such as
    disabling an Admin, changing access policy, changing KPI formulas,
    or disabling a source.
-   A user's role, scope, and permissions are read-only in their own
    profile.

------------------------------------------------------------------------

## 5. Super Admin use-case inventory

  ------------------------------------------------------------------------------------
  Use Case ID       Use case                 Primary actor     Main result
  ----------------- ------------------------ ----------------- -----------------------
  `SA-UC-001`       Authenticate with MFA    Super Admin       Authenticated session

  `SA-UC-002`       Create/update            Super Admin       Valid organization
                    organization profile                       profile

  `SA-UC-003`       Configure organization   Super Admin       Valid
                    structure                                  OrganizationUnit/Team
                                                               hierarchy

  `SA-UC-004`       Configure monitoring     Super Admin       Accepted monitoring
                    areas                                      areas

  `SA-UC-005`       Browse/create/edit KPI   Super Admin       Valid versioned KPI
                    definition                                 definition

  `SA-UC-006`       Invite Admin             Super Admin       Pending Admin
                                                               invitation

  `SA-UC-007`       Review Admin             Super Admin       Correctly assigned
                    status/scope                               Admin scope

  `SA-UC-008`       Register/test/activate   Super Admin       Source safely
                    source                                     transitions to ACTIVE

  `SA-UC-009`       Configure semantic       Super Admin       Valid
                    mappings                                   physical-to-semantic
                                                               mappings

  `SA-UC-010`       Review                   Super Admin       Reviewed access
                    permissions/data/KPI                       configuration
                    access                                     

  `SA-UC-011`       Configure                Super Admin       Valid alert policy
                    alerts/escalation                          

  `SA-UC-012`       Manage root-cause        Super Admin       Available category
                    categories                                 catalogue

  `SA-UC-013`       View organization        Super Admin       Scoped organization
                    dashboard                                  overview

  `SA-UC-014`       View basic report/export Super Admin       Authorized report
                                                               output

  `SA-UC-015`       View AI explanation      Super Admin       Advisory explanation of
                                                               deterministic results

  `SA-UC-016`       Inspect audit history    Super Admin       Traceable event history

  `SA-UC-017`       Review and launch        Super Admin       Organization enters
                    onboarding                                 configured operational
                                                               state

  `SA-UC-018`       Resolve organization alert Super Admin      Acknowledged alert in
                                                               organization scope;
                                                               UPDATE permission,
                                                               reason, and required
                                                               follow-up checks pass
  ------------------------------------------------------------------------------------

### 5.1 Common use-case preconditions

-   Actor has authenticated and completed mandatory MFA.
-   Account is active.
-   The requested resource belongs to the organization and is within the
    actor's scope.
-   The actor has the required permission.
-   Required configuration dependencies are present.

### 5.2 Common postconditions

-   Successful mutations are persisted transactionally where
    appropriate.
-   Sensitive mutations generate audit events.
-   Failures do not leave partially activated sources or inconsistent
    organization assignments.
-   The UI reflects the backend-confirmed result rather than assuming
    success.

------------------------------------------------------------------------

## 6. Detailed workflows

### 6.1 First-time organization onboarding

1.  Super Admin signs in and completes MFA.
2.  System loads onboarding progress and checks the organization
    configuration state.
3.  Super Admin enters organization profile details.
4.  Super Admin selects an industry/domain.
5.  System suggests relevant monitoring areas.
6.  Super Admin reviews, edits, accepts, or removes suggestions.
7.  System filters the KPI library using accepted monitoring areas.
8.  Super Admin selects existing KPI definitions or creates authorized
    definitions.
9.  Super Admin configures the dynamic organization-unit hierarchy and
    Teams.
10. Super Admin invites Admins and assigns their scopes.
11. Super Admin configures organization-owned data sources.
12. System tests connection, required mappings, validation rules, and
    quality checks.
13. Only a source that passes every activation gate can become `ACTIVE`.
14. Super Admin reviews permissions, data access, and KPI access.
15. Super Admin configures alert recipients, acknowledgement timeout,
    escalation chain, and basic report settings.
16. System runs the launch-readiness checks.
17. Super Admin reviews the summary and launches only if mandatory gates
    pass.
18. System records the launch/configuration event in the audit trail.

**Failure paths:** invalid profile, invalid hierarchy, failed
invitation, failed connection, missing mapping, failed quality check,
invalid formula, unresolved access issue, or missing alert configuration
must block the relevant stage and display a recoverable error. A failed
source must not feed KPI processing.

### 6.2 Invite an Admin

1.  Super Admin opens Admins & Invitations.
2.  Super Admin enters the invitee's required identity/contact details
    and chooses an allowed organizational scope.
3.  Backend verifies that the actor is Super Admin and that the scope
    belongs to the organization.
4.  Backend checks duplicate accounts and pending invitations.
5.  System creates a pending invitation and a signed, expiring,
    single-use token.
6.  System sends the invitation through the configured delivery
    mechanism.
7.  The invitee opens the invitation and the system verifies token
    signature, expiry, single-use status, and invitation state.
8.  Invitee sets their own password.
9.  Invitee enrolls MFA.
10. System activates the account and records the assigned role/scope.
11. Audit records invitation creation and activation without storing the
    raw token.

**Reject:** invalid/expired/revoked/reused token, wrong organization,
duplicate conflicting account, insufficient actor permission, or invalid
scope.

### 6.3 Configure and activate a data source

1.  Super Admin creates a source record in `DRAFT`.
2.  Super Admin selects a supported connector and enters connection
    metadata/secrets safely.
3.  Super Admin saves partial configuration if necessary.
4.  Super Admin runs a connection test; the source moves to `TESTING`
    while checks run.
5.  System validates connection and permissions.
6.  Super Admin maps physical fields to semantic variables.
7.  System validates required mappings and data types.
8.  Super Admin configures quality rules: completeness, type validity,
    duplicates/uniqueness, freshness, and ranges.
9.  System runs profiling/validation.
10. System reports pass/fail results and actionable failures.
11. If every activation gate passes, an authorized actor explicitly
    activates the source.
12. Source becomes `ACTIVE` and may feed ingestion/KPI processing.
13. If a required check fails, source remains non-active or transitions
    to `FAILED` according to the failure rule.
14. The system records state transitions and actor information in audit
    history.

### 6.4 Review configuration and launch

1.  System calculates readiness from persisted configuration.
2.  Super Admin reviews **Review Permissions**.
3.  Super Admin reviews **Review Data Access**.
4.  Super Admin reviews **Review KPI Access**.
5.  System flags missing role assignments, invalid scopes, unsafe
    exposure, inactive required sources, invalid KPI definitions, and
    missing alert configuration.
6.  Super Admin returns to the relevant stage to fix issues.
7.  System re-runs validation.
8.  Super Admin launches only when all mandatory checks pass.
9.  Audit records the final readiness result and launch action.

### 6.5 Organization-wide dashboard and AI explanation

1.  Super Admin requests the dashboard.
2.  Backend authenticates the actor and applies organization-wide scope
    plus field-level policy.
3.  KPI engine observations/statuses are retrieved; AI does not
    recalculate them.
4.  UI displays KPI values, statuses, source freshness, data-quality
    warnings, and alert state.
5.  If requested, AI receives only authorized, necessary context.
6.  AI returns a summary/explanation or possible causes.
7.  UI labels AI output as advisory/hypothesis.
8.  User decides whether further investigation is needed.
9.  Any consequential configuration or operational action is separately
    authorized and audited.

------------------------------------------------------------------------

## 7. Backend/API contract baseline

> These are logical REST API contracts to guide implementation. They are
> not a claim that endpoints already exist. The backend team may refine
> route names, but must preserve the permission, state-transition, and
> data contracts.

### 7.1 API conventions

-   Base path: `/api/v1`
-   JSON request/response for standard APIs.
-   Use authenticated sessions/tokens and mandatory MFA state.
-   Backend checks role + scope + permission on every protected request.
-   Never return raw secrets, invitation tokens, password hashes, or
    unmasked protected fields.
-   Use server-side validation; frontend validation is supplementary.
-   Return consistent error structures, for example:
    `{"code":"VALIDATION_ERROR","message":"...","details":[...],"requestId":"..."}`.
-   Use pagination for large lists and stable identifiers for resources.
-   High-impact updates should support concurrency/version checks where
    needed.
-   Mutations should be transactional where multiple records must remain
    consistent.

### 7.2 Authentication and profile

  ------------------------------------------------------------------------
  Method                  Endpoint                Required behavior
  ----------------------- ----------------------- ------------------------
  `POST`                  `/auth/login`           Verify credentials and
                                                  begin MFA
                                                  challenge/session flow

  `POST`                  `/auth/mfa/verify`      Verify MFA and complete
                                                  authentication

  `POST`                  `/auth/logout`          Revoke/close current
                                                  session

  `GET`                   `/me`                   Return current profile
                                                  plus server-assigned
                                                  role/scope/permissions
                                                  summary

  `PATCH`                 `/me/profile`           Update permitted profile
                                                  fields only
  ------------------------------------------------------------------------

### 7.3 Organization and structure

  ------------------------------------------------------------------------------------
  Method                  Endpoint                             Required permission /
                                                               behavior
  ----------------------- ------------------------------------ -----------------------
  `GET`                   `/organizations/current`             `VIEW`; return
                                                               organization profile
                                                               within scope

  `PATCH`                 `/organizations/current`             `UPDATE`; update
                                                               allowed organization
                                                               metadata; audit

  `GET`                   `/organizations/current/structure`   `VIEW`; return
                                                               unit/team hierarchy

  `POST`                  `/organization-units`                `CREATE`; validate
                                                               parent belongs to same
                                                               organization

  `PATCH`                 `/organization-units/{unitId}`       `UPDATE`; validate no
                                                               hierarchy cycle

  `POST`                  `/teams`                             `CREATE`; validate
                                                               parent unit and
                                                               organization

  `PATCH`                 `/teams/{teamId}`                    `UPDATE`; protect
                                                               active assignments
  ------------------------------------------------------------------------------------

### 7.4 Admin invitations

  ---------------------------------------------------------------------------------------------
  Method                  Endpoint                                      Required permission /
                                                                        behavior
  ----------------------- --------------------------------------------- -----------------------
  `GET`                   `/admins`                                     `VIEW`; list
                                                                        organization
                                                                        Admins/invitations
                                                                        without token secrets

  `POST`                  `/admins/invitations`                         Super Admin only;
                                                                        `CREATE`; create
                                                                        signed, expiring,
                                                                        single-use invitation

  `POST`                  `/invitations/{token}/verify`                 Validate token without
                                                                        exposing secret state
                                                                        unnecessarily

  `POST`                  `/invitations/{token}/activate`               Set password, require
                                                                        MFA enrollment,
                                                                        activate account

  `POST`                  `/admins/invitations/{invitationId}/resend`   Super Admin only;
                                                                        invalidate/rotate token
                                                                        according to policy

  `POST`                  `/admins/invitations/{invitationId}/revoke`   Super Admin only;
                                                                        revoke pending
                                                                        invitation

  `PATCH`                 `/admins/{adminId}/status`                    Super Admin only;
                                                                        enable/disable account
                                                                        and audit

  `PATCH`                 `/admins/{adminId}/scope`                     Super Admin only;
                                                                        assign valid
                                                                        organizational scope
                                                                        and audit
  ---------------------------------------------------------------------------------------------

The API must reject Admin attempts to create Admins, even if a client
manually calls the endpoint.

### 7.5 KPI governance

  -------------------------------------------------------------------------------------
  Method                  Endpoint                              Required permission /
                                                                behavior
  ----------------------- ------------------------------------- -----------------------
  `GET`                   `/kpi-definitions`                    `VIEW`; list/filter
                                                                definitions

  `POST`                  `/kpi-definitions`                    Authorized KPI
                                                                governance actor;
                                                                `CREATE`; validate
                                                                formula DSL

  `GET`                   `/kpi-definitions/{kpiId}`            `VIEW`; return
                                                                definition and version

  `PATCH`                 `/kpi-definitions/{kpiId}`            Authorized KPI
                                                                governance actor;
                                                                `UPDATE`; version/audit

  `POST`                  `/kpi-definitions/{kpiId}/validate`   Parse formula and
                                                                validate
                                                                semantic-variable
                                                                references

  `POST`                  `/kpi-assignments`                    `ASSIGN`; validate
                                                                target scope and
                                                                permissions

  `GET`                   `/kpi-targets`                        `VIEW`; return only
                                                                authorized targets and
                                                                versions

  `POST`                  `/kpi-targets`                        Authorized target
                                                                administrator; create
                                                                effective-dated
                                                                target/threshold
                                                                version

  `PATCH`                 `/kpi-targets/{targetId}`             Authorized target
                                                                administrator; do not
                                                                silently rewrite
                                                                historical
                                                                configuration
  -------------------------------------------------------------------------------------

Exact role-to-target permissions must be represented in the shared
permission matrix. Team Leaders are denied all KPI
definition/formula/target/threshold mutations.

### 7.6 Data sources and semantic mapping

  --------------------------------------------------------------------------------------------
  Method                  Endpoint                                     Required permission /
                                                                       behavior
  ----------------------- -------------------------------------------- -----------------------
  `GET`                   `/data-sources`                              `VIEW`; scoped list,
                                                                       secrets omitted

  `POST`                  `/data-sources`                              `CREATE`; create
                                                                       organization-owned
                                                                       source in `DRAFT`

  `GET`                   `/data-sources/{sourceId}`                   `VIEW`; return state,
                                                                       mappings summary,
                                                                       freshness, non-secret
                                                                       metadata

  `PATCH`                 `/data-sources/{sourceId}`                   `UPDATE`; validate
                                                                       state and permission

  `POST`                  `/data-sources/{sourceId}/test-connection`   Authorized actor; run
                                                                       connection test

  `PUT`                   `/data-sources/{sourceId}/mappings`          `UPDATE`; map physical
                                                                       fields to semantic
                                                                       variables

  `PUT`                   `/data-sources/{sourceId}/quality-rules`     `UPDATE`; configure
                                                                       quality rules

  `POST`                  `/data-sources/{sourceId}/run-validation`    Authorized actor; run
                                                                       quality checks

  `POST`                  `/data-sources/{sourceId}/activate`          Super Admin only; enforce all
                                                                       activation gates and audit

  `POST`                  `/data-sources/{sourceId}/disable`           Super Admin only; audit
                                                                       deactivation and pause ingestion

  `GET`                   `/data-sources/{sourceId}/health`            `VIEW`; state, last
                                                                       run, quality results,
                                                                       freshness, safe failure
                                                                       details
  --------------------------------------------------------------------------------------------

### 7.7 Security, alert configuration, audit, dashboard

  ---------------------------------------------------------------------------------------
  Method                  Endpoint                                Required permission /
                                                                  behavior
  ----------------------- --------------------------------------- -----------------------
  `GET`                   `/access/review/permissions`            `VIEW`;
                                                                  role/scope/action
                                                                  review

  `GET`                   `/access/review/data`                   `VIEW`; source/resource
                                                                  access review

  `GET`                   `/access/review/kpis`                   `VIEW`; KPI
                                                                  visibility/assignment
                                                                  review

  `GET`                   `/alert-policies`                       `VIEW`; list permitted
                                                                  policies

  `POST`                  `/alert-policies`                       `CREATE`; validate
                                                                  recipient and
                                                                  escalation
                                                                  configuration

  `PATCH`                 `/alert-policies/{policyId}`            `UPDATE`; version and
                                                                  audit policy changes

  `GET`                   `/dashboard/organization`               `VIEW`;
                                                                  organization-scoped
                                                                  dashboard data

  `GET`                   `/reports/basic`                        `VIEW`; produce
                                                                  authorized basic report

  `POST`                  `/reports/export`                       `EXPORT`; export only
                                                                  authorized data

  `GET`                   `/audit-events`                         `VIEW`; query permitted
                                                                  audit events

  `GET`                   `/root-cause-categories`                `VIEW`; list active
                                                                  categories

  `POST`                  `/root-cause-categories`                `CREATE`; manage
                                                                  category catalogue if
                                                                  permitted

  `PATCH`                 `/root-cause-categories/{categoryId}`   `UPDATE`; prefer
                                                                  deactivation over
                                                                  deleting referenced
                                                                  categories

  `POST`                  `/ai/summary`                           `VIEW` plus AI feature
                                                                  permission; provide
                                                                  authorized context only

  `POST`                  `/ai/kpi-explanation`                   `VIEW` plus AI feature
                                                                  permission; explanation
                                                                  is advisory, no KPI
                                                                  mutation

  `POST`                  `/alerts/{alertId}/resolve`              `UPDATE`; acknowledged alert, organization scope, reason, and required follow-up checks
  ---------------------------------------------------------------------------------------

### 7.8 Example error conditions

-   `401 UNAUTHENTICATED`: no valid authenticated session.
-   `403 FORBIDDEN`: role/scope/permission check fails.
-   `404 NOT_FOUND`: resource does not exist or must not be disclosed to
    the actor.
-   `409 CONFLICT`: invalid state transition, duplicate invitation,
    hierarchy conflict, or version conflict.
-   `422 VALIDATION_ERROR`: invalid formula, mapping, quality rule, or
    organization configuration.
-   `423 ACCOUNT_DISABLED` or equivalent: account disabled.
-   `429 RATE_LIMITED`: repeated authentication/invitation attempts
    exceed policy.

Exact HTTP status choices may be refined consistently, but denied
operations must never succeed because the UI hid or omitted a control.

------------------------------------------------------------------------

## 8. Database/entity mapping for Super Admin

This is a logical model, not a complete physical schema. Shared entities
will be reused by the other three blueprints.

  ----------------------------------------------------------------------------------------------
  Entity                      Key fields / responsibility     Main relationships
  --------------------------- ------------------------------- ----------------------------------
  `Organization`              `id`, `name`, `industry`,       Owns units, users, data sources,
                              `status`, profile metadata,     KPI configuration
                              timestamps                      

  `OrganizationUnit`          `id`, `organization_id`,        Parent/child self-reference;
                              `parent_unit_id`, `name`,       contains Teams
                              `status`                        

  `Team`                      `id`, `organization_id`,        Belongs to organization/unit; has
                              `organization_unit_id`, `name`, assignments
                              `status`                        

  `User`                      `id`, identity/contact fields,  Has role/scope assignments;
                              account status, MFA status      profile fields do not grant
                                                              authorization

  `RoleAssignment`            `user_id`, role, scope type/id, Defines role and scope; must be
                              status, effective dates         validated by backend

  `Invitation`                `id`, invitee identity,         Created by authorized inviter; raw
                              intended role, scope reference, token is not persisted/logged
                              token hash, expiry, status,     
                              invited_by                      

  `PermissionPolicy`          role/scope/resource/action      Used by authorization service
                              constraints, version/status     

  `MonitoringArea`            `id`, name, description, status Linked to organization
                                                              configuration and KPI library
                                                              filtering

  `KPIDefinition`             formula, unit, aggregation,     Used by assignments and
                              variables, version/status       observations

  `KPIAssignment`             KPI id, scope/team/user, owner, Links KPI to a monitoring scope
                              status                          

  `KPITarget`                 target, warning/critical        Belongs to KPI assignment or
                              thresholds, effective           approved target scope
                              dates/version                   

  `DataSource`                organization id, connector      Organization-owned; has mappings
                              type, lifecycle state, owner    and validation runs
                              metadata, timestamps            

  `DataSourceCredentialRef`   secret-store reference, not raw Linked to DataSource; secret value
                              secret                          must not be returned in API

  `SemanticVariable`          name, data type, description,   Used by KPI definitions and
                              unit/meaning                    physical field mappings

  `FieldMapping`              source id, physical field       Connects source field to semantic
                              identifier, semantic variable   variable
                              id, transform metadata          

  `QualityRule`               source id, rule type,           Used by validation runs
                              parameters, enabled state       

  `QualityRun`                source id, run status,          Determines whether
                              findings, started/completed     activation/processing gates pass
                              timestamps                      

  `KPIObservation`            assignment id, value, period,   Produced by deterministic KPI
                              calculated_at, freshness        engine

  `KPIStatus`                 assignment/period, optional     Supports NO_DATA without a usable
                              observation, status, config     observation; stores canonical status
                              version, evaluated_at

  `KPIBreach`                 observation, type, detected_at, Immutable detected breach event;
                              config version                  may trigger an Alert

  `AlertPolicy`               recipients, acknowledgement     Used by alert
                              timeout, escalation chain,      generation/escalation worker
                              version/status                  

  `Alert`                     lifecycle state and timestamps  `OPEN → ACKNOWLEDGED → RESOLVED`; direct OPEN → RESOLVED is not allowed
                              created/acknowledged/resolved   
                              metadata, escalation level      

  `RootCauseCategory`         name, active state,             Used by Team Leader root-cause
                              created/updated metadata        records

  `RootCauseRecord`           category, note, author,         Linked to relevant
                              follow-up status, timestamps    breach/alert/member scope

  `AuditEvent`                actor, action, resource         Append-only/immutable through
                              type/id, timestamp, outcome,    normal app workflows
                              safe metadata                   

  `AIInsight` (optional       input references, output,       Must not become the source of KPI
  persistence)                model/version, generated_at,    truth
                              advisory label                  
  ----------------------------------------------------------------------------------------------

### 8.1 Data integrity requirements

-   Every organization-owned resource must have a valid organization
    relationship.
-   Every OrganizationUnit parent must belong to the same organization;
    cycles are prohibited.
-   Every Team must belong to one organization and a valid
    OrganizationUnit according to the chosen schema.
-   Role/scope assignments must reference valid resources and be checked
    on every request.
-   Source credentials must be kept out of normal source records, API
    responses, logs, and audit payloads.
-   KPI target/threshold versions must not be overwritten in a way that
    destroys historical interpretation.
-   Audit events for sensitive mutations must identify actor, action,
    timestamp, resource, outcome, and relevant safe change metadata.
-   AI outputs must be stored/separated as advisory records if
    persisted; they must never overwrite `KPIObservation`, `KPIStatus`,
    or `KPIBreach`.

------------------------------------------------------------------------

## 9. Authorization matrix --- Super Admin responsibilities

`A` = permitted for Super Admin within organization-wide scope, subject
to policy and audit. `—` = not a Super Admin responsibility in this
blueprint or not applicable.

  ------------------------------------------------------------------------------
  Resource / action                          Super Admin
  ------------------------------------------ -----------------------------------
  Organization profile: VIEW/UPDATE          A

  OrganizationUnit: VIEW/CREATE/UPDATE       A

  Team: VIEW/CREATE/UPDATE                   A

  Admin invitations:                         A
  VIEW/CREATE/REVOKE/RESEND                  

  Admin status/scope: VIEW/UPDATE/ASSIGN     A

  Create another Super Admin through public  ---
  UI                                         

  KPI definitions: VIEW/CREATE/UPDATE        A

  KPI formulas: validate/create/update       A, restricted DSL only

  KPI assignment: VIEW/ASSIGN                A, subject to policy

  KPI target/version configuration           A for KPI target policy/templates; no implicit assignment inheritance;
                                             scoped Admin target rights are
                                             separately constrained

  Data sources:                              A, activation gates mandatory
  VIEW/CREATE/UPDATE/TEST/ACTIVATE/DISABLE   

  Semantic mappings and quality rules        A

  Review Permissions/Data Access/KPI Access  A

  Alert policies/escalation chain            A

  Root-cause category catalogue              A

  Organization dashboard and basic reports   A, field-level masking still
                                             applies

  Audit events                               A, read-only inspection; no silent
                                             edit/delete

  Change KPI observation/status directly     ---

  Use AI to determine authoritative KPI      ---
  truth                                      

  Bypass backend authorization or source     ---
  activation gates                           
  ------------------------------------------------------------------------------

This matrix is a Super Admin view only. The four-role master permission
matrix must be maintained as a shared cross-blueprint artifact and
checked against all role-specific matrices.

------------------------------------------------------------------------

## 10. Notifications, audit, and security requirements

### 10.1 Audit event minimum

For sensitive events, record: - event ID; - timestamp; - actor/user
ID; - action/operation; - resource type and resource ID; -
organization/scope reference; - success/failure outcome; -
request/correlation ID where available; - safe before/after metadata
where appropriate.

Do not log passwords, raw invitation tokens, access tokens, connector
secrets, or unnecessary sensitive personal data.

### 10.2 Events that require audit

-   organization profile and hierarchy changes;
-   Admin invitation creation/resend/revocation/activation;
-   Admin scope or status changes;
-   role/permission/security policy changes;
-   KPI definition/formula/target/threshold changes;
-   data-source configuration, activation, failure, disablement, and
    reactivation;
-   alert policy/recipient/escalation changes;
-   root-cause category changes;
-   exports of sensitive data where applicable;
-   launch/readiness decisions;
-   AI access or generated insight events where required by the project
    audit policy.

### 10.3 Sensitive-field protection

Sensitive fields such as salary, NIC, contact details, and customer
information must be classified based on actual product data. The
API/query layer must omit or mask values according to effective
authorization. Do not assume every listed field exists in the database;
implement only fields actually in scope.

### 10.4 Security tests

-   Admin cannot invite/create another Admin.
-   Team Leader cannot create users/Teams.
-   Team Leader cannot mutate KPI
    definitions/formulas/targets/thresholds.
-   Member cannot self-assign role/scope/Team.
-   Cross-organization and cross-scope resource IDs are rejected.
-   Source cannot become `ACTIVE` if connection, mappings, quality
    configuration, or quality checks fail.
-   Raw secrets never appear in API responses/logs.
-   Sensitive fields are masked at API/query layer.
-   Sensitive mutations create audit events.
-   MFA is required for every role.
-   Replayed, expired, revoked, or modified invitation tokens are
    rejected.

------------------------------------------------------------------------

## 11. UML diagram source inventory

The PlantUML blocks below are source specifications. Render them in a
PlantUML-compatible tool and validate syntax after any edits. They are
intended to be reused alongside the corresponding diagrams in the other
role blueprints.

### 11.1 Super Admin use-case diagram

``` plantuml
@startuml SA_UseCases
left to right direction
actor "Super Admin" as SA
rectangle "NUWERAA Platform" {
  usecase "Authenticate with MFA" as UC1
  usecase "Manage Organization Profile" as UC2
  usecase "Configure Organization Structure" as UC3
  usecase "Configure Monitoring Areas" as UC4
  usecase "Manage KPI Definitions" as UC5
  usecase "Manage Admin Invitations" as UC6
  usecase "Configure Data Sources" as UC7
  usecase "Map Semantic Variables" as UC8
  usecase "Configure Data Quality Rules" as UC9
  usecase "Review Permissions" as UC10
  usecase "Review Data Access" as UC11
  usecase "Review KPI Access" as UC12
  usecase "Configure Alerts and Escalation" as UC13
  usecase "Manage Root-Cause Categories" as UC14
  usecase "View Organization Dashboard" as UC15
  usecase "View Basic Reports / Export" as UC16
  usecase "View AI Explanation" as UC17
  usecase "Inspect Audit Events" as UC18
  usecase "Review and Launch" as UC19
  usecase "Validate Source Activation Gates" as UC20
  usecase "Resolve organization alert" as UC21
}
SA --> UC1
SA --> UC2
SA --> UC3
SA --> UC4
SA --> UC5
SA --> UC6
SA --> UC7
SA --> UC8
SA --> UC9
SA --> UC10
SA --> UC11
SA --> UC12
SA --> UC13
SA --> UC14
SA --> UC15
SA --> UC16
SA --> UC17
SA --> UC18
SA --> UC19
SA --> UC21
UC7 .> UC20 : <<include>>
UC19 .> UC10 : <<include>>
UC19 .> UC11 : <<include>>
UC19 .> UC12 : <<include>>
@enduml
```

### 11.2 Organization onboarding activity diagram

``` plantuml
@startuml SA_OnboardingActivity
start
:Authenticate Super Admin;
:Complete mandatory MFA;
:Open onboarding;
:Enter organization profile;
:Select industry;
:System suggests monitoring areas;
:Super Admin reviews/edits/accepts areas;
:Filter KPI library;
:Select/create KPI definitions;
:Configure OrganizationUnit tree and Teams;
:Invite Admins and assign scopes;
:Configure organization-owned sources;
:Test connection and mappings;
:Run data-quality checks;
if (All source activation gates pass?) then (yes)
  :Activate source;
else (no)
  :Show failed checks;
  :Keep source non-active;
endif
:Review Permissions;
:Review Data Access;
:Review KPI Access;
:Configure alerts and escalation;
:Run launch-readiness validation;
if (All mandatory launch gates pass?) then (yes)
  :Confirm launch;
  :Write audit event;
  :Open organization dashboard;
else (no)
  :Show unresolved blockers;
  :Return to relevant stage;
endif
stop
@enduml
```

### 11.3 Invite Admin sequence diagram

``` plantuml
@startuml SA_InviteAdminSequence
actor "Super Admin" as SA
boundary "Web UI" as UI
control "Auth/Authorization API" as AUTH
control "Invitation Service" as INV
database "PostgreSQL" as DB
collections "Email Delivery" as MAIL
actor "Invitee Admin" as ADMIN

SA -> UI : Enter invitee details and scope
UI -> AUTH : POST /admins/invitations
AUTH -> AUTH : Verify session, MFA, role, scope, permission
AUTH -> DB : Check duplicate account/invitation
DB --> AUTH : Validation result
AUTH -> INV : Create invitation
INV -> INV : Generate signed, single-use token (24-hour expiry)
INV -> DB : Store token hash and pending invitation
INV -> MAIL : Send invitation link
MAIL --> ADMIN : Invitation email
INV --> UI : Pending invitation status (no raw token)
ADMIN -> UI : Open invitation link
UI -> INV : Verify invitation token
INV -> DB : Validate hash, expiry, status, single-use
DB --> INV : Valid/invalid
INV --> UI : Continue or reject safely
ADMIN -> UI : Set password and enroll MFA
UI -> INV : Activate invitation
INV -> DB : Activate account and store role/scope assignment
INV -> DB : Append audit event
INV --> UI : Account activated
@enduml
```

### 11.4 Source activation sequence diagram

``` plantuml
@startuml SA_SourceActivationSequence
actor "Super Admin" as SA
boundary "Web UI" as UI
control "Data Source API" as API
control "Connector/Validation Worker" as WORKER
database "PostgreSQL" as DB
participant "Source System" as SOURCE

SA -> UI : Save source configuration
UI -> API : POST /data-sources
API -> DB : Create source in DRAFT
DB --> API : sourceId
SA -> UI : Test source
UI -> API : POST /data-sources/{id}/test-connection
API -> DB : Set state TESTING
API -> WORKER : Run connection/mapping/quality checks
WORKER -> SOURCE : Test connection/read permitted sample
SOURCE --> WORKER : Result/data sample
WORKER -> WORKER : Validate mappings and configured quality rules
WORKER -> DB : Save check results
WORKER --> UI : TESTING result and actionable check results
SA -> UI : Review gates and select Activate
UI -> API : POST /data-sources/{id}/activate
API -> API : Verify Super Admin + all activation gates
API -> DB : Set ACTIVE and append audit event
DB --> API : Persisted ACTIVE state
API --> UI : Source activated
@enduml
```

### 11.5 Shared domain class diagram (logical)

This is the shared core logical model. Role-specific diagrams are projections of this model and must not redefine its core entity semantics or lifecycle rules.

``` plantuml
@startuml NUWERAA_CoreDomain
hide circle
skinparam classAttributeIconSize 0

class Organization {
  +id: UUID
  +name: string
  +industry: string
  +status: string
}
class OrganizationUnit {
  +id: UUID
  +organizationId: UUID
  +parentUnitId: UUID?
  +name: string
  +status: string
}
class Team {
  +id: UUID
  +organizationId: UUID
  +organizationUnitId: UUID
  +name: string
  +status: string
}
class User {
  +id: UUID
  +displayName: string
  +email: string
  +accountStatus: string
  +mfaStatus: string
}
class RoleAssignment {
  +id: UUID
  +userId: UUID
  +role: string
  +scopeType: string
  +scopeId: UUID
  +status: string
}
class Invitation {
  +id: UUID
  +intendedRole: string
  +scopeId: UUID
  +tokenHash: string
  +expiresAt: datetime
  +status: string
}
class KPIDefinition {
  +id: UUID
  +name: string
  +formula: string
  +unit: string
  +aggregation: string
  +version: int
}
class KPIAssignment {
  +id: UUID
  +kpiDefinitionId: UUID
  +scopeType: string
  +scopeId: UUID
}
class KPITarget {
  +id: UUID
  +assignmentId: UUID
  +target: decimal
  +warningThreshold: decimal
  +criticalThreshold: decimal
  +effectiveFrom: datetime
  +effectiveTo: datetime?
}
class KPIObservation {
  +id: UUID
  +assignmentId: UUID
  +period: string
  +value: decimal?
  +calculatedAt: datetime?
  +dataFreshness: string
  +configVersion: string
}
class KPIStatus {
  +id: UUID
  +assignmentId: UUID
  +period: string
  +observationId: UUID?
  +status: string
  +configVersion: string
  +evaluatedAt: datetime
}
class KPIBreach {
  +id: UUID
  +observationId: UUID
  +breachType: string
  +detectedAt: datetime
  +configVersion: string
}
class Alert {
  +id: UUID
  +assignmentId: UUID
  +observationId: UUID?
  +kpiBreachId: UUID?
  +lifecycleState: string
  +createdAt: datetime
  +acknowledgedBy: UUID?
  +acknowledgedAt: datetime?
  +resolvedBy: UUID?
  +resolvedAt: datetime?
  +escalationLevel: int
}
class DataSource {
  +id: UUID
  +organizationId: UUID
  +name: string
  +lifecycleState: string
}
class SemanticVariable {
  +id: UUID
  +name: string
  +dataType: string
}
class FieldMapping {
  +id: UUID
  +dataSourceId: UUID
  +semanticVariableId: UUID
  +physicalField: string
}
class AuditEvent {
  +id: UUID
  +actorId: UUID
  +action: string
  +resourceType: string
  +resourceId: UUID
  +occurredAt: datetime
  +outcome: string
}

Organization "1" -- "0..*" OrganizationUnit
OrganizationUnit "0..1" -- "0..*" OrganizationUnit : parent/children
OrganizationUnit "1" -- "0..*" Team
Organization "1" -- "0..*" Team
Organization "1" -- "0..*" User
User "1" -- "0..*" RoleAssignment
User "1" -- "0..*" Invitation : invited/activates
Organization "1" -- "0..*" DataSource
KPIDefinition "1" -- "0..*" KPIAssignment
KPIAssignment "1" -- "0..*" KPITarget
KPIAssignment "1" -- "0..*" KPIObservation
KPIAssignment "1" -- "0..*" KPIStatus : status by period
KPIObservation "0..1" -- "0..1" KPIStatus : optional usable observation
KPIObservation "1" -- "0..*" KPIBreach
KPIAssignment "1" -- "0..*" Alert
KPIObservation "0..1" -- "0..*" Alert : observation context
KPIBreach "0..1" -- "0..*" Alert : may trigger
DataSource "1" -- "0..*" FieldMapping
SemanticVariable "1" -- "0..*" FieldMapping
User "1" -- "0..*" AuditEvent : actor

note right of KPITarget
Each KPIAssignment requires explicit effective-dated/versioned target configuration.
No implicit target inheritance.
end note
note right of Alert
Lifecycle: OPEN → ACKNOWLEDGED → RESOLVED.
Member cannot resolve; Team Leader/Admin/Super Admin require UPDATE,
a reason, and any required follow-up complete.
end note
note right of DataSource
Only Super Admin performs final activation/deactivation.
Only ACTIVE sources feed KPI processing.
end note
@enduml
```

### 11.6 Data-source state machine

``` plantuml
@startuml SA_DataSourceState
[*] --> DRAFT
DRAFT --> TESTING : run tests
TESTING --> ACTIVE : Super Admin activates after all gates pass
TESTING --> FAILED : required test/operational failure
FAILED --> TESTING : correct configuration and retry
ACTIVE --> FAILED : connection/processing failure requiring intervention
ACTIVE --> DISABLED : Super Admin deactivates
DISABLED --> TESTING : Super Admin re-enables and re-tests
FAILED --> DISABLED : Super Admin deactivates
ACTIVE --> [*] : archive only through controlled lifecycle
@enduml
```

### 11.7 Component diagram

``` plantuml
@startuml NUWERAA_Component
component "Web UI\nReact + TypeScript" as UI
component "REST API" as API
component "Authentication & MFA" as AUTH
component "Authorization\nRole + Scope + Permission" as ACL
component "Organization & Users" as ORG
component "Data Integration" as DATA
component "Data Quality Validation" as QUALITY
component "Semantic Mapping" as SEM
component "Deterministic KPI Engine" as KPI
component "Dashboard & Reporting" as DASH
component "Alerts & Follow-up" as ALERT
component "Audit" as AUDIT
component "AI Insights\nAdvisory only" as AI
database "PostgreSQL" as DB
component "Background Worker / Scheduler" as WORKER
component "Organization-owned Source Systems" as SOURCES
component "Data Profiling Tool\n(e.g., OpenMetadata)" as PROFILER

UI --> API
API --> AUTH
API --> ACL
API --> ORG
API --> DATA
API --> KPI
API --> DASH
API --> ALERT
API --> AUDIT
DATA --> SOURCES
DATA --> QUALITY
QUALITY --> PROFILER
DATA --> SEM
SEM --> KPI
KPI --> DB
ORG --> DB
DATA --> DB
ALERT --> DB
AUDIT --> DB
WORKER --> DATA
WORKER --> QUALITY
WORKER --> KPI
WORKER --> ALERT
DASH --> AI : authorized KPI context
AI --> DASH : advisory explanation
@enduml
```

### 11.8 Deployment diagram (logical)

``` plantuml
@startuml NUWERAA_Deployment
node "User Device / Browser" {
  artifact "NUWERAA Web UI"
}
node "Application Environment" {
  artifact "Modular Monolith API"
  artifact "Background Worker / Scheduler"
  artifact "Optional AI Service"
}
database "PostgreSQL" as DB
node "External/Organization Systems" {
  artifact "ERP / CRM / SQL / CSV / REST Sources"
  artifact "Data Profiling/Validation Integration"
}
"NUWERAA Web UI" --> "Modular Monolith API" : HTTPS / REST
"Modular Monolith API" --> DB
"Background Worker / Scheduler" --> DB
"Background Worker / Scheduler" --> "ERP / CRM / SQL / CSV / REST Sources"
"Background Worker / Scheduler" --> "Data Profiling/Validation Integration"
"Modular Monolith API" --> "Optional AI Service" : authorized context only
"Optional AI Service" --> "Modular Monolith API" : advisory result
@enduml
```

------------------------------------------------------------------------

## 12. Acceptance criteria

  -----------------------------------------------------------------------------------
  Acceptance ID           Requirement             Pass condition
  ----------------------- ----------------------- -----------------------------------
  `SA-AC-001`             Super Admin MFA         Super Admin cannot access protected
                                                  pages/APIs before successful MFA

  `SA-AC-002`             Admin invitation        Only Super Admin can create/invite
                                                  an Admin

  `SA-AC-003`             Invitation safety       Expired, revoked, reused, or
                                                  invalid tokens are rejected

  `SA-AC-004`             User role/scope         Invitee cannot choose or elevate
                                                  their role/scope

  `SA-AC-005`             Dynamic structure       OrganizationUnit supports
                                                  parent/child hierarchy without
                                                  fixed Branch/Division/Department
                                                  levels

  `SA-AC-006`             KPI formula safety      Invalid/unsafe formula is rejected
                                                  by the restricted parser

  `SA-AC-007`             KPI versioning          Target/threshold changes preserve
                                                  effective-date/version history

  `SA-AC-008`             Source activation       Source cannot become ACTIVE unless
                                                  all mandatory gates pass

  `SA-AC-009`             Data quality            Missing input produces NO_DATA;
                                                  outdated input produces STALE

  `SA-AC-010`             Authorization           Cross-scope and disallowed
                                                  operations are rejected at API
                                                  level

  `SA-AC-011`             Security review         Review Configuration includes
                                                  Permissions, Data Access, and KPI
                                                  Access

  `SA-AC-012`             Alert lifecycle         Alert uses OPEN → ACKNOWLEDGED →
                                                  RESOLVED and acknowledgement
                                                  timeout for escalation

  `SA-AC-013`             AI boundary             AI output cannot modify KPI
                                                  observation/status/target/breach
                                                  records

  `SA-AC-014`             Audit                   Sensitive mutations create
                                                  immutable-through-normal-workflow
                                                  audit events

  `SA-AC-015`             Secret handling         Raw passwords/tokens/connector
                                                  secrets are not exposed in normal
                                                  API responses or logs

  `SA-AC-016`             KPI status display      UI maps ON_TRACK=Green,
                                                  WARNING=Amber, CRITICAL=Red,
                                                  NO_DATA=Gray, STALE=Gray

  `SA-AC-017`             Launch readiness        Launch is blocked while mandatory
                                                  configuration gates fail
  -----------------------------------------------------------------------------------

------------------------------------------------------------------------

## 13. Test inventory

### 13.1 Positive tests

-   `SA-T-001`: Super Admin logs in and completes MFA.
-   `SA-T-002`: Super Admin saves a valid organization profile.
-   `SA-T-003`: Super Admin creates a valid parent/child
    OrganizationUnit tree.
-   `SA-T-004`: Super Admin invites an Admin and assigns a valid scope.
-   `SA-T-005`: Invitee sets a password and completes MFA.
-   `SA-T-006`: Super Admin creates a KPI definition with a valid
    restricted formula.
-   `SA-T-007`: Super Admin maps source fields to semantic variables.
-   `SA-T-008`: Source passes all gates and is activated.
-   `SA-T-009`: Super Admin reviews Permissions, Data Access, and KPI
    Access.
-   `SA-T-010`: Super Admin configures acknowledgement timeout and
    escalation recipients.
-   `SA-T-011`: Basic report/export respects scope and field-level
    masking.
-   `SA-T-012`: Audit viewer displays permitted events.
-   `SA-T-013`: Super Admin resolves an acknowledged organization alert with UPDATE permission, reason, and required follow-up complete.

### 13.2 Negative/security tests

-   `SA-T-101`: Admin attempts to invite/create another Admin → denied.
-   `SA-T-102`: Team Leader attempts to create a Team/user → denied.
-   `SA-T-103`: Team Leader attempts KPI
    definition/formula/target/threshold mutation → denied.
-   `SA-T-104`: Member attempts to change role/scope/Team → denied.
-   `SA-T-105`: Source activation attempted with missing mapping →
    denied.
-   `SA-T-106`: Source activation attempted after failed quality checks
    → denied.
-   `SA-T-107`: Expired/replayed invitation token → denied.
-   `SA-T-108`: Cross-organization resource ID submitted → denied.
-   `SA-T-109`: API response inspected for raw connector secret → secret
    absent.
-   `SA-T-110`: Sensitive mutation performed → audit event exists.
-   `SA-T-111`: AI output proposes a cause → displayed as hypothesis and
    does not change KPI truth.
-   `SA-T-112`: KPI source is stale/unavailable → STALE/NO_DATA, not
    CRITICAL solely because of missing input.

------------------------------------------------------------------------

## 14. Cross-role handoffs and dependencies

  --------------------------------------------------------------------------
  Super Admin output      Consumed by             Required contract
  ----------------------- ----------------------- --------------------------
  Organization profile    All roles /             One canonical organization
  and industry            monitoring-area         identity and profile
                          configuration           

  OrganizationUnit/Team   Admin, Team Leader,     Stable IDs and
  hierarchy               Member                  parent/scope relationships

  Admin invitation and    Admin blueprint         Admin cannot self-select
  scope                                           scope; no Admin-created
                                                  Admins

  KPI definitions and     Admin, Team Leader,     Formula truth stays
  semantic variables      Member                  deterministic; role
                                                  permissions remain
                                                  consistent

  KPI targets/versions    KPI engine and          Effective-date/version
                          dashboards              semantics preserved

  Organization-owned data Admin/data integration  Ownership is
  sources                                         organization-level; access
                                                  is scoped separately

  Source activation and   KPI engine              Only ACTIVE sources feed
  quality state                                   KPI processing

  Permission/access       All roles               Backend authorization is
  review                                          authoritative

  Alert policy and        Alert runtime, Team     Explicit acknowledgement
  escalation chain        Leader, Member          lifecycle and timeout

  Root-cause categories   Team Leader             Team Leader records
                                                  category/note/follow-up;
                                                  does not manage category
                                                  catalogue by default

  AI advisory output      All permitted viewers   Hypothesis, not verified
                                                  fact; no KPI mutation

  Audit events            Authorized reviewers    Sensitive actions
                                                  traceable and protected
  --------------------------------------------------------------------------

------------------------------------------------------------------------

## 15. Requirements traceability

  ---------------------------------------------------------------------------------------------------------------------------------------------
  Requirement area            Feature IDs              UI screens      API groups                 Main entities       Tests
  --------------------------- ------------------------ --------------- -------------------------- ------------------- -------------------------
  Authentication/MFA          `SA-F-001`--`SA-F-006`   Login, MFA,     `/auth/*`, `/me`           User,               `SA-T-001`, `SA-T-104`
                                                       Profile                                    RoleAssignment      

  Organization profile        `SA-F-010`--`SA-F-016`   Organization,   `/organizations/*`         Organization,       `SA-T-002`
                                                       Monitoring                                 MonitoringArea      
                                                       Areas                                                          

  Organization structure      `SA-F-020`--`SA-F-026`   Structure &     `/organization-units`,     OrganizationUnit,   `SA-T-003`
                                                       Teams           `/teams`                   Team                

  Admin management            `SA-F-030`--`SA-F-037`   Admins &        `/admins/*`,               User,               `SA-T-004`--`SA-T-005`,
                                                       Invitations     `/invitations/*`           RoleAssignment,     `SA-T-101`, `SA-T-107`
                                                                                                  Invitation          

  KPI governance              `SA-F-040`--`SA-F-050`   KPI Library,    `/kpi-definitions`,        KPIDefinition,      `SA-T-006`, `SA-T-103`
                                                       Definitions,    `/kpi-assignments`,        KPIAssignment,      
                                                       Targets         `/kpi-targets`             KPITarget           

  Data integration            `SA-F-060`--`SA-F-071`   Data Sources,   `/data-sources/*`          DataSource,         `SA-T-007`--`SA-T-008`,
                                                       Mappings,                                  FieldMapping,       `SA-T-105`--`SA-T-106`
                                                       Quality                                    QualityRule,        
                                                                                                  QualityRun          

  Security review             `SA-F-080`--`SA-F-088`   Access &        `/access/review/*`         RoleAssignment,     `SA-T-009`, `SA-T-104`,
                                                       Security,                                  PermissionPolicy    `SA-T-108`
                                                       Review                                                         
                                                       Configuration                                                  

  Alerts                      `SA-F-090`--`SA-F-095`   Alerts &        `/alert-policies`          AlertPolicy, Alert  `SA-T-010`
                                                       Escalation                                                     

  Root-cause categories       `SA-F-100`--`SA-F-102`   Root-Cause      `/root-cause-categories`   RootCauseCategory   Category validation tests
                                                       Categories                                                     

  Dashboard/report/AI/audit   `SA-F-110`--`SA-F-119`   Dashboard,      `/dashboard/*`,            KPIObservation,     `SA-T-011`--`SA-T-012`,
                                                       Reports, AI,    `/reports/*`, `/ai/*`,     KPIStatus,    `SA-T-111`--`SA-T-112`
                                                       Audit           `/audit-events`            AuditEvent,         
                                                                                                  AIInsight           
  ---------------------------------------------------------------------------------------------------------------------------------------------

------------------------------------------------------------------------

## 16. Version 1.2 approved decisions and technical boundaries

The 15 cross-role decision groups listed in `NUWERAA_00_Decision_Log_v1.2.md` are approved and closed. This blueprint must not re-open them or describe them as unresolved. The approved rules cover bootstrap/recovery, invitation/MFA, Admin scope, Team cardinality, KPI DSL/targets, source permissions, alert resolution/escalation, root-cause policy, evidence, exports, notifications/AI, operations, and regulatory wording.

### Provider-neutral implementation selections

The exact email delivery vendor, AI vendor/model, hosting provider, secret-manager product, initial connector catalogue, and source-specific numeric quality thresholds are not fixed to a vendor or universal number. Configure these per deployment/source; require approval/configuration before enabling the dependent feature. These selections do not change role permissions or the 15 approved policy decisions.

### Decisions outside the approved 15 groups

Do not silently invent new privileged behavior for account suspension, transfer approval edge cases, connector catalogue expansion, or KPI assignment combinations. Use the conservative role/scope rules already specified and obtain a versioned project change approval before expanding behavior. These items do not re-open the 15 decisions above.

---


## 17. Cross-blueprint consistency checklist

Use this checklist as a regression suite for future changes; the Version 1.2 baseline has been cross-validated against the other three blueprints:

-   [ ] Role names are exactly Super Admin, Admin, Team Leader, Member.
-   [ ] Super Admin scope is organization-wide.
-   [ ] Admin scope is assigned organizational scope.
-   [ ] Team Leader scope is assigned Team.
-   [ ] Member scope is own/explicitly authorized information.
-   [ ] Only Super Admin creates/invites Admins.
-   [ ] Admin creates/invites Team Leaders and Members only within
    scope.
-   [ ] Team Leader cannot create users/Teams or edit KPI
    definitions/formulas/targets/thresholds.
-   [ ] Members cannot self-register into an organization or self-select
    role/scope/Team.
-   [ ] MFA is mandatory for all four roles.
-   [ ] Authorization is Role + Scope + Permission and enforced in
    backend.
-   [ ] Data sources are organization-owned; access is scoped
    separately.
-   [ ] Only ACTIVE sources feed KPI processing.
-   [ ] Semantic mapping separates physical fields from KPI formulas.
-   [ ] KPI results are deterministic; AI is advisory.
-   [ ] Canonical KPI statuses/colors are identical.
-   [ ] `NO_DATA` and `STALE` are distinct from poor business
    performance.
-   [ ] Alert lifecycle is `OPEN → ACKNOWLEDGED → RESOLVED`.
-   [ ] Escalation uses acknowledgement timeout.
-   [ ] Admin may manage root-cause categories; Team Leader records root
    cause/follow-up.
-   [ ] Transfer requests are submitted by Team Leader; authorized Admin
    approves/rejects or performs permitted direct transfers.
-   [ ] Audit and sensitive-field masking are backend/API/query
    responsibilities.
-   [ ] Review Configuration contains Review Permissions, Review Data
    Access, and Review KPI Access.
-   [ ] No blueprint introduces a contradictory permission, feature,
    state, or API contract.

## 18. Instructions for another AI platform

When this file is uploaded to another AI platform, instruct it:

1.  Treat this blueprint and the shared NUWERAA project rules as the
    canonical specification for Super Admin.
2.  Do not invent features, roles, permissions, API behavior, database
    fields, or status transitions.
3.  Preserve the feature IDs and traceability links.
4.  If another blueprint conflicts with this one, report the exact
    conflicting statements and affected IDs; do not silently choose one.
5.  Distinguish confirmed requirements from open implementation
    decisions.
6.  Generate UI, backend, database, UML, and tests from the same feature
    contracts.
7.  Keep AI explanations separate from deterministic KPI calculation.
8.  Enforce scope and permission checks in the backend, not only in the
    frontend.
9.  Do not label a feature "implemented" unless code or test evidence
    demonstrates it.
10. When generating UML, use valid `<<include>>` and `<<extend>>`
    notation and verify arrow direction.

------------------------------------------------------------------------

**End of Blueprint 01 --- Super Admin**

**Next blueprint:** `02_Admin_Blueprint.md`, which must reuse the same
IDs/terms for shared entities, permissions, API conventions, source
lifecycle, KPI model, alert lifecycle, and audit/security rules.
