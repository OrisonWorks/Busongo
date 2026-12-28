-- Email preferences: alert emails (on by default) and the weekly digest (opt-in).
ALTER TABLE "User" ADD COLUMN "alertEmails" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "User" ADD COLUMN "weeklyDigest" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "digestSentAt" TIMESTAMP(3);
