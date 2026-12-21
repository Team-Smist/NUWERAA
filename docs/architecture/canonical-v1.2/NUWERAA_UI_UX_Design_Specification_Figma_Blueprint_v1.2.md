# NUWERAA
## UI/UX Design Specification & Figma Implementation Blueprint

**Version:** 1.2  
**Design status:** Production blueprint derived from the approved requirements baseline  
**Source baseline:** Canonical model, four role blueprints, v1.2 decision log, validation report, and 34 PlantUML sources  
**Product:** AI-enabled unified multi-source KPI dashboard platform  
**Audience:** Product design, UX engineering, frontend engineering, QA, and Figma production

> This document is a design specification, not evidence that the product has already been implemented. Backend authorization, data contracts, audit behavior, and lifecycle validation remain mandatory implementation responsibilities.

---

## 1. Architectural insights and design consequences

### 1.1 Product model

NUWERAA is a deterministic KPI operating system with an advisory AI layer:

`Organization Structure → Access Control → Organization-Owned Data Sources → Raw Data Validation → Semantic Variable Mapping → Deterministic KPI Calculation → Role-Scoped Monitoring → Alert/Acknowledgement → Root Cause/Follow-Up → AI Explanation → Human Decision → Audit`

The UI must make this sequence legible. A user should be able to move from a KPI status to its observation period, target/configuration version, data freshness, source health, alert, human follow-up, and audit history without confusing these concepts.

### 1.2 Canonical domain separation

Design surfaces must keep these entities distinct:

| Entity | UI representation |
|---|---|
| `KPIDefinition` | Governed definition, formula, unit, aggregation, semantic variables, version, approval status |
| `KPIAssignment` | Who/which Team/scope receives the KPI |
| `KPITarget` | Effective-dated target and warning/critical configuration |
| `KPIObservation` | Deterministic result for a period and calculation metadata |
| `KPIStatus` | `ON_TRACK`, `WARNING`, `CRITICAL`, `NO_DATA`, or `STALE` for assignment + period |
| `KPIBreach` | Detected breach event; not the alert lifecycle |
| `Alert` | Human workflow: `OPEN → ACKNOWLEDGED → RESOLVED` |
| `RootCauseRecord` | Human-selected category, notes, and follow-up status |
| AI explanation | Advisory hypothesis with provenance and human-confirmation affordance |

### 1.3 Non-negotiable visual guardrails

1. **Authorization is not cosmetic.** The frontend may hide or disable unavailable actions, but the API must enforce Role + Scope + Permission for every read, mutation, export, evidence retrieval, and AI request.
2. **Performance and data quality are separate axes.** `NO_DATA` and `STALE` use neutral treatment, explicit causes, and freshness metadata; they never use red failure language.
3. **AI is never KPI truth.** Use a persistent violet `ADVISORY HYPOTHESIS` label, show source/provenance, and provide `Confirm as human context` rather than `Apply to KPI`.
4. **Alert state is not KPI state.** A `CRITICAL` KPI may have an `OPEN`, `ACKNOWLEDGED`, or `RESOLVED` alert; the KPI value/status does not change because a user acknowledges an alert.
5. **History is preserved.** Transfers, target versions, evidence replacements, alert changes, root-cause edits, and audit records are shown as timelines, never overwritten snapshots.
6. **Every privileged mutation is attributable.** Show actor, timestamp, scope, and resulting state in confirmation and audit views.

### 1.4 Approved operational defaults surfaced in UI

- Email invitation, single-use 24-hour token, rate-limited resend.
- Mandatory authenticator-app TOTP and one-time recovery codes for all roles.
- Admin scopes are explicit OrganizationUnits plus descendants; overlapping scopes combine.
- One active Team for a Team Leader and one primary active Team for a Member; transfers close old membership and create new history.
- Formula DSL is limited to arithmetic and `SUM`, `AVG`, `MIN`, `MAX`, `COUNT`; target configurations are effective-dated/versioned.
- Required unavailable input = `NO_DATA`; outdated input = `STALE`; formula processing error is an operational error, not business performance.
- Only `ACTIVE` sources feed KPI calculation; Super Admin owns final activation/deactivation.
- Alert escalation: Team Leader immediately; Admin after 60 minutes unacknowledged; Super Admin after a further 4 hours.
- Resolution requires acknowledgement, a reason, and completed required follow-up.
- Evidence: PDF/PNG/JPG/CSV/TXT, 10 MB maximum, private storage, malware scan/quarantine, versioned replacement.
- Exports: PDF summary or CSV table, scope-filtered and masked, 10,000-row synchronous cap, 15-minute link expiry, audited.

