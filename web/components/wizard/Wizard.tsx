"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, ArrowRight, Check, CheckCircle2, Loader2, Save } from "lucide-react";
import type { ServiceSlug } from "@/lib/data/services";
import type { AttachmentCounts, Field, FormData, FormErrors } from "@/lib/services/form-types";
import { evalCond, isRequired, sanitize, validateAll, validateStep, visibleSteps } from "@/lib/services/engine";
import { formFor } from "@/lib/services/registry";
import { saveDraft, submitRequest } from "@/lib/actions/wizard";
import FieldControl from "./FieldControl";
import RepeatControl from "./RepeatControl";
import TenderItemsControl from "./TenderItemsControl";
import ContractSpecControl from "./ContractSpecControl";
import CardChoice from "./CardChoice";
import DrawingCoverage from "@/components/takeoff/DrawingCoverage";
import AttachmentControl, { type UploadedFile } from "./AttachmentControl";
import FormSummary from "@/components/requests/FormSummary";
import { btn, inputClass, labelClass } from "@/components/ui/controls";
import { normalizeDigits } from "@/lib/forms/validate";

type Props = {
  service: ServiceSlug;
  requestId?: string;
  initialData: FormData;
  initialStep: number;
  initialFiles: Record<string, UploadedFile[]>;
  mode: "draft" | "info_required";
  contact: { name: string | null; phone: string | null };
};

