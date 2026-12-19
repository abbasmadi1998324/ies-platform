import "server-only";
import { resolveConfig } from "@/config/quantities";
import { readCad } from "@/lib/plan/readers/cad";
import { readPdf } from "@/lib/plan/readers/pdf";
import type { Drawing } from "@/lib/plan/types";
import { extOf } from "@/lib/storage/file-kinds";
import { getObjectBytes } from "@/lib/storage";
import { planKindOf } from "@/lib/takeoff/plans";
import { encodePng } from "./png";
import { detectScale } from "./scale";
import { wallThicknessScale } from "./wall-scale";
import { toView, type PlanView } from "./view";

/**
 * قراءة مخطط مرفوع وتحويله إلى صيغة العرض مع اكتشاف المقياس.
 * ذاكرة مؤقتة صغيرة في الخادم حتى لا يُعاد تحليل ملف DWG كبير عند كل تكبير أو تبديل صفحة.
 */

type Plan = { id: string; storageKey: string; mime: string; fileName: string };
type Loaded = { view: PlanView; drawing: Drawing; png?: Uint8Array };

const CACHE_MAX = 6;
const cache = new Map<string, Promise<Loaded>>();

export class PlanReadError extends Error {}

async function read(plan: Plan, page: number): Promise<Loaded> {
  const bytes = await getObjectBytes(plan.storageKey);
  if (!bytes) throw new PlanReadError("ملف المخطط غير موجود في التخزين.");
  const cfg = resolveConfig();
  const kind = planKindOf(plan.mime);
  let drawing: Drawing;
  let png: Uint8Array | undefined;
  if (kind === "pdf") {
    try {
      const r = await readPdf(bytes, { page, minVectorSegs: cfg.plan.scannedMinSegs.value });
      drawing = r.drawing;
      if (r.pageImage) png = encodePng(r.pageImage.width, r.pageImage.height, r.pageImage.rgba);
    } catch {
      throw new PlanReadError("تعذّرت قراءة ملف PDF. قد يكون تالفاً أو محمياً بكلمة مرور.");
    }
  } else if (kind === "dwg") {
    const ext = extOf(plan.fileName) === "dxf" ? "dxf" : "dwg";
    try {
      drawing = await readCad(bytes, ext);
    } catch {
      throw new PlanReadError(`تعذّرت قراءة ملف ${ext.toUpperCase()}. جرّب حفظه بإصدار أقدم من AutoCAD (2018 أو أقدم) أو صدّره PDF.`);
    }
    drawing.pages = 1;
    drawing.page = 1;
  } else {
    // صورة: تُعرض كما هي في المتصفح، وأبعادها تُقرأ هناك
    drawing = { kind: "image", unit: "px", segs: [], arcs: [], texts: [], dims: [], blocks: [], bbox: { x0: 0, y0: 0, x1: 1, y1: 1 }, warnings: [], pages: 1, page: 1 };
  }
  const scale = detectScale(drawing, cfg);
  // لا أبعاد مكتوبة ولا مقياس ولا وحدات: نقدّر المقياس من سماكة الجدران (الجدار الخارجي ≈ 25 سم)
  if (!scale.chosen && !scale.scanned) {
    const w = wallThicknessScale(drawing, cfg);
    if (w) {
      scale.candidates.push(w);
      scale.chosen = w;
      scale.warnings = scale.warnings.filter((x) => !x.startsWith("لم يُعثر على أبعاد مكتوبة"));
      scale.warnings.push("المقياس مقدّر من سماكة الجدران (الجدار الخارجي ≈ 25 سم) لعدم وجود أبعاد مكتوبة مقروءة: الأبعاد تقريبية بحدود ±5%. للحصر الدقيق عايِر المخطط يدوياً بنقطتين على بُعد معروف.");
    }
  }
  return { view: toView(drawing, scale), drawing, png };
}

export function loadPlan(plan: Plan, page = 1): Promise<Loaded> {
  const key = `${plan.id}:${page}`;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const p = read(plan, page);
  cache.set(key, p);
  p.catch(() => cache.delete(key));
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
  return p;
}
