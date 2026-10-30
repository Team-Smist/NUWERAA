"""
High-Resolution PNG Diagram Rasterizer using Pillow.
Renders academic-style UML diagrams directly to PNG for visual inspection and reporting.
"""
import os
import math
from typing import Optional
from PIL import Image, ImageDraw, ImageFont
from ..semantic_model.models import UmlDiagram, DiagramType, BoundingBox


class DiagramRasterizer:
    """Renders UmlDiagram instances to high-resolution PNG previews."""

    def __init__(self):
        pass

    def render_diagram_to_png(self, diagram: UmlDiagram, png_path: str) -> Optional[str]:
        """Renders the diagram directly to PNG using Pillow."""
        try:
            os.makedirs(os.path.dirname(os.path.abspath(png_path)), exist_ok=True)

            w = int(max(800, diagram.canvas_bounds.w))
            h = int(max(600, diagram.canvas_bounds.h))

            # Create white canvas
            img = Image.new("RGB", (w, h), "#FFFFFF")
            draw = ImageDraw.Draw(img)

            # Title
            draw.text((50, 20), diagram.name, fill="#0F172A")
            draw.line([(50, 42), (w - 50, 42)], fill="#E2E8F0", width=1)

            # 1. Containers / System boundaries
            for c in diagram.containers:
                cb = c.bounds
                box = [int(cb.x), int(cb.y), int(cb.x + cb.w), int(cb.y + cb.h)]
                draw.rectangle(box, outline="#64748B", width=1, fill="#F8FAFC")
                lbl = c.name + (f" [{c.guard}]" if c.guard else "")
                draw.text((int(cb.x + 12), int(cb.y + 10)), lbl, fill="#334155")

            # 2. Sequence lifelines
            if diagram.diagram_type == DiagramType.SEQUENCE:
                for e in diagram.entities.values():
                    cx = int(e.bounds.x + e.bounds.w / 2)
                    start_y = int(e.bounds.y + e.bounds.h)
                    end_y = h - 40
                    # Draw dashed vertical line
                    for y_seg in range(start_y, end_y, 8):
                        draw.line([(cx, y_seg), (cx, min(end_y, y_seg + 4))], fill="#94A3B8", width=1)

            # 3. Relationships / Connectors
            for rel in diagram.relationships:
                src = diagram.get_entity(rel.source_id)
                tgt = diagram.get_entity(rel.target_id)
                if not src or not tgt:
                    continue

                if diagram.diagram_type == DiagramType.SEQUENCE:
                    order = rel.message_order or 1
                    my = int(120 + order * 52)
                    x1 = int(src.bounds.x + src.bounds.w / 2)
                    x2 = int(tgt.bounds.x + tgt.bounds.w / 2)

                    if rel.is_return:
                        for x_seg in range(min(x1, x2), max(x1, x2), 8):
                            draw.line([(x_seg, my), (min(max(x1, x2), x_seg + 4), my)], fill="#334155", width=1)
                    else:
                        draw.line([(x1, my), (x2, my)], fill="#334155", width=1)

                    # Arrowhead
                    arrow_dir = 1 if x2 >= x1 else -1
                    draw.polygon([
                        (x2, my),
                        (x2 - arrow_dir * 8, my - 4),
                        (x2 - arrow_dir * 8, my + 4)
                    ], fill="#1E293B")

                    # Label
                    mid_x = (x1 + x2) // 2
                    draw.text((mid_x - len(rel.label) * 3, my - 16), rel.label, fill="#1E293B")

                else:
                    c1x = int(src.bounds.x + src.bounds.w / 2)
                    c1y = int(src.bounds.y + src.bounds.h / 2)
                    c2x = int(tgt.bounds.x + tgt.bounds.w / 2)
                    c2y = int(tgt.bounds.y + tgt.bounds.h / 2)

                    draw.line([(c1x, c1y), (c2x, c2y)], fill="#334155", width=1)

                    # Label
                    if rel.label:
                        mid_x = (c1x + c2x) // 2
                        mid_y = (c1y + c2y) // 2 - 12
                        draw.text((mid_x, mid_y), rel.label, fill="#475569")

            # 4. Entities
            for e in diagram.entities.values():
                b = e.bounds
                box = [int(b.x), int(b.y), int(b.x + b.w), int(b.y + b.h)]

                if e.entity_type == "actor":
                    cx = int(b.x + b.w / 2)
                    cy = int(b.y + 20)
                    # Head
                    draw.ellipse([cx - 12, cy - 12, cx + 12, cy + 12], outline="#1E293B", width=2, fill="#FFFFFF")
                    # Torso
                    draw.line([(cx, cy + 12), (cx, cy + 36)], fill="#1E293B", width=2)
                    # Arms
                    draw.line([(cx - 16, cy + 20), (cx + 16, cy + 20)], fill="#1E293B", width=2)
                    # Legs
                    draw.line([(cx, cy + 36), (cx - 12, cy + 60)], fill="#1E293B", width=2)
                    draw.line([(cx, cy + 36), (cx + 12, cy + 60)], fill="#1E293B", width=2)
                    # Name
                    draw.text((cx - len(e.name) * 3, int(b.y + b.h + 8)), e.name, fill="#1E293B")

                elif e.entity_type == "usecase":
                    draw.ellipse(box, outline="#1E293B", width=2, fill="#FFFFFF")
                    # Center text
                    txt = e.name
                    draw.text((int(b.x + b.w / 2 - len(txt) * 3), int(b.y + b.h / 2 - 6)), txt, fill="#0F172A")

                elif e.entity_type == "class":
                    # Outer card
                    draw.rectangle(box, outline="#1E293B", width=2, fill="#FFFFFF")
                    # Header
                    hdr_h = 30
                    draw.rectangle([box[0], box[1], box[2], box[1] + hdr_h], outline="#1E293B", width=1, fill="#F1F5F9")
                    draw.text((int(b.x + b.w / 2 - len(e.name) * 3.5), int(b.y + 8)), e.name, fill="#0F172A")

                    # Members
                    curr_y = int(b.y + hdr_h + 8)
                    for m in e.members:
                        color = "#0369A1" if m.is_method else "#334155"
                        draw.text((int(b.x + 10), curr_y), m.formatted(), fill=color)
                        curr_y += 18

                elif e.entity_type == "decision":
                    cx = int(b.x + b.w / 2)
                    cy = int(b.y + b.h / 2)
                    pts = [(cx, int(b.y)), (int(b.x + b.w), cy), (cx, int(b.y + b.h)), (int(b.x), cy)]
                    draw.polygon(pts, outline="#1E293B", fill="#FFFFFF")
                    draw.text((cx - len(e.name[:14]) * 3, cy - 6), e.name[:14], fill="#1E293B")

                elif e.entity_type == "initial":
                    draw.ellipse(box, fill="#1E293B", outline="#1E293B")

                elif e.entity_type == "final":
                    draw.ellipse(box, fill="#FFFFFF", outline="#1E293B", width=2)
                    inner_box = [box[0] + 4, box[1] + 4, box[2] - 4, box[3] - 4]
                    draw.ellipse(inner_box, fill="#1E293B")

                else:
                    # Action, Component, Node, Artifact, Database
                    draw.rectangle(box, outline="#1E293B", width=2, fill="#FFFFFF")
                    draw.text((int(b.x + 12), int(b.y + b.h / 2 - 6)), e.name.split("\n")[0], fill="#0F172A")

            # 5. Notes
            for n in diagram.notes:
                nb = n.bounds
                nbox = [int(nb.x), int(nb.y), int(nb.x + nb.w), int(nb.y + nb.h)]
                draw.rectangle(nbox, outline="#D97706", width=1, fill="#FEF3C7")
                draw.text((int(nb.x + 8), int(nb.y + 6)), "Note:", fill="#92400E")
                lines = n.text.split("\n")
                for li, l in enumerate(lines[:5]):
                    draw.text((int(nb.x + 8), int(nb.y + 20 + li * 14)), l[:36], fill="#78350F")

            # Save PNG
            img.save(png_path, "PNG")
            return png_path

        except Exception as e:
            print(f"Warning: PNG rendering error for {diagram.name}: {e}")
            return None
