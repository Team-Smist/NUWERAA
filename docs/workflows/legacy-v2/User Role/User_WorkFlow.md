# User / Member Role-Based Workflow Diagram — KPI Integration and Monitoring System

**Scope note:** This document models only the **Member/User** journey, as defined in `User.md`. Admin and Team Leader actions appear only where they directly trigger something in the User's experience (e.g., an invitation, a KPI assignment). No combined multi-role workflow is included.

---

## 1. User Scope & Authorization Hierarchy

```text
Organization
     ↓
Team
     ↓
User (Member)
     ↓
Own Authorized KPI Data
```

`User.md` does not describe a separate "Division/Department" layer — only Organization and Team are named (Section 2, Section 3.1 step 5). The hierarchy above reflects that.

**Authorization concept (Section 7):**

```text
User Request
     ↓
Authentication
     ↓
Role Validation
     ↓
Scope Validation
     ↓
Authorized Data Access
```

**Access boundary (Sections 4, 4.5, 5.5, 5.8):**

```text
USER CAN ACCESS                          USER CANNOT
────────────────────────────────────      ─────────────────────────────
✓ Own KPI information                     ✗ KPI definitions/formulas
✓ Authorized dashboard                    ✗ KPI targets/thresholds
✓ Authorized reports                      ✗ Data source credentials
✓ Authorized alerts                       ✗ Organization structure config
✓ Authorized trends (role-gated)          ✗ User / role management
✓ Authorized performance information      ✗ Admin console
                                            ✗ Raw source databases / integration credentials
                                            ✗ Other teams' data
```

---

## 2. Onboarding vs. Ongoing Usage

| Onboarding (first-time only) | Ongoing Usage (every session) |
|---|---|
| Account verification | Login |
| Authentication setup (MFA enrollment) | Session validation |
| Profile completion | Dashboard access |
| Organization/team orientation | KPI monitoring |
| KPI catalog walkthrough | Alerts |
| Guided dashboard tour | Reports |
| | Authorized navigation |

(Directly sourced from Section 3.3 of `User.md`.)

---

## 3. Master User Mermaid Diagram

