import type { QConfig } from "@/config/quantities";
import type { ExtractResult } from "@/lib/quantities/extract";
import type { Pt, V } from "@/lib/quantities/model";
import { columnNo, openingNo, wallNo } from "@/lib/quantities/engine/walls";
import { roomNo } from "@/lib/quantities/engine/rooms";

/**
 * رسم العناصر المستخرجة فوق المخطط (بوحدات الرسم): مرقّمة كما في جداول النتائج (ج1، ف1، غ1، ع1، د1)،
 * ولونها حسب الثقة: العادي للثقة الكافية، والبرتقالي للقيم الافتراضية أو منخفضة الثقة.
 */

/** خط الواجهة الفعلي للرسم على canvas (next/font يغيّر اسم العائلة، فيُقرأ من body) */
export const canvasFont = () => (typeof document !== "undefined" ? getComputedStyle(document.body).fontFamily : "sans-serif") || "sans-serif";

export type ElKind = "walls" | "openings" | "rooms" | "columns" | "stairs";
export const elKindLabels: Record<ElKind, string> = { walls: "الجدران", openings: "الأبواب والشبابيك", rooms: "الغرف", columns: "الأعمدة", stairs: "الدرج" };

export const stairLabel = (i: number) => `د${i + 1}`;
export const COLORS = {
  external: "#1F5F99",
  internal: "#3E8E6A",
  door: "#7A3FA0",
  window: "#1E88A8",
  opening: "#6B7280",
  room: "#2B6CB0",
  column: "#4A5568",
  stair: "#8B5E34",
  low: "#B07A1E",      // IES warning fill
  selected: "#B3261E", // IES error
  label: "#16181B",    // IES ink
};

export const isLow = (v: V<unknown>, cfg: QConfig) => v.src === "default" || (v.src === "plan" && (v.conf ?? 0) < cfg.general.lowConfidence.value);

export type OverlayEl = { id: string; kind: ElKind; label: string; low: boolean; conf: number | null; anchor: Pt };

/** نقطة النموذج (م) ⇐ وحدات الرسم */
export const toDrawing = (ex: ExtractResult) => (p: Pt): Pt => ({ x: p.x / ex.mpu + ex.origin.x, y: p.y / ex.mpu + ex.origin.y });

const centroidOf = (poly: Pt[]) => {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const k = p.x * q.y - q.x * p.y;
    a += k;
    cx += (p.x + q.x) * k;
    cy += (p.y + q.y) * k;
  }
  if (Math.abs(a) < 1e-12) return { x: poly.reduce((s, p) => s + p.x, 0) / poly.length, y: poly.reduce((s, p) => s + p.y, 0) / poly.length };
  return { x: cx / (3 * a), y: cy / (3 * a) };
};

/** قائمة العناصر بترقيمها ومواقع تسمياتها (بوحدات الرسم) */
export function overlayElements(ex: ExtractResult, cfg: QConfig): OverlayEl[] {
  const T = toDrawing(ex);
  const m = ex.model;
  const out: OverlayEl[] = [];
  m.walls.forEach((w, i) => out.push({ id: w.id, kind: "walls", label: wallNo(i), low: isLow(w.geo, cfg) || isLow(w.t, cfg), conf: w.geo.conf ?? null, anchor: T({ x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }) }));
  m.openings.forEach((o, i) => {
    const w = m.walls.find((x) => x.id === o.wallId);
    if (!w) return;
    const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1;
    const c = { x: w.a.x + ((w.b.x - w.a.x) * o.at) / L, y: w.a.y + ((w.b.y - w.a.y) * o.at) / L };
    out.push({ id: o.id, kind: "openings", label: openingNo(i), low: isLow(o.geo, cfg) || isLow(o.width, cfg), conf: o.geo.conf ?? null, anchor: T(c) });
  });
  m.rooms.forEach((r, i) => out.push({ id: r.id, kind: "rooms", label: roomNo(i), low: isLow(r.geo, cfg), conf: r.geo.conf ?? null, anchor: T(centroidOf(r.polygon)) }));
  m.columns.forEach((c, i) => out.push({ id: c.id, kind: "columns", label: columnNo(i), low: isLow(c.geo, cfg), conf: c.geo.conf ?? null, anchor: T(c.c) }));
  ex.stairsGeo.forEach((s, i) => out.push({ id: s.id, kind: "stairs", label: stairLabel(i), low: isLow(m.stairs[i].steps, cfg), conf: m.stairs[i].steps.conf ?? null, anchor: T(centroidOf(s.polygon)) }));
  return out;
}

