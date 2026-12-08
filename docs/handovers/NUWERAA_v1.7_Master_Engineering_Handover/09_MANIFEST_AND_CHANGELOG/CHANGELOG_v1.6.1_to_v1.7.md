# Changelog — v1.6.1 to v1.7

## v1.7 — 06 December 2026

### Added
- v1.7 execution addendum describing the database-first / authentication-gated / five-interface delivery model.
- Dated live GitHub project-state snapshot at main `128e764b44e3ccfa142475949cddd285bafd8fd8`.
- Updated implementation matrix and GitHub baseline.
- Revised Member 01–05 work packs reflecting Phase A foundation ownership and Phase B interface assignments.
- Cross-member dependency register and existing PR/branch disposition register.
- Updated execution charter, integrated MVP scope, team workstreams and 27-day roadmap for 07 December 2026–02 January 2027.
- Preserved the separately uploaded execution pack v1.0 ZIP as an original source artifact.
- Updated package inventory, SHA-256 manifest and package audit.

### Updated execution allocation
- Member 01 becomes sole implementation owner for all database-definition/database-change artifacts.
- Member 02 becomes shared Authentication & Authorization implementation owner for customer and platform identity domains.
- After both Database and Authentication Handover Gates are accepted, Members 01–05 own Customer Super Admin, Customer Admin, Customer Team Leader, Customer Member and Control Console interfaces respectively.
- Existing domain accountability is retained; interface ownership does not transfer business-rule authority.
- Four customer role experiences remain in the existing Customer Web; Control Console remains the existing separate app.

### Updated delivery plan
- Replaced the former 33-day roadmap with a remaining 27-day roadmap from 07 December 2026 through 02 January 2027.
- Added explicit gate-slip recovery behavior and workload/cross-member blocker checkpoints.
- Prioritized secure vertical slices and browser verification.

### Preserved unchanged
- Approved v1.2 decisions and v1.5 canonical ERD/model.
- Original source archives from the v1.6.1 handover.
- Existing monorepo/application architecture and security safeguards.
- Existing developer `nuweraa` database and migration safety rules.
- Historical v1.6.1 documents and original execution pack v1.0 files remain in the package for provenance.

### Explicitly not performed
- No GitHub issue/PR/branch changes.
- PR #74 remains open/unmerged in the 06 December snapshot.
- No application source-code changes, database schema changes, migration generation/application or database operations.
- No production-readiness claim.


## v1.7.1 package supplement — 06 December 2026

### Added
- Full-detail implementation and acceptance guides for all 15 NUWERAA MVP demos.
- Demo index, dependency flow, ownership/delivery matrix and per-demo Definition of Done.
- Explicit mapping from the 15 demos into the remaining 27-day roadmap.
- Per-demo frontend screens/states, logical API contract examples, persistence/DB ownership notes, implementation steps, security controls, tests, browser walkthrough and evidence checklist.

### Clarifications
- API routes and repository paths in demo guides are logical/proposed examples; they must be verified against live main and agreed contracts before implementation.
- The guides are not evidence of completed features.
- Database and Authentication Handover Gates remain mandatory.
