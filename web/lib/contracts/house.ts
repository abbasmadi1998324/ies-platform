/**
 * عقد بناء منزل سكني (ديسمبر 2026).
 *
 * يختلف عن العقد الاحترافي (library.ts) في الطريقة لا في المستند:
 *  - الفقرات الأساسية فقط، وكل فقرة إما اختيار نوع من قائمة أو كتابة، أو الاثنين معاً
 *    (نحدد النوع ونكتب التفاصيل). لا أسلوب «يوافق الطرف الثاني / يقترح تعديلاً».
 *  - الفقرات الأساسية إلزامية. الفقرات الثانوية اختيارية: تُضاف بزر وتصبح مطلوبة بعد إضافتها.
 *  - يمكن إضافة فقرات خاصة بعنوان ونص.
 *
 * الخيارات أنواع شائعة في السوق العراقي وليست قيماً هندسية مفروضة، وكل قائمة فيها «أخرى» تُكتب تفاصيلها.
 * المفاتيح (key) تُحفظ في بيانات العقود — لا تغيّرها بعد النشر. لإضافة فقرة أضفها هنا فقط.
 */

export type HouseType = "structure" | "finishes" | "turnkey";

export type HouseItem = {
  key: string;
  title: string;
  /** أنواع للاختيار — تُضاف «أخرى» تلقائياً */
  options?: string[];
  /** عنوان خانة الكتابة. بدون options تكون الكتابة إلزامية، ومعها تكون اختيارية (إلا عند «أخرى») */
  text?: string;
  placeholder?: string;
};

export type HouseSection = {
  key: string;
  label: string;
  /** أنواع العقد التي يظهر فيها القسم */
  types: HouseType[];
  /** الفقرات الأساسية — إلزامية */
  items: HouseItem[];
  /** الفقرات الثانوية — اختيارية تُضاف عند الحاجة */
  extra?: HouseItem[];
};

export const OTHER = "أخرى";

const ALL: HouseType[] = ["structure", "finishes", "turnkey"];
const STRUCT: HouseType[] = ["structure", "turnkey"];
const FIN: HouseType[] = ["finishes", "turnkey"];

