import path from "node:path";
import type { Arc, BlockRef, Dim, Drawing, Pt, Seg, Txt } from "../types";
import { bboxOf } from "../geom";
import { cleanText, parseDimNumber } from "../text";

/**
 * قارئ ملفات CAD (DWG وDXF) عبر LibreDWG المترجمة إلى WebAssembly (@mlightcad/libredwg-web، رخصة GPL-3.0).
 * يقرأ فضاء النموذج فقط، ويفك البلوكات (أبواب، شبابيك...) بتحويلاتها، ويتجاهل الطبقات المطفأة والمجمدة.
 * الإحداثيات تُقلب على محور y لتطابق الشاشة.
 */

type Any = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type M = [number, number, number, number, number, number]; // x' = a x + c y + e ; y' = b x + d y + f

const I: M = [1, 0, 0, 1, 0, 0];
const mul = (m: M, n: M): M => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
const ap = (m: M, p: { x: number; y: number }): Pt => ({ x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] });
const det = (m: M) => m[0] * m[3] - m[1] * m[2];
/** قلب y للشاشة */
const out = (p: Pt): Pt => ({ x: p.x, y: -p.y });

let modulePromise: Promise<Any> | null = null;
async function libre(): Promise<Any> {
  if (!modulePromise) {
    modulePromise = (async () => {
      const { LibreDwg } = await import("@mlightcad/libredwg-web");
      const dir = path.join(process.cwd(), "node_modules", "@mlightcad", "libredwg-web", "wasm") + path.sep;
      return (await LibreDwg.create(dir)) as Any;
    })();
    modulePromise.catch(() => (modulePromise = null));
  }
  return modulePromise;
}

const MAX_ENTITIES = 400_000;

