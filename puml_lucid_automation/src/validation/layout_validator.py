"""
Layout Quality and Readability Validator.
Performs geometric audits for shape overlaps, text clipping, label readability,
and balanced spacing.
"""
from typing import List, Dict, Any
from ..semantic_model.models import UmlDiagram, BoundingBox


class LayoutValidator:
    """Performs spatial audits on positioned diagrams."""

    def __init__(self, min_padding: float = 8.0):
        self.min_padding = min_padding

    def audit_layout(self, diagram: UmlDiagram) -> Dict[str, Any]:
        collisions: List[str] = []
        clipping_risks: List[str] = []
        long_connectors: List[str] = []

        entities = list(diagram.entities.values())

        # 1. Collision detection across entity pairs
        for i in range(len(entities)):
            for j in range(i + 1, len(entities)):
                e1 = entities[i]
                e2 = entities[j]

                # If they are inside different containers or one contains the other, skip
                if e1.container_id and e1.container_id == e2.id:
                    continue
                if e2.container_id and e2.container_id == e1.id:
                    continue

                if e1.bounds.overlaps(e2.bounds, padding=self.min_padding):
                    collisions.append(
                        f"Overlap detected between '{e1.display_name()}' ({int(e1.bounds.x)},{int(e1.bounds.y)}) and '{e2.display_name()}' ({int(e2.bounds.x)},{int(e2.bounds.y)})"
                    )

        # 2. Check notes overlapping unrelated entities
        for note in diagram.notes:
            for entity in entities:
                if entity.id == note.target_id:
                    continue
                if note.bounds.overlaps(entity.bounds, padding=5.0):
                    collisions.append(
                        f"Note '{note.id}' overlaps entity '{entity.display_name()}'"
                    )

        # 3. Connector length inspection
        for rel in diagram.relationships:
            src = diagram.get_entity(rel.source_id)
            tgt = diagram.get_entity(rel.target_id)
            if src and tgt:
                dx = (src.bounds.x + src.bounds.w / 2) - (tgt.bounds.x + tgt.bounds.w / 2)
                dy = (src.bounds.y + src.bounds.h / 2) - (tgt.bounds.y + tgt.bounds.h / 2)
                dist = (dx * dx + dy * dy) ** 0.5
                if dist > 1400:
                    long_connectors.append(
                        f"Excessively long connector ({int(dist)}px) from '{src.display_name()}' to '{tgt.display_name()}'"
                    )

        # 4. Text clipping checks
        for entity in entities:
            # Check if text length exceeds bounding box width
            max_char_w = 7.0
            for member in entity.members:
                txt_w = len(member.formatted()) * max_char_w
                if txt_w > entity.bounds.w:
                    clipping_risks.append(
                        f"Member text '{member.name}' in class '{entity.name}' may exceed shape width ({int(txt_w)}px > {int(entity.bounds.w)}px)"
                    )

        has_issues = bool(collisions or len(long_connectors) > 5)
        return {
            "is_clean": not has_issues,
            "collision_count": len(collisions),
            "collisions": collisions[:10],
            "clipping_risk_count": len(clipping_risks),
            "clipping_risks": clipping_risks[:10],
            "long_connector_count": len(long_connectors),
            "long_connectors": long_connectors[:10]
        }
