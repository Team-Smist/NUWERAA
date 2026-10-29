# NUWERAA — Chart Fidelity Audit (2026-10-28)

Scope: Frontend chart-bearing role frames in Figma and React customer web on `feat/fullstack-foundation-2026-10`. This is a **design-content and source-implementation audit**, not pixel-difference certification.

## Reviewed Figma frames

| Role / screen | Figma reference | Observed chart/data UI | Current implementation | Status |
|---|---|---|---|---|
| Super Admin — Overview | `Z7dMVqIO9LiQPDqOGBSWYm:2:2` | KPI status distribution: status bars / trend / donut selector; status counts 76/18/9/6/4, plus explanatory indicators | `KpiStatusChart` supports bars, donut and illustrative trend. Counts revised to reference | Implemented; screenshot parity not tested |
| Admin — Overview | `rLML6tdNrbH5qMTjDVtLv9:3:2` | KPI status distribution and management priorities; sample 24/8/3/2/1 | Chart replaces old list and retains priorities | Implemented; chart *appearance* not certified |
| Team Leader — Workspace | `p1oi6QBhf5ERxr495yXHMc:7:31` | 12-period performance trend, activity and follow-up tables, action queue | 12-period trend chart with simple illustrative values; queues remain simplified | Partial fidelity |
| Team Leader — Team Performance | `p1oi6QBhf5ERxr495yXHMc:7:161` | KPI monitoring table and status summary (7/2/1/1/1) | Existing generic content and My Performance chart; exact table/status cards not verified | OPEN |
| Member — Dashboard | `yNFaQZP47mLWuKeusogqPK:23:87` | Four individual KPI performance rows; next actions | Replaced inappropriate donut with KPI rows/status badges | Implemented; pixel parity not tested |
| Member — KPI History | `yNFaQZP47mLWuKeusogqPK:23:430` | Period-stamped observation history and quality/version interpretation; not necessarily a plotted line | History list and supplementary line chart (clearly illustrative) | Partial fidelity |
| Team Leader — My Performance | Team Leader design's My Performance frame | Read-only KPI records, status counts and authorization | My Performance includes supplementary trend with sample data | Partial fidelity |

## Material findings

1. The prior blanket chart injection incorrectly replaced Member dashboard's KPI rows with a donut. **Fixed.**
2. The prior Super Admin chart used different status counts than the examined reference frame. **Fixed to 76 / 18 / 9 / 6 / 4.**
3. A status trend created from scaled status counts is *not* historical observation data. The UI labels it illustrative and must not be used as a real analytics result. **Backend integration remains necessary.**
4. Missing/STALE KPI observations must never be bridged into a single continuous performance line; current chart segment handling now preserves gaps.
5. Exact Figma visual parity needs Figma frame screenshots, browser screenshots of the rendered app at the same geometry, and comparison of chart size, typography, axes, colors, spacing, and controls. **Not verified.**
6. Header, legends, responsive overflow and accessibility require browser checks at 1440, 768 and 375 pixels. **Not verified.**
7. Avoid treating status WARNING/CRITICAL as synonymous with TARGET_MISSED.

## Pending visual and interaction QA

- Run `npm run dev:customer` and `node scripts/verify-customer-viewports.mjs` after local Playwright installation.
- Capture each chart-bearing route, not dashboards alone, at 1440 × 900, 768 × 1024 and 375 × 812.
- Compare 1440px screenshot with corresponding Figma frame, then document explicit pixel/geometry differences before any claim of exact visual parity.
- Confirm bars/donut/trend controls, screen-reader titles, legend labels, empty-data and no-data behavior.
