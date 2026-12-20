import type { QConfig } from "@/config/quantities";
import { fmtN, line, numCell, sum, weakest, withWaste, type S } from "../core";
import { area } from "../geom";
import { elementLabels, type ElementKey, type Line, type QModel, type QStrip, type Table } from "../model";
import { resolveBands } from "./bands";
import { concreteLines } from "./mix";
import { columnNo, type OpeningCalc } from "./walls";

/**
 * [و] الخرسانة
 *  القواعد = ط × ع × س × العدد؛ الأسس الشريطية والجسور الأرضية = مساحة اتحاد الأشرطة × العمق؛ الحصيرة = ط × ع × س
 *  النظافة = (البعد + 2 × الزيادة) لكل اتجاه × سمك النظافة
 *  الأعمدة = ع × ع × (ارتفاع الطابق − السقف) × الطوابق؛ الجسور = الطول الصافي × العرض × (العمق − السقف)
 *  السقف = (مساحة البصمة − فتحات السقف) × السمك؛ الدرج = البلاطة المائلة + الدرجات (½ × القائمة × النائمة × العرض) + البسطات
 *  الخلطة الإنشائية 1:a:b والنظافة 1:a':b' (لا تحليل مواد للخرسانة الجاهزة)
 */

export type ElementVolume = { key: ElementKey | "blinding"; volume: number; from: S; refs: string[]; formula: string };

function stripsVolume(strips: QStrip[], cfg: QConfig, widen: number, height: (s: QStrip) => number) {
  const res = resolveBands(
    strips.map((s, i) => ({ id: s.id, a: s.a, b: s.b, w: s.w.v + 2 * widen, priority: i })),
    [],
    cfg.walls.joinTolerance.value,
  );
  return sum(res.map((r, i) => r.effective * height(strips[i])));
}

