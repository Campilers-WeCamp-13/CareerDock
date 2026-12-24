-- Align follow_ups.reminder_minutes default with OpenAPI/ERD (1440 = On the due date)
ALTER TABLE "follow_ups"
ALTER COLUMN "reminder_minutes" SET DEFAULT 1440;
