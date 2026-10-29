# NUWERAA Customer Frontend — Evaluation Cheat Sheet

**Repository:** `Team-Smist/NUWERAA`  
**Branch:** `feat/fullstack-foundation-2026-10`  
**Code:** `apps/customer-web/src/`  
**Purpose:** Understand and safely demonstrate the React + TypeScript frontend. This guide is based on inspection of the current branch; frontend data and actions are primarily previews.

## 1. Five main areas — logical map, not a disruptive file move

The five links in the top bar are **Welcome/Onboarding plus four role previews**. They all run through the same application.

### Area A — Welcome / Onboarding
- `Onboarding.tsx` + `onboarding.css`: welcome, login preview, invitation activation, entry to first Super Admin bootstrap.
- `SuperAdminBootstrap.tsx` + `.css`: first Super Admin's one-time bootstrap, password, TOTP and recovery handling.
- `FirstTimeSetup.tsx` + `.css`: 16-stage first-time organization configuration.
- `SuperAdminConfiguration.tsx` + `.css`: manual OrganizationUnit/Team editor, DRAFT source configuration.
- `SuperAdminSetup.tsx` + `.css`: setup overview, monitoring areas and readiness/launch preview.

### Area B — Super Admin
- Super Admin main navigation comes from `roleConfig.ts`.
- Main route selection in `main.tsx`.
- `GovernancePages.tsx`: organization profile, organization structure, KPI library.
- `OperationsPages.tsx`: source inventory, mappings, data quality, reports.
- `ServicePages.tsx`: alerts, root cause, security-related views.
- `GovernanceForms.tsx`: KPI definition form.
- `ManagementFlows.tsx`: root-cause category management.
- `SuperAdminSetup.tsx`, `FirstTimeSetup.tsx`, `SuperAdminConfiguration.tsx`: first-time configuration.
- `AiExplanation.tsx`: AI advisory preview.

### Area C — Admin
- `GovernancePages.tsx`: Teams, Users.
- `OperationsPages.tsx`: invitations, data sources, mapping, quality, reports.
- `GovernanceForms.tsx`: target, source, mapping, quality and scope forms.
- `CaseAdminFlows.tsx`: Team creation and user invitation flows.
- `ManagementFlows.tsx`: transfer review and category management.
- `KpiAlertScreens.tsx`: Admin KPI Monitoring.
- `ServicePages.tsx`: alerts, root causes, notifications, security.
- `AiExplanation.tsx`: advisory AI view.

### Area D — Team Leader
- Team Leader dashboard JSX is still in `main.tsx` (trend, priorities, Team activities, Pending follow-ups).
- `TeamTrendChart.tsx` + `.css`: team performance trend.
- `KpiAlertScreens.tsx`: Team Leader alert inbox.
- `WorkflowDetails.tsx`: activity creation, root-cause investigation.
- `CaseAdminFlows.tsx`: alert, follow-up and resolve previews.
- `ManagementFlows.tsx`: member-transfer request preview.
- `PersonalPages.tsx`: My Performance.
- `ServicePages.tsx`: shared notifications, reports, security and root-cause views.

### Area E — Member
- Member dashboard JSX is still in `main.tsx` (KPI rows, next actions).
- `KpiAlertScreens.tsx`: Member KPI list.
- `WorkflowDetails.tsx`: KPI Detail, KPI History, Evidence Upload.
- `CaseAdminFlows.tsx`: alert detail and acknowledgement preview.
- `ManagementFlows.tsx`: contextual comment and KPI context.
- `PersonalPages.tsx`: My History.
- `ServicePages.tsx`: alerts, root cause, notifications, reports and security.
- `AiExplanation.tsx`: AI explanation preview.

### Shared (read these first)
- `main.tsx` — app entry, hash routing, selecting which component to render, role dashboards.
- `AppShell.tsx` — shared sidebar, top bar, breadcrumb, heading and toolbar actions.
- `roleConfig.ts` — 4 roles, sidebar labels and mock KPI metric cards.
- `routeAccess.ts` — **preview-only** route allowlist and special route titles.
- `PageActionPortal.tsx` — inserts page-specific buttons into AppShell toolbar.
- `RoleScreens.tsx` — generic fallback for destinations without dedicated views.
- `KpiCharts.tsx` and `TeamTrendChart.tsx` — chart components.
- `style.css`, `RoleScreens.css`, and paired `*.css` — shared and component styling.
- `vite-env.d.ts` — Vite TypeScript environment definitions.

**Warning:** These areas are a conceptual map. Many files are deliberately reused by multiple roles. Physically moving files tonight would require changing imports and adds avoidable risk.

## 2. Read the code in this order (20–30 minutes)

1. `roleConfig.ts`: which role has which sidebar pages? Numerical slugs are indexes; e.g. Admin `1` is Organization Scope.
2. `AppShell.tsx`: locate `preview-nav`, sidebar `nav-list`, `page-heading`, `heading-actions`, and `role-page-actions`.
3. `main.tsx`: read `initialRoute()`, `App()`, `navigate()`, `allowedPreviewRoute()`, and the conditional rendering. Search for a role/page string to find the component.
4. `routeAccess.ts`: routes like `member/kpi-detail` are extra pages not in the numeric sidebar.
5. Open the page component (`GovernancePage`, `OperationsPage`, `ServicePage`, etc.), then its paired CSS file.

