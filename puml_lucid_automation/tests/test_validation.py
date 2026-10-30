"""
Unit tests for semantic validator and layout auditor.
"""
from puml_lucid_automation.src.parser.puml_parser import PlantUMLParser
from puml_lucid_automation.src.layout.layout_engine import LayoutEngine
from puml_lucid_automation.src.lucid_integration.lucid_standard_import import LucidStandardImportGenerator
from puml_lucid_automation.src.validation.semantic_validator import SemanticValidator
from puml_lucid_automation.src.validation.layout_validator import LayoutValidator


def test_semantic_validator():
    content = """
    @startuml
    class Organization {
      +id: UUID
    }
    class Team {
      +id: UUID
    }
    Organization "1" -- "0..*" Team
    @enduml
    """
    parser = PlantUMLParser()
    diagram = parser.parse("domain.puml", content, "Super Admin")
    LayoutEngine().apply_layout(diagram)

    generator = LucidStandardImportGenerator()
    doc_json = generator.build_document_json(diagram)

    validator = SemanticValidator()
    report = validator.validate(diagram, doc_json)

    assert report.is_valid is True
    assert report.completeness_score == 1.0
    assert len(report.missing_entities) == 0
    assert len(report.missing_relationships) == 0


def test_layout_auditor():
    content = """
    @startuml
    class A
    class B
    A -- B
    @enduml
    """
    parser = PlantUMLParser()
    diagram = parser.parse("ab.puml", content, "Admin")
    LayoutEngine().apply_layout(diagram)

    auditor = LayoutValidator()
    audit = auditor.audit_layout(diagram)

    assert audit["is_clean"] is True
    assert audit["collision_count"] == 0
