-- Sprint 3 (CDK-110): when the interview reminder email was sent (null = not sent yet).
ALTER TABLE "interviews" ADD COLUMN "reminder_sent_at" TIMESTAMPTZ;