```mermaid
flowchart TD
    classDef user fill:#E3F2FD,stroke:#1565C0,stroke-width:2px;
    classDef system fill:#E8F5E9,stroke:#2E7D32,stroke-width:2px;
    classDef decision fill:#FFF3E0,stroke:#EF6C00,stroke-width:2px;
    classDef database fill:#F3E5F5,stroke:#6A1B9A,stroke-width:2px;
    classDef error fill:#FFEBEE,stroke:#C62828,stroke-width:2px;
    classDef external fill:#ECEFF1,stroke:#455A64,stroke-width:2px;

    subgraph REG["REGISTRATION / INVITATION"]
        A1[Admin/Team Leader invites User OR User self-registers]:::external
        A2[User receives invitation]:::user
    end

    subgraph AUTH["AUTHENTICATION"]
        B1[User enters verification info - email/phone]:::user
        B2[System validates verification]:::system
        B3{Verification successful?}:::decision
        B4[Display error / retry]:::error
        B5[Account verified]:::system
        B6[User creates password]:::user
        B7[User enrolls in MFA]:::user
        B8[System validates credentials/MFA]:::system
        B9{Setup successful?}:::decision
        B10[Display error / retry]:::error
        B11[Authentication ready]:::system
    end

    subgraph ONBOARD["FIRST-TIME ONBOARDING: PROFILE"]
        C1[User completes profile: name, role, contact details]:::user
        C2[System validates required fields]:::system
        C3{Profile complete?}:::decision
        C4[Display validation errors]:::error
    end

    subgraph ORIENT["ORGANIZATION / ROLE ORIENTATION"]
        D1[User views assigned organization]:::user
        D2[User views assigned team]:::user
        D3[User views assigned role]:::user
        D4[User views role permissions]:::user
        D5[Combined orientation screen rendered]:::system
    end

    subgraph CATALOG["KPI CATALOG - READ ONLY"]
        E1[User opens authorized KPI catalog]:::user
        E2[System retrieves KPIs relevant to User's role]:::database
        E3[User views KPI description]:::user
        E4[User views KPI target]:::user
        E5[User views KPI threshold]:::user
    end

    subgraph FIRSTDASH["FIRST DASHBOARD"]
        F1[System provides guided first dashboard view]:::system
        F2[User views current KPI status]:::user
        F3[User views authorized performance information]:::user
        F4[User oriented to alerts/reports location]:::user
        F5[Onboarding complete]:::system
    end

    subgraph RETLOGIN["RETURNING LOGIN - SHORTER PATH"]
        G1[Returning User logs in]:::user
        G2[System validates credentials + MFA]:::system
        G3[System validates session]:::system
        G4[System routes to last-viewed/default authorized dashboard]:::system
    end

    subgraph AUTHZ["AUTHORIZATION - ENFORCED EVERY REQUEST"]
        H1[User requests KPI data/dashboard/report/alert]:::user
        H2[Authentication check]:::system
        H3[Role check]:::system
        H4[Scope check]:::system
        H5[Permission check]:::system
        H6{Authorized?}:::decision
        H7[Access denied]:::error
        H8[Record security/audit event]:::database
        H9[Retrieve authorized data]:::database
        H10[Display result]:::system
    end

    subgraph MONITOR["KPI MONITORING"]
        I1[User views own KPI]:::user
        I2[System retrieves calculated KPI value/status]:::database
        I3[User views target]:::user
        I4[User views threshold status - green/amber/red]:::user
        I5[User views dashboard charts/summary widgets]:::user
    end

    subgraph TRENDS["TRENDS - ROLE-GATED, PHASE 4 SCOPE"]
        J1[User opens KPI trends]:::user
        J2[User selects authorized time period]:::user
        J3[System retrieves historical/comparison data within scope]:::database
        J4[User views period-over-period comparison]:::user
    end

    subgraph ALERTS["ALERTS - MVP: IN-APP + EMAIL"]
        K1[KPI Calculation Engine detects threshold breach]:::system
        K2[Notification service sends alert]:::external
        K3[User receives alert]:::user
        K4[User opens notification]:::user
        K5[User reviews related KPI/performance]:::user
    end

    subgraph REPORTS["REPORTS - MVP: ON-DEMAND, PDF/CSV EXPORT"]
        L1[User opens reports]:::user
        L2[User selects authorized report]:::user
        L3[System retrieves permitted report data]:::database
        L4[User views report]:::user
        L5[User optionally exports - PDF/CSV]:::user
    end

    subgraph OPTIONAL["OPTIONAL USER ACTIONS - NONE CONFIRMED"]
        M1[No self-assessment / task logging / manual submission in source]:::error
    end

    subgraph SEC["SECURITY / RBAC - CROSS-CUTTING"]
        N1[Session management]:::system
        N2[Input validation]:::system
        N3[Access control enforcement]:::system
        N4[Audit trail]:::database
        N5[Graceful error handling]:::error
    end

    subgraph DATAACCESS["DATA ACCESS BOUNDARY"]
        O1[(Authorized KPI data)]:::database
        O2[(Dashboards)]:::database
        O3[(Reports)]:::database
        O4[(Alerts)]:::database
        O5[No access: raw source DB / integration credentials]:::error
    end

    subgraph ONGOING["ONGOING USER EXPERIENCE - CONTINUOUS LOOP"]
        P1[Continue monitoring dashboard]:::user
        P2{New alert?}:::decision
        P3[Open alert to review KPI, then return to dashboard]:::user
    end

    A1 --> A2 --> B1
    B1 --> B2 --> B3
    B3 -- NO --> B4 --> B1
    B3 -- YES --> B5 --> B6 --> B7 --> B8 --> B9
    B9 -- NO --> B10 --> B6
    B9 -- YES --> B11 --> C1
    C1 --> C2 --> C3
    C3 -- NO --> C4 --> C1
    C3 -- YES --> D1
    D1 --> D2 --> D3 --> D4 --> D5 --> E1
    E1 --> E2 --> E3 --> E4 --> E5 --> F1
    F1 --> F2 --> F3 --> F4 --> F5

    G1 --> G2 --> G3 --> G4

    F5 --> H1
    G4 --> H1
    H1 --> H2 --> H3 --> H4 --> H5 --> H6
    H6 -- NO --> H7 --> H8
    H6 -- YES --> H9 --> H10

    H10 --> I1 --> I2 --> I3 --> I4 --> I5
    I5 --> J1 --> J2 --> J3 --> J4
    I5 --> L1
    K1 --> K2 --> K3 --> K4 --> K5

    L1 --> L2 --> L3 --> L4 --> L5

    I5 --> P1
    K5 --> P1
    L5 --> P1
    P1 --> P2
    P2 -- NO --> P1
    P2 -- YES --> P3 --> P1

    N1 -.-> H2
    N2 -.-> C2
    N3 -.-> H5
    N4 -.-> H8
    O1 -.-> H9
    O2 -.-> H9
    O3 -.-> L3
    O4 -.-> K2
```

---

## 4. Stage-by-Stage Explanation

