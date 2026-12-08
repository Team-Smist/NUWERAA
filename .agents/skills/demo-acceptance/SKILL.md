---
name: demo-acceptance
description: >-
  End-to-end acceptance verification for all 15 NUWERAA v1.7 MVP demos against running API, Customer Web, Control Console, disposable PostgreSQL, synthetic D-051 datasets, live browser flows, and audit logs. Use before promoting any feature or demo to Demo Ready.
---
# Demo Acceptance Verification (v1.7 — 15 MVP Demos)

Verify that an implemented vertical slice passes its authoritative demo guide before marking it `Verified` or `Demo Ready`.

## Authoritative Sources
- `docs/handovers/NUWERAA_v1.7_Master_Engineering_Handover/11_FIFTEEN_MVP_DEMOS/README_15_DEMO_BUILD_GUIDES.md`
- `docs/handovers/NUWERAA_v1.7_Master_Engineering_Handover/11_FIFTEEN_MVP_DEMOS/15_DEMO_OWNERSHIP_AND_DELIVERY_MATRIX.md`
- Target guide: `DEMO_01` through `DEMO_15` in `11_FIFTEEN_MVP_DEMOS/`
- `10_EXECUTION_PLAN_2027_01_02/INTEGRATED_MVP_SCOPE.md` and `EXECUTION_CHARTER.md`

## Prerequisites
- Confirm required Phase A gates (**Database Handover Gate** by Member 01; **Authentication Handover Gate** by Member 02) are accepted for all database-dependent demos (`DEMO_04`–`DEMO_15`; `DEMO_02`–`DEMO_03` close the Auth gate). Any pre-gate prototype must be labelled non-acceptance.
- Verify demo-guide logical routes/DTOs against live `main` and `packages/shared`.
- Use synthetic D-051 datasets only (Retail & Supermarket primary E2E domain + 7 other synthetic domains; never real personal/healthcare data).

## Verification Steps

1. **Workspace & Build Sanity:** Run `npm run db:validate`, `npm run typecheck`, `npm run build`, and `npm test` on the exact target branch/commit.
2. **Disposable Database & Runtime Readiness:** Confirm API connects to disposable PostgreSQL (never `nuweraa`), `/api/v1/health/live` returns `200`, and `/api/v1/health/ready` truthfully reflects real DB/worker dependencies (`DEMO_01`, `DEMO_14`).
3. **End-to-End Browser Walkthrough:** Start `api` (`3000`), `customer-web` (`5173`), and `control-console` (`5174`). Execute the exact walkthrough in `DEMO_XX`:
   - Verify real network requests succeed with zero uncaught console errors or Vite `@nuweraa/shared` import errors.
   - Verify deterministic KPI calculations (`NUMERIC(20,6)` / 2-decimal display), `NO_DATA`/`STALE` vs `WARNING`/`CRITICAL`, `OPEN → ACKNOWLEDGED → RESOLVED` with mandatory follow-up, and advisory AI labeling/fallback.
4. **Negative & Boundary Checks:** Run `security-verification` checks required by `DEMO_XX` (unauthorized role denial, cross-tenant isolation, `User` vs `PlatformOperator` separation, and `D-033` suspended masking/blocking where applicable).
5. **Audit & Operational Evidence:** Inspect generated `AuditEvent` rows (`v1.6.1`, masked metadata) and structured API/worker logs.
6. **Sign-Off Record:** Complete the Mandatory Completion Report and `DEMO_XX` Definition of Done checklist before promoting status from `Code Complete` → `Verified` → `Demo Ready`.
