// يضيف إلى الأشكال دوال التداخل والفرق والتحقق (intersection/difference/isValid/buffer).
// الاستيراد العميق لـ jsts لا يضيفها وحده: بدونه ترمي الدوال خطأً يُبتلع فيتكرر كل فضاء مرتين ولا تُقسم الغرف.
import "jsts/org/locationtech/jts/monkey.js";
import Coordinate from "jsts/org/locationtech/jts/geom/Coordinate.js";
import GeometryFactory from "jsts/org/locationtech/jts/geom/GeometryFactory.js";
import PrecisionModel from "jsts/org/locationtech/jts/geom/PrecisionModel.js";
import UnaryUnionOp from "jsts/org/locationtech/jts/operation/union/UnaryUnionOp.js";
import type { QConfig } from "@/config/quantities";
import { distToSegment, pointInPolygon } from "@/lib/plan/geom";
import { classifySpace, cleanText } from "@/lib/plan/text";
import type { Arc, Pt } from "@/lib/plan/types";
import { openingDefaults } from "../defaults";
import type { QModel, QOpening, QRoom, QWall, V } from "../model";
import { bandRect } from "./rooms";

/**
 * تنقيح النموذج بعد الاستخراج (بالأمتار):
 *  1. الأثاث المرسوم بخطين (أرائك، خزائن): في المخططات ذات الجدران المهشّرة، الجدار الرقيق الذي لا يقع على تهشير يُحذف.
 *  2. الجدار المرسوم بثلاثة خطوط (وجهان + خط وسطي) يُقرأ جدارين رقيقين متلاصقين: يُدمجان جداراً واحداً،
 *     وكذلك الجدار الرقيق الواقع داخل شريط جدار أسمك منه.
 *  3. الأبواب من أقواس الدوران مباشرة: مفصل الباب مركز القوس، وعرضه نصف القطر، واتجاهه على الطرف الموازي للجدار.
 *     تحل محل أي فتحة (شباك أو فجوة) مقروءة خطأً في الموضع نفسه، ويُمدّ الجدار إذا انتهى عند حافة الباب.
 *  4. شباك بين جزأين من جدار: جداران على محور واحد بينهما فجوة يعبرها خطا زجاج ⇐ جدار واحد فيه شباك.
 *  5. إزالة الفتحات المتداخلة في الجدار نفسه.
 *  6. الغرف المندمجة عبر باب أو شباك لم يُغلق عند الاستخراج تُقسم بأشرطة الجدران بعد التنقيح، وتُسمّى من نصوصها.
 * لا يغيّر الغرف ولا البصمة.
 */

type Ref = { model: QModel; evidence: Record<string, string>; warnings: string[] };
type Ctx = {
  cfg: QConfig;
  rm: (v: number) => number;
  fills: Pt[][] | null;
  arcs: Arc[];
  segs: { a: Pt; b: Pt }[];
  /** نصوص أسماء الفضاءات بالأمتار (لتسمية الغرف بعد تقسيمها) */
  names: { s: string; p: Pt; h: number }[];
  minRoomArea: number;
  conf: number;
  glassConf: number;
};

const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
const dot = (a: Pt, b: Pt) => a.x * b.x + a.y * b.y;
const len = (w: QWall) => Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
const dirOf = (w: QWall): Pt => {
  const L = len(w) || 1;
  return { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L };
};
const angBetween = (u: Pt, v: Pt) => Math.acos(Math.min(1, Math.abs(dot(u, v))));
const along = (w: QWall, p: Pt) => dot(sub(p, w.a), dirOf(w));
const offAxis = (w: QWall, p: Pt) => {
  const u = dirOf(w);
  const q = sub(p, w.a);
  return Math.abs(q.x * -u.y + q.y * u.x);
};
const pointAt = (w: QWall, s: number): Pt => {
  const u = dirOf(w);
  return { x: w.a.x + u.x * s, y: w.a.y + u.y * s };
};

