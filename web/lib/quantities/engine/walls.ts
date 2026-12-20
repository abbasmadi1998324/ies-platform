import type { QConfig } from "@/config/quantities";
import { fmtN, line, sum, weakest, withWaste, type S } from "../core";
import { dist, rectAround } from "../geom";
import type { Line, Masonry, QModel, QOpening, QWall, Table } from "../model";
import { resolveBands } from "./bands";
import { mortarLines } from "./mix";
import { wallRoomLinks } from "./adjacency";
import { roomNo } from "./rooms";

/**
 * [أ] الجدران
 *  Hw = ارتفاع الطابق − سمك السقف (أو − عمق الجسر للجدار تحت جسر)
 *  المساحة الإجمالية = الطول بعد معالجة التقاطعات × Hw
 *  الصافية = الإجمالية − الفتحات (حسب قاعدة الخصم)
 *  الحجم الصافي = الصافية × t − الأعمدة داخل الجدار − الأعتاب
 *  الطابوق/م³ = 1 ÷ [(l+j)(w+j)(h+j)]،  البلوك/م² = 1 ÷ [(l+j)(h+j)]
 *  المونة (من الأبعاد، بلا معامل تقديري — ديسمبر 2026):
 *    طابوق: الحجم الصافي × [1 − (l×w×h) ÷ ((l+j)(w+j)(h+j))]   = حجم المفاصل حول كل طابوقة
 *    بلوك:  الحجم الصافي × [1 − (l×h) ÷ ((l+j)(h+j))]          = حجم المفاصل في وجه الجدار × السماكة
 *  ثم تحليل الخلطة 1:n
 */

export type OpeningCalc = {
  id: string;
  no: string;
  wallId: string;
  wallNo: string;
  type: QOpening["type"];
  role: QOpening["role"];
  code: string;
  width: number;
  height: number;
  sill: number;
  area: number;
  deducted: boolean;
  lintelLength: number;
  lintelVolume: number;
  t: number;
  external: boolean;
  from: S;
};

export type WallCalc = {
  id: string;
  no: string;
  kind: QWall["kind"]["v"];
  material: Masonry;
  t: number;
  axis: number;
  /** الطول بعد معالجة التقاطعات (قبل خصم الأعمدة) */
  length: number;
  hw: number;
  underBeam: boolean;
  gross: number;
  openings: number;
  net: number;
  columnsVolume: number;
  lintelsVolume: number;
  volume: number;
  /** مساحة البناء الفعلية = الحجم ÷ السماكة (لحساب البلوك) */
  masonryArea: number;
  from: S;
  hwFrom: S;
  /** الغرف التي يحدّها الجدار (أرقامها) وطول كل حدّ — الجدار المشترك يظهر في غرفتين ويُحسب في الإجمالي مرة واحدة */
  rooms: { no: string; length: number }[];
};

export const wallNo = (i: number) => `ج${i + 1}`;
export const openingNo = (i: number) => `ف${i + 1}`;
export const columnNo = (i: number) => `ع${i + 1}`;

export function wallHeight(w: QWall, m: QModel): { v: number; from: S } {
  const cut = w.underBeam.v ? m.floor.beamDepth : m.floor.slab;
  return { v: m.floor.height.v - cut.v, from: weakest(m.floor.height, cut, w.underBeam) };
}

