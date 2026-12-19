"use server";

import { refresh } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { ActionError } from "@/lib/requests/core";
import { audit } from "@/lib/audit";
import { run } from "./result";
import { COST_FIELDS, getPath } from "@/lib/cost/fields";
import { COST_RATES_KEY, loadCostRates } from "@/lib/cost/server";

/** حفظ أسعار حاسبة الكلفة (المدير فقط). كل حقل ضمن حدوده، ويُسجَّل الفرق في سجل العمليات */
export async function saveCostRates(values: Record<string, number>) {
  return run(async () => {
    const admin = await requireUser(["admin"]);
    const current = structuredClone(await loadCostRates()) as unknown as Record<string, unknown>;
    const diffs: Record<string, [unknown, number]> = {};
    for (const f of COST_FIELDS) {
      if (!(f.path in values)) continue;
      const v = Number(values[f.path]);
      if (!Number.isFinite(v) || v < f.min || v > f.max) throw new ActionError(`${f.label}: القيمة يجب أن تكون بين ${f.min.toLocaleString("en-US")} و${f.max.toLocaleString("en-US")}.`);
      const before = getPath(current, f.path);
      if (before === v) continue;
      diffs[f.path] = [before, v];
      const keys = f.path.split(".");
      let o = current;
      for (const k of keys.slice(0, -1)) o = o[k] as Record<string, unknown>;
      o[keys[keys.length - 1]] = v;
    }
    if (!Object.keys(diffs).length) throw new ActionError("لم يتغيّر شيء.");
    current.updatedOn = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baghdad" }).format(new Date());
    const db = await getDb();
    await db
      .insert(schema.platformSettings)
      .values({ key: COST_RATES_KEY, value: current, updatedBy: admin.id })
      .onConflictDoUpdate({ target: schema.platformSettings.key, set: { value: current, updatedBy: admin.id, updatedAt: new Date() } });
    await audit(admin.id, "tools.cost_rates_updated", "platform_setting", null, { diffs });
    refresh();
    return { changed: Object.keys(diffs).length };
  });
}

/** إرجاع الأسعار إلى القيم الافتراضية في الكود */
export async function resetCostRates() {
  return run(async () => {
    const admin = await requireUser(["admin"]);
    const db = await getDb();
    await db.delete(schema.platformSettings).where(eq(schema.platformSettings.key, COST_RATES_KEY));
    await audit(admin.id, "tools.cost_rates_reset", "platform_setting", null);
    refresh();
    return {};
  });
}
