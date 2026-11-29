# NUWERAA — Tenant Isolation Integrity Findings Register

**Review date:** 20 November 2026  
**Review type:** Static comparison of the two supplied files  
**Inputs:**
- `TENANT_ISOLATION_INTEGRITY_REVIEW.md` — v1.5 review with post-PR #22 addendum dated 19 November 2026
- `schema.prisma` — NUWERAA v1.5 initial physical-schema draft

**Boundary:** This register verifies the Prisma declarations against the supplied review document. It does not verify generated SQL, an applied migration, live PostgreSQL constraints, triggers, runtime authorization, or application query scoping. No schema or migration was modified.

## 1. Reconciliation summary

| Check | Review document | Actual schema | Result |
|---|---:|---:|---|
| Prisma models | 81 | 81 | PASS |
| Direct relations to parent models containing `organizationId` | 86 | 86 | PASS |
| Relations represented as organization-scoped composite FKs | 24 | 24 | PASS |
| Relations whose child has neither `organizationId` nor `tenantId` | 61 | 61 | PASS |
| Tenant-key-only child relation (`SupportTicket`) | 1 | 1 | PASS, with wording clarification |
| Composite parent key `@@unique([id, organizationId])` | Required on 4 parent models | Present on all 4 | PASS |
| Nullable-relation declarations | Not fully enumerated in the document | Compared across all 86 inventoried edges | PASS with `AuditEvent` caveat |

**Conclusion:** Every relation row in the supplied inventory maps to a relation declaration in `schema.prisma`. The 24 composite-FK declarations use the correct child fields and parent reference fields. The 61 ownership-chain relations remain single-column relations, exactly as the review document reports. No missing relation, incorrect parent model, or misspelled FK field was found in the 86-row inventory.

## 2. Detailed findings

| ID | Severity | Area | Finding | Evidence | Required action / disposition |
|---|---|---|---|---|---|
| F-01 | PASS | Relation inventory | All 86 relations listed across the three inventory groups exist in the schema. The relation field name, parent model, and child FK field(s) match. | Review document §§3–5. Schema comparison across 86 edges. | No correction required to the listed relation names or parent model names. |
| F-02 | PASS | Composite relations | All 24 candidate relations are declared as composite relations: child `(foreignKey, organizationId)` → parent `(id, organizationId)`. | Review document lines 24–51. Schema declarations: `AIInsight:219`; `OrganizationStructureDraft:277–278`; `CustomerInvitation:553–555`; `AdminCoverageAssignment:629`; `DataSource:676–677`; `ExportJob:879`; `AuditEvent:901`; `KPIDefinition:923`; `KPIAssignment:977–982`; `RootCauseCategory:1159`; `TeamActivity:1212–1214`; `OrganizationUnit:1349`; `Team:1371`. | No correction required to these 24 relation declarations. |
| F-03 | PASS | Parent composite uniqueness | All four referenced parent models define the required `@@unique([id, organizationId])` key. | `User:503`; `KPIDefinition:927`; `OrganizationUnit:1358`; `Team:1381`. | No correction required. This confirms Prisma-level target-key declarations, not that a database constraint has been installed. |
| F-04 | PASS | Nullable relation handling | For all 24 composite relations, nullable FK scalar fields have optional relation fields, and required FK scalar fields have required relation fields. The 61 single-column ownership-chain relations also have matching scalar/relation optionality. | Static check: 24 composite relations = 12 required and 12 optional; 61 ownership-chain relations = 41 required and 20 optional. No scalar/relation optionality mismatch found. | No general nullability correction identified. Review the specific `AuditEvent` composite-null case in F-05. |
| F-05 | HIGH — unresolved | `AuditEvent` nullable composite FK | `actorUserId` and `organizationId` are both nullable, and `userByActorUserId` is optional. A composite FK declaration alone does not enforce an all-or-none pair. Under PostgreSQL's usual `MATCH SIMPLE` FK behavior, a row with one component NULL can avoid the composite FK check. The schema also does not express the actor-domain rule or ensure that `tenantId` and `organizationId` identify the same tenant/organization pair. | `schema.prisma:886–904`, especially 888, 891, 892, 901, 903–904. Review document line 53 already calls for a coherent actor-domain/tenant-org rule. | Define the allowed field combinations for `CUSTOMER`, `PLATFORM`, and `SYSTEM` actors. Then enforce the approved rule with suitable database CHECK/trigger constraints (and service validation). Also enforce the approved `tenantId` ↔ `organizationId` consistency rule. Do not assume that the independent FKs establish this relationship. Inspect generated SQL before approval. |
| F-06 | HIGH — unresolved | 61 ownership-chain relations | All 61 relations exist, but each is still a single-column FK to the referenced row. The child contains neither `organizationId` nor `tenantId`; therefore the FK proves parent-row existence, not same-organization ownership across the full chain. | Review document lines 55–118. The 61 listed schema declarations were matched; all are single-column relations. | Treat these as unresolved database-enforcement work, not as missing or misspelled relations. Approve exact ownership paths and a database-side enforcement approach (e.g. carefully designed transaction-safe triggers or explicitly approved tenant-key design). Preserve the decision not to add tenant columns without approval. |
| F-07 | HIGH — unresolved | `SupportTicket` creator/tenant consistency | The two FKs exist independently: `SupportTicket.tenantId` → `Tenant.id`, and `SupportTicket.createdByUserId` → `User.id`. There is no declared FK/check/trigger connecting the ticket's tenant to the creator's `User.organizationId` → `Organization.tenantId`. A creator from another tenant could therefore satisfy both independent FK constraints unless another enforcement layer prevents it. | `schema.prisma:1562–1575`; `Organization.tenantId` is unique and references `Tenant.id` at `1315–1322`; `User.organizationId` references `Organization.id` at `445–454`. Review document lines 125–129, 152, and 187. | Enforce that `SupportTicket.tenantId` equals the `Tenant.id` reached through the creator's `User.organizationId` → `Organization.tenantId`. Use an approved database-side rule and retain backend authorization. |
| F-08 | LOW — documentation clarification | `SupportTicket` inventory row wording | The review document's `Existing key` value `tenantId` is the tenant-consistency key, not the FK scalar field for `userByCreatedByUserId`. The actual user relation uses `createdByUserId`. The table is not wrong if `Existing key` is read literally, but it can be mistaken for the relation's FK field. | Review document line 127; schema lines 1563–1574. | Rename or split the column, e.g. `Relation FK field = createdByUserId` and `Tenant consistency key = tenantId`. |
| F-09 | INFO — verification boundary | Physical database status | Both files describe a static Prisma-schema review. The supplied schema confirms declarations only; it does not prove that PostgreSQL has the expected FK constraints, nor that triggers or migrations have been applied. | Review document lines 8–10, 24, 180–191. No migration/SQL artifact was supplied for this comparison. | Before migration approval, generate and inspect SQL, replay it on a disposable PostgreSQL database, inspect installed constraints, and run the negative cross-tenant tests in the source review. |

