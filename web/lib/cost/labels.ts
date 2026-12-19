import type { CostLevel, CostScope, Gate, Plans } from "@/config/cost-estimator";

/** نصوص حاسبة الكلفة — لغة واضحة للعميل، وأمثلة بدل المصطلحات */
export const COST_AR = {
  scope: {
    structure: { title: "هيكل فقط", short: "الهيكل (كرستة وعمل)", includes: ["الحفر والأسس", "الأعمدة والجسور والسقوف", "جدران الطابوق", "الدرج والبيتونة والستارة والسياج"] },
    turnkey: { title: "تسليم مفتاح", short: "تسليم مفتاح كامل", includes: ["الهيكل كاملاً", "لبخ وصبغ وأرضيات وكاشي", "كهرباء وماء وصحيات", "أبواب وشبابيك ومطبخ وواجهة"] },
    finishes: { title: "تشطيب فقط", short: "تشطيب على هيكل قائم", includes: ["عندك هيكل جاهز", "لبخ وصبغ وأرضيات", "كهرباء وماء وصحيات", "أبواب وشبابيك ومطبخ"] },
  } satisfies Record<CostScope, { title: string; short: string; includes: string[] }>,
  level: {
    normal: { title: "عادي", examples: ["كاشي وسيراميك محلي أو إيراني", "صحيات اقتصادية", "أبواب خشب عادية", "واجهة لبخ وصبغ"] },
    good: { title: "جيد", examples: ["بورسلين تركي", "صحيات تركية جيدة", "أبواب جيدة وشبابيك ألمنيوم", "سقوف ثانوية بسيطة"] },
    premium: { title: "فاخر", examples: ["بورسلين كبير ورخام بالمداخل", "صحيات مخفية", "مطبخ وأبواب فاخرة", "واجهة حجر أو كلادينگ"] },
    luxury: { title: "فخامة عالية", examples: ["رخام وغرانيت", "صحيات أوروبية", "ديكورات جبس وإنارة مخفية", "واجهة كاملة وتفاصيل خاصة"] },
  } satisfies Record<CostLevel, { title: string; examples: string[] }>,
  gate: { none: "بدون باب", pedestrian: "باب مشاة", car: "باب كراج" } satisfies Record<Gate, string>,
  plans: { none: "عندي خرائط", arch: "معماري مع واجهة", full: "خرائط كاملة" } satisfies Record<Plans, string>,
  /** ما لا يشمله التقدير */
  excluded: ["سعر الأرض", "الأثاث والأجهزة الكهربائية وأجهزة التبريد", "التوصيلات الرئيسية للماء والكهرباء والمجاري", "تغيّر الأسعار بعد تاريخ التقدير"],
};

export const scopeLabel = (s: CostScope) => COST_AR.scope[s].title;
