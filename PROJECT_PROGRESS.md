# Project Progress & Architecture Log
Project Title: AI-Enabled Unified Multi-Source KPI Dashboard Platform (NUWERAA)[cite: 3]
Team: SMIST (University of Moratuwa)[cite: 3]
Supervisors: Dr. K. A. Dilini T. Kulawansa (Main Supervisor), Ms. H. K. B. K. Kumari / Buddhima Madam (Co-Supervisor) & Mr. Lashan Silva (Industry Supervisor — eZuite Cloud / Enhanzer (Pvt) Ltd.)[cite: 3]

## 📅 Supervisor Sync & Progress Log

### Meeting #1 Overview
> **Mode:** Zoom  
> **Date:** July 21, 2026  
> **Time:** 3:30 PM – 4:10 PM  
> **Project Title:** AI-Enabled Unified Multi-Source KPI Dashboard Platform[cite: 3]  

#### 🎯 Assigned Action Items
| Task Description | Assigned To | Status | Deadline |
| :--- | :--- | :---: | :--- |
| **Literature Review:** Study & analyze at least 5 similar systems/approaches | Team SMIST (All Members) | 🟢 Completed | **July 27, 2026 (12:00 PM)** |

#### 📝 Key Discussion Points
- Finalized the official project title: **AI-Enabled Unified Multi-Source KPI Dashboard Platform**[cite: 3].
- Established initial requirements for background research before technical prototyping.
- Delegated the competitive/similar system study across all 5 group members (1 system/paper per member).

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
- **Aim & Objectives Documentation:** The Aim must be a single sentence that includes the frameworks and tools being used. Objectives must break down the aim into smaller, actionable parts showing *how* to achieve it.
- **Similar Systems Comparison Matrix Guidelines:** 
  * Features must be listed in descending order (from Most Common $\rightarrow$ Least Common/Uncommon).
  * Must identify **Mandatory** features among the common ones.
  * Must include at least **one new/novel feature** that is completely unique to our system and not present in others.
  * Feature availability should be marked with checkmarks (adding qualitative tags like *poor, limited, or complex* if needed) and crosses (X).
  * **Interim Goal:** By the Interim Level, our system's column must show all features as "Available".
- **Referencing Rules:** Research papers must be explicitly cited in the Background, Motivation, Intro, and Problem in Brief sections using standard bracketed numbering.
- **Project Scope Lock:** Course rules dictate that changes can still be made at the proposal level, but **no changes** will be allowed after the interim level.
- **User Feedback System:** It is a mandatory requirement to collect "real feedback" from at least **50 people** using a 1 to 5 rating scale (1 = very poor, 5 = very good).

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
- **System Modules & Use Case Finalization:** Successfully mapped out 28 core Use Cases across 5 primary system modules: (1) Data Management & Integration, (2) Security, Access & RLS, (3) Dashboards & Visualization, (4) AI & ML Analytics, and (5) Alerting & Diagnostics.
- **Actor Hierarchy & RBAC:** Established a strict 4-tier Role-Based Access Control (RBAC) model[cite: 3]: 
  * *Super Admin:* Complete tenant configuration & AI policies[cite: 3].
  * *Admin:* Division scope, team creation, data source management[cite: 3].
  * *Team Leader:* Member activity assignment, transfer requests, root-cause logging[cite: 3].
  * *User/Member:* RLS-governed personal KPI exploration[cite: 3].
- **Data Governance vs. Quality:** Reached a critical architectural decision regarding data validation. The system will utilize **OpenMetadata** for Data Governance, Lineage, and Cataloging, and **Great Expectations** for rule-based Data Quality Validation[cite: 3]. (Commercial tools like Atlan were rejected to maintain open-source university project requirements).
- **AI Decision Support System (DSS):** Defined the AI's autonomy level. The DSS will operate in an "Advisory" capacity utilizing Multi-Criteria Decision Analysis (MCDA), meaning it will simulate what-if scenarios and recommend actions, but humans must explicitly approve them[cite: 3].
- **Presentation Delegation:** To effectively explain the complex architecture during the supervisor meeting, the team delegated presentation segments matching the system's actual roles: Ishara (Super Admin), Sithira (Admin), Thiseni (Team Leader), and Madhura (User).