export function concreteElements(m: QModel, cfg: QConfig, openings: OpeningCalc[]): ElementVolume[] {
  const d = cfg.general.decimals.value;
  const f = (x: number) => fmtN(x, d);
  const floors = m.floor.count.v;
  const out: ElementVolume[] = [];
  const fnd = m.foundations;
  const margin = cfg.concrete.blindingMargin.value;
  const bThk = cfg.concrete.blindingThickness.value;
  const blindParts: { v: number; from: S; formula: string }[] = [];

  if (fnd.footings.length) {
    const fs = fnd.footings;
    out.push({
      key: "footings",
      volume: sum(fs.map((x) => x.l.v * x.w.v * x.h.v * x.count.v)),
      from: weakest(...fs.flatMap((x) => [x.l, x.w, x.h, x.count])),
      refs: fs.map((x) => x.code ?? x.id),
      formula: fs.map((x) => `${f(x.l.v)}×${f(x.w.v)}×${f(x.h.v)}×${f(x.count.v)}`).join(" + "),
    });
    blindParts.push({
      v: sum(fs.map((x) => (x.l.v + 2 * margin) * (x.w.v + 2 * margin) * bThk * x.count.v)),
      from: weakest(...fs.flatMap((x) => [x.l, x.w, x.count])),
      formula: fs.map((x) => `(${f(x.l.v)}+${f(2 * margin)})×(${f(x.w.v)}+${f(2 * margin)})×${f(bThk)}×${f(x.count.v)}`).join(" + "),
    });
  }
  for (const kind of ["strip", "groundBeam"] as const) {
    const ss = fnd.strips.filter((s) => s.kind === kind);
    if (!ss.length) continue;
    const from = weakest(...ss.flatMap((s) => [s.w, s.d]));
    out.push({
      key: kind === "strip" ? "strips" : "groundBeams",
      volume: stripsVolume(ss, cfg, 0, (s) => s.d.v),
      from,
      refs: ss.map((s) => s.id),
      formula: "مساحة اتحاد الأشرطة (بلا تكرار التقاطعات) × العمق",
    });
    if (kind === "strip") blindParts.push({ v: stripsVolume(ss, cfg, margin, () => bThk), from, formula: `اتحاد الأشرطة بعرض (ع + ${f(2 * margin)}) × ${f(bThk)}` });
  }
  if (fnd.raft) {
    const r = fnd.raft;
    out.push({ key: "raft", volume: r.l.v * r.w.v * r.h.v, from: weakest(r.l, r.w, r.h), refs: [], formula: `${f(r.l.v)}×${f(r.w.v)}×${f(r.h.v)}` });
    blindParts.push({ v: (r.l.v + 2 * margin) * (r.w.v + 2 * margin) * bThk, from: weakest(r.l, r.w), formula: `(${f(r.l.v)}+${f(2 * margin)})×(${f(r.w.v)}+${f(2 * margin)})×${f(bThk)}` });
  }
  if (blindParts.length) {
    out.push({ key: "blinding", volume: sum(blindParts.map((b) => b.v)), from: weakest(...blindParts.map((b) => b.from)), refs: [], formula: blindParts.map((b) => b.formula).join(" + ") });
  }

  const manualCols = m.simple?.columns;
  if (m.simple?.include.columns && manualCols && manualCols.count > 0 && manualCols.w > 0 && manualCols.d > 0) {
    const h = m.floor.height.v - m.floor.slab.v;
    out.push({
      key: "columns",
      volume: manualCols.count * manualCols.w * manualCols.d * h * floors,
      from: weakest(m.floor.height, m.floor.slab, m.floor.count),
      refs: [],
      formula: `${f(manualCols.count)} عمود × ${f(manualCols.w)}×${f(manualCols.d)} × (${f(m.floor.height.v)} − ${f(m.floor.slab.v)}) × ${f(floors)} طابق`,
    });
  } else if (m.columns.length) {
    const h = m.floor.height.v - m.floor.slab.v;
    out.push({
      key: "columns",
      volume: sum(m.columns.map((c) => c.w.v * c.d.v * h)) * floors,
      from: weakest(m.floor.height, m.floor.slab, m.floor.count, ...m.columns.flatMap((c) => [c.w, c.d, c.geo])),
      refs: m.columns.map((_, i) => columnNo(i)),
      formula: `Σ ع×ع × (${f(m.floor.height.v)} − ${f(m.floor.slab.v)}) × ${f(floors)}: ` + m.columns.map((c) => `${f(c.w.v)}×${f(c.d.v)}`).join(" + "),
    });
  }
  if (m.beams.length) {
    const s = m.floor.slab.v;
    out.push({
      key: "beams",
      volume: sum(m.beams.map((b) => b.clearLength.v * b.w.v * Math.max(0, b.d.v - s))) * floors,
      from: weakest(m.floor.slab, m.floor.count, ...m.beams.flatMap((b) => [b.clearLength, b.w, b.d])),
      refs: m.beams.map((b) => b.id),
      formula: `Σ الطول × العرض × (العمق − ${f(s)}) × ${f(floors)}: ` + m.beams.map((b) => `${f(b.clearLength.v)}×${f(b.w.v)}×(${f(b.d.v)}−${f(s)})`).join(" + "),
    });
  }
  if (m.footprint) {
    const A = area(m.footprint.polygon);
    const voids = sum(m.slabVoids.map((v) => area(v.polygon)));
    out.push({
      key: "slab",
      volume: Math.max(0, A - voids) * m.floor.slab.v * floors,
      from: weakest(m.footprint.geo, m.floor.slab, m.floor.count),
      refs: m.slabVoids.map((v) => v.name),
      formula: `(${f(A)} − ${f(voids)}) × ${f(m.floor.slab.v)} × ${f(floors)}`,
    });
  }
  if (m.stairs.length && m.simple) {
    // طريقة العناصر: كل باية كتلة = العرض × ارتفاع القائمة × عمق النائمة (ثوابت الإعدادات)، والمدخل عدد البايات فقط
    const W = cfg.stairs.width.value;
    const R = cfg.stairs.riser.value;
    const T = cfg.stairs.tread.value;
    const n = sum(m.stairs.map((s) => s.steps.v));
    out.push({
      key: "stairs",
      volume: n * W * R * T,
      from: weakest(...m.stairs.map((s) => s.steps)),
      refs: m.stairs.map((s) => s.id),
      formula: `${f(n)} باية × ${f(W)} × ${f(R)} × ${f(T)}`,
    });
  } else if (m.stairs.length) {
    const parts = m.stairs.map((s) => {
      const inclined = s.steps.v * Math.hypot(s.riser.v, s.tread.v);
      const v = inclined * s.width.v * s.waist.v + (s.steps.v * s.riser.v * s.tread.v * s.width.v) / 2 + s.landingArea.v * s.waist.v;
      return { v, formula: `${f(inclined)}×${f(s.width.v)}×${f(s.waist.v)} + ${f(s.steps.v)}×½×${f(s.riser.v)}×${f(s.tread.v)}×${f(s.width.v)} + ${f(s.landingArea.v)}×${f(s.waist.v)}` };
    });
    out.push({
      key: "stairs",
      volume: sum(parts.map((p) => p.v)),
      from: weakest(...m.stairs.flatMap((s) => [s.steps, s.width, s.riser, s.tread, s.waist, s.landingArea])),
      refs: m.stairs.map((s) => s.id),
      formula: parts.map((p) => p.formula).join(" + "),
    });
  }
  if (openings.length && (!m.simple || m.simple.include.lintels)) {
    out.push({
      key: "lintels",
      volume: sum(openings.map((o) => o.lintelVolume)),
      from: weakest(...openings.map((o) => o.from)),
      refs: openings.map((o) => o.no),
      formula: "= خرسانة الأعتاب في جدول الفتحات",
    });
  }
  // طريقة العناصر: لا يُحسب إلا ما أضافه المستخدم (والنظافة تتبع الأسس)
  if (m.simple) {
    const inc = m.simple.include;
    const anyFoundation = !!(inc.footings || inc.strips || inc.raft);
    return out.filter((e) => (e.key === "blinding" ? anyFoundation && !!m.simple?.blinding : !!inc[e.key]));
  }
  return out;
}

