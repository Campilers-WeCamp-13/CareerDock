-- Remove legacy username-only users without backfill before requiring verified email.
TRUNCATE TABLE "users" CASCADE;

-- DropIndex
DROP INDEX "users_username_key";

-- AlterTable
ALTER TABLE "users"
    DROP CONSTRAINT "chk_users_username",
    DROP COLUMN "username",
    ADD COLUMN "email" VARCHAR(254) NOT NULL,
    ADD COLUMN "email_verified_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD CONSTRAINT "chk_users_email" CHECK ("email" = lower("email") AND "email" ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$');

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateTable
CREATE TABLE "pending_registrations" (
    "id" SERIAL NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "full_name" VARCHAR(100) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "code_hash" VARCHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_sent_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pending_registrations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "chk_pending_registrations_full_name" CHECK (char_length(btrim("full_name")) >= 2),
    CONSTRAINT "chk_pending_registrations_email" CHECK ("email" = lower("email") AND "email" ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
    CONSTRAINT "chk_pending_registrations_attempts" CHECK ("attempts" >= 0)
);

-- CreateIndex
CREATE UNIQUE INDEX "pending_registrations_email_key" ON "pending_registrations"("email");

-- CreateIndex
CREATE INDEX "idx_pending_registrations_expires_at" ON "pending_registrations"("expires_at");
