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
import { cropDrawing, findSheets } from "./sheets";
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
/** الرسم الكامل لملف CAD مع مخططاته المنفصلة: يُقرأ مرة واحدة ثم يُقصّ لكل مخطط (ملف 16 ميغا يأخذ ثوانٍ) */
const RAW_MAX = 2;
const raw = new Map<string, Promise<{ drawing: Drawing; sheets: ReturnType<typeof findSheets> }>>();

function readCadOnce(plan: Plan, bytes: () => Promise<Uint8Array>) {
  let p = raw.get(plan.id);
  if (!p) {
    p = (async () => {
      const ext = extOf(plan.fileName) === "dxf" ? "dxf" : "dwg";
      let drawing: Drawing;
      try {
        drawing = await readCad(await bytes(), ext);
      } catch {
        throw new PlanReadError(`تعذّرت قراءة ملف ${ext.toUpperCase()}. جرّب حفظه بإصدار أقدم من AutoCAD (2018 أو أقدم) أو صدّره PDF.`);
      }
      return { drawing, sheets: findSheets(drawing) };
    })();
    raw.set(plan.id, p);
    p.catch(() => raw.delete(plan.id));
    while (raw.size > RAW_MAX) raw.delete(raw.keys().next().value!);
  }
  return p;
}

/** اختيار مخطط واحد من ملف متعدد المخططات: قصّ الرسم عليه، والصفحات = عدد المخططات */
function pickSheet(d: Drawing, sheets: ReturnType<typeof findSheets>, page: number): Drawing {
  if (sheets.length <= 1) return { ...d, pages: d.pages ?? 1, page: d.page ?? 1 };
  const i = Math.min(Math.max(1, page), sheets.length) - 1;
  const out = cropDrawing(d, sheets[i].box);
  out.pages = sheets.length;
  out.page = i + 1;
  out.sheets = sheets.map(({ title, spaces, box, outline, segs }) => ({ title, spaces, box, outline, segs }));
  return out;
}

export class PlanReadError extends Error {}

async function read(plan: Plan, page: number): Promise<Loaded> {
  const load = async () => {
    const bytes = await getObjectBytes(plan.storageKey);
    if (!bytes) throw new PlanReadError("ملف المخطط غير موجود في التخزين.");
    return bytes;
  };
  const cfg = resolveConfig();
  const kind = planKindOf(plan.mime);
  let drawing: Drawing;
  let png: Uint8Array | undefined;
  if (kind === "pdf") {
    const bytes = await load();
    try {
      const r = await readPdf(bytes, { page, minVectorSegs: cfg.plan.scannedMinSegs.value });
      drawing = r.drawing;
      if (r.pageImage) png = encodePng(r.pageImage.width, r.pageImage.height, r.pageImage.rgba);
    } catch {
      throw new PlanReadError("تعذّرت قراءة ملف PDF. قد يكون تالفاً أو محمياً بكلمة مرور.");
    }
    // PDF بصفحة واحدة فيها عدة مساقط: كل مسقط «صفحة» (رقم الصفحة المطلوب = رقم المسقط)
    if ((drawing.pages ?? 1) === 1 && drawing.kind === "pdf-vector") drawing = pickSheet(drawing, findSheets(drawing), page);
  } else if (kind === "dwg") {
    const r = await readCadOnce(plan, load);
    drawing = pickSheet({ ...r.drawing, pages: 1, page: 1 }, r.sheets, page);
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
