# TeamLeader Role Workflow — KPI Integration Platform

*Source of truth: `TeamLeader.md`. This diagram is scoped exclusively to the TeamLeader role. Admin, SuperAdmin, and User appear only at the points where the TeamLeader directly interacts with them (invitation, transfer approval, escalation, notification).*

---

## Role Hierarchy (context only — not the TeamLeader's operational scope)

```text
SuperAdmin
    ↓
Admin
    ↓
Assigned Team
    ↓
TeamLeader
    ↓
Team Members
    ↓
Activities / KPI-linked Work
```

**Effective TeamLeader visibility:**

```text
TeamLeader
    ↓
OWN ASSIGNED TEAM ONLY
```

No unrestricted access to other teams, other divisions, org-wide KPI configuration, data sources, org structure, or org-wide escalation policy.

---

## Master Mermaid Diagram

```mermaid
flowchart TD

    classDef teamleader fill:#E3F2FD,stroke:#1565C0,stroke-width:2px;
    classDef system fill:#E8F5E9,stroke:#2E7D32,stroke-width:2px;
    classDef decision fill:#FFF3E0,stroke:#EF6C00,stroke-width:2px;
    classDef database fill:#F3E5F5,stroke:#6A1B9A,stroke-width:2px;
    classDef error fill:#FFEBEE,stroke:#C62828,stroke-width:2px;
    classDef external fill:#ECEFF1,stroke:#455A64,stroke-width:2px;

    %% ============ ONBOARDING (ONE-TIME) ============
    subgraph ONBOARD["TEAMLEADER ONBOARDING (one-time)"]
        O1["Admin sends invitation"]:::external
        O2["TeamLead role pre-assigned"]:::system
        O3["Temporary credentials issued"]:::system
        O4["Forced password reset"]:::teamleader
        O5["MFA per org policy"]:::teamleader
        O6["Profile completion"]:::teamleader
        O7["Save TeamLeader profile"]:::database
        O8["State: Invited to Active"]:::system
        O9["Create AuditLog"]:::database
        O1 --> O2 --> O3 --> O4 --> O5 --> O6 --> O7 --> O8 --> O9
    end

    %% ============ AUTHENTICATION / SECURITY ============
    subgraph AUTH["AUTHENTICATION & SECURITY (every session)"]
        A1["TeamLeader logs in"]:::teamleader
        A2{"Authentication valid?"}:::decision
        A3["Access denied"]:::error
        A4["RBAC role validation"]:::system
        A5{"Correct team scope?"}:::decision
        A6["Load assigned team"]:::system
        A1 --> A2
        A2 -->|"No"| A3
        A2 -->|"Yes"| A4 --> A5
        A5 -->|"No"| A3
        A5 -->|"Yes"| A6
    end

    O9 -.->|"first login"| A1

    %% ============ TEAM ACCESS & VISIBILITY ============
    subgraph ACCESS["TEAM ACCESS & VISIBILITY"]
        V1["TeamLeader Dashboard"]:::teamleader
        V2["View team / division context"]:::teamleader
        V3["View existing roster"]:::teamleader
        A6 --> V1 --> V2 --> V3
    end

    %% ============ TEAM ROSTER ============
    subgraph ROSTER["TEAM ROSTER MANAGEMENT"]
        R1["View team members"]:::teamleader
        R2["View member profiles"]:::teamleader
        R3["View current activity assignments"]:::teamleader
        R4["View transfer-request status"]:::teamleader
        R5["Cannot: create user / create team / move member directly"]:::error
        V3 --> R1 --> R2 --> R3 --> R4
        R4 -.-> R5
    end

    %% ============ ACTIVITY ASSIGNMENT ============
    subgraph ACTIVITY["ACTIVITY ASSIGNMENT"]
        AA1["TeamLeader selects team member"]:::teamleader
        AA2["Select existing team activity"]:::teamleader
        AA3["Activity linked to existing team KPI"]:::teamleader
        AA4["Assign member"]:::teamleader
        AA5{"Valid? Member in own team AND Activity in own team AND KPI exists"}:::decision
        AA6["Show validation error"]:::error
        AA7["Save activity assignment"]:::database
        AA8["Update TeamActivity"]:::database
        AA9["Create AuditLog"]:::database
        R1 --> AA1
        AA1 --> AA2 --> AA3 --> AA4 --> AA5
        AA5 -->|"No"| AA6 --> AA1
        AA5 -->|"Yes"| AA7 --> AA8 --> AA9
    end

    %% ============ KPI MONITORING ============
    subgraph KPIMON["TEAM KPI MONITORING (read-only, inherited config)"]
        KM1["Open team KPI dashboard"]:::teamleader
        KM2["View KPI status"]:::teamleader
        KM3["View team performance"]:::teamleader
        KM4["View individual member performance"]:::teamleader
        KM5["Target / direction / thresholds shown, not editable"]:::system
        V1 --> KM1 --> KM2 --> KM3 --> KM4
        KM4 -.-> KM5
    end

    %% ============ AUTOMATIC KPI STATUS EVALUATION ============
    subgraph KPIENGINE["AUTOMATIC KPI STATUS EVALUATION (System only)"]
        KE1["Validated performance data"]:::system
        KE2["KPI Engine"]:::system
        KE3["Evaluate target / direction"]:::system
        KE4["Evaluate warning threshold"]:::system
        KE5["Evaluate critical threshold"]:::system
        KE6["Determine status: On-Track / Warning / Critical"]:::system
        KE1 --> KE2 --> KE3 --> KE4 --> KE5 --> KE6
        KE6 --> KM2
    end

    %% ============ MISSED TARGET ============
    subgraph MISSED["MISSED-TARGET WORKFLOW (System-initiated)"]
        MT1{"Performance breaches warning/critical logic?"}:::decision
        MT2["Continue monitoring"]:::system
        MT3["System auto-flags missed target"]:::system
        MT4["Create MissedTargetRecord (System-set fields)"]:::database
        MT5["Identify affected member"]:::system
        MT6["Notify TeamLeader"]:::system
        MT7["TeamLeader reviews missed target"]:::teamleader
        KE6 --> MT1
        MT1 -->|"No"| MT2
        MT1 -->|"Yes"| MT3 --> MT4 --> MT5 --> MT6 --> MT7
    end

    %% ============ ROOT CAUSE ============
    subgraph ROOTCAUSE["ROOT-CAUSE RECORDING (TeamLeader-owned)"]
        RC1["Open record: review KPI / member / period"]:::teamleader
        RC2["Select reason category"]:::teamleader
        RC3["Enter root-cause notes (required/optional per config)"]:::teamleader
        RC4["Submit"]:::teamleader
        RC5{"Validation passed?"}:::decision
        RC6["Show error, correct entry"]:::error
        RC7["Save root cause"]:::database
        RC8["Update MissedTargetRecord"]:::database
        RC9["Create AuditLog"]:::database
        MT7 --> RC1 --> RC2 --> RC3 --> RC4 --> RC5
        RC5 -->|"No"| RC6 --> RC2
        RC5 -->|"Yes"| RC7 --> RC8 --> RC9
        RC10["TeamLeader may NOT alter threshold, KPI definition, or historical value"]:::error
        RC4 -.-> RC10
    end

    %% ============ NOTIFICATION ============
    subgraph NOTIFY["MEMBER NOTIFICATION (System-generated)"]
        N1["Notification Service triggered"]:::system
        N2["Affected member notified"]:::external
        N3["member_notified_at timestamp set"]:::database
        RC9 --> N1 --> N2 --> N3
    end

    %% ============ REMEDIATION ============
    subgraph REMED["OPTIONAL REMEDIATION / FOLLOW-UP"]
        RM1{"Remediation needed? (optional)"}:::decision
        RM2["Continue monitoring"]:::teamleader
        RM3["Track follow-up: status = OPEN"]:::database
        RM4["TeamLeader monitors progress"]:::teamleader
        RM5{"Issue addressed?"}:::decision
        RM6["Status = ADDRESSED"]:::database
        N3 --> RM1
        RM1 -->|"No"| RM2
        RM1 -->|"Yes - optional"| RM3 --> RM4 --> RM5
        RM5 -->|"No"| RM4
        RM5 -->|"Yes"| RM6 --> RM2
    end

    %% ============ TEAM ALERTS ============
    subgraph ALERTS["TEAM ALERTS (own-team scope only)"]
        AL1["KPI threshold breach"]:::system
        AL2["Notification Service"]:::system
        AL3["TeamLeader alert"]:::teamleader
        AL4["Open alert, review KPI/member context"]:::teamleader
        AL5["Take allowed team-level action"]:::teamleader
        KE6 --> AL1 --> AL2 --> AL3 --> AL4 --> AL5
        AL5 -.-> KM1
    end

    %% ============ TEAM REPORTS & ANALYTICS ============
    subgraph REPORTS["TEAM REPORTS & ANALYTICS"]
        TR1["Open reports"]:::teamleader
        TR2["Select reporting period"]:::teamleader
        TR3["View team KPI performance"]:::teamleader
        TR4["View trends / history"]:::teamleader
        TR5["View individual member performance"]:::teamleader
        TR6["Cross-team comparative analytics"]:::error
        V1 --> TR1 --> TR2 --> TR3 --> TR4 --> TR5
        TR5 -.->|"Restricted"| TR6
    end

    %% ============ TRANSFER REQUEST ============
    subgraph TRANSFER["MEMBER TRANSFER REQUEST (request-only, no direct move)"]
        TX1["TeamLeader selects member"]:::teamleader
        TX2["Request transfer"]:::teamleader
        TX3["Specify destination team"]:::teamleader
        TX4{"Request valid?"}:::decision
        TX5["Show error"]:::error
        TX6["Create TransferRequest"]:::database
        TX7["Status = PENDING"]:::database
        TX8["Send to Admin"]:::system
        TX9{"Admin approves?"}:::decision
        TX10["Status = REJECTED"]:::database
        TX11["Notify TeamLeader (rejected)"]:::system
        TX12["Status = APPROVED"]:::database
        TX13["System updates member assignment"]:::system
        TX14["Notify TeamLeader (approved)"]:::system
        R4 --> TX1
        TX1 --> TX2 --> TX3 --> TX4
        TX4 -->|"No"| TX5 --> TX2
        TX4 -->|"Yes"| TX6 --> TX7 --> TX8 --> TX9
        TX9 -->|"Reject"| TX10 --> TX11
        TX9 -->|"Approve"| TX12 --> TX13 --> TX14
        TX15["TeamLeader never directly moves the member"]:::error
        TX9 -.-> TX15
    end

    %% ============ ESCALATION ============
    subgraph ESCALATE["ESCALATION TO ADMIN"]
        ES1["TeamLeader monitoring"]:::teamleader
        ES2["Issue detected: persistent misses / unresolved transfer / other"]:::teamleader
        ES3{"Resolvable within TeamLeader authority?"}:::decision
        ES4["Resolve / continue monitoring"]:::teamleader
        ES5["Escalate to Admin"]:::teamleader
        ES6["Admin review"]:::external
        ES7["Admin action / further escalation"]:::external
        ES8["Create AuditLog"]:::database
        RM2 --> ES1
        TX11 --> ES1
        ES1 --> ES2 --> ES3
        ES3 -->|"Yes"| ES4
        ES3 -->|"No"| ES5 --> ES6 --> ES7
        ES5 -.-> ES8
    end

    ES4 --> V1
```