export function analyzeWalls(m: QModel, cfg: QConfig): { walls: WallCalc[]; openings: OpeningCalc[] } {
  const cols = m.columns.map((c) => rectAround(c.c, c.w.v, c.d.v));
  // الأولوية: الأسمك ثم الخارجي ثم الأطول
  const sorted = [...m.walls].sort((x, y) => y.t.v - x.t.v || (x.kind.v === y.kind.v ? 0 : x.kind.v === "external" ? -1 : 1) || dist(y.a, y.b) - dist(x.a, x.b));
  const prio = new Map(sorted.map((w, i) => [w.id, i]));
  const bands = resolveBands(
    m.walls.map((w) => ({ id: w.id, a: w.a, b: w.b, w: w.t.v, priority: prio.get(w.id) ?? 0 })),
    cols,
    cfg.walls.joinTolerance.value,
  );
  const minArea = cfg.openings.deductMinArea.value;

  const wallIndex = new Map(m.walls.map((w, i) => [w.id, i]));
  const openings: OpeningCalc[] = m.openings.map((o, i) => {
    const wi = wallIndex.get(o.wallId);
    const w = wi === undefined ? null : m.walls[wi];
    const t = w?.t.v ?? 0;
    const hw = w ? wallHeight(w, m).v : m.floor.height.v;
    // الفتحة لا تتجاوز ارتفاع الجدار الصافي
    const height = Math.max(0, Math.min(o.height.v, hw - o.sill.v));
    const area = o.width.v * height;
    const lintelLength = o.width.v + 2 * cfg.openings.lintelBearing.value;
    return {
      id: o.id,
      no: openingNo(i),
      wallId: o.wallId,
      wallNo: wi === undefined ? "—" : wallNo(wi),
      type: o.type,
      role: o.role,
      code: o.code ?? "",
      width: o.width.v,
      height,
      sill: o.sill.v,
      area,
      deducted: minArea <= 0 || area >= minArea,
      lintelLength,
      lintelVolume: lintelLength * t * cfg.openings.lintelDepth.value,
      t,
      external: w?.kind.v === "external",
      from: weakest(o.width, o.height, o.sill, o.geo, w?.t),
    };
  });

  const links = wallRoomLinks(m, cfg);
  const roomIdx = new Map(m.rooms.map((r, i) => [r.id, i]));
  const walls: WallCalc[] = m.walls.map((w, i) => {
    const band = bands.find((b) => b.id === w.id)!;
    const t = w.t.v;
    const h = wallHeight(w, m);
    const length = t > 0 ? (band.effective + band.inColumns) / t : 0;
    const own = openings.filter((o) => o.wallId === w.id && o.deducted);
    const openingsArea = sum(own.map((o) => o.area));
    const gross = length * h.v;
    const net = Math.max(0, gross - openingsArea);
    const columnsVolume = band.inColumns * h.v;
    const lintelsVolume = sum(own.map((o) => o.lintelVolume));
    const volume = Math.max(0, net * t - columnsVolume - lintelsVolume);
    return {
      id: w.id,
      no: wallNo(i),
      kind: w.kind.v,
      material: w.material.v,
      t,
      axis: dist(w.a, w.b),
      length,
      hw: h.v,
      underBeam: w.underBeam.v,
      gross,
      openings: openingsArea,
      net,
      columnsVolume,
      lintelsVolume,
      volume,
      masonryArea: t > 0 ? volume / t : 0,
      from: weakest(w.geo, w.t, w.kind, w.material, h.from, ...own.map((o) => o.from)),
      hwFrom: h.from,
      rooms: links.filter((l) => l.wallId === w.id).map((l) => ({ no: roomNo(roomIdx.get(l.roomId) ?? 0), length: l.length })),
    };
  });
  return { walls, openings };
}

export const bricksPerM3 = (cfg: QConfig) => {
  const { l, w, h, joint } = cfg.brick;
  return 1 / ((l.value + joint.value) * (w.value + joint.value) * (h.value + joint.value));
};
/** نسبة المفاصل (المونة) من حجم البناء — من أبعاد الوحدة وسمك المفصل فقط */
export const brickMortarShare = (cfg: QConfig) => {
  const { l, w, h, joint: j } = cfg.brick;
  return 1 - (l.value * w.value * h.value) / ((l.value + j.value) * (w.value + j.value) * (h.value + j.value));
};
export const blockMortarShare = (cfg: QConfig) => {
  const { l, h, joint: j } = cfg.block;
  return 1 - (l.value * h.value) / ((l.value + j.value) * (h.value + j.value));
};
export const blocksPerM2 = (cfg: QConfig) => {
  const { l, h, joint } = cfg.block;
  return 1 / ((l.value + joint.value) * (h.value + joint.value));
};

/** عدد وحدات البناء لجدار واحد مع الهدر: الطابوق من الحجم الصافي، والبلوك من مساحة البناء */
export function wallUnits(cfg: QConfig, w: Pick<WallCalc, "material" | "volume" | "masonryArea" | "net">, perM2 = false) {
  if (w.material === "brick" && perM2) return w.net * cfg.brick.perM2.value * withWaste(cfg.brick.perM2Waste.value);
  return w.material === "brick" ? w.volume * bricksPerM3(cfg) * withWaste(cfg.brick.waste.value) : w.masonryArea * blocksPerM2(cfg) * withWaste(cfg.block.waste.value);
}