export const houseSections: HouseSection[] = [
  {
    key: "general",
    label: "المعلومات العامة",
    types: ALL,
    items: [
      {
        key: "supply",
        title: "نوع المقاولة (من يوفر المواد)",
        options: ["مواد وأجور (المقاول يوفر المواد)", "أجور فقط (صاحب العمل يوفر المواد)", "مشترك"],
        text: "تفاصيل المواد التي يوفرها كل طرف",
        placeholder: "اكتب التفاصيل إذا كانت المقاولة مشتركة",
      },
      {
        key: "drawings",
        title: "المخططات المعتمدة",
        options: ["مخططات مصادق عليها من البلدية", "مخططات معتمدة من مكتب هندسي", "بدون مخططات (حسب الاتفاق المكتوب)"],
        text: "أرقام المخططات أو تفاصيلها",
      },
    ],
    extra: [
      { key: "site_prep", title: "تهيئة الموقع", text: "المطلوب لتهيئة الموقع", placeholder: "تنظيف، رفع بناء قديم، سياج مؤقت…" },
      { key: "exclusions", title: "أعمال غير مشمولة بالعقد", text: "الأعمال غير المشمولة", placeholder: "اكتب الأعمال التي لا يشملها هذا العقد" },
    ],
  },
  {
    key: "structure",
    label: "الأسس والهيكل",
    types: STRUCT,
    items: [
      { key: "floor_height", title: "ارتفاع الطابق", text: "الارتفاع بالمتر (من الأرضية إلى أسفل السقف)", placeholder: "مثلاً: 3.20 م" },
      { key: "foundation", title: "نوع الأساس", options: ["شريطي", "منفرد (قواعد)", "حصيري (لبشة)", "حسب المخطط الإنشائي"], text: "العمق والأبعاد" },
      {
        key: "foundation_rebar",
        title: "تسليح الأساس",
        options: ["قطر 12 ملم", "قطر 14 ملم", "قطر 16 ملم", "قطر 18 ملم", "قطر 20 ملم", "حسب المخطط الإنشائي"],
        text: "عدد الشيش وتوزيعها",
        placeholder: "مثلاً: 5 شيش طولي، وأتاري قطر 10 كل 20 سم",
      },
      { key: "rebar_origin", title: "حديد التسليح (المنشأ)", options: ["محلي", "تركي", "إيراني", "أوكراني", "روسي"], text: "المعمل أو الماركة" },
      { key: "concrete", title: "الكونكريت", options: ["معمل (جاهز)", "خلط في الموقع"], text: "المقاومة أو نسبة الخلط" },
      { key: "cement", title: "السمنت", options: ["اعتيادي", "مقاوم للأملاح"], text: "المعمل" },
      { key: "columns_beams", title: "الأعمدة والجسور", text: "الأبعاد والتسليح", placeholder: "مثلاً: حسب المخطط الإنشائي رقم …، أو الأبعاد وعدد الشيش وقطرها" },
      { key: "slab", title: "السقف", options: ["كونكريت مسلح (صبّة)", "هوردي", "شيلمان وطابوق"], text: "السمك والتسليح", placeholder: "مثلاً: سمك 15 سم، شيش قطر 12 بالاتجاهين" },
      { key: "masonry", title: "الطابوق", options: ["طابوق جفقيم", "بلوك كونكريتي", "ثرموستون"], text: "المعمل والقياس" },
      { key: "ext_wall", title: "سمك الجدار الخارجي", options: ["24 سم", "36 سم"] },
      { key: "int_wall", title: "سمك الجدران الداخلية", options: ["12 سم", "24 سم"] },
      { key: "backfill", title: "الدفن", options: ["سبيس", "تراب نظيف", "رمل"], text: "سمك الطبقات والحدل" },
      { key: "foundation_insulation", title: "عزل الأسس", options: ["قير (بيتومين)", "رولات عزل", "بدون عزل"], text: "عدد الطبقات والأوجه" },
    ],
    extra: [
      { key: "blinding", title: "صبة النظافة", text: "السمك ونسبة الخلط" },
      { key: "tie_beams", title: "الجسر الأرضي (الرابط)", text: "الأبعاد والتسليح" },
      { key: "stairs", title: "الدرج", options: ["كونكريت مسلح", "حديد"], text: "التفاصيل" },
      { key: "parapet", title: "ستارة السطح", options: ["طابوق", "كونكريت"], text: "الارتفاع" },
      { key: "ground_tank", title: "خزان أرضي", text: "السعة والأبعاد والعزل" },
      { key: "fence", title: "السياج الخارجي", text: "الطول والارتفاع والمادة" },
      { key: "manholes", title: "المنهولات والمجاري الرئيسية", text: "العدد والأبعاد" },
      { key: "termite", title: "مكافحة الأرضة", text: "المادة وموعد الرش" },
      { key: "curing", title: "معالجة الكونكريت (الرش)", text: "الطريقة والمدة" },
      { key: "cubes", title: "فحص المكعبات", text: "العدد والمختبر ومن يتحمل الكلفة" },
    ],
  },
  {
    key: "finishes",
    label: "التشطيبات",
    types: FIN,
    items: [
      { key: "plaster_int", title: "اللبخ الداخلي", options: ["جص", "سمنت"], text: "التفاصيل" },
      { key: "plaster_ext", title: "اللبخ الخارجي", options: ["سمنت", "بدون (الواجهة مغلفة)"], text: "التفاصيل" },
      { key: "floors", title: "الأرضيات", options: ["سيراميك", "بورسلين", "كاشي", "مرمر"], text: "المنشأ والقياس والسعر للمتر إن وُجد" },
      { key: "wet_walls", title: "تغليف جدران الحمامات والمطبخ", options: ["سيراميك", "بورسلين"], text: "الارتفاع والمنشأ" },
      { key: "doors_int", title: "الأبواب الداخلية", options: ["خشب", "WPC", "ألمنيوم"], text: "النوع والمنشأ" },
      { key: "door_ext", title: "الباب الخارجي", options: ["حديد", "خشب", "ألمنيوم"], text: "النوع والمنشأ" },
      { key: "windows", title: "الشبابيك", options: ["ألمنيوم", "UPVC", "حديد"], text: "المقطع ونوع الزجاج" },
      { key: "paint", title: "الصبغ", options: ["بلاستك", "زيتي", "أملشن"], text: "الشركة وعدد الأوجه" },
      { key: "electrical", title: "التأسيسات الكهربائية", options: ["أسلاك محلية", "أسلاك مستوردة"], text: "المنشأ ونوع المفاتيح والبلكات" },
      { key: "water", title: "تأسيسات الماء", options: ["PPR", "حديد مغلون", "PEX"], text: "المنشأ والأقطار" },
      { key: "drainage", title: "المجاري", options: ["PVC", "UPVC"], text: "المنشأ والأقطار" },
      { key: "sanitary", title: "الأدوات الصحية", options: ["محلي", "تركي", "صيني", "أوروبي"], text: "النوع والماركة" },
      { key: "roof_insulation", title: "عزل السطح", options: ["رولات (ممبرين)", "عزل سائل", "طبقات تقليدية"], text: "عدد الطبقات والحماية" },
      { key: "facade", title: "الواجهة", options: ["حجر", "بورسلين", "ألكوبوند", "لبخ وصبغ"], text: "التفاصيل" },
    ],
    extra: [
      { key: "gypsum", title: "الجبس بورد والسقف الثانوي", text: "الأماكن والنوع" },
      { key: "split", title: "تأسيس التبريد (السبلت)", text: "عدد النقاط والأنابيب" },
      { key: "low_current", title: "الكاميرات والإنترنت", text: "عدد النقاط والأجهزة" },
      { key: "kitchen", title: "كابينات المطبخ", options: ["ألمنيوم", "خشب", "MDF"], text: "الطول والمواصفات" },
      { key: "stairs_cladding", title: "تغليف الدرج", options: ["مرمر", "جرانيت", "بورسلين"], text: "التفاصيل" },
      { key: "external_floors", title: "أرضيات الحديقة والكراج", options: ["مقرنص", "كاشي", "كونكريت"], text: "المساحة والتفاصيل" },
      { key: "roof_tanks", title: "خزانات السطح والمضخة", text: "العدد والسعة" },
      { key: "heaters", title: "السخانات", text: "العدد والنوع" },
    ],
  },
];