---

## 2. Enterprise design system foundations

### 2.1 Canvas, frame, and responsive standards

| Token | Value | Usage |
|---|---:|---|
| `frame.desktop` | 1440 × 900 | Primary Figma and acceptance-test frame |
| `frame.contentMax` | 1160 px | Main content width when sidebar is expanded |
| `layout.sidebarExpanded` | 260 px | Persistent desktop navigation |
| `layout.sidebarCollapsed` | 72 px | Icon-only desktop navigation |
| `layout.topbar` | 72 px | Product identity, breadcrumbs, alerts, profile |
| `layout.contentPadding` | 32 px | Desktop page inset |
| `layout.sectionGap` | 24 px | Between page sections |
| `layout.cardGap` | 16 px | Between cards and table groups |
| `grid.columns` | 12 | Main content grid |
| `grid.gutter` | 24 px | Column and card gutter |
| `grid.baseline` | 8 px | All spacing, control heights, and radius decisions |
| `drawer.width` | 440 px | Standard action/detail drawer |
| `drawer.wide` | 640 px | Complex root-cause, onboarding, or audit drawer |
| `modal.width` | 480 px | Confirmation and compact forms |
| `modal.wide` | 720 px | Transfer, source configuration, and review dialogs |

**Breakpoints:** Desktop-first at 1440; supported minimum desktop 1024; tablet adaptation at 768. At widths below 1024, the sidebar becomes an overlay, 12 columns collapse to 4, and tables use priority columns plus horizontal scroll. This blueprint does not define a mobile-first experience.

**Page anatomy:** topbar → breadcrumb/context row → page title and primary action → filter/action header → content grid/table → optional right drawer. Never place destructive or privileged actions in the global topbar.

### 2.2 Typography

**Primary family:** Inter.  
**Optional display family:** Plus Jakarta Sans for marketing/onboarding hero text only.  
**Metric/formula family:** JetBrains Mono.

| Token | Size / line height | Weight | Usage |
|---|---:|---:|---|
| `type.display` | 32 / 40 | 700 | Onboarding and executive page hero |
| `type.h1` | 28 / 36 | 700 | Page title |
| `type.h2` | 22 / 28 | 700 | Section title |
| `type.h3` | 18 / 24 | 700 | Card group title |
| `type.bodyLg` | 16 / 24 | 400 | Intro and explanatory copy |
| `type.body` | 14 / 20 | 400 | Default application text |
| `type.label` | 12 / 16 | 600 | Field labels, table headers |
| `type.caption` | 11 / 16 | 500 | Metadata, freshness, helper text |
| `type.metric` | 28 / 32 | 700 | KPI value |
| `type.metricSm` | 18 / 24 | 700 | Compact KPI value |
| `type.code` | 13 / 20 | 500 | Formula DSL, IDs, audit metadata |

Use sentence case for product UI. Use all caps only for compact status labels, breadcrumbs, and the AI advisory marker. Numeric values use tabular lining figures.

### 2.3 Color tokens

#### Light surfaces

| Token | Hex | Usage |
|---|---|---|
| `surface.canvas` | `#F6F8FB` | Application canvas |
| `surface.raised` | `#FFFFFF` | Cards, tables, drawers |
| `surface.subtle` | `#F1F4F8` | Secondary panels |
| `surface.inverse` | `#111827` | Dark navigation and inverse banners |
| `border.default` | `#D9E1EA` | Card and table borders |
| `border.strong` | `#B8C4D1` | Focused or emphasized boundary |
| `text.primary` | `#172033` | Primary content |
| `text.secondary` | `#5B687A` | Supporting content |
| `text.muted` | `#8491A3` | Metadata and disabled text |

#### Dark surfaces

| Token | Hex | Usage |
|---|---|---|
| `dark.canvas` | `#0F172A` | Application canvas |
| `dark.raised` | `#172033` | Cards and tables |
| `dark.subtle` | `#202B3D` | Secondary panels |
| `dark.border` | `#334155` | Borders |
| `dark.textPrimary` | `#F8FAFC` | Primary content |
| `dark.textSecondary` | `#CBD5E1` | Supporting content |

#### Canonical KPI status tokens

| Status | Fill | Text | Border / icon | Required meaning |
|---|---|---|---|---|
| `ON_TRACK` | `#DCFCE7` | `#166534` | `#22C55E` | Valid observation meets on-track rule |
| `WARNING` | `#FEF3C7` | `#92400E` | `#F59E0B` | Valid observation meets warning condition |
| `CRITICAL` | `#FEE2E2` | `#991B1B` | `#DC2626` | Valid observation meets critical condition |
| `NO_DATA` | `#E5E7EB` | `#4B5563` | `#9CA3AF` | Usable observation unavailable |
| `STALE` | `#F3F4F6` | `#4B5563` | `#6B7280` dotted | Input/observation outdated |