export function wallsSection(m: QModel, cfg: QConfig, a: { walls: WallCalc[] }): { table: Table; summary: Table; lines: Line[]; brickCount: number; masonryVolume: number } {
  const d = cfg.general.decimals.value;
  const f = (x: number) => fmtN(x, d);
  /** أبعاد الوحدات تُعرض بدقة أعلى (0.115 لا تُعرض 0.12) */
  const fp = (x: number) => fmtN(x, d + 2);
  const all = [...a.walls];
  // السياج: جدار مستقل بلا فتحات
  if (m.fence) {
    const t = m.fence.t.v;
    const vol = m.fence.length.v * m.fence.height.v * t;
    all.push({
      id: "fence",
      no: "سياج",
      kind: "external",
      material: m.fence.material.v,
      t,
      axis: m.fence.length.v,
      length: m.fence.length.v,
      hw: m.fence.height.v,
      underBeam: false,
      gross: m.fence.length.v * m.fence.height.v,
      openings: 0,
      net: m.fence.length.v * m.fence.height.v,
      columnsVolume: 0,
      lintelsVolume: 0,
      volume: vol,
      masonryArea: m.fence.length.v * m.fence.height.v,
      from: weakest(m.fence.length, m.fence.height, m.fence.t, m.fence.material),
      hwFrom: weakest(m.fence.height),
      rooms: [],
    });
  }

  const cell = (v: number, from?: S) => ({ v: Number(v.toFixed(d)), src: from?.src, conf: from?.conf ?? null });
  const table: Table = {
    key: "walls",
    title: "جدول الجدران",
    columns: [
      { key: "no", label: "الرقم" },
      { key: "kind", label: "النوع" },
      { key: "material", label: "المادة" },
      { key: "t", label: "السماكة", unit: "م" },
      { key: "axis", label: "الطول المحوري", unit: "م" },
      { key: "length", label: "الطول بعد التقاطعات", unit: "م" },
      { key: "hw", label: "الارتفاع الصافي", unit: "م" },
      { key: "gross", label: "المساحة الإجمالية", unit: "م²" },
      { key: "openings", label: "الفتحات", unit: "م²" },
      { key: "net", label: "المساحة الصافية", unit: "م²" },
      { key: "deduct", label: "أعمدة وأعتاب", unit: "م³" },
      { key: "volume", label: "الحجم الصافي", unit: "م³" },
      { key: "units", label: "الطابوق/البلوك مع الهدر", unit: "قطعة" },
      { key: "rooms", label: "الغرف التي يحدّها" },
    ],
    rows: all.map((w) => ({
      no: { v: w.no, src: w.from.src, conf: w.from.conf },
      kind: w.id === "fence" ? "سياج" : w.kind === "external" ? "خارجي" : "داخلي",
      material: w.material === "brick" ? "طابوق" : "بلوك",
      t: cell(w.t),
      axis: cell(w.axis),
      length: cell(w.length),
      hw: { v: Number(w.hw.toFixed(d)), src: w.hwFrom.src, conf: w.hwFrom.conf },
      gross: cell(w.gross),
      openings: cell(w.openings),
      net: cell(w.net),
      deduct: cell(w.columnsVolume + w.lintelsVolume),
      volume: { v: Number(w.volume.toFixed(d)), src: w.from.src, conf: w.from.conf },
      units: { v: Math.ceil(wallUnits(cfg, w, !!m.simple)), src: w.from.src, conf: w.from.conf },
      rooms: w.rooms.length ? w.rooms.map((r) => `${r.no} (${f(r.length)} م)`).join("، ") : w.id === "fence" ? "—" : w.kind === "external" ? "خارجي بلا غرفة" : "—",
    })),
  };

  // ملخص حسب النوع والسماكة والمادة: كل جدار مرة واحدة (لا يُعاد احتساب المشترك بين غرفتين)
  const groups = new Map<string, WallCalc[]>();
  for (const w of all) {
    const k = `${w.id === "fence" ? "fence" : w.kind}|${w.material}|${w.t.toFixed(d)}`;
    groups.set(k, [...(groups.get(k) ?? []), w]);
  }
  const kindName = (w: WallCalc) => (w.id === "fence" ? "سياج" : w.kind === "external" ? "خارجي" : "داخلي");
  const summary: Table = {
    key: "walls-summary",
    title: "ملخص الجدران حسب النوع والسماكة",
    columns: [
      { key: "kind", label: "النوع" },
      { key: "material", label: "المادة" },
      { key: "t", label: "السماكة", unit: "م" },
      { key: "count", label: "العدد" },
      { key: "length", label: "مجموع الأطوال", unit: "م" },
      { key: "net", label: "المساحة الصافية", unit: "م²" },
      { key: "volume", label: "الحجم الصافي", unit: "م³" },
      { key: "units", label: "الوحدات مع الهدر", unit: "قطعة" },
    ],
    rows: [...groups.values()]
      .sort((x, y) => (x[0].kind === y[0].kind ? y[0].t - x[0].t : x[0].kind === "external" ? -1 : 1))
      .map((g) => {
        const from = weakest(...g.map((w) => w.from));
        return {
          kind: kindName(g[0]),
          material: g[0].material === "brick" ? "طابوق" : "بلوك",
          t: cell(g[0].t),
          count: g.length,
          length: { v: Number(sum(g.map((w) => w.length)).toFixed(d)), src: from.src, conf: from.conf },
          net: cell(sum(g.map((w) => w.net))),
          volume: cell(sum(g.map((w) => w.volume))),
          units: { v: Math.ceil(sum(g.map((w) => wallUnits(cfg, w, !!m.simple)))), src: from.src, conf: from.conf },
        };
      }),
  };

  const lines: Line[] = [];
  const brick = all.filter((w) => w.material === "brick");
  const block = all.filter((w) => w.material === "block");
  let brickCount = 0;

  if (brick.length) {
    const V = sum(brick.map((w) => w.volume));
    const from = weakest(...brick.map((w) => w.from));
    const refs = brick.map((w) => w.no);
    const per = bricksPerM3(cfg);
    const { l, w, h, joint } = cfg.brick;
    lines.push(
      line(cfg, {
        key: "walls.brick.volume",
        title: "بناء بالطابوق (الحجم الصافي)",
        unit: "م³",
        net: V,
        from,
        refs,
        formula:
          brick.map((x) => `${x.no}: (${f(x.length)}×${f(x.hw)} − ${f(x.openings)})×${f(x.t)}${x.columnsVolume + x.lintelsVolume > 0 ? ` − ${f(x.columnsVolume + x.lintelsVolume)}` : ""}`).join(" + ") + ` = ${f(V)} م³`,
      }),
    );
    const A = sum(brick.map((x) => x.net));
    const bricks = m.simple
      ? line(cfg, {
          key: "walls.brick.count",
          title: "عدد الطابوق",
          unit: "قطعة",
          net: A * cfg.brick.perM2.value,
          wastePct: cfg.brick.perM2Waste.value,
          from,
          refs,
          formula: `مساحة الجدران الصافية ${f(A)} م² (الطول × الارتفاع − الأبواب والشبابيك) × ${f(cfg.brick.perM2.value)} طابوقة/م²`,
        })
      : line(cfg, {
      key: "walls.brick.count",
      title: "عدد الطابوق",
      unit: "قطعة",
      net: V * per,
      wastePct: cfg.brick.waste.value,
      from,
      refs,
      formula: `1 ÷ [(${fp(l.value)}+${fp(joint.value)}) × (${fp(w.value)}+${fp(joint.value)}) × (${fp(h.value)}+${fp(joint.value)})] = ${f(per)} طابوقة/م³؛ ${f(V)} × ${f(per)} × ${f(withWaste(cfg.brick.waste.value))}`,
        });
    brickCount = bricks.qty;
    lines.push(bricks);
    const share = brickMortarShare(cfg);
    const mortar = V * share;
    lines.push(
      line(cfg, {
        key: "walls.brick.mortar",
        title: "مونة بناء الطابوق",
        unit: "م³",
        net: mortar,
        wastePct: cfg.mortar.waste.value,
        from,
        refs,
        formula: `حصة المفاصل = 1 − (${fp(l.value)}×${fp(w.value)}×${fp(h.value)}) ÷ (${fp(l.value + joint.value)}×${fp(w.value + joint.value)}×${fp(h.value + joint.value)}) = ${fp(share)}؛ ${f(V)} × ${fp(share)} = ${f(mortar)} م³`,
      }),
    );
    lines.push(...mortarLines(cfg, "walls.brick.mortar", "مونة الطابوق", mortar * withWaste(cfg.mortar.waste.value), cfg.mortar.sand.value, 0, from, refs));
  }

  if (block.length) {
    const A = sum(block.map((w) => w.masonryArea));
    const V = sum(block.map((w) => w.volume));
    const from = weakest(...block.map((w) => w.from));
    const refs = block.map((w) => w.no);
    const per = blocksPerM2(cfg);
    const { l, h, joint } = cfg.block;
    lines.push(line(cfg, { key: "walls.block.area", title: "بناء بالبلوك (المساحة الصافية)", unit: "م²", net: A, from, refs, formula: block.map((x) => f(x.masonryArea)).join(" + ") + ` = ${f(A)} م²` }));
    lines.push(
      line(cfg, {
        key: "walls.block.count",
        title: "عدد البلوك",
        unit: "قطعة",
        net: A * per,
        wastePct: cfg.block.waste.value,
        from,
        refs,
        formula: `1 ÷ [(${fp(l.value)}+${fp(joint.value)}) × (${fp(h.value)}+${fp(joint.value)})] = ${f(per)} بلوكة/م²؛ ${f(A)} × ${f(per)} × ${f(withWaste(cfg.block.waste.value))}`,
      }),
    );
    const share = blockMortarShare(cfg);
    const mortar = V * share;
    lines.push(
      line(cfg, {
        key: "walls.block.mortar",
        title: "مونة بناء البلوك",
        unit: "م³",
        net: mortar,
        wastePct: cfg.mortar.waste.value,
        from,
        refs,
        formula: `حصة المفاصل = 1 − (${fp(l.value)}×${fp(h.value)}) ÷ (${fp(l.value + joint.value)}×${fp(h.value + joint.value)}) = ${fp(share)}؛ ${f(V)} × ${fp(share)} = ${f(mortar)} م³`,
      }),
    );
    lines.push(...mortarLines(cfg, "walls.block.mortar", "مونة البلوك", mortar * withWaste(cfg.mortar.waste.value), cfg.mortar.sand.value, 0, from, refs));
  }

  // أطوال الجدران: إجمالي المشروع من الجدران نفسها (كل جدار مرة واحدة)
  const real = all.filter((w) => w.id !== "fence");
  if (real.length) {
    const ext = real.filter((w) => w.kind === "external");
    const int = real.filter((w) => w.kind === "internal");
    const fromAll = weakest(...real.map((w) => w.from));
    const sumLen = (xs: WallCalc[]) => sum(xs.map((w) => w.length));
    lines.unshift(
      line(cfg, { key: "walls.length.external", title: `أطوال الجدران الخارجية (${ext.length} جداراً)`, unit: "م", net: sumLen(ext), from: weakest(...ext.map((w) => w.from)), refs: ext.map((w) => w.no), formula: ext.length ? ext.map((w) => f(w.length)).join(" + ") + ` = ${f(sumLen(ext))} م` : "لا جدران خارجية" }),
      line(cfg, { key: "walls.length.internal", title: `أطوال الجدران الداخلية (${int.length} جداراً)`, unit: "م", net: sumLen(int), from: weakest(...int.map((w) => w.from)), refs: int.map((w) => w.no), formula: int.length ? int.map((w) => f(w.length)).join(" + ") + ` = ${f(sumLen(int))} م` : "لا جدران داخلية" }),
      line(cfg, { key: "walls.length.total", title: `إجمالي أطوال الجدران (${real.length} جداراً، المشترك محسوب مرة واحدة)`, unit: "م", net: sumLen(real), from: fromAll, refs: real.map((w) => w.no), formula: `${f(sumLen(ext))} خارجي + ${f(sumLen(int))} داخلي = ${f(sumLen(real))} م (الطول بعد معالجة التقاطعات)` }),
    );
  }

  return { table, summary, lines, brickCount, masonryVolume: sum(all.map((w) => w.volume)) };
}
