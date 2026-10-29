"""
Manifest Generator for Batch Diagram Generation.
Produces generation_manifest.json cataloging all diagrams, statuses, artifacts, and hashes.
"""
import os
import json
from datetime import datetime, timezone
from typing import List, Dict, Any


class ManifestGenerator:
    """Generates generation_manifest.json."""

    def __init__(self):
        pass

    def generate(self, batch_results: List[Dict[str, Any]], output_path: str) -> str:
        os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)

        counts = {
            "total": len(batch_results),
            "success": sum(1 for r in batch_results if r["status"] == "SUCCESS"),
            "blocked_by_integration": sum(1 for r in batch_results if r["status"] == "BLOCKED_BY_INTEGRATION"),
            "success_with_warnings": sum(1 for r in batch_results if r["status"] == "SUCCESS_WITH_WARNINGS"),
            "failed": sum(1 for r in batch_results if r["status"] == "FAILED"),
            "skipped_unchanged": sum(1 for r in batch_results if r["status"] == "SKIPPED_UNCHANGED")
        }

        manifest_data = {
            "project": "NUWERAA — AI-Enabled Unified Multi-Source KPI Dashboard Platform",
            "organization": "University of Moratuwa, Department of Information Technology",
            "team": "Team SMIST",
            "version": "1.2",
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "summary_counts": counts,
            "diagrams": batch_results
        }

        with open(output_path, "w", encoding="utf-8") as f:
            json.dump(manifest_data, f, indent=2)

        return output_path
