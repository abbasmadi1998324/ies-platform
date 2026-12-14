"use client";

import Link from "next/link";
import { useActionState } from "react";
import { CheckCircle2, Loader2, MessageCircle, Smartphone } from "lucide-react";
import { changePasswordAction, forgotPassword, verifyMyPhone, type ChangePasswordState, type ForgotState, type VerifyPhoneState } from "@/lib/actions/account";
import { btn, inputClass } from "@/components/ui/controls";
import { CodeInput, DevCodeNote, ErrorText, Field, PasswordInput, PhoneInput } from "./FormBits";

export function ChangePasswordForm({ askCurrent, currentLabel, next }: { askCurrent: boolean; currentLabel: string; next?: string }) {
  const [state, action, pending] = useActionState(changePasswordAction, {} as ChangePasswordState);
  const e = state.errors ?? {};
  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="next" value={next ?? ""} />
      {askCurrent && (
        <Field id="current" label={currentLabel} error={e.current}>
          <PasswordInput id="current" name="current" autoComplete="current-password" error={e.current} />
        </Field>
      )}
      <Field id="password" label="كلمة المرور الجديدة" error={e.password} hint="8 أحرف على الأقل، ليست أرقاماً فقط.">
        <PasswordInput id="password" name="password" autoComplete="new-password" error={e.password} />
      </Field>
      <Field id="confirm" label="تأكيد كلمة المرور" error={e.confirm}>
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" error={e.confirm} />
      </Field>
      {e.form && <ErrorText>{e.form}</ErrorText>}
      {state.saved && (
        <p role="status" className="flex items-center gap-2 text-sm text-charcoal">
          <CheckCircle2 aria-hidden className="size-4 text-gold-ink" /> تم تغيير كلمة المرور، وأُنهيت جلساتك على الأجهزة الأخرى.
        </p>
      )}
      <button type="submit" disabled={pending} className={`${btn.dark} w-full py-3`}>
        {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
        حفظ كلمة المرور
      </button>
    </form>
  );
}

export function ForgotPasswordForm({ otpAvailable }: { otpAvailable: boolean }) {
  const [state, action, pending] = useActionState(forgotPassword, { step: otpAvailable ? "phone" : "manual" } as ForgotState);

  if (state.step === "manual") {
    return (
      <div className="space-y-4 text-sm leading-7 text-charcoal">
        <p>استعادة كلمة المرور برمز تحقق عبر واتساب أو SMS غير مفعّلة حالياً (تحتاج مزوّد رسائل).</p>
        <p>
          لاستعادة حسابك: تواصل مع إدارة المنصة من رقم هاتفك المسجّل، وبعد التأكد من هويتك تُصدر لك كلمة مرور مؤقتة تغيّرها عند أول دخول.
        </p>
        <Link href="/login" className={`${btn.outline} w-full`}>
          العودة إلى الدخول
        </Link>
      </div>
    );
  }

  if (state.step === "code") {
    return (
      <form action={action} className="space-y-5" noValidate>
        <input type="hidden" name="intent" value="reset" />
        <p className="text-sm leading-7 text-muted">{state.info}</p>
        {state.devCode && (
          <p className="border border-dashed border-ies-gold bg-ies-gold/10 p-3 text-xs leading-6 text-charcoal rounded-lg">
            بيئة التطوير فقط — لا يوجد مزوّد رسائل مفعّل. الرمز: <strong dir="ltr">{state.devCode}</strong>
          </p>
        )}
        <Field id="code" label="رمز التحقق">
          <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} dir="ltr" className={`${inputClass()} text-center text-xl tracking-[0.5em]`} />
        </Field>
        <Field id="password" label="كلمة المرور الجديدة" hint="8 أحرف على الأقل، ليست أرقاماً فقط.">
          <PasswordInput id="password" name="password" autoComplete="new-password" />
        </Field>
        <Field id="confirm" label="تأكيد كلمة المرور">
          <PasswordInput id="confirm" name="confirm" autoComplete="new-password" />
        </Field>
        {state.error && <ErrorText>{state.error}</ErrorText>}
        <button type="submit" disabled={pending} className={`${btn.dark} w-full py-3`}>
          {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
          تعيين كلمة المرور والدخول
        </button>
      </form>
    );
  }

  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="intent" value="send" />
      <Field id="phone" label="رقم الموبايل المسجّل">
        <PhoneInput autoFocus />
      </Field>
      {state.error && <ErrorText>{state.error}</ErrorText>}
      <div className="grid gap-3 sm:grid-cols-2">
        <button name="channel" value="whatsapp" disabled={pending} className={`${btn.primary} py-3`}>
          {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <MessageCircle aria-hidden className="size-4" />}
          الرمز عبر واتساب
        </button>
        <button name="channel" value="sms" disabled={pending} className={`${btn.outline} py-3`}>
          <Smartphone aria-hidden className="size-4" />
          برسالة SMS
        </button>
      </div>
    </form>
  );
}

export function VerifyPhoneForm({ phone, next, otpReady }: { phone: string; next?: string; otpReady: boolean }) {
  const [state, action, pending] = useActionState(verifyMyPhone, { step: "send" } as VerifyPhoneState);
  if (state.done) return <p role="status" className="border border-ok/30 bg-ok-soft p-4 text-sm text-ok rounded-lg">تم توثيق رقم هاتفك.</p>;
  if (!otpReady) return <ErrorText>خدمة رسائل التحقق غير مفعّلة حالياً. توثيق الرقم متاح بعد تفعيلها.</ErrorText>;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <p className="text-sm leading-7 text-muted">
        سنرسل رمز تحقق إلى <bdi dir="ltr" className="font-semibold text-charcoal">{phone.replace(/^\+964/, "0")}</bdi>. توثيق الرقم شرط لإرسال ملف مقدم الخدمة للمراجعة ولنشر الطلبات.
      </p>
      {state.info && <p className="text-sm text-charcoal">{state.info}</p>}
      <DevCodeNote code={state.devCode} />
      {state.step === "code" && (
        <Field id="code" label="رمز التحقق">
          <CodeInput autoFocus />
        </Field>
      )}
      {state.error && <ErrorText>{state.error}</ErrorText>}
      {state.step === "code" ? (
        <>
          <button type="submit" name="intent" value="verify" disabled={pending} className={`${btn.primary} w-full py-3`}>
            {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
            تأكيد الرمز
          </button>
          <button type="submit" name="intent" value="send" disabled={pending} className={`${btn.ghost} w-full`}>
            إعادة إرسال الرمز
          </button>
        </>
      ) : (
        <button type="submit" name="intent" value="send" disabled={pending} className={`${btn.primary} w-full py-3`}>
          {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
          إرسال رمز التحقق
        </button>
      )}
    </form>
  );
}
