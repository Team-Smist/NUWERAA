# Architecture Documentation

Use the preserved v1.4 source pack and the recorded decision log as requirements sources. The following derived engineering documents organize the clean rebuild without modifying closed decisions:

- [Master Architecture Baseline](MASTER_ARCHITECTURE_BASELINE.md) – application boundaries, domain modules, security, tenant model and five-member ownership.
- [Open Decisions v1.4](OPEN_DECISIONS_v1.4.md) – current status of CL-OPEN-01 through CL-OPEN-12 and related decisions.
- [Repository and Specification Gap Register](REPOSITORY_AND_SPEC_GAP_REGISTER.md) – latest verified repository gaps and acceptance gates.
- [Dependency-Ordered Implementation Plan](IMPLEMENTATION_SEQUENCE.md) – source/governance, architecture, ERD, infrastructure, security, parallel feature implementation and release validation.
- [Implementation Readiness and Parallelization](IMPLEMENTATION_READINESS_AND_PARALLELIZATION_2026-11-19.md) – 19 November 2026 assessment of whether the five members can start full parallel feature implementation and the bounded work that can proceed now.
- [Database-First, Five-Interface Engineering Operating Model](ENGINEERING_OPERATING_MODEL_DATABASE_FIRST_FIVE_INTERFACES.md) – project-owner-directed parallel Member 01 database and Member 02 authentication foundations, the five post-handover full-stack workstreams, continuous integration and recurring working-feature demonstrations.

These are derived engineering documents. They do not supersede original v1.2/v1.3/v1.4 sources, do not reopen closed decisions and do not claim runtime validation or implementation completion. The newer operating-model document records the explicit project-owner-directed change to database implementation ownership and interface delivery allocation; all unchanged canonical requirements, security controls and release gates remain controlling. Supervisor/team approval provenance remains as recorded in the source-of-truth register.
