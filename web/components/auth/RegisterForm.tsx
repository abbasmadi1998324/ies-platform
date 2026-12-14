"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Building2, ChevronDown, HardHat, Loader2, UserRound } from "lucide-react";
import { register, type RegisterState } from "@/lib/actions/account";
import { governorates } from "@/lib/data/request-fields";
import { btn, inputClass } from "@/components/ui/controls";
import { CodeInput, DevCodeNote, ErrorText, Field, PasswordInput, PhoneInput } from "./FormBits";
import { keepOnSubmit } from "@/components/provider/useKeepForm";

const TYPES = [
  { value: "customer", label: "عميل", desc: "أطلب خدمات هندسية لمشروعي", Icon: UserRound },
  { value: "engineer", label: "مهندس مستقل", desc: "أقدم خدماتي الهندسية", Icon: HardHat },
  { value: "company", label: "مكتب أو شركة", desc: "مكتب هندسي، شركة تصميم أو مقاولات", Icon: Building2 },
] as const;

/**
 * إنشاء حساب: الخطوة 1 البيانات ثم إرسال رمز تحقق للرقم، الخطوة 2 إدخال الرمز. القيم المدخلة تبقى بين الخطوتين.
 * otpReady=false: خدمة الرسائل غير مفعّلة — التسجيل متوقف (لا حسابات بأرقام غير موثّقة).
 */
export default function RegisterForm({ next, initialType, otpReady }: { next?: string; initialType?: string; otpReady: boolean }) {
  const [state, action, pending] = useActionState(register, { step: "details" } as RegisterState);
  const codeStep = state.step === "code";
  const e = state.errors ?? {};
  const v = state.values ?? {};
  const type = v.accountType ?? initialType ?? "customer";

  return (
    <form onSubmit={keepOnSubmit(action)} className="space-y-5" noValidate>
      {!otpReady && <ErrorText>إنشاء الحسابات متوقف مؤقتاً لحين تفعيل خدمة رسائل التحقق من رقم الهاتف. يمكنك تصفح الخدمات والمهندسين الآن.</ErrorText>}
      <input type="hidden" name="next" value={next ?? ""} />
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-charcoal">نوع الحساب</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {TYPES.map(({ value, label, desc, Icon }) => (
            <label key={value} className="relative flex cursor-pointer flex-col gap-1.5 rounded-lg border border-line bg-white p-3.5 text-sm transition-colors hover:border-khaki has-checked:border-olive has-checked:bg-gold-soft has-checked:ring-2 has-checked:ring-olive/15">
              <span className="flex items-center gap-2 font-semibold text-charcoal">
                <input type="radio" name="accountType" value={value} defaultChecked={type === value} className="accent-gold" />
                <Icon aria-hidden className="size-4 text-gold-ink" />
                {label}
              </span>
              <span className="text-xs leading-5 text-muted">{desc}</span>
            </label>
          ))}
        </div>
        {e.accountType && <p className="mt-1.5 text-xs text-danger">{e.accountType}</p>}
      </fieldset>
      <Field id="fullName" label="الاسم الكامل" error={e.fullName}>
        <input id="fullName" name="fullName" autoComplete="name" defaultValue={v.fullName} required className={inputClass(!!e.fullName)} aria-invalid={!!e.fullName} />
      </Field>
      <Field id="phone" label="رقم الموبايل" error={e.phone} hint="يصلك عليه رمز تحقق لإثبات أنه رقمك. يُستخدم للدخول ولا يظهر للعموم.">
        <PhoneInput error={e.phone} defaultValue={v.phone} />
      </Field>
      <Field id="governorate" label="المحافظة" error={e.governorate}>
        <div className="relative">
          <select id="governorate" name="governorate" defaultValue={v.governorate ?? ""} className={`${inputClass(!!e.governorate)} appearance-none pe-10`}>
            <option value="" disabled>
              اختر المحافظة
            </option>
            {governorates.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
        </div>
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="password" label="كلمة المرور" error={e.password} hint="8 أحرف على الأقل، ليست أرقاماً فقط.">
          <PasswordInput id="password" name="password" autoComplete="new-password" error={e.password} />
        </Field>
        <Field id="confirm" label="تأكيد كلمة المرور" error={e.confirm}>
          <PasswordInput id="confirm" name="confirm" autoComplete="new-password" error={e.confirm} />
        </Field>
      </div>
      <div>
        <label className="flex items-start gap-2 text-sm leading-6 text-charcoal">
          <input type="checkbox" name="acceptTerms" className="mt-1 accent-gold" />
          <span>
            أوافق على{" "}
            <Link href="/terms" target="_blank" className="underline">
              شروط الاستخدام
            </Link>{" "}
            و
            <Link href="/privacy" target="_blank" className="underline">
              سياسة الخصوصية
            </Link>
            .
          </span>
        </label>
        {e.acceptTerms && <p className="mt-1.5 text-xs text-danger">{e.acceptTerms}</p>}
      </div>
      {codeStep && (
        <div className="space-y-3 rounded-lg border border-khaki bg-gold-soft p-4">
          {state.info && <p className="text-sm text-charcoal">{state.info}</p>}
          <DevCodeNote code={state.devCode} />
          <Field id="code" label="رمز التحقق" error={e.code} hint="صالح 10 دقائق. إن غيّرت الرقم يُرسل رمز جديد.">
            <CodeInput error={e.code} autoFocus />
          </Field>
        </div>
      )}
      {e.form && <ErrorText>{e.form}</ErrorText>}
      <button type="submit" name="intent" value={codeStep ? "verify" : "send"} disabled={pending || !otpReady} className={`${btn.primary} w-full py-3`}>
        {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
        {codeStep ? "تأكيد الرمز وإنشاء الحساب" : "متابعة: إرسال رمز التحقق"}
      </button>
      {codeStep && (
        <button type="submit" name="intent" value="resend" disabled={pending} className={`${btn.ghost} w-full`}>
          إعادة إرسال الرمز
        </button>
      )}
      <p className="border-t border-line pt-5 text-center text-sm text-muted">
        لديك حساب؟{" "}
        <Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-charcoal hover:text-gold-ink">
          سجّل الدخول
        </Link>
      </p>
    </form>
  );
}
