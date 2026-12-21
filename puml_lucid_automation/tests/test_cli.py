"""
Integration tests for CLI batch generator.
"""
import os
import shutil
import tempfile
from scripts.generate_diagrams import BatchDiagramGenerator


def test_cli_batch_run():
    temp_dir = tempfile.mkdtemp()
    input_file = os.path.join(temp_dir, "sample.puml")
    with open(input_file, "w", encoding="utf-8") as f:
        f.write("""
        @startuml
        actor User
        usecase "Login" as UC1
        User --> UC1
        @enduml
        """)

    output_dir = os.path.join(temp_dir, "output")
    runner = BatchDiagramGenerator(output_base=output_dir)
    results = runner.run(input_file)

    assert len(results) == 1
    assert results[0]["filename"] == "sample.puml"
    assert results[0]["status"] == "BLOCKED_BY_INTEGRATION"
    assert os.path.exists(os.path.join(output_dir, "manifests", "generation_manifest.json"))
    assert os.path.exists(os.path.join(output_dir, "reports", "generation_report.md"))

    # Test idempotency on second run
    results2 = runner.run(input_file)
    assert len(results2) == 1
    assert results2[0]["status"] == "SKIPPED_UNCHANGED"

    shutil.rmtree(temp_dir)
