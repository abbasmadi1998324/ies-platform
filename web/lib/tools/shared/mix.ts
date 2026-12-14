import type { Coefficients } from "@/config/tools";
import { ceilInt, r2 } from "./num";

/**
 * تحليل الخلطة 1:a[:b] — منقول من mix_split في tools-spec/reference/ies_ref.py.
 * الحجم الجاف = الرطب × معامل الجفاف، ثم السمنت = الجاف × 1/(مجموع الأجزاء) × كثافة السمنت، والأكياس بالتقريب للأعلى.
 */
export type MixSplit = { cement_kg: number; cement_bags: number; sand_m3: number; gravel_m3?: number };

const WITH_GRAVEL = 3;

export function mixSplit(K: Pick<Coefficients, "cement_density_kg_m3" | "cement_bag_kg">, wetVolume: number, ratio: readonly number[], dryFactor: number): MixSplit {
  const dry = wetVolume * dryFactor;
  const parts = ratio.reduce((a, b) => a + b, 0);
  const cementM3 = (dry * ratio[0]) / parts;
  const cementKg = cementM3 * K.cement_density_kg_m3;
  const out: MixSplit = { cement_kg: r2(cementKg), cement_bags: ceilInt(cementKg / K.cement_bag_kg), sand_m3: r2((dry * ratio[1]) / parts) };
  if (ratio.length === WITH_GRAVEL) out.gravel_m3 = r2((dry * ratio[2]) / parts);
  return out;
}
