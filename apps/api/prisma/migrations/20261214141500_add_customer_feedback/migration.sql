-- Add feedbackToken on Order for PRO subscription feedback invitations
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "feedbackToken" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "Order_feedbackToken_key" ON "Order"("feedbackToken");

-- Create CustomerFeedback table scoped by tenantId and unique orderId
CREATE TABLE IF NOT EXISTS "CustomerFeedback" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "customerId" TEXT,
  "customerName" TEXT NOT NULL,
  "overallRating" INTEGER NOT NULL,
  "serviceQuality" INTEGER NOT NULL,
  "deliveryExperience" INTEGER NOT NULL,
  "staffBehaviour" INTEGER NOT NULL,
  "cleanlinessFinishing" INTEGER NOT NULL,
  "comments" TEXT,
  "feedbackToken" TEXT NOT NULL,
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "CustomerFeedback_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CustomerFeedback_orderId_key" ON "CustomerFeedback"("orderId");
CREATE UNIQUE INDEX IF NOT EXISTS "CustomerFeedback_feedbackToken_key" ON "CustomerFeedback"("feedbackToken");
CREATE INDEX IF NOT EXISTS "CustomerFeedback_tenantId_submittedAt_idx" ON "CustomerFeedback"("tenantId", "submittedAt");
CREATE INDEX IF NOT EXISTS "CustomerFeedback_tenantId_overallRating_idx" ON "CustomerFeedback"("tenantId", "overallRating");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'CustomerFeedback_tenantId_fkey'
  ) THEN
    ALTER TABLE "CustomerFeedback"
      ADD CONSTRAINT "CustomerFeedback_tenantId_fkey"
      FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'CustomerFeedback_orderId_fkey'
  ) THEN
    ALTER TABLE "CustomerFeedback"
      ADD CONSTRAINT "CustomerFeedback_orderId_fkey"
      FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
