CREATE TABLE "fx_rates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rate" double precision NOT NULL,
	"effective_on" date NOT NULL,
	"source" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fx_rates_rate_check" CHECK ("fx_rates"."rate" > 0)
);
--> statement-breakpoint
CREATE TABLE "price_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"material" text NOT NULL,
	"governorate" text NOT NULL,
	"amount" double precision NOT NULL,
	"currency" text DEFAULT 'IQD' NOT NULL,
	"reported_on" date NOT NULL,
	"source" text NOT NULL,
	"source_name" text,
	"invoice_key" text,
	"status" text DEFAULT 'active' NOT NULL,
	"reject_reason" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	CONSTRAINT "price_reports_amount_check" CHECK ("price_reports"."amount" > 0),
	CONSTRAINT "price_reports_currency_check" CHECK ("price_reports"."currency" IN ('IQD', 'USD')),
	CONSTRAINT "price_reports_source_check" CHECK ("price_reports"."source" IN ('supplier', 'platform', 'user')),
	CONSTRAINT "price_reports_status_check" CHECK ("price_reports"."status" IN ('active', 'rejected'))
);
--> statement-breakpoint
CREATE TABLE "tool_config_versions" (
	"version" integer PRIMARY KEY NOT NULL,
	"data" jsonb NOT NULL,
	"note" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tool_config_versions_version_check" CHECK ("tool_config_versions"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "tool_paid_grants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"granted_by" uuid NOT NULL,
	"note" text NOT NULL,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_by" uuid,
	"revoke_note" text
);
--> statement-breakpoint
CREATE TABLE "tool_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tool" text NOT NULL,
	"owner_id" uuid NOT NULL,
	"title" text,
	"input" jsonb NOT NULL,
	"result" jsonb NOT NULL,
	"config_version" integer NOT NULL,
	"config_snapshot" jsonb NOT NULL,
	"prices" jsonb,
	"accuracy" text NOT NULL,
	"engine_version" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tool_results_accuracy_check" CHECK ("tool_results"."accuracy" IN ('A', 'B', 'C'))
);
--> statement-breakpoint
ALTER TABLE "fx_rates" ADD CONSTRAINT "fx_rates_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_reports" ADD CONSTRAINT "price_reports_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_reports" ADD CONSTRAINT "price_reports_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tool_config_versions" ADD CONSTRAINT "tool_config_versions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tool_paid_grants" ADD CONSTRAINT "tool_paid_grants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tool_paid_grants" ADD CONSTRAINT "tool_paid_grants_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tool_paid_grants" ADD CONSTRAINT "tool_paid_grants_revoked_by_users_id_fk" FOREIGN KEY ("revoked_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tool_results" ADD CONSTRAINT "tool_results_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fx_rates_effective_idx" ON "fx_rates" USING btree ("effective_on");--> statement-breakpoint
CREATE INDEX "price_reports_lookup_idx" ON "price_reports" USING btree ("material","governorate","reported_on");--> statement-breakpoint
CREATE INDEX "tool_paid_grants_user_idx" ON "tool_paid_grants" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "tool_results_owner_idx" ON "tool_results" USING btree ("owner_id","created_at");--> statement-breakpoint
CREATE FUNCTION "ies_tools_append_only"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '%: rows are append-only (% is not allowed)', TG_TABLE_NAME, TG_OP USING ERRCODE = 'P0001';
END $$;--> statement-breakpoint
CREATE TRIGGER "tool_config_versions_append_only" BEFORE UPDATE OR DELETE ON "tool_config_versions" FOR EACH ROW EXECUTE FUNCTION "ies_tools_append_only"();--> statement-breakpoint
CREATE TRIGGER "fx_rates_append_only" BEFORE UPDATE OR DELETE ON "fx_rates" FOR EACH ROW EXECUTE FUNCTION "ies_tools_append_only"();--> statement-breakpoint
CREATE TRIGGER "tool_results_append_only" BEFORE UPDATE OR DELETE ON "tool_results" FOR EACH ROW EXECUTE FUNCTION "ies_tools_append_only"();--> statement-breakpoint
CREATE FUNCTION "ies_price_report_guard"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'price reports: DELETE is not allowed (reject instead)' USING ERRCODE = 'P0001';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'active' OR NEW.reviewed_by IS NOT NULL OR NEW.reviewed_at IS NOT NULL OR NEW.reject_reason IS NOT NULL THEN
      RAISE EXCEPTION 'price reports: new reports must be active' USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.material <> OLD.material OR NEW.governorate <> OLD.governorate OR NEW.amount <> OLD.amount OR NEW.currency <> OLD.currency
     OR NEW.reported_on <> OLD.reported_on OR NEW.source <> OLD.source OR NEW.source_name IS DISTINCT FROM OLD.source_name
     OR NEW.invoice_key IS DISTINCT FROM OLD.invoice_key OR NEW.created_by <> OLD.created_by OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'price reports: report details are immutable' USING ERRCODE = 'P0001';
  END IF;
  IF OLD.status <> 'active' OR NEW.status <> 'rejected' OR coalesce(btrim(NEW.reject_reason), '') = '' OR NEW.reviewed_by IS NULL OR NEW.reviewed_at IS NULL THEN
    RAISE EXCEPTION 'price reports: the only allowed change is a single rejection with a reason' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER "price_reports_guard" BEFORE INSERT OR UPDATE OR DELETE ON "price_reports" FOR EACH ROW EXECUTE FUNCTION "ies_price_report_guard"();--> statement-breakpoint
CREATE FUNCTION "ies_paid_grant_guard"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'paid grants: DELETE is not allowed (revoke instead)' USING ERRCODE = 'P0001';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.revoked_at IS NOT NULL OR NEW.revoked_by IS NOT NULL OR NEW.revoke_note IS NOT NULL OR coalesce(btrim(NEW.note), '') = '' THEN
      RAISE EXCEPTION 'paid grants: a new grant needs a note and cannot be revoked' USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.user_id <> OLD.user_id OR NEW.granted_by <> OLD.granted_by OR NEW.note <> OLD.note
     OR NEW.expires_at IS DISTINCT FROM OLD.expires_at OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'paid grants: grant details are immutable' USING ERRCODE = 'P0001';
  END IF;
  IF OLD.revoked_at IS NOT NULL OR NEW.revoked_at IS NULL OR NEW.revoked_by IS NULL OR coalesce(btrim(NEW.revoke_note), '') = '' THEN
    RAISE EXCEPTION 'paid grants: the only allowed change is a single revocation with a reason' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER "tool_paid_grants_guard" BEFORE INSERT OR UPDATE OR DELETE ON "tool_paid_grants" FOR EACH ROW EXECUTE FUNCTION "ies_paid_grant_guard"();
