import type { QConfig } from "@/config/quantities";
import { fmtN, line, numCell, sum, weakest, type S } from "../core";
import { area, perimeter } from "../geom";
import { floorFinishLabels, type Line, type QModel, type QRoom, type Table } from "../model";
import type { OpeningCalc } from "./walls";

/**
 * [ج] الغرف
 *  المساحة والمحيط من حدود الغرفة الصافية؛ الارتفاع الصافي = ارتفاع الطابق − سمك السقف
 *  مساحة جدران الغرفة = المحيط × الارتفاع الصافي − فتحات الغرفة
 */

export type RoomCalc = {
  id: string;
  no: string;
  name: string;
  wet: QRoom["wet"]["v"];
  floor: QRoom["floor"]["v"];
  area: number;
  perimeter: number;
  /** المحيط المبني فعلاً (المحيط − فتحات المرور بلا جدار) — للبياض والكاشي والوزرة */
  wallPerimeter: number;
  height: number;
  openings: OpeningCalc[];
  openingsArea: number;
  wallsNet: number;
  from: S;
};

export const roomNo = (i: number) => `غ${i + 1}`;

export function analyzeRooms(m: QModel, openings: OpeningCalc[]): RoomCalc[] {
  const height = m.floor.height.v - m.floor.slab.v;
  return m.rooms.map((r, i) => {
    const own = openings.filter((o) => r.openingIds.includes(o.id));
    const P = perimeter(r.polygon);
    const PW = Math.max(0, P - (r.openLen ?? 0));
    const openingsArea = sum(own.map((o) => o.area));
    return {
      id: r.id,
      no: roomNo(i),
      name: r.name,
      wet: r.wet.v,
      floor: r.floor.v,
      area: area(r.polygon),
      perimeter: P,
      wallPerimeter: PW,
      height,
      openings: own,
      openingsArea,
      wallsNet: Math.max(0, PW * height - openingsArea),
      from: weakest(r.geo, r.wet, r.floor, m.floor.height, m.floor.slab, ...own.map((o) => o.from)),
    };
  });
}

const wetLabel = (w: RoomCalc["wet"]) => (w === "bath" ? "حمام/مرافق" : w === "kitchen" ? "مطبخ" : "—");

export function roomsSection(cfg: QConfig, rooms: RoomCalc[]): { table: Table; lines: Line[] } {
  const d = cfg.general.decimals.value;
  const f = (x: number) => fmtN(x, d);
  const table: Table = {
    key: "rooms",
    title: "جدول الغرف",
    columns: [
      { key: "no", label: "الرقم" },
      { key: "name", label: "الاسم" },
      { key: "wet", label: "مبلل" },
      { key: "floor", label: "الأرضية" },
      { key: "area", label: "المساحة", unit: "م²" },
      { key: "perimeter", label: "المحيط", unit: "م" },
      { key: "height", label: "الارتفاع الصافي", unit: "م" },
      { key: "openings", label: "الفتحات", unit: "م²" },
      { key: "walls", label: "صافي الجدران", unit: "م²" },
    ],
    rows: rooms.map((r) => ({
      no: { v: r.no, src: r.from.src, conf: r.from.conf },
      name: r.name,
      wet: wetLabel(r.wet),
      floor: floorFinishLabels[r.floor],
      area: numCell(r.area, d, r.from),
      perimeter: numCell(r.perimeter, d, r.from),
      height: numCell(r.height, d),
      openings: numCell(r.openingsArea, d),
      walls: numCell(r.wallsNet, d, r.from),
    })),
  };
  const lines: Line[] = [];
  if (rooms.length) {
    lines.push(
      line(cfg, {
        key: "rooms.area",
        title: "مجموع المساحات الصافية للغرف",
        unit: "م²",
        net: sum(rooms.map((r) => r.area)),
        from: weakest(...rooms.map((r) => r.from)),
        refs: rooms.map((r) => r.no),
        formula: rooms.map((r) => f(r.area)).join(" + "),
      }),
    );
  }
  return { table, lines };
}
