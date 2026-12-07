import type { Finishes, SpaceUse } from "./types";

/**
 * تنظيف نصوص المخططات:
 * - AutoCAD العربي يصدّر الكشيدة أحياناً كحرف «ѧ» (U+0467) عند الطباعة إلى PDF.
 * - رموز تنسيق MTEXT مثل {\fArial|b0;...} و \P و \A1;
 */
export function cleanText(s: string): string {
  return s
    .replace(/\\[Pp]/g, " ")
    .replace(/\\[A-Za-z][^;\\{}]*;/g, "")
    .replace(/[{}]/g, "")
    .replace(/\\~/g, " ")
    .replace(/%%[cdp]/gi, "")
    .replace(/[ѧـً-ٰٟ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** تطبيع للمطابقة: توحيد الألف والتاء المربوطة والياء والأرقام العربية */
export function normalizeAr(s: string): string {
  return cleanText(s)
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .toLowerCase();
}

/**
 * قراءة رقم بُعد: «4.5» «4,5» «4.5000» «450» «٣٫٢٥».
 * يرفض النصوص التي تحوي حروفاً (أسماء) أو أكثر من رقم.
 */
export function parseDimNumber(raw: string): number | null {
  const s = normalizeAr(raw).replace(/٫/g, ".").replace(/\s/g, "");
  if (!/^\d{1,5}([.,]\d{1,4})?$/.test(s)) return null;
  const v = Number(s.replace(",", "."));
  return Number.isFinite(v) && v > 0 ? v : null;
}

/** أبعاد مكتوبة بصيغة «4×3.5» أو «4*3.5» أو «4x3.5» */
export function parseDimPair(raw: string): { a: number; b: number } | null {
  const s = normalizeAr(raw).replace(/٫/g, ".").replace(/\s/g, "");
  const m = s.match(/^(\d{1,4}(?:[.,]\d{1,3})?)[x×*](\d{1,4}(?:[.,]\d{1,3})?)$/);
  if (!m) return null;
  const a = Number(m[1].replace(",", "."));
  const b = Number(m[2].replace(",", "."));
  return a > 0 && b > 0 ? { a: Math.max(a, b), b: Math.min(a, b) } : null;
}

/** مقياس رسم مكتوب: «1:100» «1/50» «مقياس 1:100» «scale 1:100» */
export function parseScale(raw: string): number | null {
  const s = normalizeAr(raw).replace(/\s/g, "");
  const m = s.match(/(?:^|[^\d])1[:/](\d{2,4})(?:$|[^\d])/);
  if (!m) return null;
  const n = Number(m[1]);
  return [20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 500].includes(n) ? n : null;
}

/** كلمات مفتاحية لنوع الفضاء — بالترتيب (الأخص أولاً) */
const RULES: [SpaceUse, RegExp][] = [
  ["bathroom", /حمام|صحيات|مرافق|تواليت|wc|w\.c|toilet|bath|مغسل|دوش/],
  ["kitchen", /مطبخ|kitchen|kit\b|pantry/],
  ["stairs", /درج|سلم|stair/],
  ["garage", /كراج|مراب|موقف|garage|parking|سياره/],
  ["outdoor", /منور|حديقه|حديقة|ساحه|حوش|فناء|بلكون|شرفه|تراس|سطح|garden|yard|balcon|terrace|court|patio/],
  ["reception", /استقبال|ضيوف|مضيف|ديوان|مجلس|reception|guest|majlis|salon/],
  ["bedroom", /نوم|غرفه|غرفة|ماستر|master|bed|room/],
  ["corridor", /ممر|موزع|مدخل|طرقه|corridor|lobby|entr|passage/],
  ["living", /صاله|صالة|معيشه|معيشة|هول|جلوس|طعام|سفره|living|hall|family|dining/],
  ["storage", /مخزن|خزن|غسيل|غساله|خادم|store|storage|laundry|maid/],
];

export function classifySpace(name: string): SpaceUse | null {
  const n = normalizeAr(name);
  if (!n || !/[a-z؀-ۿ]/.test(n)) return null;
  for (const [use, re] of RULES) if (re.test(n)) return use;
  return null;
}

/** فضاء مكشوف لا سقف له (منور، حديقة، ساحة) */
export function isOpenToSky(name: string) {
  return /منور|حديقه|حديقة|ساحه|حوش|فناء|garden|yard|court|patio/.test(normalizeAr(name));
}

/** التصنيف الافتراضي للتشطيبات حسب الاستخدام — يعدّله المراجع لكل فضاء */
export function defaultFinishes(use: SpaceUse, openToSky: boolean): Finishes {
  if (use === "outdoor") return { floor: !openToSky, ceiling: !openToSky, walls: false, wallTiles: false, waterproof: false };
  if (use === "garage") return { floor: true, ceiling: true, walls: true, wallTiles: false, waterproof: false };
  if (use === "stairs") return { floor: false, ceiling: true, walls: true, wallTiles: false, waterproof: false };
  const wet = use === "bathroom";
  return { floor: true, ceiling: true, walls: true, wallTiles: wet || use === "kitchen", waterproof: wet };
}

/** عناوين مساقط الطوابق */
export function floorTitleIndex(raw: string): number | null {
  const n = normalizeAr(raw);
  if (!/طابق|دور|مسقط|floor|plan|level/.test(n)) return null;
  if (/ارضي|ground|الارض/.test(n)) return 0;
  if (/اول|first|1st/.test(n)) return 1;
  if (/ثاني|second|2nd/.test(n)) return 2;
  if (/ثالث|third|3rd/.test(n)) return 3;
  if (/سطح|roof/.test(n)) return 99;
  return null;
}

/** نصوص تدل على أن المسقط ليس مسقطاً أفقياً (واجهة، مقطع، موقع، إنشائي) */
export function isNonPlanTitle(raw: string) {
  return /واجه|مقطع|section|elevation|موقع عام|site|اساسات|foundation|تسليح|سقف|slab|كهرب|صحي|plumb|electr/.test(normalizeAr(raw));
}
