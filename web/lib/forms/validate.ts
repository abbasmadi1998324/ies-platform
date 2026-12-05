import type { FormErrors, FormField, FormValues } from "./types";

const TEXT_MAX = 200;
const TEXTAREA_MAX = 2000;

/** تحويل الأرقام العربية (٠-٩) والفارسية (۰-۹) إلى أرقام لاتينية */
export function normalizeDigits(value: string) {
  return value
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/** رقم موبايل عراقي: 07XXXXXXXXX أو +9647XXXXXXXXX أو 009647XXXXXXXXX */
const IRAQI_MOBILE = /^(?:\+964|00964|0)7\d{9}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateFields(fields: FormField[], formData: FormData) {
  const values: FormValues = {};
  const errors: FormErrors = {};

  for (const field of fields) {
    const allowed = field.options?.map((o) => o.value);

    if (field.type === "checkbox-group") {
      const selected = formData
        .getAll(field.name)
        .map(String)
        .filter((v) => allowed?.includes(v));
      values[field.name] = selected;
      if (field.required && selected.length === 0) {
        errors[field.name] = "اختر خياراً واحداً على الأقل";
      }
      continue;
    }

    const raw = formData.get(field.name);
    let value = typeof raw === "string" ? raw.trim() : "";
    values[field.name] = value;

    if (!value) {
      if (field.required) {
        errors[field.name] =
          field.type === "select" || field.type === "radio" ? "يرجى اختيار أحد الخيارات" : "هذا الحقل مطلوب";
      }
      continue;
    }

    switch (field.type) {
      case "select":
      case "radio":
        if (!allowed?.includes(value)) errors[field.name] = "قيمة غير صالحة";
        break;

      case "number": {
        value = normalizeDigits(value).replace(/[,،٬]/g, "");
        values[field.name] = value;
        const n = Number(value);
        if (!Number.isFinite(n)) errors[field.name] = "أدخل رقماً صحيحاً";
        else if (field.min !== undefined && n < field.min) errors[field.name] = `أقل قيمة مسموحة هي ${field.min}`;
        else if (field.max !== undefined && n > field.max) errors[field.name] = `أعلى قيمة مسموحة هي ${field.max}`;
        break;
      }

      case "tel": {
        value = normalizeDigits(value).replace(/[\s\-()]/g, "");
        values[field.name] = value;
        if (!IRAQI_MOBILE.test(value)) errors[field.name] = "أدخل رقم موبايل عراقي صحيح، مثل 07801234567";
        break;
      }

      case "email":
        if (!EMAIL.test(value)) errors[field.name] = "أدخل بريداً إلكترونياً صحيحاً";
        break;

      case "textarea":
        if (value.length > TEXTAREA_MAX) errors[field.name] = `الحد الأقصى ${TEXTAREA_MAX} حرف`;
        else if (field.minLength && value.length < field.minLength)
          errors[field.name] = `يرجى كتابة ${field.minLength} أحرف على الأقل`;
        break;

      default:
        if (value.length > TEXT_MAX) errors[field.name] = `الحد الأقصى ${TEXT_MAX} حرف`;
        else if (field.minLength && value.length < field.minLength)
          errors[field.name] = `يرجى كتابة ${field.minLength} أحرف على الأقل`;
    }
  }

  return { values, errors };
}
