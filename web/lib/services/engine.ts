import { normalizeDigits } from "@/lib/forms/validate";
import { governorates } from "@/lib/data/request-fields";
import type {
  AttachmentCounts,
  Cond,
  Field,
  FormData,
  FormDefinition,
  FormErrors,
  ScalarField,
  Section,
  Step,
} from "./form-types";
import { tenderTemplates, tenderTemplateFields, workGroups } from "./tender-templates";
import { sanitizeTenderSpec, validateTenderSpec } from "@/lib/contracts/spec";

/* ───────────── الشروط ───────────── */

export function evalCond(cond: Cond | undefined, data: FormData): boolean {
  if (!cond) return true;
  if ("all" in cond) return cond.all.every((c) => evalCond(c, data));
  if ("any" in cond) return cond.any.some((c) => evalCond(c, data));
  if ("not" in cond) return !evalCond(cond.not, data);
  const value = data[cond.field];
  if ("exists" in cond) return (value !== undefined && value !== null && value !== "") === cond.exists;
  if ("equals" in cond) return value === cond.equals;
  if ("in" in cond) return typeof value === "string" && cond.in.includes(value);
  if ("includes" in cond) return Array.isArray(value) && value.includes(cond.includes);
  if ("includesAny" in cond) return Array.isArray(value) && cond.includesAny.some((v) => value.includes(v));
  return true;
}

export const visibleSteps = (def: FormDefinition, data: FormData) => def.steps.filter((s) => evalCond(s.showIf, data));

const visibleSections = (step: Step, data: FormData) => step.sections.filter((s) => evalCond(s.showIf, data));

export function visibleFields(step: Step, data: FormData): Field[] {
  return visibleSections(step, data).flatMap((s: Section) => s.fields.filter((f) => evalCond(f.showIf, data)));
}

export function isRequired(field: Field, data: FormData) {
  return !!field.required || (!!field.requiredIf && evalCond(field.requiredIf, data));
}

/* ───────────── التطبيع ───────────── */

function normalizeScalar(field: ScalarField, raw: unknown): unknown {
  switch (field.type) {
    case "number": {
      if (raw === "" || raw === null || raw === undefined) return undefined;
      const n = Number(normalizeDigits(String(raw)).replace(/[,،٬\s]/g, ""));
      return Number.isFinite(n) ? n : String(raw);
    }
    case "multiselect": {
      if (!Array.isArray(raw)) return [];
      const allowed = new Set(field.options.map((o) => o.value));
      return [...new Set(raw.filter((v): v is string => typeof v === "string" && allowed.has(v)))];
    }
    case "boolean":
      return raw === true || raw === "true" ? true : raw === false || raw === "false" ? false : undefined;
    default:
      return typeof raw === "string" ? raw.trim() : raw === undefined || raw === null ? undefined : String(raw);
  }
}

/** يحذف الحقول المخفية وغير المعروفة ويطبّع القيم — يُستدعى على الخادم قبل أي حفظ */
export function sanitize(def: FormDefinition, input: FormData): FormData {
  const out: FormData = {};
  // تكرار حتى الثبات لأن ظهور حقل قد يعتمد على حقل آخر
  for (let pass = 0; pass < 3; pass++) {
    for (const step of def.steps) {
      if (!evalCond(step.showIf, { ...input, ...out })) continue;
      for (const section of step.sections) {
        if (!evalCond(section.showIf, { ...input, ...out })) continue;
        for (const field of section.fields) {
          if (!evalCond(field.showIf, { ...input, ...out })) {
            delete out[field.key];
            continue;
          }
          const raw = input[field.key];
          if (field.type === "attachment" || field.type === "takeoff-coverage") continue;
          if (field.type === "consent") {
            out[field.key] = raw === true;
          } else if (field.type === "repeat") {
            const rows = Array.isArray(raw) ? raw.slice(0, field.maxItems) : [];
            out[field.key] = rows.map((row) => {
              const r = (row ?? {}) as FormData;
              return Object.fromEntries(field.fields.map((f) => [f.key, normalizeScalar(f, r[f.key])]));
            });
          } else if (field.type === "tender-items") {
            out[field.key] = sanitizeTenderItems(raw, field.maxItems);
          } else if (field.type === "contract-spec") {
            out[field.key] = raw === undefined || raw === null ? undefined : sanitizeTenderSpec(raw);
          } else {
            out[field.key] = normalizeScalar(field, raw);
          }
        }
      }
    }
  }
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out;
}

