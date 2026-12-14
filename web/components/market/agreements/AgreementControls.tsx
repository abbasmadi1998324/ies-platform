"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2 } from "lucide-react";
import { approveAgreementVersion, proposeAgreementVersion, regenerateAgreementPdf, rejectAgreementVersion, type AgreementFormState } from "@/lib/actions/agreements";
import type { AgreementTerms } from "@/lib/db/agreement-schema";
import { btn, inputClass, labelClass } from "@/components/ui/controls";
import { ErrorText } from "@/components/auth/FormBits";
import { keepOnSubmit } from "@/components/provider/useKeepForm";

type Result = { ok: true } | { ok: false; error: string };

function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const exec = (fn: () => Promise<Result>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error);
      else router.refresh();
    });
  return { pending, error, exec };
}

/** الموافقة على النسخة المعروضة أو رفضها */
export function VersionDecision({ agreementId, version, termsHash, approvedByMe }: { agreementId: string; version: number; termsHash: string; approvedByMe: boolean }) {
  const [mode, setMode] = useState<null | "approve" | "reject">(null);
  const [confirm, setConfirm] = useState(false);
  const [reason, setReason] = useState("");
  const { pending, error, exec } = useAction();

  if (approvedByMe)
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-charcoal">
        <CheckCircle2 aria-hidden className="size-4 text-gold-ink" /> سجّلت موافقتك على هذه النسخة. بانتظار موافقة الطرف الآخر.
      </p>
    );

  return (
    <div className="space-y-4">
      {mode === null && (
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => setMode("approve")} className={btn.dark}>
            الموافقة على النسخة {version}
          </button>
          <button type="button" onClick={() => setMode("reject")} className={btn.outline}>
            رفض النسخة
          </button>
        </div>
      )}
      {mode === "approve" && (
        <div className="space-y-3 border border-line bg-sand p-4 rounded-lg">
          <label className="flex items-start gap-3 text-sm leading-7 text-charcoal">
            <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="mt-1.5 size-4 accent-gold" />
            <span>قرأت النسخة {version} كاملة وأوافق على نطاق العمل والسعر والمدة والمخرجات المذكورة فيها. تُسجَّل موافقتي مع وقتها على هذا النص تحديداً.</span>
          </label>
          <div className="flex gap-2">
            <button type="button" disabled={pending || !confirm} onClick={() => exec(() => approveAgreementVersion({ agreementId, version, termsHash, confirm }))} className={btn.dark}>
              {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
              تأكيد الموافقة
            </button>
            <button type="button" onClick={() => setMode(null)} className={btn.ghost}>
              تراجع
            </button>
          </div>
        </div>
      )}
      {mode === "reject" && (
        <div className="space-y-3 border border-danger/25 bg-danger-soft p-4 rounded-lg">
          <label htmlFor="reject-reason" className={labelClass}>
            سبب الرفض وما المطلوب تعديله
          </label>
          <textarea id="reject-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass()} />
          <div className="flex gap-2">
            <button type="button" disabled={pending} onClick={() => exec(() => rejectAgreementVersion({ agreementId, version, reason }))} className={btn.danger}>
              {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
              تأكيد الرفض
            </button>
            <button type="button" onClick={() => setMode(null)} className={btn.ghost}>
              تراجع
            </button>
          </div>
        </div>
      )}
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

export function RegeneratePdf({ agreementId, version }: { agreementId: string; version: number }) {
  const { pending, error, exec } = useAction();
  return (
    <div className="space-y-2">
      <button type="button" disabled={pending} onClick={() => exec(() => regenerateAgreementPdf({ agreementId, version }))} className={btn.outline}>
        {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
        إعادة محاولة إنشاء ملف PDF
      </button>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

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

/** اقتراح نسخة جديدة من الاتفاق — يبدأ من آخر نسخة، وكل نسخة تحتاج موافقة الطرفين من جديد */
export function AgreementForm({ agreementId, baseVersion, initial, maxMilestones }: { agreementId: string; baseVersion: number; initial: AgreementTerms; maxMilestones: number }) {
  const [state, dispatch, pending] = useActionState<AgreementFormState, FormData>(proposeAgreementVersion, {});
  const e = state.errors ?? {};
  const v = (x: string | number | null | undefined) => (x == null ? "" : String(x));
  const rows = Array.from({ length: maxMilestones }, (_, i) => initial.milestones[i] ?? null);
  return (
    <form onSubmit={keepOnSubmit(dispatch)} className="grid gap-5 sm:grid-cols-2" noValidate>
      <input type="hidden" name="agreementId" value={agreementId} />
      <input type="hidden" name="baseVersion" value={baseVersion} />
      <F id="ag-scope" label="نطاق العمل" required error={e.scope} wide>
        <textarea id="ag-scope" name="scope" rows={5} defaultValue={initial.scope} className={inputClass(!!e.scope)} aria-invalid={!!e.scope} />
      </F>
      <F id="ag-price" label="السعر الإجمالي (د.ع)" required error={e.price}>
        <input id="ag-price" name="price" inputMode="numeric" dir="ltr" defaultValue={v(initial.price)} className={`${inputClass(!!e.price)} text-right`} aria-invalid={!!e.price} />
      </F>
      <F id="ag-duration" label="مدة التنفيذ (أيام)" required error={e.durationDays}>
        <input id="ag-duration" name="durationDays" inputMode="numeric" dir="ltr" defaultValue={v(initial.durationDays)} className={`${inputClass(!!e.durationDays)} text-right`} aria-invalid={!!e.durationDays} />
      </F>
      <F id="ag-start" label="تاريخ البدء المتوقع" error={e.startDate}>
        <input id="ag-start" name="startDate" type="date" defaultValue={v(initial.startDate)} className={inputClass(!!e.startDate)} />
      </F>
      <F id="ag-delivery" label="تاريخ التسليم المتوقع" error={e.deliveryDate}>
        <input id="ag-delivery" name="deliveryDate" type="date" defaultValue={v(initial.deliveryDate)} className={inputClass(!!e.deliveryDate)} />
      </F>
      <F id="ag-deliverables" label="المخرجات (سطر لكل مخرج)" required error={e.deliverables} wide>
        <textarea id="ag-deliverables" name="deliverables" rows={4} defaultValue={initial.deliverables.join("\n")} className={inputClass(!!e.deliverables)} aria-invalid={!!e.deliverables} />
      </F>
      <F id="ag-files" label="الملفات التي ستُسلَّم" error={e.deliveryFiles}>
        <input id="ag-files" name="deliveryFiles" defaultValue={initial.deliveryFiles} className={inputClass()} />
      </F>
      <F id="ag-revisions" label="عدد التعديلات المشمولة" required error={e.revisionsIncluded}>
        <input id="ag-revisions" name="revisionsIncluded" inputMode="numeric" dir="ltr" defaultValue={v(initial.revisionsIncluded)} className={`${inputClass(!!e.revisionsIncluded)} text-right`} />
      </F>
      <fieldset className="sm:col-span-2">
        <legend className={labelClass}>مراحل التنفيذ (اختياري — مجموع النسب 100%)</legend>
        <div className="space-y-2">
          {rows.map((m, i) => (
            <div key={i} className="grid grid-cols-[1fr_110px] gap-2">
              <input name={`m${i}_title`} aria-label={`عنوان المرحلة ${i + 1}`} placeholder={`المرحلة ${i + 1}`} defaultValue={m?.title ?? ""} className={inputClass(!!e.milestones)} />
              <input name={`m${i}_percent`} aria-label={`نسبة المرحلة ${i + 1}`} placeholder="%" inputMode="numeric" dir="ltr" defaultValue={m ? String(m.percent) : ""} className={`${inputClass(!!e.milestones)} text-right`} />
            </div>
          ))}
        </div>
        {e.milestones ? <p className="mt-1.5 text-xs text-danger">{e.milestones}</p> : <p className="mt-1.5 text-xs text-muted">مثال: التصميم الأولي 40 — المخططات النهائية 60. تُستخدم لاحقاً في متابعة التنفيذ.</p>}
      </fieldset>
      <F id="ag-exclusions" label="ما لا يشمله الاتفاق" error={e.exclusions} wide>
        <textarea id="ag-exclusions" name="exclusions" rows={2} defaultValue={initial.exclusions} className={inputClass()} />
      </F>
      <F id="ag-payment" label="شروط الدفع" error={e.paymentTerms} wide>
        <textarea id="ag-payment" name="paymentTerms" rows={2} defaultValue={initial.paymentTerms} className={inputClass()} />
      </F>
      <F id="ag-notes" label="ملاحظات" error={e.notes} wide>
        <textarea id="ag-notes" name="notes" rows={2} defaultValue={initial.notes} className={inputClass()} />
      </F>
      <F id="ag-change" label="ما الذي عدّلته ولماذا" required error={e.changeNote} wide hint="يظهر للطرف الآخر مع النسخة الجديدة.">
        <textarea id="ag-change" name="changeNote" rows={2} className={inputClass(!!e.changeNote)} aria-invalid={!!e.changeNote} />
      </F>
      <div className="space-y-3 sm:col-span-2">
        {e.form && <ErrorText>{e.form}</ErrorText>}
        {Object.keys(e).length > 0 && !e.form && <ErrorText>راجع الحقول المظللة.</ErrorText>}
        {state.saved && (
          <p role="status" className="flex items-center gap-2 text-sm text-charcoal">
            <CheckCircle2 aria-hidden className="size-4 text-gold-ink" /> أُرسلت النسخة {state.saved} إلى الطرف الآخر. تحتاج موافقة الطرفين لتصبح سارية.
          </p>
        )}
        <button type="submit" disabled={pending} className={`${btn.dark} px-8 py-3`}>
          {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
          إرسال النسخة المعدّلة للطرف الآخر
        </button>
      </div>
    </form>
  );
}
