"""
Discovery module for scanning, unzipping, deduplicating, and categorizing PlantUML diagrams.
"""
import os
import glob
import hashlib
import zipfile
import tempfile
from dataclasses import dataclass
from typing import List, Optional, Set


@dataclass
class DiscoveredDiagram:
    file_path: str
    relative_path: str
    filename: str
    role: str
    sha256: str
    content: str


class DiagramDiscoverer:
    PREFIX_ROLE_MAP = [
        ("01_super_admin", "Super Admin"),
        ("02_admin", "Admin"),
        ("03_team_leader", "Team Leader"),
        ("04_member", "Member"),
        ("super_admin", "Super Admin"),
        ("superadmin", "Super Admin"),
        ("team_leader", "Team Leader"),
        ("teamleader", "Team Leader"),
        ("admin", "Admin"),
        ("member", "Member"),
        ("user", "Member"),
    ]

    def __init__(self, temp_dir: Optional[str] = None):
        self.temp_dir = temp_dir or tempfile.mkdtemp(prefix="puml_extract_")

    def detect_role(self, path: str, content: str) -> str:
        filename = os.path.basename(path).lower()

        # 1. Check filename prefix (most authoritative)
        for prefix, role_name in self.PREFIX_ROLE_MAP:
            if filename.startswith(prefix):
                return role_name

        # 2. Check parent folder hierarchy
        lower_path = path.lower().replace("\\", "/")
        parts = lower_path.split("/")
        for part in reversed(parts[:-1]):
            cleaned = part.strip()
            for key, role_name in self.PREFIX_ROLE_MAP:
                if key == cleaned or cleaned.startswith(key):
                    return role_name

        # 3. Check filename contents
        for key, role_name in self.PREFIX_ROLE_MAP:
            if key in filename:
                return role_name

        # 4. Check diagram content
        lower_content = content.lower()
        if "super admin" in lower_content or "sa_usecases" in lower_content:
            return "Super Admin"
        if "team leader" in lower_content:
            return "Team Leader"
        if "admin" in lower_content:
            return "Admin"
        if "member" in lower_content:
            return "Member"

        return "General"

    def discover(self, input_target: str) -> List[DiscoveredDiagram]:
        discovered: List[DiscoveredDiagram] = []
        seen_hashes: Set[str] = set()

        if not os.path.exists(input_target):
            raise FileNotFoundError(f"Input path does not exist: {input_target}")

        # Check if input is a zip file
        if zipfile.is_zipfile(input_target) or input_target.lower().endswith(".zip"):
            extract_folder = os.path.join(self.temp_dir, os.path.splitext(os.path.basename(input_target))[0])
            os.makedirs(extract_folder, exist_ok=True)
            with zipfile.ZipFile(input_target, 'r') as zf:
                zf.extractall(extract_folder)
            input_target = extract_folder

        # If it's a single file
        if os.path.isfile(input_target):
            if input_target.lower().endswith((".puml", ".plantuml")):
                diagram = self._process_file(input_target, os.path.dirname(input_target))
                if diagram and diagram.sha256 not in seen_hashes:
                    discovered.append(diagram)
                    seen_hashes.add(diagram.sha256)
            return discovered

        # If it's a directory, walk recursively
        base_dir = os.path.abspath(input_target)
        for root, _, files in os.walk(base_dir):
            for file in sorted(files):
                if file.lower().endswith((".puml", ".plantuml")):
                    full_path = os.path.join(root, file)
                    diagram = self._process_file(full_path, base_dir)
                    if diagram and diagram.sha256 not in seen_hashes:
                        discovered.append(diagram)
                        seen_hashes.add(diagram.sha256)

        return sorted(discovered, key=lambda d: d.filename)

    def _process_file(self, full_path: str, base_dir: str) -> Optional[DiscoveredDiagram]:
        try:
            with open(full_path, "r", encoding="utf-8", errors="replace") as f:
                content = f.read()

            sha256 = hashlib.sha256(content.encode("utf-8")).hexdigest()
            filename = os.path.basename(full_path)
            rel_path = os.path.relpath(full_path, base_dir)
            role = self.detect_role(full_path, content)

            return DiscoveredDiagram(
                file_path=os.path.abspath(full_path),
                relative_path=rel_path,
                filename=filename,
                role=role,
                sha256=sha256,
                content=content
            )
        except Exception as e:
            print(f"Error reading {full_path}: {e}")
            return None
