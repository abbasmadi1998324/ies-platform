/**
 * أسعار ومعاملات «حاسبة كلفة البناء» — الإصدار الافتراضي (معادلة مهندس المنصة، كانون الأول 2026).
 *
 * الطريقة:
 * - الذرعة = مساحة الطوابق + 30 م² ملحقات (ستارة السطح، بيتونة الدرج، السياج الخارجي) + غرفة السطح + البلكونات بنصف مساحتها.
 * - الهيكل يُحسب من الكميات: كميات المواد لكل م² من الذرعة × أسعار المواد، + أجور القالب والصب وأجور البناء للمتر المربع.
 * - تسليم المفتاح بسعر المتر حسب المستوى (عادي 450، جيد 550، فاخر 650، فخامة عالية 900 ألف) ويشمل الهيكل؛
 *   التشطيب = تسليم المفتاح − الهيكل.
 * - كل القيم تُعدّل من «لوحة الإدارة ← أسعار حاسبة الكلفة» وتُحفظ في platform_settings (tools.cost_rates) فوق هذا الملف.
 * - أسعار المواد تقديرية مبدئية (حديد ≈ 550 دولاراً للطن وسمنت 80–120 ألف للطن حسب شفق نيوز، أيلول 2026)
 *   وتُراجع من مهندس المنصة قبل الإطلاق.
 */

export const COST_LEVELS = ["normal", "good", "premium", "luxury"] as const;
export type CostLevel = (typeof COST_LEVELS)[number];

export const COST_SCOPES = ["structure", "turnkey", "finishes"] as const;
export type CostScope = (typeof COST_SCOPES)[number];

export const GATES = ["none", "pedestrian", "car"] as const;
export type Gate = (typeof GATES)[number];

/** الخرائط الهندسية: بدون، معماري مع واجهة، أو كاملة (معماري وإنشائي وكهرباء وصحي) */
export const PLANS = ["none", "arch", "full"] as const;
export type Plans = (typeof PLANS)[number];

export const DEFAULT_COST_RATES = {
  /** تاريخ آخر مراجعة للأسعار (يظهر للزائر) */
  updatedOn: "2026-12-19",
  /** ملحقات كل بناء (ستارة، بيتونة، سياج) تُضاف للذرعة مرة واحدة */
  annexM2: 30,
  balconyFactor: 0.5,
  /** كميات مواد الهيكل لكل م² من الذرعة (أسس + أعمدة + جسور وسقوف + درج + جدران) */
  qty: { concreteM3: 0.3, steelKg: 35, bricks: 120, cementTon: 0.04, sandM3: 0.1 },
  /** أسعار المواد */
  price: { concreteM3: 95_000, steelTon: 900_000, brick1000: 120_000, cementTon: 120_000, sandM3: 15_000, miscPerM2: 8_000 },
  /** أجور العمل للمتر المربع من الذرعة: طابق واحد، وأكثر من طابق */
  labor: { formworkSingle: 55_000, formworkMulti: 50_000, masonrySingle: 55_000, masonryMulti: 50_000 },
  /** السرداب: معامل على كميات وأجور الهيكل (حفر وجدران ساندة وعزل) */
  basementFactor: 1.5,
  /** تسليم المفتاح للمتر المربع من الذرعة — يشمل الهيكل */
  turnkey: { normal: 450_000, good: 550_000, premium: 650_000, luxury: 900_000 },
  gate: { none: 0, pedestrian: 1_000_000, car: 3_000_000 },
  /** تبليط الحديقة والكراج للمتر المربع */
  paving: 25_000,
  /** خزان ماء مع التأسيس */
  tank: 400_000,
  /** منظومة طاقة شمسية لكل كيلوواط (ألواح وانفرتر وبطاريات) */
  solarPerKw: 1_200_000,
  /** الخرائط الهندسية مبلغ مقطوع: معماري مع واجهة، أو كاملة؛ ورسوم إجازة البناء */
  plans: { none: 0, arch: 1_000_000, full: 2_000_000 },
  permit: 1_000_000,
  /** نسب من الكلفة */
  supervisionPct: 3,
  contingencyPct: 0,
  /** مدى النتيجة حول الرقم الأوسط */
  rangeLowPct: 7,
  rangeHighPct: 8,
  /** المدة بالأشهر: ثابت + الذرعة ÷ معدل الإنجاز */
  months: { structureBase: 2, structurePerM2: 150, finishBase: 3, finishPerM2: 150, basementExtra: 1 },
  /** توزيع التشطيب على بنوده (للعرض) */
  split: { plasterPaint: 0.22, floors: 0.22, electrical: 0.14, plumbing: 0.14, doorsWindows: 0.16, kitchenCeilings: 0.12 },
  /** معامل المحافظة (1 = الأسعار أعلاه). تُضبط من الإدارة حسب السوق المحلي */
  governorates: {
    baghdad: 1,
    basra: 1,
    nineveh: 1,
    erbil: 1,
    najaf: 1,
    karbala: 1,
    dhiqar: 1,
    maysan: 1,
    babil: 1,
    kirkuk: 1,
    anbar: 1,
    diyala: 1,
    wasit: 1,
    qadisiyah: 1,
    muthanna: 1,
    salahaddin: 1,
    duhok: 1,
    sulaymaniyah: 1,
  },
};

export type CostRates = typeof DEFAULT_COST_RATES;
export type CostGovernorate = keyof CostRates["governorates"];
export const COST_GOVERNORATES = Object.keys(DEFAULT_COST_RATES.governorates) as CostGovernorate[];
