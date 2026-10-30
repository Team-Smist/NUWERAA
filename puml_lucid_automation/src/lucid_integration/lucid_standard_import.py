"""
Lucidchart Standard Import Generator.
Generates compliant document.json specifications and packages them into .lucid ZIP archives.
"""
import os
import json
import zipfile
from typing import Dict, List, Any, Tuple
from ..semantic_model.models import UmlDiagram, UmlEntity, UmlRelationship, UmlNote, UmlContainer


class LucidStandardImportGenerator:
    """Generates official Lucidchart Standard Import packages (.lucid)."""

    def __init__(self):
        pass

    def generate_package(self, diagram: UmlDiagram, output_path: str) -> str:
        """
        Builds document.json and packages into a .lucid ZIP archive at output_path.
        Returns the path to the generated .lucid file.
        """
        doc_json = self.build_document_json(diagram)

        # Ensure directory exists
        os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)

        # Write to temporary document.json then zip into .lucid
        temp_json_path = output_path + ".temp.json"
        with open(temp_json_path, "w", encoding="utf-8") as f:
            json.dump(doc_json, f, indent=2)

        with zipfile.ZipFile(output_path, "w", zipfile.ZIP_DEFLATED) as zf:
            zf.write(temp_json_path, arcname="document.json")

        if os.path.exists(temp_json_path):
            os.remove(temp_json_path)

        return output_path

    def build_document_json(self, diagram: UmlDiagram) -> Dict[str, Any]:
        """Constructs the official document.json structure according to Lucid schema."""
        shapes: List[Dict[str, Any]] = []
        lines: List[Dict[str, Any]] = []
        groups: List[Dict[str, Any]] = []

        # 1. Containers / Groups / Boundaries
        for container in diagram.containers:
            cb = container.bounds
            container_shape = {
                "id": container.id,
                "type": "rectangle",
                "boundingBox": {
                    "x": round(cb.x, 2),
                    "y": round(cb.y, 2),
                    "w": round(cb.w, 2),
                    "h": round(cb.h, 2)
                },
                "text": container.name + (f" [{container.guard}]" if container.guard else ""),
                "zIndex": 0,
                "style": {
                    "fill": {"type": "color", "color": "#F8FAFC"},
                    "stroke": {"color": "#64748B", "width": 1, "style": "dashed" if container.container_type == "alt_fragment" else "solid"}
                }
            }
            shapes.append(container_shape)

        # 2. Entities / Shapes
        for entity in diagram.entities.values():
            b = entity.bounds
            shape_type = self._map_shape_type(entity.entity_type)
            fill_color = "#FFFFFF"
            stroke_color = "#1E293B"
            stroke_style = "solid"

            # Academic formatting for text
            text_content = self._format_entity_text(entity)

            if entity.entity_type == "initial":
                fill_color = "#1E293B"
            elif entity.entity_type == "final":
                fill_color = "#FFFFFF"
                stroke_color = "#1E293B"

            shape_obj = {
                "id": entity.id,
                "type": shape_type,
                "boundingBox": {
                    "x": round(b.x, 2),
                    "y": round(b.y, 2),
                    "w": round(b.w, 2),
                    "h": round(b.h, 2)
                },
                "text": text_content,
                "zIndex": 1,
                "style": {
                    "fill": {"type": "color", "color": fill_color},
                    "stroke": {"color": stroke_color, "width": 1, "style": stroke_style}
                }
            }
            shapes.append(shape_obj)

        # 3. Notes
        for note in diagram.notes:
            nb = note.bounds
            note_obj = {
                "id": note.id,
                "type": "rectangle",
                "boundingBox": {
                    "x": round(nb.x, 2),
                    "y": round(nb.y, 2),
                    "w": round(nb.w, 2),
                    "h": round(nb.h, 2)
                },
                "text": "Note:\n" + note.text,
                "zIndex": 2,
                "style": {
                    "fill": {"type": "color", "color": "#FEF3C7"},
                    "stroke": {"color": "#D97706", "width": 1, "style": "solid"}
                }
            }
            shapes.append(note_obj)

        # 4. Connectors / Lines
        for rel in diagram.relationships:
            src_entity = diagram.get_entity(rel.source_id)
            tgt_entity = diagram.get_entity(rel.target_id)

            if not src_entity or not tgt_entity:
                continue

            # Determine optimal anchor positions
            pos1, pos2 = self._calculate_anchor_positions(src_entity, tgt_entity, diagram.diagram_type.value)

            arrow_tail = "none"
            arrow_head = "arrow"

            if rel.arrow_head == "triangle":
                arrow_head = "triangle"
            elif rel.arrow_head == "none":
                arrow_head = "none"

            if rel.arrow_tail == "diamond" or rel.arrow_tail == "filled_diamond":
                arrow_tail = "diamond"

            line_text = rel.label
            if rel.source_multiplicity or rel.target_multiplicity:
                mult_parts = []
                if rel.source_multiplicity:
                    mult_parts.append(f"[{rel.source_multiplicity}]")
                if rel.label:
                    mult_parts.append(rel.label)
                if rel.target_multiplicity:
                    mult_parts.append(f"[{rel.target_multiplicity}]")
                line_text = " ".join(mult_parts)

            line_obj = {
                "id": rel.id,
                "lineType": "straight" if diagram.diagram_type.value == "SEQUENCE" else "elbow",
                "zIndex": 3,
                "endpoint1": {
                    "type": "shapeEndpoint",
                    "shapeId": rel.source_id,
                    "style": arrow_tail,
                    "position": pos1
                },
                "endpoint2": {
                    "type": "shapeEndpoint",
                    "shapeId": rel.target_id,
                    "style": arrow_head,
                    "position": pos2
                },
                "text": line_text,
                "style": {
                    "stroke": {
                        "color": "#334155",
                        "width": 1,
                        "style": "dashed" if rel.arrow_style == "dashed" else "solid"
                    }
                }
            }
            lines.append(line_obj)

        document_json = {
            "version": 1,
            "title": diagram.name,
            "product": "lucidchart",
            "documentSettings": {
                "gridSize": 20,
                "snapToGrid": True
            },
            "pages": [
                {
                    "id": "page_1",
                    "title": diagram.title,
                    "shapes": shapes,
                    "lines": lines,
                    "groups": groups
                }
            ]
        }

        return document_json

    def _map_shape_type(self, entity_type: str) -> str:
        mapping = {
            "actor": "rectangle",      # Academic stick-figure / actor box
            "usecase": "ellipse",
            "class": "rectangle",
            "state": "rectangle",
            "action": "rectangle",
            "decision": "diamond",
            "merge": "circle",
            "initial": "circle",
            "final": "circle",
            "component": "rectangle",
            "node": "rectangle",
            "artifact": "rectangle",
            "database": "cylinder",
            "cloud": "cloud",
            "participant": "rectangle"
        }
        return mapping.get(entity_type.lower(), "rectangle")

    def _format_entity_text(self, entity: UmlEntity) -> str:
        if entity.entity_type == "class":
            header = f"<<class>>\n{entity.name}\n" + ("=" * min(25, len(entity.name) + 8))
            attrs = "\n".join([m.formatted() for m in entity.members if not m.is_method])
            methods = "\n".join([m.formatted() for m in entity.members if m.is_method])

            parts = [header]
            if attrs:
                parts.append(attrs)
            if methods:
                parts.append("-" * 20)
                parts.append(methods)
            return "\n".join(parts)

        elif entity.entity_type == "usecase":
            return entity.name

        elif entity.entity_type == "actor":
            return f"<<actor>>\n{entity.name}"

        elif entity.entity_type == "component":
            return f"<<component>>\n{entity.name}"

        elif entity.entity_type == "node":
            return f"<<node>>\n{entity.name}"

        elif entity.entity_type == "artifact":
            return f"<<artifact>>\n{entity.name}"

        return entity.name

    def _calculate_anchor_positions(self, src: UmlEntity, tgt: UmlEntity, dtype: str) -> Tuple[Dict[str, float], Dict[str, float]]:
        # For sequence diagrams: straight horizontal lifelines
        if dtype == "SEQUENCE":
            if src.bounds.x <= tgt.bounds.x:
                return ({"x": 1.0, "y": 0.5}, {"x": 0.0, "y": 0.5})
            else:
                return ({"x": 0.0, "y": 0.5}, {"x": 1.0, "y": 0.5})

        # Calculate centers
        c1x = src.bounds.x + src.bounds.w / 2
        c1y = src.bounds.y + src.bounds.h / 2
        c2x = tgt.bounds.x + tgt.bounds.w / 2
        c2y = tgt.bounds.y + tgt.bounds.h / 2

        dx = c2x - c1x
        dy = c2y - c1y

        if abs(dx) >= abs(dy):
            # Horizontal connection
            if dx > 0:
                return ({"x": 1.0, "y": 0.5}, {"x": 0.0, "y": 0.5})
            else:
                return ({"x": 0.0, "y": 0.5}, {"x": 1.0, "y": 0.5})
        else:
            # Vertical connection
            if dy > 0:
                return ({"x": 0.5, "y": 1.0}, {"x": 0.5, "y": 0.0})
            else:
                return ({"x": 0.5, "y": 0.0}, {"x": 0.5, "y": 1.0})