/** يرسم العناصر ويعيد مواقع التسميات المعروضة فعلاً (بعد إزاحة المتراكب) لاختيار العنصر بالنقر */
export function drawExtraction(ctx: CanvasRenderingContext2D, ex: ExtractResult, els: OverlayEl[], px: number, shown: Set<ElKind>, selected: string | null): Map<string, Pt> {
  const T = toDrawing(ex);
  const m = ex.model;
  const byId = new Map(els.map((e) => [e.id, e]));
  const poly = (pts: Pt[]) => {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
  };
  const colorOf = (id: string, base: string) => (id === selected ? COLORS.selected : byId.get(id)?.low ? COLORS.low : base);

  if (shown.has("rooms"))
    for (const r of m.rooms) {
      poly(r.polygon.map(T));
      ctx.globalAlpha = r.id === selected ? 0.28 : 0.12;
      ctx.fillStyle = colorOf(r.id, COLORS.room);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  if (shown.has("walls"))
    for (const w of m.walls) {
      const a = T(w.a);
      const b = T(w.b);
      const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const h = w.t.v / ex.mpu / 2;
      const nx = (-(b.y - a.y) / L) * h;
      const ny = ((b.x - a.x) / L) * h;
      poly([
        { x: a.x + nx, y: a.y + ny },
        { x: b.x + nx, y: b.y + ny },
        { x: b.x - nx, y: b.y - ny },
        { x: a.x - nx, y: a.y - ny },
      ]);
      const col = colorOf(w.id, w.kind.v === "external" ? COLORS.external : COLORS.internal);
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = col;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = (w.id === selected ? 3 : 1) * px;
      ctx.strokeStyle = col;
      ctx.stroke();
    }
  if (shown.has("openings"))
    for (const o of m.openings) {
      const w = m.walls.find((x) => x.id === o.wallId);
      if (!w) continue;
      const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1;
      const ux = (w.b.x - w.a.x) / L;
      const uy = (w.b.y - w.a.y) / L;
      const half = o.width.v / 2;
      const a = T({ x: w.a.x + ux * (o.at - half), y: w.a.y + uy * (o.at - half) });
      const b = T({ x: w.a.x + ux * (o.at + half), y: w.a.y + uy * (o.at + half) });
      ctx.lineWidth = (o.id === selected ? 7 : 5) * px;
      ctx.lineCap = "butt";
      ctx.strokeStyle = colorOf(o.id, COLORS[o.type]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  if (shown.has("columns"))
    for (const c of m.columns) {
      const p = T(c.c);
      const w = c.w.v / ex.mpu;
      const d = c.d.v / ex.mpu;
      ctx.fillStyle = colorOf(c.id, COLORS.column);
      ctx.globalAlpha = 0.6;
      ctx.fillRect(p.x - w / 2, p.y - d / 2, w, d);
      ctx.globalAlpha = 1;
    }
  if (shown.has("stairs"))
    for (const s of ex.stairsGeo) {
      poly(s.polygon.map(T));
      ctx.lineWidth = (s.id === selected ? 3 : 2) * px;
      ctx.setLineDash([6 * px, 4 * px]);
      ctx.strokeStyle = colorOf(s.id, COLORS.stair);
      ctx.stroke();
      ctx.setLineDash([]);
    }

  // التسميات بحجم ثابت على الشاشة
  ctx.font = `bold ${12 * px}px ${canvasFont()}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  // تجنّب التراكب: التسمية التي تقع فوق تسمية سابقة تُزاح للأسفل
  const placed: { x0: number; y0: number; x1: number; y1: number }[] = [];
  const pos = new Map<string, Pt>();
  for (const e of els) {
    if (!shown.has(e.kind)) continue;
    const room = e.kind === "rooms" ? m.rooms.find((r) => r.id === e.id) : null;
    const text = room ? `${e.label} ${room.name}` : e.label;
    const tw = ctx.measureText(text).width + 8 * px;
    const th = 16 * px;
    let y = e.anchor.y;
    for (let k = 0; k < placed.length; k++) {
      const hit = placed.find((r) => e.anchor.x - tw / 2 < r.x1 && e.anchor.x + tw / 2 > r.x0 && y - th / 2 < r.y1 && y + th / 2 > r.y0);
      if (!hit) break;
      y = hit.y1 + th / 2 + px;
    }
    placed.push({ x0: e.anchor.x - tw / 2, y0: y - th / 2, x1: e.anchor.x + tw / 2, y1: y + th / 2 });
    pos.set(e.id, { x: e.anchor.x, y });
    ctx.fillStyle = e.id === selected ? COLORS.selected : e.low ? COLORS.low : COLORS.label;
    ctx.globalAlpha = 0.92;
    ctx.fillRect(e.anchor.x - tw / 2, y - th / 2, tw, th);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText(text, e.anchor.x, y);
  }
  return pos;
}
