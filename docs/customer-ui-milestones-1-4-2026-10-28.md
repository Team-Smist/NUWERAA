# NUWERAA Frontend UI Milestones 1–4 — Implementation and Verification Ledger
Date: 2026-10-28
Branch: `feat/fullstack-foundation-2026-10`

## Scope and ground truth
Reviewed four Figma role dashboards and current React code. Figma references:
- Super Admin: `Z7dMVqIO9LiQPDqOGBSWYm:2:2`
- Admin: `rLML6tdNrbH5qMTjDVtLv9:3:2`
- Team Leader: `p1oi6QBhf5ERxr495yXHMc:7:31`
- Member: `yNFaQZP47mLWuKeusogqPK:23:87`

This report distinguishes **implemented changes**, **automatic checks added**, and **checks successfully executed**. Only observed browser-run results may establish responsive or screenshot parity.

## 1. Figma parity
- **Implemented:** Restored Team Leader workspace activity and mandatory follow-up tables with action links; restored Member follow-up to My Next Actions.
- Previous work restored KPI status choices, Team Leader trend and Member KPI row design.
- **Open:** Need reference-image-to-app screenshot comparisons per frame. Exact typography, assets, spacing, card geometry, colors and visual states are not yet certified. Several destinations remain generic `RoleScreen` previews, not complete Figma copies.

## 2. Responsive design
- **Implemented:** Existing breakpoints 720px and 1100px, overflow wrappers and additional Team Leader table CSS.
- **Automated check:** `scripts/verify-customer-viewports.mjs` covers 1440×900, 768×1024 and 375×812 plus screenshots; `scripts/verify-customer-interactions.mjs` checks navigation and horizontal overflow across all 57 top-level role destinations at each viewport.
- **Open:** Confirm browser CI completes successfully, inspect images and fix identified geometry differences.

## 3. Interaction completeness
- **Automated check added:** Sidebar link availability, 1 canonical heading, development route guard, AI Insights opening, mobile sidebar toggle/dismissal, selected forms' required-field validation, and absence of network mutations from UI previews.
- **Open:** Not all Figma state frames (empty, loading, error, disabled, success, permissions) are implemented. Backend actions intentionally remain non-submitting. No claim that every button is functionally complete.

## 4. Frontend tests
- **Implemented:** `.github/workflows/customer-browser-qa.yml` to install Playwright + Chromium, run Vite and browser QA scripts, and publish screenshots/results as build artifacts.
- Repository foundation CI already checks typecheck/build/tests but **cannot** alone establish browser visual parity.
- **Open:** Browser job successful completion, screenshot review, accessibility checks with real assistive tech/axe, integration/E2E with authenticated backend, and optional visual-regression baselines.

## NUWERAA invariants preserved
Authorization requires Role + Scope + Permission at backend/API/query. All action previews identify non-submission. NO_DATA/STALE are input-quality conditions; WARNING/CRITICAL do not imply TARGET_MISSED. AI explanations are advisory only. Team Leader transfers remain requests for Admin review; Members cannot resolve alerts.

## Local commands
```bash
npm run dev:customer
# In another terminal, after installing Playwright + Chromium
node scripts/verify-customer-viewports.mjs
node scripts/verify-customer-interactions.mjs
```

Do not mark any of milestones 1–4 'fully verified' before receiving and reviewing actual browser-run evidence.
