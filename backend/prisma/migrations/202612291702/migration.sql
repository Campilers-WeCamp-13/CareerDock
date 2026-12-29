-- Sprint 3 (CDK-127): interview email switch for GET/PATCH /api/settings/notifications.
-- users.inactivity_threshold_days already exists from migration 202612281445 (CDK-119).

ALTER TABLE "users"
ADD COLUMN "interview_email_enabled" BOOLEAN NOT NULL DEFAULT true;
