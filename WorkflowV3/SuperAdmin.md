# KPI Integration Platform — Super Admin System Specification

## 1. Overview

The platform provides industry-aware organization setup, flexible KPI selection, multi-source data integration, and phased AI autonomy — extending into a full Decision Support System (DSS) for organizations that enable it.

This document defines the confirmed Super Admin onboarding flow and the supporting system blueprint: architecture, data model, module responsibilities, security and compliance requirements, and DSS integration. It is intended as a reference for developers, UI/UX designers, system architects, and project supervisors.

---

## 2. Super Admin Onboarding Flow

### 2.1 Flow Diagram

```mermaid
flowchart TD
    A[Temp credentials issued] --> B[First login]
    B --> C[Forced password reset]
    C --> D["MFA enrollment (optional/required by policy)"]
    D --> E["Organization profile form (incl. industry)"]
    E --> F["Org structure builder (visual: departments/branches)"]
    F --> G["KPI selection"]
    G --> H["KPI targets & thresholds (warning / critical bands)"]
    H --> I["Monitoring areas (auto-suggested by industry, editable)"]
    I --> J["Data source selection"]
    J --> K["Credentials + connection test per source"]
    K --> L["Field mapping (source fields to KPI variables)"]
    L --> M["Refresh frequency per source"]
    M --> N["Data quality rules + optional governance tier"]
    N --> O["Access model (permission matrix by role/module)"]
    O --> P["Notification rules + escalation policy"]
    P --> Q["AI configuration + autonomy guardrails"]
    Q --> R["Reporting: frequency, recipients, format"]
    R --> S["Data masking rules"]
    S --> T["Review & confirm (editable summary)"]
    T --> U["Invite co-admins (with roles)"]
    U --> V["Live dashboard"]
```

### 2.2 General Onboarding Requirements

> **Confirmed Behavior:** These requirements apply across the entire wizard, in addition to the per-step behavior defined in Section 2.3.

**Wizard navigation & persistence**

- Every step supports edit-in-place from the final review screen (Step 18).
- Onboarding progress is auto-saved at each step, allowing the Super Admin to pause and resume the wizard at any point.
- Back/forward navigation between steps is available throughout the wizard.

**Step validation**

- Each step defines explicit validation rules and inline error states (for example: a failed connection test, or a blank required field).
- Validation and error-feedback behavior is defined for every step as part of the specification, not left to be decided during development.

### 2.3 Step-by-Step Specification

1. **Temp credentials → first login → forced password reset.** No profile access is granted until the password is changed. This is standard security practice and is independent of any login-attempt count.
2. **MFA enrollment.** Optional at minimum; enforced by policy where required, given the sensitivity of KPI and financial data.
3. **Organization profile form.** Captures company name, org type, industry (primary plus additional industries — not restricted to one), org size, countries of operation, primary currency, and timezone. For organizations operating in multiple countries, this step also captures data residency requirements and applicable regulatory frameworks (e.g., GDPR, HIPAA), which govern downstream data storage and masking rules (Section 3.4). If the organization is multi-country, per-branch overrides for currency and timezone are available later rather than forcing a single global value.
4. **Org structure builder.** A visual builder for departments, branches, and roles. This structure feeds directly into the access model configured in Step 13, so it is established before permissions are configured.
5. **KPI selection.** A default KPI library (e.g., revenue, cost reduction, CSAT) plus custom KPI creation, with multi-select support.
6. **KPI targets & thresholds.** For each selected KPI: target value, direction (higher-is-better vs. lower-is-better), warning threshold, and critical threshold. This defines what constitutes a "critical KPI breach" for the notification rules in Step 14.
7. **Monitoring areas.** Auto-populated from an industry-to-area mapping table. Where an organization has selected multiple industries, the suggested areas are merged as a de-duplicated union, and the admin may adjust the result.
8. **Data source selection.** Source categories: ERP/CRM/HRM/POS, databases, and external/IoT/streaming sources.
9. **Credentials & connection test.** For each selected source: capture of authentication details (API key, OAuth, or database connection string, encrypted at rest), followed by a required "Test Connection" action before the admin may proceed.
10. **Field mapping.** Maps raw source fields to the KPI variables defined in Step 6 (for example, `orders.total_amount` → Revenue KPI). Without this mapping, KPI values cannot be computed.
11. **Refresh frequency per source.** Configurable independently per connected source: real-time, 5 minutes, 15 minutes, hourly, daily, weekly, or custom.
12. **Data quality rules + governance tier.** Two distinct concerns are configured here: (a) core data quality rules — null checks, duplicate detection, and type-mismatch validation — implemented directly by the platform; and (b) an optional data catalog/governance add-on (open-source or paid tier, e.g., OpenMetadata or Atlan), offered separately and not required to complete onboarding.
13. **Access model.** Org-wide, department-based, branch-based, role-based, or custom access, expressed as a permission matrix (view/edit/export/approve) per module, using the structure built in Step 4.
14. **Notification rules.** Trigger list (KPI breach, anomaly, data-source failure, etc.), an escalation policy (defining who is notified if the primary recipient does not act within a defined time window), and channel-per-severity routing.
15. **AI configuration.** Enables or disables the AI chatbot, selects which AI capabilities are active (explanation, anomaly detection, predictions, etc.), and sets the autonomy level with explicit guardrails defining what "Automated" mode may do without human approval. This step includes an optional "Enable Decision Support?" toggle; if enabled, the admin ranks the criteria that matter most to the organization (cost, speed, quality, risk, customer satisfaction). These weights feed the recommendation engine described in Section 4.
16. **Reporting.** A single consolidated step defining frequency, recipients (CEO, management, department heads, or custom groups), and format (dashboard, PDF, Excel, CSV, or email summary).
17. **Data masking.** Defines which fields are masked and for which roles.
18. **Review & confirm.** A fully editable summary of every step; selecting any section returns the admin to that step for editing rather than presenting a read-only view.
19. **Invite co-admins.** An explicit step in which co-admins are invited with their role assigned at the time of invitation.
20. **Live dashboard.** On confirmation, the admin proceeds directly to a themeable live dashboard. There is no forced re-login step; session expiry and logout follow standard session-management behavior.