`NO_DATA` uses a neutral solid border and database-minus icon. `STALE` uses a dotted border and clock icon. Do not use the red palette, warning triangle, or “failed” copy for either.

#### Role accents

| Role | Accent | Soft background |
|---|---|---|
| Super Admin | `#7C3AED` violet | `#EDE9FE` |
| Admin | `#2563EB` blue | `#DBEAFE` |
| Team Leader | `#0F766E` teal | `#CCFBF1` |
| Member | `#DB2777` magenta | `#FCE7F3` |

Role accents identify context only; they never override KPI status colors.

#### Advisory AI

| Token | Hex | Usage |
|---|---|---|
| `ai.fill` | `#F3E8FF` | Advisory banner/chip |
| `ai.border` | `#C084FC` | Advisory boundary |
| `ai.text` | `#6B21A8` | AI label and explanatory text |
| `ai.icon` | `#8B5CF6` | Spark/wand icon |

Required label: `AI HYPOTHESIS · NON-AUTHORITATIVE`. Never label AI content “Insight” without the qualifier.

### 2.4 Elevation, shape, and motion

- Radius: 8 px controls, 12 px cards, 16 px modals/drawers, pill = 999 px.
- Shadow: `0 1px 2px rgba(16,24,40,.06)` cards; `0 16px 40px rgba(16,24,40,.16)` drawers.
- Focus ring: 2 px `#2563EB` with 2 px offset; visible in both themes.
- Motion: 160 ms hover/press, 220 ms drawer, 280 ms modal; respect reduced-motion settings.
- Status changes use a brief border transition, not flashing or pulsing. Escalation timer may use a slow 2-second color transition at threshold crossing, not an animated alarm.

### 2.5 Accessibility baseline

WCAG 2.2 AA contrast; keyboard-complete operation; visible focus; semantic headings; status conveyed by text + icon + color; chart data available in table form; drawers trap focus and return focus to trigger; destructive confirmation names the exact record and consequence; errors are inline and summarized at form top.

---

## 3. Component atoms, molecules, and patterns

### 3.1 `KPI/Card`

**Anatomy:** eyebrow `KPI name` → metric value + unit → target comparison → delta trend → 7-point sparkline → status pill → freshness row → optional source health.

**Example:**

```
Customer response time                    [WARNING]
2h 18m                    Target ≤ 2h
↑ 12% vs previous period
▁▂▃▂▅▆▇  Freshness: 18 mins ago · OpenMetadata Health: Passed
```

**Variants:** `Default`, `Hover`, `Warning`, `Critical`, `No data`, `Stale`, `Loading`, `Error`. Required properties: `status`, `size=compact|standard|wide`, `showSparkline`, `showTarget`, `showFreshness`, `interactive`, `density=comfortable|dense`.

Rules: no-data card replaces the metric with `No usable observation`; stale card shows last-known value only with `Last updated` and dotted boundary; business status and source health are separate rows.

### 3.2 `Status/Pill`

Properties: `status`, `size`, `withIcon`, `withCount`. Labels are fixed: `ON TRACK`, `WARNING`, `CRITICAL`, `NO DATA`, `STALE`, `OPEN`, `ACKNOWLEDGED`, `RESOLVED`, `ACTIVE`, `FAILED`, `DISABLED`.

Alert lifecycle pills use indigo/blue/green neutral workflow colors; never reuse KPI red to imply alert state.

### 3.3 `Data/Table`

Features: sticky header, density toggle, sortable columns, column visibility, filter chips, row selection only when action is permitted, pagination, empty state, loading skeleton, error state, and export menu gated by `EXPORT`.

Recommended columns: `Name`, `Scope/Team`, `KPI status`, `Alert state`, `Freshness`, `Last action`, `Owner`, `Updated`. Tables must expose the reason for `NO_DATA`/`STALE` in a tooltip or expandable row.

### 3.4 `Drawer/Action`

Standard 440 px right drawer; wide 640 px. Header includes title, scope label, close button, and record ID. Body is grouped into `Status`, `Evidence`, `Human action`, and `History`. Footer is sticky with primary action and secondary cancel. Show unsaved changes guard. Use drawers for alert acknowledgement, root cause, evidence, and inspector details; use modals for short confirmations.

### 3.5 `Breadcrumb/Context`

Format: `Organization / Division / Team / Current view`. Each segment is a scope boundary. Team Leader and Member breadcrumbs cannot expose unauthorized ancestors or sibling data. The current scope appears as a compact role-accent chip.

