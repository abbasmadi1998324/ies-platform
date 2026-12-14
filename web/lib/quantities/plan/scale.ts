import type { QConfig } from "@/config/quantities";
import { angleDiff, dist, lineAngle, project } from "@/lib/plan/geom";
import { parseDimNumber, parseScale } from "@/lib/plan/text";
import type { Drawing, Pt, Seg } from "@/lib/plan/types";

/**
 * اكتشاف مقياس المخطط بثلاث طرق مستقلة، ثم مقارنتها:
 *  1. الأبعاد المكتوبة: كيانات DIMENSION في CAD، أو نصوص الأرقام في PDF مطابقةً بخطوط الأبعاد تحتها.
 *     نسبة (القيمة ÷ الطول بوحدات الرسم) لكل بُعد ⇐ أكبر عنقود متوافق ⇐ وتُستنتج وحدة الأبعاد (م/سم/ملم) من مقاديرها.
 *  2. مقياس الرسم المكتوب (1:100) — في PDF فقط (في CAD فضاء النموذج بالحجم الحقيقي فلا معنى له).
 *  3. وحدات ملف CAD ($INSUNITS).
 * الأولوية بهذا الترتيب، وإذا اختلفت الطرق بأكثر من التسامح يظهر تنبيه بالقيم كلها.
 * كل العتبات من config/quantities.ts (المجموعة plan). الثوابت هنا تحويل وحدات فقط.
 */

/** تحويل وحدات (ليس معاملات هندسية) */
const UNIT_M = { m: 1, cm: 0.01, mm: 0.001 } as const;
const METERS_PER_PT = 0.0254 / 72;
/** رموز $INSUNITS: 1 إنش، 2 قدم، 4 ملم، 5 سم، 6 م، 14 دسم */
const INSUNITS_M: Record<number, { m: number; label: string }> = {
  1: { m: 0.0254, label: "إنش" },
  2: { m: 0.3048, label: "قدم" },
  4: { m: 0.001, label: "مليمتر" },
  5: { m: 0.01, label: "سنتيمتر" },
  6: { m: 1, label: "متر" },
  14: { m: 0.1, label: "ديسيمتر" },
};
export type DimUnit = keyof typeof UNIT_M;
const unitLabels: Record<DimUnit, string> = { m: "بالمتر", cm: "بالسنتيمتر", mm: "بالمليمتر" };

export type ScaleMethod = "dimensions" | "scale-text" | "cad-units" | "manual";
export const scaleMethodLabels: Record<ScaleMethod, string> = {
  dimensions: "من الأبعاد المكتوبة",
  "scale-text": "من مقياس الرسم المكتوب",
  "cad-units": "من وحدات ملف CAD",
  manual: "معايرة يدوية بنقطتين",
};

export type DimPair = { a: Pt; b: Pt; value: number; len: number };

export type ScaleCandidate = {
  method: ScaleMethod;
  /** متر لكل وحدة رسم */
  metersPerUnit: number;
  detail: string;
  /** التحقق بالأبعاد المكتوبة: كم فُحص وكم توافق وأكبر خطأ نسبي */
  checks: { total: number; matched: number; maxErrPct: number | null };
  dimUnit?: DimUnit;
  /** نسبة الأبعاد المتوافقة (للطريقة الأولى والمعايرة اليدوية فقط)؛ null = لا يوجد ما يُقاس عليه */
  confidence: number | null;
};

export type ScaleDetection = {
  scanned: boolean;
  candidates: ScaleCandidate[];
  chosen: ScaleCandidate | null;
  /** أكبر فرق بين الطرق بالنسبة المئوية؛ null إذا وُجدت طريقة واحدة أو لا شيء */
  spreadPct: number | null;
  agree: boolean | null;
  /** الأبعاد المكتوبة المقروءة (تُعرض على المخطط) */
  dims: DimPair[];
  warnings: string[];
};

const pct = (x: number) => Math.round(x * 1000) / 10;

/** مطابقة نصوص الأرقام بخطوط الأبعاد: خط موازٍ لاتجاه النص، قريب منه عمودياً، ومركز النص ضمن امتداده */
export function matchDimensionTexts(d: Drawing, cfg: QConfig): DimPair[] {
  const P = cfg.plan;
  const nums = d.texts.map((t) => ({ t, v: parseDimNumber(t.s) })).filter((x): x is { t: Drawing["texts"][number]; v: number } => x.v !== null);
  if (!nums.length) return [];
  const minLen = Math.max(...nums.map((n) => n.t.h)) * P.dimMinLength.value;
  const cands = d.segs.filter((s) => !s.fill && dist(s.a, s.b) >= minLen);
  const out: DimPair[] = [];
  for (const { t, v } of nums) {
    const dirAng = ((t.rot % Math.PI) + Math.PI) % Math.PI;
    let best: { s: Seg; score: number } | null = null;
    for (const s of cands) {
      if (angleDiff(lineAngle(s.a, s.b), dirAng) > P.dimAngleTol.value) continue;
      const { t: k, off } = project(t.p, s.a, s.b);
      if (k < P.dimEdgeMargin.value || k > 1 - P.dimEdgeMargin.value) continue;
      const o = Math.abs(off);
      if (o > t.h * P.dimTextOffset.value) continue;
      const score = o / t.h + Math.abs(k - 1 / 2);
      if (!best || score < best.score) best = { s, score };
    }
    if (best) out.push({ a: best.s.a, b: best.s.b, value: v, len: dist(best.s.a, best.s.b) });
  }
  return out;
}