### Example: Admin Organization Scope
Browser URL `#/preview/admin/1` → `initialRoute` reads `admin` and `1` → `roleConfig.ts` gives label `Organization Scope` → `AppShell` shows heading, sidebar and toolbar → `main.tsx` falls through to `RoleScreen` → `RoleScreens.tsx` renders the content.

### Example: Team Leader My Team Workspace
`#/preview/team-leader/0` → `roleConfig.ts` supplies 4 metric cards → `main.tsx` renders the dashboard → `TeamTrendChart` supplies chart → `team-workspace-followups` in `main.tsx` supplies Pending follow-ups card → `style.css` controls layout.

## 3. Change a button live without breaking the app

### A. Change a button label
For the **Admin / Scope details** button, open `AppShell.tsx`, search **Scope details**, and change only the string between the tags:

```tsx
<button className="secondary-action" onClick={() => navigate('admin','scope-detail')}>
  Scope details
</button>
```

→ Change text to `View scope`. Keep the `onClick` and destination unchanged unless specifically asked.

### B. Change a button's destination
An example of a Super Admin setup button:
```tsx
<button type="button" onClick={() => navigate('super-admin', 'first-time-setup')}>
  Start setup
</button>
```
`navigate(role,slug)` sets the browser hash. Confirm the target is present in `roleConfig.ts` or `routeAccess.ts`.

### C. Change button appearance
Find its `className`, then search the paired CSS or `style.css` for the selector. Edit CSS, not the route logic:
```css
.secondary-action { border-radius: 10px; }
```
Beware a global selector changes **many** pages. Prefer a specific class for one button.

### D. Add a page-specific toolbar button
In a page component that imports `PageActionPortal`:
```tsx
<PageActionPortal>
  <button type="button" className="secondary-action" onClick={onAction}>
    Review configuration
  </button>
</PageActionPortal>
```
This renders into `#role-page-actions` in `AppShell.tsx`.

### E. Add a new page / navigation item
Change `roleConfig.ts` if sidebar-visible, `routeAccess.ts` for an allowed special route, and `main.tsx` to render its component. Never assume adding a sidebar label alone makes the page appear correctly.

## 4. Essential React + TypeScript concepts

- `import` brings components, types, and styles into a file.
- `export function Component()` defines a reusable React component.
- JSX `<button>...</button>` describes UI.
- `props` are inputs from parent component to child.
- `useState` stores UI state; `setState` updates it and triggers re-render.
- `useEffect` runs effects such as registering/removing the hashchange listener.
- `onClick={() => navigate(...)}` passes a callback; omitting `()=>` would execute it immediately.
- `.map(...)` renders repeated items, such as metric cards.
- `condition ? A : B` selects screens and states.
- `type Role = ...` restricts role strings at compile time.
- `className` connects JSX elements with CSS.
- `aria-label`, `aria-current`, `role` assist accessibility and tests.

## 5. Live-evaluation safety checklist

Run:
```bash
git switch feat/fullstack-foundation-2026-10
git pull origin feat/fullstack-foundation-2026-10
npm ci
npm run dev:customer
```
In a second terminal:
```bash
npm run typecheck
npm run build
```
Before editing: save file or make a temporary commit. After editing: check Vite hot reload, test button and back navigation, watch browser console and terminal, run typecheck. If asked to implement real saving, explain that most forms are frontend previews; do not claim backend persistence or security.

## 6. Evaluation questions + short answers

**Q: Where does React begin?** `main.tsx`, with `createRoot` rendering `App`.

**Q: What makes the four role views different?** `roleConfig.ts` gives role-specific nav and metrics; `main.tsx` chooses content based on role/page; shared components receive role-specific props.

**Q: What does AppShell do?** It provides common sidebar, topbar, breadcrumb, page heading and toolbar while `children` renders the chosen page.

**Q: Is changing role using preview links real authentication?** No. Preview links work only in development; production requires password, MFA and backend Role + Scope + Permission checks.

**Q: What is mock data?** Hard-coded sample KPI values, alerts, people and sources used to demonstrate UI without database/API integration.

**Q: Are KPI values calculated by the chart?** No. Charts display provided values. The deterministic KPI engine belongs in the backend.

**Q: What happens on button click?** A handler changes UI state, navigates to a hash route, or shows preview feedback. Most mutations are not persisted.

**Q: What's the fastest way to find button source code?** Search the exact visible label (VS Code Ctrl+Shift+F), inspect JSX, trace `onClick`, and locate the CSS class.

**Q: Where is the AI button?** Shared `AppShell.tsx` toolbar; it navigates to `AiExplanation.tsx` and is advisory preview, not a live model call.

**Q: Why two routes for one feature?** Numeric sidebar routes show overview screens; named special routes show detail/forms.

## 7. Quick team practice drill

Each of the five teammates should be able to perform three live actions: change a label, change a color using a specific CSS selector, and trace a button's `onClick` to its destination. Do the practice on a disposable local working copy; do not merge rushed evaluation edits to `main`.
