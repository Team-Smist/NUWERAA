# NUWERAA

> An architecture and requirements blueprint for an AI-enabled, unified, multi-source KPI dashboard platform.

[![Institution](https://img.shields.io/badge/Institution-University%20of%20Moratuwa-blue?style=for-the-badge&logo=mortarboard)](https://uom.lk)
[![Faculty](https://img.shields.io/badge/Faculty-Information%20Technology-orange?style=for-the-badge)](https://fit.uom.lk)
[![Team](https://img.shields.io/badge/Team-SMIST-green?style=for-the-badge)](https://github.com/Team-Smist)
[![Status](https://img.shields.io/badge/Status-Architecture%20%26%20Proposal%20Documentation-purple?style=for-the-badge)](#project-status)

## 📌 Overview

NUWERAA is a university software project focused on designing an enterprise KPI integration and monitoring platform.

The proposed platform is intended to help organizations connect data from multiple sources, validate and map that data to business variables, calculate deterministic KPIs, monitor performance through role-specific dashboards, detect threshold breaches, and support data-driven decision-making.

This repository currently serves primarily as a **project proposal, system blueprint, role specification, and workflow documentation repository**. It does not currently contain the full frontend, backend, database, or AI implementation described in the architecture documents.

## 🎯 Project Goals

NUWERAA is designed to address common problems caused by fragmented organizational data, including:

- Data distributed across different systems and files
- Inconsistent KPI definitions and calculations
- Limited visibility into team and individual performance
- Weak separation between organizational roles and data access
- Difficulty tracing how raw data becomes a reported KPI
- Lack of structured workflows for alerts, follow-up, and auditability

The proposed platform follows a governed data-to-decision pipeline:

```text
Organization Structure
        ↓
Access Control
        ↓
Organization-Owned Data Sources
        ↓
Raw Data Validation
        ↓
Semantic Variable Mapping
        ↓
Deterministic KPI Calculation
        ↓
Role-Scoped Monitoring
        ↓
Alerts and Acknowledgement
        ↓
Root Cause and Follow-Up
        ↓
AI Explanation
        ↓
Human Decision
        ↓
Audit Trail
```

## Development workspace (new implementation foundation)

This repository now includes **scaffolding only**, not an implemented NUWERAA product. The historical architecture documents and earlier workflows are preserved. Two React applications live in `apps/customer-web` and `apps/control-console`; a NestJS API health endpoint is in `apps/api`; `prisma/schema.prisma` is an initial, incomplete platform metadata model. See `docs/engineering/CONTRIBUTING.md` for local setup and `docs/control-layer/README.md` for the confirmed and unresolved platform decisions.

**Warning:** Production identity/MFA, authorization, tenant isolation enforcement, KPI features, payments, AI, and customer workflows do not yet exist. Do not deploy or use real credentials. The corrected v1.3 blueprint pack still needs to be imported and reviewed before feature development.