export const houseTypes: { value: HouseType; label: string; title: string; description: string }[] = [
  { value: "structure", label: "هيكل", title: "عقد بناء منزل سكني — هيكل", description: "الأسس والتسليح والكونكريت والأعمدة والسقوف والطابوق." },
  { value: "finishes", label: "تشطيبات", title: "عقد بناء منزل سكني — تشطيبات", description: "اللبخ والأرضيات والأبواب والشبابيك والصبغ والكهرباء والماء والواجهة." },
  { value: "turnkey", label: "تسليم مفتاح", title: "عقد بناء منزل سكني — تسليم مفتاح", description: "البناء كاملاً من الأسس إلى التشطيبات والتسليم." },
];

export const houseTypeInfo = (t: string | undefined) => houseTypes.find((h) => h.value === t);
export const isHouseType = (t: unknown): t is HouseType => t === "structure" || t === "finishes" || t === "turnkey";

/** الشروط التي تُسأل في عقد المنزل (البقية للعقد الاحترافي) */
export const HOUSE_CLAUSES = ["delay", "variations", "supervision", "warranty", "termination", "disputes"];

/* ───────────── البيانات ───────────── */

export type HouseValue = { c?: string; t?: string };
export type HouseExtraItem = { id: string; title?: string; text?: string };
export type HouseState = {
  /** إجابات الفقرات: مفتاحها «القسم.الفقرة» */
  v: Record<string, HouseValue>;
  /** الفقرات الثانوية المضافة */
  on: Record<string, boolean>;
  /** فقرات خاصة يضيفها الطرفان */
  extras: HouseExtraItem[];
};

export const emptyHouse = (): HouseState => ({ v: {}, on: {}, extras: [] });

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : undefined);

export function normalizeHouse(input: unknown): HouseState {
  const d = input && typeof input === "object" ? (input as Partial<HouseState>) : {};
  const v: Record<string, HouseValue> = {};
  for (const [k, x] of Object.entries(d.v && typeof d.v === "object" ? d.v : {}).slice(0, 300)) {
    if (!x || typeof x !== "object") continue;
    v[k.slice(0, 80)] = { c: str((x as HouseValue).c, 200), t: str((x as HouseValue).t, 3000) };
  }
  const on: Record<string, boolean> = {};
  for (const [k, x] of Object.entries(d.on && typeof d.on === "object" ? d.on : {}).slice(0, 200)) if (x === true) on[k.slice(0, 80)] = true;
  const extras = (Array.isArray(d.extras) ? d.extras : []).slice(0, 60).map((e) => ({ id: String(e?.id ?? "").slice(0, 40), title: str(e?.title, 200), text: str(e?.text, 3000) }));
  return { v, on, extras };
}

export const houseKey = (section: string, item: string) => `${section}.${item}`;

export type ActiveHouseItem = HouseItem & { id: string; essential: boolean; value: HouseValue };
export type ActiveHouseSection = HouseSection & { active: ActiveHouseItem[]; available: HouseItem[] };

/** الأقسام والفقرات الظاهرة لنوع العقد: الأساسية + الثانوية المضافة */
export function houseActive(type: HouseType | undefined, h: HouseState): ActiveHouseSection[] {
  if (!type) return [];
  return houseSections
    .filter((s) => s.types.includes(type))
    .map((s) => {
      const mk = (i: HouseItem, essential: boolean): ActiveHouseItem => {
        const id = houseKey(s.key, i.key);
        return { ...i, id, essential, value: h.v[id] ?? {} };
      };
      const extraOn = (s.extra ?? []).filter((i) => h.on[houseKey(s.key, i.key)]);
      return {
        ...s,
        active: [...s.items.map((i) => mk(i, true)), ...extraOn.map((i) => mk(i, false))],
        available: (s.extra ?? []).filter((i) => !h.on[houseKey(s.key, i.key)]),
      };
    });
}

const filled = (v: string | undefined) => !!v && v.trim().length > 0;

/** ما الناقص في الفقرة؟ (null = مكتملة) */
export function houseItemMissing(i: ActiveHouseItem): string | null {
  const { c, t } = i.value;
  if (i.options) {
    if (!filled(c)) return "اختر النوع";
    if (c === OTHER && !filled(t)) return "اكتب التفاصيل";
    if (i.key === "supply" && c === "مشترك" && !filled(t)) return "اكتب ما يوفره كل طرف";
    return null;
  }
  return filled(t) ? null : "اكتب المواصفة";
}

/** نص الفقرة كما يظهر في العقد */
export function houseItemText(i: ActiveHouseItem): { kind: string; detail: string } {
  const c = i.value.c?.trim() ?? "";
  const t = i.value.t?.trim() ?? "";
  return { kind: c && c !== OTHER ? c : "", detail: t };
}
