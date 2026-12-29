# CareerDock ERD and schema (draft v4, aligned with the PRD v3.1)

Source of truth for business rules: "CareerDock PRD" (v3.1), which builds on the Sprint 1 BA document (v0.3). Sprint 1 tables: `users`, `refresh_tokens`, `applications`. Sprint 2 adds the milestone dates on `applications` and reshapes `interviews` and `follow_ups`. `status_history` is no longer needed (see below).

## ERD after Sprint 3 (Mermaid: paste into mermaid.live, or GitHub draws it in a .md file)

```mermaid
erDiagram
    USERS ||--o| PASSWORD_RESETS : requests
    USERS ||--o{ APPLICATIONS : owns
    USERS ||--o{ REFRESH_TOKENS : holds
    APPLICATIONS ||--o{ INTERVIEWS : has
    APPLICATIONS ||--o{ FOLLOW_UPS : has

    USERS {
        int id PK
        text full_name
        text email UK
        text password_hash
        timestamptz email_verified_at
        int inactivity_threshold_days "Sprint 3"
        boolean interview_email_enabled "Sprint 3"
        timestamptz created_at
    }
    PENDING_REGISTRATIONS {
        int id PK
        text email UK
        text full_name
        text password_hash
        text code_hash
        timestamptz expires_at
        int attempts
        timestamptz last_sent_at
        timestamptz created_at
    }
    PASSWORD_RESETS {
        int id PK
        int user_id FK, UK
        text code_hash
        int attempts
        timestamptz expires_at
        timestamptz last_sent_at
        timestamptz verified_at
        text reset_token_hash UK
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
        date in_progress_date "Sprint 2, timeline"
        date interview_date "Sprint 2, timeline"
        date offer_date "Sprint 2, timeline"
        timestamptz status_updated_at "Sprint 3"
        timestamptz created_at
        timestamptz updated_at
    }
    INTERVIEWS {
        int id PK
        int application_id FK
        text round
        text interview_type
        date interview_date
        time start_time
        int duration_minutes
        int reminder_minutes
        timestamptz reminder_sent_at "Sprint 3"
        text color
        text location_or_meeting_url
        text_array skills
        text notes
        text lessons_learned
        text status
        timestamptz created_at
        timestamptz updated_at
    }
    FOLLOW_UPS {
        int id PK
        int application_id FK
        text title
        text description
        date due_date
        text status
        timestamptz created_at
        timestamptz updated_at
    }
```

Child tables must follow the same ownership rule: they are only reachable through an application that belongs to the logged-in user (ON DELETE CASCADE from the application).

### Sprint 3 changes (migration to write)
- **`users`:** add `inactivity_threshold_days` (int, not null, default 14, CHECK 1 to 365) and `interview_email_enabled` (boolean, not null, default true). `interview_email_enabled` is done in migration `202612291702` (CDK-127).
- **`applications`:** add `status_updated_at` (timestamptz, nullable, no backfill).
- **`interviews`:** add `reminder_sent_at` (timestamptz, nullable), so one reminder email is sent once. Clear it when the date, start time or reminder changes. Not returned by the API. Done in migration `202612292150` (CDK-110).
- **`follow_ups`:** drop `due_time`. Set `reminder_minutes` values `5, 10, 15, 30, 60` to `1440`, then replace the CHECK constraint with `0, 1440, 2880, 4320, 5760, 11520`.

### What changes compared with Sprint 1 (migration to write)
- **`applications`:** add three nullable dates, `in_progress_date`, `interview_date`, `offer_date`. They are the timeline dates (PRD 5.2). The backend fills one automatically when the status moves to that stage (rule in the `MilestoneDate` schema in `openapi.yaml`); the user can edit them.
- **`status_history`:** not used by the PRD (the timeline is the three dates above). Drop the table in the migration, or leave it empty and unused. Decide with the BE owner.
- **`interviews`:** replace `interview_date_time` by two columns, `interview_date` (date) and `start_time` (time), plus `duration_minutes`. All times are Vietnam time, so there is no time zone conversion. Add `round`, `reminder_minutes` (default 15), `color` (default `BLUE`), `skills` (text array, up to 20 items), `lessons_learned`, `status` (default `SCHEDULED`) and `updated_at`. `result` is replaced by `status`. `interview_type` becomes `ONLINE | ONSITE | PHONE`. `location_or_meeting_url` is limited to 500 characters.
- **`follow_ups`:** replace `follow_up_date_time` by `due_date` (date). Add `title` and `updated_at`. `status` values are `PENDING | COMPLETED | CANCELLED`. "Overdue" is calculated (PENDING and `due_date` before today), never stored.
- **`follow_ups` (added 23 Dec):** `due_time` and `reminder_minutes`. Changed again in Sprint 3, see above.
- Skills belong to the interview (PRD BR-CI-17), so there is no `skills` table and no many-to-many link. The empty `skills` module and page in the code are leftovers and can be removed.
- Add CHECK constraints for the value lists, and index `interviews (application_id, interview_date)` and `follow_ups (application_id, due_date)`. The overlap check needs the interviews of the whole user, so also index through the application's `user_id` join.

