# Admin (Co-Admin) Role Workflow — KPI Integration Platform

**Source of truth:** `Admin.md` (uploaded specification).
**Scope of this document:** Admin/Co-Admin role only. Other roles (SuperAdmin, TeamLeader, User) appear only where the Admin directly interacts with them.

> ⚠️ **Note on scope fidelity:** Everything below is derived directly from `Admin.md`. Where the requested template (e.g. a formal "Transfer Request" state machine with `pending/approved/rejected` states) is **not present in the source document**, this is explicitly flagged rather than fabricated. See the "Requirements Requiring Clarification" table at the end — item #1 covers this.

---

## 1. Admin Scope Model

```text
SuperAdmin (entire organization; owns org structure + org-wide security/escalation policy)
     ↓ delegates
Admin Scope  ⊆  SuperAdmin Scope
     ↓ operates within
Division / Sector / Department  (read-only structure, selected/confirmed — not created)
     ↓
Teams  (created by Admin within scope)
     ↓
TeamLeader  (assigned once, at team creation — single source of truth)
     ↓
Users  (invited or assigned by Admin)

SubAdmin Scope        ⊆  Admin Scope           (Admin.md §6.6)
SubAdmin Permissions  ⊆  Admin Permissions     (Admin.md §6.6)
```

**Hard boundary (Admin.md §3.1) — the Admin can never:**
Create a new organization · create new top-level divisions/branches · alter org-wide password policy · alter org-wide MFA policy · redefine org-wide SSO/SAML · redefine org-wide data-residency policy · create a sub-admin/team/role broader than its own scope · grant permissions broader than its own · redefine the org-wide notification escalation structure.

**What belongs to the Admin (Admin.md §3.2):**
Users & teams · KPI configuration · authorized data sources · scoped dashboards/reports · scoped alerts/recipients · data & KPI access grants · constrained sub-admin delegation.

---

## 2. Master Admin Mermaid Diagram