export async function readCad(bytes: Uint8Array, kind: "dwg" | "dxf"): Promise<Drawing> {
  const lib = await libre();
  const { Dwg_File_Type } = await import("@mlightcad/libredwg-web");
  const raw = lib.dwg_read_data(kind === "dwg" ? bytes : new TextDecoder("utf-8").decode(bytes), kind === "dwg" ? Dwg_File_Type.DWG : Dwg_File_Type.DXF);
  if (!raw) throw new Error("cad-unreadable");
  let db: Any;
  try {
    db = lib.convert(raw);
  } finally {
    lib.dwg_free(raw);
  }

  const hidden = new Set<string>();
  for (const l of db.tables?.LAYER?.entries ?? []) if (l.off || l.frozen || /^defpoints$/i.test(l.name)) hidden.add(l.name);
  const blocks = new Map<string, Any[]>();
  for (const b of db.tables?.BLOCK_RECORD?.entries ?? []) blocks.set(b.name, b.entities ?? []);
  const baseOf = new Map<string, { x: number; y: number }>();
  for (const b of db.tables?.BLOCK_RECORD?.entries ?? []) baseOf.set(b.name, b.basePoint ?? { x: 0, y: 0 });
  const lfac = new Map<string, number>();
  for (const s of db.tables?.DIMSTYLE?.entries ?? []) lfac.set(s.name, Number(s.DIMLFAC) || 1);
  const headerLfac = Number(db.header?.DIMLFAC) || 1;

  const segs: Seg[] = [];
  const arcs: Arc[] = [];
  const texts: Txt[] = [];
  const dims: Dim[] = [];
  const refs: BlockRef[] = [];
  const warnings: string[] = [];
  let count = 0;

  const pushSeg = (m: M, a: { x: number; y: number }, b: { x: number; y: number }, layer: string, fill = false) => {
    const A = out(ap(m, a));
    const B = out(ap(m, b));
    if (A.x === B.x && A.y === B.y) return;
    segs.push({ a: A, b: B, layer, ...(fill ? { fill } : {}) });
  };
  const pushArc = (m: M, c: { x: number; y: number }, r: number, a0: number, a1: number, layer: string) => {
    // التحويل قد يتضمن انعكاساً: نحوّل نقطتي البداية والنهاية ونعيد حساب الزوايا
    const s = Math.sqrt(Math.abs(det(m)));
    const C = out(ap(m, c));
    const P0 = out(ap(m, { x: c.x + r * Math.cos(a0), y: c.y + r * Math.sin(a0) }));
    const P1 = out(ap(m, { x: c.x + r * Math.cos(a1), y: c.y + r * Math.sin(a1) }));
    let s0 = Math.atan2(P0.y - C.y, P0.x - C.x);
    let s1 = Math.atan2(P1.y - C.y, P1.x - C.x);
    // قلب y يعكس الاتجاه؛ والانعكاس في البلوك يعكسه مجدداً
    if (det(m) > 0) [s0, s1] = [s1, s0];
    arcs.push({ c: C, r: r * s, a0: s0, a1: s1, layer });
  };
  /** قوس من انحناء (bulge) ضلع بولي لاين */
  const bulgeArc = (m: M, p: { x: number; y: number }, q: { x: number; y: number }, bulge: number, layer: string) => {
    const theta = 4 * Math.atan(bulge);
    const chord = Math.hypot(q.x - p.x, q.y - p.y);
    if (!chord) return;
    const r = chord / (2 * Math.sin(Math.abs(theta) / 2));
    const mx = (p.x + q.x) / 2;
    const my = (p.y + q.y) / 2;
    const h = r * Math.cos(Math.abs(theta) / 2);
    const nx = -(q.y - p.y) / chord;
    const ny = (q.x - p.x) / chord;
    const sgn = bulge > 0 ? 1 : -1;
    const c = { x: mx + sgn * nx * h, y: my + sgn * ny * h };
    let a0 = Math.atan2(p.y - c.y, p.x - c.x);
    let a1 = Math.atan2(q.y - c.y, q.x - c.x);
    if (bulge < 0) [a0, a1] = [a1, a0];
    pushArc(m, c, r, a0, a1, layer);
  };
  const poly = (m: M, verts: Any[], closed: boolean, layer: string, fill = false) => {
    const n = verts.length;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const p = verts[i] as { x: number; y: number; bulge?: number };
      const q = verts[(i + 1) % n] as { x: number; y: number };
      if (p.bulge && Math.abs(p.bulge) > 1e-6) bulgeArc(m, p, q, p.bulge, layer);
      else pushSeg(m, p, q, layer, fill);
    }
  };
  const textCenter = (m: M, ins: { x: number; y: number }, w: number, hgt: number, rot: number, col: number, row: number) => {
    const dx = Math.cos(rot);
    const dy = Math.sin(rot);
    // الأعلى في إحداثيات CAD (y للأعلى) عمودي على الاتجاه
    const ux = -dy;
    const uy = dx;
    const ox = ((1 - col) * w) / 2;
    const oy = ((row - 1) * hgt) / 2;
    return out(ap(m, { x: ins.x + dx * ox + ux * oy, y: ins.y + dy * ox + uy * oy }));
  };

  const walk = (ents: Any[], m: M, depth: number, parentLayer: string) => {
    for (const e of ents) {
      if (++count > MAX_ENTITIES) return;
      if (e.isInPaperSpace || e.isVisible === false) continue;
      // طبقة «0» داخل البلوك ترث طبقة الإدراج
      const layer = e.layer === "0" && depth > 0 ? parentLayer : e.layer;
      if (hidden.has(layer)) continue;
      switch (e.type) {
        case "LINE":
          pushSeg(m, e.startPoint, e.endPoint, layer);
          break;
        case "LWPOLYLINE":
          poly(m, e.vertices ?? [], (e.flag & 1) === 1, layer);
          break;
        case "POLYLINE2D":
          poly(m, (e.vertices ?? []).map((v: Any) => ({ x: v.point?.x ?? v.x, y: v.point?.y ?? v.y, bulge: v.bulge ?? 0 })), (e.flag & 1) === 1, layer);
          break;
        case "ARC":
          pushArc(m, e.center, e.radius, e.startAngle, e.endAngle, layer);
          break;
        case "SOLID": {
          const c = [e.corner1, e.corner2, e.corner4 ?? e.corner3, e.corner3].filter(Boolean);
          poly(m, c, true, layer, true);
          break;
        }
        case "HATCH":
          for (const bp of e.boundaryPaths ?? []) {
            if (bp.vertices) poly(m, bp.vertices, true, layer, true);
            else for (const ed of bp.edges ?? []) if (ed.type === 1) pushSeg(m, ed.start, ed.end, layer, true);
          }
          break;
        case "TEXT": {
          const s = cleanText(e.text ?? "");
          if (!s) break;
          const aligned = (e.halign || e.valign) && e.endPoint && (e.endPoint.x || e.endPoint.y);
          const ins = aligned ? e.endPoint : e.startPoint;
          const h = e.textHeight || 1;
          const w = s.length * h * 0.6;
          const col = aligned ? (e.halign === 2 ? 2 : e.halign === 0 ? 0 : 1) : 0;
          const row = aligned ? (e.valign === 3 ? 0 : e.valign === 2 ? 1 : 2) : 2;
          texts.push({ s, p: textCenter(m, ins, w, h, e.rotation ?? 0, col, row), h: h * Math.sqrt(Math.abs(det(m))), rot: e.rotation ?? 0, layer });
          break;
        }
        case "MTEXT": {
          const s = cleanText(e.text ?? "");
          if (!s) break;
          const h = e.textHeight || 1;
          const ap0 = (e.attachmentPoint || 1) - 1;
          const w = e.extentsWidth || s.length * h * 0.6;
          const hh = e.extentsHeight || h;
          const rot = e.rotation || Math.atan2(e.direction?.y ?? 0, e.direction?.x ?? 1);
          texts.push({ s, p: textCenter(m, e.insertionPoint, w, hh, rot, ap0 % 3, Math.floor(ap0 / 3)), h: h * Math.sqrt(Math.abs(det(m))), rot, layer });
          break;
        }
        case "DIMENSION": {
          const t = (e.dimensionType ?? 0) & 7;
          if (t > 1 || !e.subDefinitionPoint1 || !e.subDefinitionPoint2) break;
          const p1 = e.subDefinitionPoint1;
          const p2 = e.subDefinitionPoint2;
          let a = p1;
          let b = p2;
          if (t === 0) {
            const r = { x: Math.cos(e.rotationAngle ?? 0), y: Math.sin(e.rotationAngle ?? 0) };
            const k = (p2.x - p1.x) * r.x + (p2.y - p1.y) * r.y;
            a = p1;
            b = { x: p1.x + r.x * k, y: p1.y + r.y * k };
          }
          const override = e.text && e.text !== "<>" ? parseDimNumber(cleanText(e.text).replace("<>", "")) : null;
          const f = lfac.get(e.styleName) ?? headerLfac;
          const value = override ?? (Number(e.measurement) || 0) * f;
          if (value > 0) dims.push({ a: out(ap(m, a)), b: out(ap(m, b)), value, text: e.text || undefined });
          break;
        }
        case "INSERT": {
          if (depth > 5) break;
          const name: string = e.name ?? "";
          const ents2 = blocks.get(name);
          if (!ents2?.length) break;
          const base = baseOf.get(name) ?? { x: 0, y: 0 };
          const rot = e.rotation ?? 0;
          const sx = e.xScale || 1;
          const sy = e.yScale || 1;
          const local: M = mul(mul([1, 0, 0, 1, e.insertionPoint.x, e.insertionPoint.y], [Math.cos(rot), Math.sin(rot), -Math.sin(rot), Math.cos(rot), 0, 0]), mul([sx, 0, 0, sy, 0, 0], [1, 0, 0, 1, -base.x, -base.y]));
          const mm = mul(m, local);
          const s0 = segs.length;
          const a0 = arcs.length;
          walk(ents2, mm, depth + 1, layer);
          const pts = [...segs.slice(s0).flatMap((s) => [s.a, s.b]), ...arcs.slice(a0).map((x) => x.c)];
          if (pts.length && !name.startsWith("*D")) refs.push({ name, p: out(ap(m, e.insertionPoint)), rot, bbox: bboxOf(pts), layer });
          break;
        }
      }
    }
  };
  walk(db.entities ?? [], I, 0, "0");
  if (count > MAX_ENTITIES) warnings.push("الملف كبير جداً: قُرئ جزء منه فقط.");

  const pts = [...segs.flatMap((s) => [s.a, s.b]), ...texts.map((t) => t.p)];
  return {
    kind: "cad",
    unit: "cad",
    insUnits: Number(db.header?.INSUNITS) || undefined,
    segs,
    arcs,
    texts,
    dims,
    blocks: refs,
    bbox: pts.length ? bboxOf(pts) : { x0: 0, y0: 0, x1: 1, y1: 1 },
    warnings,
  };
}
