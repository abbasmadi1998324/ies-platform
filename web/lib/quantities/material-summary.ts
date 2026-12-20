import type { QConfig } from "@/config/quantities";
import { fmtN, roundQty, sum } from "./core";
import { area } from "./geom";
import { analyzeFinishes } from "./engine/finishes";
import { analyzeRooms, roomNo } from "./engine/rooms";
import { analyzeWalls, wallUnits } from "./engine/walls";
import { elementLabels, type ElementKey, type Line, type QModel, type QResult, type SectionKey, type Unit } from "./model";

/**
 * ملخص الحصر بحسب المادة (الشاشة والتقرير): لكل مادة تفصيلها بحسب العنصر أو الفضاء ثم المجموع النهائي.
 * الأرقام من نتائج المحرك نفسها (لا حساب منفصل) — هذا عرض مرتّب فقط.
 *  الهيكل: الكونكريت، الحديد، الطابوق، ومجاميع الجدران.
 *  التشطيبات: اللياسة، الصبغ، الأرضيات، الكاشي، اللبخ الخارجي، السقوف.
 */

export type TakeoffMode = "structure" | "finishes";
export const modeLabels: Record<TakeoffMode, string> = { structure: "حصر الهيكل", finishes: "حصر التشطيبات" };
/** أقسام النتائج التفصيلية التابعة لكل حصر */
export const modeSections: Record<TakeoffMode, SectionKey[]> = {
  structure: ["walls", "openings", "concrete", "rebar"],
  finishes: ["rooms", "finishes", "insulation"],
};

export type SummaryRow = { label: string; qty: number; unit: Unit; note?: string };
export type SummaryGroup = { key: string; title: string; rows: SummaryRow[]; total: SummaryRow | null; extra?: SummaryRow[] };

const lineOf = (r: QResult, key: string): Line | undefined => r.sections.flatMap((s) => s.lines).find((l) => l.key === key);

/** وصف مختصر لكل عنصر بجانب اسمه: العدد أو الطول أو المساحة */
function elementDetail(m: QModel, cfg: QConfig, key: ElementKey | "blinding"): string {
  const d = cfg.general.decimals.value;
  const f = (v: number) => fmtN(v, d);
  const floors = m.floor.count.v;
  const fl = floors > 1 ? ` × ${floors} طوابق` : "";
  const axes = (kind: "strip" | "groundBeam") => sum(m.foundations.strips.filter((s) => s.kind === kind).map((s) => Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y)));
  switch (key) {
    case "footings":
      return ` (${f(sum(m.foundations.footings.map((x) => x.count.v)))} قاعدة)`;
    case "strips": {
      const s = m.foundations.strips.find((x) => x.kind === "strip");
      return s ? ` (طول ${f(axes("strip"))} م × ${f(s.w.v)} × ${f(s.d.v)})` : "";
    }
    case "groundBeams": {
      const s = m.foundations.strips.find((x) => x.kind === "groundBeam");
      return s ? ` (طول ${f(axes("groundBeam"))} م × ${f(s.w.v)} × ${f(s.d.v)})` : "";
    }
    case "columns": {
      const c = m.simple?.columns;
      return c ? ` (${f(c.count)} عمود ${f(c.w)}×${f(c.d)}${fl})` : m.columns.length ? ` (${m.columns.length} عمود${fl})` : "";
    }
    case "beams":
      return m.beams.length ? ` (طول ${f(sum(m.beams.map((b) => b.clearLength.v)))} م × ${f(m.beams[0].w.v)} × ${f(m.beams[0].d.v)}${fl})` : "";
    case "slab":
      return m.footprint ? ` (${f(area(m.footprint.polygon))} م² × سمك ${f(m.floor.slab.v)}${fl})` : "";
    case "stairs":
      return m.stairs.length ? ` (${f(sum(m.stairs.map((x) => x.steps.v)))} باية)` : "";
    case "lintels":
      return ` (${m.openings.length} فتحة)`;
    default:
      return "";
  }
}

