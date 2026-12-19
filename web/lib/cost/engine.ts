import { COST_GOVERNORATES, COST_LEVELS, COST_SCOPES, DEFAULT_COST_RATES, GATES, PLANS, type CostGovernorate, type CostLevel, type CostRates, type CostScope, type Gate, type Plans } from "@/config/cost-estimator";

/**
 * محرك «حاسبة كلفة البناء» — دالة صافية بلا قاعدة بيانات (تُشغَّل في المتصفح وفي تقرير PDF على الخادم بالنتيجة نفسها).
 *
 * - الذرعة = الطوابق كاملة + 30 م² ملحقات (ستارة، بيتونة، سياج) + غرفة السطح + البلكونات بنصف مساحتها.
 * - الهيكل بالكميات: كونكريت وحديد وطابوق وسمنت ورمل لكل م² من الذرعة × أسعارها، + أجور القالب والصب وأجور البناء.
 * - تسليم المفتاح بسعر المتر حسب المستوى ويشمل الهيكل؛ التشطيب = تسليم المفتاح − الهيكل.
 * كل بند يُعرض بكميته وسعره ومعادلته، ولا يُضاف أي رقم مخفي.
 */

export type CostInput = {
  gov: CostGovernorate;
  /** مساحة الطابق الأرضي (م²) */
  groundArea: number;
  floors: 1 | 2 | 3;
  /** غرفة أو نصف طابق فوق السطح (م²) — البيتونة ضمن الملحقات */
  roofArea: number;
  balconyArea: number;
  basementArea: number;
  scope: CostScope;
  level: CostLevel;
  gate: Gate;
  pavingArea: number;
  tanks: number;
  solarKw: number;
  /** الخرائط الهندسية */
  plans: Plans;
  /** رسوم إجازة البناء */
  permit: boolean;
  supervision: boolean;
};

export const DEFAULT_INPUT: CostInput = {
  gov: "baghdad",
  groundArea: 160,
  floors: 2,
  roofArea: 0,
  balconyArea: 0,
  basementArea: 0,
  scope: "structure",
  level: "normal",
  gate: "none",
  pavingArea: 0,
  tanks: 2,
  solarKw: 0,
  plans: "none",
  permit: false,
  supervision: true,
};

export type GroupKey = "structure" | "finishing" | "extras" | "fees";
export const GROUP_AR: Record<GroupKey, string> = {
  structure: "الهيكل",
  finishing: "التشطيب وتسليم المفتاح",
  extras: "الإضافات",
  fees: "الخرائط والإجازة",
};

export type CostLine = { key: string; group: GroupKey; label: string; qty: number; unit: string; rate: number; amount: number; formula: string };

export type CostResult = {
  input: CostInput;
  ziraa: { floors: number; annex: number; roof: number; balconies: number; total: number; basement: number };
  lines: CostLine[];
  groups: { key: GroupKey; label: string; amount: number }[];
  stages: { group: GroupKey; label: string; items: { label: string; amount: number }[] }[];
  /** كلفة الهيكل وحده (للمقارنة حتى عند تسليم المفتاح) */
  structureCost: number;
  subtotal: number;
  supervision: number;
  contingency: number;
  total: number;
  low: number;
  high: number;
  perM2: number;
  months: [number, number];
  factor: number;
  notes: string[];
};

