import { CONFIG_VERSION, type QConfig } from "@/config/quantities";
import { roundTo, sum, weakest } from "../core";
import { area } from "../geom";
import { sectionTitles, srcLabels, type QModel, type QResult, type Section, type SectionKey } from "../model";
import { concreteElements, concreteSection } from "./concrete";
import { earthSection } from "./earth";
import { analyzeFinishes, finishesSection } from "./finishes";
import { insulationSection } from "./insulation";
import { openingsSection } from "./openings";
import { rebarSection } from "./rebar";
import { analyzeRooms, roomsSection } from "./rooms";
import { buildBoq, indicators } from "./summary";
import { analyzeWalls, wallsSection } from "./walls";

/** المحرك: دالة صافية من النموذج والإعدادات إلى النتائج. لا قاعدة بيانات ولا شبكة. */
export function computeQuantities(m: QModel, cfg: QConfig, configVersion: string = CONFIG_VERSION): QResult {
  const d = cfg.general.decimals.value;
  const sec = (key: SectionKey, s: Omit<Section, "key" | "title">): Section => ({ key, title: sectionTitles[key], ...s });

  const a = analyzeWalls(m, cfg);
  const walls = wallsSection(m, cfg, a);
  const opn = openingsSection(cfg, a.openings);
  const rooms = analyzeRooms(m, a.openings);
  const roomsS = roomsSection(cfg, rooms);
  const fin = finishesSection(m, cfg, analyzeFinishes(m, cfg, rooms), a.openings);
  const ins = insulationSection(m, cfg, a.walls, rooms);
  const els = concreteElements(m, cfg, a.openings);
  const conc = concreteSection(m, cfg, els);
  const rebar = rebarSection(m, cfg, els, a.openings);
  const earth = earthSection(m, cfg, els, rooms);

  const sections: Section[] = [
    sec("walls", { tables: [walls.table], lines: walls.lines }),
    sec("openings", { tables: opn.tables, lines: opn.lines }),
    sec("rooms", { tables: [roomsS.table], lines: roomsS.lines }),
    sec("finishes", { tables: [fin.table], lines: fin.lines }),
    sec("insulation", { tables: [], lines: ins }),
    sec("concrete", { tables: [conc.table], lines: conc.lines }),
    sec("rebar", { tables: [], lines: rebar.lines }),
    sec("earth", { tables: [], lines: earth }),
  ].filter((s) => s.lines.length || s.tables.some((t) => t.rows.length));

  const perFloor = m.footprint ? area(m.footprint.polygon) : sum(rooms.map((r) => r.area));
  const floors = m.floor.count.v;
  const bFrom = m.footprint ? weakest(m.footprint.geo, m.floor.count) : weakest(...rooms.map((r) => r.from), m.floor.count);
  const total = perFloor * floors;
  const structural = sum(els.filter((e) => e.key !== "blinding").map((e) => e.volume));
  // مؤشر الحديد لكل م³ لا يُحسب إلا إذا حُسب حديد كل العناصر فعلياً
  const ind = indicators(cfg, total, walls.brickCount, structural, rebar.estimated ? 0 : rebar.totalKg);

  const warnings: string[] = [];
  if (!m.footprint) warnings.push("لم تُحدَّد البصمة الخارجية: المساحة المبنية محسوبة من مجموع الغرف، ولا يُحسب السقف ولا اللبخ الخارجي ولا عزل السطح.");
  const orphan = a.openings.filter((o) => o.wallNo === "—");
  if (orphan.length) warnings.push(`فتحات غير مرتبطة بجدار: ${orphan.map((o) => o.no).join("، ")}`);
  if (rebar.estimated) warnings.push("حديد بعض العناصر غير محسوب لنقص تفاصيل التسليح: تقديره الأولي بالنسب معروض للاسترشاد فقط ولا يدخل المجموع ولا جدول الكميات.");
  warnings.push(...rebar.missing);
  const low = cfg.general.lowConfidence.value;
  const allLines = sections.flatMap((s) => s.lines);
  const lowLines = allLines.filter((l) => l.conf !== null && l.conf < low);
  if (lowLines.length) warnings.push(`${lowLines.length} كمية تعتمد على قيم مستخرجة بثقة منخفضة — راجعها في شاشة التصحيح.`);
  const defaults = allLines.filter((l) => l.src === "default");
  if (defaults.length) warnings.push(`${defaults.length} كمية تعتمد على «${srcLabels.default}» — أكّدها أو عدّلها.`);
  for (const i of ind) if (!i.ok) warnings.push(`المؤشر «${i.label}» = ${i.value} ${i.unit} خارج المدى المعتاد (${i.min}–${i.max}).`);

  return {
    configVersion,
    builtArea: { perFloor: roundTo(perFloor, d), floors, total: roundTo(total, d), src: bFrom.src, conf: bFrom.conf },
    sections,
    boq: buildBoq(sections),
    indicators: ind,
    warnings,
  };
}
