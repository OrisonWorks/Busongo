-- AlterTable
ALTER TABLE "User" ADD COLUMN     "sessionVersion" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "verifyExpires" TIMESTAMP(3),
ADD COLUMN     "verifyToken" TEXT;

-- CreateTable
CREATE TABLE "RateLimit" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "resetAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimit_pkey" PRIMARY KEY ("key")
);

-- Make existing external references unique before indexing them, so this migration cannot fail on live data.
-- Sandbox payments all stored the literal 'sandbox'; give each its own reference.
UPDATE "Payment" SET "externalRef" = 'sandbox-' || "reference" WHERE "provider" = 'sandbox' AND "externalRef" = 'sandbox';
-- Any other duplicate keeps its value on the earliest successful (else earliest) row; later rows get a '#dup-<id>' suffix so the original value stays readable.
UPDATE "Payment" p SET "externalRef" = p."externalRef" || '#dup-' || p."id"
FROM (
  SELECT "id", ROW_NUMBER() OVER (PARTITION BY "provider", "externalRef" ORDER BY ("status" = 'success') DESC, "createdAt", "id") AS rn
  FROM "Payment" WHERE "externalRef" IS NOT NULL
) d
WHERE p."id" = d."id" AND d.rn > 1;

-- CreateIndex
CREATE UNIQUE INDEX "Payment_provider_externalRef_key" ON "Payment"("provider", "externalRef");

-- CreateIndex
CREATE UNIQUE INDEX "User_verifyToken_key" ON "User"("verifyToken");
