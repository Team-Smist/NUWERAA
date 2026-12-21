"""
Semantic Intermediate Representation for UML Diagrams.
"""
from dataclasses import dataclass, field
from enum import Enum
from typing import List, Dict, Optional, Any


class DiagramType(str, Enum):
    USE_CASE = "USE_CASE"
    ACTIVITY = "ACTIVITY"
    SEQUENCE = "SEQUENCE"
    CLASS = "CLASS"
    STATE_MACHINE = "STATE_MACHINE"
    COMPONENT = "COMPONENT"
    DEPLOYMENT = "DEPLOYMENT"
    OBJECT = "OBJECT"
    PACKAGE = "PACKAGE"
    UNKNOWN = "UNKNOWN"


class ConversionStatus(str, Enum):
    SUCCESS = "SUCCESS"
    SUCCESS_WITH_WARNINGS = "SUCCESS_WITH_WARNINGS"
    PARTIAL = "PARTIAL"
    FAILED = "FAILED"
    SKIPPED_UNCHANGED = "SKIPPED_UNCHANGED"
    BLOCKED_BY_INTEGRATION = "BLOCKED_BY_INTEGRATION"


@dataclass
class BoundingBox:
    x: float = 0.0
    y: float = 0.0
    w: float = 0.0
    h: float = 0.0

    def to_dict(self) -> Dict[str, float]:
        return {
            "x": round(self.x, 2),
            "y": round(self.y, 2),
            "w": round(self.w, 2),
            "h": round(self.h, 2)
        }

    def overlaps(self, other: "BoundingBox", padding: float = 0.0) -> bool:
        return not (
            self.x + self.w + padding <= other.x or
            other.x + other.w + padding <= self.x or
            self.y + self.h + padding <= other.y or
            other.y + other.h + padding <= self.y
        )


@dataclass
class Point:
    x: float
    y: float


@dataclass
class UmlMember:
    name: str
    type: str = ""
    visibility: str = "+"  # +, -, #, ~
    is_method: bool = False
    parameters: str = ""

    def formatted(self) -> str:
        vis = self.visibility if self.visibility else "+"
        if self.is_method:
            param_str = f"({self.parameters})" if not self.name.endswith(")") else ""
            ret_str = f": {self.type}" if self.type else ""
            return f"{vis} {self.name}{param_str}{ret_str}".strip()
        else:
            type_str = f": {self.type}" if self.type else ""
            return f"{vis} {self.name}{type_str}".strip()


@dataclass
class UmlEntity:
    id: str
    name: str
    alias: str = ""
    entity_type: str = "rectangle"  # actor, usecase, class, state, component, node, artifact, database, action, decision, etc.
    stereotype: str = ""
    members: List[UmlMember] = field(default_factory=list)
    bounds: BoundingBox = field(default_factory=BoundingBox)
    container_id: Optional[str] = None
    is_primary: bool = False
    properties: Dict[str, Any] = field(default_factory=dict)

    def display_name(self) -> str:
        return self.name if self.name else self.alias or self.id


@dataclass
class UmlRelationship:
    id: str
    source_id: str
    target_id: str
    rel_type: str = "association"  # association, include, extend, generalization, composition, aggregation, dependency, message, transition, control_flow
    label: str = ""
    source_multiplicity: str = ""
    target_multiplicity: str = ""
    arrow_style: str = "solid"  # solid, dashed, dotted
    arrow_tail: str = "none"    # none, diamond, filled_diamond, triangle
    arrow_head: str = "arrow"   # arrow, open_arrow, triangle, filled_triangle, none
    direction: str = ""         # up, down, left, right, etc.
    message_order: int = 0
    is_return: bool = False
    guard: str = ""
    waypoints: List[Point] = field(default_factory=list)


@dataclass
class UmlContainer:
    id: str
    name: str
    container_type: str = "system_boundary"  # system_boundary, node, package, partition, alt_fragment
    bounds: BoundingBox = field(default_factory=BoundingBox)
    parent_id: Optional[str] = None
    entity_ids: List[str] = field(default_factory=list)
    guard: str = ""


@dataclass
class UmlNote:
    id: str
    text: str
    target_id: Optional[str] = None
    position: str = "right"  # left, right, top, bottom, over
    bounds: BoundingBox = field(default_factory=BoundingBox)


@dataclass
class UmlDiagram:
    name: str
    diagram_type: DiagramType
    role: str
    source_file: str
    source_hash: str
    title: str = ""
    layout_direction: str = "top to bottom"  # top to bottom, left to right
    entities: Dict[str, UmlEntity] = field(default_factory=dict)
    relationships: List[UmlRelationship] = field(default_factory=list)
    containers: List[UmlContainer] = field(default_factory=list)
    notes: List[UmlNote] = field(default_factory=list)
    canvas_bounds: BoundingBox = field(default_factory=lambda: BoundingBox(0, 0, 1200, 800))
    validation_errors: List[str] = field(default_factory=list)
    validation_warnings: List[str] = field(default_factory=list)

    def add_entity(self, entity: UmlEntity) -> None:
        self.entities[entity.id] = entity

    def get_entity(self, entity_id: str) -> Optional[UmlEntity]:
        return self.entities.get(entity_id)

    def summary(self) -> Dict[str, Any]:
        return {
            "name": self.name,
            "title": self.title,
            "role": self.role,
            "diagram_type": self.diagram_type.value,
            "source_file": self.source_file,
            "entity_count": len(self.entities),
            "relationship_count": len(self.relationships),
            "container_count": len(self.containers),
            "note_count": len(self.notes),
            "entities": [e.display_name() for e in self.entities.values()],
            "relationships": [f"{r.source_id} -> {r.target_id} ({r.rel_type})" for r in self.relationships]
        }
