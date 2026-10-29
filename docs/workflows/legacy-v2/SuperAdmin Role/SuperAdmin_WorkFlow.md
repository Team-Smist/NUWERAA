# SuperAdmin Workflow Diagram — KPI Integration and Monitoring System

> **Scope note:** The uploaded `SuperAdmin.md` describes the *shape* of SuperAdmin functionality (steps, fields, decision points) but does not define concrete business rules (e.g., exact password policy, exact escalation timing units, a fixed list of AI autonomy levels, or a fixed list of "sensitive fields"). Everywhere the diagram shows a step, field, or decision that is described only generically in the source, it is modeled as a **generic placeholder step**, not as invented business logic. Anything not present in the source at all has been omitted rather than invented. See the **Requirements Requiring Clarification** table at the end for every point where this applies.

---

## SuperAdmin Master Workflow (Mermaid)

```mermaid
flowchart TD

%% ============ AUTHENTICATION ============
subgraph AUTHENTICATION["🔐 Authentication & First Login"]
direction TB
AUTH_START([Temporary Credentials Issued]):::system
AUTH_LOGIN[SuperAdmin: First Login]:::superadmin
AUTH_PWRESET[SuperAdmin: Forced Password Reset]:::superadmin
AUTH_PWVALID{Password Meets Policy?}:::decision
AUTH_PWERR[System: Show Password Error]:::error
AUTH_MFA[SuperAdmin: MFA Enrollment]:::superadmin
AUTH_MFAVALID{MFA Verified?}:::decision
AUTH_MFAERR[System: Show MFA Error]:::error

AUTH_START --> AUTH_LOGIN --> AUTH_PWRESET --> AUTH_PWVALID
AUTH_PWVALID -- No --> AUTH_PWERR --> AUTH_PWRESET
AUTH_PWVALID -- Yes --> AUTH_MFA --> AUTH_MFAVALID
AUTH_MFAVALID -- No --> AUTH_MFAERR --> AUTH_MFA
end

%% ============ ORGANIZATION CONFIGURATION ============
subgraph ORG_CONFIG["🏢 Organization Configuration"]
direction TB
ORG_PROFILE[SuperAdmin: Enter Organization Profile]:::superadmin
ORG_FIELDS["SuperAdmin enters: Org Name, Type, Industry,
Size, Countries of Operation, Currency,
Timezone, Data Residency, Regulatory Frameworks"]:::superadmin
ORG_VALID{Required Information Valid?}:::decision
ORG_ERR[System: Display Validation Error]:::error
ORG_SAVE[(System: Save Organization Configuration)]:::database

ORG_STRUCT[SuperAdmin: Build Organization Structure
Departments → Branches/Divisions → Hierarchy]:::superadmin
ORG_STRUCT_VALID{Structure Valid?}:::decision
ORG_STRUCT_ERR[System: Show Structure Error]:::error
ORG_STRUCT_SAVE[(System: Save Organization Structure)]:::database
ORG_STRUCT_EDIT{Edit Structure Further?}:::decision

ORG_PROFILE --> ORG_FIELDS --> ORG_VALID
ORG_VALID -- No --> ORG_ERR --> ORG_FIELDS
ORG_VALID -- Yes --> ORG_SAVE --> ORG_STRUCT --> ORG_STRUCT_VALID
ORG_STRUCT_VALID -- No --> ORG_STRUCT_ERR --> ORG_STRUCT
ORG_STRUCT_VALID -- Yes --> ORG_STRUCT_SAVE --> ORG_STRUCT_EDIT
ORG_STRUCT_EDIT -- Yes --> ORG_STRUCT
end

AUTH_MFAVALID -- Yes --> ORG_PROFILE

%% ============ MONITORING AREA (part of onboarding, feeds KPI config) ============
subgraph MONITORING["🧭 Monitoring Area Configuration"]
direction TB
MON_SUGGEST[System: Suggest Monitoring Areas Based on Industry]:::system
MON_REVIEW[SuperAdmin: Review Suggestions]:::superadmin
MON_EDIT[SuperAdmin: Edit / Add / Remove Areas]:::superadmin
MON_CONFIRM{Confirm Monitoring Areas?}:::decision
MON_SAVE[(System: Persist Monitoring Area Configuration)]:::database

MON_SUGGEST --> MON_REVIEW --> MON_EDIT --> MON_CONFIRM
MON_CONFIRM -- No --> MON_EDIT
end

ORG_STRUCT_EDIT -- No --> MON_SUGGEST

%% ============ KPI CONFIGURATION ============
subgraph KPI_CONFIG["📊 KPI Configuration"]
direction TB
KPI_LIB[SuperAdmin: Open KPI Library / Selection]:::superadmin
KPI_CHOICE{Select Existing KPI or Create Custom?}:::decision
KPI_SELECT[SuperAdmin: Select Existing KPI]:::superadmin
KPI_DEFINE[SuperAdmin: Define Custom KPI]:::superadmin
KPI_FORMULA[SuperAdmin: Set Formula / Variables]:::superadmin
KPI_TARGET[SuperAdmin: Set Target]:::superadmin
KPI_DIRECTION[SuperAdmin: Set Direction]:::superadmin
KPI_WARN[SuperAdmin: Set Warning Threshold]:::superadmin
KPI_CRIT[SuperAdmin: Set Critical Threshold]:::superadmin
KPI_OWNER[SuperAdmin: Assign KPI / Owner Area]:::superadmin
KPI_VALID{KPI Configuration Valid?}:::decision
KPI_ERR[System: Display Validation Error]:::error
KPI_SAVE[(System: Persist KPI Definition)]:::database
KPI_MORE{Configure Another KPI?}:::decision

KPI_LIB --> KPI_CHOICE
KPI_CHOICE -- Existing --> KPI_SELECT --> KPI_FORMULA
KPI_CHOICE -- Custom --> KPI_DEFINE --> KPI_FORMULA
KPI_FORMULA --> KPI_TARGET --> KPI_DIRECTION --> KPI_WARN --> KPI_CRIT --> KPI_OWNER --> KPI_VALID
KPI_VALID -- No --> KPI_ERR --> KPI_FORMULA
KPI_VALID -- Yes --> KPI_SAVE --> KPI_MORE
KPI_MORE -- Yes --> KPI_LIB
end

MON_CONFIRM -- Yes --> MON_SAVE --> KPI_LIB

%% ============ DATA INTEGRATION ============
subgraph DATA_INTEGRATION["🔌 Data Source, Quality & Governance"]
direction TB
DATA_SELECT["SuperAdmin: Select Data Source
(ERP / CRM / HRM / POS / Database / External / IoT-Streaming)"]:::superadmin
DATA_TYPE[SuperAdmin: Configure Source Type]:::superadmin
DATA_CRED[SuperAdmin: Enter Credentials]:::superadmin
DATA_ENCRYPT[System: Encrypt / Secure Credentials]:::system
DATA_TEST[System: Test Connection]:::system
DATA_CONN{Connection Successful?}:::decision
DATA_CONNERR[System: Show Connection Error]:::error
DATA_CORRECT[SuperAdmin: Correct Credentials / Configuration]:::superadmin
DATA_MAP[SuperAdmin: Field Mapping]:::superadmin
DATA_FREQ[SuperAdmin: Set Refresh Frequency]:::superadmin
DATA_QUALITY["SuperAdmin/System: Define Data Quality Rules
(Null Checks, Duplicate Detection, Type Mismatch)"]:::superadmin
DATA_GOV[SuperAdmin: Define Governance Tier / Data Catalog]:::superadmin
DATA_SAVE[(System: Save Data Source Configuration)]:::database
DATA_MORE{Add Another Data Source?}:::decision

DATA_SELECT --> DATA_TYPE --> DATA_CRED --> DATA_ENCRYPT --> DATA_TEST --> DATA_CONN
DATA_CONN -- No --> DATA_CONNERR --> DATA_CORRECT --> DATA_TEST
DATA_CONN -- Yes --> DATA_MAP --> DATA_FREQ --> DATA_QUALITY --> DATA_GOV --> DATA_SAVE --> DATA_MORE
DATA_MORE -- Yes --> DATA_SELECT
end

KPI_MORE -- No --> DATA_SELECT

%% ============ RBAC, SECURITY & MASKING ============
subgraph RBAC_SECURITY["🛡️ Access Model, RBAC & Data Masking"]
direction TB
RBAC_DEFINE[SuperAdmin: Define Access Model]:::superadmin
RBAC_SCOPE["SuperAdmin: Select Scope
(Organization / Branch / Department / Role / Custom)"]:::superadmin
RBAC_PERM["SuperAdmin: Assign Permissions
(View / Edit / Export / Approve)"]:::superadmin
RBAC_VALID{Permission Rules Valid?}:::decision
RBAC_ERR[System: Display Rule Error]:::error
RBAC_SAVE[(System: Save Permission Matrix)]:::database
RBAC_ENFORCE[System: Access Control Service Applies
Role-Based Permissions to Data / KPI / Dashboard Visibility]:::system

MASK_FIELDS[SuperAdmin: Select Sensitive Data Fields]:::superadmin
MASK_SCOPE[SuperAdmin: Select Roles / Scopes for Masking]:::superadmin
MASK_RULES[SuperAdmin: Apply Masking Rules]:::superadmin
MASK_VALID{Masking Configuration Valid?}:::decision
MASK_ERR[System: Display Masking Error]:::error
MASK_SAVE[(System: Save Masking Policy)]:::database
MASK_ENFORCE[System: Enforce Masking at Query / API Layer]:::system

RBAC_DEFINE --> RBAC_SCOPE --> RBAC_PERM --> RBAC_VALID
RBAC_VALID -- No --> RBAC_ERR --> RBAC_PERM
RBAC_VALID -- Yes --> RBAC_SAVE --> RBAC_ENFORCE --> MASK_FIELDS
MASK_FIELDS --> MASK_SCOPE --> MASK_RULES --> MASK_VALID
MASK_VALID -- No --> MASK_ERR --> MASK_RULES
MASK_VALID -- Yes --> MASK_SAVE --> MASK_ENFORCE
end

DATA_MORE -- No --> RBAC_DEFINE

%% ============ NOTIFICATION & ESCALATION ============
subgraph NOTIFICATIONS["🔔 Notification & Escalation Configuration"]
direction TB
NOTIF_DEFINE[SuperAdmin: Define Notification Trigger]:::superadmin
NOTIF_TYPE["Trigger Type: KPI Breach / Anomaly /
Data Source Failure / Other Supported Trigger"]:::superadmin
NOTIF_SEV[SuperAdmin: Define Severity]:::superadmin
NOTIF_CHANNEL[SuperAdmin: Select Notification Channel]:::superadmin
NOTIF_RECIP[SuperAdmin: Select Primary Recipient]:::superadmin
NOTIF_ESC[SuperAdmin: Define Escalation Chain]:::superadmin
NOTIF_WINDOW[SuperAdmin: Define Response Time Window]:::superadmin
NOTIF_VALID{Rules Valid?}:::decision
NOTIF_ERR[System: Display Rule Error]:::error
NOTIF_SAVE[(System: Save Notification Rules)]:::database

NOTIF_DEFINE --> NOTIF_TYPE --> NOTIF_SEV --> NOTIF_CHANNEL --> NOTIF_RECIP --> NOTIF_ESC --> NOTIF_WINDOW --> NOTIF_VALID
NOTIF_VALID -- No --> NOTIF_ERR --> NOTIF_DEFINE
NOTIF_VALID -- Yes --> NOTIF_SAVE
end

MASK_ENFORCE --> NOTIF_DEFINE

subgraph NOTIF_RUNTIME["⚙️ Runtime Escalation Loop (uses configured rules)"]
direction TB
RT_TRIGGER[Trigger Occurs at Runtime]:::system
RT_SERVICE[System: Notification Service Fires]:::system
RT_PRIMARY[System: Notify Primary Recipient]:::system
RT_TIMEOUT{Action Taken or Timeout?}:::decision
RT_ESCALATE[System: Escalate to Next Level]:::system
RT_RESOLVED[Resolved]:::system

RT_TRIGGER --> RT_SERVICE --> RT_PRIMARY --> RT_TIMEOUT
RT_TIMEOUT -- Timeout/No Action --> RT_ESCALATE --> RT_PRIMARY
RT_TIMEOUT -- Action Taken --> RT_RESOLVED
end

NOTIF_SAVE -.governs.-> RT_TRIGGER

%% ============ AI / DSS (OPTIONAL) ============
subgraph AI_DSS["🤖 AI / Analytics / DSS Configuration — Optional / Advanced"]
direction TB
AI_ENABLE{Enable AI / DSS?}:::decision
AI_CAPABILITIES["SuperAdmin: Select AI Capabilities
(Explanation / Anomaly Detection / Predictions / Other Supported)"]:::superadmin
AI_AUTONOMY[SuperAdmin: Set Autonomy Level]:::superadmin
AI_GUARDRAILS[SuperAdmin: Define Guardrails]:::superadmin
AI_DECISION{Enable Decision Support?}:::decision
AI_WEIGHTS[SuperAdmin: Define Decision Criteria Weights]:::superadmin
AI_SAVE[(System: Save AI / DSS Configuration)]:::database

AI_ENABLE -- Yes --> AI_CAPABILITIES --> AI_AUTONOMY --> AI_GUARDRAILS --> AI_DECISION
AI_DECISION -- No --> AI_SAVE
AI_DECISION -- Yes --> AI_WEIGHTS --> AI_SAVE
end

NOTIF_SAVE --> AI_ENABLE

subgraph AI_LOOP["♻️ AI/DSS Operational Decision Loop — Optional"]
direction TB
AI_TRIGGER["KPI Breach / Anomaly / What-if Request"]:::system
AI_SCENARIOS[System: Generate Scenarios]:::system
AI_SCORE[System: Score Options]:::system
AI_AUTODEC{Autonomy Decision}:::decision
AI_APPROVAL[SuperAdmin/Owner: Human Approval]:::superadmin
AI_EXECUTE[System: Execute Action]:::system
AI_TRACK[System: Track Outcome]:::system
AI_FEEDBACK[System: Feedback to System]:::system

AI_TRIGGER --> AI_SCENARIOS --> AI_SCORE --> AI_AUTODEC
AI_AUTODEC -- Human Approval Required --> AI_APPROVAL --> AI_EXECUTE
AI_AUTODEC -- Automated Action --> AI_EXECUTE
AI_EXECUTE --> AI_TRACK --> AI_FEEDBACK --> AI_TRIGGER
end

AI_SAVE -.governs, if enabled.-> AI_TRIGGER

%% ============ REPORTING ============
subgraph REPORTING["📈 Reporting Configuration"]
direction TB
RPT_CONFIG[SuperAdmin: Open Reporting Configuration]:::superadmin
RPT_FREQ[SuperAdmin: Set Frequency]:::superadmin
RPT_RECIP[SuperAdmin: Select Recipients]:::superadmin
RPT_FORMAT["SuperAdmin: Select Format
(Dashboard / PDF / Excel / CSV / Email)"]:::superadmin
RPT_VALID{Configuration Valid?}:::decision
RPT_ERR[System: Display Error]:::error
RPT_SAVE[(System: Persist Report Configuration)]:::database

RPT_CONFIG --> RPT_FREQ --> RPT_RECIP --> RPT_FORMAT --> RPT_VALID
RPT_VALID -- No --> RPT_ERR --> RPT_FREQ
RPT_VALID -- Yes --> RPT_SAVE
end

AI_ENABLE -- No --> RPT_CONFIG
AI_SAVE --> RPT_CONFIG

%% ============ REVIEW & CONFIRMATION ============
subgraph REVIEW["✅ Final Review & Validation"]
direction TB
REV_ALL[All Configuration Steps Completed]:::system
REV_CONFIRM[SuperAdmin: Review & Confirm]:::superadmin
REV_VALID{Configuration Approved?}:::decision
REV_RETURN[SuperAdmin: Return to Selected Step]:::superadmin
REV_EDIT[SuperAdmin: Edit Configuration]:::superadmin
REV_REVALIDATE[System: Revalidate]:::system
REV_SAVE[(System: Persist Final Configuration)]:::database

REV_ALL --> REV_CONFIRM --> REV_VALID
REV_VALID -- No --> REV_RETURN --> REV_EDIT --> REV_REVALIDATE --> REV_CONFIRM
REV_VALID -- Yes --> REV_SAVE
end

RPT_SAVE --> REV_ALL

%% ============ ADMIN INVITATION ============
subgraph ADMIN_INVITE["✉️ Admin Invitation"]
direction TB
INV_START[Final Configuration Confirmed]:::system
INV_INVITE[SuperAdmin: Invite Admin / Co-Admin]:::superadmin
INV_INFO[SuperAdmin: Enter Admin Information]:::superadmin
INV_ROLE[SuperAdmin: Assign Role]:::superadmin
INV_SCOPE[SuperAdmin: Assign Scope]:::superadmin
INV_VALID{Permissions Valid?}:::decision
INV_ERR[System: Display Error]:::error
INV_SEND[System: Send Invitation]:::system
INV_AUDIT[System: Create Audit Log Entry]:::database

INV_START --> INV_INVITE --> INV_INFO --> INV_ROLE --> INV_SCOPE --> INV_VALID
INV_VALID -- No --> INV_ERR --> INV_INFO
INV_VALID -- Yes --> INV_SEND --> INV_AUDIT
end

REV_SAVE --> INV_START

%% ============ LIVE DASHBOARD & ONGOING OPERATIONS ============
subgraph LIVE_DASHBOARD["📡 Live Dashboard & Ongoing SuperAdmin Operations"]
direction TB
DASH_LIVE[Live Dashboard]:::system
DASH_MONITOR[SuperAdmin: Monitor System]:::superadmin
DASH_KPI[SuperAdmin: View KPI Performance]:::superadmin
DASH_HEALTH[SuperAdmin: View Data Source Health]:::superadmin
DASH_AUDITVIEW[SuperAdmin: View Audit Logs]:::superadmin
DASH_AI[SuperAdmin: View AI / Analytics Insights]:::superadmin
DASH_MANAGEORG[SuperAdmin: Manage Organization Configuration]:::superadmin
DASH_MANAGESEC[SuperAdmin: Manage Access / Security]:::superadmin

LOOP_ISSUE{Issue Detected?}:::decision
LOOP_INVESTIGATE[SuperAdmin: Investigate]:::superadmin
LOOP_ACTION[SuperAdmin: Take Authorized Action]:::superadmin
LOOP_UPDATE[SuperAdmin: Update Configuration / Policy]:::superadmin
LOOP_PERSIST[(System: Persist Change)]:::database
LOOP_AUDIT[System: Create Audit Log Entry]:::database

DASH_LIVE --> DASH_MONITOR
DASH_MONITOR --> DASH_KPI
DASH_MONITOR --> DASH_HEALTH
DASH_MONITOR --> DASH_AUDITVIEW
DASH_MONITOR --> DASH_AI
DASH_MONITOR --> DASH_MANAGEORG
DASH_MONITOR --> DASH_MANAGESEC
DASH_MONITOR --> LOOP_ISSUE
LOOP_ISSUE -- No --> DASH_MONITOR
LOOP_ISSUE -- Yes --> LOOP_INVESTIGATE --> LOOP_ACTION --> LOOP_UPDATE --> LOOP_PERSIST --> LOOP_AUDIT --> DASH_MONITOR
end

INV_AUDIT --> DASH_LIVE
DASH_MANAGEORG -.edit path.-> ORG_FIELDS
DASH_MANAGESEC -.edit path.-> RBAC_DEFINE

%% ============ STYLE DEFINITIONS ============
classDef superadmin fill:#E3F2FD,stroke:#1565C0,stroke-width:2px,color:#0D47A1;
classDef system fill:#E8F5E9,stroke:#2E7D32,stroke-width:2px,color:#1B5E20;
classDef decision fill:#FFF3E0,stroke:#EF6C00,stroke-width:2px,color:#E65100;
classDef database fill:#F3E5F5,stroke:#6A1B9A,stroke-width:2px,color:#4A148C;
classDef error fill:#FFEBEE,stroke:#C62828,stroke-width:2px,color:#B71C1C;
```

