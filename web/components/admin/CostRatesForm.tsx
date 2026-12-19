"use client";

import { useState, useTransition } from "react";
import { Loader2, RotateCcw, Save } from "lucide-react";
import { btn, inputClass } from "@/components/ui/controls";
import { resetCostRates, saveCostRates } from "@/lib/actions/cost-rates";
import type { CostFieldGroup } from "@/lib/cost/fields";

/** نموذج أسعار حاسبة الكلفة: الحقول مجمّعة، والحقل المعدّل يُميّز حتى يُحفظ */
export default function CostRatesForm({ groups, values, defaults }: { groups: CostFieldGroup[]; values: Record<string, number>; defaults: Record<string, number> }) {
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(values).map(([k, v]) => [k, String(v)])));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const changed = Object.keys(draft).filter((k) => Number(draft[k]) !== values[k]);

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        setMsg(null);
        start(async () => {
          const r = await saveCostRates(Object.fromEntries(changed.map((k) => [k, Number(draft[k])])));
          setMsg(r.ok ? { ok: true, text: `حُفظت ${r.changed} قيمة. الحاسبة تستعمل الأسعار الجديدة الآن.` } : { ok: false, text: r.error });
        });
      }}
    >
      {groups.map((g) => (
        <fieldset key={g.title} className="ies-card p-6">
          <legend className="sr-only">{g.title}</legend>
          <h2 className="font-semibold text-heading">{g.title}</h2>
          {g.note && <p className="mt-1 text-sm text-muted">{g.note}</p>}
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {g.fields.map((f) => {
              const dirty = Number(draft[f.path]) !== values[f.path];
              const off = values[f.path] !== defaults[f.path];
              return (
                <label key={f.path} className="block text-sm">
                  <span className="mb-1.5 flex items-center justify-between gap-2 font-semibold text-heading">
                    {f.label}
                    <span className="text-xs font-normal text-muted">{f.unit}</span>
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={f.min}
                    max={f.max}
                    step={f.step ?? "any"}
                    dir="ltr"
                    className={`${inputClass()} text-end tabular-nums ${dirty ? "border-primary bg-tint" : ""}`}
                    value={draft[f.path] ?? ""}
                    onChange={(e) => setDraft((d) => ({ ...d, [f.path]: e.target.value }))}
                  />
                  {off && <span className="mt-1 block text-xs text-muted">الافتراضي: {defaults[f.path].toLocaleString("en-US")}</span>}
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}

      <div className="sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-lg border border-line bg-card/95 p-4 shadow-lg backdrop-blur">
        <button type="submit" className={btn.primary} disabled={pending || !changed.length}>
          {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Save aria-hidden className="size-4" />}
          حفظ {changed.length ? `(${changed.length})` : ""}
        </button>
        <button
          type="button"
          className={btn.ghost}
          disabled={pending}
          onClick={() => {
            if (!confirm("إرجاع كل الأسعار إلى القيم الافتراضية؟")) return;
            start(async () => {
              const r = await resetCostRates();
              setMsg(r.ok ? { ok: true, text: "أُرجعت الأسعار إلى القيم الافتراضية." } : { ok: false, text: r.error });
              if (r.ok) setDraft(Object.fromEntries(Object.entries(defaults).map(([k, v]) => [k, String(v)])));
            });
          }}
        >
          <RotateCcw aria-hidden className="size-4" /> القيم الافتراضية
        </button>
        {msg && (
          <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-ok" : "text-danger"}`}>
            {msg.text}
          </p>
        )}
      </div>
    </form>
  );
}
