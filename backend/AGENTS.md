# Backend Agent Rules (`backend/`)

Read these rules with [API contract](../docs/api.md), [ERD and schema](../docs/erd-and-schema.md), [Testing guidelines](../docs/testing-guidelines.md), and [Migration guidelines](../docs/migration-guidelines.md).

## 1. Runtime & config
- Node.js v22, Express 5, plain JavaScript using **CommonJS** (`require` / `module.exports`). Do not switch to TypeScript or ESM.
- Read `.env` values only in `src/shared/config/env.js`.

## 2. Folder structure (`modules/` + `shared/`)
- `src/server.js`: starts HTTP server and checks PostgreSQL connection.
- `src/app.js`: wires `requestLogger`, `cors`, `express.json()`, `/api/docs`, `/api/*` routes, 404 JSON, and `errorHandler`.
- `src/modules/<feature>/`: one folder per domain (`auth/`, `applications/`):
  - `<feature>.routes.js`: route paths + middleware (`asyncHandler`, `requireAuth`).
  - `<feature>.controller.js`: reads `req`, calls service, sends JSON.
  - `<feature>.service.js`: business logic, Prisma queries, response formatting.
  - `<feature>.validation.js`: input validation throwing `AppError(400, 'VALIDATION_ERROR', ...)`.
  - `<feature>.test.js`: unit and route tests.
- `src/shared/`: code used by 2+ modules (`config/`, `middleware/`, `utils/`).
- Modules may import from `src/shared/`, never directly from another module.

## 3. Database, Prisma & security
- Always `const prisma = require('../../shared/config/prisma');`. Never create another `PrismaClient` or `Pool`.
- Check [../docs/erd-and-schema.md](../docs/erd-and-schema.md), [../docs/api.md](../docs/api.md), and [../docs/openapi.yaml](../docs/openapi.yaml) before changing tables or queries.
- Follow [../docs/migration-guidelines.md](../docs/migration-guidelines.md): use 12-digit `YYYYMMDDHHmm` migration folder names (no suffix), never edit merged migrations, never run `db push` or `db:reset` on Supabase, keep DB names `snake_case` and JSON `camelCase`.
- Every query on user data must filter by `req.user.id` from the verified token, never from `req.body` or `req.query`. Return `404` for another user's record.
- Never return or log plain passwords or `passwordHash`.

## 4. Errors & logging
- Return `{ code, message, errors? }` errors via `AppError` and `errorHandler.js` matching [../docs/api.md](../docs/api.md) and [../docs/openapi.yaml](../docs/openapi.yaml).
- Sync with Swagger: whenever you add or change any API endpoint, request/response payload, HTTP status, or error code (`AppError.code`), update [../docs/openapi.yaml](../docs/openapi.yaml) (served at `/api/docs`) and [../docs/api.md](../docs/api.md) in the same PR, and verify `/api/docs` still loads cleanly.
- Never use `console.log` / `console.error` in `src/` (ESLint blocks it). Use `src/shared/utils/logger.js` instead. Never log passwords, tokens, or `.env` secrets.
- Production targets Vercel: keep logging to `stdout`/`stderr` JSON only; do not write log files or `logs/` folders to disk.

## 5. Verification before finishing
- Write unit tests per [../docs/testing-guidelines.md](../docs/testing-guidelines.md) (`createRequire` for CJS mocks, never hit a real DB in unit tests).
- Always run `npm run lint` and `npm test` in `backend/` and make sure both pass.