## 3. Composite-FK and unique-key verification

All 24 listed relations use the correct ordered mapping:

`[childForeignKey, organizationId]` → `[id, organizationId]`

| Parent model | Required composite unique key | Schema location | Used by |
|---|---|---:|---|
| `User` | `@@unique([id, organizationId])` | 503 | User actor/creator/requester/target relations |
| `Team` | `@@unique([id, organizationId])` | 1381 | `CustomerInvitation.initialTeamId`, `KPIAssignment.targetTeamId`, `TeamActivity.teamId` |
| `KPIDefinition` | `@@unique([id, organizationId])` | 927 | `KPIAssignment.kpiDefinitionId` |
| `OrganizationUnit` | `@@unique([id, organizationId])` | 1358 | `KPIAssignment.targetOrganizationUnitId`, `OrganizationUnit.parentUnitId`, `Team.organizationUnitId` |

No composite relation in the 24-row inventory points to a missing parent unique key.

## 4. Nullability verification

| Group | Required relation | Optional relation | Scalar/relation mismatch |
|---|---:|---:|---:|
| 24 composite-FK relations | 12 | 12 | 0 |
| 61 ownership-chain relations | 41 | 20 | 0 |
| `SupportTicket` tenant-key-only case | 1 | 0 | 0 |
| **Total** | **54** | **32** | **0** |

The optional composite relations normally have a nullable business FK plus a non-null `organizationId`; this is structurally consistent with an optional relation. `AuditEvent` is the exception requiring a domain-level all-or-none rule because both components are nullable. Nullability alignment by itself does not enforce actor semantics or tenant/organization pairing.

## 5. Answers to the requested review questions

1. **Does the relation stated in the document exist in the schema?** Yes. All 86 inventory relations were found.
2. **Are field names correct?** Yes for all relation names, parent model names, and FK fields in the 24- and 61-row tables. In the `SupportTicket` row, `tenantId` is correctly the existing tenant key, but it is not the `createdByUserId` relation's FK field; clarify the column label.
3. **Is the relation composite or single-column?** The 24 child rows already carrying `organizationId` use composite relations. The 61 ownership-chain relations use single-column relations. `SupportTicket.createdByUserId` → `User.id` is also single-column; `tenantId` separately references `Tenant.id`.
4. **Does the parent have `@@unique([id, organizationId])`?** Yes, on `User`, `Team`, `KPIDefinition`, and `OrganizationUnit`.
5. **Are nullable fields handled correctly?** Scalar nullability matches relation optionality across all 86 inventoried edges. `AuditEvent` still needs an explicit actor-domain/all-or-none and tenant/organization consistency rule.

## 6. Approval gate

Do not treat the schema as migration-approved solely because the 24 composite Prisma declarations and parent unique keys are present. Before approval:

1. Decide and document the actor-domain and tenant/organization consistency rules for `AuditEvent`.
2. Approve and implement the `SupportTicket` creator-to-tenant consistency enforcement.
3. Approve the database enforcement method and ownership paths for the 61 single-column ownership-chain relations.
4. Generate and inspect the PostgreSQL migration SQL; verify installed constraints on a disposable database.
5. Run the two-organization negative-test matrix from the review document, including valid same-organization cases.

**Overall assessment:** The supplied review document accurately describes the current Prisma relation inventory and the 24 composite-FK declarations. The remaining concerns are not naming mismatches in those lists; they are the explicitly unresolved database-level ownership checks for the 61 ownership-chain edges, the `SupportTicket` creator/tenant relationship, and the special nullable actor/tenant semantics of `AuditEvent`.
