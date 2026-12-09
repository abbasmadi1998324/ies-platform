CREATE TYPE "public"."dispute_status" AS ENUM('open', 'under_review', 'resolved', 'withdrawn');--> statement-breakpoint
CREATE TABLE "dispute_access_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"dispute_id" uuid NOT NULL,
	"admin_id" uuid NOT NULL,
	"action" text NOT NULL,
	"reason" text NOT NULL,
	"ref_id" uuid,
	"ip" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dispute_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"dispute_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"side" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "disputes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" serial NOT NULL,
	"request_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"category" text NOT NULL,
	"opened_by" uuid NOT NULL,
	"opened_side" text NOT NULL,
	"description" text NOT NULL,
	"desired_outcome" text DEFAULT '' NOT NULL,
	"status" "dispute_status" DEFAULT 'open' NOT NULL,
	"previous_request_status" text,
	"resolution" text,
	"resolution_note" text,
	"resolved_by" uuid,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "disputes_number_unique" UNIQUE("number")
);
--> statement-breakpoint
CREATE TABLE "market_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"rater_side" text NOT NULL,
	"rater_id" uuid NOT NULL,
	"ratee_type" text NOT NULL,
	"ratee_id" uuid NOT NULL,
	"rating" integer NOT NULL,
	"comment" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "market_reviews_rating_ck" CHECK ("market_reviews"."rating" between 1 and 5)
);
--> statement-breakpoint
ALTER TABLE "workspace_files" ADD COLUMN "dispute_id" uuid;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "completed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "completed_by" uuid;--> statement-breakpoint
ALTER TABLE "dispute_access_log" ADD CONSTRAINT "dispute_access_log_dispute_id_disputes_id_fk" FOREIGN KEY ("dispute_id") REFERENCES "public"."disputes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispute_access_log" ADD CONSTRAINT "dispute_access_log_admin_id_users_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispute_messages" ADD CONSTRAINT "dispute_messages_dispute_id_disputes_id_fk" FOREIGN KEY ("dispute_id") REFERENCES "public"."disputes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispute_messages" ADD CONSTRAINT "dispute_messages_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_request_id_market_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."market_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_opened_by_users_id_fk" FOREIGN KEY ("opened_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "market_reviews" ADD CONSTRAINT "market_reviews_request_id_market_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."market_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "market_reviews" ADD CONSTRAINT "market_reviews_rater_id_users_id_fk" FOREIGN KEY ("rater_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "dispute_access_idx" ON "dispute_access_log" USING btree ("dispute_id","created_at");--> statement-breakpoint
CREATE INDEX "dispute_access_admin_idx" ON "dispute_access_log" USING btree ("admin_id","created_at");--> statement-breakpoint
CREATE INDEX "dispute_messages_idx" ON "dispute_messages" USING btree ("dispute_id","created_at");--> statement-breakpoint
CREATE INDEX "disputes_request_idx" ON "disputes" USING btree ("request_id");--> statement-breakpoint
CREATE INDEX "disputes_status_idx" ON "disputes" USING btree ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "disputes_active_uq" ON "disputes" USING btree ("request_id") WHERE kind = 'dispute' and status in ('open','under_review');--> statement-breakpoint
CREATE UNIQUE INDEX "market_reviews_side_uq" ON "market_reviews" USING btree ("request_id","rater_side");--> statement-breakpoint
CREATE INDEX "market_reviews_ratee_idx" ON "market_reviews" USING btree ("ratee_type","ratee_id","created_at");--> statement-breakpoint
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_completed_by_users_id_fk" FOREIGN KEY ("completed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- إفادات النزاع وسجل اطلاع الإدارة والتقييمات: إضافة فقط
CREATE TRIGGER "dispute_messages_append_only" BEFORE UPDATE OR DELETE ON "dispute_messages" FOR EACH ROW EXECUTE FUNCTION "ies_append_only"();--> statement-breakpoint
CREATE TRIGGER "dispute_access_log_append_only" BEFORE UPDATE OR DELETE ON "dispute_access_log" FOR EACH ROW EXECUTE FUNCTION "ies_append_only"();--> statement-breakpoint
CREATE TRIGGER "market_reviews_append_only" BEFORE UPDATE OR DELETE ON "market_reviews" FOR EACH ROW EXECUTE FUNCTION "ies_append_only"();--> statement-breakpoint
-- لا حذف لسجلات مساحة العمل والنزاعات (أدلة)
CREATE FUNCTION "ies_no_delete"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'evidence table %: DELETE is not allowed', TG_TABLE_NAME USING ERRCODE = 'P0001';
END;
$$;--> statement-breakpoint
CREATE TRIGGER "disputes_no_delete" BEFORE DELETE ON "disputes" FOR EACH ROW EXECUTE FUNCTION "ies_no_delete"();--> statement-breakpoint
CREATE TRIGGER "workspace_files_no_delete" BEFORE DELETE ON "workspace_files" FOR EACH ROW EXECUTE FUNCTION "ies_no_delete"();--> statement-breakpoint
CREATE TRIGGER "workspace_submissions_no_delete" BEFORE DELETE ON "workspace_submissions" FOR EACH ROW EXECUTE FUNCTION "ies_no_delete"();--> statement-breakpoint
CREATE TRIGGER "workspace_requests_no_delete" BEFORE DELETE ON "workspace_requests" FOR EACH ROW EXECUTE FUNCTION "ies_no_delete"();--> statement-breakpoint
CREATE TRIGGER "workspace_stages_no_delete" BEFORE DELETE ON "workspace_stages" FOR EACH ROW EXECUTE FUNCTION "ies_no_delete"();--> statement-breakpoint
-- ملفات مساحة العمل: بيانات الملف الأساسية لا تتغير، ولا يُخفى ملف بعد وجود نزاع أو شكوى على الطلب
CREATE FUNCTION "ies_workspace_file_guard"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."storage_key" <> OLD."storage_key" OR NEW."file_name" <> OLD."file_name" OR NEW."size" <> OLD."size" OR NEW."uploaded_by" <> OLD."uploaded_by" OR NEW."workspace_id" <> OLD."workspace_id" OR NEW."mime" <> OLD."mime" THEN
    RAISE EXCEPTION 'workspace file core fields are immutable' USING ERRCODE = 'P0001';
  END IF;
  IF OLD."dispute_id" IS NOT NULL AND NEW."dispute_id" IS DISTINCT FROM OLD."dispute_id" THEN
    RAISE EXCEPTION 'dispute evidence link is immutable' USING ERRCODE = 'P0001';
  END IF;
  IF NEW."archived_at" IS NOT NULL AND OLD."archived_at" IS NULL AND EXISTS (SELECT 1 FROM "disputes" WHERE "request_id" = OLD."request_id") THEN
    RAISE EXCEPTION 'files are frozen while the request has a dispute or complaint' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "workspace_files_guard" BEFORE UPDATE ON "workspace_files" FOR EACH ROW EXECUTE FUNCTION "ies_workspace_file_guard"();--> statement-breakpoint
-- رسائل الطرفين: لا تعديل، ولا حذف بعد فتح مساحة العمل
CREATE FUNCTION "ies_message_guard"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'messages are immutable' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM "workspaces" WHERE "request_id" = OLD."request_id") THEN
    RAISE EXCEPTION 'workspace messages cannot be deleted' USING ERRCODE = 'P0001';
  END IF;
  RETURN OLD;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "proposal_messages_guard" BEFORE UPDATE OR DELETE ON "proposal_messages" FOR EACH ROW EXECUTE FUNCTION "ies_message_guard"();
