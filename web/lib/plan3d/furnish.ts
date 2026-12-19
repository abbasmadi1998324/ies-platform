import { area } from "@/lib/quantities/geom";
import type { Pt, QModel } from "@/lib/quantities/model";
import { roomUse, type RoomUse } from "./build";

/**
 * تأثيث توضيحي آلي للفضاءات بحسب نوعها (دالة صافية تُختبر وحدها):
 * غرفة النوم ⇐ سرير ومنضدتان وخزانة، الصالة/الاستقبال ⇐ قنفات وطاولة وسجادة، المطبخ ⇐ مكتب وثلاجة (وطاولة طعام إن اتسع)،
 * الحمام ⇐ مغسلة ومرحاض ودوش، الغسالة ⇐ غسالة. الفضاء غير المسمّى لا يُؤثث.
 *
 * الطريقة: إطار الغرفة باتجاه أطول ضلع فيها ⇐ مستطيل محيط (u, v)؛ كل قطعة تُسند إلى أحد أضلاعه الأربعة وتُزاح على امتداده
 * حتى لا تقطع منطقة فتح باب ولا قطعة سابقة. ما لا يجد مكاناً يُترك (أفضل من وضعه في الممر).
 */

export type FurnitureKind =
  | "bed"
  | "nightstand"
  | "wardrobe"
  | "sofa"
  | "armchair"
  | "coffeeTable"
  | "rug"
  | "tvUnit"
  | "counter"
  | "fridge"
  | "dining"
  | "vanity"
  | "toilet"
  | "shower"
  | "washer"
  | "plant";

/** قطعة أثاث: مركزها في المسقط، وزاوية محورها العرضي (x المحلي)؛ واجهتها (z المحلي) نحو داخل الغرفة */
export type Item = { kind: FurnitureKind; c: Pt; ang: number; w: number; d: number; room: string };

type Box = { u0: number; u1: number; v0: number; v1: number };
type Frame = {
  th: number;
  toL: (p: Pt) => { u: number; v: number };
  toP: (u: number, v: number) => Pt;
  r: Box;
};

const GAP = 0.04;
/** القطع العالية لا توضع أمام شباك (الخزانة، الثلاجة، وحدة التلفزيون، كاونتر المطبخ العلوي) */
const TALL = new Set<FurnitureKind>(["wardrobe", "fridge", "tvUnit"]);

function frameOf(poly: Pt[]): Frame {
  let best = 0;
  let th = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    if (L > best) {
      best = L;
      th = Math.atan2(b.y - a.y, b.x - a.x);
    }
  }
  const c = Math.cos(th);
  const s = Math.sin(th);
  const toL = (p: Pt) => ({ u: p.x * c + p.y * s, v: -p.x * s + p.y * c });
  const toP = (u: number, v: number): Pt => ({ x: u * c - v * s, y: u * s + v * c });
  const ls = poly.map(toL);
  return { th, toL, toP, r: { u0: Math.min(...ls.map((q) => q.u)), u1: Math.max(...ls.map((q) => q.u)), v0: Math.min(...ls.map((q) => q.v)), v1: Math.max(...ls.map((q) => q.v)) } };
}

function inPoly(p: Pt, poly: Pt[]) {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) r = !r;
  }
  return r;
}

const overlap = (a: Box, b: Box, m = 0.02) => a.u0 < b.u1 - m && a.u1 > b.u0 + m && a.v0 < b.v1 - m && a.v1 > b.v0 + m;

/** الأضلاع: 0 ⇐ v=v0، 1 ⇐ u=u1، 2 ⇐ v=v1، 3 ⇐ u=u0 */
type Side = 0 | 1 | 2 | 3;
const SIDES: Side[] = [0, 1, 2, 3];

class Room {
  items: Item[] = [];
  taken: Box[] = [];
  constructor(
    public id: string,
    public f: Frame,
    /** مناطق فتح الأبواب والممرات (لا يوضع فيها شيء) */
    public doors: Box[],
    /** حدود الغرفة الفعلية (المستطيل المحيط قد يشمل ركناً خارجها في الغرف غير المنتظمة) */
    public poly: Pt[],
    /** امتداد الشبابيك على الجدران (شريط رقيق داخل الغرفة) */
    public windows: Box[] = [],
  ) {}

