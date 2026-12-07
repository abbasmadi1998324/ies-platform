"use client";

import { useState } from "react";
import { Check, Loader2, RotateCcw } from "lucide-react";
import { btn, inputClass, labelClass } from "@/components/ui/controls";
import { ErrorLine } from "@/components/requests/ActionPanels";
import { useAction } from "@/components/requests/useAction";
import { resetRate, saveRate } from "@/lib/actions/takeoff";
import type { Rate } from "@/lib/takeoff/rates";

/** تعديل معدل واحد من مكتبة المعدلات */
export default function RateEditor({ rate, defaults }: { rate: Rate; defaults: Record<string, number> }) {
  const a = useAction();
  const r = useAction();
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(rate.params.map((p) => [p.key, String(p.value)])));
  const [waste, setWaste] = useState(String(rate.wastePct));
  const [source, setSource] = useState(rate.source);
  const [approved, setApproved] = useState(rate.approved);
  const [note, setNote] = useState("");
  const id = rate.key.replace(/\./g, "-");

  return (
    <details className="group border border-charcoal/10 bg-white">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-4 py-3 hover:bg-sand/60 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-charcoal">{rate.name}</span>
          <span className="block truncate text-xs text-muted">
            {rate.params.length ? rate.params.map((p) => `${p.label}: ${p.value}`).join(" · ") : "بدون معاملات"} · هدر {rate.wastePct}%
          </span>
        </span>
        <span className={`border px-2 py-0.5 text-[11px] ${rate.approved ? "border-charcoal bg-charcoal text-white" : "border-gold bg-gold/15 text-charcoal"}`}>
          {rate.approved ? "معتمد" : "بانتظار الاعتماد"}
        </span>
        <span className="text-[11px] text-muted tabular-nums">
          إصدار {rate.version} · {rate.updatedAt}
        </span>
      </summary>
      <div className="space-y-4 border-t border-charcoal/10 p-4">
        <dl className="grid gap-2 text-xs leading-6 text-muted sm:grid-cols-2">
          <div>
            <dt className="font-semibold text-charcoal">المواد المرتبطة</dt>
            <dd>{rate.materials.join("، ") || "—"}</dd>
          </div>
          <div>
            <dt className="font-semibold text-charcoal">الوحدة والمدخلات</dt>
            <dd>
              {rate.unit} — {rate.inputs.join("، ")}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="font-semibold text-charcoal">طريقة الحساب</dt>
            <dd>{rate.method}</dd>
          </div>
        </dl>
        <div className="grid gap-4 sm:grid-cols-3">
          {rate.params.map((p) => (
            <div key={p.key}>
              <label htmlFor={`${id}-${p.key}`} className={labelClass}>
                {p.label} <span className="text-xs font-normal text-muted">({p.unit})</span>
              </label>
              <input
                id={`${id}-${p.key}`}
                inputMode="decimal"
                dir="ltr"
                value={vals[p.key]}
                onChange={(e) => setVals({ ...vals, [p.key]: e.target.value })}
                className={inputClass()}
              />
              <p className="mt-1 text-[11px] text-muted">
                الابتدائي: {defaults[p.key]} · المسموح {p.min}–{p.max}
              </p>
            </div>
          ))}
          <div>
            <label htmlFor={`${id}-waste`} className={labelClass}>
              نسبة الهدر %
            </label>
            <input id={`${id}-waste`} inputMode="decimal" dir="ltr" value={waste} onChange={(e) => setWaste(e.target.value)} className={inputClass()} />
          </div>
        </div>
        <div>
          <label htmlFor={`${id}-source`} className={labelClass}>
            مصدر المعدل أو المرجع الهندسي
          </label>
          <textarea id={`${id}-source`} rows={2} value={source} onChange={(e) => setSource(e.target.value)} className={inputClass()} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={`${id}-note`} className={labelClass}>
              سبب التعديل <span className="text-xs font-normal text-muted">(يُحفظ في السجل)</span>
            </label>
            <input id={`${id}-note`} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass()} />
          </div>
          <label className="flex items-center gap-2 self-end pb-2.5 text-sm text-charcoal">
            <input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} className="size-4 accent-[#C6A45C]" />
            اعتماد هندسي لهذا المعدل
          </label>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            className={btn.dark}
            disabled={a.pending}
            onClick={() =>
              a.run(() =>
                saveRate(rate.key, {
                  params: Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, Number(v.replace(/[٫,]/g, "."))])),
                  wastePct: Number(waste.replace(/[٫,]/g, ".")),
                  source,
                  approved,
                  note,
                }),
              )
            }
          >
            {a.pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Check aria-hidden className="size-4" />}
            حفظ كإصدار جديد
          </button>
          <button className={btn.ghost} disabled={r.pending} onClick={() => confirm("إرجاع المعدل إلى قيمته الابتدائية (كإصدار جديد غير معتمد)؟") && r.run(() => resetRate(rate.key))}>
            <RotateCcw aria-hidden className="size-4" /> إرجاع للقيمة الابتدائية
          </button>
        </div>
        {a.done && <p role="status" className="text-sm text-charcoal">تم حفظ الإصدار الجديد. التقارير الجديدة تُحسب به، والتقارير الصادرة سابقاً لا تتغير.</p>}
        <ErrorLine error={a.error ?? r.error} />
      </div>
    </details>
  );
}
