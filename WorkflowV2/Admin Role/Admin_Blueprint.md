# Admin / Co-Admin Role — Onboarding & Configuration Specification

*KPI Integration Platform — Admin-level extension of the Super Admin onboarding blueprint.*

---

## 1. Overview

This document specifies the onboarding, configuration, and operational behavior of the **Admin (Co-Admin)** role within the KPI Integration Platform. An Admin is invited by a Super Admin to run a delegated organizational scope — a division, sector, department, or other permitted subset of the organization.

The Admin role reuses the platform's existing services — Onboarding, Data Integration, KPI Engine, Access Control, and Notification — invoked with a narrower authorization scope. No parallel technical architecture, service, or data store is introduced for this role.

---

## 2. Role Scope and Responsibilities

The Admin operates within an organizational scope assigned by the Super Admin. Scope may correspond to a division, sector, department, or team, depending on the operation being performed. Every Admin capability described in this document is bounded by that assigned scope; the Admin does not act on organization-wide structures or data outside it.

Within their scope, the Admin is responsible for:

- Managing users, teams, and team leadership.
- Configuring authorized data sources and their validation rules.
- Defining and maintaining KPIs for their team(s).
- Configuring scoped dashboards, reports, alerts, and notification recipients.
- Granting, modifying, and revoking data and KPI access within their scope.
- Delegating a constrained subset of their own authority to further Admins.

---

## 3. Admin vs. Super Admin Boundaries

The Admin role is subordinate to, and operates within limits set by, the Super Admin role.

### 3.1 The Admin cannot

- Create a new organization.
- Create new top-level organizational divisions or branches.
- Alter organization-wide password policy.
- Alter organization-wide MFA policy.
- Redefine organization-wide SSO/SAML configuration.
- Redefine organization-wide data-residency policy.
- Create a delegated Admin, team, or role with scope broader than their own.
- Grant permissions broader than their own.
- Redefine the organization-wide notification escalation structure.

### 3.2 The Admin can, within assigned scope

- Manage users and teams.
- Configure KPIs.
- Manage authorized data sources.
- Configure scoped dashboards and reports.
- Configure scoped alerts and notification recipients.
- Manage data and KPI access.
- Delegate constrained Admin permissions to sub-admins.

---

## 4. Admin Onboarding and Configuration Workflow

The Admin configuration process is organized into six phases. Each phase reuses the shared platform services and applies them at the Admin's delegated scope.

### Phase 1: Organizational Foundation

| Step | Item | Specification |
|---|---|---|
| 1 | Organization Architecture | Displayed as a **read-only**, auto-generated view owned by the Super Admin's org structure builder. Shown up front for context; not authored at the Admin level. |
| 2 | Department Details | The Admin's own department context within the existing organizational structure. |
| 3 | Divisions / Sectors | The Admin **selects from and is assigned** existing divisions/sectors. New top-level structure is not created at this level. |

### Phase 2: Admin Account Setup

| Step | Item | Specification |
|---|---|---|
| 4 | Username / Password | Temporary credentials are issued at invitation time, followed by a forced password reset and MFA in accordance with organization policy. The password itself must satisfy an enforced, organization-defined password policy. |
| 5 | Admin Profile Creation | Captures name, contact information, designation, and assigned organizational context. |
| 6 | Create Sub-Admins | An Admin may create further Admins whose scope and permissions are capped at or below the creator's own. Every such event is audit logged and remains visible to the Super Admin regardless of delegation depth. |
| 7 | Assign Group Members | Assigns members to admin groups. |

### Phase 3: Team & User Management

| Step | Item | Specification |
|---|---|---|
| 8 | Team Creation | Teams **must** be created before team-level KPI configuration, because KPI visibility and ownership depend on team structure already existing. |
| 9 | Assign Team Lead | The Team Lead is assigned **once, at team creation**, as the single source of truth for that relationship. It is not configured independently elsewhere. |
| 10 | User Creation / Invitation | Inviting a new person into the platform, with role assigned at invite time. |
| 11 | Assign Users | Assigning an **existing** user to a team, division, or sector. Usable at any time, not only during invitation. |
| 12 | Define Role Permissions (RBAC) | Formalizes the platform's permission levels — Super Admin, Admin, Team Lead, User — and applies the KPI visibility rules defined in [Section 6](#6-role-based-access-control-and-visibility). |

### Phase 4: Data Integration

| Step | Item | Specification |
|---|---|---|
| 13 | Data Source Management | Configuration of Database, File Source, API, and IoT sources authorized for the Admin's division, following the sequence defined in [Section 7](#7-data-source-management). |
| 14 | Data Source Validation | Data-quality rules (nulls, duplicates, schema checks) configured by the Admin for their sources. Catalog and governance tooling is inherited from the org-wide configuration selected by the Super Admin. |

### Phase 5: KPI & Reporting Configuration