  get W() {
    return this.f.r.u1 - this.f.r.u0;
  }
  get D() {
    return this.f.r.v1 - this.f.r.v0;
  }
  sideLen(s: Side) {
    return s % 2 === 0 ? this.W : this.D;
  }
  /** عمق الغرفة عمودياً على الضلع */
  depth(s: Side) {
    return s % 2 === 0 ? this.D : this.W;
  }
  /** أبعد ضلع عن الأبواب (لرأس السرير والقنفة الرئيسية) */
  quietSides(): Side[] {
    const r = this.f.r;
    const score = (s: Side) =>
      Math.min(
        9,
        ...this.doors.map((z) => {
          const cu = (z.u0 + z.u1) / 2;
          const cv = (z.v0 + z.v1) / 2;
          return s === 0 ? cv - r.v0 : s === 1 ? r.u1 - cu : s === 2 ? r.v1 - cv : cu - r.u0;
        }),
      );
    return [...SIDES].sort((a, b) => score(b) - score(a) || this.sideLen(b) - this.sideLen(a));
  }
  /** المستطيل المحلي لقطعة بطول w على الضلع s وعمق d، مركزها على امتداد الضلع عند t (من بداية الضلع)، مبعدة off عن الجدار */
  boxAt(s: Side, t: number, w: number, d: number, off = GAP): Box {
    const r = this.f.r;
    if (s === 0) return { u0: r.u0 + t - w / 2, u1: r.u0 + t + w / 2, v0: r.v0 + off, v1: r.v0 + off + d };
    if (s === 2) return { u0: r.u0 + t - w / 2, u1: r.u0 + t + w / 2, v0: r.v1 - off - d, v1: r.v1 - off };
    if (s === 1) return { u0: r.u1 - off - d, u1: r.u1 - off, v0: r.v0 + t - w / 2, v1: r.v0 + t + w / 2 };
    return { u0: r.u0 + off, u1: r.u0 + off + d, v0: r.v0 + t - w / 2, v1: r.v0 + t + w / 2 };
  }
  free(b: Box, kind?: FurnitureKind) {
    const r = this.f.r;
    if (b.u0 < r.u0 - 0.01 || b.u1 > r.u1 + 0.01 || b.v0 < r.v0 - 0.01 || b.v1 > r.v1 + 0.01) return false;
    if (this.doors.some((z) => overlap(b, z)) || this.taken.some((z) => overlap(b, z))) return false;
    if (kind && TALL.has(kind) && this.windows.some((z) => overlap(b, z))) return false;
    // القطعة كلها داخل الغرفة الفعلية
    const m = 0.03;
    const pts: [number, number][] = [
      [b.u0 + m, b.v0 + m],
      [b.u1 - m, b.v0 + m],
      [b.u1 - m, b.v1 - m],
      [b.u0 + m, b.v1 - m],
      [(b.u0 + b.u1) / 2, (b.v0 + b.v1) / 2],
    ];
    return pts.every(([u, v]) => inPoly(this.f.toP(u, v), this.poly));
  }
  /** خلف القطعة جدار فعلاً (لا فراغ الغرفة): نقطتان خلف ظهرها بقليل خارج حدود الغرفة */
  backed(s: Side, b: Box) {
    const e = 0.2;
    const q: [number, number][] =
      s === 0
        ? [[b.u0 + 0.1, b.v0 - e], [b.u1 - 0.1, b.v0 - e]]
        : s === 2
          ? [[b.u0 + 0.1, b.v1 + e], [b.u1 - 0.1, b.v1 + e]]
          : s === 1
            ? [[b.u1 + e, b.v0 + 0.1], [b.u1 + e, b.v1 - 0.1]]
            : [[b.u0 - e, b.v0 + 0.1], [b.u0 - e, b.v1 - 0.1]];
    return q.every(([u, v]) => !inPoly(this.f.toP(u, v), this.poly));
  }
  /** يضع القطعة على الضلع s في أول موضع حر حسب التفضيل؛ يعيد المستطيل أو null */
  place(kind: FurnitureKind, s: Side, w: number, d: number, pref: "center" | "start" | "end" = "center", off = GAP): Box | null {
    const L = this.sideLen(s);
    if (w + 2 * GAP > L || d + off > this.depth(s)) return null;
    const lo = w / 2 + GAP;
    const hi = L - w / 2 - GAP;
    const ts: number[] = [];
    for (let t = lo; t <= hi + 1e-6; t += 0.05) ts.push(t);
    const key = (t: number) => (pref === "center" ? Math.abs(t - L / 2) : pref === "start" ? t : -t);
    ts.sort((a, b) => key(a) - key(b));
    for (const t of ts) {
      const b = this.boxAt(s, t, w, d, off);
      if (this.free(b, kind) && this.backed(s, b)) {
        this.add(kind, s, b, w, d);
        return b;
      }
    }
    return null;
  }
  add(kind: FurnitureKind, s: Side, b: Box, w: number, d: number, solid = true) {
    // اتجاه الواجهة (نحو الداخل) ثم محور العرض t بحيث n = (−t.y, t.x)
    const nl = s === 0 ? { u: 0, v: 1 } : s === 1 ? { u: -1, v: 0 } : s === 2 ? { u: 0, v: -1 } : { u: 1, v: 0 };
    const n = this.f.toP(nl.u, nl.v);
    const t = { x: n.y, y: -n.x };
    this.items.push({ kind, c: this.f.toP((b.u0 + b.u1) / 2, (b.v0 + b.v1) / 2), ang: Math.atan2(t.y, t.x), w, d, room: this.id });
    if (solid) this.taken.push(b);
  }
  /**
   * قطعة حرّة في أي موضع فارغ من الغرفة (ميز الطعام مع كراسيه، نبتة): نمسح شبكة 10 سم ونختار الأبعد عن القطع الموضوعة.
   * reserveD: العمق المحجوز (مثلاً الميز مع الكراسي) أكبر من عمق القطعة نفسها.
   */
  anywhere(kind: FurnitureKind, w: number, d: number, reserveW = w, reserveD = d, along: Side = 0): Box | null {
    const r = this.f.r;
    const [bw, bd] = along % 2 === 0 ? [reserveW, reserveD] : [reserveD, reserveW];
    let best: { b: Box; score: number } | null = null;
    for (let u = r.u0 + bw / 2 + 0.15; u <= r.u1 - bw / 2 - 0.15 + 1e-6; u += 0.1)
      for (let v = r.v0 + bd / 2 + 0.15; v <= r.v1 - bd / 2 - 0.15 + 1e-6; v += 0.1) {
        const b = { u0: u - bw / 2, u1: u + bw / 2, v0: v - bd / 2, v1: v + bd / 2 };
        if (!this.free(b, kind)) continue;
        // الأبعد عن القطع الأخرى (مسافة الحافة لأقرب قطعة)، مع تفضيل خفيف لوسط المساحة الفارغة
        const gap = Math.min(9, ...this.taken.map((t) => Math.max(t.u0 - b.u1, b.u0 - t.u1, t.v0 - b.v1, b.v0 - t.v1)));
        const score = Math.min(gap, 1.2);
        if (!best || score > best.score + 1e-6) best = { b, score };
      }
    if (!best || best.score < 0.5) return null;
    this.add(kind, along, best.b, w, d);
    return best.b;
  }
  /** قطعة في وسط الغرفة (طاولة، سجادة) */
  center(kind: FurnitureKind, w: number, d: number, solid: boolean, along: Side = 0) {
    const r = this.f.r;
    const cu = (r.u0 + r.u1) / 2;
    const cv = (r.v0 + r.v1) / 2;
    const [bw, bd] = along % 2 === 0 ? [w, d] : [d, w];
    const b = { u0: cu - bw / 2, u1: cu + bw / 2, v0: cv - bd / 2, v1: cv + bd / 2 };
    if (solid && !this.free(b)) return null;
    if (!solid && this.doors.some((z) => overlap(b, z, 0.3))) return null;
    this.add(kind, along, b, w, d, solid);
    return b;
  }
}

