# CareerDock Frontend Architecture

How the React application is put together: its layers, its data pipeline, and
the rules a change has to respect. Written for anyone touching `frontend/`,
and for reviewers who need to see where a feature's code lives before reading
it.

Companion documents: [API contract](api.md) · [OpenAPI](openapi.yaml) ·
[ERD and schema](erd-and-schema.md) · [Testing guidelines](testing-guidelines.md)

One diagram carries the whole picture: [§2](#2-architecture-at-a-glance), as
[PNG](images/frontend-architecture.png) for slides and
[SVG](images/frontend-architecture.svg) for print. The sections after it read the
same picture one layer at a time.

---

## 1. Stack and constraints

| Concern | Choice | Note |
|---|---|---|
| Framework | React 19.3 | Function components and hooks only; no class components |
| Language | Plain JavaScript (ESM) | No TypeScript; contracts are enforced by adapters and tests, not types |
| Build / dev server | Vite 8 | `npm run dev` on `:5173`, `/api` proxied to `:3000` |
| Routing | React Router 7 (`BrowserRouter`) | Declarative `<Routes>`, no data-router loaders |
| State | React built-ins | `useState`, one context, `useSyncExternalStore` for shared stores |
| HTTP | `fetch`, wrapped once | `shared/api/client.js` |
| Icons / fonts | `lucide-react`, `@fontsource/*` | Self-hosted fonts, no CDN |
| Styling | Hand-written CSS + custom properties | No CSS framework, no CSS-in-JS |
| Charts | Inline SVG + CSS | No chart library |
| Tests | Vitest 5 + Testing Library + jsdom | 88 files, 1474 tests, all green on `main` |
| Lint | ESLint 10, flat config | `react-hooks` and `react-refresh` plugins |

Two constraints shape most decisions below:

1. **The backend lands after the frontend.** Every feature must run against
   browser-side mock data, so the UI can be built and demoed before an
   endpoint exists.
2. **No cross-feature imports.** A feature folder is self-contained; anything
   shared by two features moves to `shared/`.

---

## 2. Architecture at a glance

![CareerDock frontend architecture in four layers: the app shell on React 19 and React Router 7; seven feature modules (auth, applications, interviews, follow-ups, insights, workspace, settings); a shared platform of notification centre, API client and design tokens; and a data-access layer that switches between browser-storage mock mode and the REST API backed by Express, Prisma and PostgreSQL](images/frontend-architecture.png)

The figure is a hand-authored SVG — `docs/images/frontend-architecture.svg` is
the source and is plain text, editable directly. To regenerate both files from
scratch: `python3 docs/images/make-architecture-svg.py`, then rasterise the SVG
at 2400x1080 for the PNG. It is sized for a 16:9 slide, so it names the layers,
the feature modules and the stack, and leaves the step-by-step detail to the
sections below.

### Dependency rules

```
app/       may import  features/  and  shared/
features/  may import  shared/
shared/    imports neither
```

A feature **must not** import another feature. Where two features genuinely
need to meet, one of three mechanisms is used instead:

| Mechanism | Example | Why |
|---|---|---|
| **URL hand-off** | Kanban card links to `/follow-ups?application=12`; Insights links to `/applications?platform=LINKEDIN` and `/board?awaiting=1` | The router is the integration point; neither feature learns the other's module graph |
| **Promote to `shared/`** | `accountScope`, `notificationStore`, `formatDate` | Once a thing is used twice it stops being a feature's business |
| **Composition in the layout** | `DashboardLayout` mounts the interview and inactivity hooks side by side | The layout is allowed to know about several features; the features stay ignorant of each other |

Two exceptions exist and are deliberate:

- `auth` is treated as foundational infrastructure. `shared/api/client.js` imports
  `features/auth/utils/authSession`, and several hooks import `useAuth`.
- `insights` reads the other features' **services** (`listApplications`,
  `listInterviews`, `listFollowUps`) to compute its mock-mode numbers, because in
  mock mode there is no aggregation endpoint to call. In real mode it calls
  `/api/dashboard/insights` and the cross-feature reads are skipped.

Both are documented here rather than hidden, so a reviewer can tell an accepted
exception from a new violation.

---

## 3. Feature inventory

