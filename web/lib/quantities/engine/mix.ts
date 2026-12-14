import type { QConfig } from "@/config/quantities";
import { fmtN, line, type S } from "../core";
import type { Line } from "../model";

/**
 * تحليل الخلطات بطريقة الحجم الجاف.
 * المونة 1:n      ⇐ الحجم الجاف = الحجم × معامل الجفاف؛ السمنت = الجاف ÷ (1+n)؛ الرمل = الجاف × n ÷ (1+n)
 * الخرسانة 1:a:b ⇐ السمنت = الجاف ÷ (1+a+b)؛ الرمل = الجاف × a ÷ (1+a+b)؛ الحصى = الجاف × b ÷ (1+a+b)
 * السمنت بالكغم = م³ × الكثافة، والأكياس = الكغم ÷ وزن الكيس.
 */

export type MortarMaterials = { dry: number; cementM3: number; cementKg: number; bags: number; sand: number };

export function mortarMaterials(volume: number, n: number, dryFactor: number, cfg: QConfig): MortarMaterials {
  const dry = volume * dryFactor;
  const cementM3 = dry / (1 + n);
  const cementKg = cementM3 * cfg.cement.density.value;
  return { dry, cementM3, cementKg, bags: cementKg / cfg.cement.bag.value, sand: (dry * n) / (1 + n) };
}

export type ConcreteMaterials = { dry: number; cementM3: number; cementKg: number; bags: number; sand: number; gravel: number };

export function concreteMaterials(volume: number, a: number, b: number, cfg: QConfig): ConcreteMaterials {
  const dry = volume * cfg.concrete.dry.value;
  const parts = 1 + a + b;
  const cementM3 = dry / parts;
  const cementKg = cementM3 * cfg.cement.density.value;
  return { dry, cementM3, cementKg, bags: cementKg / cfg.cement.bag.value, sand: (dry * a) / parts, gravel: (dry * b) / parts };
}

/** أسطر مواد المونة لحجم معين (للبناء أو اللبخ) */
export function mortarLines(cfg: QConfig, keyPrefix: string, label: string, volume: number, n: number, wastePct: number, from: S, refs: string[] = []): Line[] {
  const d = cfg.general.decimals.value;
  const f = (x: number) => fmtN(x, d);
  const dryF = cfg.mortar.dry.value;
  const m = mortarMaterials(volume, n, dryF, cfg);
  return [
    line(cfg, {
      key: `${keyPrefix}.cement`,
      title: `سمنت ${label}`,
      unit: "كيس",
      net: m.bags,
      wastePct,
      from,
      refs,
      formula: `الجاف ${f(volume)} × ${f(dryF)} = ${f(m.dry)} م³؛ السمنت ${f(m.dry)} ÷ (1+${f(n)}) = ${f(m.cementM3)} م³ × ${f(cfg.cement.density.value)} = ${f(m.cementKg)} كغم ÷ ${f(cfg.cement.bag.value)} = ${f(m.bags)} كيس`,
    }),
    line(cfg, {
      key: `${keyPrefix}.sand`,
      title: `رمل ${label}`,
      unit: "م³",
      net: m.sand,
      wastePct,
      from,
      refs,
      formula: `${f(m.dry)} × ${f(n)} ÷ (1+${f(n)}) = ${f(m.sand)} م³`,
    }),
  ];
}

/** أسطر مواد خرسانة غير جاهزة */
export function concreteLines(cfg: QConfig, keyPrefix: string, label: string, volume: number, a: number, b: number, wastePct: number, from: S, refs: string[] = []): Line[] {
  const d = cfg.general.decimals.value;
  const f = (x: number) => fmtN(x, d);
  const m = concreteMaterials(volume, a, b, cfg);
  const parts = `(1+${f(a)}+${f(b)})`;
  return [
    line(cfg, {
      key: `${keyPrefix}.cement`,
      title: `سمنت ${label}`,
      unit: "كيس",
      net: m.bags,
      wastePct,
      from,
      refs,
      formula: `الجاف ${f(volume)} × ${f(cfg.concrete.dry.value)} = ${f(m.dry)} م³؛ ${f(m.dry)} ÷ ${parts} = ${f(m.cementM3)} م³ × ${f(cfg.cement.density.value)} ÷ ${f(cfg.cement.bag.value)} = ${f(m.bags)} كيس`,
    }),
    line(cfg, { key: `${keyPrefix}.sand`, title: `رمل ${label}`, unit: "م³", net: m.sand, wastePct, from, refs, formula: `${f(m.dry)} × ${f(a)} ÷ ${parts} = ${f(m.sand)} م³` }),
    line(cfg, { key: `${keyPrefix}.gravel`, title: `حصى ${label}`, unit: "م³", net: m.gravel, wastePct, from, refs, formula: `${f(m.dry)} × ${f(b)} ÷ ${parts} = ${f(m.gravel)} م³` }),
  ];
}
