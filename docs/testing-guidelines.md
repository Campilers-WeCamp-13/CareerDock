# Testing guidelines

Unit testing rules for **CareerDock** (`backend/` and `frontend/`).

## 1. Tools & commands

Both `backend/` and `frontend/` use **Vitest**:
- **Backend:** `vitest` + `supertest`
- **Frontend:** `vitest` + `jsdom` + `@testing-library/react` + `@testing-library/jest-dom` + `@testing-library/user-event`

Commands in `backend/` and `frontend/`:
- `npm test` — run all tests once (`vitest run`)
- `npm run test:watch` — watch mode while coding
- `npm run lint` — run ESLint

## 2. File placement & imports

- **Backend:** put module tests inside `backend/src/modules/<feature>/<feature>.test.js`, and shared tests next to the file (e.g., `backend/src/shared/utils/logger.test.js`).
- **Frontend:** put tests in `frontend/src/features/<feature>/tests/*.test.js(x)` or `*.test.jsx` next to the component.
- **Always import from `vitest`** instead of relying on globals:
  ```js
  import { describe, it, expect, vi, beforeEach } from 'vitest';
  ```

## 3. Writing tests

- Use **Arrange - Act - Assert** (set up inputs/mocks -> run code -> check result).
- Name each `it()` with what it expects:
  ```js
  describe('POST /api/applications', () => {
    it('returns 400 when companyName is missing', async () => {
      // ...
    });
  });
  ```
- Keep tests independent. Reset mocks in `beforeEach(() => { vi.clearAllMocks(); })`.

## 4. What to test in each PR

- **Backend:**
  - `*.validation.js` & `shared/`: valid inputs, empty/null inputs, invalid formats, and error shape `{ code, message, errors? }`.
  - `*.routes.js` / `*.controller.js` / `*.service.js`: test via `supertest(app)` with mocked Prisma (no real DB). Each endpoint needs at least:
    1. Happy path (`200` / `201` / `204`)
    2. Bad input (`400`)
    3. Not found or missing auth (`404` / `401`)
- **Frontend:**
  - `utils/`: pure logic and edge cases.
  - `components/` & `pages/`: rendering, user clicks/typing (`userEvent`), and mocked API services (`services/`). Query by `getByRole`, `getByLabelText`, or `getByText` instead of CSS classes.
- **Skip tests when:** PR only edits docs, comments, formatting, or pure CSS.

## 5. Do not

- Do not connect to a real database or real API in unit tests.
- Do not commit `it.only`, `describe.only`, or `it.skip`.
- Do not merge a `feat/` or `fix/` PR without tests or when `npm test` / `npm run lint` fails.

## 6. Templates

### Backend (`supertest` + mocked Prisma)

Because `backend/` uses CommonJS (`require`), load CommonJS files with `createRequire(import.meta.url)` so `vi.spyOn` hooks the exact same module instance:

```js
import { createRequire } from 'module';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

const require = createRequire(import.meta.url);
const app = require('../../app');
const prisma = require('../../shared/config/prisma');

describe('GET /api/health', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 200 and { ok: true }', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
});

describe('applications service (Prisma mock example)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('queries applications for the current user', async () => {
    vi.spyOn(prisma.application, 'findMany').mockResolvedValueOnce([]);
    vi.spyOn(prisma.application, 'count').mockResolvedValueOnce(0);

    // call service and assert result
  });
});
```

### Frontend (`@testing-library/react`)

```jsx
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as applicationService from '../services/applicationService';
import ApplicationFormDialog from './ApplicationFormDialog';

vi.mock('../services/applicationService');

describe('ApplicationFormDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('submits company name and calls onSuccess', async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();
    vi.mocked(applicationService.createApplication).mockResolvedValueOnce({ id: 1 });

    render(<ApplicationFormDialog open onSuccess={onSuccess} />);

    await user.type(screen.getByLabelText(/company/i), 'Acme');
    await user.click(screen.getByRole('button', { name: /save/i }));

    expect(applicationService.createApplication).toHaveBeenCalled();
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });
});
```