### 3.6 Supporting molecules

- `Freshness/Inline`: clock icon, `Freshness: 18 mins ago`, source name, timezone-safe absolute timestamp on hover.
- `SourceHealth/Badge`: `OpenMetadata Health: Passed`, `Warning`, or `Unavailable`; never infer KPI status from health alone.
- `AI/AdvisoryBanner`: violet background, hypothesis label, provenance, generated time, `Use as context` action.
- `Escalation/Timer`: `Acknowledgement due in 42 min`, `Escalated to Admin 1h 12m ago`; elapsed time in organization timezone, timestamps persisted UTC.
- `Audit/Timeline`: actor avatar/role, action, before/after state, timestamp, correlation ID.
- `Permission/Guard`: disabled control with concise explanation only when the user can see the resource but lacks the action; omit the control when the resource itself is not visible.

---

## 4. Information architecture and navigation matrix

### 4.1 Shared shell

**Topbar:** NUWERAA mark, current organization, global search (role-scoped), notifications, help, profile/MFA menu.  
**Sidebar:** role-accented role chip, primary navigation, `Settings` only when authorized, collapse control.  
**Global actions:** no cross-scope mutation from topbar; all actions inherit the current scope and show it before submission.

### 4.2 Role navigation matrix

| Area | Super Admin | Admin | Team Leader | Member |
|---|---:|---:|---:|---:|
| Dashboard | Global | Assigned scope | Active Team | Personal |
| Organization / Org Tree | Full manage | View permitted context | No | No |
| Users / Teams | Admin lifecycle | Team Leaders + Members in scope | View Team | No |
| Data Sources | Connector policy, activate/deactivate | Permitted mappings/test/request | Health context only | No |
| KPI Governance | Definitions, formulas, versions | Assign approved KPIs/targets | View assigned KPIs | View assigned KPIs |
| Alerts | Organization-wide | Assigned scope | Active Team | Own/authorized |
| Root Cause / Follow-up | Oversight | Manage categories, scoped oversight | Record/edit until resolution | View/context/evidence |
| Transfers | Organization oversight | Approve/reject/direct transfer | Request | No |
| Reports / Exports | Organization | Assigned scope | Active Team | Own/authorized |
| Audit | Organization-wide | Assigned scope | Relevant Team actions | Own action history |
| Security / Policy | Full | Own profile/MFA | Own profile/MFA | Own profile/MFA |

### 4.3 Route hierarchy

```
/dashboard
/onboarding/*
/organization/tree
/users/admins
/users/team-leaders
/users/members
/teams
/sources
/kpis/definitions
/kpis/assignments
/alerts
/transfers
/reports
/audit
/settings/security
```

Role-specific route guards must prevent direct navigation to unauthorized routes and return a clear access-denied state rather than a blank page.

---

## 5. Screen-by-screen Figma blueprint

### 5.1 Super Admin — Global dashboard

**Frame:** `SA / Dashboard / 1440×900`.

**Structure:** expanded 260 px sidebar; 72 px topbar; breadcrumb `Organization / Overview`; page header `Organization health` with date range, timezone, and `Start onboarding` or `Review issues` action; first row 4 KPI cards: `Active data sources`, `KPI coverage`, `Open alerts`, `Data quality`; second row 8-column `KPI status distribution` chart and 4-column `Pipeline health` card; third row full-width `Recent governance activity` table.

**Data labels:** `Active sources 12/14`, `KPI coverage 86%`, `Open alerts 23`, `Data quality 94%`; pipeline rows `Connection`, `Validation`, `Semantic mapping`, `Calculation`, each with `Passed/Warning/Blocked`.

**Interaction:** clicking a status segment filters the table; clicking a data-quality issue opens a diagnostic drawer, not a business-performance alert. AI panel is optional and always labeled `AI HYPOTHESIS · NON-AUTHORITATIVE`.

### 5.2 Super Admin — 7-stage onboarding wizard

**Frame:** `SA / Onboarding / 1440×900`. The approved interaction is a linear stepper:

`Activate → Org → Structure → Data Connections → KPIs → Access & Security → Alerts & Reports → Review & Launch → Dashboard`

The product specification calls this a “7-stage” wizard while the approved stepper contains eight named stages after activation. In Figma, use the eight labels exactly as approved; show `Activate` as the bootstrap entry state and keep the stepper linear.

**Layout:** 240 px left stepper with completed/check, current/violet, blocked/lock states; right 880 px form canvas; bottom sticky `Back`, `Save and exit`, `Continue`; review stage uses a full-width summary with unresolved blockers.