### Stage 1 — Invitation / Registration
- **User action:** Receives an invitation, or self-registers if organization policy permits (Section 3.1, step 1).
- **System action:** Admin or Team Leader issues the invitation; system creates a pending account.
- **Validation:** None yet — verification happens next.
- **State:** *Invited* → **ARCHITECTURAL INFERENCE** (source describes the step but does not name a state).
- **Data retrieval/persistence:** A user record is created and associated with an organization/team.
- **Notification:** Invitation delivered to the User (mechanism not specified).
- **Security:** N/A at this stage.

### Stage 2 — Account Verification
- **User action:** Enters verification information and confirms via email or phone (Section 3.1, step 2).
- **System action:** Validates the verification input.
- **Validation:** Verification success/failure — retry on failure.
- **State:** *Verified* → **ARCHITECTURAL INFERENCE**.
- **Data retrieval/persistence:** Account status updated to verified.
- **Notification:** Confirmation of successful verification (mechanism not specified).
- **Security:** Prevents unverified accounts from proceeding.

### Stage 3 — Password & MFA Setup
- **User action:** Sets a password and enrolls in MFA (Section 3.1, step 3, "Strong Authentication Setup").
- **System action:** Validates password strength and MFA enrollment.
- **Validation:** MFA setup success/failure — retry on failure. `User.md` does not specify whether MFA is optional or mandatory beyond stating it is part of "Strong Authentication Setup" for all users; treat as mandatory per the source wording.
- **State:** *Authentication Ready* → **ARCHITECTURAL INFERENCE**.
- **Data retrieval/persistence:** Credentials and MFA enrollment stored securely.
- **Notification:** None specified.
- **Security:** Core to Section 7/5.13 (session/access control foundation).

### Stage 4 — Profile Completion
- **User action:** Provides name, role, and contact details (Section 3.1, step 4). These are the **only** profile fields confirmed by the source.
- **System action:** Validates required fields.
- **Validation:** Profile complete/incomplete — error correction loop.
- **State:** Profile saved.
- **Data retrieval/persistence:** Profile fields persisted to the User record.
- **Notification:** None specified.
- **Security:** Input validation (Section 5.13).

### Stage 5 — Organization / Team / Role Orientation
- **User action:** Views assigned organization, assigned team, assigned role, and role permissions "in a single combined screen" (Section 3.1, step 5).
- **System action:** Renders the combined orientation view; this is a **view**, not a configuration screen.
- **Validation:** None — read-only.
- **State:** Orientation complete.
- **Data retrieval/persistence:** Read of the User's org/team/role assignment (assigned elsewhere, by Admin/Team Leader — Sections 5.2, and Team Leader responsibilities).
- **Notification:** None specified.
- **Security:** Scope established for all subsequent access checks.

### Stage 6 — KPI Catalog Walkthrough
- **User action:** Views KPIs relevant to their authorized role, including description, target, and threshold (Section 3.1, step 6; Section 4.1).
- **System action:** Retrieves the role-scoped KPI catalog.
- **Validation:** None — explicitly **read-only** (Section 4.1: "cannot modify KPI definitions, formulas, targets, or thresholds").
- **State:** Catalog reviewed.
- **Data retrieval/persistence:** Read-only query against KPI Configuration data (Section 5.5).
- **Notification:** None specified.
- **Security:** Enforces read-only boundary at the module level (Section 5, table row "KPI Configuration → Read-only").

### Stage 7 — First Dashboard Experience
- **User action:** Guided through the default dashboard; oriented to where current KPI status, authorized performance information, and alerts/reports can later be accessed (Section 3.1, step 7).
- **System action:** Assembles the role-specific dashboard (Section 5.7).
- **Validation:** None.
- **State:** *Onboarding Complete / Active* → **ARCHITECTURAL INFERENCE**.
- **Data retrieval/persistence:** Dashboard data retrieved per Section 4.5 (authorized data access).
- **Notification:** None specified.
- **Security:** Dashboard content is role-scoped, not universal (Section 4.2).

### Stage 8 — Returning User Login
- **User action:** Authenticates with credentials and MFA (Section 3.2, step 1).
- **System action:** Validates the session and routes the User directly to their last-viewed or default authorized dashboard (Section 3.2, step 2); no profile setup, orientation, or KPI catalog walkthrough is repeated (Section 3.2, closing statement).
- **Validation:** Credential/MFA check, session validity check.
- **State:** *Authenticated → Session Valid → Dashboard Access* → **ARCHITECTURAL INFERENCE** (labels inferred; the underlying steps are explicit).
- **Data retrieval/persistence:** Session record validated/created.
- **Notification:** None specified.
- **Security:** Section 7/5.13 session management.

