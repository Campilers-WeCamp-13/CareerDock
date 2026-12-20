-- Sprint 2 unified migration: F04 Application timeline, F05 Interviews, F06 Follow-ups

-- DropIndex
DROP INDEX "idx_interviews_application";
DROP INDEX "idx_interviews_date_time";
DROP INDEX "idx_follow_ups_application";
DROP INDEX "idx_follow_ups_date_time";

-- AlterTable: applications (F04 milestone dates)
ALTER TABLE "applications"
ADD COLUMN "in_progress_date" DATE,
ADD COLUMN "interview_date" DATE,
ADD COLUMN "offer_date" DATE;

-- AlterTable: interviews (F05)
ALTER TABLE "interviews"
DROP COLUMN "interview_date_time",
DROP COLUMN "result",
ADD COLUMN "color" VARCHAR(6) NOT NULL DEFAULT 'BLUE',
ADD COLUMN "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN "duration_minutes" INTEGER NOT NULL,
ADD COLUMN "interview_date" DATE NOT NULL,
ADD COLUMN "lessons_learned" VARCHAR(3000),
ADD COLUMN "reminder_minutes" INTEGER NOT NULL DEFAULT 15,
ADD COLUMN "round" VARCHAR(80) NOT NULL,
ADD COLUMN "skills" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "start_time" TIME NOT NULL,
ADD COLUMN "status" VARCHAR(9) NOT NULL DEFAULT 'SCHEDULED',
ADD COLUMN "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
ALTER COLUMN "interview_type" SET NOT NULL,
ALTER COLUMN "interview_type" SET DATA TYPE VARCHAR(6),
ALTER COLUMN "location_or_meeting_url" SET DATA TYPE VARCHAR(500),
ALTER COLUMN "notes" SET DATA TYPE VARCHAR(3000);

-- AlterTable: follow_ups (F06)
ALTER TABLE "follow_ups"
DROP COLUMN "follow_up_date_time",
ADD COLUMN "due_date" DATE NOT NULL,
ADD COLUMN "title" VARCHAR(120) NOT NULL,
ADD COLUMN "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
ALTER COLUMN "description" SET DATA TYPE VARCHAR(1000),
ALTER COLUMN "status" SET DATA TYPE VARCHAR(9);

-- CreateIndex
CREATE INDEX "idx_interviews_application_date" ON "interviews"("application_id", "interview_date");
CREATE INDEX "idx_follow_ups_application_due_date" ON "follow_ups"("application_id", "due_date");

-- AddCheckConstraints
ALTER TABLE "interviews"
ADD CONSTRAINT "chk_interviews_round" CHECK (char_length(btrim("round")) >= 2),
ADD CONSTRAINT "chk_interviews_type" CHECK ("interview_type" IN ('ONLINE', 'ONSITE', 'PHONE')),
ADD CONSTRAINT "chk_interviews_duration" CHECK ("duration_minutes" IN (30, 45, 60, 90, 120)),
ADD CONSTRAINT "chk_interviews_reminder" CHECK ("reminder_minutes" IN (0, 5, 10, 15, 30, 60, 1440, 2880)),
ADD CONSTRAINT "chk_interviews_color" CHECK ("color" IN ('BLUE', 'GREEN', 'RED', 'PURPLE', 'ORANGE', 'TEAL', 'GRAY')),
ADD CONSTRAINT "chk_interviews_status" CHECK ("status" IN ('SCHEDULED', 'COMPLETED', 'CANCELLED'));

ALTER TABLE "follow_ups"
ADD CONSTRAINT "chk_follow_ups_title" CHECK (char_length(btrim("title")) >= 3),
ADD CONSTRAINT "chk_follow_ups_status" CHECK ("status" IN ('PENDING', 'COMPLETED', 'CANCELLED'));
