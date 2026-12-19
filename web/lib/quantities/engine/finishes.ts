import type { QConfig } from "@/config/quantities";
import { fmtN, line, numCell, sum, weakest, withWaste, type S } from "../core";
import { perimeter } from "../geom";
import { floorFinishLabels, type FloorFinish, type Line, type QModel, type Table } from "../model";
import { mortarLines } from "./mix";
import { frameLength } from "./openings";
import type { RoomCalc } from "./rooms";
import type { OpeningCalc } from "./walls";

/**
 * [د] التشطيبات
 *  كاشي الحمام = المحيط × ارتفاع الكاشي − ما يقع من الفتحات ضمن ارتفاع الكاشي
 *  كاشي المطبخ = طول المكتب (أو نسبة من المحيط) × ارتفاع الكاشي فوق المكتب
 *  البياض الجصي للجدران = صافي جدران الغرفة − المساحات المكسوة بالكاشي (+ الأكتاف إن فُعّلت)
 *  البياض الجصي للسقف = مساحة الغرفة؛ الصبغ = مساحات البياض؛ اللترات = المساحة × الأوجه ÷ التغطية
 *  التبليط = مساحة الغرفة؛ العدد = المساحة ÷ مساحة البلاطة؛ الوزرة = المحيط − عروض الأبواب والفتحات
 *  اللبخ الخارجي = محيط البصمة × الارتفاع − الفتحات الخارجية − الكسوة الحجرية
 *  حجم اللبخ = المساحة × السمك، ثم تحليل الخلطة؛ أكياس الجص = الحجم × المعامل
 */

export type RoomFinish = {
  room: RoomCalc;
  bathTiles: number;
  kitchenTiles: number;
  reveals: number;
  gypsumWalls: number;
  ceiling: number;
  floorTiles: number;
  skirting: number;
  from: S;
};

/** الجزء من الفتحة الواقع بين الأرضية وارتفاع معين */
const openingBelow = (o: OpeningCalc, h: number) => o.width * Math.max(0, Math.min(o.sill + o.height, h) - Math.max(o.sill, 0));

export function analyzeFinishes(m: QModel, cfg: QConfig, rooms: RoomCalc[]): RoomFinish[] {
  const reveals = cfg.plaster.includeReveals.value > 0;
  return rooms.map((r) => {
    const src = m.rooms.find((x) => x.id === r.id)!;
    const bathH = Math.min(cfg.tiles.bathHeight.value, r.height);
    const bathTiles = r.wet === "bath" ? Math.max(0, r.wallPerimeter * bathH - sum(r.openings.map((o) => openingBelow(o, bathH)))) : 0;
    const counter = src.counterLength?.v ?? r.wallPerimeter * cfg.tiles.kitchenCounterRatio.value;
    const kitchenTiles = r.wet === "kitchen" ? counter * cfg.tiles.kitchenHeight.value : 0;
    const rev = reveals ? sum(r.openings.map((o) => (frameLength(o) * o.t) / 2)) : 0;
    const hasFloor = r.floor !== "none";
    const skirtingOpenings = sum(r.openings.filter((o) => o.type !== "window").map((o) => o.width));
    return {
      room: r,
      bathTiles,
      kitchenTiles,
      reveals: rev,
      gypsumWalls: Math.max(0, r.wallsNet - bathTiles - kitchenTiles) + rev,
      ceiling: r.area,
      floorTiles: hasFloor ? r.area : 0,
      skirting: hasFloor && r.wet !== "bath" ? Math.max(0, r.wallPerimeter - skirtingOpenings) : 0,
      from: weakest(r.from, r.wet === "kitchen" && src.counterLength ? src.counterLength : null, r.wet === "kitchen" && !src.counterLength ? { src: "default", conf: null } : null),
    };
  });
}

