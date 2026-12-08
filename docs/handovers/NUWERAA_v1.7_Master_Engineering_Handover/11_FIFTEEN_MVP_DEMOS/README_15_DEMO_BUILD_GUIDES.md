# NUWERAA — 15 Integrated MVP Demonstration Build Guides

**Added in:** v1.7.1 package supplement  
**Target:** Integrated, demonstrable MVP by 02 January 2027  
**Purpose:** Build NUWERAA as fifteen demonstrable increments, with complete frontend, backend, persistence, authorization, tests and browser evidence. These are not fifteen mockups or slide demonstrations.

## How to use this pack

1. Read `00_START_HERE/NUWERAA_v1.7_EXECUTION_ADDENDUM.md` and the approved requirements first.
2. Read the relevant demo guide and trace every requirement to the canonical role blueprint, Control Layer baseline, decision log and ERD.
3. Verify actual repository paths, package scripts, current API routes and contracts against live `main`. API examples in these guides are logical proposals only.
4. Respect Phase A/Phase B: Member 01 database sole ownership; Member 02 shared AuthN/AuthZ; full database-dependent role-interface demos after both handover gates are accepted.
5. Build each demo as a vertical slice. Attach actual commit/PR, commands, test results, disposable DB evidence and browser proof.
6. Do not mark a demo Verified or Demo Ready from a static screen, mock, merged PR or green CI alone.

## Demo sequence

| # | Demo | Primary owner | Key dependency |
|---:|---|---|---|
| 01 | [Application Shell & Runtime Health](DEMO_01_Application_Shell_and_Runtime_Health.md) | Member 05 (shell/operations) with all interface owners | Existing monorepo setup; current package scripts; API health/readiness contract; actual PostgreSQL connectivity; worker/scheduler contract |
| 02 | [Customer Identity, Session & MFA](DEMO_02_Customer_Identity,_Session_and_MFA.md) | Member 02 (shared AuthN/AuthZ owner) | Database Handover Gate; agreed M01/M02 actor, credential, invitation, MFA and session persistence contract; approved MFA v1 |
| 03 | [Platform Operator Identity & MFA](DEMO_03_Platform_Operator_Identity_and_MFA.md) | Member 02 (shared AuthN/AuthZ owner) | Database and Auth handover contracts; #45 ownership reconciliation (v1 |
| 04 | [Tenant / Organization Onboarding](DEMO_04_Tenant_-_Organization_Onboarding.md) | Member 01 (tenant/org domain and DB owner) | Database Handover Gate; PlatformOperator AuthN/AuthZ; Tenant lifecycle and Organization canonical rules; provisioning idempotency; subscription eligibility contract |
| 05 | [User Invitation & Team Membership](DEMO_05_User_Invitation_and_Team_Membership.md) | Member 02 identity/invitation | Customer identity + MFA; tenant/org structure; DB/Auth handover gates; role/scope matrix; invitation v1 |
| 06 | [Data Source Registration](DEMO_06_Data_Source_Registration.md) | Member 02 data-source domain and Customer Admin interface | Database/Auth gates; #40 shared data-source contract disposition; #50 runtime follow-up; source grants/secrets/audit contract |
| 07 | [Data Upload & Quality Validation](DEMO_07_Data_Upload_and_Quality_Validation.md) | Member 02 data ingestion/quality | Data Source Registration; approved file types/size limits; data retention and staging contract; DB/Auth gates; M01 schema ownership |
| 08 | [Semantic Field Mapping](DEMO_08_Semantic_Field_Mapping.md) | Member 02 semantic mapping | Validated active Data Source and accepted import batch; approved semantic variable catalog; DB/Auth gates; #40 shared mapping logic |
| 09 | [Deterministic KPI Calculation](DEMO_09_Deterministic_KPI_Calculation.md) | Member 03 KPI domain | Active validated source + accepted data batch + active semantic mapping; canonical KPI model; DB/Auth gates; #36 merged KPI foundation and #46 follow-up |
| 10 | [Role/Scope-aware KPI Dashboard](DEMO_10_Role-Scope-aware_KPI_Dashboard.md) | Member 03 KPI/dashboard | Customer auth/MFA; tenant/org/team model; deterministic KPI observations; database and auth gates; canonical role blueprints |
| 11 | [Alert Creation & Acknowledgement](DEMO_11_Alert_Creation_and_Acknowledgement.md) | Member 04 Alert domain | KPIBreach from Demo 09; role/scope auth; Alert lifecycle contract; #37 review corrections; #48 delegate increment; audit boundary |
| 12 | [Follow-up & Mandatory Resolution](DEMO_12_Follow-up_and_Mandatory_Resolution.md) | Member 04 Alert/follow-up | Demo 11 acknowledged Alert; follow-up contract; audit; worker/scheduler readiness; approved UTC timing/escalation rules |
| 13 | [Reports & Audit Evidence](DEMO_13_Reports_and_Audit_Evidence.md) | Member 04 reports/exports/audit views | Real KPI/source/alert data; audit event conventions; role/scope; storage/download boundary; export policy (including sync/async threshold and link expiry) from approved blueprint |
| 14 | [Control Console Operations & Platform Health](DEMO_14_Control_Console_Operations_and_Platform_Health.md) | Member 05 platform operations | PlatformOperator identity/MFA; tenant lifecycle and provisioning; real API/DB/worker/scheduler health; audit; approved Control Layer v1 |
| 15 | [Integrated End-to-End MVP Demonstration](DEMO_15_Integrated_End-to-End_MVP_Demonstration.md) | Team Lead coordinates | Demos 01–14 accepted to the extent included in agreed MVP scope; Database and Auth gates accepted; integrated environment reproducible; no critical security/data-integrity blockers |

