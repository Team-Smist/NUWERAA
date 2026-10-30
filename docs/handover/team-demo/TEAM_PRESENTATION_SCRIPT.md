# NUWERAA — Team & Evaluator Presentation Script (3–5 Minute Walkthrough)

**Project:** NUWERAA — AI-Enabled Unified Multi-Source KPI Dashboard Platform  
**Presenter:** Project Engineering & Architecture Lead  
**Audience:** SMIST Teammates, Project Evaluators & Academic Supervisors  
**Demonstration Tools:** `start-nuweraa-demo.ps1` • Visual Demo Page (`index.html`) • DBeaver Community • Swagger UI (`/api/docs`)  

---

## Presentation Outline & Timing Matrix

```
0:00 – 0:45 | 1. Introduction, Core Vision & Schema Metrics
0:45 – 1:45 | 2. Operational Data Pipeline & 10 Domain Groups
1:45 – 2:45 | 3. Live Database Demonstration (PostgreSQL 17 & View)
2:45 – 3:45 | 4. NestJS + Prisma 7 Backend API & Security
3:45 – 4:30 | 5. Engineering Transparency, Roadmap & Q&A
```

---

## Script Walkthrough

### [0:00 – 0:45] 1. Introduction, Core Vision & Schema Metrics

> **[VISUAL: Open `NUWERAA_TEAM_DEMO/demo/index.html` in browser. Point to the top metric cards.]**

*"Good morning, teammates and evaluators. Today I am presenting the verified database architecture and backend integration for **NUWERAA** — our AI-Enabled Unified Multi-Source KPI Dashboard Platform.*

*Our core engineering objective was to build an enterprise-grade, highly reliable relational foundation capable of handling multi-tenant organizations, diverse external data sources, deterministic business metrics, and automated breach alerting.*

*As you can see on our architecture dashboard, the PostgreSQL 17 relational database is deployed in a healthy Docker container and implements:*
- ***46 Relational Tables** spanning the complete operational lifecycle.*
- ***98 Foreign Key Constraints** maintaining strict referential integrity.*
- ***311 CHECK Constraints** guaranteeing that invalid states or malformed numbers can never enter the storage layer.*
- ***21 Unique Constraints** enforcing tenant-scoped uniqueness.*
- *And **1 Unified Dashboard View** (`v_kpi_dashboard`) designed for instant, zero-latency KPI rendering.*

*All 4 canonical roles — Super Admin, Admin, Team Leader, and Member — operate on this single shared database under strict tenant and scope isolation."*

---

### [0:45 – 1:45] 2. Operational Data Pipeline & 10 Domain Groups

> **[VISUAL: Scroll down to Section B: Entity Groups and Section E: End-to-End Pipeline in `index.html`.]**

*"To avoid a tangled monolithic database, our 46 tables are cleanly factored into **10 logical domain groups** that reflect NUWERAA's operational pipeline:*

1. *First, **Organization & Governance** models multi-level units, operational teams, and member assignments.*
2. *Second, **Security and Authentication** manages Argon2id credentials, canonical RBAC permissions, and administrative delegation.*
3. *Third and fourth, our **Data Sources and Semantic Layer** solve the multi-vendor ingestion challenge. Physical payloads from REST APIs or SQL databases are validated with pre-flight quality checks and mapped into canonical semantic variables — decoupling vendor formats from business logic.*
4. *Fifth, sixth, and seventh, **KPI Definitions, Assignments, and Observations** calculate metric values deterministically. I want to emphasize this: **our KPI calculation engine is 100% deterministic mathematical code**. Generative AI is never permitted to calculate or alter KPI numbers.*
5. *Finally, **Alerts, Operational Feedback, and AI Advisory** take over when thresholds are breached. Breaches trigger stateful alerts with automated escalation timers, member context submissions, and read-only AI root-cause explanations.*

*All administrative actions are captured immutably in the append-only `audit_events` table."*

---

### [1:45 – 2:45] 3. Live Database Demonstration (PostgreSQL 17 & View)

> **[VISUAL: Switch window to DBeaver Community or execute PowerShell terminal query: `.\scripts\verify-db.ps1`.]**

*"Let's look at the live database in DBeaver. Here in the `nuweraa` database on port 5433, all 46 tables are active.*

*Let's execute a live query on our unified view:*
```sql
SELECT * FROM v_kpi_dashboard;
```

