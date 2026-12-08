CREATE TYPE "public"."workspace_request_status" AS ENUM('open', 'answered', 'accepted', 'withdrawn');--> statement-breakpoint
CREATE TYPE "public"."workspace_stage_status" AS ENUM('pending', 'in_progress', 'submitted', 'approved', 'superseded');--> statement-breakpoint
CREATE TYPE "public"."workspace_submission_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."ledger_account" AS ENUM('client_funds_held', 'platform_commission', 'provider_payable', 'provider_paid', 'gateway_fees', 'refunds');--> statement-breakpoint
CREATE TYPE "public"."payment_tx_kind" AS ENUM('charge', 'refund', 'payout', 'settlement');--> statement-breakpoint
CREATE TYPE "public"."payment_tx_status" AS ENUM('initiated', 'confirmed', 'failed');--> statement-breakpoint
CREATE TABLE "workspace_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"action" text NOT NULL,
	"side" text NOT NULL,
	"actor_id" uuid,
	"stage_id" uuid,
	"ref_id" uuid,
	"note" text,
	"ip" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspace_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"uploaded_by" uuid NOT NULL,
	"side" text NOT NULL,
	"file_name" text NOT NULL,
	"storage_key" text NOT NULL,
	"mime" text NOT NULL,
	"size" integer NOT NULL,
	"stage_id" uuid,
	"message_id" uuid,
	"submission_id" uuid,
	"request_item_id" uuid,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspace_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"stage_id" uuid,
	"kind" text NOT NULL,
	"body" text NOT NULL,
	"created_by" uuid NOT NULL,
	"status" "workspace_request_status" DEFAULT 'open' NOT NULL,
	"response" text,
	"responded_at" timestamp with time zone,
	"responded_by" uuid,
	"rejections" integer DEFAULT 0 NOT NULL,
	"closed_at" timestamp with time zone,
	"closed_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspace_stages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"title" text NOT NULL,
	"percent" integer NOT NULL,
	"amount" bigint NOT NULL,
	"source_version" integer NOT NULL,
	"status" "workspace_stage_status" DEFAULT 'pending' NOT NULL,
	"started_at" timestamp with time zone,
	"started_by" uuid,
	"submitted_at" timestamp with time zone,
	"submitted_by" uuid,
	"approved_at" timestamp with time zone,
	"approved_by" uuid,
	"superseded_at" timestamp with time zone,
	"superseded_by_version" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspace_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"stage_id" uuid,
	"kind" text DEFAULT 'stage' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"submitted_by" uuid NOT NULL,
	"status" "workspace_submission_status" DEFAULT 'pending' NOT NULL,
	"decided_at" timestamp with time zone,
	"decided_by" uuid,
	"decision_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspaces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"agreement_id" uuid NOT NULL,
	"start_authorized_at" timestamp with time zone,
	"start_authorized_by" uuid,
	"started_at" timestamp with time zone,
	"started_by" uuid,
	"started_on_version" integer,
	"change_requests_used" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ledger_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transaction_id" uuid NOT NULL,
	"request_id" uuid,
	"agreement_id" uuid,
	"account" "ledger_account" NOT NULL,
	"debit" bigint DEFAULT 0 NOT NULL,
	"credit" bigint DEFAULT 0 NOT NULL,
	"currency" text DEFAULT 'IQD' NOT NULL,
	"reversal_of" uuid,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_side_ck" CHECK ("ledger_entries"."debit" >= 0 and "ledger_entries"."credit" >= 0 and ("ledger_entries"."debit" = 0) <> ("ledger_entries"."credit" = 0))
);
--> statement-breakpoint
CREATE TABLE "payment_schedule_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agreement_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"position" integer NOT NULL,
	"title" text NOT NULL,
	"percent" integer NOT NULL,
	"gross" bigint NOT NULL,
	"commission_bp" integer NOT NULL,
	"commission" bigint NOT NULL,
	"provider_net" bigint NOT NULL,
	"currency" text DEFAULT 'IQD' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_schedule_split_ck" CHECK ("payment_schedule_items"."gross" = "payment_schedule_items"."commission" + "payment_schedule_items"."provider_net" and "payment_schedule_items"."commission" >= 0 and "payment_schedule_items"."provider_net" >= 0)
);
--> statement-breakpoint
CREATE TABLE "payment_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "payment_tx_kind" NOT NULL,
	"status" "payment_tx_status" DEFAULT 'initiated' NOT NULL,
	"gateway" text NOT NULL,
	"gateway_ref" text NOT NULL,
	"sandbox" boolean DEFAULT true NOT NULL,
	"request_id" uuid,
	"agreement_id" uuid,
	"schedule_item_id" uuid,
	"amount" bigint NOT NULL,
	"gateway_fee" bigint DEFAULT 0 NOT NULL,
	"currency" text DEFAULT 'IQD' NOT NULL,
	"confirmed_at" timestamp with time zone,
	"payload_sha256" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_tx_amount_ck" CHECK ("payment_transactions"."amount" > 0 and "payment_transactions"."gateway_fee" >= 0)
);
--> statement-breakpoint
ALTER TABLE "proposal_messages" ADD COLUMN "stage_id" uuid;--> statement-breakpoint
ALTER TABLE "workspace_events" ADD CONSTRAINT "workspace_events_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_events" ADD CONSTRAINT "workspace_events_request_id_market_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."market_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_events" ADD CONSTRAINT "workspace_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_files" ADD CONSTRAINT "workspace_files_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_files" ADD CONSTRAINT "workspace_files_request_id_market_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."market_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_files" ADD CONSTRAINT "workspace_files_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_files" ADD CONSTRAINT "workspace_files_stage_id_workspace_stages_id_fk" FOREIGN KEY ("stage_id") REFERENCES "public"."workspace_stages"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_files" ADD CONSTRAINT "workspace_files_submission_id_workspace_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."workspace_submissions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_files" ADD CONSTRAINT "workspace_files_request_item_id_workspace_requests_id_fk" FOREIGN KEY ("request_item_id") REFERENCES "public"."workspace_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_requests" ADD CONSTRAINT "workspace_requests_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_requests" ADD CONSTRAINT "workspace_requests_stage_id_workspace_stages_id_fk" FOREIGN KEY ("stage_id") REFERENCES "public"."workspace_stages"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_requests" ADD CONSTRAINT "workspace_requests_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_requests" ADD CONSTRAINT "workspace_requests_responded_by_users_id_fk" FOREIGN KEY ("responded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_requests" ADD CONSTRAINT "workspace_requests_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_stages" ADD CONSTRAINT "workspace_stages_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_stages" ADD CONSTRAINT "workspace_stages_request_id_market_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."market_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_stages" ADD CONSTRAINT "workspace_stages_started_by_users_id_fk" FOREIGN KEY ("started_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_stages" ADD CONSTRAINT "workspace_stages_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_stages" ADD CONSTRAINT "workspace_stages_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_submissions" ADD CONSTRAINT "workspace_submissions_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_submissions" ADD CONSTRAINT "workspace_submissions_stage_id_workspace_stages_id_fk" FOREIGN KEY ("stage_id") REFERENCES "public"."workspace_stages"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_submissions" ADD CONSTRAINT "workspace_submissions_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_submissions" ADD CONSTRAINT "workspace_submissions_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_request_id_market_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."market_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_agreement_id_agreements_id_fk" FOREIGN KEY ("agreement_id") REFERENCES "public"."agreements"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_start_authorized_by_users_id_fk" FOREIGN KEY ("start_authorized_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_started_by_users_id_fk" FOREIGN KEY ("started_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_transaction_id_payment_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."payment_transactions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_request_id_market_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."market_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_agreement_id_agreements_id_fk" FOREIGN KEY ("agreement_id") REFERENCES "public"."agreements"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_schedule_items" ADD CONSTRAINT "payment_schedule_items_agreement_id_agreements_id_fk" FOREIGN KEY ("agreement_id") REFERENCES "public"."agreements"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_schedule_items" ADD CONSTRAINT "payment_schedule_items_request_id_market_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."market_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_request_id_market_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."market_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_agreement_id_agreements_id_fk" FOREIGN KEY ("agreement_id") REFERENCES "public"."agreements"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_schedule_item_id_payment_schedule_items_id_fk" FOREIGN KEY ("schedule_item_id") REFERENCES "public"."payment_schedule_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "workspace_events_ws_idx" ON "workspace_events" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "workspace_files_ws_idx" ON "workspace_files" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "workspace_files_stage_idx" ON "workspace_files" USING btree ("stage_id");--> statement-breakpoint
CREATE INDEX "workspace_requests_ws_idx" ON "workspace_requests" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "workspace_stages_ws_idx" ON "workspace_stages" USING btree ("workspace_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "workspace_stages_active_uq" ON "workspace_stages" USING btree ("workspace_id","position") WHERE status <> 'superseded';--> statement-breakpoint
CREATE INDEX "workspace_submissions_ws_idx" ON "workspace_submissions" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "workspace_submissions_stage_idx" ON "workspace_submissions" USING btree ("stage_id");--> statement-breakpoint
CREATE UNIQUE INDEX "workspaces_request_uq" ON "workspaces" USING btree ("request_id");--> statement-breakpoint
CREATE UNIQUE INDEX "workspaces_agreement_uq" ON "workspaces" USING btree ("agreement_id");--> statement-breakpoint
CREATE INDEX "ledger_tx_idx" ON "ledger_entries" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "ledger_request_idx" ON "ledger_entries" USING btree ("request_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_schedule_uq" ON "payment_schedule_items" USING btree ("agreement_id","version","position");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_tx_gateway_ref_uq" ON "payment_transactions" USING btree ("gateway","gateway_ref");--> statement-breakpoint
CREATE INDEX "payment_tx_request_idx" ON "payment_transactions" USING btree ("request_id");--> statement-breakpoint
-- حماية السجلات المالية وسجل مساحة العمل: إضافة فقط (لا تعديل ولا حذف مباشر)
CREATE FUNCTION "ies_append_only"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'append-only table %: % is not allowed', TG_TABLE_NAME, TG_OP USING ERRCODE = 'P0001';
END;
$$;--> statement-breakpoint
CREATE TRIGGER "ledger_entries_append_only" BEFORE UPDATE OR DELETE ON "ledger_entries" FOR EACH ROW EXECUTE FUNCTION "ies_append_only"();--> statement-breakpoint
CREATE TRIGGER "payment_schedule_append_only" BEFORE UPDATE OR DELETE ON "payment_schedule_items" FOR EACH ROW EXECUTE FUNCTION "ies_append_only"();--> statement-breakpoint
CREATE TRIGGER "workspace_events_append_only" BEFORE UPDATE OR DELETE ON "workspace_events" FOR EACH ROW EXECUTE FUNCTION "ies_append_only"();--> statement-breakpoint
CREATE TRIGGER "payment_tx_no_delete" BEFORE DELETE ON "payment_transactions" FOR EACH ROW EXECUTE FUNCTION "ies_append_only"();--> statement-breakpoint
-- لا قيد في الدفتر إلا لعملية مؤكدة من مزوّد الدفع
CREATE FUNCTION "ies_ledger_requires_confirmed"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "payment_transactions" WHERE "id" = NEW."transaction_id" AND "status" = 'confirmed') THEN
    RAISE EXCEPTION 'ledger entry requires a confirmed payment transaction' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "ledger_entries_confirmed_only" BEFORE INSERT ON "ledger_entries" FOR EACH ROW EXECUTE FUNCTION "ies_ledger_requires_confirmed"();--> statement-breakpoint
-- العملية المؤكدة أو الفاشلة نهائية، وبيانات العملية الأساسية لا تتغير
CREATE FUNCTION "ies_payment_tx_guard"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."status" <> 'initiated' THEN
    RAISE EXCEPTION 'payment transaction % is final', OLD."id" USING ERRCODE = 'P0001';
  END IF;
  IF NEW."kind" <> OLD."kind" OR NEW."gateway" <> OLD."gateway" OR NEW."gateway_ref" <> OLD."gateway_ref" OR NEW."amount" <> OLD."amount" OR NEW."sandbox" <> OLD."sandbox" THEN
    RAISE EXCEPTION 'payment transaction core fields are immutable' USING ERRCODE = 'P0001';
  END IF;
  IF NEW."status" = 'confirmed' AND (NEW."confirmed_at" IS NULL OR NEW."payload_sha256" IS NULL) THEN
    RAISE EXCEPTION 'confirmation requires provider payload and time' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "payment_tx_guard" BEFORE UPDATE ON "payment_transactions" FOR EACH ROW EXECUTE FUNCTION "ies_payment_tx_guard"();
--> statement-breakpoint
CREATE FUNCTION "ies_payment_tx_insert_guard"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."status" = 'confirmed' AND (NEW."confirmed_at" IS NULL OR NEW."payload_sha256" IS NULL) THEN
    RAISE EXCEPTION 'confirmation requires provider payload and time' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "payment_tx_insert_guard" BEFORE INSERT ON "payment_transactions" FOR EACH ROW EXECUTE FUNCTION "ies_payment_tx_insert_guard"();
