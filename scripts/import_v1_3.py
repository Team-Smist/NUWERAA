#!/usr/bin/env python3
"""Import the original NUWERAA corrected Version 1.3 archive without changing source bytes."""
import hashlib
import json
import pathlib
import sys
import zipfile

EXPECTED_ARCHIVE_SHA256 = "75f993a3ca70c0823d8fa8e79a76b670571266893fe31a62c347258426a7ae6e"
PREFIX = "NUWERAA_Final_Blueprint_Pack_v1.3/"
DESTINATION = pathlib.Path(__file__).resolve().parents[1] / "docs" / "canonical-v1.3" / "source"

def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python3 scripts/import_v1_3.py /path/to/NUWERAA_Final_Blueprint_Pack_v1.3_Corrected_Review.zip")
    archive_path = pathlib.Path(sys.argv[1])
    digest = hashlib.sha256(archive_path.read_bytes()).hexdigest()
    if digest != EXPECTED_ARCHIVE_SHA256:
        raise SystemExit(f"Unexpected source ZIP SHA-256: {digest}; refusing to import")
    with zipfile.ZipFile(archive_path) as archive:
        files = {info.filename[len(PREFIX):]: archive.read(info)
                 for info in archive.infolist()
                 if not info.is_dir() and info.filename.startswith(PREFIX)}
    if len(files) != 53:
        raise SystemExit(f"Expected 53 pack entries; got {len(files)}")
    manifest = json.loads(files["NUWERAA_v1.3_Manifest.json"])
    if manifest.get("version") != "1.3" or len(manifest.get("files", [])) != 52:
        raise SystemExit("Unexpected manifest version or file count")
    for entry in manifest["files"]:
        path = entry["file"]
        if path not in files:
            raise SystemExit(f"Missing manifest entry: {path}")
        content = files[path]
        if len(content) != entry["bytes"] or hashlib.sha256(content).hexdigest() != entry["sha256"]:
            raise SystemExit(f"Checksum/size mismatch: {path}")
    # Verify all data before writing; reject path traversal and overwrite.
    for path in files:
        target = (DESTINATION / path).resolve()
        if not target.is_relative_to(DESTINATION.resolve()):
            raise SystemExit("Unsafe archive path")
        if target.exists():
            if target.read_bytes() != files[path]:
                raise SystemExit(f"Refusing to replace existing edited source: {target}")
    for path, content in files.items():
        target = DESTINATION / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)
    print(f"Imported and verified {len(files)} source files into {DESTINATION}")

if __name__ == "__main__":
    main()
