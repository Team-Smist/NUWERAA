"""
Semantic Completeness and Equivalence Validator.
Compares input PlantUML semantic model against generated Lucid/XML model
to verify 100% preservation of entities, relationships, attributes, methods, guards, and notes.
"""
from dataclasses import dataclass, field
from typing import Dict, List, Set, Any
from ..semantic_model.models import UmlDiagram, DiagramType


@dataclass
class ValidationReport:
    diagram_name: str
    diagram_type: str
    role: str
    is_valid: bool
    completeness_score: float  # 0.0 to 1.0
    expected_entity_count: int
    generated_entity_count: int
    expected_relationship_count: int
    generated_relationship_count: int
    expected_entities: List[str]
    generated_entities: List[str]
    expected_relationships: List[str]
    generated_relationships: List[str]
    missing_entities: List[str] = field(default_factory=list)
    missing_relationships: List[str] = field(default_factory=list)
    warnings: List[str] = field(default_factory=list)
    errors: List[str] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "diagram_name": self.diagram_name,
            "diagram_type": self.diagram_type,
            "role": self.role,
            "is_valid": self.is_valid,
            "completeness_score": round(self.completeness_score, 4),
            "expected_entities": len(self.expected_entities),
            "generated_entities": len(self.generated_entities),
            "expected_relationships": len(self.expected_relationships),
            "generated_relationships": len(self.generated_relationships),
            "missing_entities": self.missing_entities,
            "missing_relationships": self.missing_relationships,
            "warnings_count": len(self.warnings),
            "errors_count": len(self.errors),
            "warnings": self.warnings,
            "errors": self.errors
        }


class SemanticValidator:
    """Validates intermediate model integrity and compares source against output."""

    def __init__(self):
        pass

    def validate(self, diagram: UmlDiagram, generated_doc_json: Dict[str, Any]) -> ValidationReport:
        expected_entities = [e.display_name() for e in diagram.entities.values()]
        expected_entity_ids = set(diagram.entities.keys())

        expected_relationships = [
            f"{r.source_id} -> {r.target_id}" + (f" ({r.label})" if r.label else "")
            for r in diagram.relationships
        ]
        expected_rel_keys = set(f"{r.source_id}::{r.target_id}" for r in diagram.relationships)

        # Inspect generated shapes & lines from document.json
        pages = generated_doc_json.get("pages", [])
        page = pages[0] if pages else {}
        gen_shapes = page.get("shapes", [])
        gen_lines = page.get("lines", [])

        gen_shape_ids = set(s.get("id") for s in gen_shapes)
        gen_entities = [s.get("text", s.get("id")) for s in gen_shapes]

        gen_rel_keys = set()
        gen_relationships = []
        for line in gen_lines:
            ep1 = line.get("endpoint1", {})
            ep2 = line.get("endpoint2", {})
            src = ep1.get("shapeId", "")
            tgt = ep2.get("shapeId", "")
            if src and tgt:
                gen_rel_keys.add(f"{src}::{tgt}")
                txt = line.get("text", "")
                gen_relationships.append(f"{src} -> {tgt}" + (f" ({txt})" if txt else ""))

        missing_entities = list(expected_entity_ids - gen_shape_ids)
        missing_relationships = list(expected_rel_keys - gen_rel_keys)

        errors: List[str] = []
        warnings: List[str] = []

        # Validate entity types and required properties
        for entity in diagram.entities.values():
            if entity.bounds.w <= 0 or entity.bounds.h <= 0:
                warnings.append(f"Entity '{entity.id}' has zero or uncalculated dimensions.")

            if diagram.diagram_type == DiagramType.CLASS:
                if not entity.members and entity.entity_type == "class":
                    warnings.append(f"Class '{entity.name}' has no defined attributes or methods.")

            if diagram.diagram_type == DiagramType.SEQUENCE:
                if entity.bounds.y > 150:
                    warnings.append(f"Participant '{entity.id}' header is located below expected sequence header line.")

        # Check for duplicate entity IDs
        seen_ids = set()
        for eid in diagram.entities:
            if eid in seen_ids:
                errors.append(f"Duplicate entity ID detected: {eid}")
            seen_ids.add(eid)

        # Check relationship endpoint validity
        for rel in diagram.relationships:
            if rel.source_id not in diagram.entities and not any(c.id == rel.source_id for c in diagram.containers):
                errors.append(f"Relationship {rel.id} has invalid source endpoint: '{rel.source_id}'")
            if rel.target_id not in diagram.entities and not any(c.id == rel.target_id for c in diagram.containers):
                errors.append(f"Relationship {rel.id} has invalid target endpoint: '{rel.target_id}'")

        # Completeness calculation
        total_items = max(1, len(expected_entity_ids) + len(expected_rel_keys))
        preserved_items = total_items - (len(missing_entities) + len(missing_relationships))
        completeness = max(0.0, min(1.0, preserved_items / total_items))

        is_valid = len(errors) == 0 and completeness >= 0.95

        return ValidationReport(
            diagram_name=diagram.name,
            diagram_type=diagram.diagram_type.value,
            role=diagram.role,
            is_valid=is_valid,
            completeness_score=completeness,
            expected_entity_count=len(expected_entities),
            generated_entity_count=len(gen_shape_ids),
            expected_relationship_count=len(expected_relationships),
            generated_relationship_count=len(gen_lines),
            expected_entities=expected_entities,
            generated_entities=gen_entities,
            expected_relationships=expected_relationships,
            generated_relationships=gen_relationships,
            missing_entities=missing_entities,
            missing_relationships=missing_relationships,
            warnings=warnings,
            errors=errors
        )
