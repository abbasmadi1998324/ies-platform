// يولّد ترحيل بذرة كتالوج الخدمات (drizzle/0006_catalog_seed.sql) من التصنيف المعتمد في وثيقة المتطلبات.
// بعد الإطلاق يصبح مصدر الحقيقة قاعدة البيانات (تُعدَّل من لوحة الإدارة)؛ هذا الملف للبذرة الأولى فقط.
// التشغيل: node scripts/catalog-seed.mjs
import { writeFileSync } from "node:fs";

const R = ["remote"];
const O = ["onsite"];
const RO = ["remote", "onsite"];
const EC = ["engineer", "company"];
const ECC = ["engineer", "company", "contractor"];

const categories = [
  {
    slug: "architectural-design", name: "التصميم المعماري", icon: "PencilRuler", form: "architectural",
    description: "تصميم المخططات المعمارية والواجهات والمخططات التنفيذية للبيوت والفلل والمباني التجارية.",
    services: [
      ["arch-2d-plans", "تصميم الخرائط المعمارية 2D"], ["ground-floor-design", "تصميم الدور الأرضي"], ["multi-storey-house", "تصميم البيوت متعددة الطوابق"],
      ["space-replanning", "إعادة توزيع المساحات"], ["plan-development", "تطوير المخططات الموجودة"], ["facade-design", "تصميم الواجهات المعمارية"],
      ["classic-design", "التصميم الكلاسيكي"], ["modern-design", "التصميم المودرن"], ["neoclassic-design", "التصميم النيو كلاسيك"],
      ["arch-3d", "التصميم المعماري ثلاثي الأبعاد 3D"], ["exterior-renders", "الرندرات الخارجية"], ["arch-construction-drawings", "المخططات التنفيذية المعمارية"],
      ["commercial-buildings", "تصميم المباني التجارية"], ["villa-design", "تصميم الفلل"], ["apartment-design", "تصميم الشقق"], ["mixed-use-buildings", "تصميم الأبنية متعددة الاستخدامات"],
    ],
  },
  {
    slug: "structural-design", name: "التصميم الإنشائي", icon: "Building2", form: "structural", verify: true,
    description: "تصميم الأساسات والهياكل الخرسانية والحديدية ومراجعة المخططات الإنشائية.",
    notice: "تخضع هذه الخدمات لاشتراطات الكفاءة المهنية والكود المعتمد، ولا يقدمها إلا مهندس أو شركة تحققت المنصة من أهليتهم.",
    services: [
      ["foundations", "تصميم الأساسات"], ["isolated-combined-footings", "تصميم القواعد المنفصلة والمشتركة"], ["raft-foundation", "تصميم اللبشة"],
      ["columns", "تصميم الأعمدة"], ["beams", "تصميم الجسور"], ["slabs", "تصميم السقوف"], ["stairs", "تصميم السلالم"],
      ["concrete-structures", "تصميم الهياكل الخرسانية"], ["steel-structures", "تصميم الهياكل الحديدية"], ["structural-review", "مراجعة المخططات الإنشائية"],
      ["structural-reanalysis", "إعادة تحليل وتصميم العناصر الإنشائية"], ["structural-construction-drawings", "إعداد المخططات الإنشائية التنفيذية"], ["structural-notes-report", "تقارير الملاحظات الإنشائية"],
    ],
  },
  {
    slug: "interior-design", name: "التصميم الداخلي والديكور", icon: "Sofa", form: "interior",
    description: "تصميم الفضاءات الداخلية والأثاث والإضاءة والمواد والرندرات الداخلية.",
    services: [
      ["bedrooms", "تصميم غرف النوم"], ["living-rooms", "تصميم غرف المعيشة"], ["reception-halls", "تصميم الصالات والاستقبال"], ["kitchens", "تصميم المطابخ"],
      ["bathrooms", "تصميم الحمامات"], ["offices", "تصميم المكاتب"], ["shops", "تصميم المحلات"], ["restaurants-cafes", "تصميم المطاعم والمقاهي"],
      ["interior-apartments", "تصميم الشقق (داخلي)"], ["interior-villas", "تصميم الفلل (داخلي)"], ["furniture-layout", "توزيع الأثاث"], ["colors-materials", "اختيار الألوان والمواد"],
      ["ceilings-gypsum", "تصميم الأسقف والجبس بورد"], ["interior-lighting", "تصميم الإضاءة الداخلية"], ["interior-renders", "الرندرات الداخلية"], ["interior-construction-drawings", "المخططات التنفيذية الداخلية"],
    ],
  },
  {
    slug: "mep-design", name: "التصميم الكهربائي والميكانيكي والصحي", icon: "Zap", form: "mep",
    description: "مخططات الكهرباء والصحيات والتكييف والتهوية وأنظمة الحماية.",
    groups: [
      ["الكهرباء", [["lighting-plans", "مخططات الإنارة"], ["switches-sockets", "مخططات المفاتيح والبرايز"], ["load-distribution", "مخططات توزيع الأحمال"], ["electrical-panels", "اللوحات الكهربائية"], ["earthing", "أنظمة التأريض"], ["protection-systems", "أنظمة الحماية"], ["low-current", "التيار الخفيف"], ["cctv", "الكاميرات"], ["data-telecom", "الإنترنت والاتصالات"], ["fire-alarm", "أنظمة الحريق والإنذار"]]],
      ["الصحيات", [["water-supply", "مخططات تغذية المياه"], ["sanitary-drainage", "مخططات الصرف الصحي"], ["sewer-networks-building", "شبكات المجاري"], ["tanks-pumps", "الخزانات والمضخات"], ["sanitary-fixtures", "تجهيزات الحمامات والمطابخ"], ["piping-plans", "مخططات الأنابيب والوصلات"]]],
      ["التكييف والميكانيك", [["hvac-design", "تصميم أنظمة التكييف"], ["cooling-loads", "حساب الأحمال"], ["ac-units-layout", "توزيع وحدات التكييف"], ["ducts", "مجاري الهواء"], ["ventilation", "التهوية"], ["exhaust-systems", "أنظمة سحب الهواء"]]],
    ],
  },
  {
    slug: "civil-infrastructure", name: "الأعمال المدنية والطرق والبنية التحتية", icon: "Route", form: "civil",
    description: "الطرق والتسوية وشبكات المياه والمجاري والأمطار وأعمال التربة والمساحة.",
    services: [
      ["road-design", "تصميم الطرق"], ["grading", "أعمال التسوية"], ["stormwater", "شبكات تصريف مياه الأمطار"], ["sewer-networks", "شبكات المجاري (بنية تحتية)"],
      ["water-networks", "شبكات المياه"], ["site-works", "أعمال الموقع العام"], ["soil-works", "أعمال التربة", RO], ["technical-reports", "إعداد التقارير الفنية"],
      ["surveying", "أعمال المساحة", O], ["civil-review", "مراجعة المخططات المدنية"], ["execution-consulting", "الاستشارات المتعلقة بالتنفيذ", RO],
    ],
  },
  {
    slug: "plan-review", name: "مراجعة وتدقيق المخططات", icon: "FileSearch", form: "review",
    description: "مراجعة مستقلة للمخططات بتقرير منظم يحدد نطاق المراجعة وما يشمله وما لا يشمله.",
    notice: "المراجعة لا تُعد ضماناً مطلقاً لسلامة المبنى ولا بديلاً عن الاعتمادات المطلوبة قانونياً. يحدد مقدم الخدمة نطاق المراجعة في عرضه.",
    services: [
      ["review-architectural", "مراجعة الخرائط المعمارية"], ["review-structural", "مراجعة التصميم الإنشائي"], ["review-electrical", "مراجعة الكهرباء"],
      ["review-plumbing", "مراجعة الصحيات"], ["review-hvac", "مراجعة التكييف"], ["review-interior", "مراجعة التصميم الداخلي"],
      ["review-coordination", "مراجعة توافق المخططات مع بعضها"], ["clash-detection", "كشف التعارضات الظاهرة"], ["technical-notes", "ملاحظات فنية"], ["review-report", "تقرير مراجعة منظم"],
    ],
  },
  {
    slug: "consulting", name: "الاستشارات الهندسية", icon: "MessagesSquare", form: "consulting",
    description: "استشارة كتابية أو صوتية أو مرئية أو تقرير مكتوب أو زيارة ميدانية عند توفرها.",
    services: [
      ["consult-architectural", "استشارة معمارية"], ["consult-structural", "استشارة إنشائية"], ["consult-civil", "استشارة مدنية"], ["consult-electrical", "استشارة كهربائية"],
      ["consult-plumbing", "استشارة صحية"], ["consult-mechanical", "استشارة ميكانيكية"], ["consult-execution-problems", "استشارة في مشاكل التنفيذ"], ["consult-cracks", "استشارة في التشققات"],
      ["consult-dampness", "استشارة في الرطوبة والتسربات"], ["consult-materials", "استشارة في مواد البناء"], ["consult-insulation", "استشارة في العزل"], ["consult-finishes", "استشارة في أعمال التشطيبات"],
      ["consult-defects", "استشارة في معالجة العيوب"], ["consult-before-buying", "استشارة قبل شراء منزل أو عقار"], ["consult-before-building", "استشارة قبل البدء بالبناء"],
    ].map(([s, n]) => [s, n, RO]),
  },
  {
    slug: "quantity-surveying", name: "حصر الكميات والتكاليف", icon: "Calculator", form: "quantities",
    description: "حصر كميات المواد وجداول BOQ وتقدير تكلفة البناء ومقارنة عروض المقاولين، بيد مهندس أو شركة تختارها.",
    services: [
      ["qs-concrete", "حصر كميات الخرسانة"], ["qs-rebar", "حصر حديد التسليح"], ["qs-masonry", "حصر الطابوق"], ["qs-plaster", "حصر اللبخ"],
      ["qs-tiles", "حصر السيراميك"], ["qs-paint", "حصر الصبغ"], ["qs-openings", "حصر الأبواب والشبابيك"], ["qs-electrical", "حصر الكهرباء"],
      ["qs-plumbing", "حصر الصحيات"], ["qs-insulation", "حصر أعمال العزل"], ["qs-finishes", "حصر أعمال التشطيب"], ["qs-full-project", "حصر كميات المشروع بالكامل"],
      ["boq-preparation", "إعداد جدول الكميات BOQ"], ["boq-review", "مراجعة جدول كميات موجود"], ["cost-estimate", "إعداد تقدير تكلفة البناء"], ["contractor-bids-comparison", "مقارنة عروض المقاولين"],
    ],
  },
  {
    slug: "supervision", name: "الإشراف والخدمات الميدانية", icon: "HardHat", form: "supervision",
    description: "إشراف وزيارات وفحص واستلام مراحل وتقارير ميدانية في موقع المشروع.",
    services: [
      ["execution-supervision", "الإشراف على التنفيذ"], ["site-visits", "الزيارات الهندسية"], ["works-inspection", "فحص الأعمال"], ["stage-handover", "استلام المراحل"],
      ["progress-reports", "تقارير تقدم العمل"], ["defects-reports", "تقارير العيوب"], ["quality-control", "مراقبة الجودة"], ["site-consulting", "استشارات الموقع"],
      ["contractor-follow-up", "متابعة المقاولين"], ["snag-lists", "إعداد قوائم الملاحظات"],
    ].map(([s, n]) => [s, n, O]),
  },
  {
    slug: "contracting", name: "المقاولات والتنفيذ والخدمات المتخصصة", icon: "Hammer", form: "contracting", providers: ECC,
    description: "تنفيذ أعمال البناء والتشطيبات والأعمال المتخصصة من مقاولين ومهندسين وشركات متحقق من أهليتهم.",
    services: [
      ["building-construction", "تنفيذ أعمال البناء"], ["structure-execution", "تنفيذ الهيكل"], ["finishes-execution", "تنفيذ التشطيبات"], ["electrical-works", "أعمال الكهرباء"],
      ["plumbing-works", "أعمال الصحيات"], ["insulation-works", "أعمال العزل"], ["facade-works", "أعمال الواجهات"], ["decor-works", "أعمال الديكور"],
      ["restoration-maintenance", "أعمال الترميم والصيانة"], ["rehabilitation", "أعمال التأهيل والمعالجة"],
    ].map(([s, n]) => [s, n, O]),
  },
];

