-- Add due_time and reminder_minutes to follow_ups for F06 reminders
ALTER TABLE "follow_ups"
ADD COLUMN "due_time" TIME,
ADD COLUMN "reminder_minutes" INTEGER NOT NULL DEFAULT 0;

-- AddCheckConstraint
ALTER TABLE "follow_ups"
ADD CONSTRAINT "chk_follow_ups_reminder" CHECK ("reminder_minutes" IN (0, 5, 10, 15, 30, 60, 1440, 2880, 4320, 11520));
