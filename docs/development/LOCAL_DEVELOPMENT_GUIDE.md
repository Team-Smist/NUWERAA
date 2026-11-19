# NUWERAA Local Development Guide

## Requirements
- Node.js 24 or later.
- npm 10 or later.
- PostgreSQL for later database integration.

## Initial install and validation
```powershell
npm ci
npm run db:validate
npm run db:generate
npm run typecheck
npm run build
npm test
```

## Start applications (separate terminals)
```powershell
npm run dev:api
npm run dev:customer
npm run dev:control
```

- API liveness: http://127.0.0.1:3000/api/v1/health/live
- API readiness: http://127.0.0.1:3000/api/v1/health/ready (503 until dependency checks are integrated)
- Customer Web: http://127.0.0.1:5173
- Control Console: http://127.0.0.1:5174

The existing local `nuweraa` database has no application tables and no Prisma
migration history based on the contributor's read-only inspection. Preserve it.
Replay the first reviewed migration only against a separate disposable database.

Copy the safe root `.env.example` to an ignored `.env` only when configuring
local values. Never commit credentials, dumps or generated output.

This is a runnable workspace scaffold, not a complete product. Authentication,
MFA, authorization guards, tenant lifecycle, ingestion, KPI calculation, alerts,
workers, AI and platform operations remain feature implementation work.
