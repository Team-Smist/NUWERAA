"""
Comprehensive PlantUML Parser supporting all 7 UML diagram types.
Extracts entities, relationships, attributes, methods, notes, and containers
into a strongly-typed UmlDiagram intermediate model.
"""
import re
import hashlib
from typing import Dict, List, Optional, Tuple
from ..semantic_model.models import (
    UmlDiagram, UmlEntity, UmlRelationship, UmlMember, UmlContainer, UmlNote,
    DiagramType, BoundingBox
)
from .detector import DiagramTypeDetector


class PlantUMLParser:
    def __init__(self):
        pass

    def parse(self, filename: str, content: str, role: str = "General") -> UmlDiagram:
        diagram_type, _ = DiagramTypeDetector.detect(filename, content)
        source_hash = hashlib.sha256(content.encode("utf-8")).hexdigest()

        # Extract title from @startuml if present
        title_match = re.search(r'@startuml\s+([A-Za-z0-9_]+)', content)
        title = title_match.group(1) if title_match else filename.replace(".puml", "").replace("_", " ")

        diagram_name = f"NUWERAA | {role} | {title}"

        direction = "top to bottom"
        if "left to right direction" in content.lower():
            direction = "left to right"

        diagram = UmlDiagram(
            name=diagram_name,
            diagram_type=diagram_type,
            role=role,
            source_file=filename,
            source_hash=source_hash,
            title=title,
            layout_direction=direction
        )

        # Dispatch based on diagram type
        if diagram_type == DiagramType.USE_CASE:
            self._parse_use_case(diagram, content)
        elif diagram_type == DiagramType.ACTIVITY:
            self._parse_activity(diagram, content)
        elif diagram_type == DiagramType.SEQUENCE:
            self._parse_sequence(diagram, content)
        elif diagram_type == DiagramType.CLASS:
            self._parse_class(diagram, content)
        elif diagram_type == DiagramType.STATE_MACHINE:
            self._parse_state_machine(diagram, content)
        elif diagram_type == DiagramType.COMPONENT:
            self._parse_component(diagram, content)
        elif diagram_type == DiagramType.DEPLOYMENT:
            self._parse_deployment(diagram, content)
        else:
            self._parse_generic(diagram, content)

        # Common note parsing
        self._parse_notes(diagram, content)

        return diagram

    # -------------------------------------------------------------
    # 1. USE CASE PARSER
    # -------------------------------------------------------------
    def _parse_use_case(self, diagram: UmlDiagram, content: str):
        lines = content.splitlines()
        in_rectangle = False
        current_container: Optional[UmlContainer] = None

        for line in lines:
            stripped = line.strip()
            if not stripped or stripped.startswith("'") or stripped.startswith("@"):
                continue

            # Rectangle / System boundary: rectangle "NUWERAA Platform" { or rectangle NUWERAA {
            rect_match = re.match(r'rectangle\s+("?)([^"{\s]+(?:\s+[^"{\s]+)*)\1\s*\{', stripped)
            if rect_match:
                in_rectangle = True
                name = rect_match.group(2)
                container_id = "boundary_" + re.sub(r'[^a-zA-Z0-9_]', '_', name)
                current_container = UmlContainer(
                    id=container_id,
                    name=name,
                    container_type="system_boundary"
                )
                diagram.containers.append(current_container)
                continue

            if in_rectangle and stripped == "}":
                in_rectangle = False
                current_container = None
                continue

            # Actor declaration: actor "Super Admin" as SA or actor Admin
            actor_match = re.match(r'actor\s+("?)([^"]+?)\1(?:\s+as\s+([A-Za-z0-9_]+))?$', stripped)
            if actor_match:
                name = actor_match.group(2)
                alias = actor_match.group(3) or name
                entity_id = alias
                is_primary = (diagram.role.lower() in name.lower())
                entity = UmlEntity(
                    id=entity_id,
                    name=name,
                    alias=alias,
                    entity_type="actor",
                    is_primary=is_primary
                )
                diagram.add_entity(entity)
                continue

            # Use case declaration: usecase "Authenticate with MFA" as UC1 or (Use Case) as UC1
            uc_match = re.match(r'(?:usecase|\()\s*("?)([^")]+)\1\s*\)?(?:\s+as\s+([A-Za-z0-9_]+))?$', stripped)
            if uc_match:
                name = uc_match.group(2)
                alias = uc_match.group(3) or name
                entity_id = alias
                entity = UmlEntity(
                    id=entity_id,
                    name=name,
                    alias=alias,
                    entity_type="usecase",
                    container_id=current_container.id if current_container else None
                )
                diagram.add_entity(entity)
                if current_container:
                    current_container.entity_ids.append(entity_id)
                continue

            # Relationships:
            # SA --> UC1
            # UC7 .> UC20 : <<include>>
            # TL --> UC14 : submits request
            rel_match = re.match(r'([A-Za-z0-9_]+)\s*(\.|-){1,2}(>|\s*>\s*|\s*-->\s*|\s*-\s*)\s*([A-Za-z0-9_]+)(?:\s*:\s*(.+))?$', stripped)
            if rel_match:
                src = rel_match.group(1)
                symbol = rel_match.group(2)
                tgt = rel_match.group(4)
                label = (rel_match.group(5) or "").strip()

                rel_type = "association"
                style = "solid"
                arrow_head = "arrow"

                if symbol == ".":
                    style = "dashed"

                if "<<include>>" in label.lower():
                    rel_type = "include"
                    style = "dashed"
                elif "<<extend>>" in label.lower():
                    rel_type = "extend"
                    style = "dashed"

                rel = UmlRelationship(
                    id=f"rel_{src}_{tgt}_{len(diagram.relationships)}",
                    source_id=src,
                    target_id=tgt,
                    rel_type=rel_type,
                    label=label,
                    arrow_style=style,
                    arrow_head=arrow_head
                )
                diagram.relationships.append(rel)

    # -------------------------------------------------------------
    # 2. ACTIVITY PARSER
    # -------------------------------------------------------------
    def _parse_activity(self, diagram: UmlDiagram, content: str):
        lines = content.splitlines()
        node_counter = 0
        last_node_id: Optional[str] = None
        branch_stack: List[Dict] = []  # Stack of decisions for nested ifs

        for line in lines:
            stripped = line.strip()
            if not stripped or stripped.startswith("'") or stripped.startswith("@"):
                continue

            # Start node
            if stripped == "start":
                node_id = "initial_node"
                entity = UmlEntity(id=node_id, name="Start", entity_type="initial")
                diagram.add_entity(entity)
                last_node_id = node_id
                continue

            # Stop node
            if stripped == "stop":
                node_id = "final_node"
                entity = UmlEntity(id=node_id, name="Stop", entity_type="final")
                diagram.add_entity(entity)
                if last_node_id:
                    rel = UmlRelationship(
                        id=f"flow_{last_node_id}_{node_id}",
                        source_id=last_node_id,
                        target_id=node_id,
                        rel_type="control_flow"
                    )
                    diagram.relationships.append(rel)
                last_node_id = None
                continue

            # Decision: if (Condition?) then (yes)
            if_match = re.match(r'if\s*\(([^)]+)\)\s*then(?:\s*\(([^)]+)\))?', stripped)
            if if_match:
                node_counter += 1
                cond_text = if_match.group(1).strip()
                then_label = if_match.group(2) or "yes"
                dec_id = f"dec_{node_counter}"

                entity = UmlEntity(id=dec_id, name=cond_text, entity_type="decision")
                diagram.add_entity(entity)

                if last_node_id:
                    rel = UmlRelationship(
                        id=f"flow_{last_node_id}_{dec_id}",
                        source_id=last_node_id,
                        target_id=dec_id,
                        rel_type="control_flow"
                    )
                    diagram.relationships.append(rel)

                branch_stack.append({
                    "decision_id": dec_id,
                    "then_label": then_label,
                    "then_last_node": None,
                    "else_last_node": None,
                    "in_else": False
                })
                last_node_id = dec_id
                continue

            # Else branch: else (no)
            else_match = re.match(r'else(?:\s*\(([^)]+)\))?', stripped)
            if else_match and branch_stack:
                branch_info = branch_stack[-1]
                branch_info["then_last_node"] = last_node_id
                branch_info["in_else"] = True
                branch_info["else_label"] = else_match.group(1) or "no"
                # Connect decision directly to the start of the else branch
                last_node_id = branch_info["decision_id"]
                continue

            # Endif: merge node
            if stripped == "endif" and branch_stack:
                branch_info = branch_stack.pop()
                node_counter += 1
                merge_id = f"merge_{node_counter}"
                entity = UmlEntity(id=merge_id, name="", entity_type="merge")
                diagram.add_entity(entity)

                # Connect then-branch last node to merge
                then_last = branch_info["then_last_node"]
                if then_last and then_last != branch_info["decision_id"]:
                    diagram.relationships.append(UmlRelationship(
                        id=f"flow_{then_last}_{merge_id}",
                        source_id=then_last,
                        target_id=merge_id,
                        rel_type="control_flow"
                    ))

                # Connect else-branch last node to merge
                else_last = last_node_id
                if else_last and else_last != branch_info["decision_id"]:
                    diagram.relationships.append(UmlRelationship(
                        id=f"flow_{else_last}_{merge_id}",
                        source_id=else_last,
                        target_id=merge_id,
                        rel_type="control_flow"
                    ))

                last_node_id = merge_id
                continue

            # Action node: :Action text;
            act_match = re.match(r':([^;]+);', stripped)
            if act_match:
                node_counter += 1
                act_text = act_match.group(1).strip()
                act_id = f"act_{node_counter}"
                entity = UmlEntity(id=act_id, name=act_text, entity_type="action")
                diagram.add_entity(entity)

                if last_node_id:
                    branch_label = ""
                    if branch_stack and last_node_id == branch_stack[-1]["decision_id"]:
                        if branch_stack[-1]["in_else"]:
                            branch_label = branch_stack[-1].get("else_label", "no")
                        else:
                            branch_label = branch_stack[-1].get("then_label", "yes")

                    rel = UmlRelationship(
                        id=f"flow_{last_node_id}_{act_id}",
                        source_id=last_node_id,
                        target_id=act_id,
                        label=branch_label,
                        rel_type="control_flow"
                    )
                    diagram.relationships.append(rel)

                last_node_id = act_id

    # -------------------------------------------------------------
    # 3. SEQUENCE PARSER
    # -------------------------------------------------------------
    def _parse_sequence(self, diagram: UmlDiagram, content: str):
        lines = content.splitlines()
        msg_order = 0
        current_fragment: Optional[UmlContainer] = None

        for line in lines:
            stripped = line.strip()
            if not stripped or stripped.startswith("'") or stripped.startswith("@"):
                continue

            # Participant / Actor / Boundary / Control / Database / Collections
            part_match = re.match(r'(actor|participant|boundary|control|entity|database|collections)\s+("?)([^"]+?)\2(?:\s+as\s+([A-Za-z0-9_]+))?$', stripped)
            if part_match:
                elem_type = part_match.group(1)
                name = part_match.group(3)
                alias = part_match.group(4) or name
                entity_id = alias
                is_primary = (elem_type == "actor" or "admin" in name.lower() or "member" in name.lower() or "leader" in name.lower())
                entity = UmlEntity(
                    id=entity_id,
                    name=name,
                    alias=alias,
                    entity_type=elem_type,
                    is_primary=is_primary
                )
                diagram.add_entity(entity)
                continue

            # Combined fragments: alt allowed / else denied / end / opt / loop
            frag_match = re.match(r'(alt|opt|loop|critical|group)\s*(.*)', stripped)
            if frag_match:
                frag_type = frag_match.group(1)
                frag_guard = frag_match.group(2).strip()
                frag_id = f"frag_{len(diagram.containers)}"
                current_fragment = UmlContainer(
                    id=frag_id,
                    name=frag_type,
                    container_type="alt_fragment",
                    guard=frag_guard
                )
                diagram.containers.append(current_fragment)
                continue

            if stripped == "end":
                current_fragment = None
                continue

            # Message: A -> B : Label or A --> B : Label
            msg_match = re.match(r'([A-Za-z0-9_]+)\s*(-{1,2}>)\s*([A-Za-z0-9_]+)\s*:\s*(.+)$', stripped)
            if msg_match:
                msg_order += 1
                src = msg_match.group(1)
                arrow = msg_match.group(2)
                tgt = msg_match.group(3)
                label = msg_match.group(4).strip()

                is_return = (arrow == "-->")
                style = "dashed" if is_return else "solid"

                # If source or target wasn't explicitly declared as participant, declare it now
                if src not in diagram.entities:
                    diagram.add_entity(UmlEntity(id=src, name=src, entity_type="participant"))
                if tgt not in diagram.entities:
                    diagram.add_entity(UmlEntity(id=tgt, name=tgt, entity_type="participant"))

                rel = UmlRelationship(
                    id=f"msg_{msg_order}",
                    source_id=src,
                    target_id=tgt,
                    rel_type="message",
                    label=label,
                    arrow_style=style,
                    arrow_head="arrow",
                    message_order=msg_order,
                    is_return=is_return
                )
                diagram.relationships.append(rel)

    # -------------------------------------------------------------
    # 4. CLASS PARSER
    # -------------------------------------------------------------
    def _parse_class(self, diagram: UmlDiagram, content: str):
        lines = content.splitlines()
        current_class: Optional[UmlEntity] = None
        in_class_body = False

        for line in lines:
            stripped = line.strip()
            if not stripped or stripped.startswith("'") or stripped.startswith("@") or stripped.startswith("skinparam") or stripped.startswith("hide"):
                continue

            # Class header: class Organization { or class Organization
            class_header_match = re.match(r'(?:class|interface)\s+([A-Za-z0-9_]+)(?:\s*\{)?$', stripped)
            if class_header_match:
                name = class_header_match.group(1)
                current_class = UmlEntity(id=name, name=name, entity_type="class")
                diagram.add_entity(current_class)
                in_class_body = "{" in stripped
                continue

            if in_class_body:
                if stripped == "}":
                    in_class_body = False
                    current_class = None
                    continue

                # Member in class: +id: UUID or +name: string or +calculate(): decimal
                if current_class:
                    vis_char = "+"
                    member_line = stripped
                    if member_line[0] in "+-#~":
                        vis_char = member_line[0]
                        member_line = member_line[1:].strip()

                    is_method = "(" in member_line and ")" in member_line
                    type_str = ""
                    name_str = member_line

                    if ":" in member_line:
                        parts = member_line.split(":", 1)
                        name_str = parts[0].strip()
                        type_str = parts[1].strip()

                    member = UmlMember(
                        name=name_str,
                        type=type_str,
                        visibility=vis_char,
                        is_method=is_method
                    )
                    current_class.members.append(member)
                continue

            # Class relationships:
            # Organization "1" -- "0..*" OrganizationUnit
            # OrganizationUnit "0..1" -- "0..*" OrganizationUnit : parent/children
            # KPIDefinition "1" -- "0..*" KPIAssignment
            class_rel_match = re.match(
                r'([A-Za-z0-9_]+)(?:\s+"([^"]*)")?\s*([<*o]?-{1,2}(?:\||\>)?|-{1,2}[*o>])\s*(?:"([^"]*)")?\s*([A-Za-z0-9_]+)(?:\s*:\s*(.+))?$',
                stripped
            )
            if class_rel_match:
                src = class_rel_match.group(1)
                src_mult = class_rel_match.group(2) or ""
                rel_sym = class_rel_match.group(3)
                tgt_mult = class_rel_match.group(4) or ""
                tgt = class_rel_match.group(5)
                label = (class_rel_match.group(6) or "").strip()

                rel_type = "association"
                style = "solid"
                arrow_tail = "none"
                arrow_head = "none"

                if "*--" in rel_sym:
                    rel_type = "composition"
                    arrow_tail = "filled_diamond"
                elif "o--" in rel_sym:
                    rel_type = "aggregation"
                    arrow_tail = "diamond"
                elif "<|--" in rel_sym:
                    rel_type = "generalization"
                    arrow_head = "triangle"
                elif "..>" in rel_sym:
                    rel_type = "dependency"
                    style = "dashed"
                    arrow_head = "arrow"

                rel = UmlRelationship(
                    id=f"class_rel_{src}_{tgt}_{len(diagram.relationships)}",
                    source_id=src,
                    target_id=tgt,
                    rel_type=rel_type,
                    label=label,
                    source_multiplicity=src_mult,
                    target_multiplicity=tgt_mult,
                    arrow_style=style,
                    arrow_tail=arrow_tail,
                    arrow_head=arrow_head
                )
                diagram.relationships.append(rel)

    # -------------------------------------------------------------
    # 5. STATE MACHINE PARSER
    # -------------------------------------------------------------
    def _parse_state_machine(self, diagram: UmlDiagram, content: str):
        lines = content.splitlines()

        for line in lines:
            stripped = line.strip()
            if not stripped or stripped.startswith("'") or stripped.startswith("@"):
                continue

            # Explicit state: state "State Name" as S1 or state S1
            state_match = re.match(r'state\s+("?)([^"]+?)\1(?:\s+as\s+([A-Za-z0-9_]+))?$', stripped)
            if state_match:
                name = state_match.group(2)
                alias = state_match.group(3) or name
                diagram.add_entity(UmlEntity(id=alias, name=name, entity_type="state"))
                continue

            # Transitions:
            # [*] --> DRAFT
            # DRAFT --> TESTING : run tests
            # ACTIVE --> [*] : archive
            trans_match = re.match(r'(\[\*\]|[A-Za-z0-9_]+)\s*-->\s*(\[\*\]|[A-Za-z0-9_]+)(?:\s*:\s*(.+))?$', stripped)
            if trans_match:
                src_raw = trans_match.group(1)
                tgt_raw = trans_match.group(2)
                label = (trans_match.group(3) or "").strip()

                src_id = "initial_pseudostate" if src_raw == "[*]" else src_raw
                tgt_id = "final_pseudostate" if tgt_raw == "[*]" else tgt_raw

                if src_raw == "[*]" and src_id not in diagram.entities:
                    diagram.add_entity(UmlEntity(id=src_id, name="Start", entity_type="initial"))
                elif src_id not in diagram.entities and src_raw != "[*]":
                    diagram.add_entity(UmlEntity(id=src_id, name=src_id, entity_type="state"))

                if tgt_raw == "[*]" and tgt_id not in diagram.entities:
                    diagram.add_entity(UmlEntity(id=tgt_id, name="End", entity_type="final"))
                elif tgt_id not in diagram.entities and tgt_raw != "[*]":
                    diagram.add_entity(UmlEntity(id=tgt_id, name=tgt_id, entity_type="state"))

                rel = UmlRelationship(
                    id=f"trans_{src_id}_{tgt_id}_{len(diagram.relationships)}",
                    source_id=src_id,
                    target_id=tgt_id,
                    rel_type="transition",
                    label=label,
                    arrow_head="arrow"
                )
                diagram.relationships.append(rel)

    # -------------------------------------------------------------
    # 6. COMPONENT PARSER
    # -------------------------------------------------------------
    def _parse_component(self, diagram: UmlDiagram, content: str):
        lines = content.splitlines()

        for line in lines:
            stripped = line.strip()
            if not stripped or stripped.startswith("'") or stripped.startswith("@"):
                continue

            # component "Web UI\nReact + TypeScript" as UI
            # database "PostgreSQL" as DB
            comp_match = re.match(r'(component|database|interface)\s+("?)([^"]+?)\2(?:\s+as\s+([A-Za-z0-9_]+))?$', stripped)
            if comp_match:
                elem_type = comp_match.group(1)
                name = comp_match.group(3).replace("\\n", "\n")
                alias = comp_match.group(4) or name.split("\n")[0].strip()
                diagram.add_entity(UmlEntity(id=alias, name=name, entity_type=elem_type))
                continue

            # Relationships: UI --> API or DASH --> AI : authorized KPI context
            rel_match = re.match(r'([A-Za-z0-9_]+)\s*-->\s*([A-Za-z0-9_]+)(?:\s*:\s*(.+))?$', stripped)
            if rel_match:
                src = rel_match.group(1)
                tgt = rel_match.group(2)
                label = (rel_match.group(3) or "").strip()

                if src not in diagram.entities:
                    diagram.add_entity(UmlEntity(id=src, name=src, entity_type="component"))
                if tgt not in diagram.entities:
                    diagram.add_entity(UmlEntity(id=tgt, name=tgt, entity_type="component"))

                rel = UmlRelationship(
                    id=f"comp_rel_{src}_{tgt}_{len(diagram.relationships)}",
                    source_id=src,
                    target_id=tgt,
                    rel_type="dependency",
                    label=label,
                    arrow_head="arrow"
                )
                diagram.relationships.append(rel)

    # -------------------------------------------------------------
    # 7. DEPLOYMENT PARSER
    # -------------------------------------------------------------
    def _parse_deployment(self, diagram: UmlDiagram, content: str):
        lines = content.splitlines()
        container_stack: List[UmlContainer] = []

        for line in lines:
            stripped = line.strip()
            if not stripped or stripped.startswith("'") or stripped.startswith("@"):
                continue

            # Node container: node "User Device / Browser" { or node "Web/API Runtime" {
            node_match = re.match(r'(node|cloud|database)\s+("?)([^"{]+?)\2(?:\s+as\s+([A-Za-z0-9_]+))?\s*\{', stripped)
            if node_match:
                elem_type = node_match.group(1)
                name = node_match.group(3)
                alias = node_match.group(4) or "node_" + re.sub(r'[^a-zA-Z0-9_]', '_', name)
                parent_id = container_stack[-1].id if container_stack else None
                container = UmlContainer(
                    id=alias,
                    name=name,
                    container_type=elem_type,
                    parent_id=parent_id
                )
                diagram.containers.append(container)
                container_stack.append(container)
                continue

            if stripped == "}" and container_stack:
                container_stack.pop()
                continue

            # Standalone node/database/cloud: database "PostgreSQL" as DB
            elem_match = re.match(r'(node|cloud|database|artifact)\s+("?)([^"]+?)\2(?:\s+as\s+([A-Za-z0-9_]+))?$', stripped)
            if elem_match:
                elem_type = elem_match.group(1)
                name = elem_match.group(3)
                alias = elem_match.group(4) or name
                container_id = container_stack[-1].id if container_stack else None
                entity = UmlEntity(id=alias, name=name, entity_type=elem_type, container_id=container_id)
                diagram.add_entity(entity)
                if container_stack:
                    container_stack[-1].entity_ids.append(alias)
                continue

            # Relationships: "NUWERAA Web UI" --> "Modular Monolith API" : HTTPS / REST
            rel_match = re.match(r'("?)([^"]+?)\1\s*-->\s*("?)([^"]+?)\3(?:\s*:\s*(.+))?$', stripped)
            if rel_match:
                src_raw = rel_match.group(2).strip()
                tgt_raw = rel_match.group(4).strip()
                label = (rel_match.group(5) or "").strip()

                src_id = self._find_or_create_entity_id(diagram, src_raw, "artifact")
                tgt_id = self._find_or_create_entity_id(diagram, tgt_raw, "artifact")

                rel = UmlRelationship(
                    id=f"deploy_rel_{src_id}_{tgt_id}_{len(diagram.relationships)}",
                    source_id=src_id,
                    target_id=tgt_id,
                    rel_type="communication",
                    label=label,
                    arrow_head="arrow"
                )
                diagram.relationships.append(rel)

    def _find_or_create_entity_id(self, diagram: UmlDiagram, name: str, default_type: str) -> str:
        # Check if name is already an entity id or alias or display name
        for eid, entity in diagram.entities.items():
            if eid == name or entity.alias == name or entity.name == name:
                return eid
        # Check containers
        for container in diagram.containers:
            if container.id == name or container.name == name:
                return container.id

        # Create new
        new_id = name
        diagram.add_entity(UmlEntity(id=new_id, name=name, entity_type=default_type))
        return new_id

    # -------------------------------------------------------------
    # 8. GENERIC PARSER
    # -------------------------------------------------------------
    def _parse_generic(self, diagram: UmlDiagram, content: str):
        # Fallback for unrecognized diagrams
        diagram.add_entity(UmlEntity(id="generic_root", name=diagram.title, entity_type="rectangle"))

    # -------------------------------------------------------------
    # NOTES PARSER (Common across all diagrams)
    # -------------------------------------------------------------
    def _parse_notes(self, diagram: UmlDiagram, content: str):
        # Multi-line notes: note right of Target \n ... \n end note
        note_matches = re.finditer(r'note\s+(right|left|bottom|top|over)\s+(?:of\s+)?([A-Za-z0-9_,\s]+)\n(.*?)\nend\s*note', content, re.DOTALL)
        for m in note_matches:
            pos = m.group(1).strip()
            target_str = m.group(2).strip()
            text = m.group(3).strip()
            note_id = f"note_{len(diagram.notes)}"
            diagram.notes.append(UmlNote(
                id=note_id,
                text=text,
                target_id=target_str,
                position=pos
            ))