export function finishesSection(m: QModel, cfg: QConfig, fin: RoomFinish[], openings: OpeningCalc[]): { table: Table; lines: Line[] } {
  const d = cfg.general.decimals.value;
  const f = (x: number) => fmtN(x, d);
  const table: Table = {
    key: "finishes",
    title: "تشطيبات الغرف",
    columns: [
      { key: "no", label: "الغرفة" },
      { key: "name", label: "الاسم" },
      { key: "wallTiles", label: "كاشي الجدران", unit: "م²" },
      { key: "gypsum", label: "بياض الجدران", unit: "م²" },
      { key: "ceiling", label: "بياض السقف", unit: "م²" },
      { key: "floor", label: "التبليط", unit: "م²" },
      { key: "skirting", label: "الوزرة", unit: "م" },
    ],
    rows: fin.map((x) => ({
      no: { v: x.room.no, src: x.from.src, conf: x.from.conf },
      name: x.room.name,
      wallTiles: numCell(x.bathTiles + x.kitchenTiles, d, x.from),
      gypsum: numCell(x.gypsumWalls, d, x.from),
      ceiling: numCell(x.ceiling, d, x.from),
      floor: numCell(x.floorTiles, d, x.from),
      skirting: numCell(x.skirting, d, x.from),
    })),
  };

  const lines: Line[] = [];
  const pick = (k: (x: RoomFinish) => number) => fin.filter((x) => k(x) > 0);
  const fromOf = (xs: RoomFinish[]) => weakest(...xs.map((x) => x.from));
  const refsOf = (xs: RoomFinish[]) => xs.map((x) => x.room.no);
  const tileWaste = cfg.tiles.waste.value;
  const plasterWaste = cfg.plaster.waste.value;

  // كاشي الجدران
  const wt = pick((x) => x.bathTiles + x.kitchenTiles);
  const wallTiles = sum(wt.map((x) => x.bathTiles + x.kitchenTiles));
  if (wt.length) {
    const tA = cfg.tiles.wallTileL.value * cfg.tiles.wallTileW.value;
    lines.push(line(cfg, { key: "finishes.wallTiles", title: "كاشي الجدران (حمامات ومطابخ)", unit: "م²", net: wallTiles, wastePct: tileWaste, from: fromOf(wt), refs: refsOf(wt), formula: wt.map((x) => f(x.bathTiles + x.kitchenTiles)).join(" + ") }));
    lines.push(line(cfg, { key: "finishes.wallTiles.count", title: "عدد كاشي الجدران", unit: "قطعة", net: wallTiles / tA, wastePct: tileWaste, from: fromOf(wt), refs: refsOf(wt), formula: `${f(wallTiles)} ÷ (${f(cfg.tiles.wallTileL.value)} × ${f(cfg.tiles.wallTileW.value)}) × ${f(withWaste(tileWaste))}` }));
  }

  // التبليط حسب نوع الأرضية
  const fA = cfg.tiles.floorTileL.value * cfg.tiles.floorTileW.value;
  for (const kind of Object.keys(floorFinishLabels) as FloorFinish[]) {
    const g = fin.filter((x) => x.floorTiles > 0 && x.room.floor === kind);
    if (!g.length) continue;
    const A = sum(g.map((x) => x.floorTiles));
    const label = floorFinishLabels[kind];
    lines.push(line(cfg, { key: `finishes.floor.${kind}`, title: `تبليط أرضيات ${label}`, unit: "م²", net: A, wastePct: tileWaste, from: fromOf(g), refs: refsOf(g), formula: g.map((x) => f(x.floorTiles)).join(" + ") }));
    lines.push(line(cfg, { key: `finishes.floor.${kind}.count`, title: `عدد بلاط ${label}`, unit: "قطعة", net: A / fA, wastePct: tileWaste, from: fromOf(g), refs: refsOf(g), formula: `${f(A)} ÷ (${f(cfg.tiles.floorTileL.value)} × ${f(cfg.tiles.floorTileW.value)}) × ${f(withWaste(tileWaste))}` }));
  }

  const sk = pick((x) => x.skirting);
  if (sk.length) lines.push(line(cfg, { key: "finishes.skirting", title: "الوزرة", unit: "م", net: sum(sk.map((x) => x.skirting)), wastePct: tileWaste, from: fromOf(sk), refs: refsOf(sk), formula: sk.map((x) => f(x.skirting)).join(" + ") }));

  // البياض الجصي والصبغ
  const gw = sum(fin.map((x) => x.gypsumWalls));
  const gc = sum(fin.map((x) => x.ceiling));
  const gypsum = gw + gc;
  if (fin.length) {
    const from = fromOf(fin);
    const refs = refsOf(fin);
    const gThk = cfg.plaster.gypsumThickness.value;
    lines.push(line(cfg, { key: "finishes.gypsum.area", title: "بياض جصي (جدران وسقوف)", unit: "م²", net: gypsum, from, refs, formula: `الجدران ${f(gw)} + السقوف ${f(gc)}` }));
    const gv = gypsum * gThk;
    lines.push(line(cfg, { key: "finishes.gypsum.bags", title: "أكياس الجص", unit: "كيس", net: gv * cfg.plaster.gypsumBagsPerM3.value, wastePct: plasterWaste, from, refs, formula: `${f(gypsum)} × ${f(gThk)} = ${f(gv)} م³ × ${f(cfg.plaster.gypsumBagsPerM3.value)} × ${f(withWaste(plasterWaste))}` }));
    lines.push(line(cfg, { key: "finishes.paint.area", title: "صبغ (جدران وسقوف)", unit: "م²", net: gypsum, from, refs, formula: `= مساحة البياض ${f(gypsum)}` }));
    const coats = cfg.paint.coats.value;
    const cov = cfg.paint.coverage.value;
    lines.push(line(cfg, { key: "finishes.paint.liters", title: "كمية الصبغ", unit: "لتر", net: (gypsum * coats) / cov, from, refs, formula: `${f(gypsum)} × ${f(coats)} ÷ ${f(cov)}` }));
  }

  // اللبخ السمنتي: الخارجي + تحت الكاشي
  const ext = openings.filter((o) => o.external);
  let external = 0;
  let extFrom: S | null = null;
  let extFormula = "";
  if (m.footprint) {
    const H = m.floor.height.v * m.floor.count.v;
    const P = perimeter(m.footprint.polygon);
    const extOpen = sum(ext.map((o) => o.area));
    const extRev = cfg.plaster.includeReveals.value > 0 ? sum(ext.map((o) => (frameLength(o) * o.t) / 2)) : 0;
    const clad = m.claddingArea.v;
    external = Math.max(0, P * H - extOpen + extRev - clad);
    extFrom = weakest(m.footprint.geo, m.floor.height, m.floor.count, clad > 0 ? m.claddingArea : null, ...ext.map((o) => o.from));
    extFormula = `${f(P)} × ${f(H)} − فتحات ${f(extOpen)}` + (extRev ? ` + أكتاف ${f(extRev)}` : "") + (clad ? ` − كسوة ${f(clad)}` : "");
    lines.push(line(cfg, { key: "finishes.plaster.external", title: "لبخ سمنتي خارجي", unit: "م²", net: external, from: extFrom, refs: ext.map((o) => o.no), formula: extFormula }));
    if (clad > 0) lines.push(line(cfg, { key: "finishes.cladding", title: "كسوة خارجية (حجر)", unit: "م²", net: clad, from: weakest(m.claddingArea), formula: `${f(clad)}` }));
  }
  if (wallTiles > 0) lines.push(line(cfg, { key: "finishes.plaster.underTiles", title: "لبخ سمنتي تحت الكاشي", unit: "م²", net: wallTiles, from: fromOf(wt), refs: refsOf(wt), formula: `= كاشي الجدران ${f(wallTiles)}` }));
  const cementArea = external + wallTiles;
  if (cementArea > 0) {
    const from = weakest(extFrom, wt.length ? fromOf(wt) : null);
    const cThk = cfg.plaster.cementThickness.value;
    const vol = cementArea * cThk;
    lines.push(line(cfg, { key: "finishes.plaster.volume", title: "حجم مونة اللبخ السمنتي", unit: "م³", net: vol, wastePct: plasterWaste, from, formula: `${f(cementArea)} × ${f(cThk)} = ${f(vol)} م³` }));
    lines.push(...mortarLines(cfg, "finishes.plaster", "اللبخ", vol * withWaste(plasterWaste), cfg.plaster.sand.value, 0, from));
  }
  return { table, lines };
}