const clamp = (v: unknown, lo: number, hi: number, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const pick = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
const round = (x: number, step = 1000) => Math.round(x / step) * step;

/** يحوّل مدخلات غير موثوقة (من رابط أو نموذج) إلى مدخلات صالحة بحدود معقولة */
export function normalizeInput(raw: Partial<Record<keyof CostInput, unknown>> | null | undefined): CostInput {
  const r = raw ?? {};
  const d = DEFAULT_INPUT;
  return {
    gov: pick(r.gov, COST_GOVERNORATES, d.gov),
    groundArea: clamp(r.groundArea, 20, 5000, d.groundArea),
    floors: (Math.round(clamp(r.floors, 1, 3, d.floors)) as 1 | 2 | 3) || 1,
    roofArea: clamp(r.roofArea, 0, 2000, 0),
    balconyArea: clamp(r.balconyArea, 0, 1000, 0),
    basementArea: clamp(r.basementArea, 0, 5000, 0),
    scope: pick(r.scope, COST_SCOPES, d.scope),
    level: pick(r.level, COST_LEVELS, d.level),
    gate: pick(r.gate, GATES, "none"),
    pavingArea: clamp(r.pavingArea, 0, 10000, 0),
    tanks: Math.round(clamp(r.tanks, 0, 20, d.tanks)),
    solarKw: clamp(r.solarKw, 0, 100, 0),
    plans: pick(r.plans, PLANS, "none"),
    permit: r.permit === true,
    supervision: r.supervision !== false,
  };
}

export const hasFinishing = (s: CostScope) => s !== "structure";

const n = (x: number, d = 2) => x.toLocaleString("en-US", { maximumFractionDigits: d });

export function estimateCost(raw: CostInput, rates: CostRates = DEFAULT_COST_RATES): CostResult {
  const i = normalizeInput(raw);
  const R = rates;
  const f = R.governorates[i.gov] ?? 1;
  const lines: CostLine[] = [];
  const notes: string[] = [];
  const add = (key: string, group: GroupKey, label: string, qty: number, unit: string, rate: number, formula: string) => {
    if (qty <= 0 || rate <= 0) return;
    lines.push({ key, group, label, qty, unit, rate, amount: round(qty * rate), formula });
  };

  // ——— الذرعة ———
  const z = {
    floors: i.groundArea * i.floors,
    annex: R.annexM2,
    roof: i.roofArea,
    balconies: i.balconyArea * R.balconyFactor,
    basement: i.basementArea,
    total: 0,
  };
  z.total = z.floors + z.annex + z.roof + z.balconies;
  const built = z.total + z.basement;
  /** المساحة المكافئة للهيكل: السرداب بمعامل أعلى */
  const sArea = z.total + z.basement * R.basementFactor;
  const basementNote = z.basement > 0 ? ` (السرداب × ${R.basementFactor})` : "";

  // ——— الهيكل بالكميات (يُحسب دائماً؛ يدخل النتيجة في «هيكل فقط» و«تسليم مفتاح») ———
  const P = R.price;
  const Q = R.qty;
  const concrete = sArea * Q.concreteM3;
  const steelT = (sArea * Q.steelKg) / 1000;
  const bricks = sArea * Q.bricks;
  const cement = sArea * Q.cementTon;
  const sand = sArea * Q.sandM3;
  const multi = i.floors > 1;
  const fw = (multi ? R.labor.formworkMulti : R.labor.formworkSingle) * f;
  const ms = (multi ? R.labor.masonryMulti : R.labor.masonrySingle) * f;
  const structLines: CostLine[] = [];
  const sAdd = (key: string, label: string, qty: number, unit: string, rate: number, formula: string) => {
    if (qty > 0 && rate > 0) structLines.push({ key, group: "structure", label, qty, unit, rate, amount: round(qty * rate), formula });
  };
  sAdd("s.concrete", "كونكريت (أسس وأعمدة وجسور وسقوف ودرج)", concrete, "م³", P.concreteM3 * f, `${n(sArea)} م² × ${Q.concreteM3} م³/م²${basementNote}`);
  sAdd("s.steel", "حديد التسليح", steelT, "طن", P.steelTon * f, `${n(sArea)} م² × ${Q.steelKg} كغم/م²`);
  sAdd("s.bricks", "طابوق", bricks / 1000, "ألف طابوقة", P.brick1000 * f, `${n(sArea)} م² × ${Q.bricks} طابوقة/م² = ${n(Math.round(bricks), 0)} طابوقة`);
  sAdd("s.cement", "سمنت للبناء والمونة", cement, "طن", P.cementTon * f, `${n(sArea)} م² × ${Q.cementTon} طن/م²`);
  sAdd("s.sand", "رمل", sand, "م³", P.sandM3 * f, `${n(sArea)} م² × ${Q.sandM3} م³/م²`);
  sAdd("s.misc", "مواد أخرى (خشب، سيم، ماء، مسامير)", sArea, "م²", P.miscPerM2 * f, `${n(sArea)} م² × ${n(Math.round(P.miscPerM2 * f))} د.ع`);
  sAdd("s.formwork", "أجور القالب والصب", sArea, "م²", fw, `${n(sArea)} م² × ${n(Math.round(fw))} د.ع (${multi ? "أكثر من طابق" : "طابق واحد"})`);
  sAdd("s.masonry", "أجور البناء (الطابوق)", sArea, "م²", ms, `${n(sArea)} م² × ${n(Math.round(ms))} د.ع`);
  const structureCost = structLines.reduce((s, l) => s + l.amount, 0);

  if (i.scope === "structure") {
    lines.push(...structLines);
  } else {
    const tr = R.turnkey[i.level] * f;
    const turnkeyTotal = round(built * tr);
    if (i.scope === "turnkey") {
      lines.push(...structLines);
      const fin = Math.max(0, turnkeyTotal - structureCost);
      lines.push({ key: "finishing", group: "finishing", label: "التشطيب وتجهيزات تسليم المفتاح", qty: built, unit: "م²", rate: built ? fin / built : 0, amount: fin, formula: `تسليم مفتاح ${n(built)} م² × ${n(Math.round(tr))} د.ع − الهيكل` });
    } else {
      const fin = Math.max(0, turnkeyTotal - structureCost);
      lines.push({ key: "finishing", group: "finishing", label: "التشطيب على هيكل قائم", qty: built, unit: "م²", rate: built ? fin / built : 0, amount: fin, formula: `(${n(Math.round(tr))} د.ع تسليم مفتاح − الهيكل) × ${n(built)} م²` });
      notes.push("النتيجة للتشطيب فقط، على هيكل قائم.");
    }
  }

  // ——— الإضافات ———
  if (i.gate !== "none") add("x.gate", "extras", i.gate === "car" ? "باب كراج حديد" : "باب مشاة حديد", 1, "عدد", R.gate[i.gate] * f, "مبلغ مقطوع");
  add("x.paving", "extras", "تبليط الحديقة والكراج", i.pavingArea, "م²", R.paving * f, `${n(i.pavingArea)} م² × ${n(Math.round(R.paving * f))} د.ع`);
  add("x.tanks", "extras", "خزانات الماء مع التأسيس", i.tanks, "عدد", R.tank, `${i.tanks} × ${n(R.tank)} د.ع`);
  add("x.solar", "extras", "منظومة طاقة شمسية مع بطاريات", i.solarKw, "كيلوواط", R.solarPerKw, `${n(i.solarKw)} كيلوواط × ${n(R.solarPerKw)} د.ع`);

  if (i.plans !== "none")
    add("f.plans", "fees", i.plans === "full" ? "خرائط كاملة (معماري وواجهة وإنشائي وكهرباء وصحي)" : "خرائط معمارية مع الواجهة", 1, "مبلغ", R.plans[i.plans], "مبلغ مقطوع حسب المكتب");
  if (i.permit) add("f.permit", "fees", "رسوم إجازة البناء (تقديري)", 1, "مبلغ", R.permit, "تختلف حسب البلدية");

  const sum = (g: GroupKey[]) => lines.filter((l) => g.includes(l.group)).reduce((s, l) => s + l.amount, 0);
  const subtotal = sum(["structure", "finishing", "extras", "fees"]);
  const construction = sum(["structure", "finishing", "extras"]);
  const supervision = i.supervision ? round((construction * R.supervisionPct) / 100) : 0;
  const contingency = round(((subtotal + supervision) * R.contingencyPct) / 100);
  const total = round(subtotal + supervision + contingency, 100_000);
  const groups = (Object.keys(GROUP_AR) as GroupKey[]).map((k) => ({ key: k, label: GROUP_AR[k], amount: sum([k]) })).filter((g) => g.amount > 0);

  // ——— المراحل ———
  const stages: CostResult["stages"] = [];
  const st = sum(["structure"]);
  if (st > 0) {
    const pick2 = (keys: string[]) => lines.filter((l) => keys.includes(l.key)).reduce((s, l) => s + l.amount, 0);
    stages.push({
      group: "structure",
      label: "الهيكل",
      items: [
        { label: "الكونكريت والحديد", amount: pick2(["s.concrete", "s.steel"]) },
        { label: "الطابوق والسمنت والرمل", amount: pick2(["s.bricks", "s.cement", "s.sand", "s.misc"]) },
        { label: "أجور القالب والصب", amount: pick2(["s.formwork"]) },
        { label: "أجور البناء", amount: pick2(["s.masonry"]) },
      ].filter((x) => x.amount > 0),
    });
  }
  const fin = sum(["finishing"]);
  if (fin > 0) {
    const sp = R.split;
    stages.push({
      group: "finishing",
      label: "التشطيب",
      items: [
        { label: "اللبخ والصبغ", amount: round(fin * sp.plasterPaint) },
        { label: "الأرضيات والكاشي", amount: round(fin * sp.floors) },
        { label: "الكهرباء", amount: round(fin * sp.electrical) },
        { label: "الماء والصحيات", amount: round(fin * sp.plumbing) },
        { label: "الأبواب والشبابيك", amount: round(fin * sp.doorsWindows) },
        { label: "المطبخ والسقوف الثانوية", amount: round(fin * sp.kitchenCeilings) },
      ],
    });
  }

  // ——— المدة ———
  const M = R.months;
  let months = 0;
  if (i.scope !== "finishes") months += M.structureBase + built / M.structurePerM2;
  if (hasFinishing(i.scope)) months += M.finishBase + built / M.finishPerM2;
  if (z.basement > 0 && i.scope !== "finishes") months += M.basementExtra;

  if (!i.supervision) notes.push("بدون إشراف هندسي: ننصح به، فأخطاء التنفيذ تكلّف أكثر من أجوره.");
  if (f !== 1) notes.push(`أسعار المحافظة: معامل ${n(f)}.`);

  return {
    input: i,
    ziraa: z,
    lines,
    groups,
    stages,
    structureCost,
    subtotal,
    supervision,
    contingency,
    total,
    low: round((total * (100 - R.rangeLowPct)) / 100, 1_000_000),
    high: round((total * (100 + R.rangeHighPct)) / 100, 1_000_000),
    perM2: built > 0 ? round(total / built) : 0,
    months: [Math.max(1, Math.floor(months * 0.85)), Math.max(2, Math.ceil(months * 1.15))],
    factor: f,
    notes,
  };
}

/** يدمج أسعاراً محفوظة فوق الافتراضي: كل رقم صالح في مكانه الصحيح يُقبل، والباقي يبقى افتراضياً (المفاتيح القديمة تُهمل) */
export function mergeRates(saved: unknown, base: CostRates = DEFAULT_COST_RATES): CostRates {
  const walk = (b: unknown, s: unknown): unknown => {
    if (typeof b === "number") return typeof s === "number" && Number.isFinite(s) && s >= 0 ? s : b;
    if (typeof b === "string") return typeof s === "string" && s ? s : b;
    if (b && typeof b === "object" && !Array.isArray(b)) {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(b)) out[k] = walk(v, s && typeof s === "object" ? (s as Record<string, unknown>)[k] : undefined);
      return out;
    }
    return b;
  };
  return walk(base, saved) as CostRates;
}

