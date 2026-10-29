"""
Unit tests for Lucid Standard Import generator and Draw.io exporter.
"""
import os
import json
import zipfile
import tempfile
from puml_lucid_automation.src.parser.puml_parser import PlantUMLParser
from puml_lucid_automation.src.layout.layout_engine import LayoutEngine
from puml_lucid_automation.src.lucid_integration.lucid_standard_import import LucidStandardImportGenerator
from puml_lucid_automation.src.lucid_integration.drawio_exporter import DrawioExporter


def test_lucid_standard_import_generation():
    content = """
    @startuml
    class User {
      +id: UUID
      +name: string
    }
    @enduml
    """
    parser = PlantUMLParser()
    diagram = parser.parse("user.puml", content, "Super Admin")

    layout = LayoutEngine()
    layout.apply_layout(diagram)

    generator = LucidStandardImportGenerator()
    doc_json = generator.build_document_json(diagram)

    assert doc_json["version"] == 1
    assert doc_json["product"] == "lucidchart"
    assert len(doc_json["pages"]) == 1
    page = doc_json["pages"][0]
    assert len(page["shapes"]) == 1
    shape = page["shapes"][0]
    assert shape["id"] == "User"
    assert "boundingBox" in shape
    assert shape["boundingBox"]["w"] > 0

    # Test zip packaging
    temp_dir = tempfile.mkdtemp()
    pkg_path = os.path.join(temp_dir, "test.lucid")
    generator.generate_package(diagram, pkg_path)

    assert os.path.exists(pkg_path)
    with zipfile.ZipFile(pkg_path, "r") as zf:
        namelist = zf.namelist()
        assert "document.json" in namelist
        doc_bytes = zf.read("document.json")
        loaded_doc = json.loads(doc_bytes.decode("utf-8"))
        assert loaded_doc["version"] == 1


def test_drawio_export():
    content = """
    @startuml
    actor Admin
    usecase "View Report" as UC
    Admin --> UC
    @enduml
    """
    parser = PlantUMLParser()
    diagram = parser.parse("admin_uc.puml", content, "Admin")
    LayoutEngine().apply_layout(diagram)

    exporter = DrawioExporter()
    xml_str = exporter.build_xml(diagram)

    assert '<?xml version="1.0" encoding="UTF-8"?>' in xml_str
    assert '<mxfile' in xml_str
    assert 'shape=umlActor' in xml_str
    assert 'ellipse;' in xml_str
    assert 'source="Admin"' in xml_str
    assert 'target="UC"' in xml_str
