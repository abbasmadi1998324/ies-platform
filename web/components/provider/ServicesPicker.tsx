"use client";

import { useActionState, useState } from "react";
import { CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { saveServices, type FormState } from "@/lib/actions/provider";
import { btn, inputClass } from "@/components/ui/controls";
import { ErrorText } from "@/components/auth/FormBits";
import { keepOnSubmit } from "./useKeepForm";

type Svc = { id: string; name: string; groupName: string | null; requiresVerification: boolean };
type Cat = { slug: string; name: string; services: Svc[] };

export default function ServicesPicker({ categories, selected, min, verified }: { categories: Cat[]; selected: Record<string, number | null>; min: number; verified: boolean }) {
  const [state, action, pending] = useActionState(saveServices, {} as FormState);
  const [checked, setChecked] = useState<Set<string>>(() => new Set(Object.keys(selected)));
  const toggle = (id: string) =>
    setChecked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const e = state.errors ?? {};

  return (
    <form onSubmit={keepOnSubmit(action)} className="space-y-6">
      <p className="sticky top-16 z-10 border border-charcoal/10 bg-white/95 p-3 text-sm backdrop-blur">
        المختار: <strong>{checked.size}</strong> {checked.size < min && <span className="text-warn">— الحد الأدنى {min}</span>}
      </p>
      {categories.map((c) => (
        <fieldset key={c.slug} className="border border-charcoal/10 bg-white p-5">
          <legend className="px-2 font-bold text-charcoal">{c.name}</legend>
          <ul className="divide-y divide-charcoal/5">
            {c.services.map((s) => {
              const on = checked.has(s.id);
              return (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                  <label className="flex items-center gap-2 text-sm text-charcoal">
                    <input type="checkbox" name="serviceId" value={s.id} checked={on} onChange={() => toggle(s.id)} className="accent-gold" />
                    {s.name}
                    {s.groupName && <span className="text-xs text-muted">({s.groupName})</span>}
                    {s.requiresVerification && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-info" title="تظهر للعموم بعد توثيق مؤهلاتك">
                        <ShieldCheck aria-hidden className="size-3.5" />
                        {verified ? "تتطلب توثيقاً" : "تظهر بعد التوثيق"}
                      </span>
                    )}
                  </label>
                  {on && (
                    <label className="flex items-center gap-2 text-xs text-muted">
                      يبدأ من (د.ع، اختياري)
                      <input
                        name={`price_${s.id}`}
                        defaultValue={selected[s.id] ?? ""}
                        inputMode="numeric"
                        dir="ltr"
                        className={`${inputClass(!!e[`price_${s.id}`])} w-36 py-1.5 text-right`}
                      />
                    </label>
                  )}
                  {e[`price_${s.id}`] && <p className="w-full text-xs text-danger">{e[`price_${s.id}`]}</p>}
                </li>
              );
            })}
          </ul>
        </fieldset>
      ))}
      {e.form && <ErrorText>{e.form}</ErrorText>}
      {state.saved && (
        <p role="status" className="flex items-center gap-2 text-sm text-charcoal">
          <CheckCircle2 aria-hidden className="size-4 text-gold" /> تم حفظ الخدمات
        </p>
      )}
      <button type="submit" disabled={pending} className={`${btn.dark} px-8 py-3`}>
        {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
        حفظ الخدمات
      </button>
    </form>
  );
}
