"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, Banknote, Briefcase, Building2, Clock, Info, Loader2, Mail, MapPin, MessageCircle, Send, Users } from "lucide-react";
import { btn, chip, inputClass, labelClass } from "@/components/ui/controls";
import { saveJob } from "@/lib/actions/jobs";
import {
  EMPTY_JOB,
  EXPERIENCE_AR,
  EXPERIENCE_LEVELS,
  JOB_TYPE_AR,
  JOB_TYPES,
  LIMITS,
  WORK_MODE_AR,
  WORK_MODES,
  normalizeWhatsapp,
  salaryText,
  type JobErrors,
  type JobInput,
} from "@/lib/jobs/core";

/**
 * نموذج نشر/تعديل وظيفة: أقسام واضحة، أمثلة جاهزة للوصف، ومعاينة حيّة لما سيراه المهندس.
 * الشركة الموثّقة تُنشر مباشرة؛ غيرها يُراجع (تُعرض الملاحظة قبل الإرسال).
 */

type Company = { id: string; name: string; verified: boolean };

const TEMPLATES: Record<string, { description: string; requirements: string; benefits: string }> = {
  site: {
    description: "نبحث عن مهندس مدني للعمل في موقع مشروع سكني.\n- متابعة أعمال التنفيذ اليومية حسب المخططات والمواصفات\n- استلام أعمال الحديد والقالب قبل الصب\n- إعداد التقارير اليومية وحصر الكميات المنفذة",
    requirements: "- بكالوريوس هندسة مدنية\n- خبرة في التنفيذ والإشراف\n- إجادة AutoCAD وقراءة المخططات الإنشائية",
    benefits: "- راتب شهري ثابت\n- نقل أو بدل نقل\n- عقد عمل رسمي",
  },
  office: {
    description: "مطلوب مهندس للعمل في مكتب هندسي.\n- إعداد المخططات المعمارية أو الإنشائية\n- التنسيق مع العملاء ومتابعة التعديلات\n- إعداد جداول الكميات",
    requirements: "- شهادة هندسة في الاختصاص\n- إجادة AutoCAD وRevit\n- القدرة على العمل ضمن فريق",
    benefits: "- بيئة عمل مكتبية\n- تدريب على البرامج الهندسية\n- فرصة للتطور الوظيفي",
  },
  intern: {
    description: "فرصة تدريب لطلاب أو خريجي كليات الهندسة.\n- التدريب على أعمال الموقع أو المكتب\n- العمل مع مهندسين ذوي خبرة",
    requirements: "- طالب مرحلة أخيرة أو خريج حديث\n- الرغبة بالتعلم والالتزام بالدوام",
    benefits: "- شهادة تدريب\n- إمكانية التعيين بعد التدريب",
  },
};

