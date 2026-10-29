#!/usr/bin/env python3
"""
NUWERAA — Automated PlantUML to Editable Lucidchart Diagram Generator
Batch execution CLI and automation workflow engine.
"""
import os
import sys
import json
import argparse
from typing import List, Dict, Any, Optional

# Add the repository root to sys.path when invoked as `python scripts/generate_diagrams.py`.
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.dirname(SCRIPT_DIR)
if REPO_ROOT not in sys.path:
    sys.path.insert(0, REPO_ROOT)

from puml_lucid_automation.src.discovery.discoverer import DiagramDiscoverer
from puml_lucid_automation.src.parser.puml_parser import PlantUMLParser
from puml_lucid_automation.src.layout.layout_engine import LayoutEngine
from puml_lucid_automation.src.lucid_integration.lucid_standard_import import LucidStandardImportGenerator
from puml_lucid_automation.src.lucid_integration.drawio_exporter import DrawioExporter
from puml_lucid_automation.src.lucid_integration.lucid_api_client import LucidApiClient
from puml_lucid_automation.src.preview.vector_renderer import VectorSvgRenderer
from puml_lucid_automation.src.preview.rasterizer import DiagramRasterizer
from puml_lucid_automation.src.validation.semantic_validator import SemanticValidator
from puml_lucid_automation.src.validation.layout_validator import LayoutValidator
from puml_lucid_automation.src.reporting.manifest_generator import ManifestGenerator
from puml_lucid_automation.src.reporting.report_generator import ReportGenerator
from puml_lucid_automation.src.semantic_model.models import ConversionStatus