const opp = (s: Side) => ((s + 2) % 4) as Side;
const adj = (s: Side): [Side, Side] => [((s + 1) % 4) as Side, ((s + 3) % 4) as Side];

function bedroom(R: Room) {
  for (const s of R.quietSides()) {
    const w = R.W * R.D >= 10 ? 1.6 : 1.2;
    const bed = R.place("bed", s, w, 2.05);
    if (!bed) continue;
    const t = s % 2 === 0 ? ((bed.u0 + bed.u1) / 2 - R.f.r.u0) : ((bed.v0 + bed.v1) / 2 - R.f.r.v0);
    for (const k of [-1, 1]) {
      const b = R.boxAt(s, t + k * (w / 2 + 0.3), 0.45, 0.42);
      if (R.free(b)) R.add("nightstand", s, b, 0.45, 0.42);
    }
    // الخزانة على ضلع مجاور أو مقابل
    for (const s2 of [...adj(s), opp(s)]) {
      const L = Math.min(2.4, R.sideLen(s2) - 0.9);
      if (L >= 1.2 && R.place("wardrobe", s2, Math.max(1.2, Math.floor(L / 0.6) * 0.6), 0.6, "end")) break;
    }
    return;
  }
}

function living(R: Room, majlis: boolean) {
  const order = R.quietSides();
  const s = order[0];
  const main = R.place("sofa", s, Math.min(2.4, R.sideLen(s) - 0.8), 0.9);
  if (!main) return;
  if (majlis) {
    // الاستقبال العراقي: قنفات على ثلاثة جدران
    for (const s2 of adj(s)) {
      const L = Math.min(2.2, R.sideLen(s2) - 2.2);
      if (L >= 1.2) R.place("sofa", s2, L, 0.85);
    }
  } else {
    const o = opp(s);
    if (R.depth(s) >= 3.4) R.place("tvUnit", o, Math.min(1.8, R.sideLen(o) - 0.6), 0.42);
    for (const s2 of adj(s)) if (R.depth(s2) >= 3) R.place("armchair", s2, 0.85, 0.85);
  }
  R.center("rug", Math.min(2.6, R.sideLen(s) - 1.4), Math.min(1.9, R.depth(s) - 2.2), false, s);
  if (R.depth(s) >= 2.8) R.center("coffeeTable", 1.1, 0.6, true, s);
  for (const s3 of [opp(s), ...adj(s)]) if (R.place("plant", s3, 0.45, 0.45, "start")) break;
  // الصالة الواسعة: ميز طعام بأربعة كراسي في المساحة الفارغة (كما في صور العرض)
  if (!majlis && R.W * R.D >= 16) R.anywhere("dining", 1.4, 0.85, 1.6, 0.85 + 0.95, s);
}

