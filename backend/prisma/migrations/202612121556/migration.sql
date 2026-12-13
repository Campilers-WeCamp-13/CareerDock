-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "full_name" VARCHAR(100) NOT NULL,
    "username" VARCHAR(30) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "chk_users_full_name" CHECK (char_length(btrim("full_name")) >= 2),
    CONSTRAINT "chk_users_username" CHECK ("username" ~ '^[a-z0-9_]{3,30}$')
);

-- CreateTable
CREATE TABLE "applications" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "company_name" VARCHAR(150) NOT NULL,
    "job_title" VARCHAR(150) NOT NULL,
    "platform" VARCHAR(10) NOT NULL,
    "platform_other_name" VARCHAR(80),
    "job_url" VARCHAR(2048),
    "applied_date" DATE NOT NULL,
    "status" VARCHAR(12) NOT NULL DEFAULT 'APPLIED',
    "location" VARCHAR(120),
    "salary" DECIMAL(14,2),
    "salary_currency" VARCHAR(3),
    "notes" VARCHAR(2000),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "applications_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "chk_applications_company_name" CHECK (char_length(btrim("company_name")) >= 1),
    CONSTRAINT "chk_applications_job_title" CHECK (char_length(btrim("job_title")) >= 1),
    CONSTRAINT "chk_applications_platform" CHECK ("platform" IN ('LINKEDIN', 'TOPCV', 'ITVIEC', 'OTHER')),
    CONSTRAINT "chk_applications_status" CHECK ("status" IN ('APPLIED', 'IN_PROGRESS', 'INTERVIEW', 'REJECTED', 'OFFER')),
    CONSTRAINT "chk_applications_salary" CHECK ("salary" >= 0),
    CONSTRAINT "chk_platform_other" CHECK ("platform" <> 'OTHER' OR "platform_other_name" IS NOT NULL),
    CONSTRAINT "chk_salary_currency" CHECK ("salary" IS NULL OR "salary_currency" IS NOT NULL)
);

-- CreateTable
CREATE TABLE "status_history" (
    "id" SERIAL NOT NULL,
    "application_id" INTEGER NOT NULL,
    "previous_status" VARCHAR(12) NOT NULL,
    "new_status" VARCHAR(12) NOT NULL,
    "changed_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,

    CONSTRAINT "status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interviews" (
    "id" SERIAL NOT NULL,
    "application_id" INTEGER NOT NULL,
    "interview_type" VARCHAR(50),
    "interview_date_time" TIMESTAMPTZ NOT NULL,
    "location_or_meeting_url" VARCHAR(2048),
    "notes" TEXT,
    "result" VARCHAR(30),

    CONSTRAINT "interviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "follow_ups" (
    "id" SERIAL NOT NULL,
    "application_id" INTEGER NOT NULL,
    "follow_up_date_time" TIMESTAMPTZ NOT NULL,
    "description" TEXT,
    "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "follow_ups_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE INDEX "idx_applications_user_order" ON "applications"("user_id", "applied_date" DESC, "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_status_history_application" ON "status_history"("application_id", "changed_at" DESC);

-- CreateIndex
CREATE INDEX "idx_interviews_application" ON "interviews"("application_id");

-- CreateIndex
CREATE INDEX "idx_interviews_date_time" ON "interviews"("interview_date_time");

-- CreateIndex
CREATE INDEX "idx_follow_ups_application" ON "follow_ups"("application_id");

-- CreateIndex
CREATE INDEX "idx_follow_ups_date_time" ON "follow_ups"("follow_up_date_time");

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "status_history" ADD CONSTRAINT "status_history_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interviews" ADD CONSTRAINT "interviews_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_ups" ADD CONSTRAINT "follow_ups_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
