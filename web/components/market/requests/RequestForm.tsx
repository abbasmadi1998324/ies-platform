"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import type { FormField } from "@/lib/forms/types";
import { saveRequestDraft, type RequestFormState } from "@/lib/actions/market-requests";
import { btn, inputClass, labelClass } from "@/components/ui/controls";
import { ErrorText } from "@/components/auth/FormBits";
import { keepOnSubmit } from "@/components/provider/useKeepForm";

type Opt = { value: string; label: string };
type Scalar = string | string[] | number | null | undefined;
type Values = { [k: string]: Scalar | Record<string, string | string[]> };

function Wrap({ id, label, required, error, hint, wide, children }: { id: string; label: string; required?: boolean; error?: string; hint?: string; wide?: boolean; children: React.ReactNode }) {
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

/** حقل من تعريف نموذج الخدمة (request_forms.fields) */
function DynamicField({ f, value, error }: { f: FormField; value: Scalar; error?: string }) {
  const id = `fld-${f.name}`;
  const wide = f.width === "full" || f.type === "textarea" || f.type === "checkbox-group";
  const str = typeof value === "string" ? value : "";
  const arr = Array.isArray(value) ? value : [];
  if (f.type === "checkbox-group" || f.type === "radio") {
    return (
      <fieldset className={wide ? "sm:col-span-2" : undefined} aria-invalid={!!error}>
        <legend className={labelClass}>
          {f.label}
          {f.required && <span className="text-danger"> *</span>}
        </legend>
        <div className="flex flex-wrap gap-2">
          {f.options?.map((o) => (
            <label key={o.value} className="flex cursor-pointer items-center gap-2 border border-charcoal/15 bg-white px-3 py-2 text-sm has-[:checked]:border-gold has-[:checked]:bg-gold/10">
              <input
                type={f.type === "radio" ? "radio" : "checkbox"}
                name={f.name}
                value={o.value}
                defaultChecked={f.type === "radio" ? str === o.value : arr.includes(o.value)}
                className="accent-gold"
              />
              {o.label}
            </label>
          ))}
        </div>
        {error && <p className="mt-1.5 text-xs text-danger">{error}</p>}
      </fieldset>
    );
  }
  return (
    <Wrap id={id} label={f.label} required={f.required} error={error} hint={f.hint} wide={wide}>
      {f.type === "select" ? (
        <select id={id} name={f.name} defaultValue={str} className={inputClass(!!error)} aria-invalid={!!error}>
          <option value="">{f.placeholder ?? "اختر"}</option>
          {f.options?.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : f.type === "textarea" ? (
        <textarea id={id} name={f.name} rows={f.rows ?? 3} defaultValue={str} placeholder={f.placeholder} className={inputClass(!!error)} aria-invalid={!!error} />
      ) : (
        <input
          id={id}
          name={f.name}
          defaultValue={str}
          placeholder={f.placeholder}
          inputMode={f.type === "number" ? "numeric" : undefined}
          className={inputClass(!!error)}
          aria-invalid={!!error}
        />
      )}
    </Wrap>
  );
}

export default function RequestForm({
  serviceId,
  requestId,
  deliveryModes,
  fields,
  governorates,
  initial,
}: {
  serviceId: string;
  requestId?: string;
  deliveryModes: string[];
  fields: FormField[];
  governorates: Opt[];
  initial: Values;
}) {
  const [state, dispatch, pending] = useActionState<RequestFormState, FormData>(saveRequestDraft, {});
  const e = state.errors ?? {};
  const v = (k: string) => (initial[k] == null || typeof initial[k] === "object" ? "" : String(initial[k]));
  const answers = (initial.answers ?? {}) as Record<string, string | string[]>;

  return (
    <form onSubmit={keepOnSubmit(dispatch)} className="space-y-8" noValidate>
      <input type="hidden" name="serviceId" value={serviceId} />
      {requestId && <input type="hidden" name="requestId" value={requestId} />}

      <fieldset className="grid gap-5 border border-charcoal/10 bg-white p-6 sm:grid-cols-2">
        <legend className="px-2 text-base font-bold text-charcoal">1. وصف الطلب</legend>
        <Wrap id="title" label="عنوان الطلب" required error={e.title} hint="مثال: تصميم منزل سكني طابقين على أرض 200 م²" wide>
          <input id="title" name="title" defaultValue={v("title")} className={inputClass(!!e.title)} aria-invalid={!!e.title} />
        </Wrap>
        <Wrap id="description" label="التفاصيل" required error={e.description} hint="اكتب كل ما يساعد مقدم الخدمة على تقدير العمل بدقة." wide>
          <textarea id="description" name="description" rows={5} defaultValue={v("description")} className={inputClass(!!e.description)} aria-invalid={!!e.description} />
        </Wrap>
      </fieldset>

      {fields.length > 0 && (
        <fieldset className="grid gap-5 border border-charcoal/10 bg-white p-6 sm:grid-cols-2">
          <legend className="px-2 text-base font-bold text-charcoal">2. معلومات الخدمة</legend>
          {fields.map((f) => (
            <DynamicField key={f.name} f={f} value={answers[f.name]} error={e[f.name]} />
          ))}
        </fieldset>
      )}

      <fieldset className="grid gap-5 border border-charcoal/10 bg-white p-6 sm:grid-cols-2">
        <legend className="px-2 text-base font-bold text-charcoal">{fields.length ? "3" : "2"}. الموقع وطريقة التنفيذ</legend>
        {deliveryModes.length > 1 ? (
          <fieldset className="sm:col-span-2">
            <legend className={labelClass}>طريقة التنفيذ</legend>
            <div className="flex flex-wrap gap-2">
              {deliveryModes.map((m) => (
                <label key={m} className="flex cursor-pointer items-center gap-2 border border-charcoal/15 bg-white px-3 py-2 text-sm has-[:checked]:border-gold has-[:checked]:bg-gold/10">
                  <input type="radio" name="deliveryMode" value={m} defaultChecked={(v("deliveryMode") || deliveryModes[0]) === m} className="accent-gold" />
                  {m === "onsite" ? "ميدانية (زيارة الموقع)" : "عن بُعد"}
                </label>
              ))}
            </div>
            {e.deliveryMode && <p className="mt-1.5 text-xs text-danger">{e.deliveryMode}</p>}
          </fieldset>
        ) : (
          <input type="hidden" name="deliveryMode" value={deliveryModes[0]} />
        )}
        <Wrap id="governorate" label="المحافظة" required={deliveryModes[0] === "onsite" && deliveryModes.length === 1} error={e.governorate} hint="مطلوبة للخدمات الميدانية؛ الطلب الميداني يصل لمقدمي الخدمة في نفس المحافظة.">
          <select id="governorate" name="governorate" defaultValue={v("governorate")} className={inputClass(!!e.governorate)} aria-invalid={!!e.governorate}>
            <option value="">اختر المحافظة</option>
            {governorates.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
        </Wrap>
        <Wrap id="city" label="المدينة أو المنطقة" error={e.city}>
          <input id="city" name="city" defaultValue={v("city")} className={inputClass(!!e.city)} aria-invalid={!!e.city} />
        </Wrap>
      </fieldset>

      <fieldset className="grid gap-5 border border-charcoal/10 bg-white p-6 sm:grid-cols-2">
        <legend className="px-2 text-base font-bold text-charcoal">{fields.length ? "4" : "3"}. الميزانية والموعد (اختياري)</legend>
        <Wrap id="budgetMin" label="الميزانية من (د.ع)" error={e.budgetMin}>
          <input id="budgetMin" name="budgetMin" inputMode="numeric" dir="ltr" defaultValue={v("budgetMin")} className={`${inputClass(!!e.budgetMin)} text-right`} aria-invalid={!!e.budgetMin} />
        </Wrap>
        <Wrap id="budgetMax" label="إلى (د.ع)" error={e.budgetMax}>
          <input id="budgetMax" name="budgetMax" inputMode="numeric" dir="ltr" defaultValue={v("budgetMax")} className={`${inputClass(!!e.budgetMax)} text-right`} aria-invalid={!!e.budgetMax} />
        </Wrap>
        <Wrap id="desiredDate" label="الموعد المتوقع للتسليم" error={e.desiredDate}>
          <input id="desiredDate" name="desiredDate" type="date" defaultValue={v("desiredDate")} className={inputClass(!!e.desiredDate)} aria-invalid={!!e.desiredDate} />
        </Wrap>
      </fieldset>

      <div className="space-y-3">
        {e.form && <ErrorText>{e.form}</ErrorText>}
        {Object.keys(e).length > 0 && !e.form && <ErrorText>راجع الحقول المظللة.</ErrorText>}
        <p className="text-sm text-muted">بعد الحفظ تنتقل إلى صفحة المسودة لإرفاق الملفات ثم إرسال الطلب. لا يُنشر شيء قبل الإرسال.</p>
        <button type="submit" disabled={pending} className={`${btn.dark} px-8 py-3`}>
          {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
          {requestId ? "حفظ التعديلات" : "حفظ ومتابعة"}
        </button>
      </div>
    </form>
  );
}
