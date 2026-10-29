# NUWERAA Customer Frontend — Figma / Interaction Audit
Date: 2026-10-28
Scope: `apps/customer-web` on `feat/fullstack-foundation-2026-10`
Status: Source-level and Figma-design inspection; **not** a pixel-diff or browser-tested certification.

## Reference design inventories
- Super Admin: overview, setup overview, organization profile, monitoring areas, KPI definitions/assignments, organization structure, invitations, data sources/mappings/quality, access/security, alerts, root causes, reports, audit, review/launch and profile; 4 first-time bootstrap stages.
- Admin: 17 high-fidelity desktop main screens plus invitation and MFA flows.
- Team Leader: 21+ main high-fidelity screens (including My Performance), activity/alert/investigation/follow-up/transfer flows and access denied.
- Member: 22 main high-fidelity screens, including KPI history, alert acknowledgment, context, evidence, activities, reports, AI explanation and access denied.

## Findings and disposition

| ID | Severity | Finding | Disposition |
|---|---|---|---|
| AUD-01 | High | Dedicated URLs previously had no central per-role allowlist. | Fixed in `routeAccess.ts` and guarded in `main.tsx`. Demo-only guard; not production authorization. |
| AUD-02 | Medium | Existing pages still displayed text saying they were UI placeholders. | Fixed: updated shared heading to accurately describe frontend demo state. |
| AUD-03 | High | 53 top-level destinations represented by a mixture of dedicated UI and generic `RoleScreens` tables. | OPEN — replace remaining generic layouts with frame-specific pages. |
| AUD-04 | High | Authentication, invitations, TOTP MFA and bootstrap are simulated; no backend session or authorization. | OPEN — integrate authenticated server endpoints and permission checks. |
| AUD-05 | High | Data source activation, formulas, alerts, reports and evidence actions intentionally do not mutate backend data. | OPEN — API wiring, audit, quality gates and verification needed. |
| AUD-06 | Medium | Individual Figma frames include modal/error/empty/access-denied states not represented by every existing generic page. | OPEN — implement and test per-workflow states. |
| AUD-07 | Medium | Role previews are available only under Vite development mode. Their role selector does not confer permissions. | INTENTIONAL — remove all preview navigation from production flow. |
| AUD-08 | Medium | Responsive CSS is present, but rendering was not tested at mobile/tablet/desktop breakpoints. | OPEN — browser screenshot and keyboard/a11y validation. |
| AUD-09 | Medium | `main.tsx` still hosts dashboards and extensive conditional rendering despite component extraction. | OPEN — extract AppShell, DashboardPage and route components with tests. |
| AUD-10 | Medium | Detail and form screens use illustrative values; Figma pixel-level parity is not proven. | OPEN — screenshot compare and visual QA. |

## Recommended verification matrix
1. Onboarding at base path; development-only role skip and four role previews.
2. For each role: every sidebar link renders without crash, with correct heading and correct scope banner.
3. Negative route checks: Member must not open Admin create/invite/source forms; Team Leader must not open KPI definition or Admin transfer approval; Admin must not open Super Admin definition form.
4. Form behavior: required-field validation; cancellation; no network writes or credential collection by the prototype.
5. Alert transition integrity: Member only ACK, not RESOLVE; Team Leader resolution blocked until the server verifies mandatory follow-up + reason.
6. Quality classification: NO_DATA and STALE are not scored as poor performance.
7. Source activation gating and no plaintext secrets.
8. Evidence extension + 10 MB checks; no actual upload or public file link until secure backend exists.
9. Responsive visual and keyboard checks at 375px / 768px / 1440px.

## Verification notes
- Earlier commit `7b20d606319cdcbfcc58668be041743912769c95` CI run #95 completed successfully.
- New fixes require their own CI confirmation. This document does not claim browser rendering, end-to-end tests or pixel-level parity.
