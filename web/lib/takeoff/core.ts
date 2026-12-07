import type { RateBook } from "./rates";
import type { TakeoffInput } from "./input";
import { units, type Basis, type MaterialLine, type Q, type Unit, type WorkItem } from "./types";

/** أدوات الحساب المشتركة بين مجموعات المحرك (engine.ts) وخدمات الكهرباء والصحيات (services.ts) */

export const COUNT_UNITS: Unit[] = [units.piece, units.bag, units.count, units.roll, units.sheet, units.point];
export const round = (v: number, unit: Unit) => (COUNT_UNITS.includes(unit) ? Math.ceil(v - 1e-9) : Math.round(v * 100) / 100);
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const cm = (v: number) => v / 100;
export const fmt = (v: number, d = 2) => Number(v.toFixed(d)).toString();

export function material(key: string, name: string, unit: Unit, net: number, wastePct: number, basis: Basis): MaterialLine {
  return { key, name, unit, net: Math.round(net * 100) / 100, wastePct, qty: round(net * (1 + wastePct / 100), unit), basis };
}

export type Ctx = {
  d: TakeoffInput;
  R: RateBook;
  items: WorkItem[];
  missing: Set<string>;
  assumptions: Set<string>;
};

export function add(ctx: Ctx, item: Omit<WorkItem, "qty" | "basis" | "assumptions" | "rates" | "materials"> & { q: Q | null; assumptions?: string[]; rates?: string[]; materials?: MaterialLine[] }) {
  const { q: value, ...rest } = item;
  if (value && !(value.v > 0)) return; // لا تُعرض فقرة كميتها صفر
  const missing = value ? undefined : item.missing;
  if (missing) ctx.missing.add(missing);
  ctx.items.push({
    ...rest,
    qty: value ? round(value.v, item.unit) : null,
    basis: value ? value.b : "unavailable",
    assumptions: item.assumptions ?? [],
    rates: item.rates ?? [],
    materials: value ? (item.materials ?? []).filter((m) => m.qty > 0) : [],
    missing,
  });
}
