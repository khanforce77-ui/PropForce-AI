-- WhatsApp one-time codes: phone verification, sign-in by WhatsApp code, WhatsApp two-factor.
ALTER TABLE "user" ADD COLUMN "phone" TEXT;
ALTER TABLE "user" ADD COLUMN "phone_verified_at" TIMESTAMPTZ(3);
CREATE UNIQUE INDEX "user_phone_key" ON "user"("phone");

ALTER TYPE "MfaFactorType" ADD VALUE 'whatsapp';

CREATE TYPE "PhoneOtpPurpose" AS ENUM ('phone_verify', 'login', 'mfa');

CREATE TABLE "phone_otp" (
    "id" UUID NOT NULL,
    "purpose" "PhoneOtpPurpose" NOT NULL,
    "phone" TEXT NOT NULL,
    "user_id" UUID,
    "code_hash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "consumed_at" TIMESTAMPTZ(3),
    "sent" BOOLEAN NOT NULL DEFAULT false,
    "ip" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "phone_otp_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "phone_otp_phone_created_at_idx" ON "phone_otp"("phone", "created_at");
CREATE INDEX "phone_otp_ip_created_at_idx" ON "phone_otp"("ip", "created_at");
CREATE INDEX "phone_otp_created_at_idx" ON "phone_otp"("created_at");

-- Platform table (not tenant-scoped), like user_token.
GRANT SELECT, INSERT, UPDATE, DELETE ON "phone_otp" TO propforce_app;
