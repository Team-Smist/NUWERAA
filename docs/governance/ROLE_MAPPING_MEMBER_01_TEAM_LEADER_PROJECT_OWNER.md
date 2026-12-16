# NUWERAA Governance Clarification — Official Role Mapping (`Member 01 = Team Leader = Project Owner`, No Separate Project Sponsor)

**Effective / Recorded Date:** `2026-12-16`  
**Target MVP Delivery:** `02 January 2027`  
**Scope:** Project governance, role accountability, approval authority, escalation, and communication across the `Team-Smist/NUWERAA` monorepo.

---

## 1. Official Role Structure — No Separate Project Sponsor

**NUWERAA has NO separate Project Sponsor role. No individual is appointed as Project Sponsor for this project.**

In NUWERAA — SMIST, **Member 01**, **Team Leader**, and **Project Owner** are **three distinct responsibilities held by one individual** (NOT three separate individuals, accounts, or approval identities, and there is no fourth person acting as Project Sponsor):

| Role | Assigned Person | Distinct Responsibility Held by That Person |
|---|---|---|
| **Member 01** | Same person | Member 01 bounded engineering ownership: sole database implementation ownership (`prisma/schema.prisma`, invariant SQL, `prisma/migrations/`, shared DB fixtures), Tenant/Organization foundation, Demo 04 lead, and Customer Super Admin interface inside `apps/customer-web`. |
| **Team Leader** | Same person | Team coordination across Members 01–05, cross-member dependencies (`D-01`–`D-11`), technical integration oversight, PR sequencing and integration readiness, progress tracking, blocker escalation, MVP delivery coordination, and engineering handover/evidence collection. |
| **Project Owner** | Same person | Overall project ownership, project scope and objectives, project-level decisions, delivery accountability toward `02 January 2027`, project-level approval decisions within the approved authority model, and escalation/resolution of project blockers. |

Active NUWERAA governance uses **Project Owner approval** for project-level decisions. Active documentation must not assume or require an unnamed, external, or separate Project Sponsor.

---

## 2. Preserved Engineering Ownership & Reporting

- **Member 02–05 Technical Ownership Unchanged:**
  - **Member 02:** Shared customer `User` and platform `PlatformOperator` AuthN/AuthZ, Data Sources, Semantic Mapping, Quality Profiling, Support/Recovery, and Customer Admin interface (`apps/customer-web`).
  - **Member 03:** Deterministic KPI engine (`NUMERIC(20,6)`), targets, breaches, dashboards, configurable plans, PayHere billing/eligibility, and Customer Team Leader interface (`apps/customer-web`).
  - **Member 04:** Alert lifecycle, escalation, mandatory follow-up, notifications, PDF/CSV reports/exports, `AuditEvent` conventions/views, and Customer Member interface (`apps/customer-web`).
  - **Member 05:** Shared OpenAI adapter/fallback, advisory anomaly cues, worker/scheduler, runtime health/readiness, and Control Console (`apps/control-console`).
- **Communication & Escalation:** Members 02–05 report engineering progress through their assigned GitHub tracking issues and reviewed PRs per [Project Status Update Rules](../project-control/STATUS_UPDATE_RULES.md). Cross-member dependencies are coordinated by the Team Leader; project-level scope and delivery accountability rests with the Project Owner. Holding **Member 01 = Team Leader = Project Owner** does **not** grant unrestricted implementation authority over Members 02–05's domains.

---

## 3. Authority Boundaries — Protected Controls Without a Sponsor Role

The absence of a Project Sponsor does **not** make protected technical, security, or repository operations unrestricted. Each control is governed by its actual authority type:

1. **Project-Level Decisions (`Project Owner approval`):**
   - Project scope, priorities, MVP delivery decisions, cross-member escalation resolution, and project-level sign-off (including Phase 5 release-assurance project sign-off) belong to the **Project Owner** within the approved governance model.
2. **GitHub / Repository Administration (External Platform Permission):**
   - Branch protection rulesets, repository settings, collaborator/admin permissions, and protected merge controls require actual GitHub repository administrator privileges. Project Owner status does **not** automatically grant GitHub administrator privileges or authorize `--admin` bypasses.
