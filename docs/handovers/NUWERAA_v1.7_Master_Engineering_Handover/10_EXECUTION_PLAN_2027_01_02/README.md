# NUWERAA — 02 January 2027 Working MVP Execution Pack

**Execution pack revision:** v1.1 (included in NUWERAA v1.7)  
**Prepared:** 06 December 2026  
**Target:** 02 January 2027  
**Baseline:** NUWERAA v1.7 Master Engineering Handover, approved v1.2 decisions, approved v1.5 canonical ERD and v1.6.1 governance baseline.

## Purpose

This pack turns the v1.7 work allocation into an evidence-driven delivery plan for the remaining 27 calendar days (07 December 2026–02 January 2027). It updates execution sequencing and member responsibilities only. It does not change approved product requirements, canonical data model, role powers, security rules or release gates.

## Files

1. `EXECUTION_CHARTER.md` — delivery principles, status vocabulary and Definition of Done.
2. `33_DAY_DELIVERY_ROADMAP.md` — replaced by a 27-day remaining-delivery roadmap; filename retained for compatibility.
3. `INTEGRATED_MVP_SCOPE.md` — role-based integrated acceptance scope.
4. `TEAM_WORKSTREAMS_AND_INTEGRATION.md` — database/auth foundations and five interface workstreams.
5. `PROJECT_INSTRUCTIONS_ADDENDUM.md` — append-only execution instructions.
6. `STATUS_AND_RISK_REGISTER_TEMPLATE.md` — daily evidence and blocker template.

## Authority

Approved requirements, canonical model, closed decisions and security constraints remain authoritative. v1.7 changes only work allocation and execution order. Where a new execution rule does not expressly change an approved requirement, the approved requirement controls.

## Snapshot caveat

The live repository was checked at main `128e764b44e3ccfa142475949cddd285bafd8fd8`, project-control generated at `2026-12-06T11:48:37.410Z`. This pack is static. Refresh live GitHub evidence daily. No source repository, database, migration, PR or issue was modified while building this ZIP.


## Detailed 15-demo build guides

The fifteen integrated MVP demos now have individual implementation guides under `11_FIFTEEN_MVP_DEMOS/`. Each guide includes objective, actors, dependencies, frontend screens/states, logical API contract examples, persistence ownership, step-by-step build instructions, security controls, tests, browser demo script, evidence checklist and Definition of Done. Read the index `11_FIFTEEN_MVP_DEMO_BUILD_GUIDES.md` in that folder. These are build/acceptance instructions, not evidence that the demos are implemented.
