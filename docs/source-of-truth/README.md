# NUWERAA source of truth

## Primary requirements source

`NUWERAA_Blueprint_Pack_v1.4.zip` is preserved byte-for-byte from the package supplied for this clean rebuild. It contains the carried-forward v1.2/v1.3 customer-role requirements, the v1.4 Control Layer additions, manifests and PlantUML source diagrams.

## Source precedence

1. Newest explicit project-owner/team decision, recorded in a versioned decision log.
2. The v1.4 Control Layer addendum for Control Layer scope, without silently rewriting historic decisions.
3. The closed and approved v1.2 decision groups.
4. The carried-forward v1.3 customer-role blueprints and decisions D-016–D-019.
5. Derived architecture/implementation documents, which must not create new policy.

## Status must be represented accurately

- v1.2 Decision Log: explicitly records 15 decision groups as approved by the project owner.
- v1.3 addendum: records project-user decisions D-016–D-019; its release metadata still identifies supervisor/team approval as pending.
- v1.4 addendum: records project-user decisions D-020–D-031; the v1.4 README/manifest say supervisor/team approval and external verification remain pending.
- The team may adopt this exact ZIP as its implementation source baseline. That adoption must not be misrepresented as a recorded supervisor sign-off unless separately documented.

## Integrity audit of the supplied archive

- 60 ZIP entries: 59 manifest-listed payload files plus the manifest.
- All 59 manifest-listed files exist and match their recorded byte counts and SHA-256 hashes.
- 42 standalone `.puml` files: 40 carried-forward v1.3 diagrams plus 2 v1.4 Control Layer diagrams.
- All 40 embedded v1.3 PlantUML blocks located in role/MFA documents have exact standalone-source matches.
- All 42 standalone files have exactly one `@startuml` and one `@enduml` marker.
- Static scan found no `<<includes>>` or `<<exclude>>` typo.
- PlantUML compilation/rendering and visual diagram review remain unverified, as stated by the source cross-validation reports.

## How to use the archive

Extract the archive without editing it. Work from copies of source diagrams when changes are required. Any approved diagram change must be versioned and propagated to the matching blueprint, diagram source, traceability and tests.
