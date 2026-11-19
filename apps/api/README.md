# NUWERAA API

NestJS modular-monolith REST API scaffold.

From the repository root run `npm ci` then `npm run dev:api`.

- Liveness: http://127.0.0.1:3000/api/v1/health/live
- Readiness: http://127.0.0.1:3000/api/v1/health/ready (HTTP 503 until database and worker checks are integrated)

Liveness does not prove database connectivity or feature readiness.