export function dimensionPairs(d: Drawing, cfg: QConfig): DimPair[] {
  const cad = d.dims.filter((x) => dist(x.a, x.b) > 0).map((x) => ({ a: x.a, b: x.b, value: x.value, len: dist(x.a, x.b) }));
  if (cad.length >= cfg.plan.dimMinCount.value) return cad;
  return d.kind === "cad" || d.kind === "pdf-vector" ? matchDimensionTexts(d, cfg) : [];
}

/** أكبر عنقود من النسب (بتسامح نسبي على المقياس اللوغاريتمي) */
function cluster(ratios: number[], tolPct: number) {
  if (!ratios.length) return null;
  const tol = Math.log(1 + tolPct / 100);
  const logs = ratios.map((r) => Math.log(r)).sort((a, b) => a - b);
  let best = { i: 0, j: 0 };
  let j = 0;
  for (let i = 0; i < logs.length; i++) {
    while (j < logs.length && logs[j] - logs[i] <= 2 * tol) j++;
    if (j - i > best.j - best.i) best = { i, j };
  }
  const members = logs.slice(best.i, best.j);
  return { ratio: Math.exp(members[Math.floor(members.length / 2)]), count: members.length };
}

/** الوحدة التي تجعل الأبعاد مقادير معقولة لمسقط بيت */
export function guessDimUnit(values: number[], cfg: QConfig): DimUnit | null {
  if (!values.length) return null;
  const P = cfg.plan;
  const med = [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
  const score = (u: DimUnit) => {
    const k = UNIT_M[u];
    const inRange = values.filter((v) => v * k >= P.plausibleMin.value && v * k <= P.plausibleMax.value).length;
    const medOk = med * k >= P.plausibleMedMin.value && med * k <= P.plausibleMedMax.value;
    return inRange + (medOk ? values.length / 2 : 0);
  };
  const best = (Object.keys(UNIT_M) as DimUnit[]).map((u) => [u, score(u)] as const).sort((a, b) => b[1] - a[1])[0];
  return best[1] > 0 ? best[0] : null;
}

/** التحقق من مقياس بالأبعاد المكتوبة (بأي وحدة من م/سم/ملم) */
export function verifyWithDims(mpu: number, dims: DimPair[], cfg: QConfig, unit?: DimUnit) {
  let matched = 0;
  let maxErr: number | null = null;
  const units = unit ? [unit] : (Object.keys(UNIT_M) as DimUnit[]);
  for (const p of dims) {
    let bestErr: number | null = null;
    for (const u of units) {
      const err = Math.abs((p.len * mpu) / (p.value * UNIT_M[u]) - 1) * 100;
      if (bestErr === null || err < bestErr) bestErr = err;
    }
    if (bestErr !== null && bestErr <= cfg.plan.dimMatchTol.value) {
      matched++;
      maxErr = Math.max(maxErr ?? 0, bestErr);
    }
  }
  return { total: dims.length, matched, maxErrPct: maxErr === null ? null : Math.round(maxErr * 10) / 10 };
}

export function detectScale(d: Drawing, cfg: QConfig): ScaleDetection {
  const P = cfg.plan;
  const warnings: string[] = [];
  const scanned = d.kind === "pdf-raster" || d.kind === "image";
  if (scanned) {
    warnings.push(
      d.kind === "pdf-raster"
        ? "الصفحة ممسوحة ضوئياً (صورة بلا خطوط متجهة): لا يمكن قراءة الأبعاد أو المقياس آلياً. عايِر المخطط يدوياً بنقطتين على بُعد معروف."
        : "الملف صورة: لا يمكن قراءة المقياس آلياً. عايِر المخطط يدوياً بنقطتين على بُعد معروف.",
    );
    return { scanned, candidates: [], chosen: null, spreadPct: null, agree: null, dims: [], warnings };
  }

  const dims = dimensionPairs(d, cfg);
  const candidates: ScaleCandidate[] = [];

  // 1. الأبعاد المكتوبة
  if (dims.length >= P.dimMinCount.value) {
    const c = cluster(
      dims.map((p) => p.value / p.len),
      P.dimClusterTol.value,
    );
    if (c && c.count >= P.dimMinCount.value && (c.count / dims.length) * 100 >= P.dimMinShare.value) {
      const inCluster = dims.filter((p) => Math.abs(p.value / p.len / c.ratio - 1) * 100 <= P.dimMatchTol.value);
      const unit = guessDimUnit(
        inCluster.map((p) => p.value),
        cfg,
      );
      if (unit) {
        const mpu = c.ratio * UNIT_M[unit];
        const checks = verifyWithDims(mpu, dims, cfg, unit);
        const share = checks.matched / dims.length;
        candidates.push({
          method: "dimensions",
          metersPerUnit: mpu,
          dimUnit: unit,
          checks,
          confidence: Math.round(share * 100) / 100,
          detail:
            `${d.dims.length >= P.dimMinCount.value ? "أبعاد ملف CAD" : "أبعاد مكتوبة طوبقت مع خطوطها"}: ${checks.matched} من ${dims.length} متوافقة مع مقياس واحد (الأبعاد ${unitLabels[unit]})` +
            (checks.maxErrPct !== null ? `، أكبر خطأ ${checks.maxErrPct}%` : "") +
            ".",
        });
        if (share * 100 < P.dimGoodShare.value) warnings.push(`${dims.length - checks.matched} من الأبعاد المكتوبة لا تتوافق مع المقياس — قد تكون أبعاداً معدّلة يدوياً أو أرقاماً ليست أبعاداً. أكّد المقياس بمعايرة يدوية.`);
      }
    }
  }

  // 2. مقياس الرسم المكتوب (PDF فقط)
  if (d.unit === "pt") {
    const found = new Map<number, number>();
    for (const t of d.texts) {
      const n = parseScale(t.s);
      if (n) found.set(n, (found.get(n) ?? 0) + 1);
    }
    if (found.size) {
      const [n] = [...found.entries()].sort((a, b) => b[1] - a[1])[0];
      const mpu = METERS_PER_PT * n;
      candidates.push({
        method: "scale-text",
        metersPerUnit: mpu,
        checks: verifyWithDims(mpu, dims, cfg),
        confidence: null,
        detail: `المقياس المكتوب 1:${n}` + (found.size > 1 ? ` (وُجدت مقاييس أخرى: ${[...found.keys()].filter((k) => k !== n).map((k) => `1:${k}`).join("، ")})` : "") + ". يصحّ فقط إذا طُبع الـ PDF بمقياسه الأصلي.",
      });
    }
  }

  // 3. وحدات CAD
  if (d.unit === "cad" && d.insUnits && INSUNITS_M[d.insUnits]) {
    const u = INSUNITS_M[d.insUnits];
    candidates.push({ method: "cad-units", metersPerUnit: u.m, checks: verifyWithDims(u.m, dims, cfg), confidence: null, detail: `وحدة الرسم في رأس الملف: ${u.label}. كثير من الملفات تضبطها خطأ، فلا تُعتمد وحدها إلا إذا وافقتها الأبعاد.` });
  }

  const chosen = candidates[0] ?? null;
  let spreadPct: number | null = null;
  let agree: boolean | null = null;
  if (chosen && candidates.length > 1) {
    spreadPct = pct(Math.max(...candidates.map((c) => Math.abs(c.metersPerUnit / chosen.metersPerUnit - 1))));
    agree = spreadPct <= P.agreementTol.value;
    if (!agree) {
      warnings.push(
        "طرق اكتشاف المقياس غير متفقة: " +
          candidates.map((c) => `${scaleMethodLabels[c.method]} (1 م = ${fmtUnits(1 / c.metersPerUnit)} وحدة رسم)`).join("، ") +
          `. اعتُمدت «${scaleMethodLabels[chosen.method]}». تحقّق بقياس بُعد معروف أو عايِر يدوياً.`,
      );
    }
  }
  if (!chosen) warnings.push("لم يُعثر على أبعاد مكتوبة كافية أو مقياس رسم أو وحدات ملف: عايِر المخطط يدوياً بنقطتين على بُعد معروف.");
  else if (chosen.method !== "dimensions") warnings.push(`المقياس ${scaleMethodLabels[chosen.method]} ولم يُتحقق منه بأبعاد مكتوبة كافية: أكّده بقياس بُعد معروف.`);
  return { scanned, candidates, chosen, spreadPct, agree, dims, warnings };
}

/** معايرة يدوية: نقطتان والمسافة الحقيقية بينهما، مع التحقق بالأبعاد المكتوبة إن وُجدت */
export function manualScale(d: Drawing, a: Pt, b: Pt, meters: number, cfg: QConfig): ScaleCandidate | null {
  const L = dist(a, b);
  if (!(L > 0) || !(meters > 0)) return null;
  const mpu = meters / L;
  const dims = d.kind === "pdf-raster" || d.kind === "image" ? [] : dimensionPairs(d, cfg);
  const checks = verifyWithDims(mpu, dims, cfg);
  return {
    method: "manual",
    metersPerUnit: mpu,
    checks,
    confidence: dims.length ? Math.round((checks.matched / dims.length) * 100) / 100 : null,
    detail: `${fmtUnits(meters)} م بين نقطتين` + (dims.length ? `؛ ${checks.matched} من ${dims.length} بُعداً مكتوباً يتوافق معها.` : "."),
  };
}

/** مسافة بالمتر بين نقطتين بوحدات الرسم */
export const measure = (a: Pt, b: Pt, mpu: number) => dist(a, b) * mpu;

function fmtUnits(v: number) {
  const r = Number(v.toPrecision(4));
  return String(r);
}
