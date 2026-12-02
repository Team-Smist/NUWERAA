# NUWERAA — Decision and Ownership Status Reconciliation

**Record:** NWR-ENG-STATUS-2026-12-02  
**Snapshot date:** 2 December 2026  
**Repository:** `Team-Smist/NUWERAA`  
**Purpose:** Prevent settled design decisions and completed repository work from being re-opened or repeated. This is a status/provenance index; the canonical decision text remains in [CONSOLIDATED_PROJECT_ENGINEERING_DECISIONS_v1.0.md](../architecture/CONSOLIDATED_PROJECT_ENGINEERING_DECISIONS_v1.0.md).

## 1. Operating rule

1. Treat approved Version 1.2 decisions, the canonical model, and the project-level design decisions below as settled.
2. Do not ask the project lead or members to re-approve the same design. Reopen only through explicit change control for a genuine contradiction, material security/data-integrity trade-off, destructive/irreversible action, production credential/deployment decision, or scope change.
3. Do not infer that design approval means implementation, SQL, migration, runtime, browser, or production verification is complete.
4. Before assigning work, inspect the live PR/commit and code state. Do not recreate a file, schema, API, ownership matrix, or feature that already exists.
5. Keep member ownership boundaries. A consolidated project decision does not transfer implementation ownership or fabricate an individual owner's formal approval.
6. Keep the existing `nuweraa` database untouched. Migration replay and tenant-integrity tests use a disposable PostgreSQL database.

## 2. Canonical approved decisions — do not reopen routinely

The following decisions are already recorded in `docs/architecture/CONSOLIDATED_PROJECT_ENGINEERING_DECISIONS_v1.0.md` (NWR-ENG-DEC-001, 2 December 2026; **APPROVED — DESIGN DECISIONS ONLY**):

| Decision | Settled direction | Status boundary |
|---|---|---|
| NWR-OWN-001 | 61 ownership edges use invariant-specific classification: FK ownership inheritance, cross-parent Organization consistency, cross-parent Tenant consistency, and separate Platform scope. No denormalized tenant columns, RLS or generic triggers. | Design approved; exact DB mechanism per invariant, SQL, runtime checks and tests remain implementation gates. |
| NWR-SUP-001 | SupportTicket tenant is derived through creator User → Organization → Tenant; INSERT/relevant UPDATE checks; ordinary ticket tenant immutable; same-tenant creator reassignment only via authorized/audited operation. | Design approved; Member 02 retains Support workflow/API implementation. |
| NWR-AUD-001 | Preserve v1.6.1 CUSTOMER / PLATFORM / SYSTEM actor/scope matrix, including SYSTEM optional initiating customer User; AuditEvent-specific checks/FKs/narrow mechanism, append-only behavior and independent audit read/export authorization. | Design approved; Member 01 owns actor/tenant integrity, Member 04 owns shared audit conventions/views/read-export; domain owners emit their own events. |
| NWR-REC-001 | Keep customer User and PlatformOperator recovery references separate; platform recovery action keys and separation-of-duties contract as recorded in the canonical decision register. | Design approved; Member 01 owns PlatformOperator identity records/provisioning; Member 05 owns platform auth/MFA/session/runtime authorization/recovery execution. |
| NWR-DB-001 | Keep the current canonical 81-model / 29-enum Prisma draft; do not invent operational uniqueness/index rules; preserve KPI, alert, evidence, PayHere and deletion invariants in the decision register. | Design approved; schema edits, DDL/SQL, migration generation/application and release are separately gated. |
| NWR-OWN-002 | Admin coverage delegation and absent/covering Admin assignment consistency are documented in `ADMIN_COVERAGE_DELEGATION_DECISION_v1.0.md`. | Design approved; implementation/database verification remains separate. |

**Important correction to historical wording:** the 61-edge register is an inventory and test obligation. Its earlier per-child-trigger wording is not a blanket implementation instruction. Apply the invariant-specific canonical disposition above and the relevant owner-specific specifications. Do not mechanically create 61 triggers.

## 3. Ownership review and PR provenance

The following is a snapshot from GitHub PR search and PR discussion/review records inspected on 2 December 2026. PR state and head SHA can change; the links are the evidence. “Merged” refers to the merged PR search result; open PRs are explicitly identified.