3. **Independent Review & Multi-Agent Attestation (`D-056` — Must Remain Independent):**
   - Author and reviewer separation of duties remains mandatory (`scripts/verify-pr-policy.mjs`). At least 3 independent reviewer `APPROVE` attestations (including `agent-03-technical-integration-lead`, `agent-09-application-security`, and `agent-15-qa-test-automation`, plus `agent-02` and `agent-07` for database paths) are required. Neither Project Owner nor Team Leader authority permits self-approval.
4. **Ring-0 Protected Files & Security Controls (Technical Change Control Required — `D-059`):**
   - Protected Ring-0 paths (`.github/workflows/**`, `.agents/**`, `AGENTS.md`, `scripts/verify-*.mjs`, `scripts/run-disposable-db-tests.mjs`, `scripts/generate-project-status.mjs`, `docs/source-of-truth/**`, `docs/handovers/**`) remain enforced by `scripts/verify-pr-policy.mjs` and `.github/workflows/policy-gate.yml`.
   - Per **`D-059`** (`2026-12-17`), **Member 01 (Team Leader / Project Owner)** is narrowly designated as the authorized **Human-Owner authority** for Ring-0 technical governance authorization in NUWERAA (empowered to grant or reject the required Human-Owner approval for Ring-0 changes, including `[RING0-BOOTSTRAP]` authorization).
   - This designation **never** bypasses `D-056`, independent reviews, security reviews, exact-tree attestations, CI gates, or branch protections, **never** infers or grants GitHub administrator permissions, and **never** automatically authorizes any Ring-0 PR without an explicit per-PR authorization bound to its exact commit SHA and source tree SHA.

### Technical Governance Follow-Up Items (Separately Approval-Gated)
- `AGENTS.md` (lines 74, 76), `scripts/verify-handover-gate.mjs` (line 43), and `scripts/verify-pr-policy.mjs` (line 101) are Ring-0 control-plane files that still contain `"Sponsor"` terminology. Updating their wording to **Project Owner** / **Ring-0 technical governance** requires a dedicated, separately approved `[RING0-BOOTSTRAP]` change.
- **PR #84 (`.github/workflows/ci.yml`):** Currently blocked in `Policy Gate` by (a) missing `docs/project-control/attestations/PR-84.json` and (b) Ring-0 control-plane protection on `.github/workflows/ci.yml` enforced by `scripts/verify-pr-policy.mjs` (`--bootstrap` / `[RING0-BOOTSTRAP]`).

---

## 4. Historical & Immutable Evidence Preservation

- Earlier documents and historical records—including [DECISION_LOG_v1.8_AUTONOMOUS_GOVERNANCE_2026-12-08.md](../architecture/DECISION_LOG_v1.8_AUTONOMOUS_GOVERNANCE_2026-12-08.md) (`2026-12-08`, `D-053`–`D-058` recorded under `"Project Sponsor"` wording), [DATABASE_HANDOVER_GATE_EVIDENCE_v1.7.md](../database/DATABASE_HANDOVER_GATE_EVIDENCE_v1.7.md) (`2026-12-08`), [EXECUTION_STATE.json](../project-control/EXECUTION_STATE.json) (`2026-12-13`), [RELEASE_GATE_EVIDENCE.json](../project-control/RELEASE_GATE_EVIDENCE.json), and immutable Ring-0 archives (`docs/source-of-truth/**`, `docs/handovers/NUWERAA_v1.7_Master_Engineering_Handover/**`)—are preserved without altering historical approvals, signatures, or timestamps.
- Historical `"Project Sponsor"` references in those preserved records are superseded as an active role by this `2026-12-16` governance clarification: **NUWERAA has one Project Owner (= Team Leader = Member 01) and no separate Project Sponsor.**
- All v1.2 architecture decisions, canonical v1.5 ERD (81 models, 29 enums), customer `User` vs platform `PlatformOperator` identity separation, server-side Role + Scope + Permission, default deny, MFA, tenant isolation, append-only `AuditEvent`, and the `02 January 2027` MVP target remain unchanged.