**Stage content:**

1. `Activate`: trusted bootstrap confirmation, operator context, security notice.
2. `Org`: organization name, timezone, regulatory wording helper: “Supports configurable controls relevant to regulatory requirements.”
3. `Structure`: dynamic OrganizationUnit tree builder; prevent cycles and cross-organization links.
4. `Data Connections`: connector cards `DRAFT → TESTING → ACTIVE`; mapping and validation gates; only Super Admin final activation.
5. `KPIs`: approved definitions, formula DSL preview, semantic variables, target/version requirements.
6. `Access & Security`: invite Admin, scope picker with descendants, TOTP policy, recovery controls.
7. `Alerts & Reports`: escalation timing, notification channels, export policy, retention.
8. `Review & Launch`: readiness checklist, audit preview, launch confirmation; then redirect to `Dashboard`.

**Validation states:** inline field error; section blocker; system error with retry; no silent progression. A source cannot be activated until connection, mappings, thresholds, quality checks, and authorization gates pass.

### 5.3 Super Admin — Org Tree Builder

**Structure:** breadcrumb `Organization / Structure`; left tree canvas 7 columns; right inspector 5 columns. Header actions `Add unit`, `Import structure`, `View history`. Tree nodes show name, descendant count, assigned Admin count, status. Inspector shows parent, descendants, Admin scopes, and audit history.

**Guardrails:** `Add child unit` is allowed; changing parent requires cycle validation; deleting an in-use unit is replaced by deactivate/archive flow. Scope preview must show “This Admin can access X units and Y descendants” before save.

### 5.4 Super Admin — Data Source Connection & Ingestion Gates

**Structure:** filter bar `All / Draft / Testing / Active / Failed / Disabled`; source table; right drawer for connection detail.

**Rows:** source name/type, owner organization, lifecycle, last ingestion, `OpenMetadata Health`, mapped variables, quality threshold result, last actor. Drawer tabs `Overview`, `Mappings`, `Validation`, `Ingestion history`, `Audit`.

**Actions:** `Test connection`, `Request review`, `Activate`, `Disable`; activation modal lists every passed gate and any blocker. Connector secrets are masked; no raw credential display.

### 5.5 Super Admin — KPI Governance

**Structure:** header with tabs `Definitions`, `Assignments`, `Targets & versions`; definition table; wide right drawer.

**Definition drawer:** business meaning, unit, aggregation, semantic-variable list, formula in JetBrains Mono, DSL validation result, version timeline, approval state. The UI must not show an unrestricted code editor or imply arbitrary code execution.

**Assignment/target drawer:** assignment scope, effective dates, target value, operator, direction, inclusivity, warning/critical thresholds, configuration version. Explicitly show `No implicit inheritance`.

### 5.6 Super Admin — Audit Log Inspector

**Structure:** filter header `Actor`, `Role`, `Resource`, `Action`, `Scope`, date range; dense table; detail drawer with before/after JSON-like structured diff, actor, permission, scope, timestamp, correlation ID.

**Sensitive fields:** masked by default. Export is permission-gated and audited. Empty state explains that no matching audit events were found.

### 5.7 Admin — Division/Sector Dashboard

**Structure:** breadcrumb `Organization / Assigned scope`; scope switcher limited to assigned units and descendants; 4 KPI cards `Teams`, `Members`, `Open alerts`, `Data quality`; team performance table; lower panel `Transfer approvals` and `Source configuration requests`.

**Labels:** `Freshness: 18 mins ago`; `OpenMetadata Health: Passed`; `12 of 14 sources active`; status distribution uses canonical palette.

**Actions:** `Invite Team Leader`, `Invite Member`, `Assign approved KPI`, `Review transfer`. No `Create Admin`, `Edit KPI definition`, or `Activate source` controls.

### 5.8 Admin — Team Management & User Assignment

**Structure:** tabs `Teams`, `Team Leaders`, `Members`; table with scope and membership history; invite modal; assignment drawer.

**Invite flow:** email → role fixed by Admin flow → scope/team selection → invitation summary → 24-hour expiry notice. Recipient cannot select role, organization, scope, or Team.

**Transfer approval queue:** queue rows show Member, current Team, requested Team, requester, reason, age, status. Review drawer shows history and explicit `Approve`, `Reject`, or authorized direct-transfer action. Approval closes old membership and creates new membership; show both events in timeline.

### 5.9 Admin — Division Connector Scoping

**Structure:** source catalogue table filtered to permitted grants; mapping drawer with physical field → semantic variable mapping; validation settings; `Test` and `Request activation` actions.