class BatchDiagramGenerator:
    """Orchestrates batch parsing, layout, export, validation, and reporting."""

    def __init__(self, output_base: str, lucid_token: Optional[str] = None, force: bool = False):
        self.output_base = os.path.abspath(output_base)
        self.force = force
        self.lucid_token = lucid_token

        # Subdirectories
        self.manifest_dir = os.path.join(self.output_base, "manifests")
        self.reports_dir = os.path.join(self.output_base, "reports")
        self.import_specs_dir = os.path.join(self.output_base, "import_specs")
        self.previews_dir = os.path.join(self.output_base, "previews")
        self.cache_file = os.path.join(self.output_base, "cache.json")

        for d in [self.manifest_dir, self.reports_dir, self.import_specs_dir, self.previews_dir]:
            os.makedirs(d, exist_ok=True)

        # Core Engines
        self.discoverer = DiagramDiscoverer()
        self.parser = PlantUMLParser()
        self.layout_engine = LayoutEngine()
        self.lucid_generator = LucidStandardImportGenerator()
        self.drawio_exporter = DrawioExporter()
        self.api_client = LucidApiClient(token=lucid_token)
        self.svg_renderer = VectorSvgRenderer()
        self.rasterizer = DiagramRasterizer()
        self.semantic_validator = SemanticValidator()
        self.layout_validator = LayoutValidator()
        self.manifest_gen = ManifestGenerator()
        self.report_gen = ReportGenerator()

        self.cache = self._load_cache()

    def _load_cache(self) -> Dict[str, Any]:
        if os.path.exists(self.cache_file) and not self.force:
            try:
                with open(self.cache_file, "r", encoding="utf-8") as f:
                    return json.load(f)
            except Exception:
                return {}
        return {}

    def _save_cache(self) -> None:
        try:
            with open(self.cache_file, "w", encoding="utf-8") as f:
                json.dump(self.cache, f, indent=2)
        except Exception as e:
            print(f"Warning: Failed to save cache: {e}")

    def run(self, input_target: str, role_filter: Optional[str] = None) -> List[Dict[str, Any]]:
        print(f"\n=======================================================")
        print(f"NUWERAA Automated UML Diagram Generator")
        print(f"Input Target: {input_target}")
        print(f"Output Base : {self.output_base}")
        print(f"Lucid Auth  : {'Configured' if self.api_client.is_authenticated() else 'None (Generating Import-Ready Packages)'}")
        print(f"=======================================================\n")

        # Step 1: Discover
        discovered = self.discoverer.discover(input_target)
        if role_filter and role_filter.lower() != "all":
            discovered = [d for d in discovered if d.role.lower() == role_filter.lower()]

        total_files = len(discovered)
        print(f"Discovered {total_files} diagrams to process.\n")

        results: List[Dict[str, Any]] = []

        # Step 2: Batch Process
        for idx, d in enumerate(discovered, 1):
            file_base = os.path.splitext(d.filename)[0]

            # Check cache for idempotency
            if not self.force and d.filename in self.cache:
                cached_entry = self.cache[d.filename]
                if cached_entry.get("sha256") == d.sha256:
                    print(f"[{idx:>2}/{total_files}] (SKIPPED) {d.filename:<60} | Unchanged")
                    cached_entry["status"] = ConversionStatus.SKIPPED_UNCHANGED.value
                    results.append(cached_entry)
                    continue

            try:
                # 2.1 Parse
                diagram = self.parser.parse(d.filename, d.content, d.role)

                # 2.2 Layout
                self.layout_engine.apply_layout(diagram)

                # 2.3 Export Lucid Standard Import package (.lucid)
                lucid_path = os.path.join(self.import_specs_dir, f"{file_base}.lucid")
                self.lucid_generator.generate_package(diagram, lucid_path)

                # Also save raw document.json for transparency and direct inspection
                doc_json = self.lucid_generator.build_document_json(diagram)
                json_path = os.path.join(self.import_specs_dir, f"{file_base}.json")
                with open(json_path, "w", encoding="utf-8") as jf:
                    json.dump(doc_json, jf, indent=2)

                # 2.4 Export Draw.io XML (.drawio)
                drawio_path = os.path.join(self.import_specs_dir, f"{file_base}.drawio")
                self.drawio_exporter.export(diagram, drawio_path)

                # 2.5 Render Visual Previews
                svg_path = os.path.join(self.previews_dir, f"{file_base}.svg")
                self.svg_renderer.render_to_file(diagram, svg_path)

                png_path = os.path.join(self.previews_dir, f"{file_base}.png")
                self.rasterizer.render_diagram_to_png(diagram, png_path)

                # 2.6 Validate
                sem_report = self.semantic_validator.validate(diagram, doc_json)
                layout_report = self.layout_validator.audit_layout(diagram)

                # 2.7 Lucid Live Upload (if token available)
                api_result = self.api_client.upload_document(lucid_path, diagram.name)
                status = api_result["status"]
                edit_url = api_result["edit_url"]

                status_str = status.value if hasattr(status, "value") else str(status)

                rel_lucid = os.path.relpath(lucid_path, self.output_base).replace("\\", "/")
                rel_drawio = os.path.relpath(drawio_path, self.output_base).replace("\\", "/")
                rel_svg = os.path.relpath(svg_path, self.output_base).replace("\\", "/")
                rel_png = os.path.relpath(png_path, self.output_base).replace("\\", "/") if os.path.exists(png_path) else None

                entry = {
                    "filename": d.filename,
                    "role": d.role,
                    "diagram_type": diagram.diagram_type.value,
                    "status": status_str,
                    "editable_link": edit_url,
                    "lucid_package_path": rel_lucid,
                    "drawio_spec_path": rel_drawio,
                    "svg_preview_path": rel_svg,
                    "png_preview_path": rel_png,
                    "sha256": d.sha256,
                    "entities_count": len(diagram.entities),
                    "relationships_count": len(diagram.relationships),
                    "completeness_score": sem_report.completeness_score,
                    "validation": sem_report.to_dict(),
                    "layout_audit": layout_report
                }

                self.cache[d.filename] = entry
                results.append(entry)

                print(f"[{idx:>2}/{total_files}] Processed: {d.filename:<55} | {status_str:<22} | Score: {sem_report.completeness_score * 100:.0f}%")

            except Exception as e:
                err_entry = {
                    "filename": d.filename,
                    "role": d.role,
                    "diagram_type": "UNKNOWN",
                    "status": ConversionStatus.FAILED.value,
                    "editable_link": None,
                    "sha256": d.sha256,
                    "error": str(e)
                }
                results.append(err_entry)
                print(f"[{idx:>2}/{total_files}] FAILED   : {d.filename:<55} | Error: {e}")

        # Step 3: Write Manifest and Report
        manifest_file = os.path.join(self.manifest_dir, "generation_manifest.json")
        self.manifest_gen.generate(results, manifest_file)

        report_file = os.path.join(self.reports_dir, "generation_report.md")
        self.report_gen.generate(results, report_file)

        self._save_cache()

        print(f"\n=======================================================")
        print(f"Batch Processing Completed!")
        print(f"Total Diagrams  : {len(results)}")
        print(f"Manifest Saved  : {manifest_file}")
        print(f"Report Saved    : {report_file}")
        print(f"=======================================================\n")

        return results


def main():
    parser = argparse.ArgumentParser(description="NUWERAA PlantUML to Editable Lucidchart Diagram Generator")
    parser.add_argument("--input", "-i", default="docs/architecture/canonical-v1.2/NUWERAA_v1.2_diagrams", help="Path to .puml files, folder, or zip archive")
    parser.add_argument("--output", "-o", default="puml_lucid_automation/output", help="Output directory for generated artifacts")
    parser.add_argument("--role", "-r", default="all", help="Filter by role: 'Super Admin', 'Admin', 'Team Leader', 'Member', or 'all'")
    parser.add_argument("--force", "-f", action="store_true", help="Force rebuild of diagrams ignoring cache")
    parser.add_argument("--lucid-token", "-t", default=None, help="Lucidchart OAuth 2.0 Bearer token for direct API document creation")

    args = parser.parse_args()

    runner = BatchDiagramGenerator(
        output_base=args.output,
        lucid_token=args.lucid_token,
        force=args.force
    )
    runner.run(args.input, role_filter=args.role)


if __name__ == "__main__":
    main()
