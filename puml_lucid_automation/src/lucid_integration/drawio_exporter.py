"""
Draw.io / Lucidchart-Compatible XML Exporter.
Produces standard editable XML import specifications (.drawio) that can be imported
directly into Lucidchart via File -> Import -> Draw.io.
"""
import os
import xml.sax.saxutils as saxutils
from typing import List
from ..semantic_model.models import UmlDiagram, UmlEntity, UmlRelationship, UmlNote, UmlContainer


class DrawioExporter:
    """Exports diagrams to native editable Draw.io / Lucidchart XML."""

    def __init__(self):
        pass

    def export(self, diagram: UmlDiagram, output_path: str) -> str:
        """Writes editable XML to output_path and returns the path."""
        os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
        xml_content = self.build_xml(diagram)

        with open(output_path, "w", encoding="utf-8") as f:
            f.write(xml_content)

        return output_path

    def build_xml(self, diagram: UmlDiagram) -> str:
        lines: List[str] = [
            '<?xml version="1.0" encoding="UTF-8"?>',
            f'<mxfile host="NUWERAA UML Automation" agent="Antigravity UML Engine" version="21.0.0" type="device">',
            f'  <diagram id="{self._escape(diagram.name)}" name="{self._escape(diagram.name)}">',
            f'    <mxGraphModel dx="{int(diagram.canvas_bounds.w)}" dy="{int(diagram.canvas_bounds.h)}" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="{int(diagram.canvas_bounds.w + 100)}" pageHeight="{int(diagram.canvas_bounds.h + 100)}" background="#ffffff">',
            '      <root>',
            '        <mxCell id="0"/>',
            '        <mxCell id="1" parent="0"/>'
        ]

        # 1. Containers / Boundaries
        for container in diagram.containers:
            cb = container.bounds
            style = "rounded=0;whiteSpace=wrap;html=1;fillColor=#F8FAFC;strokeColor=#64748B;verticalAlign=top;align=left;spacingLeft=15;spacingTop=10;fontStyle=1;fontSize=13;"
            if container.container_type == "alt_fragment":
                style = "rounded=0;whiteSpace=wrap;html=1;fillColor=none;strokeColor=#475569;dashed=1;verticalAlign=top;align=left;spacingLeft=10;fontStyle=1;fontSize=11;"

            lbl = container.name + (f" [{container.guard}]" if container.guard else "")
            lines.append(
                f'        <mxCell id="{self._escape(container.id)}" value="{self._escape(lbl)}" style="{style}" vertex="1" parent="1">'
            )
            lines.append(
                f'          <mxGeometry x="{int(cb.x)}" y="{int(cb.y)}" width="{int(cb.w)}" height="{int(cb.h)}" as="geometry"/>'
            )
            lines.append('        </mxCell>')

        # 2. Entities
        for entity in diagram.entities.values():
            b = entity.bounds
            style = self._get_entity_style(entity)
            val = self._get_entity_value(entity)

            lines.append(
                f'        <mxCell id="{self._escape(entity.id)}" value="{self._escape(val)}" style="{style}" vertex="1" parent="1">'
            )
            lines.append(
                f'          <mxGeometry x="{int(b.x)}" y="{int(b.y)}" width="{int(b.w)}" height="{int(b.h)}" as="geometry"/>'
            )
            lines.append('        </mxCell>')

            # Add lifelines for sequence diagrams
            if diagram.diagram_type.value == "SEQUENCE":
                lifeline_id = f"lifeline_{entity.id}"
                lifeline_style = "strokeColor=#94A3B8;strokeWidth=1;dashed=1;endArrow=none;html=1;"
                center_x = int(b.x + b.w / 2)
                start_y = int(b.y + b.h)
                end_y = int(diagram.canvas_bounds.h - 40)
                lines.append(
                    f'        <mxCell id="{self._escape(lifeline_id)}" value="" style="{lifeline_style}" edge="1" parent="1">'
                )
                lines.append(
                    f'          <mxGeometry width="50" height="50" relative="1" as="geometry">'
                )
                lines.append(
                    f'            <mxPoint x="{center_x}" y="{start_y}" as="sourcePoint"/>'
                )
                lines.append(
                    f'            <mxPoint x="{center_x}" y="{end_y}" as="targetPoint"/>'
                )
                lines.append('          </mxGeometry>')
                lines.append('        </mxCell>')

        # 3. Notes
        for note in diagram.notes:
            nb = note.bounds
            style = "shape=note;whiteSpace=wrap;html=1;backgroundOutline=1;darkOpacity=0.05;fillColor=#FEF3C7;strokeColor=#D97706;fontColor=#92400E;fontSize=11;align=left;spacing=6;"
            lines.append(
                f'        <mxCell id="{self._escape(note.id)}" value="{self._escape(note.text)}" style="{style}" vertex="1" parent="1">'
            )
            lines.append(
                f'          <mxGeometry x="{int(nb.x)}" y="{int(nb.y)}" width="{int(nb.w)}" height="{int(nb.h)}" as="geometry"/>'
            )
            lines.append('        </mxCell>')

        # 4. Relationships
        for rel in diagram.relationships:
            style = self._get_rel_style(rel, diagram.diagram_type.value)
            lbl = rel.label
            if rel.source_multiplicity or rel.target_multiplicity:
                parts = []
                if rel.source_multiplicity:
                    parts.append(f"[{rel.source_multiplicity}]")
                if rel.label:
                    parts.append(rel.label)
                if rel.target_multiplicity:
                    parts.append(f"[{rel.target_multiplicity}]")
                lbl = " ".join(parts)

            lines.append(
                f'        <mxCell id="{self._escape(rel.id)}" value="{self._escape(lbl)}" style="{style}" edge="1" parent="1" source="{self._escape(rel.source_id)}" target="{self._escape(rel.target_id)}">'
            )
            lines.append('          <mxGeometry relative="1" as="geometry"/>')
            lines.append('        </mxCell>')

        lines.extend([
            '      </root>',
            '    </mxGraphModel>',
            '  </diagram>',
            '</mxfile>'
        ])

        return "\n".join(lines)

    def _get_entity_style(self, entity: UmlEntity) -> str:
        etype = entity.entity_type.lower()
        if etype == "actor":
            return "shape=umlActor;verticalLabelPosition=bottom;verticalAlign=top;html=1;outlineConnect=0;fillColor=#FFFFFF;strokeColor=#1E293B;strokeWidth=1.5;"
        elif etype == "usecase":
            return "ellipse;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#1E293B;strokeWidth=1.2;fontSize=12;fontStyle=1;"
        elif etype == "class":
            return "swimlane;fontStyle=1;align=center;verticalAlign=top;childLayout=stackLayout;horizontal=1;startSize=30;horizontalStack=0;resizeParent=1;resizeParentMax=0;resizeLast=0;collapsible=0;marginBottom=0;html=1;fillColor=#FFFFFF;strokeColor=#1E293B;strokeWidth=1.2;"
        elif etype == "initial":
            return "ellipse;html=1;shape=startState;fillColor=#1E293B;strokeColor=#1E293B;"
        elif etype == "final":
            return "ellipse;html=1;shape=endState;fillColor=#FFFFFF;strokeColor=#1E293B;strokeWidth=2;"
        elif etype == "decision":
            return "rhombus;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#1E293B;strokeWidth=1.2;fontSize=11;"
        elif etype == "merge":
            return "rhombus;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#1E293B;strokeWidth=1.2;"
        elif etype == "database":
            return "shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;backgroundOutline=1;size=15;fillColor=#FFFFFF;strokeColor=#1E293B;strokeWidth=1.2;"
        elif etype == "cloud":
            return "ellipse;shape=cloud;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#1E293B;strokeWidth=1.2;"
        elif etype == "component":
            return "shape=component;align=left;spacingLeft=36;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#1E293B;strokeWidth=1.2;fontStyle=1;"
        else:
            return "rounded=1;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#1E293B;strokeWidth=1.2;fontSize=12;"

    def _get_entity_value(self, entity: UmlEntity) -> str:
        if entity.entity_type == "class":
            lines = [f"<b>{entity.name}</b>", "<hr/>"]
            attrs = [m.formatted() for m in entity.members if not m.is_method]
            methods = [m.formatted() for m in entity.members if m.is_method]

            if attrs:
                lines.extend(attrs)
            if methods:
                lines.append("<hr/>")
                lines.extend(methods)
            return "<br/>".join(lines)
        return entity.name

    def _get_rel_style(self, rel: UmlRelationship, dtype: str) -> str:
        base = "html=1;strokeColor=#334155;strokeWidth=1.2;fontSize=11;"
        if dtype == "SEQUENCE":
            if rel.is_return or rel.arrow_style == "dashed":
                return base + "endArrow=open;dashed=1;endFill=0;"
            return base + "endArrow=classic;endFill=1;"

        if rel.rel_type == "composition":
            return base + "startArrow=diamond;startFill=1;endArrow=none;strokeColor=#1E293B;"
        elif rel.rel_type == "aggregation":
            return base + "startArrow=diamond;startFill=0;endArrow=none;strokeColor=#1E293B;"
        elif rel.rel_type == "generalization":
            return base + "endArrow=block;endFill=0;strokeColor=#1E293B;"
        elif rel.rel_type in ("include", "extend") or rel.arrow_style == "dashed":
            return base + "endArrow=open;dashed=1;endFill=0;"

        if rel.arrow_head == "arrow":
            return base + "endArrow=classic;endFill=1;"
        elif rel.arrow_head == "none":
            return base + "endArrow=none;"

        return base + "endArrow=classic;endFill=1;"

    def _escape(self, s: str) -> str:
        return saxutils.escape(str(s))