export default function Wizard(props: Props) {
  const form = formFor(props.service)!;
  const router = useRouter();
  const [data, setData] = useState<FormData>(props.initialData);
  const [files, setFiles] = useState<Record<string, UploadedFile[]>>(props.initialFiles);
  const [errors, setErrors] = useState<FormErrors>({});
  const [stepKey, setStepKey] = useState<string>(() => visibleSteps(form, props.initialData)[props.initialStep]?.key ?? form.steps[0].key);
  const [requestId, setRequestId] = useState<string | undefined>(props.requestId);
  const [saveState, setSaveState] = useState<{ status: "idle" | "saving" | "saved" | "error"; at?: Date; error?: string }>({ status: "idle" });
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [contactName, setContactName] = useState(props.contact.name ?? "");
  const [contactPhone, setContactPhone] = useState("");
  const clearError = (key: string) =>
    setErrors((e) => {
      if (!e[key]) return e;
      const next = { ...e };
      delete next[key];
      return next;
    });
  const idRef = useRef(props.requestId);
  const creating = useRef<Promise<string | null> | null>(null);
  const dirty = useRef(false);
  const topRef = useRef<HTMLDivElement>(null);

  // أقسام النموذج السابق لا تظهر أبداً في نموذج الطلب — التعديل والإرسال على النموذج الجديد فقط
  const steps = useMemo(() => visibleSteps(form, data).filter((s) => !s.legacy), [form, data]);
  const stepIndex = Math.max(0, steps.findIndex((s) => s.key === stepKey));
  const step = steps[stepIndex] ?? steps[0];
  /** كل المراحل في صفحة واحدة (مثل خدمة التندرات) */
  const single = !!form.singlePage;
  const isLast = single || stepIndex === steps.length - 1;

  const counts: AttachmentCounts = useMemo(
    () => Object.fromEntries(Object.entries(files).map(([k, list]) => [k, list.filter((f) => f.status === "ready").length])),
    [files],
  );
  const uploading = Object.values(files).some((l) => l.some((f) => f.status === "uploading"));

  /* ───── الحفظ ───── */

  const persist = useCallback(
    async (stepIdx: number): Promise<string | null> => {
      setSaveState({ status: "saving" });
      const res = await saveDraft({ requestId: idRef.current, service: props.service, data, step: stepIdx });
      if (!res.ok) {
        setSaveState({ status: "error", error: res.error });
        return null;
      }
      if (!idRef.current) {
        idRef.current = res.id;
        setRequestId(res.id);
        window.history.replaceState(null, "", `?id=${res.id}`);
      }
      dirty.current = false;
      setSaveState({ status: "saved", at: new Date() });
      return res.id;
    },
    [data, props.service],
  );

  const ensureRequestId = useCallback(async () => {
    if (idRef.current) return idRef.current;
    creating.current ??= persist(stepIndex).finally(() => (creating.current = null));
    return creating.current;
  }, [persist, stepIndex]);

  // حفظ تلقائي بعد التوقف عن الكتابة
  useEffect(() => {
    if (!dirty.current || (!idRef.current && !single)) return;
    const t = setTimeout(() => persist(stepIndex), 2500);
    return () => clearTimeout(t);
  }, [data, persist, stepIndex, single]);

  /** القيمة أو دالة تأخذ القيمة السابقة (للحقول المركبة التي تتغير عدة مرات قبل إعادة العرض) */
  const update = (key: string, value: unknown) => {
    dirty.current = true;
    setData((d) => ({ ...d, [key]: typeof value === "function" ? (value as (prev: unknown) => unknown)(d[key]) : value }));
    setErrors((e) => {
      if (!Object.keys(e).some((k) => k === key || k.startsWith(`${key}.`))) return e;
      const next = { ...e };
      for (const k of Object.keys(next)) if (k === key || k.startsWith(`${key}.`)) delete next[k];
      return next;
    });
  };

  const setSlotFiles = (slot: string) => (updater: (f: UploadedFile[]) => UploadedFile[]) => {
    setFiles((all) => ({ ...all, [slot]: updater(all[slot] ?? []) }));
    setErrors((e) => {
      if (!e[slot]) return e;
      const next = { ...e };
      delete next[slot];
      return next;
    });
  };

  /* ───── التنقل ───── */

  const scrollTop = () => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  const focusFirstError = (errs: FormErrors) => {
    const first = Object.keys(errs)[0];
    if (!first) return;
    requestAnimationFrame(() => {
      const el = document.getElementById(`f-${first.replaceAll(".", "-")}`) ?? document.querySelector<HTMLElement>("[aria-invalid='true']");
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.focus?.({ preventScroll: true });
    });
  };

  async function goNext() {
    setBanner(null);
    const clean = sanitize(form, data);
    const errs = validateStep(form, step.key, clean, counts);
    if (Object.keys(errs).length) {
      setErrors(errs);
      setBanner("يرجى استكمال الحقول المشار إليها.");
      focusFirstError(errs);
      return;
    }
    setErrors({});
    const nextKey = steps[stepIndex + 1]?.key;
    await persist(stepIndex + 1);
    if (nextKey) {
      setStepKey(nextKey);
      scrollTop();
    }
  }

  function goBack() {
    setBanner(null);
    setErrors({});
    const prev = steps[stepIndex - 1];
    if (prev) {
      setStepKey(prev.key);
      if (dirty.current) persist(stepIndex - 1);
      scrollTop();
    }
  }

  async function submit() {
    setBanner(null);
    const clean = sanitize(form, data);
    const { errors: errs, firstStep } = validateAll(form, clean, counts);
    // بيانات التواصل في المرحلة الأخيرة
    if (contactName.trim().length < 3) errs["contact.name"] = "أدخل الاسم الثلاثي";
    if (!props.contact.phone && !/^(\+?964|0)?7\d{9}$/.test(normalizeDigits(contactPhone).replace(/[\s-]/g, ""))) {
      errs["contact.phone"] = "أدخل رقم موبايل عراقي صحيح، مثل 07801234567";
    }
    if (Object.keys(errs).length) {
      if (!firstStep && (errs["contact.name"] || errs["contact.phone"])) {
        setErrors(errs);
        setBanner("أكمل بيانات التواصل لإرسال الطلب.");
        return;
      }
      setErrors(errs);
      if (single) {
        setBanner("يوجد نقص في بعض الحقول المشار إليها باللون الأحمر. أكملها ثم أرسل الطلب.");
        focusFirstError(errs);
        return;
      }
      if (firstStep) setStepKey(firstStep);
      setBanner("يوجد نقص في بعض المراحل. أكمل الحقول المشار إليها ثم أرسل الطلب.");
      scrollTop();
      return;
    }
    setSubmitting(true);
    const id = await persist(stepIndex);
    if (!id) {
      setSubmitting(false);
      return;
    }
    const res = await submitRequest(id, { name: contactName, phone: contactPhone });
    if (!res.ok) {
      setBanner(res.error);
      setSubmitting(false);
      return;
    }
    if (res.errors && Object.keys(res.errors).length) {
      setErrors(res.errors);
      if (res.firstStep && !single) setStepKey(res.firstStep);
      setBanner("تحقق الخادم من الطلب ووجد حقولاً ناقصة. أكملها ثم أرسل مجدداً.");
      setSubmitting(false);
      scrollTop();
      return;
    }
    router.push(`/requests/${id}?sent=1`);
  }

  /* ───── العرض ───── */

  const renderField = (field: Field) => {
    if (!evalCond(field.showIf, data)) return null;
    const required = isRequired(field, data);
    const id = `f-${field.key}`;
    const full = field.width === "full" || ["textarea", "multiselect", "repeat", "tender-items", "contract-spec", "attachment", "consent", "radio", "takeoff-coverage"].includes(field.type);
    let control: React.ReactNode;

    switch (field.type) {
      case "repeat":
        control = <RepeatControl field={field} value={data[field.key]} onChange={(v) => update(field.key, v)} errors={errors} required={required} />;
        break;
      case "tender-items":
        control = <TenderItemsControl field={field} value={data[field.key]} onChange={(v) => update(field.key, v)} errors={errors} />;
        break;
      case "contract-spec":
        control = (
          <div id={id}>
            <ContractSpecControl fieldKey={field.key} value={data[field.key]} onChange={(v) => update(field.key, v)} errors={errors} />
            {errors[field.key] && (
              <p role="alert" className="mt-4 border border-danger/30 bg-danger/5 p-3 text-xs font-medium leading-6 text-danger">
                {errors[field.key]}
              </p>
            )}
          </div>
        );
        break;
      case "attachment":
        control = (
          <AttachmentControl
            id={id}
            label={field.label}
            required={required}
            accept={field.accept}
            slotKey={field.key}
            maxFiles={field.maxFiles}
            hint={field.hint}
            files={files[field.key] ?? []}
            onChange={setSlotFiles(field.key)}
            ensureRequestId={ensureRequestId}
            error={errors[field.key]}
          />
        );
        break;
      case "takeoff-coverage":
        control = <DrawingCoverage counts={counts} groups={data[field.groupsField]} />;
        break;
      case "consent":
        control = (
          <label
            className={`flex cursor-pointer items-start gap-3 border p-4 text-sm leading-7 ${errors[field.key] ? "border-danger bg-danger/5" : "border-charcoal/15 bg-white"}`}
          >
            <input
              id={id}
              type="checkbox"
              checked={data[field.key] === true}
              onChange={(e) => update(field.key, e.target.checked)}
              className="mt-1.5 size-4 shrink-0 accent-gold"
              aria-invalid={!!errors[field.key]}
            />
            <span>
              {field.label}
              {errors[field.key] && <span className="mt-1 block text-xs font-medium text-danger">{errors[field.key]}</span>}
            </span>
          </label>
        );
        break;
      case "radio":
        if (field.display === "cards") {
          control = <CardChoice id={id} field={field} value={data[field.key]} onChange={(v) => update(field.key, v)} error={errors[field.key]} required={required} />;
          break;
        }
        control = <FieldControl id={id} field={field} value={data[field.key]} onChange={(v) => update(field.key, v)} error={errors[field.key]} required={required} />;
        break;
      default:
        control = <FieldControl id={id} field={field} value={data[field.key]} onChange={(v) => update(field.key, v)} error={errors[field.key]} required={required} />;
    }
    return (
      <div key={field.key} className={full ? "sm:col-span-2" : ""}>
        {control}
      </div>
    );
  };

  /** بيانات التواصل: في المرحلة المعلَّمة بـ contact، وإلا في مرحلة الإرسال */
  const contactStep = steps.find((x) => x.contact)?.key ?? "review";
  const contactHere = (st: { key: string }) => st.key === contactStep;
  const contactBlock = (
              <section aria-labelledby="contact-title" className="border border-gold/50 bg-sand/60 p-5">
                <h3 id="contact-title" className="text-base font-bold text-charcoal">
                  بيانات التواصل
                </h3>
                <p className="mt-1 text-xs leading-6 text-muted">
                  {props.contact.phone
                    ? "سيتواصل معك فريق المنصة على رقمك المسجّل."
                    : "رقمك هو حسابك في المنصة: تتابع به طلبك وعرض السعر والمخرجات. لا حاجة لكلمة مرور."}
                </p>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="contact-name" className={labelClass}>
                      الاسم الثلاثي <span className="text-danger">*</span>
                    </label>
                    <input
                      id="contact-name"
                      autoComplete="name"
                      value={contactName}
                      onChange={(e) => {
                        setContactName(e.target.value);
                        clearError("contact.name");
                      }}
                      className={inputClass(!!errors["contact.name"])}
                      aria-invalid={!!errors["contact.name"]}
                      aria-describedby={errors["contact.name"] ? "contact-name-msg" : undefined}
                    />
                    {errors["contact.name"] && (
                      <p id="contact-name-msg" className="mt-1.5 text-xs text-danger">
                        {errors["contact.name"]}
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="contact-phone" className={labelClass}>
                      رقم الموبايل <span className="text-danger">*</span>
                    </label>
                    {props.contact.phone ? (
                      <p id="contact-phone" dir="ltr" className="py-2.5 text-end text-sm font-semibold text-charcoal">
                        {props.contact.phone.replace(/^\+964/, "0")}
                      </p>
                    ) : (
                      <input
                        id="contact-phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        dir="ltr"
                        placeholder="07XXXXXXXXX"
                        value={contactPhone}
                        onChange={(e) => {
                          setContactPhone(e.target.value);
                          clearError("contact.phone");
                        }}
                        className={`${inputClass(!!errors["contact.phone"])} text-right`}
                        aria-invalid={!!errors["contact.phone"]}
                        aria-describedby={errors["contact.phone"] ? "contact-phone-msg" : undefined}
                      />
                    )}
                    {errors["contact.phone"] && (
                      <p id="contact-phone-msg" className="mt-1.5 text-xs text-danger">
                        {errors["contact.phone"]}
                      </p>
                    )}
                  </div>
                </div>
              </section>
  );

  const renderStep = (st: (typeof steps)[number], n: number) => (
        <div key={st.key} id={`step-${st.key}`} className="relative scroll-mt-24 border border-charcoal/10 bg-white p-5 md:p-8">
          <span aria-hidden className="absolute inset-x-0 top-0 h-0.5 bg-gold" />
          <h2 className="text-xl font-bold text-charcoal">{single && <span className="me-2 text-beige tabular-nums">{String(n + 1).padStart(2, "0")}</span>}{st.title}</h2>
          {st.description && <p className="mt-2 text-sm leading-7 text-muted">{st.description}</p>}
          {st.key !== "review" && contactHere(st) && <div className="mt-6">{contactBlock}</div>}
  
          {st.key === "review" && (
            <div className="mt-6 space-y-6">
              {!single && <FormSummary
                form={form}
                data={sanitize(form, data)}
                files={Object.fromEntries(Object.entries(files).map(([k, l]) => [k, l.filter((f) => f.status === "ready")]))}
                onEditStep={(key) => {
                  setStepKey(key);
                  scrollTop();
                }}
              />}
              {contactHere(st) && contactBlock}
            </div>
          )}
  
          {st.sections
            .filter((sec) => evalCond(sec.showIf, data))
            .map((sec) => (
              <section key={sec.key} className="mt-8 first:mt-6">
                {sec.title && (
                  <h3 className="mb-5 flex items-center gap-3 text-base font-bold text-charcoal">
                    <span aria-hidden className="h-4 w-0.5 bg-gold" />
                    {sec.title}
                  </h3>
                )}
                {sec.description && <p className="-mt-3 mb-5 text-xs leading-6 text-muted">{sec.description}</p>}
                <div className="grid gap-x-5 gap-y-6 sm:grid-cols-2">{sec.fields.map(renderField)}</div>
              </section>
            ))}
        </div>
  );

  return (
    <div ref={topRef} className="scroll-mt-24">
      {/* مؤشر المراحل */}
      {single && (
        <nav aria-label="أقسام الطلب" className="mb-6 flex flex-wrap gap-2">
          {steps.map((st, n) => (
            <a key={st.key} href={`#step-${st.key}`} className="rounded-sm border border-charcoal/15 bg-white px-3 py-1.5 text-xs text-muted transition-colors hover:border-charcoal hover:text-charcoal">
              <span className="me-1 tabular-nums text-beige">{String(n + 1).padStart(2, "0")}</span>
              {st.title}
            </a>
          ))}
        </nav>
      )}
      <ol className={`mb-8 hidden gap-1 ${single ? "" : "md:flex"}`} aria-label="مراحل الطلب">
        {steps.map((s, i) => {
          const done = i < stepIndex;
          const current = i === stepIndex;
          return (
            <li key={s.key} className="flex-1">
              <button
                type="button"
                disabled={i > stepIndex}
                onClick={() => i < stepIndex && setStepKey(s.key)}
                className={`w-full border-t-2 pt-3 text-start text-xs transition-colors ${
                  current ? "border-gold font-semibold text-charcoal" : done ? "border-charcoal text-charcoal hover:text-gold" : "border-charcoal/10 text-muted"
                }`}
                aria-current={current ? "step" : undefined}
              >
                <span className="flex items-center gap-1.5">
                  {done ? <Check aria-hidden className="size-3.5" /> : <span className="tabular-nums">{String(i + 1).padStart(2, "0")}</span>}
                  {s.title}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className={`mb-6 flex items-center justify-between text-sm md:hidden ${single ? "hidden" : ""}`}>
        <span className="font-semibold text-charcoal">{step.title}</span>
        <span className="text-muted">
          المرحلة {stepIndex + 1} من {steps.length}
        </span>
      </div>
      <div className={`mb-8 h-0.5 bg-charcoal/10 md:hidden ${single ? "hidden" : ""}`}>
        <div className="h-full bg-gold transition-all" style={{ width: `${((stepIndex + 1) / steps.length) * 100}%` }} />
      </div>

      {props.mode === "info_required" && (
        <p className="mb-6 border-s-2 border-gold bg-gold/10 p-4 text-sm leading-7 text-charcoal">
          طلب فريق المنصة استكمال بعض البيانات. راجع الملاحظات في صفحة الطلب، ثم عدّل وأعد الإرسال.
        </p>
      )}

      {banner && (
        <div role="alert" className="mb-6 flex items-start gap-3 border-s-2 border-danger bg-danger/5 p-4 text-sm text-danger">
          <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
          {banner}
        </div>
      )}

      {single ? <div className="space-y-6">{steps.map((st, n) => renderStep(st, n))}</div> : renderStep(step, stepIndex)}

      {/* أزرار التنقل */}
      <div className="sticky bottom-0 z-10 -mx-6 mt-6 border-t border-charcoal/10 bg-white/95 px-6 py-4 backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:p-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-muted" aria-live="polite">
            {saveState.status === "saving" && (
              <>
                <Loader2 aria-hidden className="size-3.5 animate-spin" /> جارٍ الحفظ…
              </>
            )}
            {saveState.status === "saved" && (
              <>
                <CheckCircle2 aria-hidden className="size-3.5 text-gold" /> حُفظت المسودة {saveState.at?.toLocaleTimeString("ar-IQ", { hour: "2-digit", minute: "2-digit" })}
              </>
            )}
            {saveState.status === "error" && <span className="text-danger">{saveState.error}</span>}
            {saveState.status === "idle" && (requestId || single) && (
              <button type="button" onClick={() => persist(stepIndex)} className="flex items-center gap-1 hover:text-charcoal">
                <Save aria-hidden className="size-3.5" /> حفظ المسودة
              </button>
            )}
          </div>
          <div className="flex gap-3">
            {!single && stepIndex > 0 && (
              <button type="button" onClick={goBack} className={btn.outline} disabled={submitting}>
                <ArrowRight aria-hidden className="size-4 ltr:rotate-180" />
                السابق
              </button>
            )}
            {isLast ? (
              <button type="button" onClick={submit} className={`${btn.primary} px-8`} disabled={submitting || uploading}>
                {submitting && <Loader2 aria-hidden className="size-4 animate-spin" />}
                {props.mode === "info_required" ? "إعادة إرسال الطلب" : "إرسال الطلب"}
              </button>
            ) : (
              <button type="button" onClick={goNext} className={`${btn.dark} px-8`} disabled={saveState.status === "saving" || uploading}>
                التالي
                <ArrowLeft aria-hidden className="size-4 ltr:rotate-180" />
              </button>
            )}
          </div>
        </div>
        {uploading && <p className="mt-2 text-xs text-muted">انتظر اكتمال رفع الملفات…</p>}
      </div>
    </div>
  );
}
