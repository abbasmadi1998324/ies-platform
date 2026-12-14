"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowRight, KeyRound, LogIn, Loader2, MessageCircle, Smartphone } from "lucide-react";
import { loginAction, type LoginState } from "@/lib/actions/auth";
import { btn, inputClass, labelClass } from "@/components/ui/controls";

const RESEND_SECONDS = 60;

export default function LoginForm({ next, otp }: { next?: string; otp: boolean }) {
  const [state, action, pending] = useActionState(loginAction, { step: "phone" } as LoginState);
  // «تغيير الرقم» يخص الحالة الحالية فقط؛ أي رد جديد من الخادم يعيد الشاشة المناسبة
  const [editedState, setEditedState] = useState<LoginState | null>(null);
  const editing = editedState === state;
  const [seconds, setSeconds] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);
  const lastSent = useRef<string | null>(null);

  // عند كل إرسال ناجح جديد: إظهار شاشة الرمز وبدء العداد
  useEffect(() => {
    if (state.step === "code" && state.info && state.info !== lastSent.current) {
      lastSent.current = state.info + Date.now();
      setSeconds(RESEND_SECONDS);
      codeRef.current?.focus();
    }
  }, [state]);

  useEffect(() => {
    if (seconds <= 0) return;
    const t = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [seconds]);

  if (state.step === "staff" && !editing) {
    return (
      <div>
        <form action={action} className="space-y-5">
          <input type="hidden" name="intent" value="staff" />
          <input type="hidden" name="next" value={next ?? ""} />
          <p className="text-sm leading-7 text-muted">
            الرقم{" "}
            <bdi dir="ltr" className="font-semibold text-charcoal">
              {state.phone.replace(/^\+964/, "0")}
            </bdi>{" "}
            مرتبط بحساب من فريق المنصة. أدخل كلمة مرور الفريق للمتابعة.
          </p>
          <div>
            <label htmlFor="password" className={labelClass}>
              كلمة مرور الفريق
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              autoFocus
              dir="ltr"
              className={inputClass(!!state.error)}
              aria-invalid={!!state.error}
              aria-describedby={state.error ? "staff-error" : undefined}
            />
          </div>
          {state.error && <ErrorText id="staff-error">{state.error}</ErrorText>}
          <button type="submit" disabled={pending} className={`${btn.dark} w-full py-3`}>
            {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <KeyRound aria-hidden className="size-4" />}
            دخول
          </button>
        </form>
        <div className="mt-6 border-t border-line pt-5">
          <button type="button" onClick={() => setEditedState(state)} className={btn.ghost}>
            <ArrowRight aria-hidden className="size-4 ltr:rotate-180" />
            تغيير الرقم
          </button>
        </div>
      </div>
    );
  }

  if (state.step === "code" && !editing) {
    return (
      <div>
        <form action={action} className="space-y-5">
          <input type="hidden" name="intent" value="verify" />
          <input type="hidden" name="next" value={next ?? ""} />
          <p className="text-sm leading-7 text-muted">
            {state.info ?? "أرسلنا رمز التحقق."} أدخل الرمز المرسل إلى{" "}
            <bdi dir="ltr" className="font-semibold text-charcoal">
              {state.phone.replace(/^\+964/, "0")}
            </bdi>
          </p>

          {state.devCode && (
            <p className="border border-dashed border-ies-gold bg-ies-gold/10 p-3 text-xs leading-6 text-charcoal rounded-lg">
              بيئة التطوير فقط — لا يوجد مزوّد رسائل مفعّل. الرمز: <strong dir="ltr">{state.devCode}</strong>
            </p>
          )}

          <div>
            <label htmlFor="code" className={labelClass}>
              رمز التحقق
            </label>
            <input
              ref={codeRef}
              id="code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              dir="ltr"
              placeholder="••••••"
              className={`${inputClass(!!state.error)} text-center text-2xl tracking-[0.6em]`}
              aria-invalid={!!state.error}
              aria-describedby={state.error ? "code-error" : undefined}
            />
          </div>

          {state.error && <ErrorText id="code-error">{state.error}</ErrorText>}

          <button type="submit" disabled={pending} className={`${btn.dark} w-full py-3`}>
            {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
            تأكيد الدخول
          </button>
        </form>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5 text-sm">
          <button type="button" onClick={() => setEditedState(state)} className={btn.ghost}>
            <ArrowRight aria-hidden className="size-4 ltr:rotate-180" />
            تغيير الرقم
          </button>
          {seconds > 0 ? (
            <span className="text-xs text-muted">يمكنك طلب رمز جديد بعد {seconds} ثانية</span>
          ) : (
            <form action={action} className="flex gap-1">
              <input type="hidden" name="intent" value="send" />
              <input type="hidden" name="phone" value={state.phone} />
              <button name="channel" value="whatsapp" disabled={pending} className={btn.ghost}>
                <MessageCircle aria-hidden className="size-4" />
                إعادة عبر واتساب
              </button>
              <button name="channel" value="sms" disabled={pending} className={btn.ghost}>
                <Smartphone aria-hidden className="size-4" />
                عبر SMS
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const phoneError = state.step === "phone" ? state.error : undefined;
  const phoneDefault = state.step === "phone" ? state.phoneInput : state.phone.replace(/^\+964/, "0");

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="intent" value="send" />
      <input type="hidden" name="next" value={next ?? ""} />
      <div>
        <label htmlFor="phone" className={labelClass}>
          رقم الموبايل
        </label>
        <input
          id="phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          dir="ltr"
          placeholder="07XXXXXXXXX"
          defaultValue={phoneDefault}
          required
          className={`${inputClass(!!phoneError)} text-right text-base`}
          aria-invalid={!!phoneError}
          aria-describedby={phoneError ? "phone-error" : "phone-hint"}
        />
        <p id="phone-hint" className="mt-1.5 text-xs text-muted">
          {otp ? "سنرسل لك رمز تحقق من 6 أرقام. لا حاجة لإنشاء حساب أو كلمة مرور." : "لا حاجة لإنشاء حساب أو كلمة مرور — رقمك هو حسابك."}
        </p>
      </div>

      {phoneError && <ErrorText id="phone-error">{phoneError}</ErrorText>}

      {!otp ? (
        <button type="submit" disabled={pending} className={`${btn.primary} w-full py-3`}>
          {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <LogIn aria-hidden className="size-4 ltr:rotate-180" />}
          دخول
        </button>
      ) : (
      <div className="grid gap-3 sm:grid-cols-2">
        <button name="channel" value="whatsapp" disabled={pending} className={`${btn.primary} py-3`}>
          {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <MessageCircle aria-hidden className="size-4" />}
          الرمز عبر واتساب
        </button>
        <button name="channel" value="sms" disabled={pending} className={`${btn.outline} py-3`}>
          <Smartphone aria-hidden className="size-4" />
          الرمز برسالة SMS
        </button>
      </div>
      )}
    </form>
  );
}

function ErrorText({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <p id={id} role="alert" className="flex items-start gap-2 border-s-2 border-danger bg-danger-soft p-3 text-sm text-danger">
      <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
      {children}
    </p>
  );
}