```mermaid id="7r1p0r"
flowchart TD

classDef admin fill:#E3F2FD,stroke:#1565C0,stroke-width:2px;
classDef system fill:#E8F5E9,stroke:#2E7D32,stroke-width:2px;
classDef decision fill:#FFF3E0,stroke:#EF6C00,stroke-width:2px;
classDef database fill:#F3E5F5,stroke:#6A1B9A,stroke-width:2px;
classDef error fill:#FFEBEE,stroke:#C62828,stroke-width:2px;
classDef external fill:#ECEFF1,stroke:#455A64,stroke-width:2px;

subgraph AUTH["AUTHENTICATION"]
  A1[SuperAdmin invites Admin<br/>role pre-assigned]:::external --> A2[Temporary credentials issued]:::system
  A2 --> A3[Admin: First login]:::admin
  A3 --> A4{Credentials valid?}:::decision
  A4 -- NO --> A5[Reject login / show error]:::error --> A3
  A4 -- YES --> A6[Forced password reset<br/>org password policy]:::admin
  A6 --> A7[MFA challenge<br/>per org policy]:::admin
  A7 --> A8[System creates Admin session]:::system
  A8 --> A9[(State: Invited → Active)]:::database
end

subgraph ONB["ADMIN ONBOARDING"]
  A9 --> B1[Admin completes profile<br/>name, contact, designation]:::admin
  B1 --> B2[System validates profile fields]:::system
  B2 --> B3[(Save Admin profile)]:::database
  B3 --> B4[Create AuditLog: admin_activated]:::database
end

subgraph SCOPE["ORGANIZATIONAL SCOPE"]
  B4 --> C1[View Organization Structure<br/>read-only, SuperAdmin-owned]:::external
  C1 --> C2[Admin: Select / confirm assigned<br/>Division / Sector / Department]:::admin
  C2 --> C3[System validates assignment<br/>against SuperAdmin delegation]:::system
  C3 --> C4[(Persist Admin scope)]:::database
  C4 --> C5[Admin Workspace ready]:::system
end

subgraph TEAM["TEAM MANAGEMENT"]
  C5 --> D1[Admin: Create Team]:::admin
  D1 --> D2[Enter Team Details]:::admin
  D2 --> D3[System validates Team]:::system
  D3 --> D4{Team details valid?}:::decision
  D4 -- NO --> D5[Show error]:::error --> D2
  D4 -- YES --> D6[(Save Team)]:::database
  D6 --> D7[Admin: Assign TeamLeader<br/>single source of truth, set at creation]:::admin
  D7 --> D8[System validates TeamLeader assignment]:::system
  D8 --> D9[(Save TeamLeader relationship)]:::database
  D9 --> D10[TeamLeader gains access to team]:::system
  D10 --> D11[Create AuditLog: team_created]:::database
end

subgraph USERMGMT["USER MANAGEMENT"]
  D11 --> E1{Invite new or assign existing?}:::decision
  E1 -- New --> E2[Admin: Invite User]:::admin
  E2 --> E3[Assign Role at invite time]:::admin
  E3 --> E4[Enter required user details]:::admin
  E4 --> E5[System validates invitation]:::system
  E5 --> E6{Valid?}:::decision
  E6 -- NO --> E7[Show error]:::error --> E4
  E6 -- YES --> E8[(Create User)]:::database
  E8 --> E9[Send Invitation]:::system
  E9 --> E10[Create AuditLog: user_invited]:::database

  E1 -- Existing --> E11[Admin: Select existing User]:::admin
  E11 --> E12[Assign to Team / Division / Sector]:::admin
  E12 --> E13[System validates scope containment]:::system
  E13 --> E14{Within Admin scope?}:::decision
  E14 -- NO --> E15[Reject assignment]:::error --> E11
  E14 -- YES --> E16[(Save assignment / Update user scope)]:::database
  E16 --> E17[Create AuditLog: user_assigned]:::database
end

subgraph RBAC["RBAC / PERMISSIONS"]
  E10 --> F1[Admin: Open Access Management]:::admin
  E17 --> F1
  F1 --> F2[Select User / Team]:::admin
  F2 --> F3[Select Resource: Data Source or KPI]:::admin
  F3 --> F4[Select Action: View / Edit / Grant / Modify / Revoke]:::admin
  F4 --> F5[System validates against Admin's own scope + permissions]:::system
  F5 --> F6{Within Admin authority?<br/>request ⊆ Admin.scope AND<br/>request ⊆ Admin.permissions}:::decision
  F6 -- NO --> F7[Reject action]:::error --> F1
  F6 -- YES --> F8[(Persist permission change)]:::database
  F8 --> F9[Create AuditLog: permission_changed]:::database
end

subgraph DATASRC["DATA SOURCES"]
  F9 --> G1[Admin: Select Data Source type<br/>Database / File / API / IoT]:::admin
  G1 --> G2[Configure source + target scope]:::admin
  G2 --> G3[Capture encrypted credentials<br/>plaintext never persisted]:::system
  G3 --> G4[Mandatory: Test Connection]:::system
  G4 --> G5{Connection successful?}:::decision
  G5 -- NO --> G6[Display error]:::error --> G2
  G5 -- YES --> G7[Field mapping:<br/>source field → KPI variable]:::admin
  G7 --> G8[Set refresh frequency<br/>per-source, independent]:::admin
  G8 --> G9[Configure data-quality rules]:::admin
end

subgraph DATAVAL["DATA VALIDATION"]
  G9 --> H1[Rules: Null check /<br/>Duplicate detection / Schema check]:::admin
  H1 --> H2[(Activate Data Source)]:::database
  H2 --> H3[Create AuditLog: datasource_configured]:::database
  H3 --> H4[Incoming data → Validation Engine]:::system
  H4 --> H5{Data valid?}:::decision
  H5 -- NO --> H6[Flag / reject record<br/>Quality error record]:::error
  H5 -- YES --> H7[(Store valid data)]:::database
  H7 --> H8[Available to KPI Engine]:::system
end

subgraph KPI["KPI CONFIGURATION"]
  H8 --> I1[Admin: Select Team]:::admin
  I1 --> I2[Create / Configure KPI]:::admin
  I2 --> I3[Enter formula, target, direction]:::admin
  I3 --> I4[Set warning band, critical band, owner]:::admin
  I4 --> I5[System validates KPI configuration]:::system
  I5 --> I6{KPI valid?}:::decision
  I6 -- NO --> I7[Display validation error]:::error --> I3
  I6 -- YES --> I8[(Save KPI)]:::database
  I8 --> I9[Assign KPI to Team]:::system
  I9 --> I10[Create AuditLog: kpi_configured]:::database
end

subgraph DASH["DASHBOARDS / REPORTS"]
  I10 --> J1[Org-wide templates<br/>inherited from SuperAdmin]:::external
  J1 --> J2[Admin: Configure scoped Dashboard]:::admin
  J2 --> J3[Select KPIs / Metrics + Visibility]:::admin
  J3 --> J4[Configure Team/Division Reports<br/>recipients + format]:::admin
  J4 --> J5[System validates configuration]:::system
  J5 --> J6[(Save configuration)]:::database
end

subgraph ALERTS["ALERTS / NOTIFICATIONS"]
  J6 --> K1[Existing org escalation structure<br/>owned by SuperAdmin]:::external
  K1 --> K2[Admin: Configure alert trigger<br/>KPI breach conditions]:::admin
  K2 --> K3[Select severity + recipients<br/>within scope]:::admin
  K3 --> K4[System validates within Admin scope]:::system
  K4 --> K5{Within scope?}:::decision
  K5 -- NO --> K6[Reject configuration]:::error --> K2
  K5 -- YES --> K7[(Save alert configuration)]:::database
  K7 --> K8[KPI threshold breach → Notification Service<br/>→ configured recipient → Alert delivered]:::system
end

subgraph TRANSFER["TRANSFER APPROVAL"]
  K8 --> L0["⚠ Not defined in Admin.md —<br/>no transfer-request entity or state<br/>machine specified. See Clarification #1."]:::error
end

subgraph SUBADMIN["SUBADMIN DELEGATION"]
  L0 --> M1[Admin: Create / Invite SubAdmin]:::admin
  M1 --> M2[Define SubAdmin scope]:::admin
  M2 --> M3[Define SubAdmin permissions]:::admin
  M3 --> M4{"SubAdmin.scope ⊆ Admin.scope AND<br/>SubAdmin.permissions ⊆ Admin.permissions ?"}:::decision
  M4 -- NO --> M5[Reject delegation]:::error --> M2
  M4 -- YES --> M6[(Create SubAdmin)]:::database
  M6 --> M7[Create AuditLog: subadmin_created]:::database
  M7 --> M8[Visible to SuperAdmin<br/>regardless of delegation depth]:::external
end

subgraph FINALSEC["FINAL SECURITY REVIEW"]
  M8 --> N1[Admin Configuration complete]:::admin
  N1 --> N2[Final Security & Permission Review<br/>editable, click-to-jump-back summary]:::system
  N2 --> N3[Review: Users, Teams, Roles,<br/>Permissions, Data Sources, KPIs,<br/>Dashboards, Alerts]:::admin
  N3 --> N4{Security review passed?}:::decision
  N4 -- NO --> N5[Jump back to incorrect step<br/>Edit → Revalidate]:::error --> N1
  N4 -- YES --> N6[Confirm]:::admin
  N6 --> N7[(State: Configuration → Live)]:::database
end

subgraph ADMINDASH["ADMIN DASHBOARD"]
  N7 --> O1[Go live: Admin Dashboard]:::system
  O1 --> O2[View: Team KPIs, Performance,<br/>Alerts, Reports, Data Source Health,<br/>User/Team status]:::admin
end

subgraph ONGOING["ONGOING OPERATIONS"]
  O2 --> P1[Monitor performance]:::admin
  P1 --> P2{Issue / change required?}:::decision
  P2 -- NO --> P1
  P2 -- YES --> P3[Identify required action:<br/>add user / assign user / modify KPI /<br/>maintain data source / grant-revoke permission /<br/>add sub-admin]:::admin
  P3 --> P4[System validates change]:::system
  P4 --> P5[(Persist change)]:::database
  P5 --> P6[Create AuditLog entry]:::database
  P6 --> P1
end

subgraph STORAGE["DATA STORAGE"]
  DB1[(User)]:::database
  DB2[(Team)]:::database
  DB3[(Role)]:::database
  DB4[(Permission)]:::database
  DB5[(DataSource)]:::database
  DB6[(KPI - Admin Extension)]:::database
  DB7[(AuditLog)]:::database
end

subgraph SECAUDIT["SECURITY / AUDIT — cross-cutting"]
  S1[Every Admin action]:::admin --> S2[Authentication]:::system
  S2 --> S3[RBAC check]:::system
  S3 --> S4[Scope check]:::system
  S4 --> S5[Business validation]:::system
  S5 --> S6[Perform action]:::system
  S6 --> S7[(Persist change)]:::database
  S7 --> S8[(Audit Log)]:::database
end
```