/* ——— ترميز المدخلات في رابط قابل للمشاركة (?s=) — الإصدار 3 ——— */

const KEYS: (keyof CostInput)[] = ["gov", "groundArea", "floors", "roofArea", "balconyArea", "basementArea", "scope", "level", "gate", "pavingArea", "tanks", "solarKw", "plans", "permit", "supervision"];
const VERSION = "3";

export function encodeInput(i: CostInput): string {
  return `${VERSION}~${KEYS.map((k) => {
    const v = i[k];
    return typeof v === "boolean" ? (v ? "1" : "0") : String(v);
  }).join("~")}`;
}

export function decodeInput(s: string | null | undefined): CostInput | null {
  if (!s) return null;
  const parts = s.split("~");
  if (parts[0] !== VERSION || parts.length !== KEYS.length + 1) return null;
  const raw: Record<string, unknown> = {};
  KEYS.forEach((k, idx) => {
    const v = parts[idx + 1];
    const d = DEFAULT_INPUT[k];
    raw[k] = typeof d === "boolean" ? v === "1" : typeof d === "number" ? Number(v) : v;
  });
  return normalizeInput(raw as Partial<Record<keyof CostInput, unknown>>);
}

/** «185 مليون» أو «1.25 مليار» للعناوين */
export function fmtBig(x: number): string {
  if (x >= 1e9) return `${(x / 1e9).toLocaleString("en-US", { maximumFractionDigits: 2 })} مليار`;
  if (x >= 1e6) return `${(x / 1e6).toLocaleString("en-US", { maximumFractionDigits: x >= 1e8 ? 0 : 1 })} مليون`;
  return x.toLocaleString("en-US");
}
/** مدى بوحدة واحدة: «62 – 72 مليون» */
export function fmtRange(lo: number, hi: number): string {
  if (lo >= 1e6 && hi < 1e9) return `${Math.round(lo / 1e6).toLocaleString("en-US")} – ${Math.round(hi / 1e6).toLocaleString("en-US")} مليون`;
  return `${fmtBig(lo)} – ${fmtBig(hi)}`;
}
export const fmtIQD = (x: number) => `${Math.round(x).toLocaleString("en-US")} د.ع`;