function sanitizeTenderItems(raw: unknown, max: number) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, max).map((row) => {
    const r = (row ?? {}) as FormData;
    const template = tenderTemplates.find((t) => t.key === r.template) ?? tenderTemplates[0];
    const attrsIn = (r.attributes ?? {}) as FormData;
    const attributes = Object.fromEntries(
      template.fields.map((f) => [f.key, normalizeScalar(f, attrsIn[f.key])]).filter(([, v]) => v !== undefined),
    );
    const base = Object.fromEntries(tenderTemplateFields.base.map((f) => [f.key, normalizeScalar(f, r[f.key])]));
    return {
      ...base,
      workGroup: workGroups.some((w) => w.value === r.workGroup) ? r.workGroup : undefined,
      template: template.key,
      attributes,
    };
  });
}

/* ───────────── التحقق ───────────── */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function validateScalar(field: ScalarField, value: unknown, required: boolean): string | undefined {
  const empty =
    value === undefined ||
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0);
  if (empty) {
    if (!required) return;
    if (field.type === "multiselect") return "اختر خياراً واحداً على الأقل";
    if (field.type === "select" || field.type === "radio" || field.type === "boolean" || field.type === "governorate")
      return "يرجى الاختيار";
    return "هذا الحقل مطلوب";
  }
  switch (field.type) {
    case "text":
    case "textarea": {
      const s = String(value);
      const max = field.maxLength ?? (field.type === "text" ? 200 : 4000);
      if (s.length > max) return `الحد الأقصى ${max} حرف`;
      if (field.minLength && s.length < field.minLength) return `يرجى كتابة ${field.minLength} أحرف على الأقل`;
      return;
    }
    case "number": {
      if (typeof value !== "number" || !Number.isFinite(value)) return "أدخل رقماً صحيحاً";
      if (field.integer && !Number.isInteger(value)) return "أدخل عدداً صحيحاً بدون كسور";
      if (field.min !== undefined && value < field.min) return `أقل قيمة مسموحة ${field.min}`;
      if (field.max !== undefined && value > field.max) return `أعلى قيمة مسموحة ${field.max}`;
      return;
    }
    case "select":
    case "radio":
      return field.options.some((o) => o.value === value) ? undefined : "قيمة غير صالحة";
    case "governorate":
      return governorates.some((g) => g.value === value) ? undefined : "اختر محافظة صحيحة";
    case "multiselect":
      if (field.minItems && Array.isArray(value) && value.length < field.minItems) return `اختر ${field.minItems} على الأقل`;
      return;
    case "date": {
      if (typeof value !== "string" || !DATE_RE.test(value) || Number.isNaN(Date.parse(value))) return "تاريخ غير صالح";
      if (field.future && value < new Date().toISOString().slice(0, 10)) return "اختر تاريخاً من اليوم فصاعداً";
      return;
    }
    case "boolean":
      return typeof value === "boolean" ? undefined : "يرجى الاختيار";
  }
}

