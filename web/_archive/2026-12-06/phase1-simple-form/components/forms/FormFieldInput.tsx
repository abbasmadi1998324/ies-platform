import { Check, ChevronDown } from "lucide-react";
import type { FormField } from "@/lib/forms/types";

type Props = {
  field: FormField;
  error?: string;
};

const inputBase =
  "w-full rounded-sm border bg-white px-4 py-3 text-sm text-charcoal placeholder:text-gray/70 transition-colors focus:outline-none focus:ring-2 focus:ring-gold/30";

export default function FormFieldInput({ field, error }: Props) {
  const id = `field-${field.name}`;
  const hintId = field.hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  const border = error ? "border-danger focus:border-danger" : "border-charcoal/15 focus:border-gold";
  const isGroup = field.type === "radio" || field.type === "checkbox-group";

  const label = (
    <>
      {field.label}
      {!field.required && <span className="ms-1.5 text-xs font-normal text-muted">(اختياري)</span>}
    </>
  );

  return (
    <div className={field.width === "full" || isGroup ? "sm:col-span-2" : ""}>
      {isGroup ? (
        <fieldset aria-describedby={describedBy} aria-invalid={!!error}>
          <legend className="mb-2.5 text-sm font-medium text-charcoal">{label}</legend>
          <div className="flex flex-wrap gap-2.5">
            {field.options?.map((option) => (
              <label
                key={option.value}
                className="group relative flex cursor-pointer items-center gap-2.5 rounded-sm border border-charcoal/15 bg-white px-4 py-2.5 text-sm text-charcoal transition-colors hover:border-charcoal/40 has-checked:border-gold has-checked:bg-sand has-focus-visible:ring-2 has-focus-visible:ring-gold/30"
              >
                <input
                  type={field.type === "radio" ? "radio" : "checkbox"}
                  name={field.name}
                  value={option.value}
                  defaultChecked={field.defaultValue === option.value}
                  className="peer sr-only"
                />
                <span
                  aria-hidden
                  className={`flex size-4 items-center justify-center border border-charcoal/30 bg-white text-charcoal transition-colors peer-checked:border-gold peer-checked:bg-gold ${
                    field.type === "radio" ? "rounded-full" : "rounded-[2px]"
                  }`}
                >
                  <Check className="hidden size-3 group-has-checked:block" strokeWidth={3} />
                </span>
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <>
          <label htmlFor={id} className="mb-2 block text-sm font-medium text-charcoal">
            {label}
          </label>

          {field.type === "textarea" ? (
            <textarea
              id={id}
              name={field.name}
              rows={field.rows ?? 4}
              placeholder={field.placeholder}
              defaultValue={field.defaultValue}
              aria-invalid={!!error}
              aria-describedby={describedBy}
              className={`${inputBase} ${border} resize-y leading-7`}
            />
          ) : field.type === "select" ? (
            <div className="relative">
              <select
                id={id}
                name={field.name}
                defaultValue={field.defaultValue ?? ""}
                aria-invalid={!!error}
                aria-describedby={describedBy}
                className={`${inputBase} ${border} appearance-none pe-10`}
              >
                {!field.defaultValue && (
                  <option value="" disabled>
                    {field.placeholder ?? "اختر"}
                  </option>
                )}
                {field.options?.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden
                className="pointer-events-none absolute end-3.5 top-1/2 size-4 -translate-y-1/2 text-muted"
              />
            </div>
          ) : (
            <div className="relative">
              <input
                id={id}
                name={field.name}
                type={field.type === "number" ? "text" : field.type}
                inputMode={field.type === "number" ? "numeric" : field.type === "tel" ? "tel" : undefined}
                autoComplete={autoCompleteFor(field.name)}
                dir={field.type === "tel" || field.type === "email" ? "ltr" : undefined}
                placeholder={field.placeholder}
                defaultValue={field.defaultValue}
                aria-invalid={!!error}
                aria-describedby={describedBy}
                className={`${inputBase} ${border} ${
                  field.type === "tel" || field.type === "email" ? "text-right placeholder:text-right" : ""
                } ${field.suffix ? "pe-12" : ""}`}
              />
              {field.suffix && (
                <span className="pointer-events-none absolute end-4 top-1/2 -translate-y-1/2 text-sm text-muted">
                  {field.suffix}
                </span>
              )}
            </div>
          )}
        </>
      )}

      {field.hint && !error && (
        <p id={hintId} className="mt-1.5 text-xs text-muted">
          {field.hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="mt-1.5 text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function autoCompleteFor(name: string) {
  switch (name) {
    case "fullName":
      return "name";
    case "phone":
      return "tel";
    case "email":
      return "email";
    default:
      return "off";
  }
}
