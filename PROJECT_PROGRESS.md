# Project Progress & Architecture Log
Project Title: AI-Enabled Unified Multi-Source KPI Dashboard Platform (NUWERAA)
Team: SMIST (University of Moratuwa)
Supervisors: Dr. Dilini & Lashan Silva (eZuite Cloud / Enhanzer (Pvt) Ltd.)

## 📅 Supervisor Sync & Progress Log

### Meeting #1 Overview
> **Mode:** Zoom  
> **Date:** July 21, 2026  
> **Time:** 3:30 PM – 4:10 PM  
> **Project Title:** AI-Enabled Unified Multi-Source KPI Dashboard Platform  

#### 🎯 Assigned Action Items
| Task Description | Assigned To | Status | Deadline |
| :--- | :--- | :---: | :--- |
| **Literature Review:** Study & analyze at least 5 similar systems/approaches | Team SMIST (All Members) | 🟢 Completed | **July 27, 2026 (12:00 PM)** |

#### 📝 Key Discussion Points
* Finalized the official project title: **AI-Enabled Unified Multi-Source KPI Dashboard Platform**.
* Established initial requirements for background research before technical prototyping.
* Delegated the competitive/similar system study across all 5 group members (1 system/paper per member).

---

### Meeting #2 Overview
> **Mode:** In-person  
> **Date:** August 12, 2026  
> **Time:** Class Session  
> **Topic:** Software Project Proposal & Interim Guidelines  

#### 🎯 Assigned Action Items
| Task Description | Assigned To | Status | Deadline |
| :--- | :--- | :---: | :--- |
| **Draft Proposal Submission:** Submit proposal (Intro, Scope, Objectives, Features) | Team SMIST | 🟢 Completed | **August 17, 2026 (12:00 AM)** |
| **Similar Systems Matrix:** Draft feature comparison table based on new guidelines | Team SMIST | 🟢 Completed | **Pre-Interim** |
| **User Feedback Strategy:** Design 1-5 scale evaluation mechanism for 50+ users | Team SMIST | 🟡 In Progress | **Pre-Interim** |

#### 📝 Key Discussion Points
* **Aim & Objectives Documentation:** The Aim must be a single sentence that includes the frameworks and tools being used[cite: 33]. Objectives must break down the aim into smaller, actionable parts showing *how* to achieve it[cite: 33].
* **Similar Systems Comparison Matrix Guidelines:** 
  * Features must be listed in descending order (from Most Common $\rightarrow$ Least Common/Uncommon).
  * Must identify **Mandatory** features among the common ones.
  * Must include at least **one new/novel feature** that is completely unique to our system and not present in others.
  * Feature availability should be marked with checkmarks (adding qualitative tags like *poor, limited, or complex* if needed) and crosses (X).
  * **Interim Goal:** By the Interim Level, our system's column must show all features as "Available".
* **Referencing Rules:** Research papers must be explicitly cited in the Background, Motivation, Intro, and Problem in Brief sections using standard bracketed numbering[cite: 33].
* **Project Scope Lock:** Course rules dictate that changes can still be made at the proposal level, but **no changes** will be allowed after the interim level.
* **User Feedback System:** It is a mandatory requirement to collect "real feedback" from at least **50 people** using a 1 to 5 rating scale (1 = very poor, 5 = very good).

---

### Meeting #3 Overview (Architecture Sprint & Role Modeling)
> **Mode:** Group Sync / WhatsApp Collaboration  
> **Date:** August 21 - August 23, 2026  
> **Topic:** System Architecture Blueprint, Use Case Modeling & Role Specifications  

#### 🎯 Assigned Action Items
| Task Description | Assigned To | Status | Deadline |
| :--- | :--- | :---: | :--- |
| **System Blueprinting:** Finalize markdown documentation for all 4 tier roles | Team SMIST | 🟢 Completed | **August 23, 2026** |
| **Use Case & Workflow Diagrams:** Compare versions (V2 vs V3) and finalize | Shahanmi / Dev | 🟢 Completed | **August 25, 2026** |
| **Presentation Prep:** Prepare role-based explanations for the supervisor | All Members | 🟢 Completed | **August 28, 2026** |

#### 📝 Key Discussion Points
* **System Modules & Use Case Finalization:** Successfully mapped out 28 core Use Cases across 5 primary system modules: (1) Data Management & Integration, (2) Security, Access & RLS, (3) Dashboards & Visualization, (4) AI & ML Analytics, and (5) Alerting & Diagnostics.
* **Actor Hierarchy & RBAC:** Established a strict 4-tier Role-Based Access Control (RBAC) model[cite: 33]: 
  * *Super Admin:* Complete tenant configuration & AI policies[cite: 33].
  * *Admin:* Division scope, team creation, data source management[cite: 33].
  * *Team Leader:* Member activity assignment, transfer requests, root-cause logging[cite: 33].
  * *User/Member:* RLS-governed personal KPI exploration[cite: 33].
