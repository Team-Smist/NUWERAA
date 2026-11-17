# NUWERAA UML Source Inventory and Validation

**Source:** `docs/source-of-truth/NUWERAA_Blueprint_Pack_v1.4.zip`  
**Status:** PlantUML code is carried-forward source; compilation/rendering and visual inspection are still open.

## Inventory

| Group | Count | Diagram types covered |
|---|---:|---|
| Super Admin | 11 | Use case, onboarding activity, invitation/source/coverage/Co-Super Admin/AI-draft sequences, logical core domain, data-source state, component, deployment |
| Admin | 9 | Use case, invitation activity, invite-member/KPI-target/transfer/coverage sequences, logical domain, transfer state, component |
| Team Leader | 10 | Use case, alert acknowledgement and root-cause activities, transfer/AI/My Performance sequences, logical domain, alert state, component, deployment |
| Member | 9 | Use case, invitation and alert activities, context/evidence and AI sequences, logical domain, alert state, component, deployment |
| Shared MFA | 1 | Invitation activation and login sequence |
| Control Layer v1.4 | 2 | Platform/customer boundary architecture and conceptual tenant lifecycle |
| **Total** | **42** | **40 carried-forward v1.3 + 2 v1.4** |

## Static checks performed

- 42/42 files have exactly one `@startuml` and one `@enduml` marker.
- 40/40 embedded UML blocks from the v1.3 role/MFA documents have exact standalone-file matches.
- No duplicate standalone diagram contents found.
- No `<<includes>>` or `<<exclude>>` typo detected.
- Manifest checksums validate every packaged diagram file.

## Validation still required

1. Run a real PlantUML compiler on all 42 files.
2. Render each diagram to SVG/PNG.
3. Visually inspect every diagram for readability, clipping, ambiguous connectors, actor/system boundaries, cardinality, state transitions and sequence order.
4. Review use-case `<<include>>`/`<<extend>>` semantics and arrow directions.
5. Compare role diagrams with the integrated v1.4 Control Layer contracts after integration design is complete.
6. Add detailed Control Layer workflows beyond the two high-level v1.4 diagrams. Exact diagrams must follow resolved requirements, not invented policy.

## Important interpretation

The core-domain and role-relevant class diagrams are **logical domain projections**, not a complete physical ERD or a final Prisma schema. The v1.4 source cross-validation report identifies the full cross-role merge into API/schema/role-specific UML as a remaining validation task.
