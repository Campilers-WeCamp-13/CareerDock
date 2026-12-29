# CareerDock Backend

REST API built with **Node.js (v22)**, **Express 5**, **CommonJS** (`require` / `module.exports`), **PostgreSQL**, and **Prisma v7**.

## 1. First-time setup

You need **Node.js (v22+)** and **PostgreSQL** installed locally.

1. Create an empty local database named `careerdock` in pgAdmin or `psql`:
   ```sql
   CREATE DATABASE careerdock;
   ```
2. Install packages (this also generates the Prisma Client):
   ```powershell
   cd backend
   npm install
   ```
3. Create `.env` from the example file (never commit `.env`):
   ```powershell
   copy .env.example .env
   ```
   Edit `.env` with your local PostgreSQL password:
   ```env
   PORT=3000
   DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/careerdock"
   JWT_SECRET=any_long_random_string
   CORS_ORIGIN=http://localhost:5173
   ```
   `JWT_SECRET` can be any long random string. Generate one with:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
4. Create the tables:
   ```powershell
   npm run db:deploy
   ```
5. Start the server:
   ```powershell
   npm run dev
   ```
6. Check it works:
   - Health check: http://localhost:3000/api/health -> `{"ok":true}`
   - Swagger docs: http://localhost:3000/api/docs
   - Terminal should print: `PostgreSQL connected (localhost:5432/careerdock)`

## 2. Folder layout

```text
backend/
├── prisma.config.js               Prisma config (schema path, migrations, seed, DATABASE_URL)
├── prisma/
│   ├── schema.prisma              Tables and columns
│   ├── migrations/                SQL migrations (committed to Git)
│   └── seed.js                    Demo data script
├── eslint.config.mjs              ESLint rules (bans console.log in src/)
└── src/
    ├── server.js                  Starts the server and checks DB connection
    ├── app.js                     Middleware, /api/docs, /api/* routes, 404, errorHandler
    ├── modules/                   One folder per feature
    │   ├── auth/                  Sprint 1: .routes.js, .controller.js, .service.js, .validation.js, .test.js
    │   ├── applications/          Sprint 1: CRUD + search/filter/pagination
    │   ├── interviews/            Planned (Sprint 2): route & service placeholders
    │   ├── dashboard/             Planned (Sprint 2): route & service placeholders
    │   └── skills/                Planned (backlog): route & service placeholders
    └── shared/                    Code used by 2+ modules
        ├── config/                env.js (.env) and prisma.js (shared Prisma client)
        ├── middleware/            auth.middleware.js, requestLogger.js, errorHandler.js
        └── utils/                 logger.js, asyncHandler.js, AppError.js, pagination.js
```

Rules:
- Put feature code inside `src/modules/<feature>/`. Do not import files directly from another module.
- Always import `prisma` from `src/shared/config/prisma.js`. Never call `new PrismaClient()` elsewhere.
- Filter every user query by `req.user.id` from the token, never from `req.body` or `req.query`.
- Use `logger` from `src/shared/utils/logger.js` instead of `console.log`.

## 3. Adding a new endpoint

1. Check [docs/openapi.yaml](../docs/openapi.yaml) and [docs/erd-and-schema.md](../docs/erd-and-schema.md) first.
2. Copy the pattern in `src/modules/applications/`:
   - `*.validation.js` — check inputs, throw `AppError(400, 'VALIDATION_ERROR', '...', errors)`.
   - `*.service.js` — run Prisma queries and format the response JSON (`camelCase`).
   - `*.controller.js` — read `req`, call service, send `res.status(...).json(...)`.
   - `*.routes.js` — wrap handlers with `asyncHandler(...)` and add `requireAuth` if needed.
   - `*.test.js` — test validation, routes, and error cases.

## 4. Commands

| Command | What it does |
|---|---|
| `npm run dev` | Run server with auto-reload (`nodemon`) |
| `npm start` | Run server with `node` |
| `npm run lint` | Run ESLint |
| `npm test` | Run unit tests (`vitest run`) |
| `npm run test:watch` | Run tests in watch mode |
| `npm run db:migrate` | Create and run a new migration locally |
| `npm run db:deploy` | Apply pending migrations (safe for `main` pulls & Supabase) |
| `npm run db:status` | Check migration status |
| `npm run db:seed` | Run `prisma/seed.js` |
| `npm run db:studio` | Open Prisma Studio in browser |
| `npm run db:generate` | Regenerate Prisma Client |
| `npm run db:reset` | Wipe local DB and re-run migrations (local only) |

## 5. Interview reminder emails

`src/modules/interviews/interviews.reminders.js` runs every minute with `node-cron` while the server is up. It is started by `server.js`, so tests never send emails.

- Needs `EMAIL_PROVIDER=brevo`, `EMAIL_API_KEY` and `EMAIL_FROM` in `.env`. Without them the job stays off and logs a warning.
- `interviews.reminder_sent_at` stops the same reminder from being sent twice. A failed email is retried every minute until the interview starts.
- After a restart, reminders that were missed are sent if the interview has not started yet.
- `node-cron` needs a server that stays on. On Vercel, call `sendDueInterviewReminders()` from an endpoint triggered by an external cron instead.

## 6. Logging & deployment (Vercel)

- `logger.js` prints colorized logs in development, stays silent in tests, and outputs single-line JSON to `stdout`/`stderr` in production (`NODE_ENV=production`).
- **No log files on disk:** Because the deployment target is **Vercel** (read-only/ephemeral serverless filesystem), logs are not written to local `logs/` folders or zipped daily. View and filter production logs by `level` or `requestId` in Vercel Runtime Logs. Only add file rotation (e.g. `winston-daily-rotate-file` for `full` + `error` logs) if migrating to a VPS later.

## 7. Daily Git flow

After pulling `main`:
```powershell
cd backend
npm install
npm run db:deploy
npm run lint
npm test
```

Before committing & pushing:
1. Run `npm run lint`, `npm test`, and `npx prisma validate`.
2. Merge `origin/main` into your branch.
3. Run `git status` and make sure `.env` is not included.
4. Commit and push with your Jira key (`CDK-xx`). See [docs/github-guidelines.md](../docs/github-guidelines.md).

## 7. Other docs

- [API contract](../docs/api.md) / [OpenAPI](../docs/openapi.yaml)
- [Database schema](../docs/erd-and-schema.md)
- [Testing guidelines](../docs/testing-guidelines.md)
- [Migration guidelines](../docs/migration-guidelines.md)
- [GitHub guidelines](../docs/github-guidelines.md)
- [Backend agent rules](AGENTS.md)
