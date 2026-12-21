"""
UML-Aware Layout Engine.
Calculates spatial positions, bounding boxes, lifeline lengths, and connector anchors
with diagram-type-specific layout strategies, collision prevention, and academic styling.
"""
import math
from typing import Dict, List, Optional, Tuple
from ..semantic_model.models import (
    UmlDiagram, UmlEntity, UmlRelationship, UmlContainer, UmlNote,
    DiagramType, BoundingBox, Point
)


class LayoutEngine:
    def __init__(self):
        pass

    def apply_layout(self, diagram: UmlDiagram) -> None:
        """Applies diagram-type-specific layout algorithms."""
        if diagram.diagram_type == DiagramType.USE_CASE:
            self._layout_use_case(diagram)
        elif diagram.diagram_type == DiagramType.ACTIVITY:
            self._layout_activity(diagram)
        elif diagram.diagram_type == DiagramType.SEQUENCE:
            self._layout_sequence(diagram)
        elif diagram.diagram_type == DiagramType.CLASS:
            self._layout_class(diagram)
        elif diagram.diagram_type == DiagramType.STATE_MACHINE:
            self._layout_state_machine(diagram)
        elif diagram.diagram_type == DiagramType.COMPONENT:
            self._layout_component(diagram)
        elif diagram.diagram_type == DiagramType.DEPLOYMENT:
            self._layout_deployment(diagram)
        else:
            self._layout_generic(diagram)

        # Place notes
        self._layout_notes(diagram)

        # Automatic collision detection and correction
        self._resolve_collisions(diagram)

        # Update canvas bounds
        self._update_canvas_bounds(diagram)

    # -------------------------------------------------------------
    # 1. USE CASE LAYOUT
    # -------------------------------------------------------------
    def _layout_use_case(self, diagram: UmlDiagram) -> None:
        primary_actors: List[UmlEntity] = []
        secondary_actors: List[UmlEntity] = []
        use_cases: List[UmlEntity] = []

        for entity in diagram.entities.values():
            if entity.entity_type == "actor":
                if entity.is_primary or entity.id.lower() == "sa" or entity.id.lower() == "admin" or "admin" in entity.name.lower() or "member" in entity.name.lower() or "leader" in entity.name.lower():
                    # Check if it's the main role
                    if diagram.role.lower() in entity.name.lower() or diagram.role.lower() in entity.id.lower():
                        primary_actors.append(entity)
                    else:
                        secondary_actors.append(entity)
                else:
                    secondary_actors.append(entity)
            elif entity.entity_type == "usecase":
                use_cases.append(entity)

        if not primary_actors and secondary_actors:
            primary_actors.append(secondary_actors.pop(0))

        # Sort use cases naturally by ID or alias
        use_cases.sort(key=lambda u: u.id)

        # Determine columns inside system boundary
        num_uc = len(use_cases)
        cols = 2 if num_uc > 10 else 1

        uc_w = 230
        uc_h = 55
        uc_gap_y = 22
        uc_gap_x = 40

        col_count = math.ceil(num_uc / cols)
        boundary_h = max(350, col_count * (uc_h + uc_gap_y) + 70)
        boundary_w = (uc_w * cols) + (uc_gap_x * (cols - 1)) + 80

        # Position primary actor(s) on the left
        actor_w, actor_h = 60, 90
        act_x = 70
        act_y_start = max(80, (boundary_h - (len(primary_actors) * (actor_h + 40))) / 2 + 50)

        for i, actor in enumerate(primary_actors):
            actor.bounds = BoundingBox(
                x=act_x,
                y=act_y_start + i * (actor_h + 50),
                w=actor_w,
                h=actor_h
            )

        # System boundary placement
        boundary_x = 220
        boundary_y = 50

        # Position Use Cases inside boundary
        for i, uc in enumerate(use_cases):
            col_idx = i // col_count if cols > 1 else 0
            row_idx = i % col_count if cols > 1 else i

            cx = boundary_x + 40 + col_idx * (uc_w + uc_gap_x)
            cy = boundary_y + 50 + row_idx * (uc_h + uc_gap_y)

            uc.bounds = BoundingBox(x=cx, y=cy, w=uc_w, h=uc_h)

        # Update container bounds
        for container in diagram.containers:
            container.bounds = BoundingBox(
                x=boundary_x,
                y=boundary_y,
                w=boundary_w,
                h=boundary_h
            )

        # Position secondary actors on the right
        sec_x = boundary_x + boundary_w + 70
        sec_y_start = max(80, (boundary_h - (len(secondary_actors) * (actor_h + 35))) / 2 + 50)
        for i, actor in enumerate(secondary_actors):
            actor.bounds = BoundingBox(
                x=sec_x,
                y=sec_y_start + i * (actor_h + 45),
                w=actor_w,
                h=actor_h
            )

    # -------------------------------------------------------------
    # 2. ACTIVITY LAYOUT
    # -------------------------------------------------------------
    def _layout_activity(self, diagram: UmlDiagram) -> None:
        start_x = 350
        current_y = 60

        act_w = 260
        act_h = 50
        gap_y = 35

        # Traverse entities in order of appearance
        branch_depth = 0
        for entity in diagram.entities.values():
            if entity.entity_type == "initial":
                entity.bounds = BoundingBox(x=start_x + (act_w - 32) / 2, y=current_y, w=32, h=32)
                current_y += 32 + gap_y
            elif entity.entity_type == "final":
                entity.bounds = BoundingBox(x=start_x + (act_w - 36) / 2, y=current_y, w=36, h=36)
                current_y += 36 + gap_y
            elif entity.entity_type == "decision":
                dec_w, dec_h = 130, 65
                entity.bounds = BoundingBox(x=start_x + (act_w - dec_w) / 2, y=current_y, w=dec_w, h=dec_h)
                current_y += dec_h + gap_y
            elif entity.entity_type == "merge":
                merge_w, merge_h = 36, 36
                entity.bounds = BoundingBox(x=start_x + (act_w - merge_w) / 2, y=current_y, w=merge_w, h=merge_h)
                current_y += merge_h + gap_y
            else:
                # Action node
                # Sizing based on text
                line_count = entity.name.count("\n") + 1
                node_h = max(act_h, line_count * 20 + 20)
                node_w = max(act_w, len(entity.name) * 5 + 40)
                entity.bounds = BoundingBox(x=start_x + (act_w - node_w) / 2, y=current_y, w=node_w, h=node_h)
                current_y += node_h + gap_y

    # -------------------------------------------------------------
    # 3. SEQUENCE LAYOUT
    # -------------------------------------------------------------
    def _layout_sequence(self, diagram: UmlDiagram) -> None:
        participants = list(diagram.entities.values())
        num_parts = len(participants)

        part_w = 150
        part_h = 55
        gap_x = 70
        start_x = 80
        start_y = 60

        # Position participant headers
        for i, part in enumerate(participants):
            px = start_x + i * (part_w + gap_x)
            part.bounds = BoundingBox(x=px, y=start_y, w=part_w, h=part_h)

        # Message timeline vertical positioning
        msg_start_y = start_y + part_h + 50
        msg_gap_y = 52

        num_msgs = len(diagram.relationships)
        lifeline_end_y = msg_start_y + num_msgs * msg_gap_y + 40

        # Position combined fragments (e.g. alt, opt)
        if diagram.containers:
            frag_y_start = msg_start_y + 20
            frag_h = (num_msgs * msg_gap_y) - 30
            frag_w = (num_parts * (part_w + gap_x)) - gap_x + 40
            for container in diagram.containers:
                container.bounds = BoundingBox(
                    x=start_x - 20,
                    y=frag_y_start,
                    w=frag_w,
                    h=max(120, frag_h)
                )

        # Assign message waypoints
        for rel in diagram.relationships:
            src_part = diagram.get_entity(rel.source_id)
            tgt_part = diagram.get_entity(rel.target_id)
            if not src_part or not tgt_part:
                continue

            order = rel.message_order or 1
            my = msg_start_y + (order - 1) * msg_gap_y

            src_center_x = src_part.bounds.x + src_part.bounds.w / 2
            tgt_center_x = tgt_part.bounds.x + tgt_part.bounds.w / 2

            rel.waypoints = [
                Point(src_center_x, my),
                Point(tgt_center_x, my)
            ]

    # -------------------------------------------------------------
    # 4. CLASS DIAGRAM LAYOUT
    # -------------------------------------------------------------
    def _layout_class(self, diagram: UmlDiagram) -> None:
        classes = list(diagram.entities.values())
        num_classes = len(classes)

        # Compute dynamic sizes
        for c in classes:
            max_line_len = max(
                [len(c.name)] +
                [len(m.formatted()) for m in c.members] +
                [20]
            )
            c_w = min(360, max(220, max_line_len * 7 + 35))
            c_h = 42 + len(c.members) * 19 + 15
            c.bounds = BoundingBox(w=c_w, h=c_h)

        # Grid-based hierarchical layout
        cols = 3 if num_classes <= 12 else 4
        if num_classes > 20:
            cols = 4

        start_x = 60
        start_y = 60
        col_gap = 65
        row_gap = 55

        col_widths = [0.0] * cols
        col_heights = [start_y] * cols

        # Place classes across columns balancing height
        for i, c in enumerate(classes):
            # Choose column with minimum current height
            col_idx = col_heights.index(min(col_heights))
            cx = start_x + col_idx * (310 + col_gap)
            cy = col_heights[col_idx]

            c.bounds.x = cx
            c.bounds.y = cy

            col_heights[col_idx] += c.bounds.h + row_gap

    # -------------------------------------------------------------
    # 5. STATE MACHINE LAYOUT
    # -------------------------------------------------------------
    def _layout_state_machine(self, diagram: UmlDiagram) -> None:
        states = list(diagram.entities.values())
        start_x = 70
        center_y = 180

        state_w = 160
        state_h = 55
        gap_x = 70

        # Sort states: initial first, normal states, final last
        ordered_states: List[UmlEntity] = []
        normal_states: List[UmlEntity] = []

        for s in states:
            if s.entity_type == "initial":
                ordered_states.insert(0, s)
            elif s.entity_type == "final":
                continue
            else:
                normal_states.append(s)

        # Append final states at the end
        finals = [s for s in states if s.entity_type == "final"]
        all_ordered = ordered_states + normal_states + finals

        # If too many states, arrange in 2 neat rows
        if len(all_ordered) > 5:
            mid = math.ceil(len(all_ordered) / 2)
            row1 = all_ordered[:mid]
            row2 = all_ordered[mid:]

            for i, s in enumerate(row1):
                sw = 32 if s.entity_type in ("initial", "final") else state_w
                sh = 32 if s.entity_type in ("initial", "final") else state_h
                s.bounds = BoundingBox(x=start_x + i * (state_w + gap_x), y=100, w=sw, h=sh)

            for i, s in enumerate(row2):
                sw = 32 if s.entity_type in ("initial", "final") else state_w
                sh = 32 if s.entity_type in ("initial", "final") else state_h
                # Reverse row 2 for smooth cycle
                s.bounds = BoundingBox(x=start_x + (len(row2) - 1 - i) * (state_w + gap_x), y=240, w=sw, h=sh)
        else:
            for i, s in enumerate(all_ordered):
                sw = 32 if s.entity_type in ("initial", "final") else state_w
                sh = 32 if s.entity_type in ("initial", "final") else state_h
                s.bounds = BoundingBox(x=start_x + i * (state_w + gap_x), y=center_y, w=sw, h=sh)

    # -------------------------------------------------------------
    # 6. COMPONENT LAYOUT
    # -------------------------------------------------------------
    def _layout_component(self, diagram: UmlDiagram) -> None:
        comps = list(diagram.entities.values())
        comp_w = 200
        comp_h = 60
        gap_x = 60
        gap_y = 50

        # Tiered grouping
        tiers: Dict[int, List[UmlEntity]] = {0: [], 1: [], 2: [], 3: []}
        for c in comps:
            name_l = c.name.lower()
            if "ui" in name_l or "frontend" in name_l:
                tiers[0].append(c)
            elif "api" in name_l or "auth" in name_l or "acl" in name_l or "rest" in name_l:
                tiers[1].append(c)
            elif "worker" in name_l or "data" in name_l or "kpi" in name_l or "profiler" in name_l or "quality" in name_l or "ai" in name_l:
                tiers[2].append(c)
            else:
                tiers[3].append(c)

        curr_y = 60
        for tier_idx in range(4):
            tier_items = tiers[tier_idx]
            if not tier_items:
                continue

            total_row_w = len(tier_items) * (comp_w + gap_x) - gap_x
            start_x = max(60, 500 - total_row_w / 2)

            for j, comp in enumerate(tier_items):
                cx = start_x + j * (comp_w + gap_x)
                comp.bounds = BoundingBox(x=cx, y=curr_y, w=comp_w, h=comp_h)

            curr_y += comp_h + gap_y

    # -------------------------------------------------------------
    # 7. DEPLOYMENT LAYOUT
    # -------------------------------------------------------------
    def _layout_deployment(self, diagram: UmlDiagram) -> None:
        # Separate root containers vs standalone
        containers = diagram.containers
        start_x = 60
        start_y = 60
        gap_x = 50

        for i, container in enumerate(containers):
            # Calculate container size from contained entities
            contained = [diagram.get_entity(eid) for eid in container.entity_ids if diagram.get_entity(eid)]
            c_w = 260
            c_h = max(180, len(contained) * 65 + 60)

            container.bounds = BoundingBox(
                x=start_x + i * (c_w + gap_x),
                y=start_y,
                w=c_w,
                h=c_h
            )

            # Position contained artifacts
            for j, entity in enumerate(contained):
                entity.bounds = BoundingBox(
                    x=container.bounds.x + 30,
                    y=container.bounds.y + 45 + j * 60,
                    w=200,
                    h=45
                )

        # Standalone entities (e.g. database, cloud)
        standalone = [e for e in diagram.entities.values() if not e.container_id and e.bounds.w == 0]
        st_y = start_y + 240
        for k, entity in enumerate(standalone):
            entity.bounds = BoundingBox(
                x=start_x + k * 220,
                y=st_y,
                w=180,
                h=60
            )

    # -------------------------------------------------------------
    # 8. GENERIC LAYOUT
    # -------------------------------------------------------------
    def _layout_generic(self, diagram: UmlDiagram) -> None:
        start_x, start_y = 80, 80
        for i, entity in enumerate(diagram.entities.values()):
            entity.bounds = BoundingBox(
                x=start_x + (i % 3) * 260,
                y=start_y + (i // 3) * 120,
                w=220,
                h=70
            )

    # -------------------------------------------------------------
    # NOTES LAYOUT
    # -------------------------------------------------------------
    def _layout_notes(self, diagram: UmlDiagram) -> None:
        for note in diagram.notes:
            target = diagram.get_entity(note.target_id)
            note_w = min(280, max(180, len(note.text) * 4 + 30))
            note_h = max(50, note.text.count("\n") * 18 + 40)

            if target and target.bounds.w > 0:
                tb = target.bounds
                if note.position == "bottom":
                    note.bounds = BoundingBox(x=tb.x, y=tb.y + tb.h + 15, w=note_w, h=note_h)
                elif note.position == "top":
                    note.bounds = BoundingBox(x=tb.x, y=max(20, tb.y - note_h - 15), w=note_w, h=note_h)
                elif note.position == "left":
                    note.bounds = BoundingBox(x=max(20, tb.x - note_w - 20), y=tb.y, w=note_w, h=note_h)
                else:  # right / over
                    note.bounds = BoundingBox(x=tb.x + tb.w + 20, y=tb.y, w=note_w, h=note_h)
            else:
                # Standalone note
                note.bounds = BoundingBox(x=60, y=600, w=note_w, h=note_h)

    # -------------------------------------------------------------
    # COLLISION RESOLUTION
    # -------------------------------------------------------------
    def _resolve_collisions(self, diagram: UmlDiagram) -> None:
        entities = list(diagram.entities.values())
        padding = 15.0

        # Run 2 relaxation passes
        for _ in range(2):
            for i in range(len(entities)):
                for j in range(i + 1, len(entities)):
                    e1 = entities[i]
                    e2 = entities[j]

                    if e1.bounds.w == 0 or e2.bounds.w == 0:
                        continue
                    if e1.container_id and e1.container_id == e2.container_id:
                        # Inside same container, keep spacing
                        pass

                    if e1.bounds.overlaps(e2.bounds, padding=padding):
                        # Shift the lower or rightward entity
                        if e2.bounds.y >= e1.bounds.y:
                            shift = (e1.bounds.y + e1.bounds.h + padding) - e2.bounds.y
                            e2.bounds.y += shift
                        else:
                            shift = (e2.bounds.y + e2.bounds.h + padding) - e1.bounds.y
                            e1.bounds.y += shift

    def _update_canvas_bounds(self, diagram: UmlDiagram) -> None:
        max_x = 1000.0
        max_y = 700.0

        for e in diagram.entities.values():
            max_x = max(max_x, e.bounds.x + e.bounds.w + 80)
            max_y = max(max_y, e.bounds.y + e.bounds.h + 80)

        for c in diagram.containers:
            max_x = max(max_x, c.bounds.x + c.bounds.w + 80)
            max_y = max(max_y, c.bounds.y + c.bounds.h + 80)

        for n in diagram.notes:
            max_x = max(max_x, n.bounds.x + n.bounds.w + 80)
            max_y = max(max_y, n.bounds.y + n.bounds.h + 80)

        diagram.canvas_bounds = BoundingBox(x=0, y=0, w=math.ceil(max_x), h=math.ceil(max_y))
