import type { QConfig } from "@/config/quantities";
import { fmtN, line, sum, weakest, type S } from "../core";
import type { Line, QModel } from "../model";
import { resolveBands } from "./bands";
import type { ElementVolume } from "./concrete";
import type { RoomCalc } from "./rooms";

/**
 * [ح] أعمال التربة
 *  الحفر = (ط + 2 × مسافة العمل) × (ع + 2 × مسافة العمل) × عمق الحفر (والأشرطة: اتحاد الأشرطة الموسّعة × العمق)
 *  الردم = الحفر − ما يقع تحت الأرض (القواعد، الأسس، الحصيرة، الجسور الأرضية، النظافة، البناء تحت الأرض)
 *  الدفن تحت الأرضيات = مساحات الغرف × سمك الدفن
 *  النقل = (الحفر − الردم) × معامل الانتفاخ
 */
export function earthSection(m: QModel, cfg: QConfig, els: ElementVolume[], rooms: RoomCalc[]): Line[] {
  const d = cfg.general.decimals.value;
  const f = (x: number) => fmtN(x, d);
  const ws = cfg.earth.workingSpace.value;
  const D = m.foundations.depth.v;
  const fnd = m.foundations;
  const parts: { v: number; formula: string; from: S }[] = [];

  if (fnd.footings.length) {
    parts.push({
      v: sum(fnd.footings.map((x) => (x.l.v + 2 * ws) * (x.w.v + 2 * ws) * D * x.count.v)),
      formula: fnd.footings.map((x) => `(${f(x.l.v)}+${f(2 * ws)})×(${f(x.w.v)}+${f(2 * ws)})×${f(D)}×${f(x.count.v)}`).join(" + "),
      from: weakest(fnd.depth, ...fnd.footings.flatMap((x) => [x.l, x.w, x.count])),
    });
  }
  if (fnd.strips.length) {
    const res = resolveBands(
      fnd.strips.map((s, i) => ({ id: s.id, a: s.a, b: s.b, w: s.w.v + 2 * ws, priority: i })),
      [],
      cfg.walls.joinTolerance.value,
    );
    parts.push({ v: sum(res.map((r) => r.effective)) * D, formula: `اتحاد الأشرطة بعرض (ع + ${f(2 * ws)}) × ${f(D)}`, from: weakest(fnd.depth, ...fnd.strips.map((s) => s.w)) });
  }
  if (fnd.raft) {
    const r = fnd.raft;
    parts.push({ v: (r.l.v + 2 * ws) * (r.w.v + 2 * ws) * D, formula: `(${f(r.l.v)}+${f(2 * ws)})×(${f(r.w.v)}+${f(2 * ws)})×${f(D)}`, from: weakest(fnd.depth, r.l, r.w) });
  }

  const lines: Line[] = [];
  if (parts.length) {
    const exc = sum(parts.map((p) => p.v));
    const from = weakest(...parts.map((p) => p.from));
    lines.push(line(cfg, { key: "earth.excavation", title: "الحفريات", unit: "م³", net: exc, from, formula: parts.map((p) => p.formula).join(" + ") }));
    const below = els.filter((e) => ["footings", "strips", "raft", "groundBeams", "blinding"].includes(e.key));
    const bm = fnd.belowGradeMasonry.v;
    const occupied = sum(below.map((e) => e.volume)) + bm;
    const backfill = Math.max(0, exc - occupied);
    const bFrom = weakest(from, ...below.map((e) => e.from), bm > 0 ? fnd.belowGradeMasonry : null);
    lines.push(
      line(cfg, {
        key: "earth.backfill",
        title: "الردم حول الأسس",
        unit: "م³",
        net: backfill,
        from: bFrom,
        formula: `${f(exc)} − (${below.map((e) => f(e.volume)).join(" + ") || "0"}${bm > 0 ? ` + ${f(bm)}` : ""})`,
        note: "لا يشمل رقاب الأعمدة تحت الأرض",
      }),
    );
    const sw = cfg.earth.swell.value;
    lines.push(line(cfg, { key: "earth.haul", title: "نقل الفائض", unit: "م³", net: (exc - backfill) * sw, from: bFrom, formula: `(${f(exc)} − ${f(backfill)}) × ${f(sw)}` }));
  }
  if (rooms.length) {
    const A = sum(rooms.map((r) => r.area));
    const t = cfg.earth.floorFill.value;
    lines.push(line(cfg, { key: "earth.floorFill", title: "دفن وحدل تحت الأرضيات", unit: "م³", net: A * t, from: weakest(...rooms.map((r) => r.from), { src: "default", conf: null }), refs: rooms.map((r) => r.no), formula: `${f(A)} × ${f(t)}` }));
  }
  return lines;
}
