-- PRD v3.1: follow-ups have no due time, and reminders are whole days.
ALTER TABLE "follow_ups" DROP CONSTRAINT "chk_follow_ups_reminder";

-- Minute-based reminders become "1 day before".
UPDATE "follow_ups" SET "reminder_minutes" = 1440 WHERE "reminder_minutes" IN (5, 10, 15, 30, 60);

ALTER TABLE "follow_ups"
ADD CONSTRAINT "chk_follow_ups_reminder" CHECK ("reminder_minutes" IN (0, 1440, 2880, 4320, 5760, 11520));

ALTER TABLE "follow_ups" DROP COLUMN "due_time";
