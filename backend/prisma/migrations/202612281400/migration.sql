-- When the status last changed (PRD v3.1, used by the Awaiting filter).
-- No backfill: NULL means "count from applied_date".
ALTER TABLE "applications" ADD COLUMN "status_updated_at" TIMESTAMPTZ;
