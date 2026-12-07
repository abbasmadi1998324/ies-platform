import type { Calibration, Drawing, Pt, Seg } from "../types";
import { angleDiff, dist, lineAngle, project } from "../geom";
import { parseDimNumber, parseScale } from "../text";

/**
 * معايرة المخطط: إيجاد «متر لكل وحدة رسم» والتحقق منه بالأبعاد المكتوبة.
 *
 * الأولوية:
 *  1. أبعاد CAD (كيانات DIMENSION): القيمة المعروضة ÷ المسافة الهندسية — وتُستنتج وحدة الأبعاد (م/سم/ملم) من مقاديرها.
 *  2. نصوص الأبعاد في PDF المتجهي: كل رقم يُطابق خط البعد الموازي له تحته ⇐ نسبة القيمة إلى الطول، ثم نأخذ العنقود الأكبر.
 *  3. مقياس رسم مكتوب (1:100) — في PDF فقط، ويحتاج تأكيداً لأن الطباعة إلى PDF قد تغيّر المقياس.
 *  4. لا شيء ⇐ metersPerUnit = null ويُطلب من المستخدم خط معايرة يدوي.
 */

const DIM_UNIT: Record<"m" | "cm" | "mm", number> = { m: 1, cm: 0.01, mm: 0.001 };

/** أي وحدة تجعل الأبعاد مقادير معقولة لمسقط بيت (غالبيتها بين 0.5 و 30 م)؟ */
function guessDimUnit(values: number[]): "m" | "cm" | "mm" | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const med = sorted[Math.floor(sorted.length / 2)];
  const score = (u: "m" | "cm" | "mm") => values.filter((v) => v * DIM_UNIT[u] >= 0.3 && v * DIM_UNIT[u] <= 40).length + (med * DIM_UNIT[u] >= 0.8 && med * DIM_UNIT[u] <= 12 ? values.length / 2 : 0);
  const best = (["m", "cm", "mm"] as const).map((u) => [u, score(u)] as const).sort((a, b) => b[1] - a[1])[0];
  return best[1] > 0 ? best[0] : null;
}

/** أكبر عنقود من النسب (بتسامح نسبي) ⇐ الوسيط وعدد الأعضاء */
function cluster(ratios: number[], tol = 0.025) {
  if (!ratios.length) return null;
  const logs = ratios.map((r) => Math.log(r)).sort((a, b) => a - b);
  let best = { i: 0, j: 0 };
  let j = 0;
  for (let i = 0; i < logs.length; i++) {
    while (j < logs.length && logs[j] - logs[i] <= 2 * tol) j++;
    if (j - i > best.j - best.i) best = { i, j };
  }
  const members = logs.slice(best.i, best.j);
  const med = Math.exp(members[Math.floor(members.length / 2)]);
  return { ratio: med, count: members.length };
}

export type DimMatch = { value: number; seg: Seg; text: Pt; len: number };

/**
 * مطابقة نصوص الأبعاد مع خطوطها في PDF المتجهي (أو CAD بلا كيانات DIMENSION):
 * خط موازٍ لاتجاه النص، قريب منه عمودياً، ويقع مركز النص ضمن امتداده.
 */
export function matchDimensionTexts(d: Drawing): DimMatch[] {
  const nums = d.texts.map((t) => ({ t, v: parseDimNumber(t.s) })).filter((x) => x.v !== null) as { t: Drawing["texts"][number]; v: number }[];
  if (!nums.length) return [];
  const out: DimMatch[] = [];
  const minLen = Math.max(...nums.map((n) => n.t.h)) * 1.5;
  const cands = d.segs.filter((s) => !s.fill && dist(s.a, s.b) >= minLen);
  for (const { t, v } of nums) {
    const dirAng = ((t.rot % Math.PI) + Math.PI) % Math.PI;
    let best: { s: Seg; score: number } | null = null;
    for (const s of cands) {
      if (angleDiff(lineAngle(s.a, s.b), dirAng) > 0.03) continue;
      const { t: k, off } = project(t.p, s.a, s.b);
      if (k < 0.05 || k > 0.95) continue;
      const o = Math.abs(off);
      // النص فوق خط البعد أو مقطوع به (مسافة ≤ 1.6 ارتفاع النص)
      if (o > t.h * 1.6) continue;
      const score = o / t.h + Math.abs(k - 0.5);
      if (!best || score < best.score) best = { s, score };
    }
    if (best) out.push({ value: v, seg: best.s, text: t.p, len: dist(best.s.a, best.s.b) });
  }
  return out;
}