---

## Permission Boundary Summary

**TeamLeader CAN**
```text
✓ Assign own-team members to activities
✓ Monitor own-team KPIs (read-only definitions)
✓ View individual own-team member performance
✓ Record missed-target reason categories and notes
✓ Track optional remediation/follow-up status
✓ Request member transfers (Admin approves)
✓ View own-team alerts
✓ View own-team reports and trends
✓ Escalate out-of-scope issues to Admin
```

**TeamLeader CANNOT**
```text
✗ Create teams or divisions
✗ Add new users to the organization
✗ Approve their own transfer requests
✗ Directly move members across teams/divisions
✗ Create KPI definitions
✗ Edit KPI target, direction, or thresholds
✗ Manage data sources
✗ Manage organization-wide dashboard templates
✗ Manage the organization-wide escalation policy
✗ View other teams' members, activities, or KPI performance
```

---

## Stage-by-Stage Explanation

### Stage 1 — TeamLeader Invitation & Authentication
- **TeamLeader action:** Completes forced password reset, MFA, profile fields (name, contact, designation); logs in on subsequent sessions.
- **System action:** Pre-assigns Team Lead role at invitation, issues temp credentials, enforces org MFA policy, validates authentication and RBAC role on every login.
- **Validation:** Credentials valid → role valid → team scope valid.
- **State change:** Account status `Invited → Active`.
- **Persistence:** TeamLeader profile saved.
- **Audit:** Onboarding completion logged.

