"use client";

import { Plus, Trash2 } from "lucide-react";
import type { FormErrors, RepeatField } from "@/lib/services/form-types";
import { isRequired } from "@/lib/services/engine";
import FieldControl, { FieldLabel, FieldMessage } from "./FieldControl";
import { btn } from "@/components/ui/controls";

type Row = Record<string, unknown>;

export default function RepeatControl({
  field,
  value,
  onChange,
  errors,
  required,
}: {
  field: RepeatField;
  value: unknown;
  onChange: (v: Row[]) => void;
  errors: FormErrors;
  required: boolean;
}) {
  const rows: Row[] = Array.isArray(value) ? (value as Row[]) : [];
  const update = (i: number, key: string, v: unknown) => onChange(rows.map((r, idx) => (idx === i ? { ...r, [key]: v } : r)));

  return (
    <div>
      <FieldLabel field={field} required={required} as="label" />
      <div className="space-y-3">
        {rows.map((row, i) => (
          <div key={i} className="border border-line bg-sand/50 p-4 rounded-lg">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-muted">
                {field.itemLabel} {i + 1}
              </span>
              <button
                type="button"
                onClick={() => onChange(rows.filter((_, idx) => idx !== i))}
                className="flex items-center gap-1 text-xs text-muted hover:text-danger"
                aria-label={`حذف ${field.itemLabel} ${i + 1}`}
              >
                <Trash2 aria-hidden className="size-3.5" /> حذف
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {field.fields.map((sub) => (
                <div key={sub.key} className={sub.type === "textarea" ? "sm:col-span-2 lg:col-span-4" : ""}>
                  <FieldControl
                    id={`f-${field.key}-${i}-${sub.key}`}
                    field={sub}
                    value={row[sub.key]}
                    onChange={(v) => update(i, sub.key, v)}
                    error={errors[`${field.key}.${i}.${sub.key}`]}
                    required={isRequired(sub, row)}
                    compact
                  />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      {rows.length < field.maxItems && (
        <button type="button" onClick={() => onChange([...rows, {}])} className={`${btn.outline} mt-3`}>
          <Plus aria-hidden className="size-4" />
          {field.addLabel}
        </button>
      )}
      <FieldMessage id={`f-${field.key}`} error={errors[field.key]} hint={field.hint} />
    </div>
  );
}
