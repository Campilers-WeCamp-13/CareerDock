# Migration guidelines

How we change PostgreSQL tables in **CareerDock** using **Prisma v7**.

## 1. Key files

- `backend/prisma/schema.prisma` — table definitions.
- `backend/prisma/migrations/` — SQL migration history (commit to Git).
- `backend/prisma/seed.js` — demo data script (`npm run db:seed`).
- `backend/prisma.config.js` — Prisma CLI config.
- `backend/src/shared/config/prisma.js` — shared Prisma client.

## 2. Daily commands

**After pulling `main`:**
```powershell
cd backend
npm install
npm run db:deploy
```

**After editing `schema.prisma` locally:**
```powershell
cd backend
npx prisma migrate dev --create-only --name tmp
```
Rename the generated folder under `backend/prisma/migrations/` to a **12-digit local timestamp** (`YYYYMMDDHHmm`, e.g., `202612141125`, no suffix), then apply it:
```powershell
npm run db:migrate
```
Check the generated `migration.sql`, update [erd-and-schema.md](erd-and-schema.md) if needed, run `npm run lint` and `npm test`, then commit `schema.prisma` and the new folder in `prisma/migrations/`.

**Updating Supabase (staging / demo):**
Use the **Session Pooler** URL (port `5432`):
```powershell
cd backend
$env:DATABASE_URL="<supabase-session-pooler-url>"
npm run db:deploy
Remove-Item Env:DATABASE_URL
```

Other scripts: `npm run db:status`, `npm run db:seed`, `npm run db:studio`, `npm run db:generate`, `npm run db:reset` (local DB only).

## 3. Rules

- **Folder names:** Must use a **12-digit local timestamp without suffix** (`YYYYMMDDHHmm`, e.g., `202612121556`, `202612141125`), kept in chronological order. Do **not** keep Prisma's default `YYYYMMDDHHmmss_<name>` suffix format; use `--create-only` and rename to `YYYYMMDDHHmm` before applying.
- **Keep names consistent:** PostgreSQL tables/columns use `snake_case` (`@@map` / `@map`); JS and API JSON use `camelCase`.
- **Never edit merged migrations:** If a migration is already in `main`, create a new migration to change it.
- **Never** edit tables by hand in pgAdmin or the Supabase SQL Editor.
- **Never** run `prisma db push`, `npm run db:migrate`, or `npm run db:reset` against Supabase.
- **Never** commit `.env` or real database passwords.

## 4. PR checklist

- [ ] New migration folder in `backend/prisma/migrations/` uses `YYYYMMDDHHmm` (12-digit timestamp, no suffix) and matches `schema.prisma`
- [ ] `npm run db:migrate` / `npm run db:deploy` runs cleanly on local PostgreSQL
- [ ] [erd-and-schema.md](erd-and-schema.md) is updated if tables changed
- [ ] `npm run lint` and `npm test` pass in `backend/`
