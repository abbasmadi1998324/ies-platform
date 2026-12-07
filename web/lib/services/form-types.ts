/** تعريفات محرك النماذج الديناميكية — مشتركة بين المتصفح والخادم */

export type Option = { value: string; label: string; description?: string; points?: string[]; icon?: string; image?: string };

/** شروط الظهور/الإلزام */
export type Cond =
  | { field: string; equals: string | boolean }
  | { field: string; in: string[] }
  | { field: string; includes: string } // للحقول متعددة الاختيار
  | { field: string; includesAny: string[] }
  | { all: Cond[] }
  | { any: Cond[] }
  | { not: Cond }
  | { field: string; exists: boolean }; // لعرض حقول النموذج السابق في الطلبات القديمة فقط

type Base = {
  key: string;
  label: string;
  hint?: string;
  showIf?: Cond;
  required?: boolean;
  requiredIf?: Cond;
  width?: "half" | "full";
};

export type TextField = Base & { type: "text" | "textarea"; placeholder?: string; minLength?: number; maxLength?: number; rows?: number };
export type NumberField = Base & { type: "number"; min?: number; max?: number; unit?: string; integer?: boolean; placeholder?: string };
export type ChoiceField = Base & {
  type: "select" | "radio";
  options: Option[];
  placeholder?: string;
  /** عرض الخيارات كبطاقات كبيرة مع أيقونة ووصف (للراديو فقط) */
  display?: "cards";
  /** خيارات أُلغيت: لا تظهر للاختيار، لكن تُعرض تسميتها في الطلبات القديمة */
  legacyOptions?: Option[];
};
export type MultiField = Base & { type: "multiselect"; options: Option[]; selectAllValue?: string; minItems?: number };
export type BooleanField = Base & { type: "boolean" };
export type DateField = Base & { type: "date"; future?: boolean };
export type GovernorateField = Base & { type: "governorate" };
export type ScalarField = TextField | NumberField | ChoiceField | MultiField | BooleanField | DateField | GovernorateField;

export type RepeatField = Base & {
  type: "repeat";
  fields: ScalarField[];
  minItems?: number;
  maxItems: number;
  itemLabel: string;
  addLabel: string;
};

export type FileKind = "drawing" | "image" | "sheet" | "doc";
export type AttachmentField = Base & { type: "attachment"; accept: FileKind[]; maxFiles?: number };
export type ConsentField = Base & { type: "consent" };
export type TenderItemsField = Base & { type: "tender-items"; minItems?: number; maxItems: number };

/** مواصفات العمل بنظام فقرات العقد (lib/contracts/library.ts) — نوع العقد، الأعمال المشمولة، وإجابات صاحب العمل */
export type ContractSpecField = Base & { type: "contract-spec" };
/** عرض فقط (بدون قيمة): أثر المخططات المرفوعة على حصر الكميات */
export type TakeoffCoverageField = Base & { type: "takeoff-coverage"; groupsField: string };
export type Field = ScalarField | RepeatField | AttachmentField | ConsentField | TenderItemsField | ContractSpecField | TakeoffCoverageField;

export type Section = { key: string; title?: string; description?: string; showIf?: Cond; fields: Field[] };
export type Step = {
  key: string;
  title: string;
  description?: string;
  showIf?: Cond;
  sections: Section[];
  /** تُعرض بيانات التواصل (الاسم والرقم) في أعلى هذه المرحلة بدل مرحلة «review» */
  contact?: boolean;
  /** بيانات نموذج سابق مؤرشف: لا تظهر في نموذج الطلب ولا للزبون، بل لفريق المنصة في صفحة الطلب فقط */
  legacy?: boolean;
};

export type FormDefinition = {
  version: number;
  steps: Step[];
  /** عنوان مختصر للطلب يُستخرج من الإجابات */
  title: (data: FormData) => string | undefined;
  /** عرض كل المراحل في صفحة واحدة بدل التنقل مرحلةً بمرحلة */
  singlePage?: boolean;
};

export type FormData = Record<string, unknown>;
export type FormErrors = Record<string, string>;
export type AttachmentCounts = Record<string, number>;