### Stage 9 — Authorized KPI Monitoring
- **User action:** Views own KPIs — current value/status, target, threshold — plus dashboard charts and summary widgets (Sections 4.2, 5.7).
- **System action:** Retrieves the pre-calculated KPI result from the KPI Calculation Engine (Section 5.6) and evaluates it against threshold rules (Section 5.5) to produce a status.
- **Validation:** Authorization check (role + scope + permission), per Section 7.
- **State:** N/A — ongoing consumption, not a lifecycle transition.
- **Data retrieval/persistence:** Read-only retrieval of validated, calculated KPI data. The User does **not** calculate KPI values manually (Section 5.6).
- **Notification:** None at this stage (see Stage 11 for breach alerts).
- **Security:** Section 4.5 — no access to raw source databases or integration credentials.
- **Status terminology:** `User.md` names threshold states as **green / amber / red** (Section 8, MVP KPI definition). No other status vocabulary (e.g., "on-track/warning/critical") appears in the source.

### Stage 10 — Trends & Performance History
- **User action:** Opens KPI trends, selects an authorized time period, views historical performance and period-over-period comparisons (Section 5.8).
- **System action:** Retrieves trend/comparison data within the User's scope; Members do **not** receive cross-team or organization-wide comparisons (Section 5.8).
- **Validation:** Scope check — trends remain role-gated.
- **State:** N/A.
- **Data retrieval/persistence:** Read-only historical data retrieval.
- **Notification:** None specified.
- **Security:** Same authorization boundary as other KPI data.
- **Scope caveat:** Section 5.8 and Section 4.5 describe Trends & Comparisons as an accessible, role-gated capability, but the **Implementation Roadmap (Section 10)** places "Trends & comparisons" in **Phase 4 — Enhancement**, after the MVP phases (1–3). This is flagged below under Requirements Requiring Clarification.

### Stage 11 — Alerts & Notifications
- **User action:** Receives a notification when a threshold breach occurs on a KPI within their authorized scope (Section 4.3); opens the notification and reviews the related KPI (Section 5.9).
- **System action:** The KPI Calculation Engine / threshold evaluation detects the breach; the Notification module delivers the alert.
- **Validation:** Scope check ensures the User is only alerted on KPIs within their authorization.
- **State:** N/A.
- **Data retrieval/persistence:** Alert record generated and associated with the User and KPI.
- **Notification:** MVP channels are **in-app and email** (Section 8: "threshold breach → in-app and email notification"). **SMS and chat-integration channels (Slack/Teams) are Future Enhancements** (Section 9), not confirmed for the current User experience.
- **Security:** The User receives the alert; the User does **not** define the organization-wide alert rule (Section 5.5, 5.9 — configuration is an Admin/Team Leader function).

### Stage 12 — Reports & Export
- **User action:** Opens reports, selects an authorized report, views it, and may export (Section 4.4, 5.10).
- **System action:** Retrieves report data permitted by the User's role and organizational scope.
- **Validation:** Role/scope authorization check.
- **State:** N/A.
- **Data retrieval/persistence:** Read-only report retrieval.
- **Notification:** None specified for report access itself.
- **Security:** Section 4.5 — reports remain subject to role/organizational authorization.
- **MVP scope caveat:** Confirmed MVP capability is **"simple export (PDF/CSV) of current KPI status"** (Section 8). **Scheduled/recurring automated reports are listed under Future Enhancements** (Section 9), not the current User capability set.

### Stage 13 — Optional User Actions
No confirmed User write-actions (self-assessment, task logging, manual KPI submission, evidence upload, KPI comments, personal goal updates, or alert acknowledgement/response) appear anywhere in `User.md`. The Member/User role is explicitly scoped as "read/consume/monitor" (Section 2, "Member / User" row and subsection). This stage is intentionally empty in the confirmed workflow — see Requirements Requiring Clarification.

### Stage 14 — Ongoing User Monitoring
- **User action:** Continues checking the dashboard; opens alerts as they arrive; periodically reviews reports and trends.
- **System action:** Continuously evaluates KPIs on schedule (Section 5.6) and surfaces updates through the dashboard/alerts.
- **Validation:** Every request re-runs the authentication/role/scope/permission check (Section 7).
- **State:** Steady-state "Active" usage loop — **ARCHITECTURAL INFERENCE** for the label; the looping behavior itself follows directly from the described ongoing-usage capabilities (Section 3.3, right column).
- **Data retrieval/persistence:** Repeated authorized reads; no User-side writes.
- **Notification:** Alerts as breaches occur.
- **Security:** Session validation and audit logging apply continuously (Section 5.13).

