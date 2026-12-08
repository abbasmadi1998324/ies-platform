ALTER TABLE "otp_codes" ADD COLUMN "purpose" text DEFAULT 'login' NOT NULL;--> statement-breakpoint
ALTER TABLE "otp_codes" ADD COLUMN "provider" text;--> statement-breakpoint
ALTER TABLE "otp_codes" ADD COLUMN "ip" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "phone_verified_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "otp_phone_purpose_idx" ON "otp_codes" USING btree ("phone","purpose","created_at");