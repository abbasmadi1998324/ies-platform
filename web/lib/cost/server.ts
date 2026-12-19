import "server-only";
import { DEFAULT_COST_RATES, type CostRates } from "@/config/cost-estimator";
import { getSetting } from "@/lib/market/settings";
import { mergeRates } from "./engine";

/** مفتاح أسعار حاسبة الكلفة في platform_settings */
export const COST_RATES_KEY = "tools.cost_rates";

/** الأسعار الفعّالة: المحفوظة من الإدارة مدموجة فوق الافتراضي (أي خلل في المحفوظ يعود إلى الافتراضي) */
export async function loadCostRates(): Promise<CostRates> {
  try {
    return mergeRates(await getSetting<unknown>(COST_RATES_KEY, null));
  } catch (e) {
    console.error("[cost] تعذّرت قراءة الأسعار المحفوظة؛ استُعمل الافتراضي", e);
    return DEFAULT_COST_RATES;
  }
}