---

## 3. State Transitions

| Entity | Transition | Actor | Trigger | Validation | Persistence | Notification | Audit Event | Source Status |
|---|---|---|---|---|---|---|---|---|
| Admin | `Invited → Active` | Admin | First login + forced reset + MFA | Credential/MFA check | Admin profile saved | — | `admin_activated` | **ARCHITECTURAL INFERENCE** — sequence is stated (§4 Phase 2), the literal state label is not |
| Team | `Draft → Created` | Admin | Save Team | Field validation | Team saved | — | `team_created` | Supported (§4 Phase 3) |
| TeamLeader Assignment | `Unassigned → Assigned` | Admin | Assign at team creation | Single-assignment rule | TeamLeader relationship saved | TeamLeader notified (**inference** — not explicit) | `team_created` | Supported: "assigned once, at team creation" (§4 Step 9) |
| User | `Invited → Active` | User (accepts) / System | Invitation accepted | — | User record updated | Invitation email | `user_invited` | **ARCHITECTURAL INFERENCE** — invite flow is described, acceptance state not detailed |
| DataSource | `Configured → Testing → Active / Failed` | Admin / System | Test Connection | Connection test result | DataSource persisted | — | `datasource_configured` | Supported: "must pass Test Connection... before operational" (§7) |
| Permission | `Requested → Granted / Rejected` | Admin | Access Management action | Scope containment check | Permission persisted | — | `permission_changed` | Supported (§6.3, §6.5) |
| SubAdmin | `Proposed → Created / Rejected` | Admin | Delegation submitted | `scope ⊆` and `permissions ⊆` checks | SubAdmin created | SuperAdmin visibility | `subadmin_created` | Supported (§6.6) |
| Configuration | `Draft → Reviewed → Confirmed → Live` | Admin | Final Security Review passed | Full-summary revalidation | Configuration marked live | — | `go_live` | **ARCHITECTURAL INFERENCE** — review-then-go-live sequence is stated (§10), formal state labels are not |

