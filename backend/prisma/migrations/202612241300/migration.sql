-- CreateTable: follow_up_idempotency_keys for BR-CF-21 duplicate submission protection
CREATE TABLE "follow_up_idempotency_keys" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "key" VARCHAR(128) NOT NULL,
    "request_hash" VARCHAR(64) NOT NULL,
    "follow_up_id" INTEGER,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "follow_up_idempotency_keys_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "chk_follow_up_idempotency_key_not_blank" CHECK (char_length(btrim("key")) >= 1)
);

-- CreateIndex
CREATE UNIQUE INDEX "uq_follow_up_idempotency_user_key" ON "follow_up_idempotency_keys"("user_id", "key");

-- CreateIndex
CREATE INDEX "idx_follow_up_idempotency_follow_up" ON "follow_up_idempotency_keys"("follow_up_id");

-- AddForeignKey
ALTER TABLE "follow_up_idempotency_keys"
ADD CONSTRAINT "follow_up_idempotency_keys_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_up_idempotency_keys"
ADD CONSTRAINT "follow_up_idempotency_keys_follow_up_id_fkey"
FOREIGN KEY ("follow_up_id") REFERENCES "follow_ups"("id") ON DELETE SET NULL ON UPDATE CASCADE;
