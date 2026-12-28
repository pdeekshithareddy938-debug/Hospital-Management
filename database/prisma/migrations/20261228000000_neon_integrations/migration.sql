-- Additive Production Migration for Neon PostgreSQL, Firebase Auth, Brevo Logs, and Razorpay Payments
-- Safe incremental migration: preserves all existing tables and patient records.

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "firebaseUid" TEXT,
  ADD COLUMN IF NOT EXISTS "authProvider" TEXT NOT NULL DEFAULT 'LOCAL',
  ADD COLUMN IF NOT EXISTS "emailVerified" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "avatarUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "User_firebaseUid_key" ON "User"("firebaseUid");
CREATE INDEX IF NOT EXISTS "User_email_idx" ON "User"("email");
CREATE INDEX IF NOT EXISTS "User_firebaseUid_idx" ON "User"("firebaseUid");

ALTER TABLE "Patient"
  ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "Patient_email_idx" ON "Patient"("email");

CREATE TABLE IF NOT EXISTS "HospitalFloor" (
  "id" TEXT NOT NULL,
  "hospitalId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "wingsSummary" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "HospitalFloor_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "HospitalFloor_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "HospitalFloor_hospitalId_code_key" ON "HospitalFloor"("hospitalId", "code");

ALTER TABLE "Payment"
  ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'CAPTURED',
  ADD COLUMN IF NOT EXISTS "razorpayOrderId" TEXT,
  ADD COLUMN IF NOT EXISTS "razorpayPaymentId" TEXT,
  ADD COLUMN IF NOT EXISTS "razorpaySignature" TEXT,
  ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT,
  ADD COLUMN IF NOT EXISTS "verifiedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "gatewayPayload" JSONB;

CREATE UNIQUE INDEX IF NOT EXISTS "Payment_razorpayOrderId_key" ON "Payment"("razorpayOrderId");
CREATE UNIQUE INDEX IF NOT EXISTS "Payment_razorpayPaymentId_key" ON "Payment"("razorpayPaymentId");
CREATE UNIQUE INDEX IF NOT EXISTS "Payment_idempotencyKey_key" ON "Payment"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "Payment_invoiceId_idx" ON "Payment"("invoiceId");

CREATE TABLE IF NOT EXISTS "EmailNotificationLog" (
  "id" TEXT NOT NULL,
  "userId" TEXT,
  "recipientEmail" TEXT NOT NULL,
  "templateKey" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "resourceType" TEXT,
  "resourceId" TEXT,
  "provider" TEXT NOT NULL DEFAULT 'BREVO',
  "providerMessageId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "errorMessage" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EmailNotificationLog_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EmailNotificationLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "EmailNotificationLog_recipientEmail_createdAt_idx" ON "EmailNotificationLog"("recipientEmail", "createdAt");
CREATE INDEX IF NOT EXISTS "EmailNotificationLog_status_idx" ON "EmailNotificationLog"("status");