function fillCover(w: QWall, fills: Pt[][]): number {
  const n = Math.max(6, Math.min(30, Math.round(len(w) / 0.2)));
  const boxes = fills.map((f) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of f) {
      x0 = Math.min(x0, p.x);
      y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x);
      y1 = Math.max(y1, p.y);
    }
    return { f, x0, y0, x1, y1 };
  });
  let hit = 0;
  for (let i = 0; i < n; i++) {
    const p = pointAt(w, ((i + 0.5) / n) * len(w));
    if (boxes.some((b) => p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1 && pointInPolygon(p, b.f))) hit++;
  }
  return hit / n;
}

/** نقل فتحة إلى جدار آخر مع الحفاظ على موقعها الفعلي */
function rehost(o: QOpening, from: QWall, to: QWall, rm: (v: number) => number) {
  const p = pointAt(from, o.at);
  o.wallId = to.id;
  o.at = rm(along(to, p));
}

export function refineModel(r: Ref, x: Ctx): void {
  const { model, evidence, warnings } = r;
  const { rm } = x;
  const byId = () => new Map(model.walls.map((w) => [w.id, w]));
  const removeWall = (w: QWall) => {
    model.walls = model.walls.filter((q) => q !== w);
    delete evidence[w.id];
  };

  // 1. أثاث بخطين في مخطط مهشّر
  if (x.fills && x.fills.length) {
    const main = Math.max(...model.walls.map((w) => w.t.v), 0);
    const touches = (w: QWall, p: Pt) => model.walls.some((o) => o !== w && angBetween(dirOf(o), dirOf(w)) > 0.5 && distToSegment(p, o.a, o.b) <= o.t.v / 2 + w.t.v / 2 + 0.1);
    // رقيق خارج التهشير، أو أي شكل خارج التهشير لا يتصل طرفاه بجدار (ظهر أريكة أو خزانة)
    const furn = model.walls.filter((w) => fillCover(w, x.fills!) < 0.1 && (w.t.v < Math.min(0.18, main * 0.75) || (!touches(w, w.a) && !touches(w, w.b))));
    for (const w of furn) {
      model.openings = model.openings.filter((o) => o.wallId !== w.id);
      removeWall(w);
    }
    if (furn.length) warnings.push(`استُبعدت ${furn.length} أشكال مرسومة بخطين خارج تهشير الجدران (أثاث أو خزائن).`);
  }

  // 2. جدار مقروء كجدارين رقيقين متلاصقين، أو جدار رقيق داخل جدار أسمك
  let merged = 0;
  for (let changed = true; changed; ) {
    changed = false;
    outer: for (const A of model.walls) {
      for (const B of model.walls) {
        if (A === B || angBetween(dirOf(A), dirOf(B)) > 0.05) continue;
        const uA = dirOf(A);
        const sB0 = along(A, B.a);
        const sB1 = along(A, B.b);
        const lo = Math.max(0, Math.min(sB0, sB1));
        const hi = Math.min(len(A), Math.max(sB0, sB1));
        const overlap = hi - lo;
        const shorter = Math.min(len(A), len(B));
        if (overlap < 0.7 * shorter) continue;
        const off = offAxis(A, B.a);
        const inside = B.t.v < A.t.v - 0.02 && off + B.t.v / 2 <= A.t.v / 2 + 0.03;
        const pair = !inside && A.t.v < 0.2 && B.t.v < 0.2 && Math.abs(off - (A.t.v + B.t.v) / 2) <= 0.04;
        if (!inside && !pair) continue;
        if (inside) {
          for (const o of model.openings) if (o.wallId === B.id) rehost(o, B, A, rm);
          removeWall(B);
        } else {
          // جدار واحد: محوره بين المحورين، وامتداده اتحاد الامتدادين، وسماكته مجموعهما
          const side = (sub(B.a, A.a).x * -uA.y + sub(B.a, A.a).y * uA.x) >= 0 ? 1 : -1;
          const shift = (side * off) / 2;
          const n = { x: -uA.y * shift, y: uA.x * shift };
          const s0 = Math.min(0, sB0, sB1);
          const s1 = Math.max(len(A), sB0, sB1);
          const old = { ...A, a: { ...A.a }, b: { ...A.b } };
          const a = pointAt(old, s0);
          const b = pointAt(old, s1);
          A.a = { x: rm(a.x + n.x), y: rm(a.y + n.y) };
          A.b = { x: rm(b.x + n.x), y: rm(b.y + n.y) };
          A.t = { ...A.t, v: rm(A.t.v + B.t.v) };
          if (B.kind.v === "external") A.kind = B.kind;
          for (const o of model.openings) {
            if (o.wallId === A.id) rehost(o, old, A, rm);
            else if (o.wallId === B.id) rehost(o, B, A, rm);
          }
          evidence[A.id] = `${evidence[A.id] ?? A.id} — دُمج مع خط وسطي موازٍ فصار جداراً واحداً بسماكة ${A.t.v} م`;
          removeWall(B);
        }
        merged++;
        changed = true;
        break outer;
      }
    }
  }
  if (merged) warnings.push(`دُمجت ${merged} جدران مكررة (جدار مرسوم بخط وسطي أو خط داخل جدار أسمك).`);

  // 3. الأبواب من أقواس الدوران
  const walls = byId();
  let nextId = model.openings.reduce((m, o) => Math.max(m, Number(o.id.replace(/\D/g, "")) || 0), 0) + 1;
  const doorDef = openingDefaults("door", "normal", x.cfg);
  let arcDoors = 0;
  for (const arc of x.arcs) {
    const span = arc.a1 - arc.a0;
    // الباب يُرسم مفتوحاً 90° غالباً، وأحياناً نصف مفتوح (20°–60°)
    if (arc.r < 0.55 || arc.r > 1.4 || span < (20 * Math.PI) / 180 || span > (120 * Math.PI) / 180) continue;
    const ends = [arc.a0, arc.a1].map((a) => ({ x: arc.c.x + arc.r * Math.cos(a), y: arc.c.y + arc.r * Math.sin(a) }));
    let best: { w: QWall; s0: number; s1: number; score: number } | null = null;
    for (const E of ends) {
      const u = { x: (E.x - arc.c.x) / arc.r, y: (E.y - arc.c.y) / arc.r };
      for (const w of walls.values()) {
        if (!model.walls.includes(w) || angBetween(u, dirOf(w)) > 0.2) continue;
        const tol = w.t.v / 2 + 0.12;
        if (offAxis(w, arc.c) > tol || offAxis(w, E) > tol) continue;
        const s0 = Math.min(along(w, arc.c), along(w, E));
        const s1 = Math.max(along(w, arc.c), along(w, E));
        const L = len(w);
        // الباب داخل الجدار أو ملاصق لطرفه
        if (s1 < -0.6 || s0 > L + 0.6) continue;
        const inside = Math.max(0, Math.min(s1, L) - Math.max(s0, 0));
        const score = inside / (s1 - s0) + w.t.v - offAxis(w, arc.c);
        if (!best || score > best.score) best = { w, s0, s1, score };
      }
    }
    if (!best) continue;
    const { w } = best;
    let { s0, s1 } = best;
    // مدّ الجدار ليحمل الباب إذا انتهى عند حافته
    if (s0 < 0) {
      const p = pointAt(w, s0);
      const d = -s0;
      w.a = { x: rm(p.x), y: rm(p.y) };
      for (const o of model.openings) if (o.wallId === w.id) o.at = rm(o.at + d);
      s1 += d;
      s0 = 0;
    }
    if (s1 > len(w)) {
      const p = pointAt(w, s1);
      w.b = { x: rm(p.x), y: rm(p.y) };
    }
    // الفتحات المقروءة في موضع الباب تُستبدل به؛ باب بدرفتين = قوسان متجاوران يُدمجان
    const mine = model.openings.filter((o) => o.wallId === w.id);
    const ov = (o: QOpening) => Math.max(0, Math.min(s1, o.at + o.width.v / 2) - Math.max(s0, o.at - o.width.v / 2));
    const twin = mine.find((o) => o.type === "door" && o.geo.src === "plan" && evidence[o.id]?.includes("قوس") && Math.abs(o.at - (s0 + s1) / 2) <= (o.width.v + (s1 - s0)) / 2 + 0.1 && ov(o) < 0.05);
    if (twin) {
      const lo = Math.min(s0, twin.at - twin.width.v / 2);
      const hi = Math.max(s1, twin.at + twin.width.v / 2);
      twin.at = rm((lo + hi) / 2);
      twin.width = { v: rm(hi - lo), src: "plan", conf: x.conf };
      evidence[twin.id] = `${evidence[twin.id]} — باب بدرفتين (قوسان)`;
      continue;
    }
    const clash = mine.filter((o) => ov(o) > Math.min(o.width.v, s1 - s0) * 0.3);
    const kept = clash.find((o) => o.type === "door");
    const keepWidth = kept?.code !== undefined && kept.width.src === "plan-table";
    model.openings = model.openings.filter((o) => !clash.includes(o) || o === kept);
    const width: V = keepWidth ? kept!.width : { v: rm(s1 - s0), src: "plan", conf: x.conf };
    if (kept) {
      kept.type = "door";
      kept.at = rm((s0 + s1) / 2);
      kept.width = width;
      kept.sill = doorDef.sill;
      evidence[kept.id] = `${evidence[kept.id] ?? kept.id} — موضعه وعرضه من قوس دوران الباب`;
    } else {
      const id = `o${nextId++}`;
      model.openings.push({ id, wallId: w.id, type: "door", role: "normal", at: rm((s0 + s1) / 2), width, height: doorDef.height, sill: doorDef.sill, geo: { v: true, src: "plan", conf: x.conf } });
      evidence[id] = `باب من قوس الدوران: مفصله عند المركز وعرضه نصف القطر (${rm(arc.r)} م)` + (clash.length ? `، حلّ محل ${clash.length} فتحة مقروءة خطأً` : "");
      const reach = w.t.v / 2 + 0.15;
      const c = pointAt(w, (s0 + s1) / 2);
      for (const room of model.rooms) if (room.polygon.some((a, i) => distToSegment(c, a, room.polygon[(i + 1) % room.polygon.length]) <= reach)) room.openingIds.push(id);
    }
    arcDoors++;
  }
  if (arcDoors) warnings.push(`حُددت ${arcDoors} أبواب من رموز الدوران (القوس) مباشرة.`);

  // 4. شباك عند طرف جدار: خطا زجاج (بإزاحتين مختلفتين داخل شريطه) يمتدان من طرفه حتى جدار آخر
  //    (جدار على المحور نفسه أو جدار متعامد) ⇐ يُمدّ الجدار حتى ذلك الجدار وتُسجّل الفجوة شباكاً.
  const winDef = openingDefaults("window", "normal", x.cfg);
  let bridged = 0;
  const glassFrom = (A: QWall, sEnd: number, dir: 1 | -1): number | null => {
    const u = dirOf(A);
    const t = A.t.v;
    const runs: { c: number; far: number }[] = [];
    for (const sg of x.segs) {
      const dx = sg.b.x - sg.a.x;
      const dy = sg.b.y - sg.a.y;
      const L = Math.hypot(dx, dy);
      if (L < 0.3 || angBetween({ x: dx / L, y: dy / L }, u) > 0.05) continue;
      const q = sub(sg.a, A.a);
      const c = q.x * -u.y + q.y * u.x;
      if (Math.abs(c) > t / 2 - 0.01) continue;
      const s0 = Math.min(along(A, sg.a), along(A, sg.b));
      const s1 = Math.max(along(A, sg.a), along(A, sg.b));
      // يبدأ عند طرف الجدار ويمتد خارجه
      if (dir > 0 ? Math.abs(s0 - sEnd) > 0.3 || s1 - sEnd < 0.4 : Math.abs(s1 - sEnd) > 0.3 || sEnd - s0 < 0.4) continue;
      runs.push({ c, far: dir > 0 ? s1 : s0 });
    }
    const offs: { c: number; far: number }[] = [];
    for (const r0 of runs) if (!offs.some((o) => Math.abs(o.c - r0.c) < t * 0.15)) offs.push(r0);
    if (offs.length < 2) return null;
    const far = dir > 0 ? Math.min(...offs.map((o) => o.far)) : Math.max(...offs.map((o) => o.far));
    return Math.abs(far - sEnd) <= 3.5 ? far : null;
  };
  for (const A of [...model.walls]) {
    for (const dir of [1, -1] as const) {
      const LA = len(A);
      const sEnd = dir > 0 ? LA : 0;
      const far = glassFrom(A, sEnd, dir);
      if (far === null) continue;
      const pFar = pointAt(A, far + dir * 0.05);
      // ما ينتهي عنده الزجاج: جدار يقع الطرف البعيد داخل شريطه
      const stop = model.walls.find((o) => o !== A && distToSegment(pFar, o.a, o.b) <= o.t.v / 2 + 0.3);
      if (!stop) continue;
      const parallel = angBetween(dirOf(stop), dirOf(A)) < 0.05;
      // نمدّ الجدار حتى نهاية الزجاج (وجه الجدار الذي يقابله)؛ وإن كان جزءاً آخر من الجدار نفسه يُضم إليه
      const target = parallel ? far : far + dir * Math.min(0.4, offAxis(stop, pointAt(A, far)));
      const gap = Math.abs(far - sEnd);
      const old = { ...A, a: { ...A.a }, b: { ...A.b } };
      if (dir > 0) {
        const e = pointAt(old, target);
        A.b = { x: rm(e.x), y: rm(e.y) };
      } else {
        const e = pointAt(old, target);
        A.a = { x: rm(e.x), y: rm(e.y) };
        for (const o of model.openings) if (o.wallId === A.id) o.at = rm(o.at - target);
      }
      if (parallel && stop.t.v - A.t.v < 0.04 && offAxis(A, stop.a) < 0.05) {
        // جزء آخر من الجدار نفسه: يُضم إليه
        const s0 = Math.min(0, along(A, stop.a), along(A, stop.b));
        const s1 = Math.max(len(A), along(A, stop.a), along(A, stop.b));
        const before = { ...A, a: { ...A.a }, b: { ...A.b } };
        const a2 = pointAt(before, s0);
        const b2 = pointAt(before, s1);
        A.a = { x: rm(a2.x), y: rm(a2.y) };
        A.b = { x: rm(b2.x), y: rm(b2.y) };
        for (const o of model.openings) {
          if (o.wallId === A.id) rehost(o, before, A, rm);
          else if (o.wallId === stop.id) rehost(o, stop, A, rm);
        }
        if (stop.kind.v === "external") A.kind = stop.kind;
        removeWall(stop);
      }
      const at = rm(along(A, pointAt(old, (sEnd + far) / 2)));
      const id = `o${nextId++}`;
      model.openings.push({ id, wallId: A.id, type: "window", role: "normal", at, width: { v: rm(gap), src: "plan", conf: x.glassConf }, height: winDef.height, sill: winDef.sill, geo: { v: true, src: "plan", conf: x.glassConf } });
      evidence[id] = `شباك: خطا زجاج يمتدان من طرف الجدار حتى الجدار المقابل (${rm(gap)} م)`;
      const c = pointAt(A, at);
      for (const room of model.rooms) if (room.polygon.some((p, i) => distToSegment(c, p, room.polygon[(i + 1) % room.polygon.length]) <= A.t.v / 2 + 0.15)) room.openingIds.push(id);
      bridged++;
    }
  }
  if (bridged) warnings.push(`حُددت ${bridged} شبابيك عند أطراف الجدران (خطا زجاج حتى الجدار المقابل).`);

  // 4ب. إغلاق الزوايا: طرف جدار يقف قبل محور جدار متعامد بمسافة صغيرة يُمدّ حتى المحور (حتى تنغلق الغرف)
  for (const A of model.walls) {
    for (const end of ["a", "b"] as const) {
      const E = A[end];
      const uA = dirOf(A);
      const out = end === "b" ? uA : { x: -uA.x, y: -uA.y };
      let best: { s: number } | null = null;
      for (const o of model.walls) {
        if (o === A || angBetween(dirOf(o), uA) < 1.2) continue;
        const off = offAxis(o, E);
        const so = along(o, E);
        if (off > o.t.v / 2 + 0.35 || so < -0.35 || so > len(o) + 0.35) continue;
        // المحور أمام الطرف (لا خلفه)
        const n = { x: -dirOf(o).y, y: dirOf(o).x };
        const side = dot(sub(E, o.a), n);
        const toward = -Math.sign(side) * dot(n, out);
        if (toward <= 0.5) continue;
        if (!best || off < best.s) best = { s: off };
      }
      if (!best || best.s < 0.01) continue;
      const d = best.s / Math.max(0.5, Math.abs(dot(out, out)));
      const p = { x: E.x + out.x * d, y: E.y + out.y * d };
      if (end === "a") {
        A.a = { x: rm(p.x), y: rm(p.y) };
        for (const o of model.openings) if (o.wallId === A.id) o.at = rm(o.at + d);
      } else A.b = { x: rm(p.x), y: rm(p.y) };
    }
  }

  // 5. فتحات متداخلة في الجدار نفسه: يبقى الباب ثم الأعلى ثقة
  const rank = (o: QOpening) => (o.type === "door" ? 2 : o.type === "window" ? 1 : 0) + (o.geo.conf ?? 0);
  const drop = new Set<QOpening>();
  for (const a of model.openings)
    for (const b of model.openings) {
      if (a === b || a.wallId !== b.wallId || drop.has(a) || drop.has(b)) continue;
      const o = Math.max(0, Math.min(a.at + a.width.v / 2, b.at + b.width.v / 2) - Math.max(a.at - a.width.v / 2, b.at - b.width.v / 2));
      if (o > 0.5 * Math.min(a.width.v, b.width.v)) drop.add(rank(a) >= rank(b) ? b : a);
    }
  model.openings = model.openings.filter((o) => !drop.has(o) && walls.has(o.wallId) && model.walls.some((w) => w.id === o.wallId));
  // فتحات خارج امتداد جدارها لا تُرسم: تُستبعد
  const W = byId();
  model.openings = model.openings.filter((o) => {
    const w = W.get(o.wallId)!;
    return o.at + o.width.v / 2 > 0.05 && o.at - o.width.v / 2 < len(w) - 0.05;
  });
  const ids = new Set(model.openings.map((o) => o.id));
  for (const room of model.rooms) room.openingIds = room.openingIds.filter((id) => ids.has(id));

  // الباب الرئيسي: الأعرض في جدار خارجي إن لم يُحدد
  if (!model.openings.some((o) => o.role === "main")) {
    const ext = model.openings.filter((o) => o.type === "door" && W.get(o.wallId)?.kind.v === "external").sort((a, b) => b.width.v - a.width.v)[0];
    if (ext) {
      const d = openingDefaults("door", "main", x.cfg);
      ext.role = "main";
      ext.height = d.height;
    }
  }
  // 6. تقسيم الغرف المندمجة
  splitRooms(model, evidence, x);
}

