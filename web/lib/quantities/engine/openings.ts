import type { QConfig } from "@/config/quantities";
import { fmtN, line, numCell, sum, weakest } from "../core";
import type { Line, OpeningType, Table } from "../model";
import type { OpeningCalc } from "./walls";

/**
 * [ب] الأبواب والشبابيك
 *  المساحة = العرض × الارتفاع (الارتفاع لا يتجاوز الارتفاع الصافي للجدار)
 *  إطار الباب أو الفتحة = 2 × الارتفاع + العرض؛ إطار الشباك = 2 × (الارتفاع + العرض)
 *  الزجاج = Σ عرض × ارتفاع الشبابيك
 *  العتبة = (العرض + 2 × الارتكاز) × سماكة الجدار × عمق العتبة
 */

export const openingTypeLabels: Record<OpeningType, string> = { door: "باب", window: "شباك", opening: "فتحة" };

export const frameLength = (o: Pick<OpeningCalc, "type" | "width" | "height">) => (o.type === "window" ? 2 * (o.height + o.width) : 2 * o.height + o.width);

export function openingsSection(cfg: QConfig, openings: OpeningCalc[]): { tables: Table[]; lines: Line[] } {
  const d = cfg.general.decimals.value;
  const f = (x: number) => fmtN(x, d);

  const list: Table = {
    key: "openings",
    title: "جدول الفتحات",
    columns: [
      { key: "no", label: "الرقم" },
      { key: "type", label: "النوع" },
      { key: "code", label: "الرمز" },
      { key: "wall", label: "الجدار" },
      { key: "width", label: "العرض", unit: "م" },
      { key: "height", label: "الارتفاع", unit: "م" },
      { key: "sill", label: "الجلسة", unit: "م" },
      { key: "area", label: "المساحة", unit: "م²" },
      { key: "deducted", label: "مخصومة" },
      { key: "lintel", label: "حجم العتبة", unit: "م³" },
    ],
    rows: openings.map((o) => ({
      no: { v: o.no, src: o.from.src, conf: o.from.conf },
      type: openingTypeLabels[o.type],
      code: o.code || "—",
      wall: o.wallNo,
      width: numCell(o.width, d, o.from),
      height: numCell(o.height, d, o.from),
      sill: numCell(o.sill, d, o.from),
      area: numCell(o.area, d),
      deducted: o.deducted ? "نعم" : "لا",
      lintel: numCell(o.lintelVolume, d),
    })),
  };

  // الجدول المجمّع: نفس النوع والرمز والمقاس
  const groups = new Map<string, OpeningCalc[]>();
  for (const o of openings) {
    const k = [o.type, o.code, f(o.width), f(o.height)].join("|");
    groups.set(k, [...(groups.get(k) ?? []), o]);
  }
  const schedule: Table = {
    key: "openings.schedule",
    title: "جدول الأبواب والشبابيك المجمّع",
    columns: [
      { key: "type", label: "النوع" },
      { key: "code", label: "الرمز" },
      { key: "size", label: "المقاس (عرض × ارتفاع)", unit: "م" },
      { key: "count", label: "العدد", unit: "قطعة" },
      { key: "area", label: "المساحة الكلية", unit: "م²" },
      { key: "refs", label: "الأرقام" },
    ],
    rows: [...groups.values()].map((g) => {
      const from = weakest(...g.map((o) => o.from));
      return {
        type: openingTypeLabels[g[0].type],
        code: g[0].code || "—",
        size: { v: `${f(g[0].width)} × ${f(g[0].height)}`, src: from.src, conf: from.conf },
        count: g.length,
        area: numCell(sum(g.map((o) => o.area)), d),
        refs: g.map((o) => o.no).join("، "),
      };
    }),
  };

  const lines: Line[] = [];
  for (const type of ["door", "window", "opening"] as OpeningType[]) {
    const g = openings.filter((o) => o.type === type);
    if (!g.length) continue;
    const from = weakest(...g.map((o) => o.from));
    const refs = g.map((o) => o.no);
    const label = openingTypeLabels[type];
    lines.push(line(cfg, { key: `openings.${type}.count`, title: `عدد ${type === "door" ? "الأبواب" : type === "window" ? "الشبابيك" : "الفتحات بلا باب"}`, unit: "قطعة", net: g.length, from, refs, formula: `${g.length} ${label}` }));
    if (type !== "opening") {
      const frames = g.map(frameLength);
      lines.push(
        line(cfg, {
          key: `openings.${type}.frames`,
          title: type === "door" ? "أطوال إطارات الأبواب" : "أطوال إطارات الشبابيك",
          unit: "م",
          net: sum(frames),
          from,
          refs,
          formula: (type === "door" ? "Σ (2 × الارتفاع + العرض): " : "Σ 2 × (الارتفاع + العرض): ") + frames.map(f).join(" + "),
        }),
      );
    }
    if (type === "window") {
      lines.push(line(cfg, { key: "openings.window.glass", title: "مساحة الزجاج", unit: "م²", net: sum(g.map((o) => o.width * o.height)), from, refs, formula: g.map((o) => `${f(o.width)}×${f(o.height)}`).join(" + ") }));
    }
  }
  if (openings.length) {
    const from = weakest(...openings.map((o) => o.from));
    lines.push(
      line(cfg, {
        key: "openings.lintels",
        title: "خرسانة الأعتاب",
        unit: "م³",
        net: sum(openings.map((o) => o.lintelVolume)),
        from,
        refs: openings.map((o) => o.no),
        formula: `Σ (العرض + 2 × ${f(cfg.openings.lintelBearing.value)}) × السماكة × ${f(cfg.openings.lintelDepth.value)}: ` + openings.map((o) => `(${f(o.width)}+${f(2 * cfg.openings.lintelBearing.value)})×${f(o.t)}×${f(cfg.openings.lintelDepth.value)}`).join(" + "),
      }),
    );
  }
  return { tables: [list, schedule], lines };
}
