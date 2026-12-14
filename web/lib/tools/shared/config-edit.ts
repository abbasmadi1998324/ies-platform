/**
 * تعديل إعدادات الأدوات من لوحة الإدارة — دوال صافية (تُختبر بلا قاعدة بيانات).
 *
 * - القيم القابلة للتعديل: الأرقام، وقوائم الأرقام، والمفاتيح المنطقية فقط. النصوص (المصادر والملاحظات والوحدات) ثابتة.
 * - أسعار المواد (prices) غير قابلة للتعديل هنا: السعر يأتي من مؤشر الأسعار فقط.
 * - كل تعديل يُطبَّق على الإصدار الحالي وينتج إصداراً كاملاً جديداً؛ البنية لا تتغير (لا مفاتيح جديدة ولا محذوفة).
 * - التغيير الكبير (أكثر من LARGE_CHANGE_PCT% عن القيمة الحالية) يحتاج تأكيداً صريحاً من المدير.
 */

/** سياسة واجهة الإدارة (ليست معاملاً هندسياً): نسبة التغيير التي تستوجب تأكيداً */
export const LARGE_CHANGE_PCT = 50;

/** الأقسام التي تظهر في محرر الإعدادات بالترتيب */
export const EDITABLE_SECTIONS = ["coefficients", "governorates", "cities", "ziraa", "appliances", "market_check_per_m2", "usd_iqd", "price_index"] as const;
export type EditableSection = (typeof EDITABLE_SECTIONS)[number];

export const SECTION_AR: Record<EditableSection, string> = {
  coefficients: "المعاملات الهندسية",
  governorates: "معاملات أسعار المحافظات",
  cities: "المدن (المناخ والإشعاع)",
  ziraa: "الذراع والمساحات المحلية",
  appliances: "الأجهزة وأحمالها",
  market_check_per_m2: "نطاقات السوق للمتر المربع (للمقارنة فقط)",
  usd_iqd: "سعر الصرف المرجعي (للعرض فقط)",
  price_index: "قواعد مؤشر الأسعار",
};

export type LeafValue = number | number[] | boolean;
export type EditableLeaf = { path: string; section: EditableSection; value: LeafValue };

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => !!v && typeof v === "object" && !Array.isArray(v);
const isNumArray = (v: unknown): v is number[] => Array.isArray(v) && v.every((x) => typeof x === "number");

/** كل القيم القابلة للتعديل كمسارات (coefficients.waste_concrete …) */
export function editableLeaves(cfg: Json): EditableLeaf[] {
  const out: EditableLeaf[] = [];
  const walk = (o: Json, path: string, section: EditableSection) => {
    for (const [k, v] of Object.entries(o)) {
      if (k.startsWith("$")) continue;
      const p = `${path}.${k}`;
      if (isObj(v)) walk(v, p, section);
      else if (typeof v === "number" || typeof v === "boolean" || isNumArray(v)) out.push({ path: p, section, value: v });
    }
  };
  for (const s of EDITABLE_SECTIONS) {
    const v = cfg[s];
    if (isObj(v)) walk(v, s, s);
  }
  return out;
}

const getAt = (o: Json, path: string): unknown => path.split(".").reduce<unknown>((acc, k) => (isObj(acc) ? acc[k] : undefined), o);

function setAt(o: Json, path: string, value: unknown) {
  const keys = path.split(".");
  let cur: Json = o;
  for (const k of keys.slice(0, -1)) cur = cur[k] as Json;
  cur[keys[keys.length - 1]] = value;
}

export type ConfigDiff = { path: string; from: LeafValue; to: LeafValue; large: boolean };

const relChange = (a: number, b: number) => (a === 0 ? (b === 0 ? 0 : Infinity) : (Math.abs(b - a) / Math.abs(a)) * 100);

/**
 * يطبّق تعديلات المدير على نسخة من الإعدادات الحالية.
 * يرمي رسالة عربية عند: مسار غير معروف أو غير قابل للتعديل، نوع مختلف، رقم غير صالح أو سالب، قائمة فارغة.
 */
export function applyConfigChanges(base: Json, changes: Record<string, unknown>): { data: Json; diffs: ConfigDiff[] } {
  const allowed = new Map(editableLeaves(base).map((l) => [l.path, l]));
  const data = structuredClone(base);
  const diffs: ConfigDiff[] = [];
  for (const [path, to] of Object.entries(changes)) {
    const leaf = allowed.get(path);
    if (!leaf) throw new Error(`قيمة غير قابلة للتعديل: ${path}`);
    const from = leaf.value;
    if (typeof from === "boolean") {
      if (typeof to !== "boolean") throw new Error(`${path}: القيمة يجب أن تكون تفعيل/إيقاف.`);
      if (to !== from) diffs.push({ path, from, to, large: false });
    } else if (typeof from === "number") {
      if (typeof to !== "number" || !Number.isFinite(to) || to < 0) throw new Error(`${path}: رقم غير صالح.`);
      if (to !== from) diffs.push({ path, from, to, large: relChange(from, to) > LARGE_CHANGE_PCT });
    } else {
      if (!isNumArray(to) || !to.length || to.some((x) => !Number.isFinite(x) || x < 0)) throw new Error(`${path}: قائمة أرقام غير صالحة.`);
      const same = to.length === from.length && to.every((x, i) => x === from[i]);
      if (!same) diffs.push({ path, from, to, large: to.length !== from.length || to.some((x, i) => relChange(from[i], x) > LARGE_CHANGE_PCT) });
    }
    setAt(data, path, to);
  }
  return { data, diffs };
}

/** يتحقق أن الإعدادات المحفوظة لها بنية الافتراضي نفسها (المفاتيح والأنواع) قبل استعمالها */
export function sameShape(a: unknown, b: unknown): boolean {
  if (isObj(a)) return isObj(b) && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => k in b && sameShape(a[k], b[k]));
  if (Array.isArray(a)) return Array.isArray(b);
  if (a === null) return b === null || typeof b === "number";
  return typeof a === typeof b;
}

export { getAt as configValueAt };