type JRing = { getCoordinates(): { x: number; y: number }[] };
type JPoly = {
  getGeometryType(): string;
  getNumGeometries(): number;
  getGeometryN(n: number): JPoly;
  getExteriorRing(): JRing;
  getNumInteriorRing(): number;
  getInteriorRingN(n: number): JRing;
  getArea(): number;
  difference(o: unknown): JPoly;
  intersection(o: unknown): JPoly;
  isValid(): boolean;
  buffer(d: number): JPoly;
};

function splitRooms(model: QModel, evidence: Record<string, string>, x: Ctx) {
  if (!model.rooms.length || !model.walls.length) return;
  const gf = new GeometryFactory(new PrecisionModel(1000));
  const poly = (p: Pt[]) => gf.createPolygon([...p, p[0]].map((q) => new Coordinate(q.x, q.y)));
  let walls: JPoly;
  try {
    walls = UnaryUnionOp.union(gf.createGeometryCollection(model.walls.map((w) => poly(bandRect(w.a, w.b, w.t.v + 0.02))))) as JPoly;
  } catch {
    return;
  }
  const out: QRoom[] = [];
  let splitCount = 0;
  for (const r of model.rooms) {
    let pieces: Pt[][] = [];
    try {
      let g = poly(r.polygon) as unknown as JPoly;
      if (!g.isValid()) g = g.buffer(0);
      const d = g.difference(walls);
      for (let i = 0; i < d.getNumGeometries(); i++) {
        const q = d.getGeometryN(i);
        if (q.getGeometryType() !== "Polygon" || q.getArea() < x.minRoomArea) continue;
        const c = q.getExteriorRing().getCoordinates().map((p) => ({ x: x.rm(p.x), y: x.rm(p.y) }));
        pieces.push(c.slice(0, -1));
      }
    } catch {
      pieces = [];
    }
    if (pieces.length < 2) {
      out.push(r);
      continue;
    }
    splitCount++;
    for (const pc of pieces) {
      const inside = x.names.filter((t) => pointInPolygon(t.p, pc));
      const classified = inside.filter((t) => classifySpace(t.s));
      const pick = (classified.length ? classified : inside).sort((a, b) => b.h - a.h);
      const name = pick.length ? cleanText(pick[0].s) : "";
      const use = name ? classifySpace(name) : null;
      out.push({
        ...r,
        id: "",
        name: name || "",
        polygon: pc,
        wet: name ? { v: use === "bathroom" ? "bath" : use === "kitchen" ? "kitchen" : null, src: "plan", conf: r.wet.conf } : { v: null, src: "default", conf: null },
        openingIds: [],
        counterLength: use === "kitchen" ? (r.counterLength ?? null) : null,
      });
    }
  }
  // فضاءات انغلقت بعد التنقيح ولم تكن غرفاً (مثلاً استقبال مفتوح سابقاً عبر شباك أو باب لم يُقرأ)
  const ring = (r: JRing) => r.getCoordinates().slice(0, -1).map((p) => ({ x: x.rm(p.x), y: x.rm(p.y) }));
  let added = 0;
  try {
    for (let i = 0; i < walls.getNumGeometries(); i++) {
      const g = walls.getGeometryN(i);
      if (g.getGeometryType() !== "Polygon") continue;
      for (let k = 0; k < g.getNumInteriorRing(); k++) {
        const h = ring(g.getInteriorRingN(k));
        const hp = poly(h) as unknown as JPoly;
        const A = hp.getArea();
        if (A < Math.max(x.minRoomArea, 2) || A > 400) continue;
        const covered = out.reduce((sum, r) => {
          try {
            return sum + hp.intersection(poly(r.polygon)).getArea();
          } catch {
            return sum;
          }
        }, 0);
        if (covered > 0.2 * A) continue;
        const inside = x.names.filter((t) => pointInPolygon(t.p, h));
        const classified = inside.filter((t) => classifySpace(t.s));
        const pick = (classified.length ? classified : inside).sort((a2, b2) => b2.h - a2.h);
        const name = pick.length ? cleanText(pick[0].s) : "";
        const use = name ? classifySpace(name) : null;
        const tpl = model.rooms[0];
        out.push({
          ...tpl,
          id: "",
          name,
          polygon: h,
          wet: name ? { v: use === "bathroom" ? "bath" : use === "kitchen" ? "kitchen" : null, src: "plan", conf: x.conf } : { v: null, src: "default", conf: null },
          openingIds: [],
          counterLength: null,
          openLen: undefined,
          geo: { v: true, src: "plan", conf: x.conf },
        });
        added++;
      }
    }
  } catch {
    // هندسة غير منتظمة: نكتفي بما سبق
  }
  if (!splitCount && !added) return;
  // ترقيم جديد وتسمية الفضاءات بلا اسم، وربط الفتحات بالغرف
  const W = new Map(model.walls.map((w) => [w.id, w]));
  const oldEv = { ...evidence };
  for (const k of Object.keys(evidence)) if (/^r\d+$/.test(k)) delete evidence[k];
  out.forEach((r, i) => {
    const old = r.id;
    r.id = `r${i + 1}`;
    if (!r.name) r.name = `فضاء ${i + 1}`;
    if (!old) evidence[r.id] = `غ${i + 1}: فضاء مقسوم بعد إغلاق الأبواب والشبابيك` + (r.name.startsWith("فضاء") ? " بلا اسم مكتوب" : ` يحوي النص «${r.name}»`);
    else evidence[r.id] = oldEv[old] ?? "";
    r.openingIds = model.openings
      .filter((o) => {
        const w = W.get(o.wallId);
        if (!w) return false;
        const c = pointAt(w, o.at);
        return r.polygon.some((a, k) => distToSegment(c, a, r.polygon[(k + 1) % r.polygon.length]) <= w.t.v / 2 + 0.15);
      })
      .map((o) => o.id);
  });
  model.rooms = out;
}