---

## SuperAdmin Workflow Stages

### Stage 1 — Authentication
The SuperAdmin's journey starts with system-issued **temporary credentials**, followed by **first login**, a **forced password reset**, and **MFA enrollment**. Each step has an explicit validation gate (password policy, MFA verification) with a "show error → retry" loop before the SuperAdmin can proceed. This gate is the entry point to the entire onboarding wizard.

### Stage 2 — Organization Setup
The SuperAdmin enters the organization profile (name, type, industry, size, countries, currency, timezone, data residency, regulatory frameworks), which is validated and saved. Immediately after, the SuperAdmin builds the **organization structure** (departments → branches/divisions → hierarchy), which is explicitly the foundation later used for access control and permission scoping. Editing is supported as a loop back into the structure builder. From here, the system suggests **monitoring areas** based on the selected industry, which the SuperAdmin reviews, edits, and confirms before configuration is persisted.

### Stage 3 — KPI Configuration
The SuperAdmin either selects an existing KPI from the library or defines a custom one, then configures formula/variables, target, direction, warning threshold, and critical threshold, and assigns an owner area. Configuration is validated before persistence, with an explicit error path back to formula definition. The SuperAdmin can loop to configure multiple KPIs before moving on.

### Stage 4 — Data Integration
For each data source (ERP, CRM, HRM, POS, database, external, or IoT/streaming source), the SuperAdmin selects a type, enters credentials, which the system encrypts, then tests the connection. A failed connection routes back through an error/correction/retry loop. On success, the SuperAdmin performs field mapping, sets refresh frequency, defines data quality rules (null checks, duplicate detection, type mismatch), and sets the governance tier — emphasizing SuperAdmin-level governance ownership rather than day-to-day Admin data-quality management. Multiple data sources can be added in a loop.

