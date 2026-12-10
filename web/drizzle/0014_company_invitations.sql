CREATE TYPE "public"."company_invitation_status" AS ENUM('pending', 'accepted', 'declined', 'cancelled', 'expired');--> statement-breakpoint
CREATE TABLE "company_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"invitee_id" uuid NOT NULL,
	"role" "company_role" NOT NULL,
	"public_title" text,
	"is_public" boolean DEFAULT false NOT NULL,
	"invited_by" uuid NOT NULL,
	"status" "company_invitation_status" DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"responded_at" timestamp with time zone,
	"cancelled_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "company_invitations_role_ck" CHECK ("company_invitations"."role" <> 'owner')
);
--> statement-breakpoint
ALTER TABLE "company_invitations" ADD CONSTRAINT "company_invitations_company_id_company_profiles_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."company_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_invitations" ADD CONSTRAINT "company_invitations_invitee_id_users_id_fk" FOREIGN KEY ("invitee_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_invitations" ADD CONSTRAINT "company_invitations_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_invitations" ADD CONSTRAINT "company_invitations_cancelled_by_users_id_fk" FOREIGN KEY ("cancelled_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "company_invitations_invitee_idx" ON "company_invitations" USING btree ("invitee_id","status");--> statement-breakpoint
CREATE INDEX "company_invitations_company_idx" ON "company_invitations" USING btree ("company_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "company_invitations_pending_uq" ON "company_invitations" USING btree ("company_id","invitee_id") WHERE status = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX "company_members_one_owner_uq" ON "company_members" USING btree ("company_id") WHERE role = 'owner';--> statement-breakpoint
CREATE UNIQUE INDEX "company_members_one_active_uq" ON "company_members" USING btree ("user_id") WHERE active;--> statement-breakpoint
-- حماية عضويات الشركات في القاعدة (لا يُكتفى بفحص الواجهة أو الإجراءات):
-- 1) صف المالك: لا يتغير دوره ولا يُعطَّل ولا يُحذف، ولا يصبح غيره مالكاً (لا نقل ملكية تلقائي).
-- 2) تغيير الدور أو إنشاء عضوية غير المالك لا يتم إلا من الإجراء المخصص، الذي يضبط في المعاملة نفسها
--    المتغير المحلي ies.company_member_change. أي تحديث آخر (خلل في الكود أو إعادة إضافة) يُرفض.
-- 3) العضوية الجديدة (غير المالك) تتطلب دعوة مقبولة للشخص نفسه بالدور نفسه.
CREATE FUNCTION "ies_company_member_guard"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  authorized boolean := coalesce(current_setting('ies.company_member_change', true), '') <> '';
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'company membership: DELETE is not allowed (deactivate instead)' USING ERRCODE = 'P0001';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.role = 'owner' THEN
      IF NOT NEW.active OR NOT EXISTS (SELECT 1 FROM company_profiles c WHERE c.id = NEW.company_id AND c.owner_id = NEW.user_id) THEN
        RAISE EXCEPTION 'company membership: owner row must belong to the company owner' USING ERRCODE = 'P0001';
      END IF;
      RETURN NEW;
    END IF;
    IF NOT authorized OR NOT EXISTS (
      SELECT 1 FROM company_invitations i
      WHERE i.company_id = NEW.company_id AND i.invitee_id = NEW.user_id AND i.role = NEW.role AND i.status = 'accepted'
    ) THEN
      RAISE EXCEPTION 'company membership: members join only by accepting an invitation' USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
  END IF;
  -- UPDATE
  IF NEW.company_id <> OLD.company_id OR NEW.user_id <> OLD.user_id THEN
    RAISE EXCEPTION 'company membership: company and user are immutable' USING ERRCODE = 'P0001';
  END IF;
  IF OLD.role = 'owner' AND (NEW.role <> 'owner' OR NOT NEW.active) THEN
    RAISE EXCEPTION 'company membership: the owner role cannot be changed or deactivated' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.role = 'owner' AND OLD.role <> 'owner' THEN
    RAISE EXCEPTION 'company membership: ownership cannot be transferred' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.role <> OLD.role AND NOT authorized THEN
    RAISE EXCEPTION 'company membership: role changes only through the dedicated action' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER "company_members_guard" BEFORE INSERT OR UPDATE OR DELETE ON "company_members" FOR EACH ROW EXECUTE FUNCTION "ies_company_member_guard"();--> statement-breakpoint
-- مالك الشركة ثابت: لا يتغير owner_id بأي مسار
CREATE FUNCTION "ies_company_owner_guard"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.owner_id <> OLD.owner_id THEN
    RAISE EXCEPTION 'company owner is immutable' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER "company_profiles_owner_guard" BEFORE UPDATE ON "company_profiles" FOR EACH ROW EXECUTE FUNCTION "ies_company_owner_guard"();--> statement-breakpoint
-- الدعوات: سجل لا يُحذف. تُنشأ «معلّقة» فقط، وبياناتها ثابتة، والحالة تنتقل مرة واحدة من «معلّقة».
-- القبول يتطلب دعوة غير منتهية ويتم من الإجراء المخصص فقط.
CREATE FUNCTION "ies_company_invitation_guard"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'company invitations: DELETE is not allowed' USING ERRCODE = 'P0001';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'pending' OR NEW.responded_at IS NOT NULL THEN
      RAISE EXCEPTION 'company invitations: new invitations must be pending' USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.company_id <> OLD.company_id OR NEW.invitee_id <> OLD.invitee_id OR NEW.role <> OLD.role OR NEW.invited_by <> OLD.invited_by
     OR NEW.expires_at <> OLD.expires_at OR NEW.created_at <> OLD.created_at
     OR NEW.public_title IS DISTINCT FROM OLD.public_title OR NEW.is_public <> OLD.is_public THEN
    RAISE EXCEPTION 'company invitations: invitation details are immutable' USING ERRCODE = 'P0001';
  END IF;
  IF OLD.status <> 'pending' THEN
    RAISE EXCEPTION 'company invitations: invitation already answered' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.status = 'expired' AND OLD.expires_at > now() THEN
    RAISE EXCEPTION 'company invitations: invitation has not expired yet' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.status = 'accepted' THEN
    IF OLD.expires_at <= now() THEN
      RAISE EXCEPTION 'company invitations: invitation expired' USING ERRCODE = 'P0001';
    END IF;
    IF coalesce(current_setting('ies.company_member_change', true), '') = '' THEN
      RAISE EXCEPTION 'company invitations: accept only through the dedicated action' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER "company_invitations_guard" BEFORE INSERT OR UPDATE OR DELETE ON "company_invitations" FOR EACH ROW EXECUTE FUNCTION "ies_company_invitation_guard"();