export function validateFields(fields: Field[], data: FormData, attachments: AttachmentCounts): FormErrors {
  const errors: FormErrors = {};
  for (const field of fields) {
    const required = isRequired(field, data);
    const value = data[field.key];
    if (field.type === "takeoff-coverage") continue;
    if (field.type === "attachment") {
      const n = attachments[field.key] ?? 0;
      if (required && n === 0) errors[field.key] = "يرجى إرفاق ملف واحد على الأقل";
      else if (field.maxFiles && n > field.maxFiles) errors[field.key] = `الحد الأقصى ${field.maxFiles} ملفات`;
      continue;
    }
    if (field.type === "consent") {
      if (value !== true) errors[field.key] = "يجب الموافقة للمتابعة";
      continue;
    }
    if (field.type === "repeat") {
      const rows = Array.isArray(value) ? (value as FormData[]) : [];
      const min = field.minItems ?? (required ? 1 : 0);
      if (rows.length < min) errors[field.key] = `أضف ${min} ${field.itemLabel} على الأقل`;
      rows.forEach((row, i) => {
        for (const sub of field.fields) {
          const e = validateScalar(sub, row?.[sub.key], isRequired(sub, row ?? {}));
          if (e) errors[`${field.key}.${i}.${sub.key}`] = e;
        }
      });
      continue;
    }
    if (field.type === "contract-spec") {
      const issues = value ? validateTenderSpec(value) : [{ path: "type", message: "اختر نوع العقد" }];
      if (issues.length) errors[field.key] = `باقي ${issues.length} نقطة في مواصفات العمل: ${issues.slice(0, 3).map((i) => i.message).join("، ")}${issues.length > 3 ? "…" : ""}`;
      for (const i of issues) errors[`${field.key}.${i.path}`] = i.message;
      continue;
    }
    if (field.type === "tender-items") {
      const rows = Array.isArray(value) ? (value as FormData[]) : [];
      const min = field.minItems ?? (required ? 1 : 0);
      if (rows.length < min) errors[field.key] = `أضف ${min} بند على الأقل`;
      rows.forEach((row, i) => {
        if (!row.workGroup) errors[`${field.key}.${i}.workGroup`] = "اختر مجموعة الأعمال";
        for (const sub of tenderTemplateFields.base) {
          const e = validateScalar(sub, row[sub.key], isRequired(sub, row));
          if (e) errors[`${field.key}.${i}.${sub.key}`] = e;
        }
        const template = tenderTemplates.find((t) => t.key === row.template);
        const attrs = (row.attributes ?? {}) as FormData;
        for (const sub of template?.fields ?? []) {
          const e = validateScalar(sub, attrs[sub.key], isRequired(sub, attrs));
          if (e) errors[`${field.key}.${i}.attributes.${sub.key}`] = e;
        }
      });
      continue;
    }
    const e = validateScalar(field, value, required);
    if (e) errors[field.key] = e;
  }
  return errors;
}

export function validateStep(def: FormDefinition, stepKey: string, data: FormData, attachments: AttachmentCounts) {
  const step = def.steps.find((s) => s.key === stepKey);
  if (!step || step.legacy || !evalCond(step.showIf, data)) return {};
  return validateFields(visibleFields(step, data), data, attachments);
}

export function validateAll(def: FormDefinition, data: FormData, attachments: AttachmentCounts) {
  const errors: FormErrors = {};
  let firstStep: string | null = null;
  for (const step of visibleSteps(def, data).filter((s) => !s.legacy)) {
    const e = validateFields(visibleFields(step, data), data, attachments);
    if (Object.keys(e).length && !firstStep) firstStep = step.key;
    Object.assign(errors, e);
  }
  return { errors, firstStep };
}

/** كل خانات المرفقات المعرفة في النموذج */
export function attachmentFields(def: FormDefinition) {
  return def.steps.flatMap((s) => s.sections.flatMap((sec) => sec.fields)).filter((f) => f.type === "attachment");
}

/** تسمية قيمة اختيار لعرضها */
export function optionLabel(field: Field, value: unknown): string {
  if (value === undefined || value === null || value === "") return "—";
  if (field.type === "select" || field.type === "radio" || field.type === "multiselect") {
    const values = Array.isArray(value) ? value : [value];
    return values.map((v) => (field.options.find((o) => o.value === v) ?? ("legacyOptions" in field ? field.legacyOptions?.find((o) => o.value === v) : undefined))?.label ?? String(v)).join("، ") || "—";
  }
  if (field.type === "boolean") return value === true ? "نعم" : value === false ? "لا" : "—";
  if (field.type === "number") return `${Number(value).toLocaleString("ar-IQ")}${field.unit ? ` ${field.unit}` : ""}`;
  return String(value);
}