export function concreteSection(m: QModel, cfg: QConfig, els: ElementVolume[]): { table: Table; lines: Line[] } {
  const d = cfg.general.decimals.value;
  const f = (x: number) => fmtN(x, d);
  const waste = cfg.concrete.waste.value;
  const table: Table = {
    key: "concrete",
    title: "خرسانة العناصر",
    columns: [
      { key: "el", label: "العنصر" },
      { key: "volume", label: "الحجم", unit: "م³" },
      { key: "formula", label: "المعادلة" },
    ],
    rows: els.map((e) => ({ el: elementLabels[e.key], volume: numCell(e.volume, d, e.from), formula: e.formula })),
  };
  const lines: Line[] = els.map((e) =>
    line(cfg, { key: `concrete.${e.key}`, title: `خرسانة ${elementLabels[e.key]}`, unit: "م³", net: e.volume, wastePct: waste, from: e.from, refs: e.refs, formula: `${e.formula} = ${f(e.volume)} م³` }),
  );
  const structural = els.filter((e) => e.key !== "blinding");
  const blinding = els.filter((e) => e.key === "blinding");
  if (structural.length) {
    const V = sum(structural.map((e) => e.volume));
    const from = weakest(...structural.map((e) => e.from));
    lines.push(line(cfg, { key: "concrete.structural", title: "مجموع الخرسانة الإنشائية", unit: "م³", net: V, wastePct: waste, from, formula: structural.map((e) => f(e.volume)).join(" + ") }));
    if (!m.readyMix.v) lines.push(...concreteLines(cfg, "concrete.structural", "الخرسانة الإنشائية", V * withWaste(waste), cfg.concrete.sand.value, cfg.concrete.gravel.value, 0, from));
  }
  if (blinding.length && !m.readyMix.v) {
    const V = sum(blinding.map((e) => e.volume));
    lines.push(...concreteLines(cfg, "concrete.blinding", "خرسانة النظافة", V * withWaste(waste), cfg.concrete.blindingSand.value, cfg.concrete.blindingGravel.value, 0, weakest(...blinding.map((e) => e.from))));
  }
  return { table, lines };
}
