"use client";

import Image from "next/image";
import { Check } from "lucide-react";
import type { ChoiceField } from "@/lib/services/form-types";
import { reviewIcon } from "@/components/services/review-icons";
import { FieldMessage } from "./FieldControl";

/** اختيار واحد على شكل بطاقات: صورة توضيحية أو أيقونة + اسم + وصف قصير */
export default function CardChoice({
  id,
  field,
  value,
  onChange,
  error,
  required,
}: {
  id: string;
  field: ChoiceField;
  value: unknown;
  onChange: (v: string) => void;
  error?: string;
  required: boolean;
}) {
  const describedBy = error || field.hint ? `${id}-msg` : undefined;
  const withImages = field.options.some((o) => o.image);
  const cols = field.options.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3";
  return (
    <fieldset aria-describedby={describedBy} aria-invalid={!!error}>
      {withImages ? (
        <legend className="mb-3 block text-sm font-medium text-charcoal">
          {field.label}
          {!required && <span className="ms-1.5 text-xs font-normal text-muted">(اختياري)</span>}
        </legend>
      ) : (
        <legend className="sr-only">{field.label}</legend>
      )}
      <div id={id} role="radiogroup" aria-label={field.label} className={`grid grid-cols-2 gap-2.5 sm:gap-3 ${cols}`}>
        {field.options.map((o) => {
          const checked = value === o.value;
          const Icon = reviewIcon(o.icon);
          const tone = checked ? "border-secondary bg-accent-soft ring-1 ring-secondary" : error ? "border-danger/40 bg-white hover:border-secondary/50" : "border-line bg-white hover:border-secondary/50";
          const dot = (
            <span
              aria-hidden
              className={`flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors ${checked ? "border-ies-gold bg-ies-gold" : "border-gray/50 bg-white"}`}
            >
              {checked && <Check className="size-3 text-charcoal" strokeWidth={3} />}
            </span>
          );

          if (o.image) {
            return (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={checked}
                onClick={() => onChange(o.value)}
                className={`group relative flex h-full flex-col overflow-hidden border text-start transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/50 ${tone}`}
              >
                <span className="relative block aspect-[16/10] w-full overflow-hidden border-b border-line bg-sand">
                  <Image src={o.image} alt="" fill unoptimized sizes="(min-width: 1024px) 300px, 50vw" className="object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                  <span className="absolute end-2 top-2">{dot}</span>
                </span>
                <span className="flex flex-1 flex-col gap-1 p-3 sm:p-4">
                  <span className="text-[13px] font-bold leading-6 text-charcoal sm:text-sm">{o.label}</span>
                  {o.description && <span className="text-xs leading-6 text-muted">{o.description}</span>}
                </span>
              </button>
            );
          }

          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={checked}
              onClick={() => onChange(o.value)}
              className={`group relative flex h-full flex-col items-start gap-2 border p-3 text-start transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/50 sm:gap-3 sm:p-5 ${tone} rounded-lg`}
            >
              <span className="flex w-full items-start justify-between gap-3">
                {Icon && (
                  <span
                    className={`flex size-9 shrink-0 items-center justify-center transition-colors sm:size-11 ${checked ? "bg-gold text-white" : "bg-sand text-charcoal group-hover:bg-gold/30"}`}
                  >
                    <Icon aria-hidden className="size-5" strokeWidth={1.5} />
                  </span>
                )}
                {dot}
              </span>
              <span className="text-[13px] font-bold leading-6 text-charcoal sm:text-sm">{o.label}</span>
              {o.description && <span className="text-xs leading-6 text-muted">{o.description}</span>}
            </button>
          );
        })}
      </div>
      <FieldMessage id={id} error={error} hint={field.hint} />
    </fieldset>
  );
}