### Stage 2 — Assigned Team Access
- **TeamLeader action:** None beyond logging in; access is granted, not requested.
- **System action:** Loads the one assigned team, division/sector context, and roster after scope validation.
- **Validation:** `Correct team scope?` — failure yields access denied, not a downgraded view.
- **State change:** Session scoped to `own_team_only`.

### Stage 3 — Team Roster
- **TeamLeader action:** Views member profiles, activity assignments, transfer-request statuses.
- **System action:** Serves roster data already configured by Admin.
- **Restriction:** No create-user, create-team, or direct cross-team move capability exists in this view.

### Stage 4 — Activity Assignment
- **TeamLeader action:** Selects member + existing activity, links to an already-configured KPI, assigns.
- **System action:** Validates member/activity belong to own team and the KPI already exists.
- **Decision:** Invalid → error, re-select; valid → persist.
- **State change:** `TeamActivity.assigned_members[]` updated.
- **Persistence:** TeamActivity saved.
- **Audit:** Assignment logged.

### Stage 5 — KPI Monitoring
- **TeamLeader action:** Views team KPI dashboard, individual performance, trends.
- **System action:** KPI Engine computes status from Admin-configured target/direction/thresholds — these are read-only to the TeamLeader.
- **State change:** None caused by the TeamLeader; this is a consumption stage.

