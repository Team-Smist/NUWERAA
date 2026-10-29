# NUWERAA — Automated PlantUML to Editable Lucidchart Diagram Generator

**Department of Information Technology, University of Moratuwa**  
**Module:** Software Engineering / Object-Oriented Analysis and Design  
**Project:** NUWERAA — AI-Enabled Unified Multi-Source KPI Dashboard Platform  
**Team:** SMIST  
**Requirements Baseline:** v1.2 Approved  

---

## 1. System Overview

This automation system converts batches of PlantUML (`.puml`) diagrams into professional, clean, accurate, and native editable diagrams for **Lucidchart**.

Rather than outputting flat pixel images, this system parses PlantUML source code into an intermediate semantic model, executes diagram-type-aware layout algorithms to produce clean, non-overlapping layouts conforming to academic UML guidelines, and generates both:
1. **Lucidchart Standard Import Packages (`.lucid`)**: The official `.lucid` ZIP archive containing schema-valid `document.json` for programmatic REST API import.
2. **Universal Editable XML Specifications (`.drawio`)**: Standard editable XML that imports natively into Lucidchart via **File → Import → Draw.io** with 100% vector fidelity and zero API credentials required.
3. **High-Resolution Previews (`.svg` and `.png`)**: Publication-grade vector SVG and raster PNG previews for immediate visual inspection and report embedding.

---

## 2. Supported Diagram Types & Layout Intelligence

| UML Diagram Type | Layout Strategy | Key UML Constructs Preserved |
| :--- | :--- | :--- |
| **Use Case Diagrams** | Left-to-right flow; primary actors positioned on the left, system boundary (`NUWERAA`) in center, secondary actors (AI, Worker) on right | Stick-figure actors, ovals, `<<include>>`, `<<extend>>`, system boundaries, notes |
| **Activity Diagrams** | Top-to-bottom structured control flow | Initial node, action nodes, decision diamonds with guard conditions (`yes`/`no`), merge nodes, final node |
| **Sequence Diagrams** | Horizontal participant headers; vertical dashed lifelines; timeline-ordered messages | Actors, boundaries, controls, databases, synchronous & return calls, combined fragments (`alt`, `opt`, `loop`), notes over lifelines |
| **Class Diagrams** | Multi-compartment class cards; dependency-aware grid layout | Class name, field attributes with types, visibility markers (`+`, `-`, `#`, `~`), methods, multiplicities (`1`, `0..*`), compositions (`*--`), aggregations (`o--`), generalizations |
| **State Machine Diagrams** | Linear and cyclical state flows | Initial pseudostates `[*]`, states, event/guard transitions, final states `[*]`, state notes |
| **Component Diagrams** | Tiered architectural grouping (Presentation, API, Services/Worker, Database/External) | Component boxes with UML icons, interface dependencies, databases, external systems |
| **Deployment Diagrams** | Nested execution environment containers | Device nodes, application nodes, execution runtimes, artifact components, communication paths (HTTPS, private connections) |

---

## 3. Directory Structure