* **Data Governance vs. Quality:** Reached a critical architectural decision regarding data validation. The system will utilize **OpenMetadata** for Data Governance, Lineage, and Cataloging, and **Great Expectations** for rule-based Data Quality Validation[cite: 33]. (Commercial tools like Atlan were rejected to maintain open-source university project requirements).
* **AI Decision Support System (DSS):** Defined the AI's autonomy level. The DSS will operate in an "Advisory" capacity utilizing Multi-Criteria Decision Analysis (MCDA), meaning it will simulate what-if scenarios and recommend actions, but humans must explicitly approve them.
* **Presentation Delegation:** To effectively explain the complex architecture during the supervisor meeting, the team delegated presentation segments matching the system's actual roles: Ishara (Super Admin), Sithira (Admin), Thiseni (Team Leader), and Madhura (User).

---

### Milestone #4: Final Project Proposal Submission
> **Date:** September 23, 2026  
> **Deliverable:** Official Final Project Proposal (`NUWERAA_SMIST_Final_Submission_Proposal.pdf`)[cite: 33]  
> **Deadline:** September 23, 2026 (Midnight)  

#### 🎯 Submission Action Items
| Task Description | Assigned To | Status | Deadline |
| :--- | :--- | :---: | :--- |
| **Proposal Compilation & Formatting:** Standardize proposal into university template | Team SMIST | 🟢 Completed | **September 23, 2026** |
| **Work Distribution Finalization:** Document specific module ownership per student | Team SMIST | 🟢 Completed | **September 23, 2026** |
| **Architecture & Tech Stack Lock:** Finalize NestJS modular monolith & data pipeline specs | Team SMIST | 🟢 Completed | **September 23, 2026** |
| **Formal Submission:** Final proposal signed and uploaded before midnight | Team SMIST | 🟢 Completed | **September 23, 2026 (11:59 PM)** |

#### 📝 Key Proposal Finalizations & Architectural Baseline
* **Official Branding & Title:** Formally submitted as **NUWERAA — AI-Enabled Unified Multi-Source KPI Dashboard Platform**[cite: 33].
* **Core Functional Backbone Locked:** Established the complete 12-stage data-to-decision pipeline[cite: 33]:
  `Organization Structure → Access Control → Organization-Owned Data Sources → Raw Data Validation → Semantic Variable Mapping → Deterministic KPI Calculation → Role-Scoped Monitoring → Alert/Acknowledgement → Root Cause/Follow-Up → AI Explanation → Human Decision → Audit`[cite: 33].
* **Finalized Production Technology Stack:**
  * **Frontend:** React.js, TypeScript, Tailwind CSS, Recharts[cite: 33].
  * **Backend:** NestJS (Modular Monolith architecture) in Node.js & TypeScript[cite: 33].
  * **Database & ORM:** PostgreSQL managed via Prisma ORM[cite: 33].
  * **Data Quality & Profiling:** OpenMetadata (Data Profiler, Quality Validation, Lineage)[cite: 33].
  * **AI Intelligence Layer:** Python service (REST API) for time-series forecasting, anomaly detection, summarization, and root-cause advisory hypotheses[cite: 33].
  * **Background Processing:** Node.js Background Worker + Cron Scheduler[cite: 33].
  * **Security & Auth:** JWT, Argon2/bcrypt password hashing, TOTP-based Multi-Factor Authentication (MFA), and RBAC + Row-Level Security (RLS)[cite: 33].
* **Individual Work Distribution Locked:**
  * **244101H (Kariyawasam I.V - Leader):** Super Admin & Organization Management (React + TypeScript + NestJS)[cite: 33].
  * **244084F (Jayasekara D.L.S.R):** Admin, Users, Teams & Authorization (NestJS + PostgreSQL + Prisma)[cite: 33].
  * **244004M (Abeywickrama A.M.R):** Team Leader, Alerts, Root Cause & Follow-up (React + NestJS)[cite: 33].
  * **244043F (De Zoysa R.T.N):** Member Dashboard & Reports (React + Recharts + Reporting)[cite: 33].
  * **244239L (Wijesiriwardhana S.N):** KPI Engine, Semantic Variable Mapping, OpenMetadata, Python AI Module & Background Worker (PostgreSQL + NestJS + Python)[cite: 33].