## DBML (paste into dbdiagram.io for a drawn ERD)

```
Table users {
  id int [pk, increment]
  full_name varchar(100) [not null]
  email varchar(254) [not null, unique, note: 'trimmed, lowercase, valid email format']
  password_hash varchar(255) [not null, note: 'bcrypt or argon2 hash, never the plain password']
  email_verified_at timestamptz [not null, default: `now()`]
  inactivity_threshold_days int [not null, default: 14, note: '1 to 365']
  interview_email_enabled boolean [not null, default: true]
  created_at timestamptz [not null, default: `now()`]
}

Table pending_registrations {
  id int [pk, increment]
  email varchar(254) [not null, unique, note: 'trimmed, lowercase, valid email format']
  full_name varchar(100) [not null]
  password_hash varchar(255) [not null, note: 'bcrypt hash, never the plain password']
  code_hash varchar(64) [not null, note: 'SHA-256 hex digest of email:otp']
  expires_at timestamptz [not null]
  attempts int [not null, default: 0, note: 'max 5 attempts']
  last_sent_at timestamptz [not null, note: 'enforces 60s resend cooldown']
  created_at timestamptz [not null, default: `now()`]
}

Table password_resets {
  id int [pk, increment]
  user_id int [not null, unique, ref: > users.id, note: 'ON DELETE CASCADE']
  code_hash varchar(64) [not null, note: 'SHA-256 hex digest of reset:email:otp']
  attempts int [not null, default: 0, note: 'CHECK attempts >= 0, max 5 attempts']
  expires_at timestamptz [not null]
  last_sent_at timestamptz [not null, note: 'enforces 60s resend cooldown']
  verified_at timestamptz [note: 'set when OTP is verified']
  reset_token_hash varchar(64) [unique, note: 'SHA-256 hex digest of one-time reset token']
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
  in_progress_date date [note: 'Sprint 2, timeline milestone, null = empty']
  interview_date date [note: 'Sprint 2, timeline milestone, null = empty']
  offer_date date [note: 'Sprint 2, timeline milestone, null = empty']
  status_updated_at timestamptz [note: 'last status change, null = use applied_date']
  created_at timestamptz [not null, default: `now()`]
  updated_at timestamptz [not null, default: `now()`]
}

Table interviews {
  id int [pk, increment]
  application_id int [not null, ref: > applications.id, note: 'ON DELETE CASCADE']
  round varchar(80) [not null]
  interview_type varchar(6) [not null, note: 'ONLINE | ONSITE | PHONE']
  interview_date date [not null]
  start_time time [not null]
  duration_minutes int [not null, note: '30 | 45 | 60 | 90 | 120']
  reminder_minutes int [not null, default: 15, note: '0 = no reminder | 5 | 10 | 15 | 30 | 60 | 1440 | 2880']
  reminder_sent_at timestamptz [note: 'email reminder already sent']
  color varchar(6) [not null, default: 'BLUE', note: 'BLUE | GREEN | RED | PURPLE | ORANGE | TEAL | GRAY']
  location_or_meeting_url varchar(500) [note: 'required for ONLINE and ONSITE']
  skills text[] [not null, default: '{}', note: 'max 20 items, each max 60 characters']
  notes varchar(3000)
  lessons_learned varchar(3000)
  status varchar(9) [not null, default: 'SCHEDULED', note: 'SCHEDULED | COMPLETED | CANCELLED']
  created_at timestamptz [not null, default: `now()`]
  updated_at timestamptz [not null, default: `now()`]
}

Table follow_ups {
  id int [pk, increment]
  application_id int [not null, ref: > applications.id, note: 'ON DELETE CASCADE']
  title varchar(120) [not null]
  description varchar(1000)
  due_date date [not null]
  status varchar(9) [not null, default: 'PENDING', note: 'PENDING | COMPLETED | CANCELLED']
  reminder_minutes int [not null, default: 1440, note: '0 | 1440 | 2880 | 4320 | 5760 | 11520']
  created_at timestamptz [not null, default: `now()`]
  updated_at timestamptz [not null, default: `now()`]
}
```

## PostgreSQL schema

The schema and SQL migrations live in `backend/prisma/schema.prisma` and `backend/prisma/migrations/` (including the Sprint 1 `CHECK` constraints in the initial migration). Keep this document in sync with Prisma changes.

See [backend/prisma/schema.prisma](../backend/prisma/schema.prisma).