---

## 4. Stage-by-Stage Explanation

### Stage 1 — Admin Invitation & Authentication
- **Admin action:** Admin performs first login using temporary credentials issued at SuperAdmin invitation.
- **System processing:** System validates credentials, enforces forced password reset against the org password policy, and enforces MFA per org policy.
- **Validation:** Credential validity, password policy compliance, MFA success.
- **Result/state:** Admin → Active session established.
- **Persistence:** Admin session created; credential reset recorded.
- **Notification/Audit:** `admin_activated` audit event.

### Stage 2 — Admin Scope Initialization
- **Admin action:** Admin completes profile (name, contact, designation) and reviews the read-only Organization Architecture; selects/confirms the assigned Division/Sector/Department.
- **System processing:** System validates the selection against the scope actually delegated by the SuperAdmin (Admin cannot self-assign a broader scope).
- **Validation:** Scope containment (`Admin scope ⊆ SuperAdmin scope`).
- **Result/state:** Admin Workspace becomes available.
- **Persistence:** Admin profile and scope saved.
- **Notification/Audit:** Profile-save audit entry.

### Stage 3 — Team & TeamLeader Management
- **Admin action:** Admin creates a Team (must precede team-level KPI configuration) and assigns exactly one TeamLeader **at creation time** — the spec treats this as the single source of truth, not configurable elsewhere.
- **System processing:** Validates team details; persists the TeamLeader relationship.
- **Validation:** Required-field validation on team details.
- **Result/state:** Team → Created; TeamLeader → Assigned.
- **Persistence:** Team and TeamLeader relationship saved.
- **Notification/Audit:** `team_created` audit entry. (Full TeamLeader workflow is out of scope — this stage stops at successful assignment, per instructions.)

### Stage 4 — User Management
Two distinct operations, per Admin.md §6.4:
- **A. Invite New User:** Admin invites a new person and assigns their role at invite time → system validates → creates User → sends invitation → persists → audit.
- **B. Assign Existing User:** Admin selects an existing user and assigns them to a team/division/sector, usable at any time (not only during invitation) → system validates scope containment → persists assignment → audit.
- These are kept as separate operations per the spec's explicit distinction and are not to be merged into one node.

