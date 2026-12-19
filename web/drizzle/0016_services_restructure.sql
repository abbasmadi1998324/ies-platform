-- إعادة ترتيب الخدمات (ديسمبر 2026): ثلاثة أقسام رئيسية بقوائم مباشرة بلا تفرعات.
--   طلب تصميم · مراجعة التصميم · الاستشارات الهندسية
-- حصر الكميات والعقود صارت أدوات تعملها المنصة تلقائياً (خارج سوق الخدمات).
-- لا حذف: الأقسام والخدمات القديمة تُعطَّل فقط (is_active = false) حتى تبقى الطلبات السابقة سليمة.
-- مقدمو الخدمة المرتبطون بالخدمات القديمة يُنسخ ارتباطهم إلى الخدمة الجديدة المقابلة. آمن عند التكرار.

-- 1) قسم «طلب تصميم» الجديد
INSERT INTO "service_categories" ("slug","name","description","icon","sort")
VALUES ('design','طلب تصميم','تصميم الخارطة والواجهة والتصميم الداخلي والإنشائي والكهربائي والصحي، أو سيت كامل للمشروع.','PencilRuler',1)
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
UPDATE "service_categories" SET "name"='طلب تصميم', "sort"=1, "is_active"=true, "updated_at"=now() WHERE "slug"='design';
--> statement-breakpoint
UPDATE "service_categories" SET "name"='مراجعة التصميم', "description"='مراجعة مستقلة للتصميم المعماري أو الإنشائي أو الكهربائي أو الصحي بتقرير ملاحظات منظم.', "icon"='FileSearch', "sort"=2, "is_active"=true, "updated_at"=now() WHERE "slug"='plan-review';
--> statement-breakpoint
UPDATE "service_categories" SET "name"='الاستشارات الهندسية', "description"='استشارة تنفيذ أو استشارة معمارية أو إنشائية أو كهربائية أو صحية: كتابية أو عن بُعد أو بزيارة ميدانية.', "icon"='MessagesSquare', "sort"=3, "is_active"=true, "updated_at"=now() WHERE "slug"='consulting';
--> statement-breakpoint
UPDATE "service_categories" SET "is_active"=false, "updated_at"=now() WHERE "slug" NOT IN ('design','plan-review','consulting');
--> statement-breakpoint

-- 2) خدمات «طلب تصميم»: خدمتان موجودتان تُنقلان (تحتفظان بمقدميهما) وخمس خدمات جديدة
UPDATE "services" SET "category_id"=(SELECT "id" FROM "service_categories" WHERE "slug"='design'), "name"='تصميم الخارطة المعمارية', "description"='توزيع الفضاءات والمخطط المعماري للطوابق حسب الأرض ومتطلباتك.', "group_name"=NULL, "sort"=1, "is_active"=true, "updated_at"=now() WHERE "slug"='arch-2d-plans';
--> statement-breakpoint
UPDATE "services" SET "category_id"=(SELECT "id" FROM "service_categories" WHERE "slug"='design'), "name"='تصميم الواجهة', "description"='تصميم الواجهة الأمامية والواجهات الأخرى مع المواد والألوان.', "group_name"=NULL, "sort"=2, "is_active"=true, "updated_at"=now() WHERE "slug"='facade-design';
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","description","form_key","delivery_modes","provider_types","requires_verification","notice","sort")
SELECT c."id", v.slug, v.name, v.description, v.form_key, ARRAY['remote']::text[], ARRAY['engineer','company']::text[], v.verify, v.notice, v.sort
FROM "service_categories" c,
(VALUES
  ('design-full-set','تصميم سيت كامل','حزمة واحدة للمشروع: الخارطة المعمارية والواجهة والمخططات الإنشائية والكهربائية والصحية.','architectural',false,NULL::text,3),
  ('design-interior','التصميم الداخلي','تصميم داخلي للمكان كاملاً: توزيع الأثاث والمواد والإضاءة والرندرات.','interior',false,NULL::text,4),
  ('design-structural','التصميم الإنشائي','تصميم الأسس والأعمدة والجسور والسقوف وإعداد المخططات الإنشائية التنفيذية.','structural',true,'تخضع هذه الخدمة لاشتراطات الكفاءة المهنية والكود المعتمد، ولا يقدمها إلا مهندس أو شركة تحققت المنصة من أهليتهم.',5),
  ('design-electrical','التصميم الكهربائي','مخططات الإنارة والمفاتيح والبرايز وتوزيع الأحمال واللوحات الكهربائية.','electrical',false,NULL::text,6),
  ('design-plumbing','التصميم الصحي','مخططات تغذية المياه والصرف الصحي والخزانات والمضخات.','plumbing',false,NULL::text,7)
) AS v(slug,name,description,form_key,verify,notice,sort)
WHERE c."slug"='design'
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint

