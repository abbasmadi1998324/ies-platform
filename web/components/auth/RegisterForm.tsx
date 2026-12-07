"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Building2, ChevronDown, HardHat, Loader2, UserRound } from "lucide-react";
import { register, type RegisterState } from "@/lib/actions/account";
import { governorates } from "@/lib/data/request-fields";
import { btn, inputClass } from "@/components/ui/controls";
import { ErrorText, Field, PasswordInput, PhoneInput } from "./FormBits";

const TYPES = [
  { value: "customer", label: "عميل", desc: "أطلب خدمات هندسية لمشروعي", Icon: UserRound },
  { value: "engineer", label: "مهندس مستقل", desc: "أقدم خدماتي الهندسية", Icon: HardHat },
  { value: "company", label: "مكتب أو شركة", desc: "مكتب هندسي، شركة تصميم أو مقاولات", Icon: Building2 },
] as const;

export default function RegisterForm({ next, initialType }: { next?: string; initialType?: string }) {
  const [state, action, pending] = useActionState(register, {} as RegisterState);
  const e = state.errors ?? {};
  const v = state.values ?? {};
  const type = v.accountType ?? initialType ?? "customer";

  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="next" value={next ?? ""} />
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-charcoal">نوع الحساب</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {TYPES.map(({ value, label, desc, Icon }) => (
            <label key={value} className="flex cursor-pointer flex-col gap-1 border border-charcoal/15 p-3 text-sm has-checked:border-gold has-checked:bg-gold/10">
              <span className="flex items-center gap-2 font-semibold text-charcoal">
                <input type="radio" name="accountType" value={value} defaultChecked={type === value} className="accent-gold" />
                <Icon aria-hidden className="size-4 text-gold" />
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
      <Field id="phone" label="رقم الموبايل" error={e.phone} hint="يُستخدم للدخول والتواصل بخصوص طلباتك. لا يظهر للعموم.">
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
      {e.form && <ErrorText>{e.form}</ErrorText>}
      <button type="submit" disabled={pending} className={`${btn.primary} w-full py-3`}>
        {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
        إنشاء الحساب
      </button>
      <p className="border-t border-charcoal/10 pt-5 text-center text-sm text-muted">
        لديك حساب؟{" "}
        <Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-charcoal hover:text-gold">
          سجّل الدخول
        </Link>
      </p>
    </form>
  );
}