---

## 3. System Blueprint

### 3.1 Architecture Overview

```mermaid
flowchart LR
    subgraph Client
        W[Web App]
        Mo[Mobile App]
    end
    subgraph Gateway
        GW["API Gateway + Auth (SSO/MFA)"]
    end
    subgraph Services
        ON[Onboarding Service]
        KPI[KPI Engine]
        DI[Data Integration Service]
        AI[AI / Insights Service]
        DSS["Decision Support Service"]
        NOT[Notification Service]
        REP[Reporting Service]
        AC[Access Control Service]
    end
    subgraph Data
        OLTP[("Operational DB")]
        DW[("Data Warehouse")]
        CACHE[("Cache")]
        MQ[("Message Queue")]
    end
    subgraph External
        ERP["ERP / CRM / HRM / POS"]
        DBs[("Customer DBs")]
        IOT["IoT / Streaming"]
    end

    W --> GW
    Mo --> GW
    GW --> ON
    GW --> KPI
    GW --> DI
    GW --> AI
    GW --> DSS
    GW --> NOT
    GW --> REP
    GW --> AC
    ON --> OLTP
    KPI --> OLTP
    KPI --> DW
    DI --> MQ
    MQ --> DW
    DI --> ERP
    DI --> DBs
    DI --> IOT
    AI --> DW
    DSS --> KPI
    DSS --> DW
    DSS --> AI
    DSS --> NOT
    NOT --> CACHE
    REP --> DW
    AC --> OLTP
```

> **Design Rationale:** Data integration is decoupled from the KPI Engine via a message queue, so a slow or failing external source (e.g., an IoT feed) never blocks the rest of the platform. The KPI Engine reads from the data warehouse for historical/trend calculations and from the operational database for near-real-time values.

### 3.2 Core Data Model (Key Entities)

| Entity | Description |
|---|---|
| `Organization` | Name, type, industries[], size, countries[], currency, timezone |
| `Branch / Department` | Hierarchical, belongs to `Organization` |
| `User` | Belongs to `Organization`, has `Role(s)` |
| `Role` | Set of `Permission`s, scoped to Org/Branch/Department |
| `Permission` | Module + action (view/edit/export/approve) |
| `KPI` | Name, formula/variable mapping, owner area, target, warning threshold, critical threshold, direction |
| `DataSource` | Type, connection config (encrypted), status, last sync time |
| `FieldMapping` | Links `DataSource` fields to `KPI` variables |
| `SyncJob` | `DataSource`, frequency, last run, status |
| `NotificationRule` | Trigger type, severity, channel, escalation chain |
| `Report` | Frequency, recipients, format, template |
| `AIConfig` | Enabled capabilities[], autonomy level, guardrails |
| `CriteriaWeight` | Org-configurable weighting per decision criterion (cost, speed, quality, risk, CSAT, etc.), used by the Decision Support Service to score options |
| `DecisionScenario` | Trigger (manual or KPI-breach-driven), input assumptions/variables, projected outcomes |
| `Recommendation` | Linked KPI/scenario, ranked options with scores and confidence, status (pending/accepted/rejected/implemented) |
| `DecisionOutcome` | Links an implemented `Recommendation` to its actual measured result, closing the feedback loop |
| `AuditLog` | Actor, action, timestamp, entity affected — required for any organization handling financial or health data |

