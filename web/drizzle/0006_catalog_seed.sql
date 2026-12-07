-- بذرة كتالوج الخدمات والتخصصات وإعدادات المنصة (مولَّد من scripts/catalog-seed.mjs). آمن عند التكرار.
--> statement-breakpoint
INSERT INTO "specialties" ("slug","name","sort") VALUES ('architecture','هندسة معمارية',1) ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "specialties" ("slug","name","sort") VALUES ('structural','هندسة إنشائية',2) ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "specialties" ("slug","name","sort") VALUES ('civil','هندسة مدنية',3) ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "specialties" ("slug","name","sort") VALUES ('electrical','هندسة كهربائية',4) ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "specialties" ("slug","name","sort") VALUES ('mechanical','هندسة ميكانيكية',5) ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "specialties" ("slug","name","sort") VALUES ('plumbing','هندسة صحية',6) ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "specialties" ("slug","name","sort") VALUES ('interior','تصميم داخلي',7) ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "specialties" ("slug","name","sort") VALUES ('surveying','هندسة المساحة',8) ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "specialties" ("slug","name","sort") VALUES ('quantity-surveying','حصر الكميات والكلف',9) ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "specialties" ("slug","name","sort") VALUES ('roads','هندسة الطرق والجسور',10) ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "specialties" ("slug","name","sort") VALUES ('project-management','إدارة المشاريع',11) ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "specialties" ("slug","name","sort") VALUES ('contracting','مقاولات وتنفيذ',12) ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "service_categories" ("slug","name","description","icon","sort") VALUES ('architectural-design','التصميم المعماري','تصميم المخططات المعمارية والواجهات والمخططات التنفيذية للبيوت والفلل والمباني التجارية.','PencilRuler',1) ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'arch-2d-plans','تصميم الخرائط المعمارية 2D',NULL,'architectural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,1 FROM "service_categories" WHERE "slug"='architectural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'ground-floor-design','تصميم الدور الأرضي',NULL,'architectural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,2 FROM "service_categories" WHERE "slug"='architectural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'multi-storey-house','تصميم البيوت متعددة الطوابق',NULL,'architectural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,3 FROM "service_categories" WHERE "slug"='architectural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'space-replanning','إعادة توزيع المساحات',NULL,'architectural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,4 FROM "service_categories" WHERE "slug"='architectural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'plan-development','تطوير المخططات الموجودة',NULL,'architectural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,5 FROM "service_categories" WHERE "slug"='architectural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'facade-design','تصميم الواجهات المعمارية',NULL,'architectural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,6 FROM "service_categories" WHERE "slug"='architectural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'classic-design','التصميم الكلاسيكي',NULL,'architectural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,7 FROM "service_categories" WHERE "slug"='architectural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'modern-design','التصميم المودرن',NULL,'architectural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,8 FROM "service_categories" WHERE "slug"='architectural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'neoclassic-design','التصميم النيو كلاسيك',NULL,'architectural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,9 FROM "service_categories" WHERE "slug"='architectural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'arch-3d','التصميم المعماري ثلاثي الأبعاد 3D',NULL,'architectural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,10 FROM "service_categories" WHERE "slug"='architectural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'exterior-renders','الرندرات الخارجية',NULL,'architectural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,11 FROM "service_categories" WHERE "slug"='architectural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'arch-construction-drawings','المخططات التنفيذية المعمارية',NULL,'architectural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,12 FROM "service_categories" WHERE "slug"='architectural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'commercial-buildings','تصميم المباني التجارية',NULL,'architectural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,13 FROM "service_categories" WHERE "slug"='architectural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'villa-design','تصميم الفلل',NULL,'architectural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,14 FROM "service_categories" WHERE "slug"='architectural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'apartment-design','تصميم الشقق',NULL,'architectural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,15 FROM "service_categories" WHERE "slug"='architectural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'mixed-use-buildings','تصميم الأبنية متعددة الاستخدامات',NULL,'architectural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,16 FROM "service_categories" WHERE "slug"='architectural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "service_categories" ("slug","name","description","icon","sort") VALUES ('structural-design','التصميم الإنشائي','تصميم الأساسات والهياكل الخرسانية والحديدية ومراجعة المخططات الإنشائية.','Building2',2) ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'foundations','تصميم الأساسات',NULL,'structural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],true,'تخضع هذه الخدمات لاشتراطات الكفاءة المهنية والكود المعتمد، ولا يقدمها إلا مهندس أو شركة تحققت المنصة من أهليتهم.',1 FROM "service_categories" WHERE "slug"='structural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'isolated-combined-footings','تصميم القواعد المنفصلة والمشتركة',NULL,'structural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],true,'تخضع هذه الخدمات لاشتراطات الكفاءة المهنية والكود المعتمد، ولا يقدمها إلا مهندس أو شركة تحققت المنصة من أهليتهم.',2 FROM "service_categories" WHERE "slug"='structural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'raft-foundation','تصميم اللبشة',NULL,'structural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],true,'تخضع هذه الخدمات لاشتراطات الكفاءة المهنية والكود المعتمد، ولا يقدمها إلا مهندس أو شركة تحققت المنصة من أهليتهم.',3 FROM "service_categories" WHERE "slug"='structural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'columns','تصميم الأعمدة',NULL,'structural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],true,'تخضع هذه الخدمات لاشتراطات الكفاءة المهنية والكود المعتمد، ولا يقدمها إلا مهندس أو شركة تحققت المنصة من أهليتهم.',4 FROM "service_categories" WHERE "slug"='structural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'beams','تصميم الجسور',NULL,'structural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],true,'تخضع هذه الخدمات لاشتراطات الكفاءة المهنية والكود المعتمد، ولا يقدمها إلا مهندس أو شركة تحققت المنصة من أهليتهم.',5 FROM "service_categories" WHERE "slug"='structural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'slabs','تصميم السقوف',NULL,'structural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],true,'تخضع هذه الخدمات لاشتراطات الكفاءة المهنية والكود المعتمد، ولا يقدمها إلا مهندس أو شركة تحققت المنصة من أهليتهم.',6 FROM "service_categories" WHERE "slug"='structural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'stairs','تصميم السلالم',NULL,'structural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],true,'تخضع هذه الخدمات لاشتراطات الكفاءة المهنية والكود المعتمد، ولا يقدمها إلا مهندس أو شركة تحققت المنصة من أهليتهم.',7 FROM "service_categories" WHERE "slug"='structural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'concrete-structures','تصميم الهياكل الخرسانية',NULL,'structural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],true,'تخضع هذه الخدمات لاشتراطات الكفاءة المهنية والكود المعتمد، ولا يقدمها إلا مهندس أو شركة تحققت المنصة من أهليتهم.',8 FROM "service_categories" WHERE "slug"='structural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'steel-structures','تصميم الهياكل الحديدية',NULL,'structural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],true,'تخضع هذه الخدمات لاشتراطات الكفاءة المهنية والكود المعتمد، ولا يقدمها إلا مهندس أو شركة تحققت المنصة من أهليتهم.',9 FROM "service_categories" WHERE "slug"='structural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'structural-review','مراجعة المخططات الإنشائية',NULL,'structural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],true,'تخضع هذه الخدمات لاشتراطات الكفاءة المهنية والكود المعتمد، ولا يقدمها إلا مهندس أو شركة تحققت المنصة من أهليتهم.',10 FROM "service_categories" WHERE "slug"='structural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'structural-reanalysis','إعادة تحليل وتصميم العناصر الإنشائية',NULL,'structural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],true,'تخضع هذه الخدمات لاشتراطات الكفاءة المهنية والكود المعتمد، ولا يقدمها إلا مهندس أو شركة تحققت المنصة من أهليتهم.',11 FROM "service_categories" WHERE "slug"='structural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'structural-construction-drawings','إعداد المخططات الإنشائية التنفيذية',NULL,'structural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],true,'تخضع هذه الخدمات لاشتراطات الكفاءة المهنية والكود المعتمد، ولا يقدمها إلا مهندس أو شركة تحققت المنصة من أهليتهم.',12 FROM "service_categories" WHERE "slug"='structural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'structural-notes-report','تقارير الملاحظات الإنشائية',NULL,'structural',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],true,'تخضع هذه الخدمات لاشتراطات الكفاءة المهنية والكود المعتمد، ولا يقدمها إلا مهندس أو شركة تحققت المنصة من أهليتهم.',13 FROM "service_categories" WHERE "slug"='structural-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "service_categories" ("slug","name","description","icon","sort") VALUES ('interior-design','التصميم الداخلي والديكور','تصميم الفضاءات الداخلية والأثاث والإضاءة والمواد والرندرات الداخلية.','Sofa',3) ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'bedrooms','تصميم غرف النوم',NULL,'interior',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,1 FROM "service_categories" WHERE "slug"='interior-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'living-rooms','تصميم غرف المعيشة',NULL,'interior',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,2 FROM "service_categories" WHERE "slug"='interior-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'reception-halls','تصميم الصالات والاستقبال',NULL,'interior',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,3 FROM "service_categories" WHERE "slug"='interior-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'kitchens','تصميم المطابخ',NULL,'interior',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,4 FROM "service_categories" WHERE "slug"='interior-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'bathrooms','تصميم الحمامات',NULL,'interior',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,5 FROM "service_categories" WHERE "slug"='interior-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'offices','تصميم المكاتب',NULL,'interior',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,6 FROM "service_categories" WHERE "slug"='interior-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'shops','تصميم المحلات',NULL,'interior',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,7 FROM "service_categories" WHERE "slug"='interior-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'restaurants-cafes','تصميم المطاعم والمقاهي',NULL,'interior',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,8 FROM "service_categories" WHERE "slug"='interior-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'interior-apartments','تصميم الشقق (داخلي)',NULL,'interior',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,9 FROM "service_categories" WHERE "slug"='interior-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'interior-villas','تصميم الفلل (داخلي)',NULL,'interior',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,10 FROM "service_categories" WHERE "slug"='interior-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'furniture-layout','توزيع الأثاث',NULL,'interior',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,11 FROM "service_categories" WHERE "slug"='interior-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'colors-materials','اختيار الألوان والمواد',NULL,'interior',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,12 FROM "service_categories" WHERE "slug"='interior-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'ceilings-gypsum','تصميم الأسقف والجبس بورد',NULL,'interior',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,13 FROM "service_categories" WHERE "slug"='interior-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'interior-lighting','تصميم الإضاءة الداخلية',NULL,'interior',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,14 FROM "service_categories" WHERE "slug"='interior-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'interior-renders','الرندرات الداخلية',NULL,'interior',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,15 FROM "service_categories" WHERE "slug"='interior-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'interior-construction-drawings','المخططات التنفيذية الداخلية',NULL,'interior',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,16 FROM "service_categories" WHERE "slug"='interior-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "service_categories" ("slug","name","description","icon","sort") VALUES ('mep-design','التصميم الكهربائي والميكانيكي والصحي','مخططات الكهرباء والصحيات والتكييف والتهوية وأنظمة الحماية.','Zap',4) ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'lighting-plans','مخططات الإنارة','الكهرباء','mep',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,1 FROM "service_categories" WHERE "slug"='mep-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'switches-sockets','مخططات المفاتيح والبرايز','الكهرباء','mep',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,2 FROM "service_categories" WHERE "slug"='mep-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'load-distribution','مخططات توزيع الأحمال','الكهرباء','mep',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,3 FROM "service_categories" WHERE "slug"='mep-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'electrical-panels','اللوحات الكهربائية','الكهرباء','mep',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,4 FROM "service_categories" WHERE "slug"='mep-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'earthing','أنظمة التأريض','الكهرباء','mep',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,5 FROM "service_categories" WHERE "slug"='mep-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'protection-systems','أنظمة الحماية','الكهرباء','mep',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,6 FROM "service_categories" WHERE "slug"='mep-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'low-current','التيار الخفيف','الكهرباء','mep',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,7 FROM "service_categories" WHERE "slug"='mep-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'cctv','الكاميرات','الكهرباء','mep',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,8 FROM "service_categories" WHERE "slug"='mep-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'data-telecom','الإنترنت والاتصالات','الكهرباء','mep',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,9 FROM "service_categories" WHERE "slug"='mep-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'fire-alarm','أنظمة الحريق والإنذار','الكهرباء','mep',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,10 FROM "service_categories" WHERE "slug"='mep-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'water-supply','مخططات تغذية المياه','الصحيات','mep',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,11 FROM "service_categories" WHERE "slug"='mep-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'sanitary-drainage','مخططات الصرف الصحي','الصحيات','mep',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,12 FROM "service_categories" WHERE "slug"='mep-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'sewer-networks-building','شبكات المجاري','الصحيات','mep',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,13 FROM "service_categories" WHERE "slug"='mep-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'tanks-pumps','الخزانات والمضخات','الصحيات','mep',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,14 FROM "service_categories" WHERE "slug"='mep-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'sanitary-fixtures','تجهيزات الحمامات والمطابخ','الصحيات','mep',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,15 FROM "service_categories" WHERE "slug"='mep-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'piping-plans','مخططات الأنابيب والوصلات','الصحيات','mep',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,16 FROM "service_categories" WHERE "slug"='mep-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'hvac-design','تصميم أنظمة التكييف','التكييف والميكانيك','mep',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,17 FROM "service_categories" WHERE "slug"='mep-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'cooling-loads','حساب الأحمال','التكييف والميكانيك','mep',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,18 FROM "service_categories" WHERE "slug"='mep-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'ac-units-layout','توزيع وحدات التكييف','التكييف والميكانيك','mep',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,19 FROM "service_categories" WHERE "slug"='mep-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'ducts','مجاري الهواء','التكييف والميكانيك','mep',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,20 FROM "service_categories" WHERE "slug"='mep-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'ventilation','التهوية','التكييف والميكانيك','mep',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,21 FROM "service_categories" WHERE "slug"='mep-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'exhaust-systems','أنظمة سحب الهواء','التكييف والميكانيك','mep',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,22 FROM "service_categories" WHERE "slug"='mep-design' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "service_categories" ("slug","name","description","icon","sort") VALUES ('civil-infrastructure','الأعمال المدنية والطرق والبنية التحتية','الطرق والتسوية وشبكات المياه والمجاري والأمطار وأعمال التربة والمساحة.','Route',5) ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'road-design','تصميم الطرق',NULL,'civil',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,1 FROM "service_categories" WHERE "slug"='civil-infrastructure' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'grading','أعمال التسوية',NULL,'civil',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,2 FROM "service_categories" WHERE "slug"='civil-infrastructure' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'stormwater','شبكات تصريف مياه الأمطار',NULL,'civil',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,3 FROM "service_categories" WHERE "slug"='civil-infrastructure' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'sewer-networks','شبكات المجاري (بنية تحتية)',NULL,'civil',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,4 FROM "service_categories" WHERE "slug"='civil-infrastructure' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'water-networks','شبكات المياه',NULL,'civil',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,5 FROM "service_categories" WHERE "slug"='civil-infrastructure' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'site-works','أعمال الموقع العام',NULL,'civil',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,6 FROM "service_categories" WHERE "slug"='civil-infrastructure' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'soil-works','أعمال التربة',NULL,'civil',ARRAY['remote','onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,7 FROM "service_categories" WHERE "slug"='civil-infrastructure' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'technical-reports','إعداد التقارير الفنية',NULL,'civil',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,8 FROM "service_categories" WHERE "slug"='civil-infrastructure' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'surveying','أعمال المساحة',NULL,'civil',ARRAY['onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,9 FROM "service_categories" WHERE "slug"='civil-infrastructure' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'civil-review','مراجعة المخططات المدنية',NULL,'civil',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,10 FROM "service_categories" WHERE "slug"='civil-infrastructure' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'execution-consulting','الاستشارات المتعلقة بالتنفيذ',NULL,'civil',ARRAY['remote','onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,11 FROM "service_categories" WHERE "slug"='civil-infrastructure' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "service_categories" ("slug","name","description","icon","sort") VALUES ('plan-review','مراجعة وتدقيق المخططات','مراجعة مستقلة للمخططات بتقرير منظم يحدد نطاق المراجعة وما يشمله وما لا يشمله.','FileSearch',6) ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'review-architectural','مراجعة الخرائط المعمارية',NULL,'review',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,'المراجعة لا تُعد ضماناً مطلقاً لسلامة المبنى ولا بديلاً عن الاعتمادات المطلوبة قانونياً. يحدد مقدم الخدمة نطاق المراجعة في عرضه.',1 FROM "service_categories" WHERE "slug"='plan-review' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'review-structural','مراجعة التصميم الإنشائي',NULL,'review',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,'المراجعة لا تُعد ضماناً مطلقاً لسلامة المبنى ولا بديلاً عن الاعتمادات المطلوبة قانونياً. يحدد مقدم الخدمة نطاق المراجعة في عرضه.',2 FROM "service_categories" WHERE "slug"='plan-review' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'review-electrical','مراجعة الكهرباء',NULL,'review',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,'المراجعة لا تُعد ضماناً مطلقاً لسلامة المبنى ولا بديلاً عن الاعتمادات المطلوبة قانونياً. يحدد مقدم الخدمة نطاق المراجعة في عرضه.',3 FROM "service_categories" WHERE "slug"='plan-review' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'review-plumbing','مراجعة الصحيات',NULL,'review',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,'المراجعة لا تُعد ضماناً مطلقاً لسلامة المبنى ولا بديلاً عن الاعتمادات المطلوبة قانونياً. يحدد مقدم الخدمة نطاق المراجعة في عرضه.',4 FROM "service_categories" WHERE "slug"='plan-review' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'review-hvac','مراجعة التكييف',NULL,'review',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,'المراجعة لا تُعد ضماناً مطلقاً لسلامة المبنى ولا بديلاً عن الاعتمادات المطلوبة قانونياً. يحدد مقدم الخدمة نطاق المراجعة في عرضه.',5 FROM "service_categories" WHERE "slug"='plan-review' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'review-interior','مراجعة التصميم الداخلي',NULL,'review',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,'المراجعة لا تُعد ضماناً مطلقاً لسلامة المبنى ولا بديلاً عن الاعتمادات المطلوبة قانونياً. يحدد مقدم الخدمة نطاق المراجعة في عرضه.',6 FROM "service_categories" WHERE "slug"='plan-review' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'review-coordination','مراجعة توافق المخططات مع بعضها',NULL,'review',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,'المراجعة لا تُعد ضماناً مطلقاً لسلامة المبنى ولا بديلاً عن الاعتمادات المطلوبة قانونياً. يحدد مقدم الخدمة نطاق المراجعة في عرضه.',7 FROM "service_categories" WHERE "slug"='plan-review' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'clash-detection','كشف التعارضات الظاهرة',NULL,'review',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,'المراجعة لا تُعد ضماناً مطلقاً لسلامة المبنى ولا بديلاً عن الاعتمادات المطلوبة قانونياً. يحدد مقدم الخدمة نطاق المراجعة في عرضه.',8 FROM "service_categories" WHERE "slug"='plan-review' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'technical-notes','ملاحظات فنية',NULL,'review',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,'المراجعة لا تُعد ضماناً مطلقاً لسلامة المبنى ولا بديلاً عن الاعتمادات المطلوبة قانونياً. يحدد مقدم الخدمة نطاق المراجعة في عرضه.',9 FROM "service_categories" WHERE "slug"='plan-review' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'review-report','تقرير مراجعة منظم',NULL,'review',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,'المراجعة لا تُعد ضماناً مطلقاً لسلامة المبنى ولا بديلاً عن الاعتمادات المطلوبة قانونياً. يحدد مقدم الخدمة نطاق المراجعة في عرضه.',10 FROM "service_categories" WHERE "slug"='plan-review' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "service_categories" ("slug","name","description","icon","sort") VALUES ('consulting','الاستشارات الهندسية','استشارة كتابية أو صوتية أو مرئية أو تقرير مكتوب أو زيارة ميدانية عند توفرها.','MessagesSquare',7) ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'consult-architectural','استشارة معمارية',NULL,'consulting',ARRAY['remote','onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,1 FROM "service_categories" WHERE "slug"='consulting' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'consult-structural','استشارة إنشائية',NULL,'consulting',ARRAY['remote','onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,2 FROM "service_categories" WHERE "slug"='consulting' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'consult-civil','استشارة مدنية',NULL,'consulting',ARRAY['remote','onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,3 FROM "service_categories" WHERE "slug"='consulting' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'consult-electrical','استشارة كهربائية',NULL,'consulting',ARRAY['remote','onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,4 FROM "service_categories" WHERE "slug"='consulting' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'consult-plumbing','استشارة صحية',NULL,'consulting',ARRAY['remote','onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,5 FROM "service_categories" WHERE "slug"='consulting' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'consult-mechanical','استشارة ميكانيكية',NULL,'consulting',ARRAY['remote','onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,6 FROM "service_categories" WHERE "slug"='consulting' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'consult-execution-problems','استشارة في مشاكل التنفيذ',NULL,'consulting',ARRAY['remote','onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,7 FROM "service_categories" WHERE "slug"='consulting' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'consult-cracks','استشارة في التشققات',NULL,'consulting',ARRAY['remote','onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,8 FROM "service_categories" WHERE "slug"='consulting' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'consult-dampness','استشارة في الرطوبة والتسربات',NULL,'consulting',ARRAY['remote','onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,9 FROM "service_categories" WHERE "slug"='consulting' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'consult-materials','استشارة في مواد البناء',NULL,'consulting',ARRAY['remote','onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,10 FROM "service_categories" WHERE "slug"='consulting' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'consult-insulation','استشارة في العزل',NULL,'consulting',ARRAY['remote','onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,11 FROM "service_categories" WHERE "slug"='consulting' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'consult-finishes','استشارة في أعمال التشطيبات',NULL,'consulting',ARRAY['remote','onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,12 FROM "service_categories" WHERE "slug"='consulting' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'consult-defects','استشارة في معالجة العيوب',NULL,'consulting',ARRAY['remote','onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,13 FROM "service_categories" WHERE "slug"='consulting' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'consult-before-buying','استشارة قبل شراء منزل أو عقار',NULL,'consulting',ARRAY['remote','onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,14 FROM "service_categories" WHERE "slug"='consulting' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'consult-before-building','استشارة قبل البدء بالبناء',NULL,'consulting',ARRAY['remote','onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,15 FROM "service_categories" WHERE "slug"='consulting' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "service_categories" ("slug","name","description","icon","sort") VALUES ('quantity-surveying','حصر الكميات والتكاليف','حصر كميات المواد وجداول BOQ وتقدير تكلفة البناء ومقارنة عروض المقاولين، بيد مهندس أو شركة تختارها.','Calculator',8) ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'qs-concrete','حصر كميات الخرسانة',NULL,'quantities',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,1 FROM "service_categories" WHERE "slug"='quantity-surveying' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'qs-rebar','حصر حديد التسليح',NULL,'quantities',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,2 FROM "service_categories" WHERE "slug"='quantity-surveying' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'qs-masonry','حصر الطابوق',NULL,'quantities',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,3 FROM "service_categories" WHERE "slug"='quantity-surveying' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'qs-plaster','حصر اللبخ',NULL,'quantities',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,4 FROM "service_categories" WHERE "slug"='quantity-surveying' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'qs-tiles','حصر السيراميك',NULL,'quantities',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,5 FROM "service_categories" WHERE "slug"='quantity-surveying' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'qs-paint','حصر الصبغ',NULL,'quantities',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,6 FROM "service_categories" WHERE "slug"='quantity-surveying' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'qs-openings','حصر الأبواب والشبابيك',NULL,'quantities',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,7 FROM "service_categories" WHERE "slug"='quantity-surveying' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'qs-electrical','حصر الكهرباء',NULL,'quantities',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,8 FROM "service_categories" WHERE "slug"='quantity-surveying' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'qs-plumbing','حصر الصحيات',NULL,'quantities',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,9 FROM "service_categories" WHERE "slug"='quantity-surveying' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'qs-insulation','حصر أعمال العزل',NULL,'quantities',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,10 FROM "service_categories" WHERE "slug"='quantity-surveying' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'qs-finishes','حصر أعمال التشطيب',NULL,'quantities',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,11 FROM "service_categories" WHERE "slug"='quantity-surveying' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'qs-full-project','حصر كميات المشروع بالكامل',NULL,'quantities',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,12 FROM "service_categories" WHERE "slug"='quantity-surveying' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'boq-preparation','إعداد جدول الكميات BOQ',NULL,'quantities',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,13 FROM "service_categories" WHERE "slug"='quantity-surveying' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'boq-review','مراجعة جدول كميات موجود',NULL,'quantities',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,14 FROM "service_categories" WHERE "slug"='quantity-surveying' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'cost-estimate','إعداد تقدير تكلفة البناء',NULL,'quantities',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,15 FROM "service_categories" WHERE "slug"='quantity-surveying' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'contractor-bids-comparison','مقارنة عروض المقاولين',NULL,'quantities',ARRAY['remote']::text[],ARRAY['engineer','company']::text[],false,NULL,16 FROM "service_categories" WHERE "slug"='quantity-surveying' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "service_categories" ("slug","name","description","icon","sort") VALUES ('supervision','الإشراف والخدمات الميدانية','إشراف وزيارات وفحص واستلام مراحل وتقارير ميدانية في موقع المشروع.','HardHat',9) ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'execution-supervision','الإشراف على التنفيذ',NULL,'supervision',ARRAY['onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,1 FROM "service_categories" WHERE "slug"='supervision' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'site-visits','الزيارات الهندسية',NULL,'supervision',ARRAY['onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,2 FROM "service_categories" WHERE "slug"='supervision' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'works-inspection','فحص الأعمال',NULL,'supervision',ARRAY['onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,3 FROM "service_categories" WHERE "slug"='supervision' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'stage-handover','استلام المراحل',NULL,'supervision',ARRAY['onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,4 FROM "service_categories" WHERE "slug"='supervision' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'progress-reports','تقارير تقدم العمل',NULL,'supervision',ARRAY['onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,5 FROM "service_categories" WHERE "slug"='supervision' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'defects-reports','تقارير العيوب',NULL,'supervision',ARRAY['onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,6 FROM "service_categories" WHERE "slug"='supervision' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'quality-control','مراقبة الجودة',NULL,'supervision',ARRAY['onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,7 FROM "service_categories" WHERE "slug"='supervision' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'site-consulting','استشارات الموقع',NULL,'supervision',ARRAY['onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,8 FROM "service_categories" WHERE "slug"='supervision' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'contractor-follow-up','متابعة المقاولين',NULL,'supervision',ARRAY['onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,9 FROM "service_categories" WHERE "slug"='supervision' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'snag-lists','إعداد قوائم الملاحظات',NULL,'supervision',ARRAY['onsite']::text[],ARRAY['engineer','company']::text[],false,NULL,10 FROM "service_categories" WHERE "slug"='supervision' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "service_categories" ("slug","name","description","icon","sort") VALUES ('contracting','المقاولات والتنفيذ والخدمات المتخصصة','تنفيذ أعمال البناء والتشطيبات والأعمال المتخصصة من مقاولين ومهندسين وشركات متحقق من أهليتهم.','Hammer',10) ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'building-construction','تنفيذ أعمال البناء',NULL,'contracting',ARRAY['onsite']::text[],ARRAY['engineer','company','contractor']::text[],false,NULL,1 FROM "service_categories" WHERE "slug"='contracting' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'structure-execution','تنفيذ الهيكل',NULL,'contracting',ARRAY['onsite']::text[],ARRAY['engineer','company','contractor']::text[],false,NULL,2 FROM "service_categories" WHERE "slug"='contracting' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'finishes-execution','تنفيذ التشطيبات',NULL,'contracting',ARRAY['onsite']::text[],ARRAY['engineer','company','contractor']::text[],false,NULL,3 FROM "service_categories" WHERE "slug"='contracting' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'electrical-works','أعمال الكهرباء',NULL,'contracting',ARRAY['onsite']::text[],ARRAY['engineer','company','contractor']::text[],false,NULL,4 FROM "service_categories" WHERE "slug"='contracting' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'plumbing-works','أعمال الصحيات',NULL,'contracting',ARRAY['onsite']::text[],ARRAY['engineer','company','contractor']::text[],false,NULL,5 FROM "service_categories" WHERE "slug"='contracting' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'insulation-works','أعمال العزل',NULL,'contracting',ARRAY['onsite']::text[],ARRAY['engineer','company','contractor']::text[],false,NULL,6 FROM "service_categories" WHERE "slug"='contracting' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'facade-works','أعمال الواجهات',NULL,'contracting',ARRAY['onsite']::text[],ARRAY['engineer','company','contractor']::text[],false,NULL,7 FROM "service_categories" WHERE "slug"='contracting' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'decor-works','أعمال الديكور',NULL,'contracting',ARRAY['onsite']::text[],ARRAY['engineer','company','contractor']::text[],false,NULL,8 FROM "service_categories" WHERE "slug"='contracting' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'restoration-maintenance','أعمال الترميم والصيانة',NULL,'contracting',ARRAY['onsite']::text[],ARRAY['engineer','company','contractor']::text[],false,NULL,9 FROM "service_categories" WHERE "slug"='contracting' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") SELECT "id",'rehabilitation','أعمال التأهيل والمعالجة',NULL,'contracting',ARRAY['onsite']::text[],ARRAY['engineer','company','contractor']::text[],false,NULL,10 FROM "service_categories" WHERE "slug"='contracting' ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "platform_settings" ("key","value") VALUES ('commission_rate_bp', '1000'::jsonb) ON CONFLICT ("key") DO NOTHING;
--> statement-breakpoint
INSERT INTO "platform_settings" ("key","value") VALUES ('currency', '"IQD"'::jsonb) ON CONFLICT ("key") DO NOTHING;
