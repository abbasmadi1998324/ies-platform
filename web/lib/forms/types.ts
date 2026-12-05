export type FieldOption = { value: string; label: string };

export type FormField = {
  name: string;
  label: string;
  type: "text" | "tel" | "email" | "number" | "textarea" | "select" | "radio" | "checkbox-group";
  required?: boolean;
  placeholder?: string;
  hint?: string;
  options?: FieldOption[];
  /** للحقول الرقمية */
  min?: number;
  max?: number;
  /** وحدة تظهر بجانب الحقل، مثل م² */
  suffix?: string;
  minLength?: number;
  rows?: number;
  defaultValue?: string;
  /** عرض الحقل ضمن الشبكة: نصف السطر أو السطر كاملاً */
  width?: "half" | "full";
};

export type FormValues = Record<string, string | string[]>;
export type FormErrors = Record<string, string>;

export type RequestState =
  | { status: "idle" }
  | { status: "error"; message: string; errors: FormErrors; values: FormValues }
  | { status: "success"; serviceTitle: string };