| PR | Subject / evidence | Observed repository state | Do not repeat |
|---|---|---|---|
| [#22](https://github.com/Team-Smist/NUWERAA/pull/22) | 24 organization-scoped composite relation fields across 13 child models. | Merged. | Do not recreate this composite-relation slice. Generated PostgreSQL DDL verification remains a separate gate. |
| [#43](https://github.com/Team-Smist/NUWERAA/pull/43) | Tenant-isolation correction register; 61 edges, 24 composite relations, SupportTicket and AuditEvent issues. | Merged. | Do not restart the correction-register discovery. |
| [#44](https://github.com/Team-Smist/NUWERAA/pull/44) | Member 01 correction plan; ownership allocations, six composite checks, two AdminCoverage checks, SupportTicket/AuditEvent/RecoveryCase boundaries. | Merged. | Do not ask Member 01 to repeat the same ownership-path analysis. |
| [#53](https://github.com/Team-Smist/NUWERAA/pull/53) | 156 relationship ownership matrix; 156/156 static relation reconciliation and 61-edge specification. | Merged. | Matrix construction/static reconciliation is completed; do not recreate it. It is not runtime DB proof. |
| [#54](https://github.com/Team-Smist/NUWERAA/pull/54) | Member 01 v1.1 ownership specification and cross-owner project design dispositions. Member 01 disposition, Member 05 RecoveryCase review and Member 04 AuditEvent review are recorded in its discussion/review history. | Merged. | Do not reopen the same design decisions or request the same approvals. |
| [#56](https://github.com/Team-Smist/NUWERAA/pull/56) | Member 03 ownership approval specification for OWN-029–033; Member 03 design approval recorded in PR discussion. | Merged. | Do not repeat Member 03 ownership classification. |
| [#57](https://github.com/Team-Smist/NUWERAA/pull/57) | Member 04 ownership specification for OWN-034–047; Member 04 submitted an APPROVED design-only review; Member 01 cross-owner disposition for OWN-038 is recorded. | Open at snapshot; review evidence exists. | Do not ask Member 04 to redo the completed design review. Check only the remaining PR synchronization/merge state before treating the PR artifact as integrated. |
| [#58](https://github.com/Team-Smist/NUWERAA/pull/58) | Member 05 AI ownership technical review for OWN-001–003; Member 01 comments identify the exact trigger-wording and branch-freshness reconciliation. | Merged according to merged PR search at snapshot. | Do not restart the technical-review topic; if its merged content conflicts with the canonical 61-edge register, resolve via a narrow documented correction, not a fresh ownership exercise. |
| [#55](https://github.com/Team-Smist/NUWERAA/pull/55) | Member 02 ownership specification for OWN-015–028 and OWN-059; Member 02 records APPROVED WITH CHANGES — DESIGN ONLY and exact conditions in PR discussion. | Open at snapshot; approval/conditions recorded in comments. | Do not repeat Member 02 discovery or ask for the same design approval. Check branch freshness/merge state and carry its recorded conditions forward. |
| [#59](https://github.com/Team-Smist/NUWERAA/pull/59) | Member 01 ownership-integrity approval pack; includes the consolidated project engineering decision register. | Open at snapshot; project-lead “Approved” comment recorded. | Do not recreate the decision register. Check integration/merge state only. |

This table deliberately distinguishes an owner disposition in a PR comment from a formal GitHub review approval. It does not upgrade a COMMENTED review to APPROVED or claim that an open PR is merged.

## 4. Current design status versus implementation status

| Area | Design status | Implementation / verification status |
|---|---|---|
| 156 relationship register and ownership matrix | Completed static documentation; PR #53 merged. | Static reconciliation only; PostgreSQL constraints and runtime tests are not thereby verified. |
| 61 ownership edges | Project-level invariant-specific design approved; owner-specific specifications/dispositions recorded. | Per-edge DB mechanisms, generated DDL, concurrency/rollback behavior and positive/negative database tests remain gated. |
| 24 composite relation fields | Implemented in Prisma by PR #22. | Generated SQL/FK behavior still requires disposable PostgreSQL verification. |
| SupportTicket tenant bridge | Approved NWR-SUP-001. | Member 02 Support workflow/API and transactional enforcement remain implementation work. |
| AuditEvent | v1.6.1 actor/scope contract preserved and NWR-AUD-001 approved. | Backend producers, DB enforcement, append-only privilege behavior, audit read/export tests remain to verify. |
| RecoveryCase platform boundary | NWR-REC-001 approved. | Member 05 runtime authorization/MFA/session/recovery execution remains implementation work. |
| Admin coverage delegation | NWR-OWN-002 approved design. | Runtime and database integrity tests remain implementation work. |
| Canonical Prisma schema | Existing 81-model / 29-enum draft remains the working canonical baseline. | Do not treat Prisma validate/generate as migration approval. Initial migration and disposable replay remain gated. |
| Local PostgreSQL | Docker/PostgreSQL and read-only `nuweraa_dev` inventory evidence recorded in the linked local handover. | App schema intentionally absent; no migration has been applied. |

## 5. What is actually next

Do **not** repeat:
- Docker installation/startup troubleshooting already closed by the 2 December verification evidence.
- The 156-pair relationship inventory or 61-edge ownership discovery.
- Member 01/02/03/04/05 design approval questions already recorded above.
- Re-authoring the consolidated project decision register.

Continue with the highest-value implementation work that consumes the settled contracts:

1. Inspect live `main`, relevant open PRs and current code before selecting a vertical slice.
2. Complete Member 01 trusted actor/tenant context and server-side default-deny authorization integration, without duplicating Member 05 platform authentication.
3. Keep Member 02/03/04/05 feature slices moving against the agreed contracts; do not block pure logic/UI work unnecessarily.
4. For database-dependent work, resolve only the remaining concrete schema-review items against NWR-ENG-DEC-001, inspect generated PostgreSQL DDL, and prepare disposable-database replay/tests.
5. Do not generate/apply migrations or alter the existing `nuweraa` database until the explicit migration gate is met.

## 6. Change control

A new decision request is justified only when:
- implementation evidence reveals a real contradiction with Version 1.2, the canonical ERD/model, or NWR-ENG-DEC-001;
- a material security or data-integrity trade-off cannot be resolved within the approved design;
- an irreversible/destructive operation or production credential/deployment decision is required; or
- the project scope is explicitly changed.

For routine implementation choices within the approved decisions, choose the safest compatible option, document the rationale, and proceed within the relevant member ownership boundary. Do not repeatedly ask the project lead to approve the same settled choice.