export function calibrate(d: Drawing): { calibration: Calibration; dimSegs: Set<Seg> } {
  const dimSegs = new Set<Seg>();
  const none = (note: string): Calibration => ({ metersPerUnit: null, method: "none", dimUnit: null, checks: { total: 0, matched: 0, maxErrPct: null }, status: "pending", note });

  if (d.kind === "image" || d.kind === "pdf-raster") {
    return { calibration: none("مخطط مصوّر: حدّد خط معايرة بطول معروف (بُعد مكتوب على المخطط) ليُحسب المقياس."), dimSegs };
  }

  // 1. أبعاد CAD
  const cadDims = d.dims.filter((x) => dist(x.a, x.b) > 0);
  // 2. نصوص الأبعاد
  const matches = matchDimensionTexts(d);

  const pairs: { value: number; len: number }[] = cadDims.length >= 3 ? cadDims.map((x) => ({ value: x.value, len: dist(x.a, x.b) })) : matches.map((m) => ({ value: m.value, len: m.len }));
  const method: Calibration["method"] = cadDims.length >= 3 ? "cad-dimensions" : "dimension-text";

  if (pairs.length >= 3) {
    const c = cluster(pairs.map((p) => p.value / p.len));
    const total = pairs.length;
    if (c && c.count >= 3 && c.count / total >= 0.4) {
      const inCluster = pairs.filter((p) => Math.abs(p.value / p.len / c.ratio - 1) <= 0.03);
      // خطوط الأبعاد المتوافقة فقط تُستبعد من تحليل الجدران
      for (const m of matches) if (Math.abs(m.value / m.len / c.ratio - 1) <= 0.03) dimSegs.add(m.seg);
      const unit = guessDimUnit(inCluster.map((p) => p.value));
      if (unit) {
        const mpu = c.ratio * DIM_UNIT[unit];
        const errs = inCluster.map((p) => Math.abs((p.len * c.ratio) / p.value - 1) * 100);
        const confidence = Math.round((c.count / total) * 100) / 100;
        return {
          calibration: {
            metersPerUnit: mpu,
            method,
            dimUnit: unit,
            checks: { total, matched: c.count, maxErrPct: errs.length ? Math.round(Math.max(...errs) * 10) / 10 : null },
            status: c.count / total >= 0.8 ? "approved" : "pending",
            note:
              (method === "cad-dimensions" ? `من ${total} بُعداً في ملف CAD` : `من ${total} بُعداً مكتوباً طوبق مع خطوطه`) +
              `: ${c.count} متوافقة مع مقياس واحد (الأبعاد ${unit === "m" ? "بالمتر" : unit === "cm" ? "بالسنتيمتر" : "بالمليمتر"}).` +
              (c.count < total ? ` ${total - c.count} بُعداً لا يتوافق — راجعها (قد تكون أبعاداً معدّلة يدوياً أو نصوصاً ليست أبعاداً).` : "") +
              (confidence < 0.8 ? " نسبة التوافق منخفضة: أكّد المعايرة بخط مرجعي." : ""),
          },
          dimSegs,
        };
      }
    }
  }

  // 3. مقياس مكتوب في PDF
  if (d.unit === "pt") {
    for (const t of d.texts) {
      const n = parseScale(t.s);
      if (n)
        return {
          calibration: {
            metersPerUnit: (0.0254 / 72) * n,
            method: "scale-text",
            dimUnit: null,
            scaleText: `1:${n}`,
            checks: { total: 0, matched: 0, maxErrPct: null },
            status: "pending",
            note: `مقياس الرسم المكتوب 1:${n}. لم يُتحقق منه بأبعاد مكتوبة — قد يتغير المقياس عند الطباعة إلى PDF، فأكّده بخط مرجعي.`,
          },
          dimSegs,
        };
    }
  }

  // 4. وحدات CAD وحدها لا تكفي (كثير من الملفات تضبط $INSUNITS خطأ) ⇐ نطلب المعايرة
  return { calibration: none("لم يُعثر على أبعاد مكتوبة كافية أو مقياس رسم: حدّد خط معايرة بطول معروف."), dimSegs };
}

/** معايرة يدوية: نقطتان والمسافة الحقيقية بالمتر، مع التحقق بالأبعاد المكتوبة إن وُجدت */
export function manualCalibration(d: Drawing, a: Pt, b: Pt, meters: number): Calibration {
  const L = dist(a, b);
  const mpu = meters / L;
  const matches = d.kind === "pdf-vector" || d.kind === "cad" ? matchDimensionTexts(d) : [];
  const cadDims = d.dims;
  const pairs = cadDims.length >= 3 ? cadDims.map((x) => ({ value: x.value, len: dist(x.a, x.b) })) : matches.map((m) => ({ value: m.value, len: m.len }));
  let matched = 0;
  let maxErr: number | null = null;
  for (const p of pairs) {
    for (const u of ["m", "cm", "mm"] as const) {
      const err = Math.abs((p.len * mpu) / (p.value * DIM_UNIT[u]) - 1) * 100;
      if (err <= 3) {
        matched++;
        maxErr = Math.max(maxErr ?? 0, err);
        break;
      }
    }
  }
  return {
    metersPerUnit: mpu,
    method: "manual",
    dimUnit: null,
    checks: { total: pairs.length, matched, maxErrPct: maxErr === null ? null : Math.round(maxErr * 10) / 10 },
    reference: { a, b, meters },
    status: "approved",
    note: `معايرة يدوية: ${meters} م بين نقطتين.` + (pairs.length ? ` ${matched} من ${pairs.length} بُعداً مكتوباً يتوافق معها.` : ""),
  };
}