const specialties = [
  ["architecture", "هندسة معمارية"], ["structural", "هندسة إنشائية"], ["civil", "هندسة مدنية"], ["electrical", "هندسة كهربائية"],
  ["mechanical", "هندسة ميكانيكية"], ["plumbing", "هندسة صحية"], ["interior", "تصميم داخلي"], ["surveying", "هندسة المساحة"],
  ["quantity-surveying", "حصر الكميات والكلف"], ["roads", "هندسة الطرق والجسور"], ["project-management", "إدارة المشاريع"], ["contracting", "مقاولات وتنفيذ"],
];

const q = (s) => (s === null || s === undefined ? "NULL" : `'${String(s).replace(/'/g, "''")}'`);
const arr = (a) => `ARRAY[${a.map(q).join(",")}]::text[]`;
const out = ["-- بذرة كتالوج الخدمات والتخصصات وإعدادات المنصة (مولَّد من scripts/catalog-seed.mjs). آمن عند التكرار."];
specialties.forEach(([slug, name], i) => out.push(`INSERT INTO "specialties" ("slug","name","sort") VALUES (${q(slug)},${q(name)},${i + 1}) ON CONFLICT ("slug") DO NOTHING;`));
categories.forEach((c, ci) => {
  out.push(`INSERT INTO "service_categories" ("slug","name","description","icon","sort") VALUES (${q(c.slug)},${q(c.name)},${q(c.description)},${q(c.icon)},${ci + 1}) ON CONFLICT ("slug") DO NOTHING;`);
  const list = c.groups ? c.groups.flatMap(([g, items]) => items.map((x) => [...x.slice(0, 2), x[2], g])) : c.services.map((x) => [x[0], x[1], x[2], null]);
  list.forEach(([slug, name, modes, group], si) => {
    out.push(
      `INSERT INTO "services" ("category_id","slug","name","group_name","form_key","delivery_modes","provider_types","requires_verification","notice","sort") ` +
        `SELECT "id",${q(slug)},${q(name)},${q(group)},${q(c.form)},${arr(modes ?? R)},${arr(c.providers ?? EC)},${c.verify ? "true" : "false"},${q(c.notice ?? null)},${si + 1} FROM "service_categories" WHERE "slug"=${q(c.slug)} ON CONFLICT ("slug") DO NOTHING;`,
    );
  });
});
out.push(`INSERT INTO "platform_settings" ("key","value") VALUES ('commission_rate_bp', '1000'::jsonb) ON CONFLICT ("key") DO NOTHING;`);
out.push(`INSERT INTO "platform_settings" ("key","value") VALUES ('currency', '"IQD"'::jsonb) ON CONFLICT ("key") DO NOTHING;`);
const target = process.argv[2] ?? "drizzle/0006_catalog_seed.sql";
writeFileSync(target, out.join("\n--> statement-breakpoint\n") + "\n");
console.log(`${categories.length} أقسام، ${out.length - 3 - specialties.length - categories.length} خدمة، ${specialties.length} تخصصاً ⇐ ${target}`);
