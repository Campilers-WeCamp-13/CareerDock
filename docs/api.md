# API contract

The contract is written as an OpenAPI (Swagger) file: **[openapi.yaml](openapi.yaml)**. It is the single source of truth. If the API changes, change that file in the same pull request. Business rules and acceptance criteria come from the BA document (Sprint 1 Business Requirements, v0.3).

## How to view it as a nice page
- **Local backend running:** open http://localhost:3000/api/docs
- **Online (no install):** open https://editor.swagger.io, delete the sample, and paste the contents of `openapi.yaml`.
- **In VS Code:** install the "Swagger Viewer" or "OpenAPI (Swagger) Editor" extension, open `openapi.yaml`, and use its preview.

## Conventions
- Base URL (local): `http://localhost:3000`, all routes start with `/api`
- JSON only, field names in `camelCase`, dates `YYYY-MM-DD`
- **Auth:** log in with username and password to get an access token (valid 15 minutes) in the JSON response and an `HttpOnly` refresh token cookie (default 7 days, `SameSite=Lax`, scoped to `/api/auth`). Send `Authorization: Bearer <token>` on every other request. The server takes the user from the token and ignores any userId sent by the client. Use `POST /api/auth/refresh` to rotate the cookie and issue a new access token, and `POST /api/auth/logout` to revoke the refresh token and clear the cookie.
- **Errors** look like `{ "code": "VALIDATION_ERROR", "message": "...", "errors": [{ "field": "...", "message": "..." }] }`. Status codes: `400` bad input, `401` not logged in (`AUTHENTICATION_REQUIRED`, `INVALID_TOKEN`, `TOKEN_EXPIRED`, `INVALID_CREDENTIALS`), `404` not found (also used for another user's record), `409` duplicate username (register) or an update conflict (`CONFLICT`, retry), `500` server error.
- Fixed value lists: status = `APPLIED`, `IN_PROGRESS`, `INTERVIEW`, `REJECTED`, `OFFER`; platform = `LINKEDIN`, `TOPCV`, `ITVIEC`, `OTHER`.
- Sample requests and responses for frontend mocks: [mock-data.json](mock-data.json)

## Sprint 1 endpoints
| Method + URL | Purpose |
|---|---|
| POST /api/auth/register | create an account (fullName, username, password) |
| POST /api/auth/login | log in, returns accessToken + sets HttpOnly refreshToken cookie |
| POST /api/auth/refresh | rotate HttpOnly refreshToken cookie and return new accessToken |
| POST /api/auth/logout | revoke refreshToken and clear HttpOnly cookie |
| GET /api/auth/me | the logged-in user |
| GET /api/applications | list my applications (query: keyword, status, appliedFrom, appliedTo, page, pageSize) |
| POST /api/applications | create |
| GET /api/applications/:id | one application |
| PATCH /api/applications/:id | update some fields (also status only) |
| DELETE /api/applications/:id | delete |
| GET /api/health | health check |

## Planned (Sprint 2, not in Sprint 1)

> **Do not build these yet.** They are only a first draft and are **not agreed**.

- **Interviews** per application (add, edit, delete, list).
- **Dashboard** (planned for later; what it shows is still to be decided with the PO).

They appear in `openapi.yaml` under the tag "Planned (Sprint 2)" and in the ERD as a forecast, so the data model stays consistent. When they are scheduled, the contract will be reviewed and updated first, then built.
