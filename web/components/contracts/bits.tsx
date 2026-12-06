"use client";

import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { inputClass } from "@/components/ui/controls";

/** زر اختيار نعم/لا — لا قيمة افتراضية */
export function YesNo({
  value,
  onChange,
  missing,
  yes = "نعم",
  no = "لا",
  label,
}: {
  value: boolean | null | undefined;
  onChange: (v: boolean) => void;
  missing?: boolean;
  yes?: string;
  no?: string;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={`inline-flex shrink-0 rounded-sm border ${missing ? "border-danger" : "border-charcoal/15"}`}>
      {[
        [true, yes],
        [false, no],
      ].map(([v, text]) => {
        const active = value === v;
        return (
          <button
            key={String(v)}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(v as boolean)}
            className={`min-w-14 px-3 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40 ${
              active ? (v ? "bg-charcoal text-white" : "bg-sand text-charcoal") : "bg-white text-muted hover:text-charcoal"
            } ${v ? "" : "border-s border-charcoal/15"}`}
          >
            {text as string}
          </button>
        );
      })}
    </div>
  );
}

/** مجموعة خيارات بأزرار */
export function Choice<T extends string>({
  value,
  options,
  onChange,
  missing,
  label,
}: {
  value: T | undefined;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  missing?: boolean;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const active = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={`flex items-center gap-2 rounded-sm border px-3.5 py-2 text-start text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40 ${
              active ? "border-charcoal bg-charcoal text-white" : missing ? "border-danger bg-white text-charcoal" : "border-charcoal/15 bg-white text-charcoal hover:border-charcoal/40"
            }`}
          >
            <span className={`flex size-4 shrink-0 items-center justify-center rounded-full border ${active ? "border-gold bg-gold" : "border-charcoal/30"}`}>
              {active && <Check className="size-3 text-charcoal" strokeWidth={3} />}
            </span>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Labeled({
  id,
  label,
  hint,
  optional,
  missing,
  children,
}: {
  id?: string;
  label: ReactNode;
  hint?: ReactNode;
  optional?: boolean;
  missing?: boolean;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-charcoal">
        {label}
        {optional && <span className="ms-1.5 text-xs font-normal text-muted">(اختياري)</span>}
        {missing && <span className="ms-1.5 text-xs font-medium text-danger">مطلوب</span>}
      </label>
      {children}
      {hint && <p className="mt-1 text-xs leading-6 text-muted">{hint}</p>}
    </div>
  );
}

export function TextInput({
  id,
  value,
  onChange,
  missing,
  placeholder,
  type = "text",
  inputMode,
  dir,
  disabled,
}: {
  id?: string;
  value: string | undefined;
  onChange: (v: string) => void;
  missing?: boolean;
  placeholder?: string;
  type?: string;
  inputMode?: "numeric" | "tel" | "text";
  dir?: "ltr" | "rtl";
  disabled?: boolean;
}) {
  return (
    <input
      id={id}
      type={type}
      dir={dir}
      inputMode={inputMode}
      value={value ?? ""}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className={inputClass(missing)}
      maxLength={500}
    />
  );
}

export function TextArea({
  id,
  value,
  onChange,
  missing,
  placeholder,
  disabled,
  rows = 2,
}: {
  id?: string;
  value: string | undefined;
  onChange: (v: string) => void;
  missing?: boolean;
  placeholder?: string;
  disabled?: boolean;
  rows?: number;
}) {
  return (
    <textarea
      id={id}
      rows={rows}
      value={value ?? ""}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className={`${inputClass(missing)} resize-y leading-7`}
      maxLength={3000}
    />
  );
}
