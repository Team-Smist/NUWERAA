# NUWERAA Governance Clarification — Official Role Mapping (`Member 01 = Team Leader = Project Owner`)

**Effective / Recorded Date:** `2026-12-16`  
**Target MVP Delivery:** `02 January 2027`  
**Scope:** Project governance, role accountability, escalation, and communication across the `Team-Smist/NUWERAA` monorepo.

---

## 1. Official Role Mapping

In NUWERAA — SMIST, **Member 01**, **Team Leader**, and **Project Owner** are **three distinct responsibilities held by one person** (NOT three separate individuals, accounts, or approval identities):

| Role | Assigned Person | Distinct Responsibility Held by That Person |
|---|---|---|
| **Member 01** | Same person | Member 01 engineering ownership, including sole database implementation ownership (`prisma/schema.prisma`, invariant SQL, `prisma/migrations/`, shared DB fixtures), Tenant/Organization foundation, Demo 04 lead, and Customer Super Admin interface inside `apps/customer-web`. |
| **Team Leader** | Same person | Team coordination across Members 01–05, cross-member dependencies (`D-01`–`D-11`), technical integration, PR sequencing and integration readiness, progress tracking, blocker escalation, MVP delivery coordination, and engineering handover/evidence collection. |
| **Project Owner** | Same person | Overall project ownership, project-level direction, scope accountability, delivery oversight toward `02 January 2027`, and project-level decisions within the approved change-control process. |

---

## 2. Preserved Engineering Ownership & Reporting

- **Member 02–05 Technical Ownership Unchanged:**
  - **Member 02:** Shared customer `User` and platform `PlatformOperator` AuthN/AuthZ, Data Sources, Semantic Mapping, Quality Profiling, Support/Recovery, and Customer Admin interface (`apps/customer-web`).
  - **Member 03:** Deterministic KPI engine (`NUMERIC(20,6)`), targets, breaches, dashboards, configurable plans, PayHere billing/eligibility, and Customer Team Leader interface (`apps/customer-web`).
  - **Member 04:** Alert lifecycle, escalation, mandatory follow-up, notifications, PDF/CSV reports/exports, `AuditEvent` conventions/views, and Customer Member interface (`apps/customer-web`).
  - **Member 05:** Shared OpenAI adapter/fallback, advisory anomaly cues, worker/scheduler, runtime health/readiness, and Control Console (`apps/control-console`).
- **Communication & Escalation:** Members 02–05 report engineering progress through their assigned GitHub tracking issues and reviewed PRs per [Project Status Update Rules](../project-control/STATUS_UPDATE_RULES.md). Cross-member dependencies are coordinated by the Team Leader; project-level scope and delivery accountability rests with the Project Owner. Holding all three roles does **not** make Member 01 the sole implementer of Members 02–05's domains.

---

## 3. Authority Boundaries — Separation from Sponsor, Ring-0 & Independent Reviewers

Holding **Member 01 = Team Leader = Project Owner** does **not** grant permission to bypass technical, security, review, or change-control requirements, and does **not** merge that person's identity with separate governance authorities:

- **Sponsor:** Separate sponsor-level authority for sponsor-reserved gates (commercial/pricing `D-040`, permanent tenant deletion `D-035`, live PayHere charging `D-038`, production deployment/secrets `D-050`, and final Phase 5 release sign-off).
- **Ring-0 Workflow / GitHub Repository Administrator:** Protected Ring-0 paths (`.github/workflows/**`, `.agents/**`, `AGENTS.md`, `scripts/verify-*.mjs`, `scripts/run-disposable-db-tests.mjs`, `scripts/generate-project-status.mjs`, `docs/source-of-truth/**`, `docs/handovers/**`) remain governed by Sponsor / Ring-0 authorization rules and `D-056`.
- **Independent Reviewers / Security Approver / Multi-Agent Attestation Reviewers:** Author and reviewer separation of duties remains mandatory (`D-056`). Neither Project Owner nor Team Leader authority permits self-approval where independent review or security approval is required.

---

## 4. Documented Historical Terminology Note (Preserved Without Rewriting History)

- Earlier documents such as [DECISION_LOG_v1.8_AUTONOMOUS_GOVERNANCE_2026-12-08.md](../architecture/DECISION_LOG_v1.8_AUTONOMOUS_GOVERNANCE_2026-12-08.md) (line 7 `"Approver: Project Owner / Sponsor"` vs individual `D-053`–`D-057` `"Project Sponsor (Approved)"`) and [RELEASE_GATE_EVIDENCE.json](../project-control/RELEASE_GATE_EVIDENCE.json) (`"reviewed_by": "Team Lead / Project Owner"`) reflect historical wording from their respective dates and are preserved intact.
- Going forward from `2026-12-16`:
  - Any reference to **Member 01**, **Team Leader** (`Team Lead`), or **Project Owner** refers to the **same individual** acting in that specific capacity.
  - Any reference to **Sponsor** (`Project Sponsor`), **Ring-0 authorization**, or **Independent Reviewer** remains a separate governance role unless explicitly amended by a formal approved decision.
- All v1.2 architecture decisions, canonical v1.5 ERD (81 models, 29 enums), customer `User` vs platform `PlatformOperator` identity separation, server-side Role + Scope + Permission, default deny, MFA, tenant isolation, append-only `AuditEvent`, and the `02 January 2027` MVP target remain unchanged.