### Stage 5 — RBAC & Permission Management
- **Admin action:** Admin opens Access Management, selects a User/Team, a resource (Data Source or KPI), and an action (View/Edit/Grant/Modify/Revoke).
- **System processing:** Validates the requested action against the Admin's own scope and permission set.
- **Decision:** `Within Admin authority?` — Admin cannot grant permissions broader than its own (§3.1, §6.3).
- **Result/state:** Permission granted/modified/revoked, or rejected.
- **Persistence:** Permission record persisted.
- **Notification/Audit:** `permission_changed` audit entry.

### Stage 6 — Data Source Configuration
- **Admin action:** Admin selects a source type (Database, File Source, API, IoT — the only categories named in the spec), configures it, and supplies credentials.
- **System processing:** Credentials are encrypted and stored (never exposed in plaintext); a **mandatory Test Connection** must pass before the source is usable for KPI ingestion.
- **Decision:** `Connection successful?` — failure returns the Admin to configuration; success proceeds to field mapping, per-source refresh frequency, and data-quality rules (null checks, duplicate detection, schema checks).
- **Governance boundary:** The Admin configures **data quality**, not the org-wide data **catalog/governance tier** — that remains a SuperAdmin-owned, once-selected, inherited setting (§7.1).
- **Persistence/Audit:** `datasource_configured` audit entry.

### Stage 7 — KPI Configuration
- **Admin action:** Admin selects a Team, then defines Formula, Target, Direction, Warning band, Critical band, and Owner.
- **System processing:** Validates the configuration against the shared KPI schema (same schema used at SuperAdmin level).
- **Decision:** `KPI valid?` — invalid configurations return an editable error state.
- **Result/state:** KPI → Configured, assigned to the selected Team.
- **Persistence/Audit:** `kpi_configured` audit entry. KPI governance beyond the Admin's own scope is out of bounds.

### Stage 8 — Dashboard, Reports & Alerts
- **Dashboards/Reports:** Org-wide templates are inherited; the Admin configures scoped dashboards, KPI/metric selection, visibility, recipients, and report format within their division/team.
- **Alerts:** The Admin defines trigger conditions (KPI breach), severity, and recipients within scope, and plugs into the **existing** organization-wide escalation structure — the Admin does not redefine that structure (§9.2).
- **Operational path:** KPI threshold breach → Notification Service → configured recipient → alert delivered.

### Stage 9 — Transfer Request Approval
`Admin.md` does not define a transfer-request entity, submission mechanism, or `pending/approved/rejected` state machine. The only related, spec-supported capability is **Assign Existing User** (§6.4), which lets an Admin move an existing user to a different team/division/sector directly, without an intervening approval workflow. No approval-gate behavior for TeamLeader-submitted requests is described anywhere in the source. This is flagged rather than invented — see Clarification table, item #1.

### Stage 10 — SubAdmin Delegation
- **Admin action:** Admin creates/invites a SubAdmin and defines their scope and permissions.
- **System processing:** Enforces the two containment rules explicitly stated in §6.6: `sub-admin.scope ⊆ creator.scope` and `sub-admin.permissions ⊆ creator.permissions`.
- **Decision:** `Delegation valid?` — violations are rejected.
- **Result/state:** SubAdmin created; this is delegation of existing authority, not creation of a new organization.
- **Persistence/Audit:** `subadmin_created` audit entry, remaining visible to the SuperAdmin regardless of delegation depth.

### Stage 11 — Final Security Review
- Security is applied **incrementally** throughout configuration (every entity creation/edit passes through auth, RBAC, and scope checks), **and** a distinct **Final Security & Permission Review** gate is required before go-live: an editable, click-to-jump-back summary covering Users, Teams, Roles, Permissions, Data Sources, KPIs, Dashboards, and Alerts (§10).
- **Decision:** `Security review passed?` — failures route back to the specific incorrect step for correction and revalidation.

### Stage 12 — Admin Dashboard & Go-Live
- On confirmation, configuration moves to Live and the Admin lands on the Admin Dashboard, viewing Team KPIs, Performance, Alerts, Reports, Data Source Health, and User/Team status (§ "Ongoing" listing + end-to-end diagram §5).

### Stage 13 — Ongoing Admin Operations
Per Admin.md §14, these remain available as standing functions after go-live (the workflow is a loop, not a terminal state):
- Adding sub-admins (scope/permission containment + audit logging).
- Adding users directly from the Team screen (quick action).
- Assigning existing users to teams/divisions at any time.
- Granting, modifying, and revoking data and KPI access at any time.
- (By extension of the reused platform services) maintaining data sources, KPIs, dashboards, and alerts.

