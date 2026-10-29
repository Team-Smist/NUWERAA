"""
Vector SVG Renderer for Academic UML Diagrams.
Produces clean, publication-grade SVG previews matching the exact positioned layout.
"""
import os
import xml.sax.saxutils as saxutils
from typing import List
from ..semantic_model.models import UmlDiagram, UmlEntity, UmlRelationship, UmlNote, UmlContainer, DiagramType


class VectorSvgRenderer:
    """Renders UmlDiagram into high-fidelity SVG graphics."""

    def __init__(self):
        pass

    def render_to_file(self, diagram: UmlDiagram, output_path: str) -> str:
        os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
        svg_code = self.render_svg(diagram)
        with open(output_path, "w", encoding="utf-8") as f:
            f.write(svg_code)
        return output_path

    def render_svg(self, diagram: UmlDiagram) -> str:
        w = int(diagram.canvas_bounds.w)
        h = int(diagram.canvas_bounds.h)

        lines: List[str] = [
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" style="background-color: #FFFFFF; font-family: Arial, sans-serif;">',
            '  <defs>',
            '    <marker id="arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">',
            '      <path d="M 0 1 L 10 5 L 0 9 z" fill="#1E293B"/>',
            '    </marker>',
            '    <marker id="openArrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">',
            '      <path d="M 0 1 L 10 5 L 0 9" fill="none" stroke="#1E293B" stroke-width="1.5"/>',
            '    </marker>',
            '    <marker id="triangle" viewBox="0 0 12 12" refX="12" refY="6" markerWidth="8" markerHeight="8" orient="auto-start-reverse">',
            '      <polygon points="0 1, 12 6, 0 11" fill="#FFFFFF" stroke="#1E293B" stroke-width="1.2"/>',
            '    </marker>',
            '    <marker id="diamond" viewBox="0 0 16 10" refX="16" refY="5" markerWidth="10" markerHeight="6" orient="auto-start-reverse">',
            '      <polygon points="0 5, 8 1, 16 5, 8 9" fill="#1E293B" stroke="#1E293B" stroke-width="1"/>',
            '    </marker>',
            '  </defs>',
            '  <!-- Title Banner -->',
            f'  <text x="50" y="32" font-size="16" font-weight="bold" fill="#0F172A">{self._esc(diagram.name)}</text>'
        ]

        # 1. Containers / Boundaries
        for container in diagram.containers:
            cb = container.bounds
            dash = 'stroke-dasharray="5,4"' if container.container_type == "alt_fragment" else ""
            fill = '#F8FAFC' if container.container_type != "alt_fragment" else "none"
            lines.append(
                f'  <rect x="{cb.x}" y="{cb.y}" width="{cb.w}" height="{cb.h}" rx="4" fill="{fill}" stroke="#64748B" stroke-width="1.2" {dash}/>'
            )
            title = container.name + (f" [{container.guard}]" if container.guard else "")
            lines.append(
                f'  <text x="{cb.x + 15}" y="{cb.y + 22}" font-size="13" font-weight="bold" fill="#334155">{self._esc(title)}</text>'
            )

        # 2. Sequence Lifelines
        if diagram.diagram_type == DiagramType.SEQUENCE:
            for entity in diagram.entities.values():
                b = entity.bounds
                cx = b.x + b.w / 2
                start_y = b.y + b.h
                end_y = h - 40
                lines.append(
                    f'  <line x1="{cx}" y1="{start_y}" x2="{cx}" y2="{end_y}" stroke="#94A3B8" stroke-width="1.2" stroke-dasharray="4,4"/>'
                )

        # 3. Relationships / Connectors
        for rel in diagram.relationships:
            lines.extend(self._render_relationship(rel, diagram))

        # 4. Entities
        for entity in diagram.entities.values():
            lines.extend(self._render_entity(entity, diagram.diagram_type))

        # 5. Notes
        for note in diagram.notes:
            nb = note.bounds
            lines.append(
                f'  <rect x="{nb.x}" y="{nb.y}" width="{nb.w}" height="{nb.h}" rx="2" fill="#FEF3C7" stroke="#D97706" stroke-width="1"/>'
            )
            text_lines = note.text.split("\n")
            lines.append(
                f'  <text x="{nb.x + 8}" y="{nb.y + 16}" font-size="10" font-weight="bold" fill="#92400E">Note:</text>'
            )
            for li, tl in enumerate(text_lines):
                lines.append(
                    f'  <text x="{nb.x + 8}" y="{nb.y + 30 + li * 14}" font-size="10" fill="#78350F">{self._esc(tl)}</text>'
                )

        lines.append('</svg>')
        return "\n".join(lines)

    def _render_entity(self, entity: UmlEntity, dtype: DiagramType) -> List[str]:
        lines: List[str] = []
        b = entity.bounds

        if entity.entity_type == "actor":
            # Stick figure actor
            cx = b.x + b.w / 2
            cy = b.y + 22
            lines.append(f'  <!-- Actor {self._esc(entity.name)} -->')
            # Head
            lines.append(f'  <circle cx="{cx}" cy="{cy}" r="14" fill="#FFFFFF" stroke="#1E293B" stroke-width="1.5"/>')
            # Torso
            lines.append(f'  <line x1="{cx}" y1="{cy + 14}" x2="{cx}" y2="{cy + 42}" stroke="#1E293B" stroke-width="1.5"/>')
            # Arms
            lines.append(f'  <line x1="{cx - 18}" y1="{cy + 24}" x2="{cx + 18}" y2="{cy + 24}" stroke="#1E293B" stroke-width="1.5"/>')
            # Legs
            lines.append(f'  <line x1="{cx}" y1="{cy + 42}" x2="{cx - 14}" y2="{cy + 68}" stroke="#1E293B" stroke-width="1.5"/>')
            lines.append(f'  <line x1="{cx}" y1="{cy + 42}" x2="{cx + 14}" y2="{cy + 68}" stroke="#1E293B" stroke-width="1.5"/>')
            # Label
            lines.append(f'  <text x="{cx}" y="{b.y + b.h + 16}" font-size="12" font-weight="bold" fill="#1E293B" text-anchor="middle">{self._esc(entity.name)}</text>')

        elif entity.entity_type == "usecase":
            cx = b.x + b.w / 2
            cy = b.y + b.h / 2
            rx = b.w / 2
            ry = b.h / 2
            lines.append(f'  <ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="#FFFFFF" stroke="#1E293B" stroke-width="1.3"/>')
            lines.append(f'  <text x="{cx}" y="{cy + 4}" font-size="11.5" font-weight="500" fill="#0F172A" text-anchor="middle">{self._esc(entity.name)}</text>')

        elif entity.entity_type == "class":
            # Multi-compartment class card
            lines.append(f'  <rect x="{b.x}" y="{b.y}" width="{b.w}" height="{b.h}" rx="2" fill="#FFFFFF" stroke="#1E293B" stroke-width="1.3"/>')
            # Header
            lines.append(f'  <rect x="{b.x}" y="{b.y}" width="{b.w}" height="32" fill="#F1F5F9" stroke="#1E293B" stroke-width="1.3"/>')
            lines.append(f'  <text x="{b.x + b.w / 2}" y="{b.y + 20}" font-size="12" font-weight="bold" fill="#0F172A" text-anchor="middle">{self._esc(entity.name)}</text>')

            # Members
            curr_y = b.y + 48
            for member in entity.members:
                if member.is_method:
                    color = "#0369A1"
                else:
                    color = "#334155"
                lines.append(f'  <text x="{b.x + 12}" y="{curr_y}" font-size="11" font-family="monospace" fill="{color}">{self._esc(member.formatted())}</text>')
                curr_y += 19

        elif entity.entity_type == "initial":
            cx = b.x + b.w / 2
            cy = b.y + b.h / 2
            lines.append(f'  <circle cx="{cx}" cy="{cy}" r="{b.w / 2}" fill="#1E293B" stroke="#1E293B"/>')

        elif entity.entity_type == "final":
            cx = b.x + b.w / 2
            cy = b.y + b.h / 2
            lines.append(f'  <circle cx="{cx}" cy="{cy}" r="{b.w / 2}" fill="#FFFFFF" stroke="#1E293B" stroke-width="1.5"/>')
            lines.append(f'  <circle cx="{cx}" cy="{cy}" r="{(b.w / 2) - 4}" fill="#1E293B" stroke="#1E293B"/>')

        elif entity.entity_type == "decision":
            cx = b.x + b.w / 2
            cy = b.y + b.h / 2
            pts = f"{cx},{b.y} {b.x + b.w},{cy} {cx},{b.y + b.h} {b.x},{cy}"
            lines.append(f'  <polygon points="{pts}" fill="#FFFFFF" stroke="#1E293B" stroke-width="1.3"/>')
            lines.append(f'  <text x="{cx}" y="{cy + 4}" font-size="10" font-weight="bold" fill="#1E293B" text-anchor="middle">{self._esc(entity.name[:16])}</text>')

        elif entity.entity_type == "merge":
            cx = b.x + b.w / 2
            cy = b.y + b.h / 2
            pts = f"{cx},{b.y} {b.x + b.w},{cy} {cx},{b.y + b.h} {b.x},{cy}"
            lines.append(f'  <polygon points="{pts}" fill="#FFFFFF" stroke="#1E293B" stroke-width="1.3"/>')

        else:
            # Action, State, Component, Node, Artifact, Database, Cloud
            rx = 6 if entity.entity_type in ("state", "action") else 2
            lines.append(f'  <rect x="{b.x}" y="{b.y}" width="{b.w}" height="{b.h}" rx="{rx}" fill="#FFFFFF" stroke="#1E293B" stroke-width="1.3"/>')
            cx = b.x + b.w / 2
            cy = b.y + b.h / 2
            lines.append(f'  <text x="{cx}" y="{cy + 4}" font-size="11.5" font-weight="bold" fill="#0F172A" text-anchor="middle">{self._esc(entity.name)}</text>')

        return lines

    def _render_relationship(self, rel: UmlRelationship, diagram: UmlDiagram) -> List[str]:
        lines: List[str] = []
        src = diagram.get_entity(rel.source_id)
        tgt = diagram.get_entity(rel.target_id)
        if not src or not tgt:
            return lines

        # Sequence diagram message routing
        if diagram.diagram_type == DiagramType.SEQUENCE:
            order = rel.message_order or 1
            y = 120 + order * 52
            x1 = src.bounds.x + src.bounds.w / 2
            x2 = tgt.bounds.x + tgt.bounds.w / 2

            dash = 'stroke-dasharray="4,4"' if rel.is_return else ""
            marker = 'marker-end="url(#openArrow)"' if rel.is_return else 'marker-end="url(#arrow)"'

            lines.append(f'  <line x1="{x1}" y1="{y}" x2="{x2}" y2="{y}" stroke="#334155" stroke-width="1.2" {dash} {marker}/>')

            # Message label
            mid_x = (x1 + x2) / 2
            lines.append(f'  <text x="{mid_x}" y="{y - 6}" font-size="10.5" fill="#1E293B" text-anchor="middle">{self._esc(rel.label)}</text>')
            return lines

        # General connector routing
        c1x = src.bounds.x + src.bounds.w / 2
        c1y = src.bounds.y + src.bounds.h / 2
        c2x = tgt.bounds.x + tgt.bounds.w / 2
        c2y = tgt.bounds.y + tgt.bounds.h / 2

        dash = 'stroke-dasharray="4,4"' if rel.arrow_style == "dashed" else ""
        marker = 'marker-end="url(#arrow)"'
        if rel.arrow_head == "triangle":
            marker = 'marker-end="url(#triangle)"'
        elif rel.arrow_head == "none":
            marker = ""

        marker_start = ""
        if rel.arrow_tail in ("diamond", "filled_diamond"):
            marker_start = 'marker-start="url(#diamond)"'

        lines.append(f'  <line x1="{c1x}" y1="{c1y}" x2="{c2x}" y2="{c2y}" stroke="#334155" stroke-width="1.2" {dash} {marker} {marker_start}/>')

        # Label & Multiplicities
        if rel.label:
            mid_x = (c1x + c2x) / 2
            mid_y = (c1y + c2y) / 2 - 5
            lines.append(f'  <text x="{mid_x}" y="{mid_y}" font-size="10" fill="#475569" text-anchor="middle">{self._esc(rel.label)}</text>')

        if rel.source_multiplicity:
            lines.append(f'  <text x="{c1x + 10}" y="{c1y - 8}" font-size="9.5" fill="#64748B">{self._esc(rel.source_multiplicity)}</text>')
        if rel.target_multiplicity:
            lines.append(f'  <text x="{c2x - 20}" y="{c2y - 8}" font-size="9.5" fill="#64748B">{self._esc(rel.target_multiplicity)}</text>')

        return lines

    def _esc(self, s: str) -> str:
        return saxutils.escape(str(s))
