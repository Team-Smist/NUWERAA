# NUWERAA Clean Rebuild – Repository and Specification Gap Register

**Audit date:** 18 November 2026  
**Repository:** Team-Smist/NUWERAA  
**Scope:** Read-only source/repository review; no runtime build, DB migration, PlantUML render or security test is claimed.

## 1. Repository state verified

- Repository is private; default branch is `main`.
- Clean scaffold was merged through PR #13 (`chore: initialize clean NUWERAA project baseline`).
- The source ZIP is stored at `docs/source-of-truth/NUWERAA_Blueprint_Pack_v1.4.zip` on `main`.
- Main contains initial directories for `apps/api`, `apps/customer-web`, `apps/control-console`, `packages/shared`, `prisma`, `docs` and `tests`.
- Those app/package folders are README placeholders, not runnable applications.
- The clean-rebuild branch predates the later source-ZIP addition; new feature branches must be based on current `main`.
- `main` has no branch protection / required status checks enabled at audit time.
- No current CI workflow is present in the clean tree; no open PR was present at audit time.

## 2. Priority findings

| Priority | Finding | Required correction / gate |
|---|---|---|
| P0 | Source ZIP had no source index or extracted-reference navigation. | Preserve archive unchanged; add source index, manifest-validation record and diagram inventory. |
| P0 | v1.4 Control Layer is not fully propagated into the four customer-role blueprints, detailed API contracts, complete database model and all affected role UML. | Create integrated cross-layer contracts; do not silently modify carried-forward source diagrams. |
| P0 | Tenant-to-Organization mapping/cardinality is not physically specified. | Record explicit relationship decision before Prisma schema/migrations. |
| P0 | Platform Role + Scope + Permission remains open (`CL-OPEN-02`). | Do not implement speculative platform permissions. |
| P0 | Tenant suspended visibility/masking details remain open (`CL-OPEN-01`). | Keep gate policy fail-closed; finalize field categories before enabling read-only data paths. |
| P1 | No canonical Prisma schema/migration workflow exists in clean baseline. | Produce integrated ERD and one schema/migration stream after design review. |
| P1 | No runnable backend/frontend manifests or root scripts exist. | Approve toolchain/versions; add reproducible workspace manifests and scripts. |
| P1 | No Docker Compose database or environment template exists in clean baseline. | Add documented local PostgreSQL environment after port/version/user choices are confirmed. Never commit secrets. |
| P1 | No automated CI/test workflow exists in clean baseline. | Add schema validation, typecheck, build, unit/integration tests and PR checks after commands exist. |
| P1 | `main` has no required review/status protection. | Configure PR-only merge, required review(s) and required CI after workflow is stable. |
| P1 | Control Layer v1.4 supplies only high-level architecture and conceptual tenant lifecycle diagrams. | Add detailed platform use cases, operator invitation/MFA, onboarding/provisioning, subscription/payment, support/recovery, deletion and audit workflows after open decisions are resolved. |
| P2 | UML source is present in ZIP but is not compiled/rendered. | Compile and visually inspect all 42 diagrams; update source/report only after results are recorded. |
| P2 | Figma work is explicitly deferred by source pack. | Do not treat missing Figma parity as a v1.4 failure; schedule later if required. |
| P2 | Stale member branches remain in the remote repository. | Freeze them as historical; create new member branches only from current `main`. Delete old branches only by explicit team decision. |

## 3. UML validation evidence

- ZIP manifest: 59/59 listed files verified against byte count and SHA-256.
- Standalone PlantUML files: 42.
- Embedded v1.3 PlantUML blocks: 40; all 40 matched an exact standalone file.
- All 42 standalone diagrams contain exactly one `@startuml` and one `@enduml` marker.
- Static scan found no `<<includes>>` or `<<exclude>>` typo.
- No duplicate standalone diagram contents were found.
- Actual PlantUML compilation/rendering was not run. Static markers/parity do not prove compiler success or visual correctness.

## 4. Source-version / approval interpretation

- v1.2 decision log states 15 groups were approved by the project owner on 16 October 2026.
- v1.3 records project-user decisions D-016–D-019 and explicitly leaves supervisor/team approval pending.
- v1.4 records project-user decisions D-020–D-031. Its README/manifest/cross-validation report say the consolidated pack is for review and supervisor/team approval/external verification remain pending.
- The team may select this exact ZIP as its implementation source baseline. Do not report formal supervisor sign-off unless separately evidenced.

## 5. No implementation claims

The clean scaffold currently has no runnable customer app, control console, API implementation, canonical Prisma schema, migrations, database service, tests or CI. A README placeholder is not a working application. This audit does not claim compilation, rendering, runtime security, payment-provider eligibility or deployment success.