```text
puml_lucid_automation/
├── input/
│   ├── NUWERAA_Diagrams/              # Role-organized source PlantUML diagrams
│   │   ├── Super_Admin/
│   │   ├── Admin/
│   │   ├── Team_Leader/
│   │   └── Member/
│   └── NUWERAA_v1.2_Diagrams_Archive.zip # Example ZIP archive for batch testing
├── src/
│   ├── discovery/                     # Recursive scanner, role detector, zip extractor
│   │   └── discoverer.py
│   ├── parser/                        # UML type detector and syntax parser
│   │   ├── detector.py
│   │   └── puml_parser.py
│   ├── semantic_model/                # Intermediate UML representation dataclasses
│   │   └── models.py
│   ├── layout/                        # Spatial positioning, routing, collision avoidance
│   │   └── layout_engine.py
│   ├── lucid_integration/             # Lucid Standard Import and Draw.io exporters
│   │   ├── lucid_standard_import.py
│   │   ├── drawio_exporter.py
│   │   └── lucid_api_client.py
│   ├── preview/                       # Vector SVG and raster PNG preview generators
│   │   ├── vector_renderer.py
│   │   └── rasterizer.py
│   ├── validation/                    # Semantic completeness and layout auditors
│   │   ├── semantic_validator.py
│   │   └── layout_validator.py
│   └── reporting/                     # Manifest and Markdown report generators
│       ├── manifest_generator.py
│       └── report_generator.py
├── tests/                             # Automated test suite (pytest)
│   ├── test_cli.py
│   ├── test_layout.py
│   ├── test_lucid_export.py
│   ├── test_parser.py
│   └── test_validation.py
├── output/
│   ├── import_specs/                  # Generated .lucid, .json, and .drawio packages
│   ├── previews/                      # Generated .svg and .png visual previews
│   ├── manifests/                     # generation_manifest.json
│   └── reports/                       # generation_report.md
├── generate_diagrams.py               # Package CLI entry point
└── README.md                          # Documentation
```

---

## 4. Usage Instructions

### Basic Batch Execution
Process all diagrams in the default diagrams folder:
```bash
python scripts/generate_diagrams.py --input "docs/architecture/canonical-v1.2/NUWERAA_v1.2_diagrams" --output "puml_lucid_automation/output"
```

### Processing a ZIP Archive
```bash
python scripts/generate_diagrams.py --input "puml_lucid_automation/input/NUWERAA_v1.2_Diagrams_Archive.zip" --output "puml_lucid_automation/output"
```

### Filtering by Specific Role
```bash
python scripts/generate_diagrams.py --role "Super Admin"
python scripts/generate_diagrams.py --role "Admin"
python scripts/generate_diagrams.py --role "Team Leader"
python scripts/generate_diagrams.py --role "Member"
```

### Forcing Full Rebuild (Bypassing Idempotency Cache)
```bash
python scripts/generate_diagrams.py --force
```

### Direct Lucidchart REST API Upload
If you have a Lucidchart OAuth 2.0 Bearer access token:
```bash
# Via CLI flag
python scripts/generate_diagrams.py --lucid-token "YOUR_OAUTH_TOKEN"

# Or via environment variable
$env:LUCID_OAUTH_TOKEN = "YOUR_OAUTH_TOKEN"
python scripts/generate_diagrams.py
```

---

## 5. Lucidchart Import Guide

### Method 1: 1-Click Native UI Import (Zero Credentials Required - Recommended)
1. Open [Lucidchart](https://lucid.app) in your web browser.
2. In your Lucidchart dashboard, click **+ New** → **Import** → **Draw.io** (or inside an open canvas, choose **File** → **Import Data** → **Draw.io**).
3. Select any `.drawio` file from `puml_lucid_automation/output/import_specs/`.
4. Lucidchart will natively import the diagram, converting each class, actor, lifeline, and arrow into individually editable native Lucidchart canvas shapes.

### Method 2: Lucidchart Standard Import API
If using Lucid's REST API:
```bash
curl 'https://api.lucid.co/v1/documents' \
  --request POST \
  --header 'Authorization: Bearer <YOUR_ACCESS_TOKEN>' \
  --form 'file=@puml_lucid_automation/output/import_specs/01_Super_Admin_05_NUWERAA_CoreDomain.lucid;type=x-application/vnd.lucid.standardImport' \
  --form 'title=NUWERAA Core Domain Class Diagram' \
  --form 'product=lucidchart'
```

---

## 6. Running Automated Tests

Run the complete test suite using `pytest`:
```bash
python -m pytest puml_lucid_automation/tests -v
```

All 13 test cases validate:
- Accurate detection of all 7 UML diagram types.
- Strict timeline message preservation in sequence diagrams.
- Cardinalities, visibility markers, and compartment splitting in class diagrams.
- Spatial layout and collision avoidance.
- Schema compliance of `document.json` and `.lucid` archive structure.
- XML structure of Draw.io specifications.
- Semantic completeness validation and CLI idempotency.
