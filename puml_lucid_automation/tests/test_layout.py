"""
Unit tests for layout engine, spatial positioning, and canvas bounds.
"""
from puml_lucid_automation.src.parser.puml_parser import PlantUMLParser
from puml_lucid_automation.src.layout.layout_engine import LayoutEngine


def test_use_case_layout():
    content = """
    @startuml
    actor "Super Admin" as SA
    rectangle "NUWERAA Platform" {
      usecase "Login" as UC1
      usecase "Configure" as UC2
    }
    SA --> UC1
    SA --> UC2
    @enduml
    """
    parser = PlantUMLParser()
    diagram = parser.parse("uc.puml", content, "Super Admin")

    layout = LayoutEngine()
    layout.apply_layout(diagram)

    sa = diagram.entities["SA"]
    uc1 = diagram.entities["UC1"]
    container = diagram.containers[0]

    # Primary actor on the left
    assert sa.bounds.x < uc1.bounds.x
    # Use cases inside container
    assert uc1.bounds.x >= container.bounds.x
    assert uc1.bounds.w > 0 and uc1.bounds.h > 0
    # Canvas bounds adjusted
    assert diagram.canvas_bounds.w > 500


def test_sequence_layout():
    content = """
    @startuml
    participant UI
    participant API
    UI -> API : call
    API --> UI : return
    @enduml
    """
    parser = PlantUMLParser()
    diagram = parser.parse("seq.puml", content, "Member")

    layout = LayoutEngine()
    layout.apply_layout(diagram)

    ui = diagram.entities["UI"]
    api = diagram.entities["API"]

    assert ui.bounds.x < api.bounds.x
    assert len(diagram.relationships[0].waypoints) == 2
    # Ensure timeline order
    assert diagram.relationships[0].waypoints[0].y < diagram.relationships[1].waypoints[0].y


def test_class_layout():
    content = """
    @startuml
    class A {
      +id: UUID
    }
    class B {
      +id: UUID
    }
    A -- B
    @enduml
    """
    parser = PlantUMLParser()
    diagram = parser.parse("class.puml", content, "Admin")

    layout = LayoutEngine()
    layout.apply_layout(diagram)

    a = diagram.entities["A"]
    b = diagram.entities["B"]

    assert a.bounds.w > 0 and a.bounds.h > 0
    assert b.bounds.w > 0 and b.bounds.h > 0
    # No collision
    assert not a.bounds.overlaps(b.bounds, padding=5)