| Feature | Routes | Files | Test files | Responsibility |
|---|---|---|---|---|
| `auth` | `/login`, `/register`, `/forgot-password` | 41 | 18 | Registration, email verification, login, OTP password reset, session lifetime, route guards |
| `applications` | `/applications`, `/board`, `/applications/:id` | 39 | 16 | Application CRUD, search and filters, Kanban board, inactivity detection |
| `interviews` | `/interviews`, `/interviews/:id` | 46 | 19 | Interview scheduling, calendar, reminders, filters |
| `follow-ups` | `/follow-ups`, `/follow-ups/:id` | 31 | 6 | Follow-up tasks, due dates, calendar |
| `insights` | `/insights` | 19 | 7 | KPI tiles, momentum line chart, breakdown column chart |
| `workspace` | `/workspace` | 13 | 4 | Landing page that aggregates the other features |
| `settings` | `/settings` | 14 | 7 | Profile, appearance, notification preferences |
| `dashboard`, `skills` | — | 1 each | 0 | Placeholders, not wired into the router |

---

## 4. Routing and access control

Block 1 of the diagram, read in detail. Notes that matter when editing routes:

- `/applications` and `/board` are **the same component**, `ApplicationsPage`,
  distinguished by a `board` prop. List-only behaviour is gated on that prop.
- `ProtectedRoute` separates *arriving as a guest* from *being logged out*: a
  guest's deep link is remembered in `state.returnTo`, but after a logout the
  previous account's page is deliberately not reopened.
- `DashboardLayout` passes `{ showToast, notificationScope }` through
  `<Outlet context>`. Pages read it with `useOutletContext()`; it is the only
  ambient dependency a page receives.

---

## 5. The data pipeline

Blocks 2 and 3 of the diagram: the path every screen's data takes, the same in
all seven live features.

### Rules the pipeline enforces

1. **A component never calls `fetch` and never touches `localStorage` for domain
   data.** It calls a service verb. Grep for `fetch(` under `src/features` and
   the only hits are inside `services/`.
2. **The service is the mock/real switch.** Exactly one ternary per feature:

   ```js
   const send = import.meta.env.VITE_USE_MOCK === 'false' ? request : mockRequest
   ```

   Nothing above the service layer knows which mode is running.
3. **API vocabulary stops at the feature boundary.** Where the wire shape differs
   from what the UI wants, a `fromWire` / `toWire` adapter converts it
   (`insights/services/insightsApi.js` is the reference implementation). Pages
   read the adapted shape and never a raw response body.
4. **Pagination is the service's problem.** `listApplications` loops
   `?page=&pageSize=50` until the server's `total` is reached and returns one
   array. Table pagination in the UI is a separate, purely visual concern.
5. **Filtering is a pure function.** `utils/applicationFilters.js` and its
   siblings take `(records, filters)` and return records. They are unit-tested
   without rendering anything.

### Mock mode

`VITE_USE_MOCK` defaults to mock: the check is `!== 'false'`, so an absent `.env`
still yields a working app. Mock servers mirror the real endpoints' method and
path signature (`mockRequest('PATCH', '/applications/3', body)`), which is what
lets the switch be a single ternary.

Mock state lives in `localStorage` under a `careerdock.mock.*` prefix.
`shared/dev/sampleWorkspace.js` seeds one coherent job search across all four
stores, with every date expressed as an offset from today so the demo never
goes stale. It is a no-op when `VITE_USE_MOCK=false`.

---

## 6. Authentication and the token pipeline

`shared/api/client.js` in the diagram is one box, and it is the one place with
non-trivial async control flow. Expanded, a request that meets an expired token
runs: send with the current Bearer token → `401` → take the single-flight
refresh (concurrent 401s share it) → `POST /auth/refresh` with the HttpOnly
cookie → `saveSession` → retry the original request exactly once. If the refresh
itself returns `401`, the client clears the session, dispatches
`careerdock:unauthorized`, and `ProtectedRoute` redirects to `/login`.

Design points:

- **Session generation counter.** Every stored session carries a generation.
  Each request captures it before sending and re-checks it after; if the user
  logged out or logged in as someone else mid-flight, the response is discarded
  with `SESSION_CHANGED` instead of being written into the new session.
- **Retry exactly once, never recursively.** `request()` retries the original
  call after a successful refresh and then gives up. There is no recursive
  re-entry into `request()`.
- **Public paths skip the token entirely.** `PUBLIC_PATHS` lists the auth and
  health endpoints; they are sent unauthenticated and never trigger a refresh.
- **The access token lives in `sessionStorage`, the refresh token in an
  HttpOnly cookie** (`credentials: 'include'` on `/auth/*`). Closing the tab ends
  the access session.
