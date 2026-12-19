CREATE TABLE IF NOT EXISTS "jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"owner_id" uuid NOT NULL,
	"company_id" uuid,
	"org_name" text NOT NULL,
	"title" text NOT NULL,
	"specialty_id" uuid,
	"governorate" text NOT NULL,
	"city" text,
	"work_mode" text DEFAULT 'onsite' NOT NULL,
	"job_type" text DEFAULT 'full_time' NOT NULL,
	"experience" text DEFAULT 'any' NOT NULL,
	"positions" integer DEFAULT 1 NOT NULL,
	"salary_min" integer,
	"salary_max" integer,
	"description" text NOT NULL,
	"requirements" text DEFAULT '' NOT NULL,
	"benefits" text DEFAULT '' NOT NULL,
	"apply_whatsapp" text,
	"apply_email" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"status_note" text,
	"published_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"views" integer DEFAULT 0 NOT NULL,
	"whatsapp_clicks" integer DEFAULT 0 NOT NULL,
	"email_clicks" integer DEFAULT 0 NOT NULL,
	"reports" integer DEFAULT 0 NOT NULL,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jobs_slug_unique" UNIQUE("slug"),
	CONSTRAINT "jobs_status_check" CHECK ("jobs"."status" IN ('pending', 'published', 'rejected', 'closed')),
	CONSTRAINT "jobs_job_type_check" CHECK ("jobs"."job_type" IN ('full_time', 'part_time', 'contract', 'internship')),
	CONSTRAINT "jobs_work_mode_check" CHECK ("jobs"."work_mode" IN ('onsite', 'remote', 'hybrid')),
	CONSTRAINT "jobs_experience_check" CHECK ("jobs"."experience" IN ('fresh', 'junior', 'mid', 'senior', 'any')),
	CONSTRAINT "jobs_positions_check" CHECK ("jobs"."positions" >= 1),
	CONSTRAINT "jobs_salary_check" CHECK ("jobs"."salary_min" IS NULL OR "jobs"."salary_max" IS NULL OR "jobs"."salary_min" <= "jobs"."salary_max"),
	CONSTRAINT "jobs_apply_check" CHECK ("jobs"."apply_whatsapp" IS NOT NULL OR "jobs"."apply_email" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "job_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"note" text,
	"ip" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_company_id_company_profiles_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."company_profiles"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_specialty_id_specialties_id_fk" FOREIGN KEY ("specialty_id") REFERENCES "public"."specialties"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "job_reports" ADD CONSTRAINT "job_reports_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "jobs_status_published_idx" ON "jobs" USING btree ("status","published_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "jobs_owner_idx" ON "jobs" USING btree ("owner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "jobs_governorate_idx" ON "jobs" USING btree ("governorate");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "job_reports_job_idx" ON "job_reports" USING btree ("job_id");
