# CareerDock ERD and schema (draft v2, aligned with the BA document)

Source of truth for business rules: "CareerDock BA Acceptance Criteria and Logical ERD" (v0.3). Sprint 1 has two tables, `users` and `applications`. Everything else is a forecast for later sprints.

## Sprint 1 ERD (Mermaid: paste into mermaid.live, or GitHub draws it in a .md file)

```mermaid
erDiagram
    USERS ||--o{ APPLICATIONS : owns
    USERS ||--o{ REFRESH_TOKENS : holds

    USERS {
        int id PK
        text full_name
        text username UK
        text password_hash
        timestamptz created_at
    }
    REFRESH_TOKENS {
        int id PK
        int user_id FK
        text token_hash UK
        timestamptz expires_at
        timestamptz revoked_at
        timestamptz created_at
    }
    APPLICATIONS {
        int id PK
        int user_id FK
        text company_name
        text job_title
        text platform
        text platform_other_name
        text job_url
        date applied_date
        text status
        text location
        numeric salary
        text salary_currency
        text notes
        timestamptz created_at
        timestamptz updated_at
    }
```

## Forecast (Sprint 2, from the BA document, not built yet)

```mermaid
erDiagram
    APPLICATIONS ||--o{ STATUS_HISTORY : has
    APPLICATIONS ||--o{ INTERVIEWS : has
    APPLICATIONS ||--o{ FOLLOW_UPS : has

    STATUS_HISTORY {
        int id PK
        int application_id FK
        text previous_status
        text new_status
        timestamptz changed_at
        text note
    }
    INTERVIEWS {
        int id PK
        int application_id FK
        text interview_type
        timestamptz interview_date_time
        text location_or_meeting_url
        text notes
        text result
    }
    FOLLOW_UPS {
        int id PK
        int application_id FK
        timestamptz follow_up_date_time
        text description
        text status
        timestamptz created_at
    }
```

Child tables must follow the same ownership rule: they are only reachable through an application that belongs to the logged-in user.

## DBML (paste into dbdiagram.io for a drawn ERD)

```
Table users {
  id int [pk, increment]
  full_name varchar(100) [not null]
  username varchar(30) [not null, unique, note: 'lowercase, 3-30 chars, a-z 0-9 _']
  password_hash varchar(255) [not null, note: 'bcrypt or argon2 hash, never the plain password']
  created_at timestamptz [not null, default: `now()`]
}

Table refresh_tokens {
  id int [pk, increment]
  user_id int [not null, ref: > users.id]
  token_hash varchar(64) [not null, unique, note: 'SHA-256 hex digest of opaque refresh token']
  expires_at timestamptz [not null]
  revoked_at timestamptz
  created_at timestamptz [not null, default: `now()`]
}

Table applications {
  id int [pk, increment]
  user_id int [not null, ref: > users.id]
  company_name varchar(150) [not null]
  job_title varchar(150) [not null]
  platform varchar(10) [not null, note: 'LINKEDIN | TOPCV | ITVIEC | OTHER']
  platform_other_name varchar(80) [note: 'required when platform = OTHER']
  job_url varchar(2048)
  applied_date date [not null]
  status varchar(12) [not null, default: 'APPLIED', note: 'APPLIED | IN_PROGRESS | INTERVIEW | REJECTED | OFFER']
  location varchar(120)
  salary numeric(14,2)
  salary_currency varchar(3) [note: 'required when salary is set']
  notes varchar(2000)
  created_at timestamptz [not null, default: `now()`]
  updated_at timestamptz [not null, default: `now()`]
}
```

## PostgreSQL schema

The schema and SQL migrations live in `backend/prisma/schema.prisma` and `backend/prisma/migrations/` (including the Sprint 1 `CHECK` constraints in the initial migration). Keep this document in sync with Prisma changes.

See [backend/prisma/schema.prisma](../backend/prisma/schema.prisma).

## Field rules (from the BA document)
- **username:** trimmed, stored in lowercase, 3 to 30 characters, letters, digits and underscore only, unique (so `Thao_Nguyen` and `thao_nguyen` are the same). No email in Sprint 1.
- **password:** 8 to 72 characters, never trimmed, stored only as a hash.
- **companyName, jobTitle:** trimmed, 1 to 150 characters.
- **platform:** `LINKEDIN`, `TOPCV`, `ITVIEC` or `OTHER`. `OTHER` requires `platformOtherName` (1 to 80 characters).
- **status:** `APPLIED` (default), `IN_PROGRESS`, `INTERVIEW`, `REJECTED`, `OFFER`. Only the current status is stored, no history in Sprint 1.
- **appliedDate:** `YYYY-MM-DD`, not in the future.
- **jobUrl:** optional, valid http or https URL.
- **salary:** optional, 0 or more, 2 decimals; when set, `salaryCurrency` is required.
- **notes:** up to 2,000 characters.

## Rules every developer must follow
- **Ownership:** every query on applications filters by the logged-in user's id, taken from the verified token (`sub`), never from the request body or query string. A request for another user's application looks the same as "not found".
- **Several applications for the same company and title are allowed.**
- **Search:** case-insensitive partial match on company name OR job title (`ILIKE`), combined with the status filter using AND. Default order: `applied_date` desc, then `created_at` desc.
- **Delete:** permanent (hard delete) after a confirmation in the UI. Deleting a user deletes their applications (ON DELETE CASCADE).
- The DB uses snake_case, the API JSON uses camelCase (`company_name` becomes `companyName`). Convert in one place in the backend.
- The status and platform lists must match in three places: the DB CHECK constraints, the backend validation, and `frontend/src/constants.js`.

## Open questions (also listed in the BA document, section 9)
- Salary: keep amount + currency, or drop salary for now (D-04)?
- Are `userId`s plain integers or prefixed strings like `usr_1001`? This draft uses integers (`SERIAL`). The BA examples use prefixed strings, but only as examples.
- Is pagination mandatory (D-08)? The contract includes `page` and `pageSize` (default 10).

## Team ideas not in the BA document yet
- **Skills tags** on applications (many-to-many: `skills` and `application_skills`). Not part of Sprint 1 or the BA forecast. If the team wants it, the PO should add it to the backlog first.