- **Logout is a barrier.** While a logout is in flight, `isLogoutPending()`
  rejects new requests so a late response cannot resurrect the session.

---

## 7. Cross-cutting pipeline: reminders and the notification centre

Block 4 of the diagram: two independent producers feed one bell -- interview
reminders and application inactivity warnings. This is the only place where
background work runs outside a page's lifecycle.

Follow-ups had a third producer until the team dropped follow-up reminders from
the UI; the store is written so a producer can be added or removed without the
bell knowing which ones exist.

Invariants worth knowing before adding a third producer:

- **Scope.** Every entry is stored under an account scope built from
  `(userId, identity)` by `shared/account/accountScope.js`. Two accounts on one
  browser never see each other's alerts.
- **Identity is the dedupe key.** A notification's `id` encodes the rule that
  produced it, for example
  `application-12-awaiting-2026-12-09`. Re-running the poll produces the same
  id, so repeat delivery is impossible without a `delivered` ledger.
- **Producers can take alerts back.** `retainNotifications(scope, owns, liveIds)`
  removes the entries a producer owns but would no longer raise. This is how a
  status change clears an inactivity warning instead of leaving a stale one in
  the bell.
- **Ordering is explicit.** A batch shares one `createdAt`, so an explicit
  `sortKey` (days inactive) breaks the tie. Relying on `Date.now()` per entry
  ordered a batch backwards.
- **One store, many readers.** `useSyncExternalStore` means the badge count and
  the popover list are rendered from the same snapshot and cannot drift.

---

## 8. State management

There is no Redux, Zustand or React Query. State is placed by lifetime:

| Lifetime | Mechanism | Examples |
|---|---|---|
| One component | `useState` | Dialog open/closed, form drafts, current page number |
| One route | Page-level `useState` + `useEffect` fetch | `applications`, `searchResult`, `loadFailed`, `reloadKey` |
| Deep-linkable | `useSearchParams` | `?status=`, `?platform=`, `?keyword=`, `?awaiting=1`, `?application=` |
| Whole session | React Context (one only) | `AuthContext` / `AuthProvider`: user, `isAuthenticated`, `isLoading`, `login`, `logout` |
| Outside React | External store + `useSyncExternalStore` | Notifications, notification preferences, theme |
| Device-local preference | `localStorage` behind a module | Threshold, theme, reminder ledgers, read state |

**The reload idiom.** Pages re-fetch by bumping a `reloadKey` that the fetching
effect depends on, rather than by calling the fetch function from an event
handler. Mutations therefore have one code path: `await updateApplication(...)`
then `setReloadKey(k => k + 1)`.

**Why `useSyncExternalStore`.** The notification store is written by background
hooks that are not inside any page's render tree, and read by components that
are. The store keeps snapshots reference-stable so React can bail out of
re-rendering when nothing changed.

**No ad-hoc `localStorage` access.** Each persisted concern has a module that
owns its key, validates what it reads, and exposes `read` / `save` / `subscribe`.
Current keys:

| Key prefix | Owner | Purpose |
|---|---|---|
| `careerdock.auth.session` | `auth/utils/authSession` | Access token (sessionStorage) |
| `careerdock.auth.reset-verification` | `auth/utils/passwordResetVerification` | OTP step state |
| `careerdock.theme` | `shared/layouts/ThemeSwitch` | light / dark |
| `careerdock.notifications.<scope>` | `shared/notifications/notificationStore` | Bell entries + read state |
| `careerdock.notification.inactivity.v1:<scope>` | `shared/notifications/notificationPreferences` | Inactivity threshold (source of truth) |
| `careerdock.settings.inactivity-threshold.<scope>` | same module | Legacy key, read-only fallback |
| `careerdock.interviews.reminders.delivered.<scope>` | `interviews/hooks` | Delivered-reminder ledger |
| `careerdock.interviews.time-format.<scope>` | `interviews/utils` | 12h / 24h preference |
| `careerdock.mock.*` | each feature's `mockServer.js` | Mock database |

---

## 9. Styling and theming

```
shared/styles/tokens.css   values identical in every theme (type scale, fonts)
shared/styles/themes.css   colour custom properties per [data-theme]
shared/styles/global.css   element resets, .card, .state, .inline-link, buttons
features/*/styles/*.css    feature-scoped rules, imported by the feature's page
```

- A component never hard-codes a colour; it uses a custom property from
  `themes.css`. Dark mode is a real second set of values, not a filter.
