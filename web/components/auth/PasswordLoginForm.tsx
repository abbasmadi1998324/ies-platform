"use client";

import Link from "next/link";
import { useActionState } from "react";
import { KeyRound, Loader2, LogIn } from "lucide-react";
import { passwordLogin, type PasswordLoginState } from "@/lib/actions/account";
import { btn } from "@/components/ui/controls";
import { CodeInput, DevCodeNote, ErrorText, Field, PasswordInput, PhoneInput } from "./FormBits";

/**
 * الدخول برقم الهاتف وكلمة المرور.
 * حسابات النسخة السابقة (بلا كلمة مرور): تعيين كلمة المرور يتطلب رمز تحقق يصل إلى الرقم نفسه،
 * وبدون خدمة رسائل تتم الاستعادة عبر الإدارة.
 */
export default function PasswordLoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(passwordLogin, { step: "login" } as PasswordLoginState);

  if (state.step === "manual") {
    return (
      <div className="space-y-4">
        <p className="border border-info/25 bg-info-soft p-4 text-sm leading-7 text-info rounded-lg">
          الرقم{" "}
          <bdi dir="ltr" className="font-semibold">
            {state.phone?.replace(/^\+964/, "0")}
          </bdi>{" "}
          مرتبط بحساب من النسخة السابقة للمنصة بلا كلمة مرور. لحماية طلباتك لا يمكن تعيين كلمة مرور بمعرفة الرقم وحده، وخدمة رسائل التحقق غير مفعّلة حالياً.
        </p>
        <p className="text-sm leading-7 text-muted">
          لاستعادة حسابك تواصل مع إدارة المنصة من الرقم نفسه. بعد التأكد من هويتك تصدر لك الإدارة كلمة مرور مؤقتة تغيّرها عند أول دخول، وتبقى طلباتك السابقة كما هي.
        </p>
        <Link href="/login" className={`${btn.outline} w-full`}>
          العودة
        </Link>
      </div>
    );
  }

  if (state.step === "setup") {
    return (
      <form action={action} className="space-y-5">
        <input type="hidden" name="next" value={next ?? ""} />
        <p className="border border-info/25 bg-info-soft p-3 text-sm leading-7 text-info rounded-lg">
          حسابك برقم{" "}
          <bdi dir="ltr" className="font-semibold">
            {state.phone?.replace(/^\+964/, "0")}
          </bdi>{" "}
          من النسخة السابقة للمنصة (الدخول كان بالرقم فقط). أدخل رمز التحقق المرسل إلى الرقم، ثم عيّن كلمة مرور لحماية حسابك. طلباتك السابقة باقية كما هي.
        </p>
        {state.info && <p className="text-sm text-charcoal">{state.info}</p>}
        <DevCodeNote code={state.devCode} />
        <Field id="code" label="رمز التحقق">
          <CodeInput autoFocus />
        </Field>
        <Field id="password" label="كلمة المرور الجديدة" hint="8 أحرف على الأقل، ليست أرقاماً فقط.">
          <PasswordInput id="password" name="password" autoComplete="new-password" />
        </Field>
        <Field id="confirm" label="تأكيد كلمة المرور">
          <PasswordInput id="confirm" name="confirm" autoComplete="new-password" />
        </Field>
        {state.error && <ErrorText>{state.error}</ErrorText>}
        <button type="submit" name="intent" value="setup" disabled={pending} className={`${btn.dark} w-full py-3`}>
          {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <KeyRound aria-hidden className="size-4" />}
          حفظ كلمة المرور والدخول
        </button>
        <button type="submit" name="intent" value="resend" formNoValidate className={`${btn.ghost} w-full`}>
          إعادة إرسال الرمز
        </button>
      </form>
    );
  }

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="intent" value="login" />
      <input type="hidden" name="next" value={next ?? ""} />
      <Field id="phone" label="رقم الموبايل">
        <PhoneInput defaultValue={state.phoneInput} autoFocus />
      </Field>
      <Field id="password" label="كلمة المرور">
        <PasswordInput id="password" name="password" autoComplete="current-password" />
      </Field>
      {state.error && <ErrorText>{state.error}</ErrorText>}
      <button type="submit" disabled={pending} className={`${btn.primary} w-full py-3`}>
        {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <LogIn aria-hidden className="size-4 ltr:rotate-180" />}
        دخول
      </button>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5 text-sm">
        <Link href="/forgot-password" className="text-muted hover:text-charcoal">
          نسيت كلمة المرور؟
        </Link>
        <Link href={`/register${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-charcoal hover:text-gold-ink">
          إنشاء حساب جديد
        </Link>
      </div>
    </form>
  );
}
