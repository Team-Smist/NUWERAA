<div align="center">

# 📊 NUWERAA
### AI-Enabled Unified Multi-Source KPI Dashboard Platform

[![University](https://img.shields.io/badge/Institution-University%20of%20Moratuwa-blue?style=for-the-badge&logo=mortarboard)](https://uom.lk)
[![Faculty](https://img.shields.io/badge/Faculty-Information%20Technology-orange?style=for-the-badge)](https://fit.uom.lk)
[![Team](https://img.shields.io/badge/Team-SMIST-green?style=for-the-badge)](https://github.com/Team-Smist)
[![Build](https://img.shields.io/badge/Architecture-Modular%20Monolith-purple?style=for-the-badge)](#-system-architecture)
[![Status](https://img.shields.io/badge/Proposal-Approved%20%26%20Submitted-brightgreen?style=for-the-badge)](#)

<p align="center">
  <b>Bridging the gap between raw data silos and deterministic enterprise performance.</b><br>
  <i>"Smarter KPIs • Better Decisions • Higher Performance"</i>
</p>

[System Overview](#-system-overview) •
[Core Pipeline](#-the-12-stage-functional-backbone) •
[Key Capabilities](#-key-capabilities) •
[Architecture](#-system-architecture) •
[Tech Stack](#-technology-stack) •
[Team Roles](#-team-smist--work-distribution)

---

</div>

## 📌 System Overview

Modern organizations operate across heterogeneous environments—ERPs, CRMs, production databases, flat files, and APIs. This fragmentation leads to inconsistent metrics, vendor-dependent KPI coupling, unvalidated inputs, and zero traceability.

**NUWERAA** is an enterprise-grade, domain-independent KPI intelligence and decision-support platform designed to transform scattered operational data into auditable, deterministic performance metrics. Rather than acting simply as a passive visualization tool, NUWERAA enforces end-to-end data governance, strict validation, deterministic formula execution, and role-scoped operational monitoring—leveraging AI strictly in an advisory capacity.

---

## ⚡ The 12-Stage Functional Backbone

NUWERAA operates through a strictly governed sequential pipeline to guarantee data integrity and accountability:

```mermaid
flowchart LR
    A["1. Org Structure"] --> B["2. Access Control"]
    B --> C["3. Org-Owned Sources"]
    C --> D["4. Raw Data Validation"]
    D --> E["5. Semantic Variable Mapping"]
    E --> F["6. Deterministic KPI Calculation"]
    F --> G["7. Role-Scoped Monitoring"]
    G --> H["8. Alert & Ack"]
    H --> I["9. Root Cause / Follow-Up"]
    I --> J["10. AI Explanation"]
    J --> K["11. Human Decision"]
    K --> L["12. Audit Trail"]

    classDef stage fill:#1e293b,stroke:#38bdf8,stroke-width:1.5px,color:#f8fafc;
    class A,B,C,D,E,F,G,H,I,J,K,L stage;