### Stage 5 — RBAC & Security
The SuperAdmin defines the platform's access model: scope (organization/branch/department/role/custom), then permissions (view/edit/export/approve), validated and saved as a permission matrix that the Access Control Service applies to data, KPI, and dashboard visibility. Directly connected to this is **field-level data masking** — selecting sensitive fields, applying rules per role/scope, validating, and persisting a masking policy that is explicitly enforced at the query/API layer rather than only in the UI.

### Stage 6 — Notifications & Escalation
The SuperAdmin defines organization-wide notification rules: trigger type (KPI breach, anomaly, data source failure, or other supported trigger), severity, channel, primary recipient, escalation chain, and response time window, validated and saved. A separate runtime loop shows how a live trigger fires the notification service, notifies the primary recipient, and escalates to the next level on timeout/no action — representing the SuperAdmin's ownership of the escalation structure, not a one-time setup step.

### Stage 7 — AI / DSS
Marked **optional/advanced**, this stage only proceeds if the SuperAdmin enables AI. If enabled, the SuperAdmin selects capabilities (explanation, anomaly detection, predictions, other supported features), sets an autonomy level, defines guardrails, and optionally enables decision support with weighted decision criteria. A separate operational loop (scenario generation → scoring → autonomy decision → human approval or automated execution → outcome tracking → feedback) represents how this configuration is used at runtime, but is not a mandatory path through onboarding.