**Explicit boundary:** Admin can configure permitted mappings/validation and request activation; only Super Admin sees/uses final `Activate`/`Disable`. Team Leader and Member get health context only.

### 5.10 Team Leader — Team Operational Dashboard

**Structure:** breadcrumb `Organization / Unit / Team`; header with active Team chip and period selector; top cards `Team KPI health`, `Members needing attention`, `Open alerts`, `Follow-up completion`; member performance table; activity-to-KPI panel; alert queue.

**Member table columns:** Member, assigned KPI, value/target, status, delta, freshness, alert lifecycle, last context. A `NO_DATA` or `STALE` row includes a data-quality reason and a link to source-health context.

**Actions:** `Acknowledge`, `Record root cause`, `Update follow-up`, `Escalate`, `Request transfer`. No KPI edit, target edit, Team edit, user creation, or source activation controls.

### 5.11 Team Leader — Activity-to-KPI linking

**Structure:** activity list on left; KPI assignment selector on right; link preview shows Team/member, period, KPI, and permission. Save creates an auditable link only; it does not change the KPI value or status.

**Empty state:** “No activities linked for this period.” Avoid implying that an activity itself proves KPI improvement.

### 5.12 Team Leader — Missed-target / alert detail drawer

**Drawer width:** 640 px.  
**Header:** alert title, KPI name, `CRITICAL` or `WARNING` status, `OPEN`/`ACKNOWLEDGED` pill, escalation timer.

**Sections:**
1. `Deterministic result`: value, target, comparison, period, target configuration version.
2. `Data quality`: freshness, source, OpenMetadata health, validation result.
3. `Root cause`: category dropdown with seeded categories (`Resource shortage`, `Process delay`, `Data issue`, `Quality failure`, `Skill gap`, `External dependency`, `Other`), required notes, follow-up status.
4. `AI HYPOTHESIS · NON-AUTHORITATIVE`: explanation, evidence references, generated time, `Use as context`.
5. `History`: alert and follow-up timeline.

**Flow:** system-flagged detail → category dropdown → context notes → `Save root cause` → automatic notification trigger → follow-up state. `Resolve` is disabled until alert is acknowledged, reason is supplied, and required follow-up is `COMPLETED`.

### 5.13 Team Leader — Member transfer request modal

**Fields:** Member, current Team (read-only), requested destination (scope-limited), reason, effective date, supporting note. Confirmation explicitly says “This submits a request; it does not transfer the Member.” Status timeline: `DRAFT → SUBMITTED → APPROVED/REJECTED`.

### 5.14 Member — Personal KPI summary

**Structure:** compact sidebar; breadcrumb `My workspace`; header `My performance`; 2×2 KPI card grid; `My alerts`; `Improvement actions`; `Data freshness` panel.

**Cards:** KPI value, target, status, period, delta where available, freshness. For `NO_DATA`: “No usable observation for this period” plus source-health context. For `STALE`: “Last known value” plus last-updated time and dotted boundary.

**Actions:** view detail, acknowledge permitted alert, add context/evidence. No resolve, transfer, source, Team, or KPI configuration action.

### 5.15 Member — Alert acknowledgement & context drawer

**Drawer:** 440 px. Header includes KPI, alert status, escalation timer, and target context. Body has `What happened`, `Data quality context`, `Human follow-up`, `Your context`, `Evidence`.

**Acknowledgement lifecycle:** `OPEN` → click `Acknowledge` → acknowledgement confirmation with actor/time → `ACKNOWLEDGED`; only authorized Team Leader/Admin/Super Admin can resolve. Member sees `Resolution pending` rather than a resolve button.

**Context:** free-text comment, optional evidence upload with accepted type/10 MB validation, malware-scan `Pending` state, versioned replacement history. Copy states that context/evidence does not change deterministic KPI truth.

### 5.16 Shared states

- **Loading:** skeleton preserves final geometry.
- **Empty:** explain scope and next permitted action.
- **Error:** show actionable error, retry, support correlation ID.
- **Forbidden:** “You do not have permission to perform this action in the current scope.” Do not leak hidden resource details.
- **Stale form:** concurrency warning with `Refresh` and preserved draft.
- **Offline/queued:** never claim success; show pending submission state and retry behavior.

---

## 6. Interaction specifications

### 6.1 Alert lifecycle and escalation

| State | Visual | Allowed action |
|---|---|---|
| `OPEN` | Blue/indigo workflow pill; timer starts | Authorized acknowledge; Team Leader/Admin/Super Admin can escalate |
| `ACKNOWLEDGED` | Teal workflow pill; actor/time shown | Authorized resolver can record reason and resolve |
| `RESOLVED` | Green workflow pill; immutable resolution summary | View history only |

