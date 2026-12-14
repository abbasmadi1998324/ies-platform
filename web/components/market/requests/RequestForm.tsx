"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react";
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
            <label key={o.value} className="flex cursor-pointer items-center gap-2 rounded-full border border-line bg-white px-3.5 py-2 text-sm transition-colors hover:border-khaki has-[:checked]:border-olive has-[:checked]:bg-gold-soft has-[:checked]:font-semibold">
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

  // الخطوات: عرض فقط — كل الحقول تبقى داخل النموذج نفسه وتُرسل معاً عند الحفظ
  const steps = [
    { key: "describe", title: "وصف الطلب", hint: "العنوان والتفاصيل", names: ["title", "description"] },
    ...(fields.length ? [{ key: "service", title: "معلومات الخدمة", hint: "أسئلة هذه الخدمة", names: fields.map((f) => f.name) }] : []),
    { key: "place", title: "الموقع والتنفيذ", hint: "المحافظة وطريقة التنفيذ", names: ["deliveryMode", "governorate", "city"] },
    { key: "budget", title: "الميزانية والموعد", hint: "اختياري", names: ["budgetMin", "budgetMax", "desiredDate"] },
  ];
  const [step, setStep] = useState(0);
  const last = steps.length - 1;
  const top = useRef<HTMLDivElement>(null);
  const stepHasError = (i: number) => steps[i].names.some((n) => e[n]);
  const errorKeys = Object.keys(e).filter((k) => k !== "form");

  // بعد رد الخادم بأخطاء: الانتقال إلى أول خطوة فيها خطأ
  const [seen, setSeen] = useState(state);
  if (state !== seen) {
    setSeen(state);
    const first = steps.findIndex((s) => s.names.some((n) => state.errors?.[n]));
    if (first >= 0) setStep(first);
  }

  const go = (i: number) => {
    setStep(Math.max(0, Math.min(last, i)));
  };
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    // عند تغيير الخطوة: إظهار أعلى النموذج ونقل التركيز لعنوان الخطوة لقارئات الشاشة
    const el = top.current;
    if (!el) return;
    if (el.getBoundingClientRect().top < 0) el.scrollIntoView({ behavior: "smooth", block: "start" });
    document.getElementById(`rq-step-title-${step}`)?.focus({ preventScroll: true });
  }, [step]);

  const panel = (i: number) => ({
    role: "tabpanel" as const,
    id: `rq-step-${i}`,
    "aria-labelledby": `rq-tab-${i}`,
    hidden: step !== i,
  });
  const stepTitle = (i: number, extra?: string) => (
    <div className="sm:col-span-2">
      <p className="text-xs font-semibold text-gold-ink">
        الخطوة {i + 1} من {steps.length}
      </p>
      <h2 id={`rq-step-title-${i}`} tabIndex={-1} className="mt-1 text-lg font-semibold text-primary focus:outline-none">
        {steps[i].title}
        {extra && <span className="ms-2 text-sm font-normal text-muted">{extra}</span>}
      </h2>
    </div>
  );
  const fsClass = "grid gap-5 sm:grid-cols-2";
  let n = 0;
  const idx = { describe: n++, service: fields.length ? n++ : -1, place: n++, budget: n++ };

  return (
    <form onSubmit={keepOnSubmit(dispatch)} className="space-y-6" noValidate>
      <input type="hidden" name="serviceId" value={serviceId} />
      {requestId && <input type="hidden" name="requestId" value={requestId} />}

      {/* مؤشر الخطوات */}
      <div ref={top} className="scroll-mt-28">
        <div role="tablist" aria-label="خطوات الطلب" className="grid gap-2" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
          {steps.map((s, i) => {
            const on = i === step;
            const done = i < step && !stepHasError(i);
            const bad = stepHasError(i);
            return (
              <button
                key={s.key}
                type="button"
                role="tab"
                id={`rq-tab-${i}`}
                aria-controls={`rq-step-${i}`}
                aria-selected={on}
                tabIndex={on ? 0 : -1}
                onClick={() => go(i)}
                className="group min-w-0 text-start"
              >
                <span className={`block h-1.5 rounded-full transition-colors ${bad ? "bg-danger" : on ? "bg-primary" : done ? "bg-olive" : "bg-beige group-hover:bg-khaki"}`} />
                <span className="mt-2.5 flex items-center gap-2">
                  <span
                    aria-hidden
                    className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${bad ? "bg-danger text-white" : on ? "bg-primary text-white" : done ? "bg-olive text-white" : "bg-beige text-muted"}`}
                  >
                    {done ? <Check className="size-3.5" /> : i + 1}
                  </span>
                  <span className="min-w-0">
                    <span className={`block truncate text-xs font-semibold sm:text-sm ${on ? "text-charcoal" : "text-muted"}`}>{s.title}</span>
                    <span className="hidden truncate text-[11px] text-muted md:block">{s.hint}</span>
                  </span>
                  {bad && <span className="sr-only"> (فيها أخطاء)</span>}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ملخص الأخطاء من الخادم */}
      {(errorKeys.length > 0 || e.form) && (
        <div role="alert" className="rounded-lg border border-danger/30 bg-danger-soft p-4 text-sm text-danger">
          {e.form ? <ErrorText>{e.form}</ErrorText> : <p className="font-semibold">راجع الحقول المظللة.</p>}
          {errorKeys.length > 0 && (
            <ul className="mt-2 space-y-1">
              {errorKeys.map((k) => {
                const si = steps.findIndex((s) => s.names.includes(k));
                return (
                  <li key={k}>
                    <button type="button" onClick={() => go(si >= 0 ? si : 0)} className="text-start underline-offset-4 hover:underline">
                      {si >= 0 ? `${steps[si].title}: ` : ""}
                      {e[k]}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      <div className="ies-card p-5 sm:p-7">
        <div {...panel(idx.describe)}>
          <div className={fsClass}>
            {stepTitle(idx.describe)}
            <Wrap id="title" label="عنوان الطلب" required error={e.title} hint="مثال: تصميم منزل سكني طابقين على أرض 200 م²" wide>
              <input id="title" name="title" defaultValue={v("title")} className={inputClass(!!e.title)} aria-invalid={!!e.title} />
            </Wrap>
            <Wrap id="description" label="التفاصيل" required error={e.description} hint="اكتب كل ما يساعد مقدم الخدمة على تقدير العمل بدقة." wide>
              <textarea id="description" name="description" rows={6} defaultValue={v("description")} className={inputClass(!!e.description)} aria-invalid={!!e.description} />
            </Wrap>
          </div>
        </div>

        {fields.length > 0 && (
          <div {...panel(idx.service)}>
            <div className={fsClass}>
              {stepTitle(idx.service)}
              {fields.map((f) => (
                <DynamicField key={f.name} f={f} value={answers[f.name]} error={e[f.name]} />
              ))}
            </div>
          </div>
        )}

        <div {...panel(idx.place)}>
          <div className={fsClass}>
            {stepTitle(idx.place)}
            {deliveryModes.length > 1 ? (
              <fieldset className="sm:col-span-2">
                <legend className={labelClass}>طريقة التنفيذ</legend>
                <div className="flex flex-wrap gap-2">
                  {deliveryModes.map((m) => (
                    <label
                      key={m}
                      className="flex cursor-pointer items-center gap-2 rounded-full border border-line bg-white px-3.5 py-2 text-sm transition-colors hover:border-khaki has-[:checked]:border-olive has-[:checked]:bg-gold-soft has-[:checked]:font-semibold"
                    >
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
          </div>
        </div>

        <div {...panel(idx.budget)}>
          <div className={fsClass}>
            {stepTitle(idx.budget, "(اختياري)")}
            <Wrap id="budgetMin" label="الميزانية من (د.ع)" error={e.budgetMin}>
              <input id="budgetMin" name="budgetMin" inputMode="numeric" dir="ltr" defaultValue={v("budgetMin")} className={`${inputClass(!!e.budgetMin)} text-right`} aria-invalid={!!e.budgetMin} />
            </Wrap>
            <Wrap id="budgetMax" label="إلى (د.ع)" error={e.budgetMax}>
              <input id="budgetMax" name="budgetMax" inputMode="numeric" dir="ltr" defaultValue={v("budgetMax")} className={`${inputClass(!!e.budgetMax)} text-right`} aria-invalid={!!e.budgetMax} />
            </Wrap>
            <Wrap id="desiredDate" label="الموعد المتوقع للتسليم" error={e.desiredDate}>
              <input id="desiredDate" name="desiredDate" type="date" defaultValue={v("desiredDate")} className={inputClass(!!e.desiredDate)} aria-invalid={!!e.desiredDate} />
            </Wrap>
          </div>
        </div>

        {/* التنقل بين الخطوات والحفظ */}
        <div className="mt-8 flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-6 text-muted sm:max-w-xs">بعد الحفظ تنتقل إلى صفحة المسودة لإرفاق الملفات ثم إرسال الطلب. لا يُنشر شيء قبل الإرسال.</p>
          <div className="flex flex-wrap items-center gap-2">
            {step > 0 && (
              <button type="button" onClick={() => go(step - 1)} className={btn.ghost}>
                <ArrowRight aria-hidden className="size-4 ltr:rotate-180" /> السابق
              </button>
            )}
            {step < last && (
              <button type="button" onClick={() => go(step + 1)} className={btn.dark}>
                التالي <ArrowLeft aria-hidden className="size-4 ltr:rotate-180" />
              </button>
            )}
            <button type="submit" disabled={pending} className={step === last ? `${btn.primary} px-8` : btn.outline}>
              {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
              {requestId ? "حفظ التعديلات" : "حفظ ومتابعة"}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
