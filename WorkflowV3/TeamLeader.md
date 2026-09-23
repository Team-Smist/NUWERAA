# Team Leader Role — Onboarding & Operational Specification

*Part of the KPI Integration Platform. This document specifies the Team Leader role, which extends the platform's existing Super Admin and Admin role definitions down to the level of a single team.*

---

## 1. Overview

The Team Leader is a scoped operational role within the KPI Integration Platform, responsible for managing one assigned team, monitoring that team's KPI performance, and handling day-to-day team-level actions within boundaries set by the Admin. The Team Leader operates entirely within the platform's existing services and permission model — no parallel system or subsystem is introduced for this role.

---

## 2. Role Scope and Responsibilities

A Team Leader:

- is assigned by an Admin,
- manages one assigned team,
- operates only within that team's scope,
- monitors team performance,
- assigns existing team members to activities,
- records reasons for missed targets,
- requests member transfers,
- handles team-level monitoring, reporting, and escalation.

The Team Leader is **not** an Admin and does not hold Admin-level authority.

---

## 3. Team Leader vs. Admin Boundaries

### The Team Leader cannot:

- create teams or divisions,
- add new users to the organization,
- directly approve their own transfer requests,
- directly move members across teams or divisions,
- create KPI definitions,
- edit KPI target, direction, or threshold configuration,
- manage data sources,
- manage organization-wide dashboard templates,
- manage the organization-wide escalation policy,
- view other teams' members, activities, or KPI performance.

### The Team Leader can:

- assign existing own-team members to activities,
- request member transfers,
- monitor own-team KPI performance,
- view individual own-team member performance,
- record reasons and root causes for missed targets,
- track optional remediation status,
- view own-team alerts,
- view own-team reports and trends,
- escalate out-of-scope issues to the Admin.

---

## 4. Initial Onboarding & Access

The Team Leader's account entry point follows the same onboarding pattern established for other platform roles:

**Admin invitation → Team Lead role pre-assigned → temporary credentials → forced password reset → MFA per organization policy → profile completion → view assigned team**

| Step | Item | Detail |
|---|---|---|
| 1 | Admin invitation | The Team Leader is invited by an Admin, with the Team Lead role pre-assigned at team-creation time. |
| 2 | Temporary credentials | Issued by the Admin invitation flow. |
| 3 | Forced password reset | Required on first login. |
| 4 | MFA | Enforced according to organization policy; the Team Leader does not define authentication policy. |
| 5 | Profile completion | Name, contact information, and designation. |
| 6 | Assigned team view | Read-only view of the assigned team, division/sector context, and existing roster. |

The team and its roster originate from Admin-managed configuration. Team formation and Team Lead assignment are Admin responsibilities and are not performed by the Team Leader.

---

## 5. Team & Member Management

### 5.1 Team Activities

**Team activities** are work items or tasks associated with KPIs already configured for the team by the Admin. Assigning a team member to an activity links that member's work to a measurable KPI outcome, which is what enables missed-target attribution.

### 5.2 Assigning Members to Activities

A Team Leader assigns existing members of their own team to activities linked to already-configured team KPIs. This operation:

- does not create a new team member,
- does not create a new team,
- does not create or redefine KPIs.

### 5.3 Member Transfer Requests

A member transfer is a request-based workflow, not a direct action:

**Team Leader submits transfer request → Admin reviews → Admin approves or rejects**

A Team Leader must never directly move a member across teams or divisions without Admin approval. Transfer requests carry a trackable status:

- `pending`
- `approved`
- `rejected`

### 5.4 Team Roster View

The Team Leader can view member profiles, current activity assignments, and transfer-request status for their own team.

---

## 6. KPI Monitoring

### 6.1 Team KPI Dashboard

The Team Leader has a KPI dashboard scoped to their assigned team only. The Team Leader consumes this dashboard; they do not define the platform-level KPI model or configure organization-wide dashboard templates.

### 6.2 Individual Member Performance

The Team Leader can view individual team-member performance against the KPI schema already configured by the Admin, including inherited properties:

- target,
- direction,
- warning threshold/band,
- critical threshold/band.

The Team Leader cannot edit these KPI definitions.

### 6.3 Status Indicators

Performance status — `on-track`, `warning`, or `critical` — is calculated automatically from configured KPI thresholds. The Team Leader does not manually determine these states.

---

## 7. Target & Performance Management

### 7.1 Missed-Target Detection

A Team Leader does not manually mark a KPI as missed. The system automatically flags a missed target when measured performance breaches the KPI's configured warning or critical logic. The Team Leader's role begins only after the system-generated flag exists.

### 7.2 Responsibility Separation

Missed-target handling is divided into three distinct responsibilities:

| Responsibility | Owner |
|---|---|
| Detect and flag the missed target | System |
| Record the reason/root cause | Team Leader |
| Notify the affected member | System |

### 7.3 Root-Cause Recording

The Team Leader records, against the system-flagged missed-target instance:

- a structured reason category,
- a free-text note (required or optional, per platform configuration).

The Team Leader does not alter the KPI threshold or the historical performance value.

### 7.4 Member Notification

Once a reason is logged, the system automatically triggers notification to the affected member. The Team Leader does not need to send this notification manually.