| Step | Item | Specification |
|---|---|---|
| 15 | KPI Configuration | Formula, target, direction, warning band, critical band, and owner, scoped to the Admin's team(s). See [Section 8](#8-kpi-configuration). |
| 16 | Dashboard & Report Configuration | Recipients and dashboards are scoped to the Admin's division/team; organization-wide templates are inherited. |
| 17 | Alerts & Notifications | The Admin configures trigger conditions and recipients within scope; the escalation structure itself remains organization-wide. |

### Phase 6: Access Governance

| Step | Item | Specification |
|---|---|---|
| 18 | Assign Data & KPI Access | Grants and modifies/revokes access to a data source or KPI for a user or team, using the same permission matrix applied throughout the platform. |
| 19 | Final Security & Permission Review | An editable, click-to-jump-back summary of every configured step, reviewed as a gate before go-live. |
| 20 | Audit Logging | Activity and access logs are enabled for administrative and data-access actions. |

---

## 5. End-to-End Workflow

```mermaid
flowchart TD
    A[Organization architecture<br/>read-only review, Super-Admin-owned] --> B[Invited by Super Admin<br/>role pre-assigned]
    B --> C[Temp credentials -> forced password reset -> MFA<br/>per org policy]
    C --> D[Admin profile completion]
    D --> E[Department details]
    E --> F[Select assigned Division(s) / Sector(s)<br/>read-only structure]
    F --> G[Team creation]
    G --> G1[Assign Team Lead<br/>single source of truth]
    G1 --> G2[Performance-visibility rule applied<br/>Lead sees team, members see self only]
    G2 --> H1[User invitation<br/>role assigned at invite]
    G2 --> H2[Assign existing users<br/>to teams/divisions]
    G2 --> H3[Grant / modify / revoke<br/>data & KPI access]
    H1 --> I[Define role permissions - RBAC]
    H2 --> I
    H3 --> I
    I --> J[Data source setup<br/>within authorized scope]
    J --> J1[Credentials + connection test per source]
    J --> J2[Field mapping: source field -> KPI variable]
    J --> J3[Refresh frequency per source]
    J --> J4[Data quality rules<br/>+ inherited governance tier]
    J1 --> K[KPI configuration<br/>team-level]
    J2 --> K
    J3 --> K
    J4 --> K
    K --> K1[Formula, target, direction]
    K --> K2[Warning band, critical band, owner]
    K1 --> L[Dashboard & report configuration<br/>scoped, inherits org templates]
    K2 --> L
    L --> M[Alert & notification configuration<br/>scoped, plugs into org escalation policy]
    M --> N[Create additional Admins<br/>optional, scope/permissions capped, audit logged]
    N --> O[Final security & permission review<br/>editable summary]
    O --> P[Audit logging enabled]
    P --> Q[Go live: Admin dashboard]
    Q --> R[Ongoing: Add user<br/>quick action from Team screen]
```

---

## 6. Role-Based Access Control and Visibility

### 6.1 Role Hierarchy

| Role | Scope |
|---|---|
| Super Admin | Entire organization; owns org structure and org-wide security/escalation policy. |
| Admin / Co-Admin | Delegated division/sector/department; operates through the platform-wide permission framework within that scope. |
| Team Lead | Assigned team; view rights over that team's performance. |
| User / Team Member | Own account; view rights over own performance. |

### 6.2 KPI Visibility Rules

| Role | Visibility |
|---|---|
| Team Lead | May view KPI performance for their own team. |
| Team Member / User | May view their own performance only, by default. |
| Cross-Team | Disabled by default; enabled only through appropriately authorized Admin or Super Admin permissions. |

These rules are enforced as permission-matrix entries, not as UI conventions.

### 6.3 Permission Matrix

Permissions are represented through a single, shared model used across the platform, expressed as explicit actions:

- **View**
- **Edit**
- **Grant**
- **Modify**
- **Revoke**

Data-source and KPI access is governed exclusively through this permission model. The Admin role does not introduce a separate or disconnected permission mechanism.

### 6.4 User Invitation vs. User Assignment

| Action | Definition |
|---|---|
| User Creation / Invitation | Inviting a new person into the platform and assigning their role at invite time. |
| Assign Existing User | Assigning an already-existing user to a team, division, or sector. Usable at any time. |

### 6.5 Assign Data & KPI Access

Access management supports two distinct operations against the shared permission matrix:

- **Grant** access to a data source or KPI, for a user or team.
- **Modify or revoke** existing access.

The Admin may perform both operations only within their authorized scope.

### 6.6 Sub-Admin Delegation

An Admin may create or invite further Admins within their delegated authority, subject to:

- `sub-admin.scope ⊆ creator.scope`
- `sub-admin.permissions ⊆ creator.permissions`

In plain terms: an Admin cannot delegate a broader organizational scope or a broader permission set than they themselves hold. Every Admin-creates-Admin event is audit logged and remains visible to the Super Admin regardless of delegation depth.

