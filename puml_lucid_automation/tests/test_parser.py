"""
Unit tests for PlantUML parser and diagram type detection.
"""
import pytest
from puml_lucid_automation.src.parser.detector import DiagramTypeDetector
from puml_lucid_automation.src.parser.puml_parser import PlantUMLParser
from puml_lucid_automation.src.semantic_model.models import DiagramType


def test_use_case_parsing():
    content = """
    @startuml
    left to right direction
    actor "Super Admin" as SA
    rectangle "NUWERAA Platform" {
      usecase "Authenticate with MFA" as UC1
      usecase "Manage Organization Profile" as UC2
    }
    SA --> UC1
    SA --> UC2
    UC1 .> UC2 : <<include>>
    @enduml
    """
    dtype, conf = DiagramTypeDetector.detect("test_uc.puml", content)
    assert dtype == DiagramType.USE_CASE

    parser = PlantUMLParser()
    diagram = parser.parse("test_uc.puml", content, role="Super Admin")

    assert len(diagram.entities) == 3
    assert "SA" in diagram.entities
    assert "UC1" in diagram.entities
    assert "UC2" in diagram.entities
    assert len(diagram.relationships) == 3
    assert len(diagram.containers) == 1
    assert diagram.containers[0].name == "NUWERAA Platform"


def test_sequence_parsing():
    content = """
    @startuml
    actor "Team Leader" as TL
    participant "Web UI" as UI
    participant "REST API" as API
    database PostgreSQL as DB

    TL -> UI: Select Member
    UI -> API: POST transfer
    API -> DB: Query status
    DB --> API: Result
    @enduml
    """
    dtype, _ = DiagramTypeDetector.detect("test_seq.puml", content)
    assert dtype == DiagramType.SEQUENCE

    parser = PlantUMLParser()
    diagram = parser.parse("test_seq.puml", content, role="Team Leader")

    assert len(diagram.entities) == 4
    assert len(diagram.relationships) == 4
    # Verify strict message order
    assert diagram.relationships[0].label == "Select Member"
    assert diagram.relationships[0].message_order == 1
    assert diagram.relationships[3].is_return is True


def test_class_parsing():
    content = """
    @startuml
    class Organization {
      +id: UUID
      +name: string
      +status: string
    }
    class OrganizationUnit {
      +id: UUID
      +parentUnitId: UUID?
    }
    Organization "1" -- "0..*" OrganizationUnit : parent/children
    @enduml
    """
    dtype, _ = DiagramTypeDetector.detect("test_class.puml", content)
    assert dtype == DiagramType.CLASS

    parser = PlantUMLParser()
    diagram = parser.parse("test_class.puml", content, role="Super Admin")

    assert len(diagram.entities) == 2
    org = diagram.entities["Organization"]
    assert len(org.members) == 3
    assert org.members[0].name == "id"
    assert org.members[0].type == "UUID"
    assert len(diagram.relationships) == 1
    rel = diagram.relationships[0]
    assert rel.source_multiplicity == "1"
    assert rel.target_multiplicity == "0..*"


def test_activity_parsing():
    content = """
    @startuml
    start
    :Authenticate user;
    if (Valid credentials?) then (yes)
      :Generate JWT;
    else (no)
      :Return 401;
    endif
    stop
    @enduml
    """
    dtype, _ = DiagramTypeDetector.detect("test_act.puml", content)
    assert dtype == DiagramType.ACTIVITY

    parser = PlantUMLParser()
    diagram = parser.parse("test_act.puml", content, role="Admin")

    assert len(diagram.entities) >= 5
    assert any(e.entity_type == "initial" for e in diagram.entities.values())
    assert any(e.entity_type == "final" for e in diagram.entities.values())
    assert any(e.entity_type == "decision" for e in diagram.entities.values())


def test_state_machine_parsing():
    content = """
    @startuml
    [*] --> DRAFT
    DRAFT --> ACTIVE : approve
    ACTIVE --> [*] : close
    @enduml
    """
    dtype, _ = DiagramTypeDetector.detect("test_state.puml", content)
    assert dtype == DiagramType.STATE_MACHINE

    parser = PlantUMLParser()
    diagram = parser.parse("test_state.puml", content, role="Admin")

    assert "initial_pseudostate" in diagram.entities
    assert "DRAFT" in diagram.entities
    assert "ACTIVE" in diagram.entities
    assert "final_pseudostate" in diagram.entities
    assert len(diagram.relationships) == 3
