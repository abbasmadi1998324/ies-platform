import { COST_GOVERNORATES } from "@/config/cost-estimator";
import { GOVERNORATE_AR } from "@/lib/tools/shared/labels";

/** حقول أسعار حاسبة الكلفة القابلة للتعديل من الإدارة (المسار، الاسم، الوحدة، الحدود المعقولة) */
export type CostField = { path: string; label: string; unit: string; min: number; max: number; step?: number };
export type CostFieldGroup = { title: string; note?: string; fields: CostField[] };

const iqd = (path: string, label: string, unit: string, max = 5_000_000): CostField => ({ path, label, unit, min: 0, max, step: 1000 });
const q = (path: string, label: string, unit: string, max: number, step: number): CostField => ({ path, label, unit, min: 0, max, step });

export const COST_FIELD_GROUPS: CostFieldGroup[] = [
  {
    title: "أسعار المواد",
    note: "أسعار السوق الحالية — راجعها كل شهر أو عند تغيّر سعر الحديد والسمنت.",
    fields: [
      iqd("price.concreteM3", "كونكريت جاهز", "د.ع/م³"),
      iqd("price.steelTon", "حديد التسليح", "د.ع/طن", 10_000_000),
      iqd("price.brick1000", "طابوق", "د.ع/ألف طابوقة"),
      iqd("price.cementTon", "سمنت", "د.ع/طن"),
      iqd("price.sandM3", "رمل", "د.ع/م³"),
      iqd("price.miscPerM2", "مواد أخرى (خشب، سيم، ماء)", "د.ع/م²"),
    ],
  },
  {
    title: "أجور العمل",
    note: "للمتر المربع من الذرعة. أكثر من طابق يكون سعر المتر أقل قليلاً.",
    fields: [
      iqd("labor.formworkSingle", "القالب والصب — طابق واحد", "د.ع/م²"),
      iqd("labor.formworkMulti", "القالب والصب — أكثر من طابق", "د.ع/م²"),
      iqd("labor.masonrySingle", "البناء (الطابوق) — طابق واحد", "د.ع/م²"),
      iqd("labor.masonryMulti", "البناء (الطابوق) — أكثر من طابق", "د.ع/م²"),
    ],
  },
  {
    title: "كميات المواد لكل م² من الذرعة",
    note: "معدلات تقريبية لبيت سكني بهيكل كونكريتي. تُضرب بالذرعة لحساب الكميات.",
    fields: [
      q("qty.concreteM3", "كونكريت", "م³/م²", 2, 0.01),
      q("qty.steelKg", "حديد", "كغم/م²", 200, 1),
      q("qty.bricks", "طابوق", "طابوقة/م²", 500, 1),
      q("qty.cementTon", "سمنت", "طن/م²", 1, 0.005),
      q("qty.sandM3", "رمل", "م³/م²", 2, 0.01),
      q("annexM2", "ملحقات كل بناء (ستارة، بيتونة، سياج)", "م²", 500, 1),
      q("basementFactor", "معامل السرداب", "×", 3, 0.05),
    ],
  },
  {
    title: "تسليم المفتاح للمتر المربع (يشمل الهيكل)",
    note: "التشطيب = تسليم المفتاح − كلفة الهيكل المحسوبة.",
    fields: [iqd("turnkey.normal", "عادي", "د.ع/م²"), iqd("turnkey.good", "جيد", "د.ع/م²"), iqd("turnkey.premium", "فاخر", "د.ع/م²"), iqd("turnkey.luxury", "فخامة عالية", "د.ع/م²")],
  },
  {
    title: "الإضافات والنسب",
    fields: [
      iqd("paving", "تبليط الحديقة والكراج", "د.ع/م²"),
      iqd("gate.pedestrian", "باب مشاة", "د.ع", 50_000_000),
      iqd("gate.car", "باب كراج", "د.ع", 50_000_000),
      iqd("tank", "خزان ماء مع التأسيس", "د.ع", 10_000_000),
      iqd("solarPerKw", "الطاقة الشمسية لكل كيلوواط", "د.ع/كيلوواط", 10_000_000),
      iqd("plans.arch", "خرائط معمارية مع واجهة", "د.ع", 50_000_000),
      iqd("plans.full", "خرائط كاملة", "د.ع", 50_000_000),
      iqd("permit", "رسوم إجازة البناء", "د.ع", 50_000_000),
      { path: "supervisionPct", label: "الإشراف الهندسي", unit: "%", min: 0, max: 20, step: 0.5 },
      { path: "contingencyPct", label: "احتياط الطوارئ", unit: "%", min: 0, max: 30, step: 0.5 },
      { path: "rangeLowPct", label: "مدى النتيجة للأسفل", unit: "%", min: 0, max: 40, step: 1 },
      { path: "rangeHighPct", label: "مدى النتيجة للأعلى", unit: "%", min: 0, max: 40, step: 1 },
    ],
  },
  {
    title: "معاملات المحافظات",
    note: "1 = الأسعار أعلاه. مثال: 1.1 يعني أغلى بـ 10%، و0.95 أرخص بـ 5%.",
    fields: COST_GOVERNORATES.map((g) => ({ path: `governorates.${g}`, label: GOVERNORATE_AR[g], unit: "×", min: 0.5, max: 2, step: 0.01 })),
  },
];

export const COST_FIELDS = COST_FIELD_GROUPS.flatMap((g) => g.fields);

export const getPath = (o: unknown, path: string): unknown => path.split(".").reduce<unknown>((a, k) => (a && typeof a === "object" ? (a as Record<string, unknown>)[k] : undefined), o);
