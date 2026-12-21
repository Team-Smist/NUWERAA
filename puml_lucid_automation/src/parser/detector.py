"""
Diagram type detector using PlantUML syntax tokens and filename heuristics.
"""
import re
from typing import Tuple
from ..semantic_model.models import DiagramType


class DiagramTypeDetector:
    @classmethod
    def detect(cls, filename: str, content: str) -> Tuple[DiagramType, float]:
        """
        Returns (DiagramType, confidence_score 0.0-1.0)
        """
        clean_content = "\n".join(
            line for line in content.splitlines()
            if not line.strip().startswith("'") and not line.strip().startswith("/'")
        )
        lower_content = clean_content.lower()
        lower_filename = filename.lower()

        scores = {
            DiagramType.USE_CASE: 0.0,
            DiagramType.ACTIVITY: 0.0,
            DiagramType.SEQUENCE: 0.0,
            DiagramType.CLASS: 0.0,
            DiagramType.STATE_MACHINE: 0.0,
            DiagramType.COMPONENT: 0.0,
            DiagramType.DEPLOYMENT: 0.0,
        }

        # --- Syntax Signatures ---

        # 1. Activity Diagram
        if re.search(r'^\s*start\b', clean_content, re.MULTILINE):
            scores[DiagramType.ACTIVITY] += 40
        if re.search(r'^\s*stop\b', clean_content, re.MULTILINE):
            scores[DiagramType.ACTIVITY] += 30
        if re.search(r'^\s*:[^;]+;\s*$', clean_content, re.MULTILINE):
            scores[DiagramType.ACTIVITY] += 30
        if re.search(r'if\s*\([^)]+\)\s*then', lower_content):
            scores[DiagramType.ACTIVITY] += 35

        # 2. Sequence Diagram
        # Lines matching Actor -> Target : Label
        seq_messages = len(re.findall(r'^[A-Za-z0-9_"\s]+\s*-(?:->|-{1,2}>)\s*[A-Za-z0-9_"\s]+:', clean_content, re.MULTILINE))
        if seq_messages > 0:
            scores[DiagramType.SEQUENCE] += min(seq_messages * 10, 50)
        if re.search(r'^\s*(participant|boundary|control|collections)\s+', clean_content, re.MULTILINE):
            scores[DiagramType.SEQUENCE] += 35
        if re.search(r'^\s*(alt|opt|loop|par|critical|group)\b', clean_content, re.MULTILINE):
            scores[DiagramType.SEQUENCE] += 30
        if re.search(r'note\s+over\s+', lower_content):
            scores[DiagramType.SEQUENCE] += 20

        # 3. State Machine Diagram
        if re.search(r'\[\*\]\s*-->', clean_content) or re.search(r'-->\s*\[\*\]', clean_content):
            scores[DiagramType.STATE_MACHINE] += 50
        if re.search(r'^\s*state\s+', clean_content, re.MULTILINE):
            scores[DiagramType.STATE_MACHINE] += 30
        if "state_machine" in lower_filename or "state" in lower_filename:
            scores[DiagramType.STATE_MACHINE] += 20

        # 4. Use Case Diagram
        if re.search(r'^\s*usecase\s+', clean_content, re.MULTILINE) or re.search(r'\([A-Za-z0-9\s_-]+\)', clean_content):
            scores[DiagramType.USE_CASE] += 40
        if "<<include>>" in lower_content or "<<extend>>" in lower_content:
            scores[DiagramType.USE_CASE] += 30
        if "use-case" in lower_filename or "usecase" in lower_filename or "use_case" in lower_filename:
            scores[DiagramType.USE_CASE] += 25

        # 5. Class Diagram
        if re.search(r'^\s*class\s+[A-Za-z0-9_]+', clean_content, re.MULTILINE):
            class_count = len(re.findall(r'^\s*class\s+[A-Za-z0-9_]+', clean_content, re.MULTILINE))
            scores[DiagramType.CLASS] += min(class_count * 15, 60)
        if "hide circle" in lower_content or "classattributeiconsize" in lower_content:
            scores[DiagramType.CLASS] += 30
        if re.search(r'\b(UUID|datetime|decimal|string|int|boolean)\b', clean_content):
            scores[DiagramType.CLASS] += 20
        if "domain" in lower_filename or "class" in lower_filename:
            scores[DiagramType.CLASS] += 25

        # 6. Component Diagram
        comp_count = len(re.findall(r'^\s*component\s+', clean_content, re.MULTILINE))
        if comp_count > 0:
            scores[DiagramType.COMPONENT] += min(comp_count * 10, 50)
        if "component" in lower_filename:
            scores[DiagramType.COMPONENT] += 35

        # 7. Deployment Diagram
        node_count = len(re.findall(r'^\s*(node|artifact|cloud|device)\s+', clean_content, re.MULTILINE))
        if node_count > 0:
            scores[DiagramType.DEPLOYMENT] += min(node_count * 10, 50)
        if "deployment" in lower_filename:
            scores[DiagramType.DEPLOYMENT] += 35

        # Filename boost fallbacks
        if "activity" in lower_filename:
            scores[DiagramType.ACTIVITY] += 20
        if "sequence" in lower_filename:
            scores[DiagramType.SEQUENCE] += 20

        best_type = max(scores, key=scores.get)
        best_score = scores[best_type]

        if best_score == 0:
            return DiagramType.UNKNOWN, 0.0

        confidence = min(best_score / 100.0, 1.0)
        return best_type, confidence
