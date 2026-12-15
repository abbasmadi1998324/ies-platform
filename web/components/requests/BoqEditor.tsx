"use client";

import { useState } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { deleteQuantityItem, saveQuantityItem, type QuantityItemInput } from "@/lib/actions/outputs";
import { useAction } from "./useAction";
import { ErrorLine } from "./ActionPanels";
import { btn, inputClass, labelClass } from "@/components/ui/controls";

export type BoqRow = {
  id: string;
  itemNo: string;
  description: string;
  unit: string;
  quantity: string;
  location: string | null;
  drawingRef: string | null;
  measurementBasis: string | null;
  assumptions: string | null;
  notes: string | null;
  wastePct: string | null;
  unitPrice: string | null;
};

const empty: QuantityItemInput = {
  itemNo: "",
  description: "",
  unit: "",
  quantity: "",
  location: "",
  drawingRef: "",
  measurementBasis: "",
  assumptions: "",
  notes: "",
  wastePct: "",
  unitPrice: "",
};

const units = ["م³", "م²", "م.ط", "طن", "كغم", "عدد", "مقطوعية"];
const fmt = (v: string | null) => (v == null || v === "" ? "—" : Number(v).toLocaleString("en-US", { maximumFractionDigits: 3 }));

/** جدول الكميات: عرض للجميع، وتحرير للمهندس أثناء التنفيذ */
export default function BoqEditor({ requestId, rows, editable }: { requestId: string; rows: BoqRow[]; editable: boolean }) {
  const a = useAction();
  const del = useAction();
  const [form, setForm] = useState<QuantityItemInput | null>(null);
  const set = (k: keyof QuantityItemInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => (f ? { ...f, [k]: e.target.value } : f));

  const nextNo = () => String(rows.length + 1);

  return (
    <div>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">لم تُدخل بنود بعد.</p>
      ) : (
        <div tabIndex={0} role="region" aria-label="جدول بنود الكميات" className="overflow-x-auto border border-line">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-sand text-xs text-charcoal">
              <tr>
                <th className="px-3 py-2.5 text-start font-semibold">رقم</th>
                <th className="px-3 py-2.5 text-start font-semibold">الوصف</th>
                <th className="px-3 py-2.5 text-start font-semibold">الوحدة</th>
                <th className="px-3 py-2.5 text-start font-semibold">الكمية</th>
                <th className="px-3 py-2.5 text-start font-semibold">الموقع / المرجع</th>
                <th className="px-3 py-2.5 text-start font-semibold">الهدر %</th>
                {editable && <th className="w-20 px-3 py-2.5" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className="px-3 py-2.5 font-mono text-xs">{r.itemNo}</td>
                  <td className="px-3 py-2.5">
                    <p className="leading-6 text-charcoal">{r.description}</p>
                    {r.measurementBasis && <p className="mt-1 text-xs text-muted">أساس القياس: {r.measurementBasis}</p>}
                    {r.assumptions && <p className="mt-1 text-xs text-muted">افتراضات: {r.assumptions}</p>}
                  </td>
                  <td className="px-3 py-2.5">{r.unit}</td>
                  <td className="px-3 py-2.5 font-mono" dir="ltr">
                    {fmt(r.quantity)}
                  </td>
                  <td className="px-3 py-2.5 text-xs text-muted">{[r.location, r.drawingRef].filter(Boolean).join(" — ") || "—"}</td>
                  <td className="px-3 py-2.5 font-mono text-xs" dir="ltr">
                    {fmt(r.wastePct)}
                  </td>
                  {editable && (
                    <td className="px-3 py-2.5">
                      <div className="flex gap-1">
                        <button
                          aria-label={`تعديل البند ${r.itemNo}`}
                          className="p-1.5 text-muted hover:text-charcoal"
                          onClick={() =>
                            setForm({
                              id: r.id,
                              itemNo: r.itemNo,
                              description: r.description,
                              unit: r.unit,
                              quantity: r.quantity,
                              location: r.location ?? "",
                              drawingRef: r.drawingRef ?? "",
                              measurementBasis: r.measurementBasis ?? "",
                              assumptions: r.assumptions ?? "",
                              notes: r.notes ?? "",
                              wastePct: r.wastePct ?? "",
                              unitPrice: r.unitPrice ?? "",
                            })
                          }
                        >
                          <Pencil aria-hidden className="size-4" />
                        </button>
                        <button
                          aria-label={`حذف البند ${r.itemNo}`}
                          className="p-1.5 text-muted hover:text-danger"
                          disabled={del.pending}
                          onClick={() => confirm(`حذف البند ${r.itemNo}؟`) && del.run(() => deleteQuantityItem(requestId, r.id))}
                        >
                          <Trash2 aria-hidden className="size-4" />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ErrorLine error={del.error} />

      {editable && !form && (
        <button className={`${btn.outline} mt-4`} onClick={() => setForm({ ...empty, itemNo: nextNo() })}>
          <Plus aria-hidden className="size-4" /> إضافة بند
        </button>
      )}

      {editable && form && (
        <div className="mt-5 border border-ies-gold/40 bg-sand/50 p-5 rounded-lg">
          <p className="mb-4 text-sm font-bold text-charcoal">{form.id ? `تعديل البند ${form.itemNo}` : "بند جديد"}</p>
          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label htmlFor="b-no" className={labelClass}>
                رقم البند
              </label>
              <input id="b-no" value={form.itemNo} onChange={set("itemNo")} className={inputClass()} />
            </div>
            <div>
              <label htmlFor="b-unit" className={labelClass}>
                الوحدة
              </label>
              <input id="b-unit" list="b-units" value={form.unit} onChange={set("unit")} className={inputClass()} />
              <datalist id="b-units">
                {units.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </div>
            <div>
              <label htmlFor="b-qty" className={labelClass}>
                الكمية
              </label>
              <input id="b-qty" inputMode="decimal" dir="ltr" value={form.quantity} onChange={set("quantity")} className={inputClass()} />
            </div>
            <div>
              <label htmlFor="b-waste" className={labelClass}>
                نسبة الهدر %
              </label>
              <input id="b-waste" inputMode="decimal" dir="ltr" value={form.wastePct} onChange={set("wastePct")} className={inputClass()} />
            </div>
            <div className="sm:col-span-4">
              <label htmlFor="b-desc" className={labelClass}>
                وصف البند
              </label>
              <textarea id="b-desc" rows={2} value={form.description} onChange={set("description")} className={inputClass()} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="b-loc" className={labelClass}>
                الموقع
              </label>
              <input id="b-loc" value={form.location} onChange={set("location")} className={inputClass()} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="b-ref" className={labelClass}>
                مرجع المخطط
              </label>
              <input id="b-ref" value={form.drawingRef} onChange={set("drawingRef")} className={inputClass()} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="b-basis" className={labelClass}>
                أساس القياس
              </label>
              <input id="b-basis" value={form.measurementBasis} onChange={set("measurementBasis")} className={inputClass()} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="b-assume" className={labelClass}>
                الافتراضات
              </label>
              <input id="b-assume" value={form.assumptions} onChange={set("assumptions")} className={inputClass()} />
            </div>
            <div className="sm:col-span-3">
              <label htmlFor="b-notes" className={labelClass}>
                ملاحظات
              </label>
              <input id="b-notes" value={form.notes} onChange={set("notes")} className={inputClass()} />
            </div>
            <div>
              <label htmlFor="b-price" className={labelClass}>
                سعر الوحدة <span className="text-xs font-normal text-muted">(اختياري)</span>
              </label>
              <input id="b-price" inputMode="decimal" dir="ltr" value={form.unitPrice} onChange={set("unitPrice")} className={inputClass()} />
            </div>
          </div>
          <div className="mt-5 flex gap-3">
            <button className={btn.dark} disabled={a.pending} onClick={() => a.run(() => saveQuantityItem(requestId, form), () => setForm(null))}>
              {a.pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
              حفظ البند
            </button>
            <button className={btn.ghost} onClick={() => setForm(null)}>
              إلغاء
            </button>
          </div>
          <ErrorLine error={a.error} />
        </div>
      )}
    </div>
  );
}