### 7.5 Follow-Up / Remediation (Optional)

Follow-up tracking is a lightweight, optional mechanism for keeping unresolved or repeated misses visible. Example statuses include `open` and `addressed`. This feature is not a mandatory case-management workflow.

---

## 8. Alerts, Reporting & Analytics

### 8.1 Alerts & Notifications

The Team Leader receives threshold-breach alerts scoped to their own team. The organization-wide escalation structure is inherited; the Team Leader does not define or replace it.

### 8.2 Team-Level Reports

Report frequency, recipients, and format are inherited from organization-wide templates where applicable. Report access remains scoped to the Team Leader's own team.

### 8.3 Team Analytics / Trends

The Team Leader may view their own team's performance history and trends. Cross-team comparative analytics are not available to this role.

---

## 9. Escalation & Governance

### 9.1 Escalation to Admin

The Team Leader escalates to the Admin when an issue exceeds Team Leader authority, including:

- persistent missed targets,
- unresolved member-transfer requests,
- other issues outside Team Leader authority.

### 9.2 Audit Logging

Audit logging is mandatory. At minimum, the following Team Leader actions are logged and surfaced to the Admin:

- activity assignments,
- transfer requests,
- missed-target/root-cause records.

---

## 10. End-to-End Operational Flow

```mermaid
flowchart TD
    A[Admin invitation] --> B[Temp credentials, forced reset, MFA]
    B --> C[Profile completion]
    C --> D[View assigned team]
    D --> E[Assign members to activities]
    E --> F[Team KPI monitoring]
    F --> G[Individual member performance review]
    G --> H[Missed target auto-flagged by system]
    H --> I[Team Leader logs root cause]
    I --> J[System notifies affected member]
    J --> K{Remediation needed?}
    K -->|Optional| L[Track follow-up / remediation]
    K -->|Not needed| M[Team alerts]
    L --> M
    M --> N[Team reports & analytics]
    N --> O{Issue exceeds authority?}
    O -->|Yes| P[Escalate to Admin]
    O -->|No| Q[Continue ongoing operations]
    D -.-> R[Optional: Request member transfer]
    R -.-> S[Admin approves or rejects]
    S -.-> E
```

> Member transfer requests are an available, request-driven operational capability requiring Admin approval — not a mandatory step in every onboarding or operational cycle.

---

## 11. Access Control & Visibility

| Area | Team Leader Access |
|---|---|
| KPI performance visibility | `own_team_only` |
| Cross-team member data | Not visible |
| Cross-team activities | Not visible |
| Cross-team KPI performance | Not visible |
| KPI definitions | View only; no write access |
| Data sources | No access |
| Team creation / org structure | No access |

Write access is limited to:

- activity assignment,
- transfer requests,
- missed-target reason logging.

Write access explicitly excludes KPI definitions, data sources, team creation, and organization structure.

---

## 12. Team-Leader-Scoped Data Model

Extends the entities already defined at Admin/Super Admin level; no parallel system is introduced.

### TeamActivity

| Field | Description |
|---|---|
| `id` | Unique identifier |
| `team_id` | Owning team |
| `assigned_members[]` | Members assigned to the activity |
| `linked_kpi_id` | KPI the activity contributes to |
| `status` | Activity status |

### TransferRequest

| Field | Description |
|---|---|
| `id` | Unique identifier |
| `member_id` | Member being transferred |
| `from_team_id` | Source team |
| `to_team_id` | Destination team |
| `requested_by` | Team Leader who submitted the request |
| `status` | `pending` / `approved` / `rejected` |
| `approved_by` | Admin who resolved the request |

### MissedTargetRecord

| Field | Description | Set By |
|---|---|---|
| `id` | Unique identifier | System |
| `kpi_instance_id` | The KPI instance that was missed | System |
| `member_id` | Affected member | System |
| `period` | Reporting period | System |
| `flagged_at` | Timestamp of automatic flagging | System |
| `reason_category` | Structured root-cause category | Team Leader |
| `notes` | Free-text root-cause note | Team Leader |
| `logged_by` | Team Leader who logged the reason | Team Leader |
| `member_notified_at` | Timestamp of automatic notification | System |
| `follow_up_status` | Optional remediation status | Team Leader |

---

## 13. Platform Service Reuse

The Team Leader role introduces no separate subsystem. All Team Leader functionality is delivered by invoking existing platform services within Team-Leader scope:

- **KPI Engine** — performance calculation, threshold evaluation, status computation.
- **Access Control Service** — enforcement of `own_team_only` visibility and write restrictions.
- **Notification Service** — automatic member notifications and team-level alerts.

No parallel "Team Leader Service" or equivalent backend component is introduced.

---

## 14. Ongoing Team Leader Operations

Onboarding is a one-time initial sequence. The following are continuous, ongoing responsibilities distinct from onboarding:

- activity assignment,
- KPI monitoring,
- missed-target handling (reason logging and optional remediation tracking),
- member transfer requests (as needed),
- team reports and analytics review,
- alert response,
- escalation to Admin (as needed).

Access restrictions, audit logging, and Admin approval requirements remain mandatory at all times; optional behaviors (remediation tracking, transfer requests, escalation) occur only when operationally required.
