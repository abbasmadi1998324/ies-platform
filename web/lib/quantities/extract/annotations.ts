import { CM_PER_M, MM_PER_M } from "../core";
import { normalizeAr, parseDimNumber } from "@/lib/plan/text";
import type { Pt, Txt } from "@/lib/plan/types";
import type { Ctx } from "./lines";

/**
 * قراءة النصوص: رموز الفتحات (D1، W2، ب1، ش1)، جدول الأبواب والشبابيك، والمناسيب (+3.20).
 */

export type CodeKind = "door" | "window";
export type CodeText = { code: string; kind: CodeKind; p: Pt; h: number; rot: number; txt: Txt };

/** رمز فتحة: D1 / D-1 / W2 / V1 / ب1 / ش1 */
const CODE_RE = /^(d|w|v|ب|ش)\s*[-.]?\s*(\d{1,3})$/;

export function parseCode(raw: string): { code: string; kind: CodeKind } | null {
  const s = normalizeAr(raw).replace(/\s+/g, "");
  const m = s.match(CODE_RE);
  if (!m) return null;
  const letter = m[1];
  const kind: CodeKind = letter === "d" || letter === "ب" ? "door" : "window";
  const prefix = letter === "ب" || letter === "ش" ? letter : letter.toUpperCase();
  return { code: `${prefix}${Number(m[2])}`, kind };
}

export function codeTexts(texts: Txt[]): CodeText[] {
  const out: CodeText[] = [];
  for (const t of texts) {
    const c = parseCode(t.s);
    if (c) out.push({ ...c, p: t.p, h: t.h, rot: t.rot, txt: t });
  }
  return out;
}

/** تحويل وحدات (ليس معاملات هندسية) */
const MM = 1 / MM_PER_M;
const CM = 1 / CM_PER_M;
/** تحويل بُعد مكتوب في جدول إلى متر حسب مقداره (ملم/سم/م) */
export function tableMeters(v: number, x: Ctx) {
  if (v >= x.X.tableMmMin.value) return v * MM;
  if (v >= x.X.tableCmMin.value) return v * CM;
  return v;
}

/** «0.9×2.1» بترتيبها الأصلي (العرض ثم الارتفاع) */
export function parseOrderedPair(raw: string): [number, number] | null {
  const s = normalizeAr(raw).replace(/٫/g, ".").replace(/\s/g, "");
  const m = s.match(/^(\d{1,4}(?:[.,]\d{1,3})?)[x×*](\d{1,4}(?:[.,]\d{1,3})?)$/);
  if (!m) return null;
  const a = Number(m[1].replace(",", "."));
  const b = Number(m[2].replace(",", "."));
  return a > 0 && b > 0 ? [a, b] : null;
}

export type ScheduleRow = { code: string; kind: CodeKind; width: number; height: number; p: Pt; text: string };

/**
 * جدول الفتحات: صف = رمز + أبعاده على السطر نفسه (نص «0.9×2.1» أو رقمان: الأقرب للرمز هو العرض).
 * يُقبل الجدول فقط إذا اصطفت رموز صفين أو أكثر عمودياً — حتى لا يُعتبر رمز في المسقط بجانب بُعدٍ صفاً.
 */