export function materialSummary(m: QModel, cfg: QConfig, r: QResult, mode: TakeoffMode): SummaryGroup[] {
  const d = cfg.general.decimals.value;
  const q = (v: number, u: Unit) => roundQty(v, u, d);
  const groups: SummaryGroup[] = [];
  const lines = r.sections.flatMap((s) => s.lines);

  if (mode === "structure") {
    // الكونكريت
    const conc = lines.filter((l) => /^concrete\.(footings|strips|raft|groundBeams|blinding|columns|beams|slab|stairs|lintels)$/.test(l.key));
    const mat = (k: string) => lineOf(r, k);
    const materials = (prefix: string): SummaryRow[] =>
      [
        [mat(`${prefix}.cement`), "سمنت"],
        [mat(`${prefix}.sand`), "رمل"],
        [mat(`${prefix}.gravel`), "حصى"],
      ]
        .filter((x): x is [Line, string] => !!x[0])
        .map(([l, label]) => ({ label, qty: l.qty, unit: l.unit }));
    if (conc.length)
      groups.push({
        key: "concrete",
        title: "الكونكريت",
        rows: conc.map((l) => {
          const key = l.key.split(".")[1] as ElementKey | "blinding";
          return { label: `${elementLabels[key]}${elementDetail(m, cfg, key)}`, qty: l.qty, unit: "م³" as Unit };
        }),
        total: { label: "مجموع الكونكريت", qty: q(sum(conc.map((l) => l.qty)), "م³"), unit: "م³" },
        extra: materials("concrete.structural"),
      });

    // الحديد
    const steel = lines.filter((l) => /^rebar\.(footings|strips|raft|groundBeams|columns|beams|slab|stairs|lintels)$/.test(l.key) && !l.estimate);
    const total = lineOf(r, "rebar.total");
    if (steel.length || total)
      groups.push({
        key: "rebar",
        title: "الحديد",
        // التفصيل قبل الهدر، والمجموع مع الهدر
        rows: steel.map((l) => ({ label: `${elementLabels[l.key.split(".")[1] as ElementKey]} (${fmtN(cfg.rebar[l.key.split(".")[1] as ElementKey].value, 0)} كغم/م³)`, qty: l.unit === "كغم" ? q(l.net / 1000, "طن") : l.net, unit: "طن" })),
        total: total ? { label: total.wastePct ? `مجموع الحديد مع هدر ${total.wastePct}%` : "مجموع الحديد", qty: total.qty, unit: "طن" } : null,
        extra: total && total.wastePct ? [{ label: "المجموع قبل الهدر", qty: total.net, unit: "طن" }] : undefined,
      });

    // الطابوق والجدران
    const a = analyzeWalls(m, cfg);
    const bricks = a.walls.filter((w) => w.material === "brick");
    const perM2 = !!m.simple;
    const kinds: [string, typeof bricks][] = [
      ["الجدران الخارجية", bricks.filter((w) => w.kind === "external")],
      ["الجدران الداخلية", bricks.filter((w) => w.kind === "internal")],
    ];
    const brickRows = kinds
      .filter(([, ws]) => ws.length)
      .map(([label, ws]) => ({ label: `${label} (${q(sum(ws.map((w) => w.net)), "م²")} م²)`, qty: Math.ceil(sum(ws.map((w) => wallUnits(cfg, w, perM2)))), unit: "قطعة" as Unit }));
    if (brickRows.length)
      groups.push({
        key: "bricks",
        title: "الطابوق",
        rows: brickRows,
        total: { label: "مجموع الطابوق", qty: sum(brickRows.map((x) => x.qty)), unit: "قطعة" },
        extra: [
          ...(mat("walls.brick.mortar.cement") ? [{ label: "سمنت المونة", qty: mat("walls.brick.mortar.cement")!.qty, unit: "كيس" as Unit }] : []),
          ...(mat("walls.brick.mortar.sand") ? [{ label: "رمل المونة", qty: mat("walls.brick.mortar.sand")!.qty, unit: "م³" as Unit }] : []),
        ],
      });
    if (a.walls.length) {
      const ext = a.walls.filter((w) => w.kind === "external");
      const int = a.walls.filter((w) => w.kind === "internal");
      const len = (ws: typeof ext) => q(sum(ws.map((w) => w.length)), "م");
      groups.push({
        key: "walls",
        title: "مجاميع الجدران (من المخطط)",
        rows: [
          { label: `أطوال الجدران الخارجية (${ext.length} جداراً)`, qty: len(ext), unit: "م" },
          { label: `أطوال الجدران الداخلية (${int.length} جداراً)`, qty: len(int), unit: "م" },
        ],
        total: { label: `مجموع أطوال الجدران (${a.walls.length} جداراً)`, qty: len(a.walls), unit: "م" },
        extra: [
          { label: "مساحة الجدران الإجمالية", qty: q(sum(a.walls.map((w) => w.gross)), "م²"), unit: "م²" },
          { label: "مساحة الأبواب والشبابيك المخصومة", qty: q(sum(a.walls.map((w) => w.openings)), "م²"), unit: "م²" },
          { label: "مساحة الجدران الصافية", qty: q(sum(a.walls.map((w) => w.net)), "م²"), unit: "م²" },
        ],
      });
    }
    return groups;
  }

  // التشطيبات: بحسب الفضاء
  const a = analyzeWalls(m, cfg);
  const rooms = analyzeRooms(m, a.openings, cfg);
  const fin = analyzeFinishes(m, cfg, rooms);
  const name = (i: number) => `${roomNo(i)} ${rooms[i].name}`;
  const perRoom = (title: string, key: string, pick: (f: (typeof fin)[number]) => number, unit: Unit, totalLine?: Line, totalLabel?: string) => {
    const rows = fin.map((f, i) => ({ label: name(i), qty: q(pick(f), unit), unit })).filter((x) => x.qty > 0);
    if (!rows.length) return;
    const net = q(sum(rows.map((x) => x.qty)), unit);
    groups.push({
      key,
      title,
      rows,
      total: totalLine && totalLine.wastePct ? { label: `${totalLabel ?? "المجموع"} مع هدر ${totalLine.wastePct}%`, qty: totalLine.qty, unit } : { label: totalLabel ?? "المجموع", qty: net, unit },
    });
  };
  perRoom("اللياسة الداخلية — الجدران (بياض)", "gypsumWalls", (f) => f.gypsumWalls, "م²", undefined, "مجموع لياسة الجدران");
  perRoom("لياسة السقوف (بياض)", "ceiling", (f) => f.ceiling, "م²", undefined, "مجموع لياسة السقوف");
  const paint = lineOf(r, "finishes.paint.area");
  const liters = lineOf(r, "finishes.paint.liters");
  perRoom("الصبغ (جدران وسقوف)", "paint", (f) => f.gypsumWalls + f.ceiling, "م²", undefined, "مجموع مساحة الصبغ");
  const pg = groups[groups.length - 1];
  if (paint && liters && pg?.key === "paint") pg.extra = [{ label: `كمية الصبغ (${cfg.paint.coats.value} وجه)`, qty: liters.qty, unit: "لتر" }];
  const floorLines = lines.filter((l) => /^finishes\.floor\.[a-z]+$/.test(l.key));
  perRoom("الأرضيات", "floor", (f) => f.floorTiles, "م²", floorLines.length === 1 ? floorLines[0] : undefined, "مجموع الأرضيات");
  perRoom("الكاشي (حمامات ومطابخ)", "wallTiles", (f) => f.bathTiles + f.kitchenTiles, "م²", lineOf(r, "finishes.wallTiles"), "مجموع الكاشي");
  const ext = lineOf(r, "finishes.plaster.external");
  if (ext) groups.push({ key: "external", title: "اللبخ الخارجي", rows: [], total: { label: "مساحة اللبخ الخارجي", qty: ext.qty, unit: "م²" } });
  return groups;
}
