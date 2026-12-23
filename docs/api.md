# API contract

The contract is written as an OpenAPI (Swagger) file: **[openapi.yaml](openapi.yaml)**. It is the single source of truth. If the API changes, change that file in the same pull request. Business rules and acceptance criteria come from the CareerDock PRD (v2.1, Sprint 1 and Sprint 2).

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
| GET /api/applications | list my applications (query: keyword, status, appliedFrom, appliedTo, page, pageSize) |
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
| PATCH /api/applications/:id | now also accepts the timeline dates `inProgressDate`, `interviewDate`, `offerDate` (date or null). Moving the status to In Progress, Interview or Offer fills that stage's date with today if it is empty. |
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

Notes for the frontend: interviews and follow-ups come with a short `application` object (`id`, `companyName`, `jobTitle`), so lists need no extra request. These lists have no pagination, the calendar loads a period with `from` and `to`. Interviews also have `reminderMinutes` (0 = no reminder, default 15): the backend only stores and returns it, and the frontend shows the on-screen toast. Interview overlap, past-time and midnight checks come back as `400 VALIDATION_ERROR` with the field and the message from the PRD.

### Proposed, not agreed: `reminderMinutes` and `dueTime` on follow-ups

> **Not in `openapi.yaml` and not built.** Raised by the Follow-up Management page: the ticket asks users to
> configure reminders, but `FollowUp` has no reminder field (only `Interview` does).

Proposal, for the BE owner to accept or reject:

- Add `reminderMinutes` (integer, nullable) to `FollowUp`, `FollowUpInput` and `FollowUpUpdate`, plus a
  `reminder_minutes` column on `follow_ups`, mirroring what `interviews` already does.
- Allowed values, one list for every task: `0` (no reminder), `5`, `10`, `15`, `30`, `60`, `1440`, `2880`,
  `4320` and `11520`. Two scales share the field, which is what keeps each label true:
  - `1440` and up count back from the **end of the due date** (23:59 GMT+7), so each lands at the start of
    the day it names. That start is one day further back than the label reads, so "n days before" is
    `(n + 1) * 1440`: `1440` on the due date itself, `2880` a day before, `11520` a week before.
  - Under `1440` the value counts back from the **due moment**: the appointment time when the task has one,
    otherwise the same 23:59.
- Like interviews, the backend would only store and return it; the frontend shows the on-screen toast.
- Add `dueTime` (string `HH:mm`, **nullable**) to the same three schemas and a `due_time` column on
  `follow_ups`. The task is then an appointment at that time in GMT+7: the clock offsets count back from the
  appointment instead of from 23:59, and the frontend also raises an alert at the appointment itself.
  The form requires a time (PRD), but the column stays nullable: every follow-up the API returns today has
  none, and those keep behaving as whole-day tasks, due by the end of the due date, until someone edits them.
- `overdue` stays as the contract defines it — status `PENDING` with a due **date** before today — so a time
  that has passed earlier the same day does not make a task overdue.

Until it is agreed, the frontend keeps each user's choice in `localStorage` and does **not** send either field.
Flip `VITE_FOLLOWUP_REMINDER_API_READY=true` in `frontend/.env` once the backend ships them; no other change is
needed. Reminder and due time therefore do not follow a user to another browser yet.

## Planned (Sprint 3, not built yet)

> **Do not build this yet.** It is a first draft and is **not agreed**.

- **Dashboard** (F07): what it shows is still to be decided with the PO.

It appears in `openapi.yaml` under the tag "Planned (Sprint 3)". When it is scheduled, the contract will be reviewed and updated first, then built.
