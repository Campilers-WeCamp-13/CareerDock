# API contract

The contract is written as an OpenAPI (Swagger) file: **[openapi.yaml](openapi.yaml)**. It is the single source of truth. If the API changes, change that file in the same pull request. Business rules and acceptance criteria come from the CareerDock PRD (v3.1, Sprint 1 to Sprint 3).

## How to view it as a nice page
- **Local backend running:** open http://localhost:3000/api/docs
- **Online (no install):** open https://editor.swagger.io, delete the sample, and paste the contents of `openapi.yaml`.
- **In VS Code:** install the "Swagger Viewer" or "OpenAPI (Swagger) Editor" extension, open `openapi.yaml`, and use its preview.

## Conventions
- Base URL (local): `http://localhost:3000`, all routes start with `/api`
- JSON only, field names in `camelCase`, dates `YYYY-MM-DD`, times `HH:mm` (24-hour). "Today" and "in the past" use the Vietnam time zone (Asia/Ho_Chi_Minh).
- **Auth:** log in with email and password to get an access token (valid 15 minutes) in the JSON response and an `HttpOnly` refresh token cookie (default 7 days, `SameSite=Lax`, scoped to `/api/auth`). Send `Authorization: Bearer <token>` on every other request. The server takes the user from the token and ignores any userId sent by the client. Use `POST /api/auth/refresh` to rotate the cookie and issue a new access token, and `POST /api/auth/logout` to revoke the refresh token and clear the cookie.
- **Errors** look like `{ "code": "VALIDATION_ERROR", "message": "...", "errors": [{ "field": "...", "message": "..." }] }`. Status codes: `400` bad input (including `INVALID_VERIFICATION_CODE`, `VERIFICATION_EXPIRED`, `VERIFICATION_MAX_ATTEMPTS`, `INVALID_RESET_TOKEN`, `RESET_TOKEN_EXPIRED`, and `NO_CHANGES` when account settings change nothing), `401` not logged in (`AUTHENTICATION_REQUIRED`, `INVALID_TOKEN`, `TOKEN_EXPIRED`, `INVALID_CREDENTIALS`), `404` not found (also used for another user's record, missing pending registration on resend verification, or `USER_NOT_FOUND` on forgot password), `409` duplicate email (`EMAIL_TAKEN`) or an update conflict (`CONFLICT`, retry), `429` resend cooldown (`TOO_MANY_REQUESTS`), `502` email send failure (`EMAIL_SEND_FAILED`), `500` server error.
- Fixed value lists: status = `APPLIED`, `IN_PROGRESS`, `INTERVIEW`, `REJECTED`, `OFFER`; platform = `LINKEDIN`, `TOPCV`, `ITVIEC`, `OTHER`; currency = `VND`, `USD`; interview type = `ONLINE`, `ONSITE`, `PHONE`; interview status = `SCHEDULED`, `COMPLETED`, `CANCELLED`; calendar color = `BLUE`, `GREEN`, `RED`, `PURPLE`, `ORANGE`, `TEAL`, `GRAY`; follow-up status = `PENDING`, `COMPLETED`, `CANCELLED`.
- Sample requests and responses for frontend mocks: [mock-data.json](mock-data.json)

## Sprint 1 endpoints
| Method + URL | Purpose |
|---|---|
| POST /api/auth/register | start registration (fullName, email, password) and send a 6-digit email OTP (`202`; user is not created yet) |
| POST /api/auth/verify-email | verify the 6-digit OTP (`email`, `code`) and create the verified user (`201`) |
| POST /api/auth/resend-verification | resend a fresh OTP for a pending registration (`email`; returns `404` if no pending record) |
| POST /api/auth/login | log in with `email` and `password`, returns accessToken + sets HttpOnly refreshToken cookie. `429` after too many failed attempts (default 5 per 15 minutes per email). |
| POST /api/auth/refresh | rotate HttpOnly refreshToken cookie and return new accessToken |
| POST /api/auth/logout | revoke refreshToken and clear HttpOnly cookie |
| GET /api/auth/me | the logged-in user |
| GET /api/applications | list my applications (query: keyword, status, platform, appliedFrom, appliedTo, page, pageSize; `platform` is new in Sprint 3) |
| POST /api/applications | create |
| GET /api/applications/:id | one application |
| PATCH /api/applications/:id | update some fields (also status only) |
| DELETE /api/applications/:id | delete |
| GET /api/health | health check |

## Sprint 2 endpoints (agreed in this draft, built next)
| Method + URL | Purpose |
|---|---|
| POST /api/auth/forgot-password | step 1 of forgot password: send (or resend) a 6-digit OTP to the account's `email` (`200`). No login needed. |
| POST /api/auth/forgot-password/verify-otp | step 2 of forgot password: verify the 6-digit OTP (`email`, `code`) and return a one-time `resetToken` (`200`). No login needed. |
| POST /api/auth/forgot-password/reset | step 3 of forgot password: reset password (`resetToken`, `newPassword`, `confirmPassword`) and revoke all active refresh tokens (`200`). No login needed. |
| PATCH /api/auth/me | account settings: change `fullName` and/or password (`currentPassword`, `newPassword`, `confirmPassword`; refresh tokens are not revoked) |
| PATCH /api/applications/:id | now also accepts the timeline dates `inProgressDate`, `interviewDate`, `offerDate` (date or null). Moving the status to In Progress, Interview or Offer sets that stage's date to today, replacing an existing date (changed in Sprint 3). |
| GET /api/interviews | list interviews (query: keyword, status, applicationId, from, to, upcoming) |
| GET /api/interviews/summary | counts for the cards: total, upcoming, completed, applications |
| POST /api/interviews | create an interview (applicationId in the body) |
| GET /api/interviews/:id | one interview |
| PATCH /api/interviews/:id | edit or reschedule |
| DELETE /api/interviews/:id | delete |
| GET /api/follow-ups | list follow-ups (query: keyword, status, applicationId, from, to, overdue) |
| GET /api/follow-ups/summary | counts for the cards: open, overdue, inPeriod, completed (query: from, to) |
| POST /api/follow-ups | create a follow-up (applicationId in the body) |
| GET /api/follow-ups/:id | one follow-up |
| PATCH /api/follow-ups/:id | edit, complete or cancel |
| DELETE /api/follow-ups/:id | delete |

Notes for the frontend: interviews and follow-ups come with a short `application` object (`id`, `companyName`, `jobTitle`), so lists need no extra request. These lists have no pagination, the calendar loads a period with `from` and `to`. Interviews also have `reminderMinutes` (0 = no reminder, default 15): the frontend shows the on-screen toast, and the backend also emails a reminder once if the user has that switch on (sent again only after the date, time or reminder changes). Interview overlap, past-time and midnight checks come back as `400 VALIDATION_ERROR` with the field and the message from the PRD.

## Sprint 3 (agreed, not built yet)

Built: `GET/PATCH /api/settings/notifications` (CDK-127), interview reminder emails (CDK-110, no endpoint: the running server checks every minute with `node-cron`).

| Method + URL | Purpose |
|---|---|
| GET /api/dashboard/workspace | My Workspace: counts, overdue number, this week, next 3 interviews and follow-ups |
| GET /api/dashboard/insights | Job search insights (query: range = 30, 60, 90, all; default 60) |
| GET /api/settings/notifications | inactivity threshold (default 14) and interview email switch (default on) |
| PATCH /api/settings/notifications | change `inactivityThresholdDays` (whole number 1-365) and/or `interviewEmailEnabled` (boolean); send at least one, returns both |

Changes to what is already built:

- **Follow-ups have no due time.** `dueTime` and `timeFormat` are removed (ignored if sent). `reminderMinutes` is now whole days only:

| Value | Reminder |
|---|---|
| `0` | No reminder |
| `1440` (default) | On the due date |
| `2880`, `4320`, `5760` | 1, 2, 3 days before |
| `11520` | 7 days before |

- **A status change overwrites the stage's timeline date** with today.
- **Applications return `statusUpdatedAt`**, set on every status change. When it is `null`, count from `appliedDate`.

Merge order for due time: backend first. It then accepts requests with or without `dueTime`, so the old frontend keeps saving (except the minute reminders).

Dropped from the frontend UI: the follow-up reminder schedule. The column stays in the contract and still travels on every request, pinned to `0` (no reminder), so nothing the user can no longer set is guessed at. Interview reminders are unaffected.

Done in the frontend, with no new endpoint: the Awaiting filter, the notification bell and its read/unread state (`localStorage`), the inactivity threshold the Settings page writes (`localStorage`, the contract's own default of 14 days and bounds of 1-365, until `GET/PATCH /api/settings/notifications` answers), the new interview and follow-up filters, and the sample workspace.