Each loop iteration follows: Monitor → Identify required action → Validate → Persist → Audit → Continue monitoring.

---

## 5. Requirements Requiring Clarification

| # | Issue | Source Evidence | Impact | Recommendation |
|---|---|---|---|---|
| 1 | **Transfer Request approval workflow** (TeamLeader submits, Admin approves/rejects, `pending/approved/rejected` states) is not defined anywhere in `Admin.md`. | No section, table, or diagram node in the source references "transfer request" in any form. | The requested Stage 9 / Section 14 workflow cannot be modeled from the source without fabricating an entity, state machine, and approval UX that don't exist in the spec. | Confirm with the spec owner whether this is a real platform feature (perhaps modeled implicitly through "Assign Existing User," §6.4) or a future/planned capability that needs its own specification before it can be diagrammed. |
| 2 | **Hierarchy ordering of Division / Sector / Department** is inconsistent. | §2 and §4 Phase 1 use "division, sector, department" interchangeably without defining nesting order or which is superordinate. | Section 5's requested `Division/Sector/Department → Teams` hierarchy in this document is a best-effort ordering, not a confirmed structural fact. | Clarify the canonical org-structure hierarchy (which of division/sector/department nests inside which) with the SuperAdmin/org-structure documentation. |
| 3 | **"Assign Group Members" (Phase 2, Step 7)** is named but not specified — what "admin groups" are, how they differ from Teams, and what permissions/visibility they carry is undefined. | §4 Phase 2, Step 7: "Assigns members to admin groups" — no further detail anywhere in the document. | Cannot be modeled beyond a single opaque node; risk of conflating with Team membership. | Request a definition of "admin groups" and their relationship (if any) to Teams and RBAC. |
| 4 | **Rejection/notification behavior on out-of-scope RBAC or delegation attempts** is implied but not explicit. | §3.1 states what the Admin "cannot" do and §6.6 states the containment inequalities, but no failure-path UX (error message, notification, retry) is specified. | The "Reject action" / "Reject delegation" branches in the diagram are reasonable inferences from the containment rules, not literal spec text. | Confirm the intended failure UX (silent block vs. explicit error vs. notification to SuperAdmin) for out-of-scope attempts. |
| 5 | **State-transition labels** (`Invited → Active` for Admin/User, `Draft → Validated → Confirmed → Live` for configuration, `Configured → Testing → Active/Failed` for DataSource) are not given as literal named states in the source. | §4 describes sequences (temp credentials → reset → MFA → profile) and §10 describes an incremental-then-final-review security model, but no formal state-machine vocabulary is used. | Diagram state labels in this document are **architectural inferences** built from the described sequences, marked accordingly. | Confirm whether the platform actually models these as named entity states in its data layer, or whether this is purely sequential UX with no persisted "state" field. |
| 6 | **Notification recipients/content on TeamLeader assignment and user invitation acceptance** are not detailed. | §4 Phase 3 describes the assignment/invitation actions but not resulting notifications. | Notification nodes for these events in the diagram are inferred, not sourced. | Confirm whether TeamLeader assignment and invitation triggers automated notifications, and to whom. |
| 7 | **Dependency on SuperAdmin-owned org structure**: the Admin's entire Team/User/DataSource scope is only as correct as the SuperAdmin's upstream delegation. | §3, §4 Phase 1: org structure is "read-only" and "not authored at the Admin level." | If SuperAdmin scope data is stale or misconfigured, downstream Admin actions inherit that error with no correction path described for the Admin. | Confirm whether the Admin has any escalation/request mechanism back to the SuperAdmin for scope corrections. |
| 8 | **Dependency on TeamLeader behavior** for KPI ownership and visibility is assumed but the TeamLeader's own actions (e.g., accepting the assignment) are out of scope of this document by design (per the task instructions) and undocumented in `Admin.md` itself. | §6.2 defines TeamLeader visibility rights but not an acceptance/onboarding flow for the TeamLeader role. | Cannot confirm whether TeamLeader assignment is instantaneous/binding or requires TeamLeader acceptance. | Clarify with the TeamLeader-role specification (if one exists separately) whether assignment requires TeamLeader-side confirmation. |

---

**Entities referenced (from Admin.md §12, no inventions beyond this list):** User, Team, Role, Permission, DataSource, AuditLog, and the KPI module referenced throughout §8 (not separately tabled in §12 but explicitly specified in §8).