At creation, notify Team Leader immediately. At 60 minutes unacknowledged, show `Escalated to Admin`; after a further 4 hours, show `Escalated to Super Admin`. Store UTC and display organization timezone. Escalation never changes KPI status.

### 6.2 Root-cause and follow-up

Root cause is human-recorded and editable by Team Leader until resolution. Follow-up values: `NOT_STARTED`, `IN_PROGRESS`, `BLOCKED`, `COMPLETED`. Admin may manage categories; in-use categories can be deactivated, not hard-deleted. Every edit appends timeline history.

### 6.3 AI advisory pattern

Every AI surface includes:

```
[spark icon] AI HYPOTHESIS · NON-AUTHORITATIVE
Generated from: KPI observation, alert history, and permitted context
This may be incomplete or incorrect. Human confirmation is required.
[Use as context] [View provenance]
```

Never provide `Apply`, `Set status`, `Change target`, or `Resolve using AI` actions. Do not persist raw provider request payloads; show metadata such as model/provider identifier, generation time, and input categories when permitted.

---

## 7. Figma file architecture and component set

### 7.1 Recommended Figma pages

1. `00 Cover & Readme`
2. `01 Foundations`
3. `02 Components`
4. `03 Patterns`
5. `04 Super Admin`
6. `05 Admin`
7. `06 Team Leader`
8. `07 Member`
9. `08 Prototype Flows`
10. `09 Dev Handoff`

### 7.2 Naming convention

`Category/Component/Variant=Value/State=Value`

Examples:

- `KPI/Card/Status=Critical/Size=Standard`
- `Alert/Drawer/Role=TeamLeader/State=Acknowledged`
- `Table/Row/Quality=Stale`
- `AI/AdvisoryBanner/State=Default`

### 7.3 Auto-layout and constraints

- Every component uses auto-layout; 8 px spacing increments.
- Card padding 16 px standard, 24 px wide.
- Main dashboard grid uses stretch constraints; KPI cards fill equal columns.
- Sidebar is fixed width; content frame is fill container.
- Table header and first column are sticky; row height 56 px comfortable, 40 px dense.
- Drawer is fixed right, full viewport height minus topbar, with scrollable body and fixed footer.
- Modal is centered with max height 80vh and internal scroll.
- All status variants preserve dimensions to avoid layout shift.
- Text fields use min-width and wrap long names; never clip KPI or alert names without tooltip.

### 7.4 Prototype connections to build

1. `SA Dashboard → Onboarding → Review & Launch → Dashboard`
2. `SA Sources → Source drawer → Activation gate modal`
3. `Admin Dashboard → Transfer queue → Approval confirmation → history`
4. `Team Leader Dashboard → Critical alert → Root cause → Follow-up → notification`
5. `Member Dashboard → Alert drawer → Acknowledge → Context upload → timeline`

---

## 8. Figma AI and plugin prompts

### 8.1 Super Admin dashboard prompt

> Create a production-grade enterprise KPI dashboard for NUWERAA at 1440×900. Use a dark slate 260 px left sidebar, 72 px topbar, light canvas, 12-column grid, 24 px gutters, and 8 px spacing. Show breadcrumb “Organization / Overview”, page title “Organization health”, a date range and timezone selector, and four KPI cards: Active data sources, KPI coverage, Open alerts, Data quality. Use canonical status colors: emerald ON TRACK, amber WARNING, crimson CRITICAL, neutral gray NO DATA, dotted cool gray STALE. Add a pipeline health panel with Connection, Validation, Semantic mapping, Calculation rows; a KPI status distribution chart; and a governance activity table. Add subtle violet AI panel labeled exactly “AI HYPOTHESIS · NON-AUTHORITATIVE” with provenance and a “Use as context” action. Do not show Team Leader or Member configuration controls. Use Inter, tabular metrics, high-density but accessible enterprise spacing, visible focus states, and clear Freshness and OpenMetadata Health metadata.

### 8.2 Team Leader performance view prompt

> Design a Team Leader operational dashboard for NUWERAA at 1440×900. Use a teal Team Leader role accent without overriding KPI status colors. Include breadcrumb “Organization / Unit / Team”, active Team chip, period selector, four summary cards, a member performance table, activity-to-KPI linking panel, and an alert queue. Each KPI row must show deterministic value, target, period, delta, freshness, OpenMetadata Health, KPI status, and separate alert lifecycle state. Include a 640 px right alert drawer opened on a CRITICAL item with sections Deterministic result, Data quality, Root cause, AI HYPOTHESIS · NON-AUTHORITATIVE, and History. Root cause requires a category dropdown, free-text notes, follow-up status, and a Save root cause action. Do not include KPI edit, target edit, source activation, Team editing, or user creation controls.