### Stage 6 — Automatic Missed-Target Detection
- **System action:** KPI Engine evaluates performance against warning/critical logic; auto-flags a miss, creates `MissedTargetRecord` (system-owned fields), identifies the affected member, notifies the TeamLeader.
- **TeamLeader action:** Begins only after the flag exists — reviews the record.
- **Boundary:** TeamLeader never manually marks a target as missed and never overrides system-computed status.

### Stage 7 — Root-Cause Recording
- **TeamLeader action:** Selects a structured reason category, enters notes (required/optional per platform configuration), submits.
- **System action:** Validates submission.
- **Decision:** Invalid → error, re-enter; valid → save.
- **State change:** `MissedTargetRecord.reason_category`, `.notes`, `.logged_by` populated.
- **Persistence:** Record updated.
- **Audit:** Root-cause logging recorded.
- **Boundary:** TeamLeader cannot alter thresholds, KPI definitions, or the historical performance value.

### Stage 8 — User Notification
- **System action:** Once the reason is logged, Notification Service automatically notifies the affected member; `member_notified_at` is stamped.
- **TeamLeader action:** None — this step is fully system-driven.

### Stage 9 — Optional Remediation
- **TeamLeader action:** May optionally track follow-up (`open` → `addressed`) for unresolved or repeated misses.
- **System action:** Persists `follow_up_status`.
- **Note:** Explicitly optional, not a mandatory case-management workflow.