export default function JobForm({
  initial,
  slug,
  companies,
  specialties,
  governorates,
  isAdmin,
}: {
  initial?: Partial<JobInput>;
  slug?: string;
  companies: Company[];
  specialties: { id: string; name: string }[];
  governorates: string[];
  isAdmin: boolean;
}) {
  const router = useRouter();
  const [v, setV] = useState<JobInput>({ ...EMPTY_JOB, ...(companies.length === 1 && !initial ? { companyId: companies[0].id, orgName: companies[0].name } : {}), ...initial });
  const [errors, setErrors] = useState<JobErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof JobInput>(k: K, val: JobInput[K]) => {
    setV((p) => ({ ...p, [k]: val }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };
  const company = companies.find((c) => c.id === v.companyId) ?? null;
  const direct = isAdmin || !!company?.verified;
  const spec = specialties.find((s) => s.id === v.specialtyId)?.name;

  function submit() {
    setError(null);
    start(async () => {
      const r = await saveJob(v, slug);
      if (!r.ok) {
        setErrors(r.fields ?? {});
        setError(r.error);
        const first = r.fields && Object.keys(r.fields)[0];
        if (first) document.getElementById(`f-${first}`)?.focus();
        return;
      }
      router.push(`/careers/${r.slug}?posted=${r.status}`);
    });
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-5 py-8 sm:px-6 lg:grid-cols-[1fr_360px]">
      <form
        className="min-w-0 space-y-6"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Section n={1} title="الجهة المعلنة">
          {companies.length > 0 && (
            <div className="mb-4 flex flex-wrap gap-2">
              {companies.map((c) => (
                <button key={c.id} type="button" className={chip(v.companyId === c.id)} aria-pressed={v.companyId === c.id} onClick={() => setV((p) => ({ ...p, companyId: c.id, orgName: c.name }))}>
                  <Building2 aria-hidden className="size-4" /> {c.name}
                  {c.verified && <BadgeCheck aria-label="موثّقة" className="size-4 text-primary" />}
                </button>
              ))}
              <button type="button" className={chip(!v.companyId)} aria-pressed={!v.companyId} onClick={() => setV((p) => ({ ...p, companyId: null }))}>
                اسم آخر
              </button>
            </div>
          )}
          <Field id="orgName" label="اسم الشركة أو المكتب" error={errors.orgName}>
            <input id="f-orgName" className={inputClass(!!errors.orgName)} value={v.orgName} maxLength={LIMITS.orgName} disabled={!!v.companyId} onChange={(e) => set("orgName", e.target.value)} placeholder="مثال: مكتب الرافدين الهندسي" />
          </Field>
        </Section>

        <Section n={2} title="الوظيفة">
          <Field id="title" label="المسمى الوظيفي" error={errors.title}>
            <input id="f-title" className={inputClass(!!errors.title)} value={v.title} maxLength={LIMITS.title} onChange={(e) => set("title", e.target.value)} placeholder="مثال: مهندس مدني — موقع مشروع سكني" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="specialtyId" label="التخصص">
              <select id="f-specialtyId" className={inputClass()} value={v.specialtyId ?? ""} onChange={(e) => set("specialtyId", e.target.value || null)}>
                <option value="">أي تخصص هندسي</option>
                {specialties.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="positions" label="عدد الشواغر">
              <input id="f-positions" type="number" min={1} max={LIMITS.positions} className={inputClass()} value={v.positions} onChange={(e) => set("positions", Number(e.target.value) || 1)} />
            </Field>
          </div>
          <Choice label="نوع الوظيفة" options={JOB_TYPES} labels={JOB_TYPE_AR} value={v.jobType} onChange={(x) => set("jobType", x)} />
          <Choice label="الخبرة المطلوبة" options={EXPERIENCE_LEVELS} labels={EXPERIENCE_AR} value={v.experience} onChange={(x) => set("experience", x)} />
        </Section>

        <Section n={3} title="مكان العمل">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="governorate" label="المحافظة" error={errors.governorate}>
              <select id="f-governorate" className={inputClass(!!errors.governorate)} value={v.governorate} onChange={(e) => set("governorate", e.target.value)}>
                <option value="">اختر المحافظة</option>
                {governorates.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </Field>
            <Field id="city" label="المدينة أو المنطقة (اختياري)">
              <input id="f-city" className={inputClass()} value={v.city} maxLength={LIMITS.city} onChange={(e) => set("city", e.target.value)} placeholder="مثال: المنصور" />
            </Field>
          </div>
          <Choice label="طريقة العمل" options={WORK_MODES} labels={WORK_MODE_AR} value={v.workMode} onChange={(x) => set("workMode", x)} />
        </Section>

        <Section n={4} title="الراتب الشهري (اختياري)" hint="الإعلانات التي تذكر الراتب تحصل على متقدمين أكثر.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="salaryMin" label="من (دينار)">
              <input id="f-salaryMin" inputMode="numeric" className={inputClass()} value={v.salaryMin ?? ""} onChange={(e) => set("salaryMin", Number(e.target.value.replace(/\D/g, "")) || null)} placeholder="750000" dir="ltr" />
            </Field>
            <Field id="salaryMax" label="إلى (دينار)" error={errors.salaryMax}>
              <input id="f-salaryMax" inputMode="numeric" className={inputClass(!!errors.salaryMax)} value={v.salaryMax ?? ""} onChange={(e) => set("salaryMax", Number(e.target.value.replace(/\D/g, "")) || null)} placeholder="1200000" dir="ltr" />
            </Field>
          </div>
        </Section>

        <Section n={5} title="تفاصيل الوظيفة">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">ابدأ من مثال:</span>
            {[
              ["site", "مهندس موقع"],
              ["office", "مهندس مكتب"],
              ["intern", "تدريب"],
            ].map(([k, l]) => (
              <button key={k} type="button" className={chip(false, "pill")} onClick={() => setV((p) => ({ ...p, ...TEMPLATES[k] }))}>
                {l}
              </button>
            ))}
          </div>
          <Field id="description" label="الوصف والمهام" error={errors.description} hint="ابدأ السطر بـ «-» ليظهر كنقطة.">
            <textarea id="f-description" rows={7} className={inputClass(!!errors.description)} value={v.description} maxLength={LIMITS.description} onChange={(e) => set("description", e.target.value)} />
          </Field>
          <Field id="requirements" label="المتطلبات">
            <textarea id="f-requirements" rows={4} className={inputClass()} value={v.requirements} maxLength={LIMITS.requirements} onChange={(e) => set("requirements", e.target.value)} placeholder="- بكالوريوس هندسة مدنية&#10;- خبرة سنتين" />
          </Field>
          <Field id="benefits" label="المزايا (اختياري)">
            <textarea id="f-benefits" rows={3} className={inputClass()} value={v.benefits} maxLength={LIMITS.benefits} onChange={(e) => set("benefits", e.target.value)} placeholder="- نقل&#10;- ضمان اجتماعي" />
          </Field>
        </Section>

        <Section n={6} title="طريقة التقديم" hint="المتقدّم يراسلك مباشرة — المنصة لا تجمع السير الذاتية ولا تأخذ أي مبلغ.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="applyWhatsapp" label="رقم واتساب" error={errors.applyWhatsapp}>
              <input id="f-applyWhatsapp" inputMode="tel" dir="ltr" className={`${inputClass(!!errors.applyWhatsapp)} text-end`} value={v.applyWhatsapp} onChange={(e) => set("applyWhatsapp", e.target.value)} placeholder="07701234567" />
              {v.applyWhatsapp && !errors.applyWhatsapp && <span className={`mt-1 block text-xs ${normalizeWhatsapp(v.applyWhatsapp) ? "text-ok" : "text-muted"}`}>{normalizeWhatsapp(v.applyWhatsapp) ? "✓ رقم صحيح" : "مثال: 07701234567"}</span>}
            </Field>
            <Field id="applyEmail" label="البريد الإلكتروني" error={errors.applyEmail}>
              <input id="f-applyEmail" type="email" dir="ltr" className={`${inputClass(!!errors.applyEmail)} text-end`} value={v.applyEmail} onChange={(e) => set("applyEmail", e.target.value)} placeholder="jobs@company.iq" />
            </Field>
          </div>
        </Section>

        <div className="ies-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex gap-2 text-sm leading-6 text-muted">
            <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
            {direct ? "سيُنشر الإعلان مباشرة لمدة 30 يوماً." : "يراجع فريق المنصة الإعلان خلال 24 ساعة قبل نشره، حماية للمهندسين من الإعلانات الوهمية. ربط الإعلان بشركة موثّقة يجعله يُنشر مباشرة."}
          </p>
          <button type="submit" className={`${btn.primary} shrink-0`} disabled={pending}>
            {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Send aria-hidden className="size-4" />}
            {slug ? "حفظ التعديلات" : direct ? "انشر الوظيفة" : "أرسل للمراجعة"}
          </button>
        </div>
        {error && (
          <p role="alert" className="rounded-md bg-danger-soft px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}
      </form>

      {/* معاينة حيّة */}
      <aside className="lg:sticky lg:top-24 lg:self-start" aria-label="معاينة الإعلان">
        <p className="mb-2 text-xs font-semibold text-muted">هكذا يراه المهندسون</p>
        <div className="ies-card p-5">
          <p className="font-head text-lg font-bold leading-7 text-heading">{v.title || "المسمى الوظيفي"}</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-charcoal">
            {v.orgName || "اسم الجهة"}
            {company?.verified && (
              <span className="inline-flex items-center gap-0.5 text-xs font-medium text-primary">
                <BadgeCheck aria-hidden className="size-4" /> موثّقة
              </span>
            )}
          </p>
          <ul className="mt-4 space-y-2 text-sm text-muted">
            <Li icon={MapPin}>
              {v.governorate || "المحافظة"}
              {v.city ? ` · ${v.city}` : ""} · {WORK_MODE_AR[v.workMode]}
            </Li>
            <Li icon={Briefcase}>{JOB_TYPE_AR[v.jobType]}</Li>
            <Li icon={Clock}>{EXPERIENCE_AR[v.experience]}</Li>
            {v.positions > 1 && <Li icon={Users}>{v.positions} شواغر</Li>}
            {salaryText(v.salaryMin, v.salaryMax) && <Li icon={Banknote}>{salaryText(v.salaryMin, v.salaryMax)}</Li>}
          </ul>
          {spec && <span className="mt-3 inline-block rounded-full bg-sky px-2.5 py-0.5 text-xs font-medium text-primary">{spec}</span>}
          <div className="mt-4 space-y-2 border-t border-line pt-4">
            {(normalizeWhatsapp(v.applyWhatsapp) || !v.applyEmail) && (
              <span className={`${btn.primary} pointer-events-none w-full bg-[#1F8F4E] ${normalizeWhatsapp(v.applyWhatsapp) ? "" : "opacity-40"}`}>
                <MessageCircle aria-hidden className="size-4" /> قدّم عبر واتساب
              </span>
            )}
            {v.applyEmail && (
              <span className={`${btn.secondary} pointer-events-none w-full`}>
                <Mail aria-hidden className="size-4" /> قدّم عبر البريد
              </span>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

function Section({ n, title, hint, children }: { n: number; title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="ies-card space-y-4 p-6">
      <legend className="sr-only">{title}</legend>
      <div className="flex items-start gap-3">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-heading text-sm font-bold text-white">{n}</span>
        <div>
          <h2 className="font-head text-lg font-bold text-heading">{title}</h2>
          {hint && <p className="mt-0.5 text-sm text-muted">{hint}</p>}
        </div>
      </div>
      {children}
    </fieldset>
  );
}

function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={`f-${id}`} className={labelClass}>
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-muted">{hint}</p>}
      {error && (
        <p className="mt-1 text-xs font-medium text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function Choice<T extends string>({ label, options, labels, value, onChange }: { label: string; options: readonly T[]; labels: Record<T, string>; value: T; onChange: (v: T) => void }) {
  return (
    <fieldset>
      <legend className={labelClass}>{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o} type="button" className={chip(value === o, "pill")} aria-pressed={value === o} onClick={() => onChange(o)}>
            {labels[o]}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Li({ icon: Icon, children }: { icon: typeof MapPin; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      <Icon aria-hidden className="size-4 shrink-0" strokeWidth={1.7} />
      <span>{children}</span>
    </li>
  );
}