### 8.3 Member alert drawer prompt

> Create a Member alert acknowledgement drawer for NUWERAA, 440 px wide, right aligned, accessible and keyboard navigable. Show KPI name, value, target, period, CRITICAL/WARNING status, separate OPEN/ACKNOWLEDGED/RESOLVED lifecycle pill, and an escalation timer. Sections: What happened, Data quality context, Human follow-up, Your context, Evidence. Provide an Acknowledge action only when permitted, a free-text context field, evidence upload accepting PDF/PNG/JPG/CSV/TXT up to 10 MB, scan pending state, and a violet “AI HYPOTHESIS · NON-AUTHORITATIVE” explanation with “Use as context”, never “Apply”. Explicitly state that context/evidence does not change deterministic KPI truth. Do not show resolve, transfer, Team, source, target, or formula controls.

### 8.4 HTML-to-Figma / Builder implementation directives

```text
Canvas: 1440x900
Grid: 12 columns, 24px gutter, 32px page padding
Sidebar: 260px expanded / 72px collapsed
Topbar: 72px
Font: Inter; metrics/formulas JetBrains Mono
Spacing: 8px scale
Radius: 8px controls, 12px cards, 16px drawers/modals
KPI statuses: ON_TRACK #DCFCE7/#166534, WARNING #FEF3C7/#92400E,
CRITICAL #FEE2E2/#991B1B, NO_DATA #E5E7EB/#4B5563,
STALE #F3F4F6/#4B5563 with dotted border
AI: violet #F3E8FF/#6B21A8, label “AI HYPOTHESIS · NON-AUTHORITATIVE”
Never merge data-quality status with business-performance status.
Always show Freshness and OpenMetadata Health separately.
```

---

## 9. Design QA and acceptance checklist

### Foundations

- [ ] 1440×900 primary frame, 260/72 sidebar variants, 12-column grid, 24 px gutters, 8 px baseline.
- [ ] Light and dark surface tokens are implemented.
- [ ] Status tokens distinguish `NO_DATA` and `STALE` from `CRITICAL`.
- [ ] Role accents never override KPI status.
- [ ] AI advisory label is persistent and prominent.

### RBAC

- [ ] No Team Leader or Member control edits KPI definitions, formulas, targets, global sources, Teams, or roles.
- [ ] Admin cannot create Admin/Super Admin or perform final source activation.
- [ ] Member cannot resolve alerts or approve transfers.
- [ ] Every export, evidence retrieval, AI request, and mutation is shown as scope-aware.

### Workflow

- [ ] Onboarding stepper is linear and blocked by unmet gates.
- [ ] Alert lifecycle cannot skip acknowledgement.
- [ ] Resolution requires reason and completed required follow-up.
- [ ] Escalation timers use elapsed time and organization timezone display.
- [ ] Transfer preserves old membership history.
- [ ] Evidence uses quarantine/scanning and versioned replacement states.

### Data truth

- [ ] KPI card exposes observation period, target configuration version, freshness, and source health.
- [ ] `NO_DATA` never displays a red failure state.
- [ ] `STALE` has dotted outline and last-known-value language.
- [ ] AI cannot mutate KPI status, observation, target, or alert resolution.
- [ ] Audit timeline identifies actor, role, scope, action, time, and before/after state.

---

## 10. Traceability references

This blueprint is intentionally aligned to:

- [NUWERAA_00_Cross_Role_Canonical_Model.md](./NUWERAA_00_Cross_Role_Canonical_Model.md)
- [NUWERAA_00_Decision_Log_v1.2.md](./NUWERAA_00_Decision_Log_v1.2.md)
- [NUWERAA_01_Super_Admin_Blueprint.md](./NUWERAA_01_Super_Admin_Blueprint.md)
- [NUWERAA_02_Admin_Blueprint.md](./NUWERAA_02_Admin_Blueprint.md)
- [NUWERAA_03_Team_Leader_Blueprint.md](./NUWERAA_03_Team_Leader_Blueprint.md)
- [NUWERAA_04_Member_Blueprint.md](./NUWERAA_04_Member_Blueprint.md)
- [NUWERAA_Final_Cross_Validation_Report_v1.2.md](./NUWERAA_Final_Cross_Validation_Report_v1.2.md)

Use the stable `SA-*`, `AD-*`, `TL-*`, and `MB-*` IDs from the role blueprints in implementation tickets and tests; this design file adds presentation guidance without renaming the requirements identifiers.