---

## 5. Requirements Requiring Clarification

| Issue | Source Evidence | Impact | Recommendation |
|---|---|---|---|
| **Self-assessment / task logging / manual performance submission / evidence upload / KPI comments / personal goal updates** | Section 2 defines Member/User as strictly "read/consume/monitor... Does not edit KPI definitions, formulas, targets, or thresholds." No mention of any User-submitted content anywhere in the document. | High — if stakeholders actually expect these features, the current spec provides no basis for them, and they must not be assumed into design or development. | Confirm with product owner whether any User write-actions are intended for MVP or future scope; if yes, add explicit requirements to `User.md` before including in workflows or wireframes. |
| **User acknowledgement of / response to alerts** | Section 4.3 and 5.9 describe alert *receipt* only ("receives notifications," "delivers notifications"). No acknowledgement, dismissal, or response action is described. | Medium — affects whether the alert UI needs an "acknowledge" or "mark reviewed" control. | Clarify whether alerts require User acknowledgement or are purely informational. |
| **User-facing handling of a "missed KPI" beyond the alert itself** | The document does not describe a distinct "missed KPI" workflow separate from ordinary threshold-breach alerting (Sections 4.3, 5.9). No root-cause recording, escalation, or follow-up action is attributed to the User. | Medium — a "missed KPI" journey beyond alert → review dashboard cannot be substantiated. | If a distinct missed-KPI User flow is needed, specify it explicitly (e.g., does the User see who follows up, or any status change?). |
| **Trends & Comparisons: MVP vs. future scope conflict** | Sections 4.5 and 5.8 describe Trends & Comparisons as a direct, role-gated Member capability. However, Section 8 (MVP Scope) does not list trends, and Section 10 (Implementation Roadmap) places "Trends & comparisons" in **Phase 4 — Enhancement**, after Phases 1–3 (the MVP). | High — determines whether "View Trends" belongs on the User's MVP dashboard or is a post-MVP feature. | Clarify whether basic trend viewing ships with MVP or is deferred to Phase 4 as the roadmap implies. |
| **Reports: on-demand vs. scheduled** | Section 8 confirms only "simple export (PDF/CSV) of current KPI status" for MVP. Section 9 lists "Scheduled/recurring automated reports" as Future Enhancement. Section 5.10 describes both without clearly separating which the User can access when. | Medium — affects whether a "Schedule this report" control should appear in the User's Reports screen at MVP. | Confirm the Reports & Export module's MVP boundary for the User role specifically. |
| **Alert channels beyond in-app/email** | Section 8 confirms in-app and email for MVP. Section 9 lists SMS and Slack/Teams as Future Enhancement. Section 5.9 mentions all three channel *concepts* without a firm cutoff. | Low-Medium — affects notification preference UI scope. | Confirm which channels the User-facing MVP notification settings should expose. |
| **Explicit named lifecycle/session states** | `User.md` describes process steps (e.g., "verifies their account," "session is validated") but never names discrete states (e.g., "Invited," "Verified," "Active," "Authenticated"). All state labels used in this document are marked **ARCHITECTURAL INFERENCE**. | Low — affects data-model/state-machine design precision. | If a formal state machine is required for implementation, have the spec explicitly enumerate account/session states. |
| **Password/MFA policy detail** | Section 3.1 step 3 names "Strong Authentication Setup" (password + MFA) without specifying whether MFA is mandatory for all Users or conditional. | Low-Medium — affects onboarding flow branching. | Confirm whether MFA enrollment is mandatory for every Member/User or can be skipped/deferred. |
| **AI / Analytics access for Members** | Section 5.12 states this is "optional enhancement... not a mandatory core dependency." Section 5 table marks Member/User interaction as "Direct, optional/advanced." No detail on what a Member specifically sees. | Low — affects whether AI insights appear in the User's MVP experience at all. | Confirm whether AI/Analytics is exposed to Members in MVP, and if so, what specifically (anomaly flags, forecasts, summaries). |

---

**Summary:** The confirmed Member/User journey is a **read/consume/monitor** experience: invitation → verification → authentication setup → profile → orientation → KPI catalog (read-only) → guided dashboard → ongoing monitoring, with returning users skipping onboarding entirely. Dashboard, alerts (in-app/email, MVP), and basic report export (PDF/CSV, MVP) are the confirmed ongoing capabilities. Trends/comparisons and richer reporting are described as Member-facing capabilities in the narrative sections but are positioned as Phase 4 / future-scope items in the roadmap — this conflict, along with the complete absence of any User write-actions, are the key items requiring stakeholder clarification before further design or development.
