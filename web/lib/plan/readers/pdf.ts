import type { Arc, Drawing, Pt, Seg, Txt } from "../types";
import { bboxOf, dist } from "../geom";
import { polylineArcs } from "../polyarcs";
import { cleanText } from "../text";

/**
 * قارئ PDF عبر pdf.js (Apache-2.0):
 * - PDF متجهي: يستخرج الخطوط والأقواس (المنحنيات الدائرية) والنصوص بمواقعها، بإحداثيات الصفحة (نقطة، y للأسفل).
 * - PDF مصوّر (مسح ضوئي أو صورة مُدرجة): لا خطوط متجهة ⇐ يُعاد نوع pdf-raster مع صورة الصفحة للمعايرة والتتبع اليدوي.
 * يقرأ صفحة واحدة في كل مرة (opts.page، الافتراضي 1) ويعيد عدد صفحات الملف.
 * opts.minVectorSegs: أقل عدد خطوط ليُعتبر الملف متجهياً (من الإعدادات؛ الافتراضي 40 كما كان).
 */

type Any = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type M = [number, number, number, number, number, number];
const mul = (m: M, n: M): M => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
const ap = (m: M, x: number, y: number): Pt => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });

/** دائرة تمر بثلاث نقاط */
function circle3(a: Pt, b: Pt, c: Pt) {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < 1e-9) return null;
  const a2 = a.x * a.x + a.y * a.y;
  const b2 = b.x * b.x + b.y * b.y;
  const c2 = c.x * c.x + c.y * c.y;
  const x = (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d;
  const y = (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d;
  return { c: { x, y }, r: dist({ x, y }, a) };
}
const bez = (p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt => {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
};
const norm = (a: number) => {
  let x = a % (2 * Math.PI);
  if (x < 0) x += 2 * Math.PI;
  return x;
};

export async function readPdf(
  bytes: Uint8Array,
  opts: { page?: number; minVectorSegs?: number } = {},
): Promise<{ drawing: Drawing; pageImage?: { width: number; height: number; rgba: Uint8Array } }> {
  const pdfjs = (await import("pdfjs-dist/legacy/build/pdf.mjs")) as Any;
  const { OPS } = pdfjs;
  const task = pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 });
  const doc = await task.promise;
  const warnings: string[] = [];
  const pageNo = Math.min(Math.max(1, Math.floor(opts.page ?? 1)), doc.numPages);
  const page = await doc.getPage(pageNo);
  const vp = page.getViewport({ scale: 1 });
  const V = vp.transform as M;
  const ops = await page.getOperatorList();

  const segs: Seg[] = [];
  const fills: Pt[][] = [];
  const arcs: Arc[] = [];
  let images = 0;
  let largestImage: { id: string; area: number; ctm: M } | null = null;
  let ctm: M = [1, 0, 0, 1, 0, 0];
  const stack: M[] = [];
  /** لون التعبئة الحالي: التعبئة البيضاء (أو شبه البيضاء) قناع يغطي ما تحته (أثاث، خلفية نص) وليست تهشير جدران */
  let whiteFill = false;
  const fillStack: boolean[] = [];
  const isWhite = (args: unknown): boolean => {
    const a = args as unknown[] | undefined;
    if (!a) return false;
    let r: number, g: number, b: number;
    if (typeof a[0] === "string" && /^#[0-9a-f]{6}$/i.test(a[0])) {
      const h = a[0];
      r = parseInt(h.slice(1, 3), 16);
      g = parseInt(h.slice(3, 5), 16);
      b = parseInt(h.slice(5, 7), 16);
    } else if (a.length >= 3 && a.slice(0, 3).every((v) => typeof v === "number")) {
      [r, g, b] = a as number[];
      if (r <= 1 && g <= 1 && b <= 1) [r, g, b] = [r * 255, g * 255, b * 255];
    } else return false;
    return r > 235 && g > 235 && b > 235;
  };
  const PAINT = new Set([OPS.stroke, OPS.closeStroke, OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
  const FILL = new Set([OPS.fill, OPS.eoFill]);

  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i];
    const args = ops.argsArray[i];
    if (fn === OPS.save) {
      stack.push(ctm);
      fillStack.push(whiteFill);
    } else if (fn === OPS.restore) {
      ctm = stack.pop() ?? ctm;
      whiteFill = fillStack.pop() ?? whiteFill;
    } else if (fn === OPS.setFillRGBColor) whiteFill = isWhite(args);
    else if (fn === OPS.setFillGray) whiteFill = Array.isArray(args) && typeof args[0] === "number" && args[0] > 0.92;
    else if (fn === OPS.transform) ctm = mul(ctm, args as M);
    else if (fn === OPS.paintFormXObjectBegin) {
      stack.push(ctm);
      if (args?.[0]) ctm = mul(ctm, args[0] as M);
    } else if (fn === OPS.paintFormXObjectEnd) ctm = stack.pop() ?? ctm;
    else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintImageMaskXObject) {
      images++;
      const full = mul(V, ctm);
      const a = Math.abs(full[0] * full[3] - full[1] * full[2]);
      if (fn === OPS.paintImageXObject && (!largestImage || a > largestImage.area)) largestImage = { id: args[0], area: a, ctm: full };
    } else if (fn === OPS.constructPath) {
      const [paintOp, data] = args as [number, (Float32Array | number[])[]];
      if (!PAINT.has(paintOp)) continue;
      // التعبئة البيضاء بلا حدود: قناع لا يُرسم منه شيء مرئي، فلا نعدّ حوافه خطوطاً
      if (FILL.has(paintOp) && whiteFill) continue;
      const fill = FILL.has(paintOp) && !whiteFill;
      const T = mul(V, ctm);
      const path = data?.[0];
      if (!path) continue;
      let cur: Pt | null = null;
      let start: Pt | null = null;
      let k = 0;
      let poly: Pt[] = [];
      const flushPoly = () => {
        if (fill && poly.length >= 3) fills.push(poly);
        poly = [];
      };
      // أقواس متتالية من المنحنيات (AutoCAD يقسم القوس إلى منحنيات ≤ 90°)
      let pending: { c: Pt; r: number; a0: number; a1: number } | null = null;
      const flushArc = () => {
        if (pending) arcs.push(pending);
        pending = null;
      };
      while (k < path.length) {
        const op = path[k++];
        if (op === 0) {
          flushArc();
          flushPoly();
          cur = ap(T, path[k], path[k + 1]);
          start = cur;
          poly.push(cur);
          k += 2;
        } else if (op === 1) {
          flushArc();
          const p = ap(T, path[k], path[k + 1]);
          k += 2;
          if (cur) segs.push({ a: cur, b: p, ...(fill ? { fill } : {}) });
          cur = p;
          poly.push(p);
        } else if (op === 2) {
          const c1 = ap(T, path[k], path[k + 1]);
          const c2 = ap(T, path[k + 2], path[k + 3]);
          const p3 = ap(T, path[k + 4], path[k + 5]);
          k += 6;
          if (cur) {
            const mid = bez(cur, c1, c2, p3, 0.5);
            const circ = circle3(cur, mid, p3);
            const ok =
              circ &&
              circ.r > 0 &&
              Math.abs(dist(bez(cur, c1, c2, p3, 0.25), circ.c) - circ.r) < circ.r * 0.02 &&
              Math.abs(dist(bez(cur, c1, c2, p3, 0.75), circ.c) - circ.r) < circ.r * 0.02;
            if (ok && circ) {
              let a0 = Math.atan2(cur.y - circ.c.y, cur.x - circ.c.x);
              let a1 = Math.atan2(p3.y - circ.c.y, p3.x - circ.c.x);
              const am = Math.atan2(mid.y - circ.c.y, mid.x - circ.c.x);
              // نرتب الزوايا بحيث يكون القوس من a0 إلى a1 تصاعدياً ويمر بالمنتصف
              if (norm(am - a0) > norm(a1 - a0)) [a0, a1] = [a1, a0];
              const P = pending as { c: Pt; r: number; a0: number; a1: number } | null;
              if (P && dist(P.c, circ.c) < circ.r * 0.03 && Math.abs(P.r - circ.r) < circ.r * 0.03) {
                if (Math.abs(norm(a0 - P.a1)) < 0.05 || Math.abs(norm(a0 - P.a1) - 2 * Math.PI) < 0.05) P.a1 = a1;
                else if (Math.abs(norm(P.a0 - a1)) < 0.05 || Math.abs(norm(P.a0 - a1) - 2 * Math.PI) < 0.05) P.a0 = a0;
                else {
                  flushArc();
                  pending = { c: circ.c, r: circ.r, a0, a1 };
                }
              } else {
                flushArc();
                pending = { c: circ.c, r: circ.r, a0, a1 };
              }
            } else flushArc();
          }
          cur = p3;
          poly.push(p3);
        } else if (op === 3) {
          // منحنى تربيعي: نقطة تحكم + نهاية (نادر في مخرجات CAD)
          flushArc();
          cur = ap(T, path[k + 2], path[k + 3]);
          k += 4;
        } else if (op === 4) {
          flushArc();
          if (cur && start && (cur.x !== start.x || cur.y !== start.y)) segs.push({ a: cur, b: start, ...(fill ? { fill } : {}) });
          cur = start;
          flushPoly();
        } else break;
      }
      flushArc();
      flushPoly();
    }
  }

  const tc = await page.getTextContent();
  const texts: Txt[] = [];
  for (const it of tc.items as Any[]) {
    const s = cleanText(it.str ?? "");
    if (!s) continue;
    const t = it.transform as M;
    const h = Math.hypot(t[2], t[3]) || it.height || 1;
    const rotPdf = Math.atan2(t[1], t[0]);
    const dir = { x: Math.cos(rotPdf), y: Math.sin(rotPdf) };
    const up = { x: -dir.y, y: dir.x };
    const w = it.width || s.length * h * 0.5;
    const cx = t[4] + dir.x * (w / 2) + up.x * (h * 0.35);
    const cy = t[5] + dir.y * (w / 2) + up.y * (h * 0.35);
    const p = ap(V, cx, cy);
    const p2 = ap(V, cx + dir.x, cy + dir.y);
    texts.push({ s, p, h, rot: Math.atan2(p2.y - p.y, p2.x - p.x) });
  }

  const pts = [...segs.flatMap((s) => [s.a, s.b]), ...texts.map((t) => t.p)];
  const vectorRich = segs.length >= (opts.minVectorSegs ?? 40);
  const isRaster = !vectorRich && images > 0;
  // أقواس الأبواب المرسومة كمضلعات قصيرة (لا منحنيات)
  if (!isRaster && segs.length) {
    const bb = bboxOf(segs.flatMap((s) => [s.a, s.b]));
    arcs.push(...polylineArcs(segs, Math.hypot(bb.x1 - bb.x0, bb.y1 - bb.y0) * 0.012));
  }
  const drawing: Drawing = {
    kind: isRaster ? "pdf-raster" : "pdf-vector",
    unit: "pt",
    segs: isRaster ? [] : segs,
    fills: isRaster ? [] : fills,
    arcs: isRaster ? [] : arcs,
    texts,
    dims: [],
    blocks: [],
    bbox: pts.length && !isRaster ? bboxOf(pts) : { x0: 0, y0: 0, x1: vp.width, y1: vp.height },
    warnings,
    pages: doc.numPages,
    page: pageNo,
  };

  // PDF مصوّر: نستخرج أكبر صورة كخلفية للمعايرة والتتبع اليدوي
  let pageImage: { width: number; height: number; rgba: Uint8Array } | undefined;
  if (isRaster && largestImage) {
    try {
      const img = (await new Promise((resolve) => page.objs.get(largestImage!.id, resolve))) as Any;
      if (img?.data && img.width && img.height) {
        const n = img.width * img.height;
        const src: Uint8Array = img.data;
        const rgba = new Uint8Array(n * 4);
        const ch = src.length / n;
        const rowBytes = Math.ceil(img.width / 8);
        for (let i = 0; i < n; i++) {
          if (img.kind === 1) {
            // صورة ثنائية مضغوطة بت لكل بكسل: البت المرفوع = أبيض
            const x = i % img.width;
            const y = (i - x) / img.width;
            const v = src[y * rowBytes + (x >> 3)] & (128 >> (x & 7)) ? 255 : 0;
            rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = v;
          } else if (ch >= 3) {
            rgba[i * 4] = src[i * ch];
            rgba[i * 4 + 1] = src[i * ch + 1];
            rgba[i * 4 + 2] = src[i * ch + 2];
          } else rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = src[i];
          rgba[i * 4 + 3] = 255;
        }
        pageImage = { width: img.width, height: img.height, rgba };
        drawing.raster = { width: img.width, height: img.height };
        drawing.unit = "px";
        drawing.bbox = { x0: 0, y0: 0, x1: img.width, y1: img.height };
        // النصوص بإحداثيات الصفحة لا تطابق بكسلات الصورة ⇐ تُهمل
        drawing.texts = [];
      }
    } catch {
      warnings.push("تعذر استخراج صورة الصفحة من الملف المصوّر.");
    }
  }
  await task.destroy();
  return { drawing, pageImage };
}