- `ThemeSwitch` writes `document.documentElement.dataset.theme` and persists the
  choice; CSS does the rest, so no component re-renders on a theme change.
- The theme is applied **before React mounts**, by an inline script in
  `index.html` that reads `careerdock.theme` and falls back to
  `prefers-color-scheme`. This is what prevents a light flash on a dark-mode
  reload, and it is the one piece of application logic outside `src/`.
- Class names are plain and feature-prefixed (`insights-panel`,
  `board-review`, `awaiting-tag`). There is no CSS Modules or BEM tooling, so
  the prefix is the isolation mechanism.
- Charts are hand-built: a `<polyline>` in a `viewBox="0 0 100 100"` SVG with
  `preserveAspectRatio="none"` and `vectorEffect="non-scaling-stroke"` for the
  momentum line, CSS-height columns for the breakdown. No chart hides a value
  behind a hover: the momentum plot gives every slot a focusable `role="img"`
  with its own period and count, and each breakdown column prints its value
  above the bar.

---

## 10. Testing pipeline

`npm run lint` and `npm test` gate `npm run build`. The suite has three layers:
pure unit tests over `utils/`, component tests that render with Testing Library,
and routing tests that mount the whole `AppRouter` inside a `MemoryRouter`.

Conventions:

- Tests live in the feature they test: `features/<feature>/tests/`.
- Queries go through **accessible roles and names**, not class names or test ids.
  This is why `aria-label` is set deliberately on nav links, dialogs and chart
  regions — the tests read the same affordances a screen reader does.
- Time is frozen with `vi.useFakeTimers()` and a fixed date wherever a date
  matters. All date logic is computed in **GMT+7**, never the machine's zone.
- Routing tests mount `AppRouter` inside `MemoryRouter` with a stubbed
  `AuthContext`, so a test can start at any URL — including
  `/board?awaiting=1` — and assert the whole render.
- `localStorage` is stubbed with a `Map` in `setup.js` because Node ships a
  disabled implementation; mock stores are therefore reset between files.

---

## 11. Build and runtime topology

In development, `vite dev` serves `:5173` and proxies `/api` to the Express
server on `:3000`; in mock mode nothing leaves the browser. `vite build` emits
`dist/` as `index.html` plus hashed assets, served statically with `/api`
pointed at the same backend.

`import.meta.env.VITE_USE_MOCK` is **inlined at build time**. A production bundle
is built in one mode or the other; it cannot be switched at runtime.

---

## 12. Conventions

- **Commits and branches:** Conventional Commits, `area/short-task-name`
  branches, a `CDK-xx` key in the branch, commit or PR title. Never push to
  `main`. See [github-guidelines.md](github-guidelines.md).
- **Comments explain decisions, not syntax.** The codebase's comments record
  *why* a rule is what it is (why overdue fires strictly after the due instant,
  why a URL filter is read once). Keep that register.
- **Promote to `shared/` only on the second use.** One caller is not shared code.
- **Keep the docs in step.** When an endpoint, payload or enum changes, update
  [openapi.yaml](openapi.yaml), [api.md](api.md) and
  [erd-and-schema.md](erd-and-schema.md) in the same PR. Frontend-only
  behaviour that stands in for a missing endpoint is recorded at the bottom of
  `api.md`.

## 13. Known seams

Honest list of places where the architecture is mid-move. Each is safe today
but will mislead someone who assumes it is finished.

1. **Two hooks named `useInactivityThreshold`.**
   `shared/settings/useInactivityThreshold.js` takes an account scope;
   `shared/notifications/useInactivityThreshold.js` takes a `user`. The first is
   now an adapter over `notificationPreferences`, which is the single source of
   truth. Import by path deliberately, and prefer the `notifications` one in new
   code.
2. **Legacy threshold key.** `careerdock.settings.inactivity-threshold.*` is read
   as a fallback so an existing user's stored value is not lost. It can be
   dropped once the server endpoint is authoritative.
3. **`insights` reads other features' services in mock mode.** Acceptable while
   there is no aggregation endpoint in mock mode; it should disappear when the
   mock layer grows its own insights endpoint.
4. **`dashboard/` and `skills/`** contain a placeholder page each and are not
   routed. Either wire them up or delete them.
5. **No route-level code splitting.** Every page is in the main bundle
   (~498 kB raw, ~146 kB gzipped). `React.lazy` per route is the obvious next
   step if the bundle becomes a concern.
