# Architecture Documentation

Use the preserved v1.4 source pack and the recorded decision logs as requirements sources. The following derived engineering documents organize the clean rebuild without modifying closed decisions:

- [Master Architecture Baseline](MASTER_ARCHITECTURE_BASELINE.md) – application boundaries, domain modules, security, tenant model and five-member ownership.
- [Finalization Decision Log v1.4 (`D-032`–`D-052`)](DECISION_LOG_v1.4_FINALIZATION_2026-11-18.md) – confirmed 18 November 2026 architecture, tenancy, MFA recovery, PayHere billing, data-quality, KPI precision and AI safety decisions.
- [Open Decisions v1.4](OPEN_DECISIONS_v1.4.md) – current status of CL-OPEN-01 through CL-OPEN-12 and related decisions.
- [Repository and Specification Gap Register](REPOSITORY_AND_SPEC_GAP_REGISTER.md) – latest verified repository gaps and acceptance gates.
- [Dependency-Ordered Implementation Plan](IMPLEMENTATION_SEQUENCE.md) – source/governance, architecture, ERD, infrastructure, security, parallel feature implementation and release validation.
- [Implementation Readiness and Parallelization](IMPLEMENTATION_READINESS_AND_PARALLELIZATION_2026-11-19.md) – 19 November 2026 assessment of whether the five members can start full parallel feature implementation and the bounded work that can proceed now.
- [Database-First, Five-Interface Engineering Operating Model](ENGINEERING_OPERATING_MODEL_DATABASE_FIRST_FIVE_INTERFACES.md) – project-owner-directed parallel Member 01 database and Member 02 authentication foundations, the five post-handover full-stack workstreams, continuous integration and recurring working-feature demonstrations.
- [Official Role Mapping (`Member 01 = Team Leader = Project Owner`)](../governance/ROLE_MAPPING_MEMBER_01_TEAM_LEADER_PROJECT_OWNER.md) – `2026-12-16` governance clarification unifying Member 01, Team Leader, and Project Owner under one individual while preserving Member 02–05 ownership and Sponsor/Ring-0/independent-reviewer separation.
- [Policy-Governed Zero-Touch Autonomous Engineering Decision Log v1.8 (`D-053`–`D-058`)](DECISION_LOG_v1.8_AUTONOMOUS_GOVERNANCE_2026-12-08.md) – sponsor-approved 08 December 2026 autonomous governance envelopes, Ring-0 controls, tree-hash PR attestations and non-delegable sponsor gates.

These are derived engineering documents. They do not supersede original v1.2/v1.3/v1.4 sources, do not reopen closed decisions and do not claim runtime validation or implementation completion. The newer operating-model and v1.8 governance documents record the explicit project-owner-directed changes to database implementation ownership, interface delivery allocation and machine-enforced execution envelopes; all unchanged canonical requirements, security controls and release gates remain controlling. Supervisor/team approval provenance remains as recorded in the source-of-truth register.
