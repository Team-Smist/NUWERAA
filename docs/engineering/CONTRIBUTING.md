# Engineering workflow

Each of the five members owns end-to-end slices: React screen, NestJS endpoint, Prisma model/migration, authorization tests and AI-related contribution. Protect main; develop on named feature branches and request peer review. Avoid changing shared contracts without review. Never commit credentials or .env. All tenant-scoped data access requires a tenant context verified by the backend. A frontend-hidden action is not a security boundary.

## Local start
1. Install supported Node.js and Docker.
2. `npm install`
3. `cp .env.example .env`
4. `docker compose up -d postgres`
5. `npm run db:generate` and `npm run db:migrate`
6. Start `npm run dev:api`, `npm run dev:customer`, `npm run dev:control` in separate terminals.

## Status
Initial scaffold only. Do not expose APIs publicly or use live payment credentials until security is implemented and reviewed.