---

## 7. Data Source Management

The Admin manages only data sources authorized for their organizational scope, across the following categories:

- Database
- File Source
- API
- IoT Sources

Each source follows the same setup sequence used at the platform level:

1. **Source configuration** — select source type and target scope.
2. **Encrypted credential capture** — credentials are captured and stored securely; plaintext secrets are never exposed or persisted.
3. **Mandatory connection test** — a source must pass a "Test Connection" check before it becomes operational for KPI ingestion.
4. **Field mapping** — mapping of source fields to KPI variables (source field → KPI variable).
5. **Refresh-frequency configuration** — set independently **per data source**; there is no single organization-wide refresh interval.
6. **Data-quality validation** — Admin-configurable rules including null checks, duplicate detection, and schema checks.

### 7.1 Validation vs. Governance

Data quality/validation and data catalog/governance are distinct concerns:

| Concern | Owner | Scope |
|---|---|---|
| Data quality / validation (nulls, duplicates, schema checks) | Admin | Configured per authorized source. |
| Data catalog / governance tooling | Super Admin | Selected once, organization-wide; inherited by the Admin. |

The Admin does not select or alter the organization's governance/cataloging tier.

---

## 8. KPI Configuration

Every KPI configured within the Admin's team(s) must define:

| Field | Description |
|---|---|
| Formula | The calculation defining the KPI value. |
| Target | The target value for the KPI. |
| Direction | Whether higher or lower values are better for this KPI. |
| Warning band | The threshold at which a KPI is flagged for attention. |
| Critical band | The threshold at which a KPI is flagged as critical. |
| Owner | The individual accountable for the KPI at team level. |

KPI configuration is scoped to the Admin's permitted team(s)/division and follows the same schema used at the Super Admin level.

---

## 9. Dashboard, Reporting, Alerts, and Notifications

### 9.1 Dashboards and Reports

- Organization-wide report and dashboard templates are inherited from the Super Admin configuration.
- Recipients and dashboards are configured by the Admin within their own division/team scope.

### 9.2 Alerts and Notifications

| Configured by | Responsibility |
|---|---|
| Admin | Trigger conditions and recipients within their scope. |
| Super Admin | The organization-wide notification escalation structure. |

The Admin plugs scoped notification rules into the existing organization-level escalation framework; the escalation structure itself is not redefined at the Admin level.

---

## 10. Security and Permission Governance

Access control is applied **incrementally**, as each entity — Admin, user, data source, KPI — is created or configured throughout the workflow. Security is a continuous property of the configuration process, not a single final step.

A **Final Security & Permission Review** is additionally required before go-live. It presents an editable summary of every configured step, with the ability to jump back to and correct any section, functioning as a validation and governance checkpoint immediately prior to go-live.

---

## 11. Audit Logging

Audit logging is a mandatory system requirement. At minimum, the following are logged:

- Admin-created-Admin events, regardless of delegation depth.
- Permission changes.
- Data-access changes.
- Other relevant administrative actions.

Audit information remains accessible to the Super Admin, consistent with the wider platform architecture.

---

## 12. Admin-Scoped Data Model

The Admin role extends the platform's existing entities; no parallel data model is introduced.

| Entity | Admin-Scoped Additions |
|---|---|
| **User** | `invited_by` (Admin or Super Admin); `scope` (division/sector IDs). |
| **Team** | Belongs to a Division/Sector; has exactly one Team Lead (User); has member Users. |
| **Role** | Admin-assignable roles, including further Admin roles, are constrained to `scope ⊆ creator.scope` and `permissions ⊆ creator.permissions`. |
| **Permission** | Team performance visibility expressed as a scoped `view` right on the KPI module: `own_team_only` vs. `own_data_only`. |
| **DataSource** | Structure unchanged; each instance carries a `scope` limiting which Admin can view/manage it. |
| **AuditLog** | Records every admin-creates-admin event and every data/permission-access change, surfaced to the Super Admin regardless of delegation depth. |

---

## 13. Platform Service Reuse

The Admin role introduces no parallel technical architecture. It reuses the following existing platform services, invoked with a narrower authorization scope:

- Onboarding Service
- Data Integration Service
- KPI Engine
- Access Control Service
- Notification Service

No separate "Admin Service" or Admin-specific backend exists.

---

## 14. Ongoing Admin Operations

Certain Admin capabilities remain available after initial onboarding and are not limited to first-time configuration, including:

- Adding sub-admins, subject to scope and permission containment and audit logging.
- Adding users directly from the Team screen as an ongoing quick action.
- Assigning existing users to teams/divisions at any time.
- Granting, modifying, and revoking data and KPI access at any time.

Initial onboarding establishes the Admin's account, teams, data sources, KPIs, and access configuration; the capabilities above continue to operate as standing management functions after go-live.
