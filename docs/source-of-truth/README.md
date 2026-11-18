# NUWERAA source of truth

## Primary requirements source

`NUWERAA_Blueprint_Pack_v1.4.zip` is preserved byte-for-byte under this directory. It contains the carried-forward v1.2/v1.3 customer-role requirements, the v1.4 Control Layer additions, manifests and PlantUML source diagrams.

The detailed five-member allocation is based on the separately uploaded `NUWERAA_v1.4_Audited_Individual_Work_Distribution.docx`. Its source-derived, repository-readable transcription is [Audited Individual Full-Stack Work Distribution](../work-distribution/AUDITED_INDIVIDUAL_WORK_DISTRIBUTION.md). The original uploaded DOCX was inspected but is not stored as a binary file in this repository.

## Source precedence

1. Newest explicit project-owner/team decision, recorded in [the 18 November 2026 v1.4 finalization decision log](../architecture/DECISION_LOG_v1.4_FINALIZATION_2026-11-18.md).
2. The v1.4 Control Layer addendum for Control Layer scope, without silently rewriting historic decisions.
3. The closed and approved v1.2 decision groups.
4. The carried-forward v1.3 customer-role blueprints and decisions D-016–D-019.
5. The audited work-distribution document for implementation ownership and hand-offs, without overriding product requirements.
6. Derived architecture/implementation documents, which must not create new policy.

## Status must be represented accurately

- v1.2 Decision Log: explicitly records 15 decision groups as approved by the project owner.
- v1.3 addendum: records project-user decisions D-016–D-019; its release metadata still identifies supervisor/team approval as pending.
- v1.4 addendum: records project-user decisions D-020–D-031; the original v1.4 source ZIP is preserved unchanged. Its own release metadata records the approval status at the time that archive was produced; the later 18 November 2026 project-team approval report is recorded separately as D-052.
- The 18 November 2026 finalization log records D-032–D-052, including explicit decisions on v1.4 open items. The team reported that supervisor/team approval was formally given; meeting minutes or signed evidence were not attached, so repository wording records this as user-reported.
- CL-OPEN-03 (complete retention schedule), CL-OPEN-09 (commercial values/tax treatment), CL-OPEN-10 (production hosting/providers/runbook) remain partially deferred. CL-OPEN-12 remains a verification gate.
- The uploaded audited work distribution explicitly says it is a revised implementation-planning proposal, not supervisor approval, and does not claim implementation or testing.
- The team has reported formal supervisor/team approval of the consolidated v1.4 architecture and audited work distribution. Until minutes, an approval email or signed record is attached, describe that status as user-reported rather than independently evidenced.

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