---

### Milestone #4: Final Project Proposal Submission
> **Date:** September 23, 2026  
> **Deliverable:** Official Final Project Proposal (`NUWERAA_SMIST_Final_Submission_Proposal.pdf`)[cite: 3]  
> **Deadline:** September 23, 2026 (Midnight)  

#### 🎯 Submission Action Items
| Task Description | Assigned To | Status | Deadline |
| :--- | :--- | :---: | :--- |
| **Proposal Compilation & Formatting:** Standardize proposal into university template | Team SMIST | 🟢 Completed | **September 23, 2026** |
| **Work Distribution Finalization:** Document specific module ownership per student | Team SMIST | 🟢 Completed | **September 23, 2026** |
| **Architecture & Tech Stack Lock:** Finalize NestJS modular monolith & data pipeline specs | Team SMIST | 🟢 Completed | **September 23, 2026** |
| **Formal Submission:** Final proposal signed and uploaded before midnight | Team SMIST | 🟢 Completed | **September 23, 2026 (11:59 PM)** |

#### 📝 Key Proposal Finalizations & Architectural Baseline
- **Official Branding & Title:** Formally submitted as **NUWERAA — AI-Enabled Unified Multi-Source KPI Dashboard Platform**[cite: 3].
- **Core Functional Backbone Locked:** Established the complete 12-stage data-to-decision pipeline[cite: 1, 3]:
  `Organization Structure → Access Control → Organization-Owned Data Sources → Raw Data Validation → Semantic Variable Mapping → Deterministic KPI Calculation → Role-Scoped Monitoring → Alert/Acknowledgement → Root Cause/Follow-Up → AI Explanation → Human Decision → Audit`[cite: 1, 3].
- **Finalized Production Technology Stack:**
  * **Frontend:** React.js, TypeScript, Tailwind CSS, Recharts[cite: 3].
  * **Backend:** NestJS (Modular Monolith architecture) in Node.js & TypeScript[cite: 3].
  * **Database & ORM:** PostgreSQL managed via Prisma ORM[cite: 3].
  * **Data Quality & Profiling:** OpenMetadata (Data Profiler, Quality Validation, Lineage)[cite: 3].
  * **AI Intelligence Layer:** Python service (REST API) for time-series forecasting, anomaly detection, summarization, and root-cause advisory hypotheses[cite: 3].
  * **Background Processing:** Node.js Background Worker + Cron Scheduler[cite: 3].
  * **Security & Auth:** JWT, Argon2/bcrypt password hashing, TOTP-based Multi-Factor Authentication (MFA), and RBAC + Row-Level Security (RLS)[cite: 3].
- **Individual Work Distribution Locked:**
  * **244101H (Kariyawasam I.V - Leader):** Super Admin & Organization Management (React + TypeScript + NestJS)[cite: 3].
  * **244084F (Jayasekara D.L.S.R):** Admin, Users, Teams & Authorization (NestJS + PostgreSQL + Prisma)[cite: 3].
  * **244004M (Abeywickrama A.M.R):** Team Leader, Alerts, Root Cause & Follow-up (React + NestJS)[cite: 3].
  * **244043F (De Zoysa R.T.N):** Member Dashboard & Reports (React + Recharts + Reporting)[cite: 3].
  * **244239L (Wijesiriwardhana S.N):** KPI Engine, Semantic Variable Mapping, OpenMetadata, Python AI Module & Background Worker (PostgreSQL + NestJS + Python)[cite: 3].

---

### Milestone #5: Enterprise UI/UX Design & Interactive Figma Prototyping
> **Mode:** Design Sprint (Figma + MCP / AI Automation)  
> **Date:** October 16, 2026[cite: 5, 12]  
> **Deliverable:** `NUWERAA v1.2 — Enterprise UI UX Blueprint` (Interactive Figma Prototype)[cite: 8, 12]  