## Field rules (from the BA document)
- **email:** trimmed, stored in lowercase, valid email format, max 254 characters, unique (so `Anh@Example.COM` and `anh@example.com` are the same). Replaces `username`; migration `202612191959` drops `username` and runs `TRUNCATE TABLE "users" CASCADE;` (no backfill).
- **email verification OTP (`pending_registrations`):** 6-digit numeric code, stored only as SHA-256 hash of `email:otp`, expires after 15 minutes, max 5 failed attempts, 60-second resend cooldown. The `users` row is created only after successful verification.
- **password:** 8 to 72 characters, never trimmed, must include an uppercase letter, a lowercase letter, a number, and a special character (excluding whitespace), stored only as a hash.
- **companyName, jobTitle:** trimmed, 1 to 150 characters.
- **platform:** `LINKEDIN`, `TOPCV`, `ITVIEC` or `OTHER`. `OTHER` requires `platformOtherName` (1 to 80 characters).
- **status:** `APPLIED` (default), `IN_PROGRESS`, `INTERVIEW`, `REJECTED`, `OFFER`. Only the current status is stored. There is no status history table: the timeline uses the three manual milestone dates.
- **appliedDate:** `YYYY-MM-DD`, not in the future.
- **jobUrl:** optional, valid http or https URL.
- **salary:** optional, 0 or more, 2 decimals; when set, `salaryCurrency` is required.
- **notes:** up to 2,000 characters.

## Field rules added in Sprint 2 (from the PRD)
- **Timeline dates (`in_progress_date`, `interview_date`, `offer_date`):** optional valid dates, can be edited or cleared. Set to today (Vietnam time) when the status changes to that stage, replacing any existing date. The Applied step uses `applied_date`. Rejected is shown apart from the timeline. No ordering rule is defined in the PRD.
- **Interview:** `round` 2 to 80 characters; type `ONLINE`, `ONSITE` or `PHONE`; duration 30, 45, 60, 90 or 120 minutes; reminder 0, 5, 10, 15 (default), 30, 60, 1440 or 2880 minutes before; color optional (default `BLUE`); link or location up to 500 characters, required for `ONLINE` (valid http or https URL) and `ONSITE`; up to 20 skills of at most 60 characters; notes and lessons learned up to 3,000 characters each; status `SCHEDULED` (default), `COMPLETED` or `CANCELLED`.
- **Interview schedule rules:** a `SCHEDULED` interview must not start in the past; it must not end after midnight; it must not overlap another non-cancelled interview of the same user (even for another application). On update these checks run only when the date, start time, duration or status changes.
- **Follow-up:** `title` 3 to 120 characters; `description` up to 1,000; `due_date` required (a past date is allowed); status `PENDING` (default), `COMPLETED`, `CANCELLED`. Overdue = `PENDING` and due before today.
- **Account:** full name 2 to 100 characters. Forgot password uses a 3-step email OTP flow (`password_resets` table, migration `202612192106`): send a 6-digit OTP (SHA-256 hash of `reset:email:otp`, 15-minute TTL, max 5 attempts, 60-second resend cooldown), verify the OTP to receive a one-time `resetToken` (stored only as SHA-256 `reset_token_hash`, 10-minute TTL), then reset the password (`newPassword` 8–72 chars + `confirmPassword`), deleting the reset record and revoking all active refresh tokens.
- **Reminder (interviews only):** `reminder_minutes` is one of 0 (no reminder), 5, 10, 15, 30, 60, 1440 or 2880, default 15. The frontend shows an on-screen toast, and from Sprint 3 the backend emails it when the user's switch is on. Follow-up reminders are whole days: 0, 1440 (default), 2880, 4320, 5760, 11520.

## Rules every developer must follow
- **Ownership:** every query on applications filters by the logged-in user's id, taken from the verified token (`sub`), never from the request body or query string. A request for another user's application looks the same as "not found".
- **Several applications for the same company and title are allowed.**
- **Search:** case-insensitive partial match on company name OR job title (`ILIKE`), combined with the status and platform filters using AND. Default order: `applied_date` desc, then `created_at` desc.
- **Delete:** permanent (hard delete) after a confirmation in the UI. Deleting a user deletes their applications (ON DELETE CASCADE).
- The DB uses snake_case, the API JSON uses camelCase (`company_name` becomes `companyName`). Convert in one place in the backend.
- The status and platform lists must match in three places: the DB CHECK constraints, the backend validation, and `frontend/src/constants.js`.

## Open questions (also listed in the BA document, section 9)
- Salary: keep amount + currency, or drop salary for now (D-04)?
- Are `userId`s plain integers or prefixed strings like `usr_1001`? This draft uses integers (`SERIAL`). The BA examples use prefixed strings, but only as examples.
- Is pagination mandatory (D-08)? The contract includes `page` and `pageSize` (default 10).

## Open questions for the BA and PO (Sprint 2)
- ~~Forgot password with only a username lets anyone reset any account (no email or other proof).~~ Resolved in `CDK-93` with the 3-step email OTP flow (`password_resets`).
- Should the three timeline dates be allowed in any order, or must they follow Applied, In Progress, Interview, Offer?
- Is the interview overlap checked across all applications (as written here) or only inside one application?

## Team ideas not in the PRD
- **Skills tags** on applications (many-to-many). Not part of the PRD. Skills are stored on the interview instead.
