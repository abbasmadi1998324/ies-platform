// يولّد ترحيل بذرة نماذج الطلب (drizzle/0009_request_forms_seed.sql): حقول كل نوع خدمة حسب services.form_key.
// الحقول المشتركة (العنوان، الوصف، الموقع، الميزانية، التاريخ، الملفات) يضيفها معالج الطلب نفسه — هنا الحقول الخاصة فقط.
// بعد الإطلاق مصدر الحقيقة جدول request_forms. البذرة لا تكتب فوق تعديلات موجودة (ON CONFLICT DO NOTHING).
// التشغيل: node scripts/request-forms-seed.mjs
import { writeFileSync } from "node:fs";

const opts = (labels) => labels.map((l) => ({ value: l, label: l }));
const sel = (name, label, options, extra = {}) => ({ name, label, type: "select", placeholder: "اختر", options: opts(options), width: "half", ...extra });
const multi = (name, label, options, extra = {}) => ({ name, label, type: "checkbox-group", options: opts(options), width: "full", ...extra });
const num = (name, label, extra = {}) => ({ name, label, type: "number", min: 0, width: "half", ...extra });
const text = (name, label, extra = {}) => ({ name, label, type: "text", width: "half", ...extra });
const area = (extra = {}) => text("area", extra.label ?? "مساحة الأرض أو الموقع وأبعاده", { placeholder: "مثال: 200 م² (10 × 20)", ...extra });
const floors = (extra = {}) => num("floors", "عدد الطوابق", { min: 1, max: 60, ...extra });
const yesNo = (name, label, extra = {}) => ({ name, label, type: "radio", options: opts(["نعم", "لا"]), width: "half", ...extra });
const projectType = (extra = {}) => sel("projectType", "نوع المشروع", ["سكني", "تجاري", "سكني تجاري", "صناعي", "حكومي أو خدمي", "أخرى"], { required: true, ...extra });
const availablePlans = multi("availablePlans", "المخططات المتوفرة لديك", ["معماري", "إنشائي", "كهربائي", "ميكانيكي", "صحي", "موقع عام", "لا يوجد"]);