#### 🎯 Design & Prototyping Action Items
| Task Description | Assigned To | Status | Deadline |
| :--- | :--- | :---: | :--- |
| **Canonical Blueprint Pack v1.2:** Generate cross-role markdown specs, manifest & PlantUML diagrams[cite: 5, 6, 7] | Team SMIST | 🟢 Completed | **October 16, 2026**[cite: 5] |
| **Core Role Dashboards:** Build `1440×900` frames for Super Admin, Admin, Team Leader & Member[cite: 8, 9, 10, 11, 12] | Team SMIST | 🟢 Completed | **October 16, 2026**[cite: 12] |
| **Sub-Screens & Overlay Drawers:** Design action modals, transfer queues, and root-cause drawers[cite: 13, 14, 25] | Team SMIST | 🟢 Completed | **October 16, 2026**[cite: 13, 14] |
| **Prototype Wiring & UX Audit:** Audit interactive hotspots, fix sidebar persistence & wire 1-to-1 flows[cite: 15, 25, 27, 28] | Team SMIST | 🟢 Completed | **October 17, 2026**[cite: 27, 28] |

#### 📝 Key UI/UX Design & Prototyping Highlights
- **Canonical Specification Pack (`v1.2`):** Consolidated role-specific architecture blueprints (`NUWERAA_01_Super_Admin_Blueprint.md` through `NUWERAA_04_Member_Blueprint.md`), cross-role canonical models, and 35 PlantUML behavioral/state/sequence diagrams to drive the UI layout[cite: 5, 6, 7].
- **4-Tier Role Workspace Implementation:** Designed dedicated desktop interfaces (`1440 × 900`) tailored to each role's exact RBAC and scope boundaries:
  * **`SA-UI-DASH` (Super Admin Overview):** Organization-wide configuration, active data source tracking, OpenMetadata health gates, KPI governance, and system audit logs[cite: 11, 12, 20].
  * **`AD-UI-002` (Admin Dashboard):** Division-scoped performance overview, scoped team/KPI target assignment (`AD-UI-004`), source health monitoring, and member transfer review modals[cite: 10, 12, 13, 14].
  * **`TL-UI-002` (Team Leader Dashboard):** Operational team monitoring, critical/warning/stale KPI tracking, priority alerts queue, root-cause logging, and outbound/inbound transfer requests[cite: 9, 12, 25].
  * **`MB-UI-003` (Member Dashboard):** Personal KPI observation visibility, assigned alert acknowledgements, activity tracking, and source freshness indicators[cite: 8, 12, 15].
- **Visual Governance & Semantic Status Enforcement:**
  * Enforced canonical KPI state visual distinction across cards and tables (`ON_TRACK` in Green, `WARNING` in Amber, `CRITICAL` in Red, and `NO_DATA` / `STALE` in Slate/Gray) so data pipeline issues are never confused with poor business performance[cite: 8, 9, 11, 20].
  * Integrated explicit **Source Health & OpenMetadata Validation Gates** directly into dashboard views (`Freshness: 8 min ago`, `OpenMetadata Health: Passed`)[cite: 8, 20].
- **Interactive Prototype Wiring & UX Audit:** Connected screens using Figma MCP automation (`AUTH-001` Role Switcher / Demo Workspace Launcher, sub-screens, and action overlays) and completed a UX audit to ensure persistent left-hand navigation sidebars, properly dimmed right-hand slide-over drawers, and strict 1-to-1 button-to-screen wiring[cite: 13, 14, 15, 25, 27, 28].

---

### Meeting #4 Overview (Co-Supervisor & Industry Mentor Review)
> **Mode:** Online  
> **Date:** October 16, 2026  
> **Time:** 7:30 PM – 8:00 PM  
> **Attendees:** Ms. H. K. B. K. Kumari (Buddhima Madam — Co-Supervisor), Mr. Lashan Silva (Industry Supervisor — Enhanzer / eZuite Cloud) & Team SMIST *(Note: Dr. Dilini Kulawansa was unable to attend this session)*  
> **Topic:** UI/UX Prototype Review, Architecture Alignment & Implementation Progress  

#### 🎯 Assigned Action Items
| Task Description | Assigned To | Status | Deadline |
| :--- | :--- | :---: | :--- |
| **UI/UX Prototype Refinement:** Polish role switcher navigation and interactive flows based on review feedback | Team SMIST | 🟢 Completed | **October 17, 2026** |
| **Main Supervisor Catch-up Sync:** Brief Dr. Dilini on October 16 review outcomes and align on upcoming deadlines | Team SMIST | 🟢 Completed | **October 17, 2026** |

