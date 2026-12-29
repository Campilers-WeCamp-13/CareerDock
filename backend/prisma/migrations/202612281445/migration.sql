-- Sprint 3 (CDK-119): minimal schema addition required for GET /api/dashboard/insights.
-- Adds users.inactivity_threshold_days (CHECK 1..365, default 14).
-- applications.status_updated_at is handled by merged migration 202612281400 (CDK-124).

ALTER TABLE "users"
ADD COLUMN "inactivity_threshold_days" INTEGER NOT NULL DEFAULT 14;

ALTER TABLE "users"
ADD CONSTRAINT "chk_users_inactivity_threshold_days"
CHECK ("inactivity_threshold_days" BETWEEN 1 AND 365);