-- 3) «مراجعة التصميم»: أربع خدمات مباشرة
UPDATE "services" SET "name"='مراجعة التصميم المعماري', "group_name"=NULL, "sort"=1, "is_active"=true, "updated_at"=now() WHERE "slug"='review-architectural';
--> statement-breakpoint
UPDATE "services" SET "name"='مراجعة التصميم الإنشائي', "group_name"=NULL, "sort"=2, "is_active"=true, "updated_at"=now() WHERE "slug"='review-structural';
--> statement-breakpoint
UPDATE "services" SET "name"='مراجعة التصميم الكهربائي', "group_name"=NULL, "sort"=3, "is_active"=true, "updated_at"=now() WHERE "slug"='review-electrical';
--> statement-breakpoint
UPDATE "services" SET "name"='مراجعة التصميم الصحي', "group_name"=NULL, "sort"=4, "is_active"=true, "updated_at"=now() WHERE "slug"='review-plumbing';
--> statement-breakpoint

-- 4) «الاستشارات الهندسية»: خمس خدمات مباشرة
UPDATE "services" SET "name"='استشارة تنفيذ', "description"='مشاكل الموقع والتنفيذ: التشققات والرطوبة والمواد والعزل والتشطيبات ومعالجة العيوب.', "sort"=1, "is_active"=true, "updated_at"=now() WHERE "slug"='consult-execution-problems';
--> statement-breakpoint
UPDATE "services" SET "name"='استشارة معمارية', "sort"=2, "is_active"=true, "updated_at"=now() WHERE "slug"='consult-architectural';
--> statement-breakpoint
UPDATE "services" SET "name"='استشارة إنشائية', "sort"=3, "is_active"=true, "updated_at"=now() WHERE "slug"='consult-structural';
--> statement-breakpoint
UPDATE "services" SET "name"='استشارة كهربائية', "sort"=4, "is_active"=true, "updated_at"=now() WHERE "slug"='consult-electrical';
--> statement-breakpoint
UPDATE "services" SET "name"='استشارة صحية', "sort"=5, "is_active"=true, "updated_at"=now() WHERE "slug"='consult-plumbing';
--> statement-breakpoint