#### 📝 Key Discussion Points
- Conducted an online review session from 7:30 PM to 8:00 PM with Co-Supervisor Buddhima Madam and Industry Mentor Mr. Lashan Silva.
- Demonstrated the latest **NUWERAA v1.2** architectural blueprints, role-based workflow models, and initial Figma UI/UX dashboard prototypes[cite: 5, 8, 9, 10, 11].
- Reviewed technical alignment between the 12-stage functional pipeline, role-scoped permissions, and practical enterprise expectations with Mr. Lashan Silva[cite: 1, 3].
- Gathered feedback on UI navigation usability, data source validation representation, and upcoming development milestones ahead of the follow-up meeting with Dr. Dilini.

---

### Meeting #5 Overview (In-Person Sync with Main Supervisor)
> **Mode:** In-person  
> **Date:** October 17, 2026  
> **Time:** University Session  
> **Attendees:** Dr. K. A. Dilini T. Kulawansa (Main Supervisor) & Team SMIST  
> **Topic:** Briefing on October 16 Review, Project Progress Assessment & Upcoming Deadlines  

#### 🎯 Assigned Action Items
| Task Description | Assigned To | Status | Deadline |
| :--- | :--- | :---: | :--- |
| **Core Module Development:** Transition from finalized Figma UI/UX prototype into active frontend/backend sprint implementation[cite: 3] | Team SMIST (All Members) | 🟡 In Progress | **Upcoming Milestone** |
| **Milestone & Deadline Tracking:** Align individual module deliverables with the confirmed evaluation timeline[cite: 3] | Team SMIST (All Members) | 🟡 In Progress | **Upcoming Milestone** |

#### 📝 Key Discussion Points
- Held a dedicated in-person follow-up session with Main Supervisor Dr. Dilini Kulawansa, as she was unable to join the online session on October 16.
- Briefed Dr. Dilini on all key discussion points, technical validations, and feedback received from Co-Supervisor Buddhima Madam and Industry Mentor Mr. Lashan Silva during the October 16 meeting.
- Presented the current overall project progress, including the finalized **Canonical Blueprint Pack v1.2**, UML/PlantUML system diagrams, and the interactive **Figma UI/UX Prototype** across all four user roles (`Super Admin`, `Admin`, `Team Leader`, and `Member`)[cite: 5, 6, 7, 27].
- Discussed and confirmed upcoming academic deadline dates, evaluation expectations, and the action plan for transitioning into the next phase of core software implementation[cite: 3].

---

### Meeting #6 Overview (Presentation Rehearsal & Supervisor Guidance)
> **Mode:** In-person / Physical Sync  
> **Date:** October 20, 2026  
> **Time:** 5:15 PM – 7:15 PM  
> **Attendees:** Dr. K. A. Dilini T. Kulawansa (Main Supervisor) & Team SMIST  
> **Topic:** Presentation Rehearsal, Timing Evaluation, Content Refinement & Slide Delegation  

#### 🎯 Assigned Action Items
| Task Description | Assigned To | Status | Deadline |
| :--- | :--- | :---: | :--- |
| **Presentation Deck Updates:** Revise slide content, structure, and flow based on Dr. Dilini's feedback | Team SMIST (All Members) | 🟡 In Progress | **Prior to Presentation** |
| **Slide Division & Time Management:** Finalize speaker allocation per team member and conduct timed practice runs | Team SMIST (All Members) | 🟡 In Progress | **Prior to Presentation** |

#### 📝 Key Discussion Points
- Conducted a comprehensive presentation rehearsal with Main Supervisor Dr. Dilini Kulawansa from 5:15 PM to 7:15 PM.
- Received detailed guidance and constructive feedback from Dr. Dilini on presentation structure, delivery style, and core architectural emphasis.
- Identified specific areas requiring modification within the presentation flow to improve clarity, pacing, and technical impact.
- Performed strict time-counting practice runs to ensure the presentation fits perfectly within the allocated time limit.
- Discussed and re-divided presentation slides among team members to align with individual module ownership and ensure a balanced, professional delivery.
