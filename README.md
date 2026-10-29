# NUWERAA

> An enterprise architecture, database implementation, and requirements blueprint for an AI-enabled, unified, multi-source KPI dashboard platform.

[![Institution](https://img.shields.io/badge/Institution-University%20of%20Moratuwa-blue?style=for-the-badge&logo=mortarboard)](https://uom.lk)
[![Faculty](https://img.shields.io/badge/Faculty-Information%20Technology-orange?style=for-the-badge)](https://fit.uom.lk)
[![Team](https://img.shields.io/badge/Team-SMIST-green?style=for-the-badge)](https://github.com/Team-Smist)
[![Status](https://img.shields.io/badge/Status-Database%20Verified%20%26%20Backend%20Foundation-purple?style=for-the-badge)](#project-status)

## 📌 Overview

NUWERAA is a university software project (Team SMIST, University of Moratuwa) focused on designing and implementing an enterprise KPI integration and monitoring platform.

The platform is designed to help organizations connect data from multiple sources, validate and map that data to business variables, calculate deterministic KPIs, monitor performance through a strict 4-tier role-based dashboard, detect threshold breaches, and support data-driven decision-making.

---

## 🎯 Core Functional Pipeline

The platform follows a governed, deterministic 12-stage data-to-decision pipeline:

```text
Organization Structure
        ↓
Access Control (4-Tier RBAC)
        ↓
Organization-Owned Data Sources
        ↓
Raw Data Validation (OpenMetadata & Great Expectations)
        ↓
Semantic Variable Mapping
        ↓
Deterministic KPI Calculation
        ↓
Role-Scoped Monitoring (Super Admin, Admin, Team Leader, Member)
        ↓
Alerts and Acknowledgement
        ↓
Root Cause and Follow-Up
        ↓
AI Explanation (Advisory MCDA)
        ↓
Human Decision
        ↓
Audit Trail