## Integration path

```mermaid
flowchart TD
  D1[01 App Shell & Runtime Health] --> D2[02 Customer Identity & MFA]
  D1 --> D3[03 Platform Identity & MFA]
  D2 --> D4[04 Tenant / Organization Onboarding]
  D3 --> D4
  D4 --> D5[05 Invitations & Team Membership]
  D5 --> D6[06 Data Source Registration]
  D6 --> D7[07 Upload & Quality Validation]
  D7 --> D8[08 Semantic Mapping]
  D8 --> D9[09 Deterministic KPI Calculation]
  D9 --> D10[10 Role / Scope KPI Dashboard]
  D9 --> D11[11 Alert Creation & Acknowledgement]
  D11 --> D12[12 Follow-up & Mandatory Resolution]
  D12 --> D13[13 Reports & Audit Evidence]
  D3 --> D14[14 Control Console Operations & Health]
  D13 --> D15[15 Integrated End-to-End MVP]
  D14 --> D15
  D10 --> D15
```

## Acceptance statuses

- **Not Started:** no implementation evidence.
- **In Progress:** implementation underway; acceptance not met.
- **Code Complete:** committed implementation exists; integrated verification remains.
- **Verified:** applicable automated tests and runtime checks passed with evidence.
- **Demo Ready:** integrated browser walkthrough passed repeatably.
- **Blocked:** dependency prevents progress; owner, impact, next action and due date recorded.

## Important planning constraint

The 15-demo sequence is an acceptance and integration map, not an instruction to build all 15 strictly serially. Demos 01–03 and bounded contract/pure-logic tasks can proceed in parallel where ownership permits. Demos requiring protected persisted data are gated by the Database and Authentication Handover Gates. The 27-day roadmap remains the schedule authority; if scope does not fit, narrow optional breadth and disclose limitations without cutting security/data-integrity controls.

## Source authority

These guides are execution instructions derived from the approved v1.3 customer role blueprints, v1.4 Control Layer requirements, MFA Activation and Recovery contract, canonical model and v1.7 work distribution. Where a guide is more general than an approved source, the approved source wins. The guides do not approve new permissions, schema changes, routes or lifecycle states.
