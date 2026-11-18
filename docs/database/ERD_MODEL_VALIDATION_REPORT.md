# NUWERAA v1.5 - Canonical Master ERD | Model Validation Report

**Validation type:** static logical-model and render validation  
**Status:** PASS for the listed structural checks; the user approved this logical model as the Prisma derivation baseline on 18 November 2026.

## Inventory

- Entities: **81**
- Relationships in register: **156**
- Diagram sheets: **10 pages** (one overview + nine domain sheets)
- Editable diagrams.net (draw.io) sheets: **10**

## Static checks performed

| Check | Result | Notes |
|---|---|---|
| All relationship endpoints exist in the entity inventory | PASS | No missing endpoint names. |
| Every declared FK has a mapped parent entity and parent-child relationship-register pair | PASS | 100% FK-pair coverage in the static inventory. |
| Duplicate relationship pairs | PASS | No duplicate parent-child entries. |
| Customer scope assignment model | PASS | `RoleAssignment` + `RoleAssignmentScope`; no `ScopeAssignment` entity. |
| Tenant-to-Organization binding | PASS | Unique `Organization.tenantId` represents the 1:1 binding. |
| Customer/platform identity separation | PASS | `User` and `PlatformOperator` have separate role, invitation, MFA and session models. |
| Explicit typed comment/evidence parents | PASS | Alert, KPIObservation or TeamActivity; exactly-one-parent CHECK. |
| Data Source access scope | PASS | OrganizationUnit XOR Team; no individual-user grant. |
| KPI target/status separation | PASS | Effective-dated target, observation, status and breach are separate entities. |
| KPI formula semantic indirection | PASS | Formula version references SemanticVariable through `KPIFormulaVariable`. |
| Alert/root-cause/follow-up separation | PASS | One current root-cause and follow-up record per Alert. |
| Recovery model | PASS | Separate optional RecoveryCase and single-use RecoveryAction. |
| Audit model | PASS | One append-only AuditEvent for CUSTOMER / PLATFORM / SYSTEM. |
| Obsolete 46-model schema reused | PASS | Not used as the model source. |
| PDF render | PASS | Ten pages rendered with the PDFium/Poppler-backed render utility and visually inspected. |

## Review notes / constraints for implementation

1. Translate the logical CHECK constraints and temporal uniqueness rules into PostgreSQL migration SQL. Important cases include active RoleAssignment uniqueness, one active Team Leader assignment, one primary active TeamMembership, exactly-one target/scope/recipient/actor references, and one current root-cause/follow-up record per Alert.
2. Enforce tenant ownership consistency across all references. For example, a parent OrganizationUnit, Team, User, KPI and DataSource referenced from a child row must belong to the same Organization/Tenant. A plain FK by ID alone does not enforce every tenant-boundary invariant.
3. Enforce the OrganizationUnit hierarchy against cross-organization parent links and cycles.
4. Enforce effective-dated configuration selection in services/queries: KPI definitions, formula versions, targets, mappings, RoleAssignments and Admin coverage.
5. Enforce alert transition rules, resolution reason/follow-up completion, escalation timing and actor scope in backend transaction paths.
6. Enforce D-033 suspended-tenant read-only visibility/masking on API/query/serializer/export/worker paths. The ERD does not replace these authorization rules.
7. Keep D-035 irreversible deletion execution blocked until the complete retention and legal-hold policy is approved.
8. Validate the PayHere account-specific recurring-payment and webhook behavior before production activation; the ERD stores provider references and verified event metadata only.

## Not tested / not claimed

- The ERD artifact itself does not include or validate the physical Prisma schema or migrations.
- No runtime database constraints, API authorization, frontend behavior, worker processing, payment integration or malware-scanning flow was executed.
- No application compile, integration, performance, penetration or end-to-end tests were run.
- This artifact is not evidence of implementation completion or supervisor sign-off.
