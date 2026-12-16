# NUWERAA — Version 1.3 Consolidated Blueprint Pack (Technical Review Candidate)

**Release status:** TECHNICALLY VALIDATED FOR DOCUMENTATION REVIEW; **supervisor/team approval pending**.  
**Date:** 19 October 2026.  
**Organization/project:** NUWERAA — SMIST, University of Moratuwa.  
**Implementation/test status:** Requirements and static text/UML-source consistency only. No software, runtime authorization, hosted MFA, AI adapter, Figma parity or application security tests have been executed by this package audit. PlantUML compiler rendering **not verified** in this environment.

## Source of truth and approvals

1. Latest explicit project-user direction recorded in `NUWERAA_00_Decision_Log_v1.3_Addendum.md` (`NUW-D-016`–`NUW-D-019`).
2. `NUWERAA_00_Decision_Log_v1.2.md` — immutable historical **15 closed** Version 1.2 decision groups, retained **byte-for-byte** from input v1.3 ZIP.
3. `NUWERAA_00_Cross_Role_Canonical_Model.md` — harmonized four-role schema and workflow rules.
4. Four Version 1.3 role blueprints and supporting MFA and AI specifications.
5. Standalone PlantUML diagrams extracted from the corresponding embedded source. Earlier v1.2 archive remains separate.

Do **not** treat user approval of new requirements as verified supervisor endorsement, regulatory certification or proof the software has been built. The new features are separately approved by project-user instruction, while the consolidated v1.3 release still awaits team/supervisor review.

## New/updated Version 1.3 decisions

| Decision | Status | Behavior |
|---|---|---|
| `NUW-D-016` | User-approved | Time-bounded scoped Temporary Admin Coverage for existing Admins; no impersonation or Super Admin elevation |
| `NUW-D-017` | User-approved | Team Leader's own separately assigned personal KPI dashboard, no automatic Team aggregation |
| `NUW-D-018` | User-approved | Co-Super Admin invitation after initial launch, **same canonical Super Admin role and permissions** |
| `NUW-D-019` | User-approved | AI-assisted dynamic OrganizationUnit/Team hierarchy **proposal only**, Super Admin reviewed/validated explicit save |

## Find documents

| Document | Purpose |
|---|---|
| `NUWERAA_00_Cross_Role_Canonical_Model.md` | Shared roles, authorization, KPI, alert, AI and organization model |
| `NUWERAA_00_Decision_Log_v1.2.md` | Unmodified historical baseline |
| `NUWERAA_00_Decision_Log_v1.3_Addendum.md` | Version-controlled approvals and limits |
| `NUWERAA_00_MFA_Activation_And_Recovery_v1.3.md` | Invitation, 24h token, TOTP enrollment, six-digit verification, recovery and tests |
| `NUWERAA_00_AI_Capability_Matrix_v1.3.md` | All-role AI functions, structure drafting, allowed data and negative tests |
| `NUWERAA_01_Super_Admin_Blueprint_v1.3.md` | First/bootstrap versus Co, AI structure creation, temporary coverage and governance |
| `NUWERAA_02_Admin_Blueprint_v1.3.md` | Delegated effective scope, personal TL KPI assignment, scoped AI and tests |
| `NUWERAA_03_Team_Leader_Blueprint_v1.3.md` | `TL-F-120`–`TL-F-125`, `TL-UI-021`, own KPI auth and tests |
| `NUWERAA_04_Member_Blueprint_v1.3.md` | Original v1.2 Member role preserved plus AI/MFA safety clarifications |
| `NUWERAA_v1.3_diagrams/` | 40 standalone PlantUML source diagrams plus diagram index |
| `NUWERAA_v1.3_Cross_Validation_Report.md` | Findings, checks and unverified gates |
| `NUWERAA_v1.3_Manifest.json` | Current file inventory, byte counts and SHA-256 hashes |

**Manual organization setup remains mandatory fallback** if AI is absent; it is never a requirement to have AI enabled before onboarding can proceed. All four roles require completed MFA; no self-service MFA-disable option. Super Admin recovery is operator-assisted. The original deployment bootstrap is not a runtime application permission shared through Co-Super Admin accounts.

## Verification and implementation limits

Checks validate static source and permissions alignment, manifest checksums, source/extracted UML parity, role-feature references and internal links. They do not compile PlantUML because no compiler was available, nor execute APIs, enforce permissions on a running backend, validate cryptography or confirm AI-provider safety. Those gates are explicitly open in the cross-validation report. Figma requires a separate update for `TL-UI-021` and Co-Super Admin/AI-structure designs; it is not included in this documentation ZIP.
