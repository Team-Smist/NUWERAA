# NUWERAA — Next Steps & Backend Integration Guide

**Workspace:** `NUWERAA_Database_Starter`  
**Target:** NestJS Backend & React Frontend Integration  

---

## 1. Integrating Prisma into the NestJS Backend

When connecting your existing or newly scaffolded NestJS backend to this database:

### Step 1: Copy Shared Artifacts
- Copy `prisma/schema.prisma` and `prisma.config.ts` into the NestJS project root.
- Ensure the NestJS `package.json` includes:
  ```json
  "dependencies": {
    "@prisma/client": "7.10.1",
    "@prisma/adapter-pg": "7.10.1",
    "pg": "^8.13.3",
    "dotenv": "^16.4.7"
  },
  "devDependencies": {
    "prisma": "7.10.1",
    "@types/pg": "^8.11.11"
  }
  ```

### Step 2: Register PrismaService
- Incorporate [src/nestjs/prisma.service.ts](file:///d:/nuweraa%20software%20project/NUWERAA_Database_Starter/src/nestjs/prisma.service.ts) into your Core/Database module:
  ```typescript
  import { Global, Module } from '@nestjs/common';
  import { PrismaService } from './prisma.service';

  @Global()
  @Module({
    providers: [PrismaService],
    exports: [PrismaService],
  })
  export class DatabaseModule {}
  ```

### Step 3: Configure Environment Variables
- Set `DATABASE_URL` in the NestJS `.env` file pointing to:
  ```
  DATABASE_URL="postgresql://nuweraa:<PASSWORD>@localhost:5433/nuweraa?schema=public"
  ```
- Generate Prisma Client in the NestJS repository:
  ```bash
  npx prisma generate
  ```

---

## 2. Authentication, Authorization & Scope Enforcement

Because the database uses **one shared relational schema**, security boundaries must be strictly validated in the application layer:

1. **Authentication (JWT & MFA):**
   - Endpoints must validate JWT tokens containing `userId`, `organizationId`, and effective roles.
   - For users with `mfa_status = 'PENDING'` or `'RECOVERY_REQUIRED'`, restrict API access to MFA verification routes only.
2. **Role & Scope Guards:**
   - Create a `@Roles('SUPER_ADMIN', 'ADMIN', 'TEAM_LEADER', 'MEMBER')` decorator.
   - Verify that the user's `role_assignments` grant authority over the requested scope (`ORGANIZATION`, `UNIT`, or `TEAM`).
3. **Prevent Direct ID Injection:**
   - **NEVER** trust `organization_id` or `scope_id` from client request bodies or query parameters. Always read `organization_id` from the verified user session token.
4. **Dashboard KPI Queries:**
   - Reference [src/nestjs/kpi-dashboard.service.ts](file:///d:/nuweraa%20software%20project/NUWERAA_Database_Starter/src/nestjs/kpi-dashboard.service.ts) to see how queries against `v_kpi_dashboard` must append `WHERE organization_id = :orgId AND ...` filters according to role.

---

## 3. Data Integration & Validation Pipeline

The database schema supports organization-owned data integration through the following workflow:

1. **Connector Configuration:**
   - Use `connector_policies` to define rate limits, batch sizes, and credentials references.
   - Use `data_sources` to track connection lifecycles (`DRAFT` → `TESTING` → `READY` → `ACTIVE`).
2. **Validation Engine:**
   - Before ingesting raw metrics, run `data_quality_rules` (`COMPLETENESS`, `TYPE`, `UNIQUENESS`, `FRESHNESS`, `RANGE`).
   - Store run summaries in `source_validation_runs` and itemized results in `source_validation_results`.
3. **Semantic Mapping:**
   - Map physical columns (`physical_field`) to standardized `semantic_variables` via `field_mappings`.

---

## 4. Deterministic KPI Engine & Alert Lifecycle

1. **Formula Evaluation:**
   - Implement a deterministic calculation worker (e.g., BullMQ or NestJS cron) to evaluate active `kpi_formula_versions`.
   - Record calculated results in `kpi_observations` per period with metadata on `data_freshness` and formula versions.
2. **Status & Breach Detection:**
   - Compare observations against active `kpi_targets` (`direction`, `warning_threshold`, `critical_threshold`).
   - Write evaluated states into `kpi_statuses` (`ON_TRACK`, `WARNING`, `CRITICAL`, `NO_DATA`, `STALE`).
   - If a threshold is crossed, record a `kpi_breaches` entry.
3. **Alerts & Operations:**
   - Create an `alerts` record for breaches requiring human intervention (`lifecycle_state`: `OPEN` → `ACKNOWLEDGED` → `ESCALATED` → `RESOLVED` → `CLOSED`).
   - Dispatch alerts to team leaders and admins via `notifications`.
   - Capture root cause investigations in `root_cause_records` and remedial actions in `follow_up_records`.

---

## 5. AI Advisory Integration Rules

1. **Advisory Only:**
   - AI outputs stored in `ai_insights` are purely informational and non-authoritative.
   - They must include `limitations`, `provider_model`, and `prompt_version` for auditability.
2. **Structure Proposals (`organization_structure_proposals`):**
   - AI-generated hierarchy recommendations must remain in `DRAFT` status within JSONB.
   - **Never** automatically create nodes in `organization_units` or `teams` from an AI proposal.
   - Require explicit Super Admin review and confirmation (`confirmed_by_id`, `confirmed_at`) before applying changes in an atomic transaction.

---

## 6. Production Hardening Checklist

When transitioning from this local development container to production:

- [ ] Deploy PostgreSQL on a managed cluster (e.g., Cloud SQL / RDS) with automated daily backups.
- [ ] Implement Row Level Security (RLS) policies on tables holding tenant-specific records (`organizations`, `users`, `kpi_assignments`).
- [ ] Use connection pooling (PgBouncer or Supabase Supavisor) to handle concurrent NestJS instances.
- [ ] Store TOTP secrets and connector secrets in a hardware security module or KMS (e.g., HashiCorp Vault, AWS Secrets Manager).
- [ ] Enforce strict HTTPS/TLS between the NestJS backend and PostgreSQL (`sslmode=require`).
- [ ] Connect the React frontend exclusively to NestJS REST/GraphQL endpoints; never expose PostgreSQL ports or credentials to client apps.
