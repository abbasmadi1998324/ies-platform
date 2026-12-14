"use client";

import { Check, ChevronDown } from "lucide-react";
import type { ScalarField } from "@/lib/services/form-types";
import { governorates } from "@/lib/data/request-fields";
import { inputClass } from "@/components/ui/controls";

type Props = {
  field: ScalarField;
  value: unknown;
  onChange: (value: unknown) => void;
  error?: string;
  id: string;
  required: boolean;
  compact?: boolean;
};

export function FieldLabel({ field, required, htmlFor, as = "label" }: { field: ScalarField | { label: string }; required: boolean; htmlFor?: string; as?: "label" | "legend" }) {
  const Tag = as;
  return (
    <Tag htmlFor={as === "label" ? htmlFor : undefined} className="mb-1.5 block text-sm font-medium text-charcoal">
      {field.label}
      {!required && <span className="ms-1.5 text-xs font-normal text-muted">(اختياري)</span>}
    </Tag>
  );
}

export function FieldMessage({ id, error, hint }: { id: string; error?: string; hint?: string }) {
  if (error)
    return (
      <p id={`${id}-msg`} className="mt-1.5 text-xs font-medium text-danger">
        {error}
      </p>
    );
  if (hint)
    return (
      <p id={`${id}-msg`} className="mt-1.5 text-xs text-muted">
        {hint}
      </p>
    );
  return null;
}

export default function FieldControl({ field, value, onChange, error, id, required, compact }: Props) {
  const describedBy = error || field.hint ? `${id}-msg` : undefined;
  const common = { id, "aria-invalid": !!error, "aria-describedby": describedBy };

  if (field.type === "radio" || field.type === "multiselect" || field.type === "boolean") {
    const options =
      field.type === "boolean"
        ? [
            { value: "true", label: "نعم" },
            { value: "false", label: "لا" },
          ]
        : field.options;
    const multi = field.type === "multiselect";
    const selected: string[] = multi
      ? Array.isArray(value)
        ? (value as string[])
        : []
      : value === undefined || value === null
        ? []
        : [String(value)];
    const allSelected = multi && field.type === "multiselect" && options.every((o) => selected.includes(o.value));

    const toggle = (v: string) => {
      if (field.type === "boolean") onChange(v === "true");
      else if (!multi) onChange(v);
      else onChange(selected.includes(v) ? selected.filter((x) => x !== v) : [...selected, v]);
    };

    return (
      <fieldset aria-describedby={describedBy} aria-invalid={!!error}>
        <FieldLabel field={field} required={required} as="legend" />
        <div className="flex flex-wrap gap-2">
          {multi && field.type === "multiselect" && field.selectAllValue && (
            <Chip
              checked={allSelected}
              multi
              label="الكل (شامل)"
              onToggle={() => onChange(allSelected ? [] : options.map((o) => o.value))}
              strong
            />
          )}
          {options.map((o) => (
            <Chip key={o.value} checked={selected.includes(o.value)} multi={multi} label={o.label} onToggle={() => toggle(o.value)} />
          ))}
        </div>
        <FieldMessage id={id} error={error} hint={field.hint} />
      </fieldset>
    );
  }

  let control: React.ReactNode;
  const str = value === undefined || value === null ? "" : String(value);

  switch (field.type) {
    case "textarea":
      control = (
        <textarea
          {...common}
          rows={compact ? 2 : (field.rows ?? 3)}
          value={str}
          placeholder={field.placeholder}
          maxLength={field.maxLength ?? 4000}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputClass(!!error)} resize-y leading-7`}
        />
      );
      break;
    case "select":
    case "governorate": {
      const options = field.type === "governorate" ? governorates : field.options;
      control = (
        <div className="relative">
          <select {...common} value={str} onChange={(e) => onChange(e.target.value)} className={`${inputClass(!!error)} appearance-none pe-9`}>
            <option value="">{field.type === "select" ? (field.placeholder ?? "اختر") : "اختر المحافظة"}</option>
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
        </div>
      );
      break;
    }
    case "number":
      control = (
        <div className="relative">
          <input
            {...common}
            type="text"
            inputMode="decimal"
            value={str}
            placeholder={field.placeholder}
            onChange={(e) => onChange(e.target.value)}
            className={`${inputClass(!!error)} ${field.unit ? "pe-14" : ""}`}
          />
          {field.unit && (
            <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-xs text-muted">{field.unit}</span>
          )}
        </div>
      );
      break;
    case "date":
      control = (
        <input
          {...common}
          type="date"
          value={str}
          min={field.future ? new Date().toISOString().slice(0, 10) : undefined}
          onChange={(e) => onChange(e.target.value)}
          className={inputClass(!!error)}
        />
      );
      break;
    default:
      control = (
        <input
          {...common}
          type="text"
          value={str}
          placeholder={field.placeholder}
          maxLength={"maxLength" in field ? (field.maxLength ?? 200) : 200}
          onChange={(e) => onChange(e.target.value)}
          className={inputClass(!!error)}
        />
      );
  }

  return (
    <div>
      <FieldLabel field={field} required={required} htmlFor={id} />
      {control}
      <FieldMessage id={id} error={error} hint={field.hint} />
    </div>
  );
}

function Chip({ checked, multi, label, onToggle, strong }: { checked: boolean; multi: boolean; label: string; onToggle: () => void; strong?: boolean }) {
  return (
    <button
      type="button"
      role={multi ? "checkbox" : "radio"}
      aria-checked={checked}
      onClick={onToggle}
      className={`flex items-center gap-2 rounded-sm border px-3.5 py-2 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40 ${
        checked ? "border-secondary bg-accent-soft font-medium text-primary" : "border-line bg-white text-ink hover:border-secondary/50"
      } ${strong ? "font-semibold" : ""}`}
    >
      <span
        aria-hidden
        className={`flex size-4 items-center justify-center border transition-colors ${multi ? "rounded-[2px]" : "rounded-full"} ${
          checked ? "border-ies-gold bg-ies-gold" : "border-gray/50 bg-white"
        }`}
      >
        {checked && <Check className="size-3 text-charcoal" strokeWidth={3} />}
      </span>
      {label}
    </button>
  );
}
