# NUWERAA Version 1.3 import status

**Not yet imported into GitHub:** the full corrected source pack. This branch includes a verified-source importer in `scripts/import_v1_3.py`.

Source ZIP: `NUWERAA_Final_Blueprint_Pack_v1.3_Corrected_Review.zip`

Archive SHA-256: `75f993a3ca70c0823d8fa8e79a76b670571266893fe31a62c347258426a7ae6e`

The inspected archive contains **53 entries** (52 source files plus its manifest), including **40 PlantUML diagram sources**. The source manifest records `release_status = technically_validated_for_documentation_review_supervisor_approval_pending`, `uml_rendering_verified = false`, and `app_runtime_tested = false`.

Run from the repository root:

```bash
python3 scripts/import_v1_3.py /absolute/path/to/NUWERAA_Final_Blueprint_Pack_v1.3_Corrected_Review.zip
git add docs/canonical-v1.3/source
git commit -m "docs: import checksum-verified NUWERAA v1.3 source pack"
git push origin feat/fullstack-foundation-2026-10
```

The script refuses modified input and verifies the source manifest SHA-256 for every listed file. Do not replace historical v1.2 documents.
