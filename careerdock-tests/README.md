# CareerDock tests (Sprint 1)

Playwright tests for the CareerDock Sprint 1 QA tasks:

- **API tests** (`tests/api`, 35 tests): send HTTP requests to the backend. No browser.
- **UI tests** (`tests/ui`, 28 tests): open the web app in a browser and click like a user.

Each test name starts with its TC ID from `CareerDock Sprint1 Test Cases.xlsx`.

## Folder map

```
careerdock-tests/
  playwright.config.js        settings: 2 projects (api, ui), addresses, reports
  helpers/api.js              make a user, make a record, dates (Vietnam time)
  helpers/ui.js               make a user + log in through the UI
  pages/AuthPages.js          page objects: Register page, Login page
  pages/ApplicationsPage.js   page object: list, Add/Edit form, filters
  tests/api/                  API tests for CDK-38 (create, read, update, delete, no token)
  tests/ui/auth.spec.js       CDK-35: register, login, logout
  tests/ui/applications.spec.js  CDK-38: create, view, edit, status, delete
  tests/ui/search.spec.js     CDK-43: search, status filter, date range, clear, pagination
```

## Step 1: Install the tools (one time)

1. **Node.js 22 LTS:** https://nodejs.org
2. **PostgreSQL 16:** https://www.postgresql.org/download/ (write down the `postgres` password)
3. **Git** and **VS Code**

## Step 2: Make the database (one time)

In **pgAdmin** or **SQL Shell (psql)**, log in as `postgres` and run:

```sql
CREATE DATABASE careerdock;
```

## Step 3: Start the backend (terminal 1)

```bash
git clone https://github.com/Campilers-WeCamp-13/CareerDock.git
cd CareerDock/backend
```

Make the file `backend/.env` (use your own postgres password):

```
PORT=3000
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/careerdock
JWT_SECRET=any-long-random-text
```

```bash
npm install
npm run db:deploy    # make the tables
npm run dev          # keep this terminal open
```

Check: http://localhost:3000/api/health shows `{"ok":true}`.

## Step 4: Start the frontend (terminal 2) — only for UI tests

```bash
cd CareerDock/frontend
```

Make the file `frontend/.env` with this line (real backend, not mock data):

```
VITE_USE_MOCK=false
```

```bash
npm install
npm run dev          # keep this terminal open
```

Check: http://localhost:5173/login shows the "Welcome back!" page.

## Step 5: Run the tests (terminal 3)

Unzip `careerdock-tests.zip`, then:

```bash
cd careerdock-tests
npm install                       # one time
npx playwright install chromium   # one time: downloads the test browser
npm test                          # all tests (API + UI)
npm run test:api                  # API tests only (frontend not needed)
npm run test:ui                   # UI tests only
npm run test:smoke                # smoke tests only
npm run report                    # open the HTML report
```

Watch the browser while UI tests run: `npx playwright test --project=ui --headed`

## Step 6: Read the results

| Symbol | Meaning | Excel Status |
|---|---|---|
| ✓ | Pass | Pass |
| ✘ | Fail | Fail + Bug ID (if it is a product bug) |
| - | Skipped (`test.fixme`) | Blocked (team decision needed) |

For a failed UI test, the report has a **screenshot** and a **trace** (step-by-step replay). Attach the screenshot to the bug.

**Result on 15/12/2026 (main, commit 54385f5, after the BA decision): 59 pass, 2 fail, 2 skipped (63 tests).**

| Failed test | Expected | App shows | Ticket |
|---|---|---|---|
| API-APP-026 | currency `XYZ` rejected (400) | accepted (201) | CDK-69 |
| TC-REG-001 | Login page + toast "Account created. Sign in to continue." | "Account created successfully!" screen on /register | CDK-70 |

Skipped (team decision needed): API-APP-025, API-APP-029.

The other UI texts (register errors, duplicate username, logout, no results, "Reset filters") were updated on 15/12: the BA decided the PRD follows the app.

## Traps to know

- **All tests fail with `ECONNREFUSED`:** the backend (or the frontend, for UI tests) is not running.
- **UI tests show "No applications yet" with mock data:** `frontend/.env` must say `VITE_USE_MOCK=false`. Restart `npm run dev` after you change it.
- Each test makes a **new user**, so tests never share data.
- `dateInVietnam()` uses Vietnam time, like the backend. Never type fixed dates.
- Locators use **labels and roles** (`getByLabel('Company name *')`), because the app has no `data-testid` yet. If a label changes, fix it in `pages/`, not in every test.
- If a test fails, run it once more. If it fails again, it is a real result.

Docs: https://playwright.dev/docs/api-testing · https://playwright.dev/docs/pom · https://playwright.dev/docs/locators