const forms = [
  {
    key: "architectural",
    title: "طلب تصميم معماري",
    intro: "صف المشروع والأرض ومتطلباتك ليقدّم المهندسون عروضاً دقيقة.",
    filesHint: "ارفع سند الأرض أو مخطط الموقع إن وُجد، وصوراً مرجعية لما يعجبك.",
    fields: [
      projectType(),
      area({ required: true }),
      floors({ required: true }),
      sel("use", "استخدام المبنى", ["سكن عائلي", "سكن لأكثر من عائلة", "محلات تجارية", "مكاتب", "مختلط", "أخرى"]),
      { name: "requirements", label: "متطلبات التصميم", type: "textarea", rows: 4, width: "full", placeholder: "عدد الغرف، الطراز، الواجهة، أي متطلبات خاصة" },
      availablePlans,
    ],
  },
  {
    key: "structural",
    title: "طلب تصميم إنشائي",
    intro: "التصميم الإنشائي يقدمه مهندسون تحققت المنصة من مؤهلاتهم فقط.",
    filesHint: "ارفع المخطط المعماري (PDF أو DWG) وتقرير فحص التربة إن وُجد.",
    fields: [
      projectType(),
      floors({ required: true }),
      sel("structureType", "نوع المنشأ", ["خرساني مسلح", "هيكل حديدي", "جدران حاملة", "مختلط", "غير محدد"], { required: true }),
      yesNo("hasArchitectural", "هل يتوفر مخطط معماري؟", { required: true }),
      yesNo("hasSoilReport", "هل يتوفر تقرير فحص تربة؟"),
      area(),
    ],
  },
  {
    key: "interior",
    title: "طلب تصميم داخلي",
    intro: "",
    filesHint: "ارفع مخطط المكان أو صوراً حالية له، وصوراً مرجعية للطراز المطلوب.",
    fields: [
      sel("spaceType", "نوع المكان", ["منزل", "شقة", "محل تجاري", "مكتب", "مطعم أو مقهى", "أخرى"], { required: true }),
      text("area", "المساحة التقريبية (م²)", { placeholder: "مثال: 120" }),
      multi("spaces", "الفضاءات المطلوبة", ["استقبال", "معيشة", "غرف نوم", "مطبخ", "حمامات", "واجهة", "المكان كاملاً"]),
      sel("style", "الطراز المفضل", ["حديث", "كلاسيكي", "نيو كلاسيك", "بسيط (مينيمال)", "لم أحدد بعد"]),
      sel("deliverable", "المطلوب", ["مخططات توزيع فقط", "مخططات + تصاميم ثلاثية الأبعاد", "تصاميم ثلاثية الأبعاد فقط", "غير محدد"]),
    ],
  },
  {
    key: "mep",
    title: "طلب تصميم كهربائي أو ميكانيكي أو صحي",
    intro: "",
    filesHint: "ارفع المخطط المعماري للمبنى (PDF أو DWG).",
    fields: [
      projectType(),
      floors(),
      area({ label: "مساحة البناء التقريبية" }),
      multi("systems", "الأنظمة المطلوبة", ["كهرباء وإنارة", "تيار خفيف", "تكييف وتهوية", "صحيات وتغذية مياه", "صرف صحي وأمطار", "مكافحة حريق"], { required: true }),
      yesNo("hasArchitectural", "هل يتوفر مخطط معماري؟", { required: true }),
    ],
  },
  {
    key: "civil",
    title: "طلب أعمال مدنية أو بنية تحتية",
    intro: "",
    filesHint: "ارفع مخطط الموقع أو أي مسح سابق إن وُجد.",
    fields: [
      sel("workType", "نوع العمل", ["طرق وشوارع", "تسوية وتصريف موقع", "شبكات مياه أو مجاري", "أسيجة وأعمال خارجية", "مسح وتخطيط", "أخرى"], { required: true }),
      area({ label: "مساحة الموقع أو طول المسار" }),
      sel("stage", "مرحلة المشروع", ["فكرة أولية", "دراسة وتصميم", "قبل التنفيذ", "أثناء التنفيذ"]),
    ],
  },
  {
    key: "review",
    title: "طلب مراجعة وتدقيق مخططات",
    intro: "",
    filesHint: "ارفع المخططات المطلوب مراجعتها (PDF أو DWG).",
    fields: [
      sel("planType", "نوع المخططات", ["مخططات بناء سكني", "مخططات تجارية", "مخططات صناعية", "أخرى"], { required: true }),
      multi("disciplines", "التخصصات المطلوب مراجعتها", ["معماري", "إنشائي", "كهربائي", "ميكانيكي", "صحي"], { required: true }),
      sel("reviewType", "نوع المراجعة", ["مراجعة عامة للأخطاء", "تدقيق تفصيلي", "مطابقة للمواصفات والأنظمة"]),
      sel("reportScope", "شكل التقرير المطلوب", ["ملاحظات مكتوبة", "ملاحظات على المخططات", "تقرير مفصل"]),
    ],
  },
  {
    key: "consulting",
    title: "طلب استشارة هندسية",
    intro: "صف المشكلة بوضوح وأرفق صوراً أو فيديو إن أمكن.",
    filesHint: "ارفع صوراً واضحة للمشكلة أو المخطط المتعلق بها.",
    fields: [
      sel("problemType", "نوع المشكلة أو الاستشارة", ["تشققات أو مشاكل إنشائية", "رطوبة وتسربات", "اختيار مواد أو نظام إنشائي", "كلفة وميزانية", "عقد أو خلاف مع مقاول", "أخرى"], { required: true }),
      sel("specialty", "التخصص المطلوب", ["معماري", "إنشائي", "مدني", "كهربائي", "ميكانيكي", "غير متأكد"]),
      sel("consultationType", "نوع الاستشارة", ["مكتوبة", "مكالمة أو اجتماع عن بُعد", "زيارة ميدانية"], { required: true }),
      text("preferredTime", "الوقت المناسب للتواصل", { placeholder: "مثال: مساءً بعد الخامسة" }),
    ],
  },
  {
    key: "quantities",
    title: "طلب حصر كميات وكلف",
    intro: "",
    filesHint: "ارفع المخططات (PDF أو DWG) — الحصر يعتمد على دقتها.",
    fields: [
      projectType(),
      floors(),
      availablePlans,
      sel("takeoffType", "نوع الحصر", ["هيكل إنشائي فقط", "إنهاءات فقط", "المشروع كاملاً", "بند محدد"], { required: true }),
      sel("detailLevel", "مستوى التفصيل", ["تقديري سريع", "تفصيلي"]),
      yesNo("needsBoq", "هل تحتاج جدول كميات (BOQ) مسعّراً؟"),
    ],
  },
  {
    key: "supervision",
    title: "طلب إشراف أو خدمة ميدانية",
    intro: "الخدمات الميدانية تتطلب تحديد المحافظة والمدينة.",
    filesHint: "ارفع المخططات المعتمدة وصوراً حديثة للموقع.",
    fields: [
      sel("serviceKind", "نوع الخدمة الميدانية", ["إشراف على التنفيذ", "زيارة فحص", "استلام أعمال", "متابعة دورية", "أخرى"], { required: true }),
      sel("stage", "مرحلة العمل الحالية", ["لم يبدأ", "أعمال الأساس", "الهيكل", "الإنهاءات", "مكتمل"]),
      text("visits", "عدد الزيارات أو المدة المتوقعة", { placeholder: "مثال: زيارتان أسبوعياً لمدة 3 أشهر" }),
      floors(),
    ],
  },
  {
    key: "contracting",
    title: "طلب مقاولات أو تنفيذ",
    intro: "التنفيذ يتطلب تحديد الموقع، والعروض تأتي من شركات ومقاولين.",
    filesHint: "ارفع المخططات وجدول الكميات إن وُجد وصوراً للموقع.",
    fields: [
      sel("workType", "نوع العمل", ["بناء هيكل", "بناء كامل (تسليم مفتاح)", "إنهاءات", "ترميم", "أعمال متخصصة", "أخرى"], { required: true }),
      area(),
      floors(),
      yesNo("hasPlans", "هل تتوفر مخططات معتمدة؟", { required: true }),
      yesNo("hasBoq", "هل يتوفر جدول كميات؟"),
    ],
  },
];

const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const out = ["-- بذرة نماذج الطلب لكل نوع خدمة (مولَّد من scripts/request-forms-seed.mjs). آمن عند التكرار."];
for (const f of forms) {
  out.push(
    `INSERT INTO "request_forms" ("key","title","intro","fields","files_hint") VALUES (${q(f.key)},${q(f.title)},${q(f.intro)},${q(JSON.stringify(f.fields))}::jsonb,${q(f.filesHint)}) ON CONFLICT ("key") DO NOTHING;`,
  );
}
out.push(
  `INSERT INTO "request_forms" ("key","title","intro","fields","files_hint") VALUES ('general','طلب خدمة هندسية','',${q("[]")}::jsonb,'ارفع أي مخططات أو صور تساعد على فهم الطلب.') ON CONFLICT ("key") DO NOTHING;`,
);
out.push(`INSERT INTO "platform_settings" ("key","value") VALUES ('request_review_required', 'false'::jsonb) ON CONFLICT ("key") DO NOTHING;`);
const target = process.argv[2] ?? "drizzle/0009_request_forms_seed.sql";
writeFileSync(target, out.join("\n--> statement-breakpoint\n") + "\n");
console.log(`${forms.length + 1} نماذج ⇐ ${target}`);
