"use client";

import { useState, type ReactNode } from "react";
import { AlertCircle, Eye, EyeOff } from "lucide-react";
import { inputClass, labelClass } from "@/components/ui/controls";

export function ErrorText({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="flex items-start gap-2 border-s-2 border-danger bg-danger-soft p-3 text-sm text-danger">
      <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
      {children}
    </p>
  );
}

export function Field({ id, label, error, hint, children }: { id: string; label: ReactNode; error?: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function PhoneInput({ error, defaultValue, autoFocus }: { error?: string; defaultValue?: string; autoFocus?: boolean }) {
  return (
    <input
      id="phone"
      name="phone"
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      dir="ltr"
      placeholder="07XXXXXXXXX"
      defaultValue={defaultValue}
      autoFocus={autoFocus}
      required
      className={`${inputClass(!!error)} text-right text-base`}
      aria-invalid={!!error}
      aria-describedby={error ? "phone-error" : undefined}
    />
  );
}

/** حقل كلمة مرور مع زر إظهار/إخفاء */
export function PasswordInput({ id, name, error, autoComplete, autoFocus }: { id: string; name: string; error?: string; autoComplete: "current-password" | "new-password"; autoFocus?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        dir="ltr"
        required
        className={`${inputClass(!!error)} pe-11 text-right`}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      <button
        type="button"
        onClick={() => setShow(!show)}
        className="absolute end-2 top-1/2 -translate-y-1/2 p-1.5 text-muted hover:text-charcoal"
        aria-label={show ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
        aria-pressed={show}
      >
        {show ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
      </button>
    </div>
  );
}

/** يظهر فقط في بيئة التطوير حين لا يوجد مزوّد رسائل (المزوّد console ممنوع في الإنتاج على الخادم) */
export function DevCodeNote({ code }: { code?: string }) {
  if (!code) return null;
  return (
    <p className="border border-dashed border-ies-gold bg-ies-gold/10 p-3 text-xs leading-6 text-charcoal rounded-lg" data-testid="dev-otp">
      بيئة التطوير فقط — لا يوجد مزوّد رسائل مفعّل. الرمز: <strong dir="ltr">{code}</strong>
    </p>
  );
}

export function CodeInput({ error, autoFocus }: { error?: string; autoFocus?: boolean }) {
  return (
    <input
      id="code"
      name="code"
      inputMode="numeric"
      autoComplete="one-time-code"
      dir="ltr"
      maxLength={6}
      placeholder="••••••"
      autoFocus={autoFocus}
      className={`${inputClass(!!error)} text-center text-lg tracking-[0.5em]`}
      aria-invalid={!!error}
    />
  );
}
