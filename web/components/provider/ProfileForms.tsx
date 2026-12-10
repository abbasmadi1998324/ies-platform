"use client";

import { useActionState, type ReactNode } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { saveCompanyProfile, saveEngineerProfile, type FormState } from "@/lib/actions/provider";
import { btn, inputClass, labelClass } from "@/components/ui/controls";
import { ErrorText } from "@/components/auth/FormBits";
import { keepOnSubmit } from "./useKeepForm";

type Opt = { value: string; label: string };

function F({ id, label, error, hint, children, wide }: { id: string; label: ReactNode; error?: string; hint?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {children}
      {error ? <p className="mt-1.5 text-xs text-danger">{error}</p> : hint ? <p className="mt-1.5 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

function Input({ name, defaultValue, error, dir, inputMode, placeholder }: { name: string; defaultValue?: string | number | null; error?: string; dir?: "ltr"; inputMode?: "numeric"; placeholder?: string }) {
  return <input id={name} name={name} defaultValue={defaultValue ?? ""} dir={dir} inputMode={inputMode} placeholder={placeholder} className={`${inputClass(!!error)} ${dir ? "text-right" : ""}`} aria-invalid={!!error} />;
}

function Select({ name, options, defaultValue, error, empty }: { name: string; options: Opt[]; defaultValue?: string | null; error?: string; empty: string }) {
  return (
    <select id={name} name={name} defaultValue={defaultValue ?? ""} className={inputClass(!!error)}>
      <option value="">{empty}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

function Check({ name, label, defaultChecked }: { name: string; label: string; defaultChecked: boolean }) {
  return (
    <label className="flex items-center gap-2 text-sm text-charcoal">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="accent-gold" />
      {label}
    </label>
  );
}

function Footer({ state, pending, label }: { state: FormState; pending: boolean; label: string }) {
  return (
    <div className="space-y-3 sm:col-span-2">
      {state.errors?.form && <ErrorText>{state.errors.form}</ErrorText>}
      {state.errors && !state.errors.form && <ErrorText>راجع الحقول المظللة.</ErrorText>}
      {state.saved && (
        <p role="status" className="flex items-center gap-2 text-sm text-charcoal">
          <CheckCircle2 aria-hidden className="size-4 text-gold-ink" /> تم الحفظ
        </p>
      )}
      <button type="submit" disabled={pending} className={`${btn.dark} px-8 py-3`}>
        {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
        {label}
      </button>
    </div>
  );
}

export type EngineerInitial = {
  displayName: string;
  slug: string;
  title: string;
  specialtyId: string | null;
  subSpecialties: string[];
  governorate: string | null;
  city: string | null;
  remote: boolean;
  onsite: boolean;
  bio: string;
  degree: string | null;
  university: string | null;
  graduationYear: number | null;
  yearsExperience: number | null;
  certificates: string[];
  languages: string[];
  software: string[];
  pricingNote: string | null;
  availability: string | null;
  links: { label: string; url: string }[];
  acceptingRequests: boolean;
};

export function EngineerProfileForm({ initial, specialties, governorates }: { initial: EngineerInitial; specialties: Opt[]; governorates: Opt[] }) {
  const [state, action, pending] = useActionState(saveEngineerProfile, {} as FormState);
  const e = state.errors ?? {};
  const join = (a: string[]) => a.join("، ");
  return (
    <form onSubmit={keepOnSubmit(action)} className="grid gap-5 sm:grid-cols-2" noValidate>
      <F id="displayName" label="الاسم المهني" error={e.displayName} hint="يظهر في ملفك العام. مثال: م. أحمد علي">
        <Input name="displayName" defaultValue={initial.displayName} error={e.displayName} />
      </F>
      <F id="title" label="المسمى المهني" hint="مثال: مهندس معماري — تصميم سكني">
        <Input name="title" defaultValue={initial.title} />
      </F>
      <F id="specialtyId" label="التخصص الرئيسي" error={e.specialtyId}>
        <Select name="specialtyId" options={specialties} defaultValue={initial.specialtyId} empty="اختر التخصص" error={e.specialtyId} />
      </F>
      <F id="subSpecialties" label="تخصصات فرعية" hint="افصل بينها بفاصلة">
        <Input name="subSpecialties" defaultValue={join(initial.subSpecialties)} />
      </F>
      <F id="governorate" label="المحافظة" error={e.governorate}>
        <Select name="governorate" options={governorates} defaultValue={initial.governorate} empty="اختر المحافظة" error={e.governorate} />
      </F>
      <F id="city" label="المدينة أو القضاء">
        <Input name="city" defaultValue={initial.city} />
      </F>
      <fieldset className="sm:col-span-2">
        <legend className={labelClass}>طريقة العمل</legend>
        <div className="flex flex-wrap gap-6">
          <Check name="remote" label="عن بُعد" defaultChecked={initial.remote} />
          <Check name="onsite" label="ميداني (زيارة الموقع)" defaultChecked={initial.onsite} />
        </div>
      </fieldset>
      <F id="bio" label="نبذة مهنية" wide hint="خبرتك ونوع المشاريع التي تعمل عليها. لا تضع أرقام هاتف أو روابط تواصل خارج المنصة.">
        <textarea id="bio" name="bio" rows={6} defaultValue={initial.bio} className={inputClass()} />
      </F>
      <F id="degree" label="الشهادة">
        <Input name="degree" defaultValue={initial.degree} placeholder="بكالوريوس هندسة معمارية" />
      </F>
      <F id="university" label="الجامعة">
        <Input name="university" defaultValue={initial.university} />
      </F>
      <F id="graduationYear" label="سنة التخرج" error={e.graduationYear}>
        <Input name="graduationYear" defaultValue={initial.graduationYear} inputMode="numeric" dir="ltr" error={e.graduationYear} />
      </F>
      <F id="yearsExperience" label="سنوات الخبرة" error={e.yearsExperience}>
        <Input name="yearsExperience" defaultValue={initial.yearsExperience} inputMode="numeric" dir="ltr" error={e.yearsExperience} />
      </F>
      <F id="software" label="البرامج" hint="مثال: AutoCAD، Revit، ETABS">
        <Input name="software" defaultValue={join(initial.software)} />
      </F>
      <F id="certificates" label="شهادات مهنية ودورات">
        <Input name="certificates" defaultValue={join(initial.certificates)} />
      </F>
      <F id="languages" label="اللغات">
        <Input name="languages" defaultValue={join(initial.languages)} />
      </F>
      <F id="availability" label="التوفر" hint="مثال: متاح لمشروعين جديدين شهرياً">
        <Input name="availability" defaultValue={initial.availability} />
      </F>
      <F id="pricingNote" label="ملاحظة عن التسعير" wide hint="اختياري. الأسعار النهائية تُحدد في عرض كل طلب.">
        <Input name="pricingNote" defaultValue={initial.pricingNote} />
      </F>
      <fieldset className="sm:col-span-2">
        <legend className={labelClass}>روابط أعمال (اختياري)</legend>
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[1fr_2fr]">
              <input name={`linkLabel${i}`} defaultValue={initial.links[i]?.label ?? ""} placeholder="الوصف" aria-label={`وصف الرابط ${i + 1}`} className={inputClass()} />
              <input name={`linkUrl${i}`} defaultValue={initial.links[i]?.url ?? ""} placeholder="https://" dir="ltr" aria-label={`الرابط ${i + 1}`} className={`${inputClass(!!e[`linkUrl${i}`])} text-right`} />
              {e[`linkUrl${i}`] && <p className="text-xs text-danger sm:col-span-2">{e[`linkUrl${i}`]}</p>}
            </div>
          ))}
        </div>
      </fieldset>
      <F id="slug" label="رابط ملفك العام" error={e.slug} hint={`/engineers/${initial.slug}`}>
        <Input name="slug" defaultValue={initial.slug} dir="ltr" error={e.slug} />
      </F>
      <div className="flex items-end pb-3">
        <Check name="acceptingRequests" label="أستقبل طلبات جديدة" defaultChecked={initial.acceptingRequests} />
      </div>
      <Footer state={state} pending={pending} label="حفظ الملف" />
    </form>
  );
}

export type CompanyInitial = {
  name: string;
  slug: string;
  kind: string;
  description: string;
  foundedYear: number | null;
  governorate: string | null;
  city: string | null;
  address: string | null;
  specialtyIds: string[];
  staffCount: number | null;
  acceptingRequests: boolean;
} | null;

export function CompanyProfileForm({ initial, specialties, governorates, kinds }: { initial: CompanyInitial; specialties: Opt[]; governorates: Opt[]; kinds: Opt[] }) {
  const [state, action, pending] = useActionState(saveCompanyProfile, {} as FormState);
  const e = state.errors ?? {};
  return (
    <form onSubmit={keepOnSubmit(action)} className="grid gap-5 sm:grid-cols-2" noValidate>
      <F id="name" label="اسم الشركة أو المكتب" error={e.name}>
        <Input name="name" defaultValue={initial?.name} error={e.name} />
      </F>
      <F id="kind" label="النوع" error={e.kind}>
        <Select name="kind" options={kinds} defaultValue={initial?.kind ?? "office"} empty="اختر النوع" error={e.kind} />
      </F>
      <F id="governorate" label="المحافظة" error={e.governorate}>
        <Select name="governorate" options={governorates} defaultValue={initial?.governorate} empty="اختر المحافظة" error={e.governorate} />
      </F>
      <F id="city" label="المدينة">
        <Input name="city" defaultValue={initial?.city} />
      </F>
      <F id="address" label="العنوان" wide hint="لا يُعرض في الصفحة العامة.">
        <Input name="address" defaultValue={initial?.address} />
      </F>
      <F id="description" label="تعريف بالشركة" wide hint="الأعمال والخبرات ونوع المشاريع. لا تضع أرقام تواصل خارج المنصة.">
        <textarea id="description" name="description" rows={6} defaultValue={initial?.description ?? ""} className={inputClass()} />
      </F>
      <fieldset className="sm:col-span-2">
        <legend className={labelClass}>التخصصات</legend>
        {e.specialtyIds && <p className="mb-2 text-xs text-danger">{e.specialtyIds}</p>}
        <div className="grid gap-2 sm:grid-cols-3">
          {specialties.map((s) => (
            <label key={s.value} className="flex items-center gap-2 text-sm text-charcoal">
              <input type="checkbox" name="specialtyIds" value={s.value} defaultChecked={initial?.specialtyIds.includes(s.value)} className="accent-gold" />
              {s.label}
            </label>
          ))}
        </div>
      </fieldset>
      <F id="foundedYear" label="سنة التأسيس" error={e.foundedYear}>
        <Input name="foundedYear" defaultValue={initial?.foundedYear} inputMode="numeric" dir="ltr" error={e.foundedYear} />
      </F>
      <F id="staffCount" label="عدد الكادر" error={e.staffCount}>
        <Input name="staffCount" defaultValue={initial?.staffCount} inputMode="numeric" dir="ltr" error={e.staffCount} />
      </F>
      <F id="slug" label="رابط الصفحة العامة" error={e.slug} hint={initial ? `/companies/${initial.slug}` : "يُنشأ تلقائياً إن تركته فارغاً"}>
        <Input name="slug" defaultValue={initial?.slug} dir="ltr" error={e.slug} />
      </F>
      {initial && (
        <div className="flex items-end pb-3">
          <Check name="acceptingRequests" label="نستقبل طلبات جديدة" defaultChecked={initial.acceptingRequests} />
        </div>
      )}
      <Footer state={state} pending={pending} label={initial ? "حفظ الملف" : "إنشاء ملف الشركة"} />
    </form>
  );
}
