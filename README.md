# CareerDock

A job application tracker for job seekers: keep every job application in one place, update its status, and search and filter your list.

WeCamp Batch 13 capstone project.

## Tech stack
- **Frontend:** React (Vite), plain JavaScript
- **Backend:** Node.js + Express (REST API)
- **Database:** to be confirmed by the team (planned: PostgreSQL on Supabase)

## Project structure

> **This is a starting template, not a rule.** Frontend and backend devs are free to change the contents or even the structure (rename, merge, split, move, add or remove folders) if it helps them work better. The only ask: **have a reason, and tell the team** (a line in the pull request is enough). Changes that come from nowhere make everyone else's work harder, but changes with a reason are welcome.

```
CareerDock/
├── README.md                 you are here: what the project is and how to run it
├── .github/
│   └── pull_request_template.md   pre-filled description for every new pull request
├── docs/
│   ├── openapi.yaml          API contract (single source of truth, view it in Swagger)
│   ├── api.md                short summary of the API and how to view the contract
│   ├── mock-data.json        sample JSON for frontend mock data
│   ├── erd-and-schema.md     database design (ERD diagram + SQL)
│   ├── github-guidelines.md  branches, commits, pull requests, merge rules
│   ├── testing-guidelines.md unit test conventions for backend and frontend
│   └── migration-guidelines.md Prisma schema & PostgreSQL migration workflow
├── backend/                  Express API, runs on http://localhost:3000
│   ├── .env.example          list of settings; copy to .env (never commit .env)
│   ├── prisma.config.js      Prisma CLI config (schema, migrations, seed, DATABASE_URL)
│   ├── prisma/               schema.prisma, SQL migrations, and seed.js
│   └── src/
│       ├── server.js         starts the server (listens on the port)
│       ├── app.js            sets up Express: middleware, mounts /api/* routes, 404, errorHandler
│       ├── modules/          one folder per business area: auth/, applications/, ...
│       │   └── <feature>/    <feature>.routes.js, .controller.js, .service.js, .validation.js, .test.js
│       └── shared/           used across multiple backend modules
│           ├── config/       env.js (.env reads) and prisma.js (shared PrismaClient)
│           ├── middleware/   auth, requestLogger, errorHandler
│           └── utils/        logger, asyncHandler, AppError, pagination
└── frontend/                 React app (Vite), runs on http://localhost:5173
    ├── vite.config.js        dev server settings, including the /api proxy to the backend
    ├── .env.example          frontend settings (mock data on/off); copy to .env
    └── src/
        ├── main.jsx          entry point
        ├── app/              App.jsx and router.jsx (page routing)
        ├── features/         one folder per business area: applications/, auth/, ...
        │   └── applications/ components/, pages/, services/ (API calls), utils/, styles/, tests/
        └── shared/           used by more than one feature
            ├── api/          client.js: the HTTP client
            ├── components/   reusable UI, e.g. ui/Dialog.jsx, ui/FormField.jsx
            ├── layouts/      page layouts
            ├── styles/       tokens.css (fonts), themes.css (light/dark colours), global.css
            ├── tests/        test setup and tests of shared code
            └── utils/        small helpers, e.g. dates
```

Rules of thumb:
- Put code in the folder whose note above describes it. If you are unsure, ask in the team chat.
- Create a new file or folder when you actually need it, not in advance.
- Frontend imports: `app/` may import `features/` and `shared/`; `features/` may import `shared/`; `shared/` imports neither. Avoid importing from another feature.
- Only move something into `shared/` (frontend) or `utils/` (backend) once it is used in two or more places.
- Keep `docs/openapi.yaml` in sync: if the API changes, update the contract in the same pull request.

## Before you start
You need these installed:
- **Node.js** (current LTS, v22 recommended) and npm. Check with `node -v`
- **Git**

## Run the project

### 1. Clone the repo
```
git clone https://github.com/Aesitof/CareerDock.git
cd CareerDock
```

### 2. Start the backend (terminal 1)
```
cd backend
npm install
```
Create your own `.env` file from the example (it is not committed to Git):
```
# macOS / Linux / Git Bash
cp .env.example .env

# Windows PowerShell
copy .env.example .env
```
Then start the server:
```
npm run dev
```
You should see: `API running on http://localhost:3000`

### 3. Start the frontend (terminal 2)
```
cd frontend
npm install
npm run dev
```
Open the address it prints, usually **http://localhost:5173**.

Keep both terminals running while you work.

## Check that everything works
Do these three checks in order. If one fails, see Troubleshooting below.

**Check 1: the backend is alive.**
Open http://localhost:3000/api/health in your browser.
You should see: `{"ok":true}`

**Check 2: the frontend is alive.**
Open http://localhost:5173. You should see the CareerDock application list.

**Check 3: the frontend can talk to the backend.**
1. On the frontend page (http://localhost:5173), press `F12` to open DevTools and click the **Console** tab.
2. Paste this and press Enter:
```js
fetch('/api/health').then(r => r.json()).then(console.log)
```
3. You should see `{ok: true}` printed.

This request goes from the frontend (port 5173) through the Vite proxy to the backend (port 3000). If you see `{ok: true}`, both sides run and can reach each other.

## Troubleshooting
| Problem | Fix |
|---|---|
| `npm: command not found` / `node: command not found` | Install Node.js from nodejs.org, then reopen the terminal |
| Check 1 fails: page does not load | The backend is not running. Start it in terminal 1 (`npm run dev` inside `backend/`) |
| Backend crashes with "port already in use" | Something else uses port 3000. Close it, or change `PORT` in `backend/.env` and the proxy target in `frontend/vite.config.js` |
| Check 3 shows an error or HTML instead of JSON | The backend is not running, or the port in `frontend/vite.config.js` does not match `PORT` in `backend/.env` |
| Missing `.env` / `DATABASE_URL` is empty | Copy `.env.example` to `.env`. The database is not needed yet for the checks above |
| Errors after pulling new changes | Run `npm install` again in `backend/` and `frontend/` (new packages may have been added) |

## Documentation
- [Backend guide](backend/README.md) (onboarding, architecture, Prisma, logging, commands)
- [API contract](docs/api.md) (OpenAPI file: [docs/openapi.yaml](docs/openapi.yaml), sample JSON for frontend mocks: [docs/mock-data.json](docs/mock-data.json))
- [GitHub guidelines](docs/github-guidelines.md) (branches, commits, pull requests)
- [Testing guidelines](docs/testing-guidelines.md) (unit test conventions for backend and frontend)
- [Migration guidelines](docs/migration-guidelines.md) (Prisma schema & PostgreSQL migration workflow)
- [Database design (ERD + schema)](docs/erd-and-schema.md)

## Team workflow
Please read the [GitHub guidelines](docs/github-guidelines.md) before your first commit. Short version: never push to `main`, work on a branch, open a pull request, and always pull the latest `main` first.


## Automation Tests (Playwright)

The `careerdock-tests/` directory contains the Playwright UI/API test suite for this project.


## Automation Tests (Playwright)

The `careerdock-tests/` directory contains the Playwright UI/API test suite for this project.

### How to Run
1. Make sure the Backend (`http://localhost:3000`) and Frontend (`http://localhost:5173`) are running.
2. Navigate to the test folder and install dependencies:
   cd careerdock-tests
   npm install
   npx playwright install
3. Run the tests:
   npx playwright test