function kitchen(R: Room) {
  // الكاونتر الرئيسي على أهدأ ضلع يتسع له؛ إن لم يتسع الضلع الأول نجرب البقية بالترتيب
  let s = R.quietSides()[0];
  for (const c of R.quietSides()) {
    if (R.place("counter", c, Math.max(1.2, R.sideLen(c) - 0.15), 0.62) || R.place("counter", c, Math.min(2.4, R.sideLen(c) - 0.9), 0.62)) {
      s = c;
      break;
    }
  }
  for (const s2 of adj(s)) if (R.place("fridge", s2, 0.75, 0.7, "start")) break;
  for (const s2 of adj(s)) {
    const L = Math.min(2.4, R.sideLen(s2) - 1.6);
    if (L >= 1.2 && R.place("counter", s2, L, 0.62, "start")) break;
  }
  if (R.W * R.D >= 12) R.center("dining", 1.4, 0.85, true, s);
}

function bath(R: Room) {
  const sides = R.quietSides();
  const area2 = R.W * R.D;
  if (area2 >= 3.4) {
    for (const s of sides) if (R.place("shower", s, 0.9, 0.9, "end", 0)) break;
  }
  for (const s of sides) if (R.place("toilet", s, 0.4, 0.66, "center")) break;
  for (const s of sides) if (R.place("vanity", s, Math.min(0.9, R.sideLen(s) - 0.3), 0.48, "start")) break;
}

function laundry(R: Room) {
  for (const s of R.quietSides()) if (R.place("washer", s, 0.6, 0.6, "start")) return;
}

/** مناطق الأبواب والفتحات الملاصقة لمستطيل الغرفة؛ مع windows: امتداد الشبابيك بعمق رقيق */
function doorZones(m: QModel, f: Frame, windows = false): Box[] {
  const r = f.r;
  const out: Box[] = [];
  for (const o of m.openings) {
    if ((o.type === "window") !== windows) continue;
    const w = m.walls.find((x) => x.id === o.wallId);
    if (!w) continue;
    const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1;
    const P = (s: number): Pt => ({ x: w.a.x + ((w.b.x - w.a.x) * s) / L, y: w.a.y + ((w.b.y - w.a.y) * s) / L });
    const a = f.toL(P(o.at - o.width.v / 2));
    const b = f.toL(P(o.at + o.width.v / 2));
    const reach = windows ? 0.5 : Math.max(0.9, o.width.v) + 0.1;
    const t = w.t.v / 2 + 0.25;
    const u0 = Math.min(a.u, b.u) - 0.1;
    const u1 = Math.max(a.u, b.u) + 0.1;
    const v0 = Math.min(a.v, b.v) - 0.1;
    const v1 = Math.max(a.v, b.v) + 0.1;
    const mu = (u0 + u1) / 2;
    const mv = (v0 + v1) / 2;
    const inU = mu > r.u0 - t && mu < r.u1 + t;
    const inV = mv > r.v0 - t && mv < r.v1 + t;
    if (!inU || !inV) continue;
    if (Math.abs(mv - r.v0) <= t) out.push({ u0, u1, v0: r.v0 - 0.1, v1: r.v0 + reach });
    else if (Math.abs(mv - r.v1) <= t) out.push({ u0, u1, v0: r.v1 - reach, v1: r.v1 + 0.1 });
    else if (Math.abs(mu - r.u0) <= t) out.push({ u0: r.u0 - 0.1, u1: r.u0 + reach, v0, v1 });
    else if (Math.abs(mu - r.u1) <= t) out.push({ u0: r.u1 - reach, u1: r.u1 + 0.1, v0, v1 });
  }
  return out;
}