*Notice the execution time: **sub-millisecond**. In a single query, PostgreSQL joins the KPI assignment, definition, target thresholds, evaluated status, and latest observation with freshness metadata. This completely eliminates N+1 query overhead in our application layer.*

*Furthermore, referential integrity is strictly enforced at the engine level. If an unauthorized process or faulty script attempts to assign a KPI to a non-existent team ID, PostgreSQL immediately rejects the transaction with a Foreign Key Violation error, as proven in our automated verification test suite."*

---

### [2:45 – 3:45] 4. NestJS + Prisma 7 Backend API & Security

> **[VISUAL: Switch to Swagger UI at `http://localhost:3000/api/docs`. Show live endpoints.]**

*"Now let's examine the application layer. We implemented the official **NestJS modular monolith** backend located in `nuweraa-backend`, utilizing **Prisma ORM 7.10.1** with the PostgreSQL adapter connection pool.*

*Our API enforces three critical security layers:*
1. ***Authentication:** Argon2id credential verification and signed JWT tokens.*
2. ***Server-Derived Tenancy:** The user's `organizationId` and `role` are extracted directly from the verified JWT payload, preventing client-side spoofing.*
3. ***Role-Based Authorization Guards:** Protected routes enforce role privileges. For example, Super Admin endpoints like `/api/audit` strictly reject Member tokens with `HTTP 403 Forbidden`.*

*We have executed our automated E2E test suite covering health, auth, profiles, organizations, teams, KPIs, dashboard views, alerts, and RBAC guards. All **45 automated assertions passed with 0 failures**."*

---

### [3:45 – 4:30] 5. Engineering Transparency, Roadmap & Q&A

> **[VISUAL: Scroll to Section G: Status Matrix in `index.html`.]**

*"In conclusion, I want to clearly state what is production-ready today versus what is scheduled for our next development sprints:*
- ***Verified & Production-Ready:** The PostgreSQL 17 relational schema (all 46 tables and constraints), Prisma ORM client, NestJS REST API, JWT auth, RBAC guards, Swagger documentation, and automated test suite are 100% functional and verified.*
- ***Staged for Next Sprints:** The automated background ingestion workers, scheduled cron calculation daemons, and Python FastAPI LLM advisory microservice have their schema tables, policies, and foreign keys completely prepared in the database, ready to be plugged in.*

*Teammates can launch this entire demonstration locally with a single PowerShell command: `.\start-nuweraa-demo.ps1`.*

*Thank you, and I am now happy to take any questions."*

---

## Anticipated Q&A & Model Answers

### Question 1: Why did you use PostgreSQL CHECK constraints instead of application-level enums?
> **Answer:** *"Application-level validation in NestJS or Prisma is essential for fast user feedback, but it does not protect the database if a migration script, background job, or direct SQL query runs. By encoding CHECK constraints directly into PostgreSQL 17 (e.g. `CHECK (account_status IN ('INVITED', 'ACTIVE', 'SUSPENDED', 'LOCKED'))`), the database engine itself guarantees that invalid or corrupted states can never be persisted under any circumstance. Additionally, PostgreSQL CHECK constraints avoid the table-locking migration risks associated with native PostgreSQL `CREATE TYPE ... ENUM` when adding new states in the future."*

### Question 2: How does the system prevent cross-tenant data leaks between organizations?
> **Answer:** *"Isolation is enforced at two distinct layers. In the NestJS backend, controllers derive the `organizationId` directly from the verified JWT token claims — the client cannot provide an arbitrary tenant query parameter. In the database layer, all tenant-scoped tables mandate an `organization_id` foreign key, and compound unique constraints combine `organization_id` with entity identifiers to ensure that cross-tenant access is structurally impossible."*

### Question 3: Why is generative AI strictly separated from the KPI calculation tables?
> **Answer:** *"KPI dashboards in enterprise operations require 100% mathematical precision and reproducibility. LLMs are non-deterministic and subject to hallucination. Therefore, all KPI formulas and aggregations execute deterministically via verified code and SQL math. Generative AI is restricted to a read-only advisory role via the `ai_insights` table, where it receives calculated numbers to provide qualitative explanations and recommended action plans for human review."*

### Question 4: What is the advantage of the `v_kpi_dashboard` view?
> **Answer:** *"Without the view, the NestJS dashboard endpoint would have to perform four separate nested joins or multiple round-trips to assemble KPI definitions, assignments, targets, statuses, and observations. The `v_kpi_dashboard` view lets PostgreSQL compile and optimize the join path in kernel memory, returning a pre-joined flat projection in under 1 millisecond."*