export function readSchedule(texts: Txt[], codes: CodeText[], x: Ctx): { rows: ScheduleRow[]; conflicts: string[] } {
  const { X, cfg } = x;
  const rows: (ScheduleRow & { h: number; rot: number })[] = [];
  for (const c of codes) {
    const dx = Math.cos(c.rot);
    const dy = Math.sin(c.rot);
    const same = texts
      .filter((t) => t !== c.txt)
      .map((t) => {
        const vx = t.p.x - c.p.x;
        const vy = t.p.y - c.p.y;
        return { t, along: Math.abs(vx * dx + vy * dy), off: Math.abs(-vx * dy + vy * dx) };
      })
      .filter((r) => r.off <= c.h * X.rowTol.value && r.along <= c.h * X.rowReach.value)
      .sort((a, b) => a.along - b.along);
    let pair: [number, number] | null = null;
    let text = "";
    for (const r of same) {
      if (parseCode(r.t.s)) break; // صف آخر على السطر نفسه
      const p = parseOrderedPair(r.t.s);
      if (p) {
        pair = [tableMeters(p[0], x), tableMeters(p[1], x)];
        text = r.t.s;
        break;
      }
    }
    if (!pair) {
      const nums: { v: number; s: string }[] = [];
      for (const r of same) {
        if (parseCode(r.t.s)) break;
        const v = parseDimNumber(r.t.s);
        if (v === null) continue;
        const m = tableMeters(v, x);
        if (m >= X.windowMin.value && m <= cfg.openings.mainDoorHeight.max) nums.push({ v: m, s: r.t.s });
        if (nums.length === 2) break;
      }
      if (nums.length === 2) {
        pair = [nums[0].v, nums[1].v];
        text = `${nums[0].s} / ${nums[1].s}`;
      }
    }
    if (pair) rows.push({ code: c.code, kind: c.kind, width: pair[0], height: pair[1], p: c.p, text, h: c.h, rot: c.rot });
  }
  // اصطفاف الرموز في عمود: رمز صف آخر على سطر مختلف لكن بالموقع نفسه على اتجاه السطر
  const aligned = rows.filter((r) =>
    rows.some((o) => {
      if (o === r) return false;
      const vx = o.p.x - r.p.x;
      const vy = o.p.y - r.p.y;
      const along = Math.abs(vx * Math.cos(r.rot) + vy * Math.sin(r.rot));
      const off = Math.abs(-vx * Math.sin(r.rot) + vy * Math.cos(r.rot));
      return along <= r.h * X.colTol.value && off > r.h * X.rowTol.value;
    }),
  );
  const byCode = new Map<string, ScheduleRow>();
  const conflicts: string[] = [];
  for (const r of aligned) {
    const prev = byCode.get(r.code);
    if (prev && (Math.abs(prev.width - r.width) > 0 || Math.abs(prev.height - r.height) > 0)) conflicts.push(r.code);
    if (!prev) byCode.set(r.code, { code: r.code, kind: r.kind, width: r.width, height: r.height, p: r.p, text: r.text });
  }
  return { rows: [...byCode.values()], conflicts };
}

export type Level = { value: number; text: string; p: Pt };

/** المناسيب: «+3.20» «-0.45» «±0.00» «0.00+» */
export function readLevels(texts: Txt[], x: Ctx): Level[] {
  const out: Level[] = [];
  for (const t of texts) {
    const s = normalizeAr(t.s).replace(/٫/g, ".").replace(/\s/g, "").replace("+/-", "±").replace("+-", "±");
    const m1 = s.match(/^([+\-±])(\d{1,2}[.,]\d{2,3})$/);
    const m2 = s.match(/^(\d{1,2}[.,]\d{2,3})([+\-±])$/);
    const sign = m1?.[1] ?? m2?.[2];
    const num = m1?.[2] ?? m2?.[1];
    if (!sign || !num) continue;
    const v = Number(num.replace(",", ".")) * (sign === "-" ? -1 : 1);
    if (sign === "±" && v !== 0) continue;
    if (v < x.X.levelMin.value || v > x.X.levelMax.value) continue;
    out.push({ value: v, text: t.s, p: t.p });
  }
  return out;
}

/** نص يصلح اسماً لغرفة: فيه حروف، وليس رمز فتحة أو بُعداً أو منسوباً أو مقياساً */
export function isNameText(s: string) {
  const n = normalizeAr(s);
  if (!/[a-z؀-ۿ]/.test(n)) return false;
  if (parseCode(s)) return false;
  if (/^\d|[x×*]\d|1[:/]\d/.test(n)) return false;
  return true;
}
