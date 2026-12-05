"use client";

import { useState } from "react";
import { ChevronDown, Copy, Plus, Trash2 } from "lucide-react";
import type { FormErrors, ScalarField, TenderItemsField } from "@/lib/services/form-types";
import { isRequired } from "@/lib/services/engine";
import { tenderTemplateFields, tenderTemplates, templatesFor, workGroups } from "@/lib/services/tender-templates";
import FieldControl, { FieldMessage } from "./FieldControl";
import { btn } from "@/components/ui/controls";

type Item = Record<string, unknown> & { attributes?: Record<string, unknown> };

const groupField: ScalarField = { key: "workGroup", label: "مجموعة الأعمال", type: "select", options: workGroups, required: true, placeholder: "اختر المجموعة" };

export default function TenderItemsControl({
  field,
  value,
  onChange,
  errors,
}: {
  field: TenderItemsField;
  value: unknown;
  onChange: (v: Item[]) => void;
  errors: FormErrors;
}) {
  const items: Item[] = Array.isArray(value) ? (value as Item[]) : [];
  const [open, setOpen] = useState<number | null>(items.length ? null : 0);

  const set = (i: number, patch: Partial<Item>) => onChange(items.map((it, idx) => (idx === i ? { ...it, ...patch } : it)));
  const add = () => {
    onChange([...items, { template: "generic", attributes: {} }]);
    setOpen(items.length);
  };
  const hasError = (i: number) => Object.keys(errors).some((k) => k.startsWith(`${field.key}.${i}.`));

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <span className="text-sm font-medium text-charcoal">
          {field.label} <span className="text-xs text-muted">({items.length})</span>
        </span>
      </div>

      <div className="space-y-3">
        {items.map((item, i) => {
          const template = tenderTemplates.find((t) => t.key === item.template) ?? tenderTemplates[0];
          const options = templatesFor(item.workGroup as string | undefined);
          const isOpen = open === i;
          const attrs = item.attributes ?? {};
          const groupLabel = workGroups.find((g) => g.value === item.workGroup)?.label;
          return (
            <div key={i} className={`border bg-white ${hasError(i) ? "border-danger/50" : "border-charcoal/10"}`}>
              <div className="flex items-center gap-3 p-4">
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? null : i)}
                  className="flex flex-1 items-center gap-3 text-start"
                  aria-expanded={isOpen}
                >
                  <span className="flex size-8 shrink-0 items-center justify-center border border-gold text-xs font-semibold">{i + 1}</span>
                  <span className="flex-1">
                    <span className="block text-sm font-semibold text-charcoal">{(item.name as string) || "بند جديد"}</span>
                    <span className="mt-0.5 block text-xs text-muted">
                      {[groupLabel, template.key !== "generic" ? template.label : null, item.quantity ? `${item.quantity}` : null].filter(Boolean).join(" · ") || "اضغط لإدخال التفاصيل"}
                    </span>
                  </span>
                  <ChevronDown aria-hidden className={`size-4 text-muted transition-transform ${isOpen ? "rotate-180" : ""}`} />
                </button>
                <button
                  type="button"
                  onClick={() => onChange([...items.slice(0, i + 1), structuredClone(item), ...items.slice(i + 1)])}
                  className="p-1.5 text-muted hover:text-charcoal"
                  aria-label={`نسخ البند ${i + 1}`}
                >
                  <Copy aria-hidden className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onChange(items.filter((_, idx) => idx !== i))}
                  className="p-1.5 text-muted hover:text-danger"
                  aria-label={`حذف البند ${i + 1}`}
                >
                  <Trash2 aria-hidden className="size-4" />
                </button>
              </div>

              {isOpen && (
                <div className="space-y-5 border-t border-charcoal/10 p-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FieldControl
                      id={`ti-${i}-group`}
                      field={groupField}
                      value={item.workGroup}
                      onChange={(v) => {
                        const allowed = templatesFor(v as string).map((t) => t.key);
                        set(i, { workGroup: v, template: allowed.includes(item.template as string) ? item.template : "generic" });
                      }}
                      error={errors[`${field.key}.${i}.workGroup`]}
                      required
                    />
                    <FieldControl
                      id={`ti-${i}-template`}
                      field={{ key: "template", label: "قالب البند", type: "select", options: options.map((t) => ({ value: t.key, label: t.label })), required: true }}
                      value={item.template}
                      onChange={(v) => set(i, { template: v, attributes: {} })}
                      required
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    {tenderTemplateFields.base.map((sub) => (
                      <div key={sub.key} className={sub.width === "full" ? "sm:col-span-2" : ""}>
                        <FieldControl
                          id={`ti-${i}-${sub.key}`}
                          field={sub}
                          value={item[sub.key]}
                          onChange={(v) => set(i, { [sub.key]: v })}
                          error={errors[`${field.key}.${i}.${sub.key}`]}
                          required={isRequired(sub, item)}
                          compact
                        />
                      </div>
                    ))}
                  </div>

                  {template.fields.length > 0 && (
                    <div className="border-t border-dashed border-charcoal/15 pt-5">
                      <div className="mb-4 text-sm font-semibold text-charcoal">تفاصيل {template.label}</div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        {template.fields.map((sub) => (
                          <div key={sub.key} className={sub.width === "full" ? "sm:col-span-2" : ""}>
                            <FieldControl
                              id={`ti-${i}-a-${sub.key}`}
                              field={sub}
                              value={attrs[sub.key]}
                              onChange={(v) => set(i, { attributes: { ...attrs, [sub.key]: v } })}
                              error={errors[`${field.key}.${i}.attributes.${sub.key}`]}
                              required={isRequired(sub, attrs)}
                              compact
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {items.length < field.maxItems && (
        <button type="button" onClick={add} className={`${btn.outline} mt-3`}>
          <Plus aria-hidden className="size-4" /> إضافة بند
        </button>
      )}
      <FieldMessage id={`f-${field.key}`} error={errors[field.key]} />
    </div>
  );
}