-- 5) نسخ ارتباط مقدمي الخدمة من الخدمات القديمة إلى الجديدة المقابلة (قبل تعطيلها)
CREATE TEMP TABLE "_svc_map" ("old_slug" text, "new_slug" text);
--> statement-breakpoint
INSERT INTO "_svc_map"
SELECT s."slug", 'design-full-set' FROM "services" s JOIN "service_categories" c ON c."id"=s."category_id" WHERE c."slug"='architectural-design'
UNION ALL SELECT s."slug", 'design-interior' FROM "services" s JOIN "service_categories" c ON c."id"=s."category_id" WHERE c."slug"='interior-design'
UNION ALL SELECT s."slug", 'design-structural' FROM "services" s JOIN "service_categories" c ON c."id"=s."category_id" WHERE c."slug"='structural-design' AND s."slug"<>'structural-review'
UNION ALL SELECT s."slug", 'design-electrical' FROM "services" s JOIN "service_categories" c ON c."id"=s."category_id" WHERE c."slug"='mep-design' AND s."group_name"='الكهرباء'
UNION ALL SELECT s."slug", 'design-plumbing' FROM "services" s JOIN "service_categories" c ON c."id"=s."category_id" WHERE c."slug"='mep-design' AND s."group_name"='الصحيات'
UNION ALL SELECT 'structural-review', 'review-structural'
UNION ALL SELECT x, 'consult-execution-problems' FROM unnest(ARRAY['consult-cracks','consult-dampness','consult-materials','consult-insulation','consult-finishes','consult-defects','consult-before-buying','consult-before-building','consult-civil','consult-mechanical','execution-consulting','site-consulting']) AS x;
--> statement-breakpoint
INSERT INTO "engineer_services" ("engineer_id","service_id","price_from")
SELECT DISTINCT ON (es."engineer_id", n."id") es."engineer_id", n."id", es."price_from"
FROM "engineer_services" es
JOIN "services" o ON o."id"=es."service_id"
JOIN "_svc_map" m ON m."old_slug"=o."slug"
JOIN "services" n ON n."slug"=m."new_slug"
WHERE o."id"<>n."id"
ORDER BY es."engineer_id", n."id", es."price_from" NULLS LAST
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "company_services" ("company_id","service_id","price_from")
SELECT DISTINCT ON (cs."company_id", n."id") cs."company_id", n."id", cs."price_from"
FROM "company_services" cs
JOIN "services" o ON o."id"=cs."service_id"
JOIN "_svc_map" m ON m."old_slug"=o."slug"
JOIN "services" n ON n."slug"=m."new_slug"
WHERE o."id"<>n."id"
ORDER BY cs."company_id", n."id", cs."price_from" NULLS LAST
ON CONFLICT DO NOTHING;
--> statement-breakpoint
DROP TABLE "_svc_map";
--> statement-breakpoint

-- 6) تعطيل كل خدمة خارج القائمة الجديدة
UPDATE "services" SET "is_active"=false, "updated_at"=now()
WHERE "slug" NOT IN (
  'arch-2d-plans','facade-design','design-full-set','design-interior','design-structural','design-electrical','design-plumbing',
  'review-architectural','review-structural','review-electrical','review-plumbing',
  'consult-execution-problems','consult-architectural','consult-structural','consult-electrical','consult-plumbing'
);
--> statement-breakpoint

-- 7) نماذج الطلب: حذف الأسئلة المتفرعة التي صارت تحددها الخدمة نفسها
UPDATE "request_forms" SET "fields"=(
  SELECT COALESCE(jsonb_agg(f ORDER BY i), '[]'::jsonb) FROM jsonb_array_elements("fields"::jsonb) WITH ORDINALITY AS t(f, i) WHERE f->>'name' <> 'spaces'
), "intro"='التصميم الداخلي يشمل المكان كاملاً. اذكر في الوصف أي ملاحظات خاصة.', "updated_at"=now() WHERE "key"='interior';
--> statement-breakpoint
UPDATE "request_forms" SET "fields"=(
  SELECT COALESCE(jsonb_agg(f ORDER BY i), '[]'::jsonb) FROM jsonb_array_elements("fields"::jsonb) WITH ORDINALITY AS t(f, i) WHERE f->>'name' <> 'disciplines'
), "title"='طلب مراجعة تصميم', "updated_at"=now() WHERE "key"='review';
--> statement-breakpoint
UPDATE "request_forms" SET "fields"=(
  SELECT COALESCE(jsonb_agg(f ORDER BY i), '[]'::jsonb) FROM jsonb_array_elements("fields"::jsonb) WITH ORDINALITY AS t(f, i) WHERE f->>'name' <> 'specialty'
), "updated_at"=now() WHERE "key"='consulting';
--> statement-breakpoint
INSERT INTO "request_forms" ("key","title","intro","fields","files_hint")
SELECT v.key, v.title, '', (
  SELECT COALESCE(jsonb_agg(f ORDER BY i), '[]'::jsonb) FROM jsonb_array_elements(m."fields"::jsonb) WITH ORDINALITY AS t(f, i) WHERE f->>'name' <> 'systems'
), m."files_hint"
FROM "request_forms" m, (VALUES ('electrical','طلب تصميم كهربائي'), ('plumbing','طلب تصميم صحي')) AS v(key, title)
WHERE m."key"='mep'
ON CONFLICT ("key") DO NOTHING;