### 3.3 Module Breakdown

| Module | Responsibility |
|---|---|
| Onboarding Service | Drives the wizard, persists partial progress, validates each step |
| KPI Engine | Computes KPI values from mapped data, evaluates thresholds, flags breaches |
| Data Integration Service | Manages connectors, credentials, sync scheduling, field mapping |
| Access Control Service | Enforces the permission matrix at query time (row- and field-level) |
| Notification Service | Routes alerts by severity/channel, handles escalation |
| AI / Insights Service | Anomaly detection, predictions, NL analytics, auto-generated dashboards |
| Decision Support Service | Scenario simulation, multi-criteria recommendation scoring, routes recommendations for approval |
| Reporting Service | Builds and schedules PDF/Excel/dashboard reports |

### 3.4 Security & Compliance

> **Security Requirement**

- Data source credentials are encrypted at rest (KMS-backed secrets store); raw connection strings are never stored in application configuration.
- Field-level data masking is enforced at the query layer, not only in the UI — a masked field is not retrievable via the API either.
- A defined password policy (complexity, expiration, reuse rules) applies to all Super Admin and admin accounts, in addition to MFA.
- MFA is required for all admin accounts at minimum; SSO/SAML is available for enterprise tenants.
- Data residency and applicable regulatory framework requirements (e.g., GDPR, HIPAA), captured during onboarding (Section 2.3, Step 3), govern where data is stored and how masking rules are applied.
- A full audit log records who accessed, exported, or changed any data — non-negotiable once healthcare or finance industries are onboarded.

### 3.5 Non-Functional Considerations

- **Multi-tenancy isolation:** Whether tenants share a database with row-level isolation or use isolated schemas/databases is decided early, as this is costly to change later.
- **Real-time vs. batch:** IoT/streaming sources use a genuinely event-driven ingestion path (the message queue in Section 3.1); these are not forced through the same polling mechanism as ERP/CRM sources.
- **Scalability:** KPI computation is incremental where possible (recompute on new data, rather than full recalculation on every refresh).
- **Observability:** Sync job health, data freshness, and AI confidence scores are visible to the Super Admin, not only to the internal engineering team.

---

## 4. Decision Support System (DSS) Integration

The Decision Support Service extends the Advisory AI autonomy level (Section 2.3, Step 15) into a structured decision loop: simulate options, score them against what the organization actually prioritizes, route the top option for human approval, track the outcome, and refine future scoring based on that outcome.

### 4.1 Capabilities

- **Scenario / what-if simulation.** An admin or manager adjusts an input (marketing spend, headcount, price, lead time) and views the projected impact on downstream KPIs, using the KPI formulas defined in Section 2.3, Step 6.
- **Multi-criteria recommendation scoring (MCDA).** Many decisions trade off competing KPIs — for example, cutting cost versus protecting quality. The `CriteriaWeight` values captured during AI configuration (Section 2.3, Step 15) let the engine score candidate actions against this organization's actual priorities, rather than a generic best answer.
- **Root-cause assistance.** When a KPI breaches its threshold (Section 2.3, Step 6), the DSS correlates related KPIs and recent data-source changes to surface likely contributing factors, turning a breach alert into a starting point for investigation.
- **Recommendation → approval → outcome loop.** Every recommendation is logged (`Recommendation` entity) and routed through the existing approval-request/approval-decision notification triggers (Section 2.3, Step 14). The actual outcome is recorded afterward (`DecisionOutcome`), closing the feedback loop and enabling evaluation of recommendation quality over time.

### 4.2 Decision Loop

```mermaid
flowchart LR
    T["Trigger: KPI breach, anomaly, or manual 'what-if' request"] --> S["Generate scenarios / options"]
    S --> R["Score options against org's criteria weights"]
    R --> H{"Autonomy level?"}
    H -->|Advisory| P["Present ranked recommendation to human"]
    H -->|Automated + within guardrails| X["Execute directly, log action"]
    P --> D{"Admin decision"}
    D -->|Approve| X
    D -->|Reject| L["Log rejection + reason"]
    X --> O["Track outcome vs. prediction"]
    O --> F["Feed back into scoring model"]
    L --> F
```

### 4.3 Service Placement

The Decision Support Service is implemented as its own service (Section 3.1), consuming both the KPI Engine and the AI/Insights Service rather than being embedded in either. This separation keeps the KPI Engine focused on *what the number is*, the AI/Insights Service focused on *what the data suggests is happening*, and the Decision Support Service focused on *what should be done given that*. The Decision Support Service also respects the Access Control Service's permission matrix (Section 2.3, Step 13): a department manager sees only recommendations scoped to what they are authorized to act on.