### Stage 10 — Team Reports & Analytics
- **TeamLeader action:** Selects reporting period, views team KPI performance, trends, and individual member performance.
- **System action:** Applies inherited report frequency/format/recipients from org templates, scoped to the TeamLeader's team.
- **Restriction:** Cross-team comparative analytics are not available.

### Stage 11 — Member Transfer Request
- **TeamLeader action:** Selects member, requests transfer, specifies destination team.
- **System action:** Validates the request, creates `TransferRequest` with status `pending`, routes to Admin.
- **Decision (Admin, external to TeamLeader authority):** Approve → status `approved`, system updates the assignment, TeamLeader notified. Reject → status `rejected`, TeamLeader notified.
- **Boundary:** TeamLeader never directly moves a member; the workflow stops at the Admin decision/notification.

### Stage 12 — Escalation to Admin
- **TeamLeader action:** Escalates when an issue exceeds their authority (persistent missed targets, unresolved transfer requests, other out-of-scope issues).
- **System/Admin action:** Admin reviews and acts, or escalates further.
- **Audit:** Escalation events logged.

### Stage 13 — Ongoing Team Operations
Onboarding is one-time; the following are continuous and cyclical, feeding back into the same dashboard: activity assignment, KPI monitoring, missed-target handling, transfer requests (as needed), reports/analytics, alert response, and escalation (as needed). Access restrictions, audit logging, and Admin-approval requirements remain mandatory throughout.

---

## Requirements Requiring Clarification

| Issue | Source Evidence | Impact | Recommendation |
|---|---|---|---|
| Notes required vs. optional on root-cause entry is undetermined | §7.3: *"a free-text note (required or optional, per platform configuration)"* | Frontend validation logic and API required-field rules cannot be finalized without this setting | Confirm whether this is a global platform toggle or configurable per organization/KPI, and expose it explicitly in the config schema |
| No defined failure path if a TeamLeader never records a root cause for a missed target | §7.3–7.4 describe the happy path only | Unclear whether member notification, escalation, or reporting is affected by an unlogged missed target | Define an SLA/timeout behavior (e.g., auto-escalate to Admin after N days unlogged) or explicitly state none exists |
| `TransferRequest` has no field for the Team Leader's justification/reason for the request | §12 data model lists `id, member_id, from_team_id, to_team_id, requested_by, status, approved_by` — no reason/comment field | Admin may lack context to evaluate the request; UI would need to invent a field | Confirm whether a request-reason field is intentionally omitted or should be added |
| No defined process for what happens to in-flight `TeamActivity` assignments when a transfer is approved | §5.3, §12 describe transfer status transitions but not downstream effects on existing activity assignments | Ambiguous whether activities auto-unassign, require TeamLeader cleanup, or persist incorrectly | Clarify whether transfer approval cascades to activity reassignment, and who owns that action |
| Escalation triggers are described as examples, not an exhaustive/enforced list | §9.1: *"including: persistent missed targets, unresolved member-transfer requests, other issues outside Team Leader authority"* | System cannot programmatically detect "other issues outside Team Leader authority" without a defined rule set | Either enumerate a closed list of system-detectable escalation triggers or confirm escalation is manually initiated by the TeamLeader with no automated trigger |
| No explicit re-authentication or session-timeout behavior specified | Not addressed anywhere in source | Security/session design left to inference | **ARCHITECTURAL INFERENCE** — apply platform-wide session policy; not TeamLeader-specific per source |
| "Persistent missed targets" has no numeric or time-based threshold | §9.1 | Cannot build an automated persistence-detection rule | Define what qualifies as "persistent" (e.g., N consecutive periods) or confirm this judgment is left to TeamLeader discretion |
| Audit log detail fields (actor, timestamp, before/after values) are not specified | §9.2 only lists which actions are logged, not the record schema | Audit log table design is left to inference | **ARCHITECTURAL INFERENCE** — standard audit schema (actor_id, action_type, entity_id, timestamp, metadata) assumed, pending confirmation |
