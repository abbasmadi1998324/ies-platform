"use client";

import { useActionState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { submitProposal, type ProposalFormState } from "@/lib/actions/market-requests";
import { btn, inputClass, labelClass } from "@/components/ui/controls";
import { ErrorText } from "@/components/auth/FormBits";
import { keepOnSubmit } from "@/components/provider/useKeepForm";

export type ProposalInitial = {
  price?: number;
  durationDays?: number;
  startDate?: string | null;
  deliveryDate?: string | null;
  description?: string;
  deliverables?: string[];
  deliveryFiles?: string;
  revisionsIncluded?: number;
  exclusions?: string;
  paymentTerms?: string;
  notes?: string;
};

function F({ id, label, error, hint, wide, required, children }: { id: string; label: string; error?: string; hint?: string; wide?: boolean; required?: boolean; children: React.ReactNode }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <label htmlFor={id} className={labelClass}>
        {label}
        {required && <span className="text-danger"> *</span>}
      </label>
      {children}
      {error ? <p className="mt-1.5 text-xs text-danger">{error}</p> : hint ? <p className="mt-1.5 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

/** نموذج تقديم العرض أو تعديله (كل تعديل يُحفظ كنسخة جديدة) */
export default function ProposalForm({ requestId, initial, editing, commission }: { requestId: string; initial: ProposalInitial; editing: boolean; commission: string }) {
  const [state, dispatch, pending] = useActionState<ProposalFormState, FormData>(submitProposal, {});
  const e = state.errors ?? {};
  const v = (x: string | number | null | undefined) => (x == null ? "" : String(x));
  return (
    <form onSubmit={keepOnSubmit(dispatch)} className="grid gap-5 sm:grid-cols-2" noValidate>
      <input type="hidden" name="requestId" value={requestId} />
      <F id="price" label="السعر الإجمالي (د.ع)" required error={e.price} hint={`يدفعه العميل كاملاً؛ تُخصم عمولة المنصة (${commission}) من مستحقاتك عند التحصيل.`}>
        <input id="price" name="price" inputMode="numeric" dir="ltr" defaultValue={v(initial.price)} className={`${inputClass(!!e.price)} text-right`} aria-invalid={!!e.price} />
      </F>
      <F id="durationDays" label="مدة التنفيذ (أيام)" required error={e.durationDays}>
        <input id="durationDays" name="durationDays" inputMode="numeric" dir="ltr" defaultValue={v(initial.durationDays)} className={`${inputClass(!!e.durationDays)} text-right`} aria-invalid={!!e.durationDays} />
      </F>
      <F id="startDate" label="تاريخ البدء المتوقع" error={e.startDate}>
        <input id="startDate" name="startDate" type="date" defaultValue={v(initial.startDate)} className={inputClass(!!e.startDate)} />
      </F>
      <F id="deliveryDate" label="تاريخ التسليم المتوقع" error={e.deliveryDate}>
        <input id="deliveryDate" name="deliveryDate" type="date" defaultValue={v(initial.deliveryDate)} className={inputClass(!!e.deliveryDate)} />
      </F>
      <F id="description" label="وصف العمل الذي ستنفذه" required error={e.description} wide>
        <textarea id="description" name="description" rows={5} defaultValue={v(initial.description)} className={inputClass(!!e.description)} aria-invalid={!!e.description} />
      </F>
      <F id="deliverables" label="المخرجات (سطر لكل مخرج)" required error={e.deliverables} wide hint="مثال: مخطط الطوابق بمقياس 1:100 — الواجهات الأربع — مقاطع">
        <textarea id="deliverables" name="deliverables" rows={4} defaultValue={(initial.deliverables ?? []).join("\n")} className={inputClass(!!e.deliverables)} aria-invalid={!!e.deliverables} />
      </F>
      <F id="deliveryFiles" label="الملفات التي ستُسلَّم" error={e.deliveryFiles} hint="مثال: PDF + DWG">
        <input id="deliveryFiles" name="deliveryFiles" defaultValue={v(initial.deliveryFiles)} className={inputClass()} />
      </F>
      <F id="revisionsIncluded" label="عدد التعديلات المشمولة" required error={e.revisionsIncluded}>
        <input id="revisionsIncluded" name="revisionsIncluded" inputMode="numeric" dir="ltr" defaultValue={v(initial.revisionsIncluded ?? 2)} className={`${inputClass(!!e.revisionsIncluded)} text-right`} />
      </F>
      <F id="exclusions" label="ما لا يشمله العرض" error={e.exclusions} wide>
        <textarea id="exclusions" name="exclusions" rows={2} defaultValue={v(initial.exclusions)} className={inputClass()} />
      </F>
      <F id="paymentTerms" label="شروط الدفع المقترحة" error={e.paymentTerms} wide hint="مثال: 50% عند الاتفاق و50% عند التسليم — الدفع يتم عبر المنصة.">
        <textarea id="paymentTerms" name="paymentTerms" rows={2} defaultValue={v(initial.paymentTerms)} className={inputClass()} />
      </F>
      <F id="notes" label="ملاحظات" error={e.notes} wide>
        <textarea id="notes" name="notes" rows={2} defaultValue={v(initial.notes)} className={inputClass()} />
      </F>
      <div className="space-y-3 sm:col-span-2">
        {e.form && <ErrorText>{e.form}</ErrorText>}
        {Object.keys(e).length > 0 && !e.form && <ErrorText>راجع الحقول المظللة.</ErrorText>}
        {state.saved && (
          <p role="status" className="flex items-center gap-2 text-sm text-charcoal">
            <CheckCircle2 aria-hidden className="size-4 text-gold-ink" /> {state.saved === "revised" ? "حُفظت النسخة المعدلة وأُبلغ العميل." : "قُدّم العرض وأُبلغ العميل."}
          </p>
        )}
        <button type="submit" disabled={pending} className={`${btn.dark} px-8 py-3`}>
          {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
          {editing ? "حفظ التعديل وإرسال النسخة الجديدة" : "تقديم العرض"}
        </button>
      </div>
    </form>
  );
}