/** أكبر مستطيل (باتجاه الإطار) داخل غرفة غير منتظمة (حرف L مثلاً): شبكة 10 سم وأكبر مستطيل في مصفوفة ثنائية */
function largestRect(f: Frame, poly: Pt[]): Box | null {
  const r = f.r;
  const step = 0.1;
  const nu = Math.max(1, Math.round((r.u1 - r.u0) / step));
  const nv = Math.max(1, Math.round((r.v1 - r.v0) / step));
  if (nu * nv > 250_000) return null;
  const h = new Array<number>(nu).fill(0);
  let best: Box | null = null;
  let bestA = 0;
  for (let j = 0; j < nv; j++) {
    const v = r.v0 + (j + 0.5) * step;
    for (let i = 0; i < nu; i++) h[i] = inPoly(f.toP(r.u0 + (i + 0.5) * step, v), poly) ? h[i] + 1 : 0;
    // أكبر مستطيل في المدرج التكراري للصف الحالي
    const st: number[] = [];
    for (let i = 0; i <= nu; i++) {
      const cur = i === nu ? 0 : h[i];
      while (st.length && h[st[st.length - 1]] >= cur) {
        const top = st.pop()!;
        const height = h[top];
        const left = st.length ? st[st.length - 1] + 1 : 0;
        const A = height * (i - left);
        if (A > bestA) {
          bestA = A;
          best = { u0: r.u0 + left * step, u1: r.u0 + i * step, v0: r.v0 + (j + 1 - height) * step, v1: r.v0 + (j + 1) * step };
        }
      }
      st.push(i);
    }
  }
  return best;
}

export type FurnishUse = RoomUse | "laundry" | "reception";

export function furnishUse(name: string, wet: "bath" | "kitchen" | null): FurnishUse | null {
  const n = name.trim();
  if (/^فضاء\s*\d+$/.test(n)) return null;
  if (/غسال|laundry/i.test(n)) return "laundry";
  if (/استقبال|ضيوف|مجلس|reception/i.test(n)) return "reception";
  const u = roomUse(n, wet);
  if (u === "other" && /غرف|room/i.test(n)) return "bedroom";
  return u === "other" || u === "outdoor" ? null : u;
}

/** avoid: مضلعات يُمنع وضع الأثاث فوقها (الدرج) */
export function furnish(m: QModel, avoid: Pt[][] = []): Item[] {
  const out: Item[] = [];
  for (const room of m.rooms) {
    if (room.polygon.length < 3) continue;
    let use = furnishUse(room.name, room.wet.v);
    if (!use) continue;
    // «مطبخ بارد» مفتوح على الصالة (فضاء كبير): يُؤثث صالة
    if (use === "kitchen" && area(room.polygon) > 20) use = "living";
    let f = frameOf(room.polygon);
    // الغرف غير المستطيلة كثيراً (حرف L): تُؤثث في أكبر مستطيل داخلها؛ الأضلاع المفتوحة منه لا يُسند إليها شيء (backed)
    const fill = area(room.polygon) / Math.max(0.01, (f.r.u1 - f.r.u0) * (f.r.v1 - f.r.v0));
    if (fill < 0.7) {
      const sub = largestRect(f, room.polygon);
      if (!sub || (sub.u1 - sub.u0) * (sub.v1 - sub.v0) < 6) continue;
      f = { ...f, r: sub };
    }
    const R = new Room(room.id, f, doorZones(m, f), room.polygon, doorZones(m, f, true));
    for (const poly of avoid) {
      const ls = poly.map(f.toL);
      R.taken.push({ u0: Math.min(...ls.map((q) => q.u)) - 0.3, u1: Math.max(...ls.map((q) => q.u)) + 0.3, v0: Math.min(...ls.map((q) => q.v)) - 0.3, v1: Math.max(...ls.map((q) => q.v)) + 0.3 });
    }
    if (use === "bedroom") bedroom(R);
    else if (use === "living") living(R, false);
    else if (use === "reception") living(R, true);
    else if (use === "kitchen") kitchen(R);
    else if (use === "bath") bath(R);
    else if (use === "laundry") laundry(R);
    out.push(...R.items);
  }
  return out;
}