### Stage 8 — Reporting
The SuperAdmin configures scheduled reporting: frequency, recipients, and output format (dashboard, PDF, Excel, CSV, or email), validated and persisted.

### Stage 9 — Final Review
All prior configuration steps converge into a review screen. If the SuperAdmin finds an issue, they can return to any specific step, edit it, and revalidate before re-confirming — this is modeled as a real decision loop, not a single pass-through. Approval persists the final configuration.

### Stage 10 — Admin Invitation
Once configuration is confirmed, the SuperAdmin invites an Admin/Co-Admin: entering their information, assigning role and scope, validating permissions, sending the invitation, and generating an audit log entry. The diagram deliberately stops at "invitation sent" and does not model the Admin's own onboarding.

### Stage 11 — Live Operations
Configuration confirmation transitions the SuperAdmin into the **live dashboard**, where ongoing responsibilities include monitoring KPI performance, data source health, audit logs, and AI/analytics insights, plus ongoing management of organization configuration and access/security (which loop back into the relevant configuration subgraphs). A continuous operational loop — monitor → issue detected? → investigate → take action → update configuration/policy → persist → audit → resume monitoring — represents that SuperAdmin responsibility does not end at onboarding but is an ongoing lifecycle.

---

## Requirements Requiring Clarification

| Issue | Source Evidence | Impact | Recommendation |
|---|---|---|---|
| No concrete password policy is defined for the forced reset | Source only says "Forced Password Reset" and asks to "show validation or failure states wherever the specification supports them" without stating actual rules | Cannot implement real validation logic; diagram shows a generic `{Password Meets Policy?}` gate — **ARCHITECTURAL INFERENCE** | Define concrete password complexity/expiry rules before development |
| MFA method(s) not specified (TOTP, SMS, email, hardware key) | Source only names "MFA Enrollment" as a step | UI/UX for enrollment cannot be finalized | Specify supported MFA method(s) and fallback/recovery path |
| No approval owner defined for cross-organization actions (e.g., who approves an escalation override, or approves an AI-automated action when "Human Approval" is required) | Source says "Human Approval OR Automated Action" without naming who provides approval | Ambiguous whether SuperAdmin, Admin, or a designated owner approves | Define the approving role explicitly per autonomy level |
| "Governance Tier" is named but its possible values/levels are not defined | Section on Data Source Configuration lists "Governance Tier" as a field with no enumerated options | Cannot build a selector UI or validation rule | Provide the tier taxonomy (e.g., number of tiers, criteria per tier) |
| List of "sensitive data fields" for masking is not defined | Source says "Select Sensitive Data Fields" generically | Cannot pre-populate or validate the masking field list | Provide a canonical list or classification rule for sensitive fields |
| Escalation "Response Time Window" has no unit or default value | Source names the field but gives no time unit, min/max, or default | Cannot validate input or implement the runtime timeout logic | Specify unit (minutes/hours) and allowed range |
| AI "Autonomy Level" has no defined scale (e.g., number of levels, what each level permits) | Source says "Set Autonomy Level" without an enumerated scale | Cannot implement the `{Autonomy Decision}` branching logic shown in the loop | Define the autonomy scale and the permitted action set at each level |
| AI/DSS is explicitly optional, but its interaction with Reporting/Review is not specified (e.g., does declining AI skip straight to Reporting, or is there an intermediate confirmation step?) | Source shows AI/DSS section before Reporting but doesn't state the exact skip behavior when AI is disabled | Diagram infers a direct skip from `{Enable AI/DSS?} → No → Reporting Configuration` — **ARCHITECTURAL INFERENCE** | Confirm the exact navigation behavior when AI/DSS is declined |
| Monitoring Area Configuration's exact position in the onboarding sequence (before or interleaved with KPI Configuration) is not explicit | Source presents it as a distinct numbered section without stating its exact sequence position relative to Org Structure and KPI Configuration | Diagram places it between Org Structure and KPI Configuration as the most logical dependency — **ARCHITECTURAL INFERENCE** | Confirm exact step ordering in the onboarding wizard |
| Data Masking's ownership/timing relative to RBAC configuration (same step vs. separate step, same permission gate vs. its own) is not explicit | Source models RBAC (Section 8) and Data Masking (Section 12) as separate sections without stating their relative sequence | Diagram places Masking immediately after RBAC enforcement as a dependent step — **ARCHITECTURAL INFERENCE** | Confirm whether masking configuration is a distinct wizard step or bundled with RBAC |
| Whether KPI configuration, Data Source configuration, and Monitoring Areas are mandatory or optional/skippable during onboarding is not stated | Source treats all as required wizard sections without marking any as optional (unlike AI/DSS, which is explicitly marked optional) | Diagram treats these as mandatory, only marking AI/DSS as optional per the source's explicit instruction | Confirm which onboarding sections, if any, can be skipped and revisited later |
| "Other Supported Trigger" (notifications) and "Other Supported Features" (AI capabilities) are undefined categories | Source uses this generic placeholder language directly | Cannot enumerate the full option set for these selectors | Provide the complete, closed list of supported triggers/features |
| No state-transition names are explicitly defined by the source beyond generic examples (Unconfigured→Configured, Draft→Validated→Confirmed→Live, Data Source Testing→Active) | Section 18 itself labels these as illustrative "Potential examples" | Any state machine implementation based on these names is inference, not confirmed source content — **ARCHITECTURAL INFERENCE** | Confirm the authoritative state names and allowed transitions for each configurable entity |

---

*Diagram scope: This document models only the SuperAdmin's own actions and system responses. Admin, TeamLeader, and User roles appear solely as objects of SuperAdmin actions (e.g., "Invite Admin"), consistent with the requested role-specific scope.*
