/**
 * أنواع بيانات منشئ العقود — مشتركة بين المتصفح والخادم.
 *
 * فكرة الأداة: المنصة لا تكتب شروطاً فنية ولا تراجع العقد. هي تعطي الطرفين قائمة بنود
 * يجب الاتفاق عليها بنداً بنداً (شنو العمل، كميته، مواده ومنشأها، طريقة تنفيذه…)،
 * ولا يصدر العقد إلا بعد أن يُملأ كل بند أو يُعلَّم "لا ينطبق" — حتى لا يبقى شيء غير متفق عليه.
 */

export type ContractType = "structure" | "finishes" | "turnkey";

export const contractTypes: { value: ContractType; label: string; title: string; description: string }[] = [
  {
    value: "structure",
    label: "عقد هيكل",
    title: "عقد مقاولة أعمال الهيكل",
    description: "الحفريات والأسس والأعمدة والجسور والسقوف والدرج والبناء بالطابوق أو البلوك.",
  },
  {
    value: "finishes",
    label: "عقد تشطيبات",
    title: "عقد مقاولة أعمال التشطيبات",
    description: "اللبخ والأرضيات والأصباغ والأبواب والشبابيك والكهرباء والصحيات والواجهات.",
  },
  {
    value: "turnkey",
    label: "عقد تسليم مفتاح",
    title: "عقد مقاولة بناء — تسليم مفتاح",
    description: "تنفيذ البناء كاملاً من الهيكل إلى التشطيبات وتسليمه جاهزاً للسكن أو الاستخدام.",
  },
];

export const typeInfo = (t: ContractType | string | undefined) => contractTypes.find((c) => c.value === t);

/** قيمة بند واحد: نص متفق عليه، أو "لا ينطبق" */
export type PointValue = { value?: string; unit?: string; na?: boolean };

export type WorkEntry = {
  /** هل يوجد هذا العمل؟ null/undefined = لم يُجب بعد */
  has?: boolean | null;
  points?: Record<string, PointValue>;
};

export type CustomWork = {
  id: string;
  group: string;
  title: string;
  points?: Record<string, PointValue>;
};

export type Party = {
  name?: string;
  idNumber?: string;
  /** للطرف الثاني: رقم هوية المقاول أو إجازة المقاولة إن وجدت */
  license?: string;
  address?: string;
  phone?: string;
  representative?: string;
};

export type Payment = { id: string; when?: string; amount?: string };

export type ClauseEntry = { has?: boolean | null; fields?: Record<string, string> };

export type CustomClause = { id: string; title?: string; text?: string };

export type ContractData = {
  type?: ContractType;
  contractDate?: string; // YYYY-MM-DD
  parties: { first: Party; second: Party };
  project: {
    name?: string;
    governorate?: string;
    address?: string;
    plot?: string;
    buildingType?: string;
    floors?: string;
    area?: string;
  };
  works: Record<string, WorkEntry>;
  customWorks: CustomWork[];
  money: {
    method?: "lump" | "measured";
    total?: string;
    payments: Payment[];
  };
  duration: {
    days?: string;
    start?: "signing" | "site_handover" | "date";
    startDate?: string;
  };
  clauses: Record<string, ClauseEntry>;
  customClauses: CustomClause[];
  annexes: string[];
  options: { showTechnical?: boolean; witnesses?: boolean | null };
};

export const emptyContract = (type?: ContractType): ContractData => ({
  type,
  parties: { first: {}, second: {} },
  project: {},
  works: {},
  customWorks: [],
  money: { payments: [] },
  duration: {},
  clauses: {},
  customClauses: [],
  annexes: [],
  options: {},
});

/** يُكمل البيانات القادمة من قاعدة البيانات أو المتصفح بالقيم الافتراضية الفارغة */
export function normalizeContract(input: unknown): ContractData {
  const d = (input && typeof input === "object" ? input : {}) as Partial<ContractData>;
  const base = emptyContract();
  return {
    ...base,
    ...d,
    type: d.type && typeInfo(d.type) ? d.type : undefined,
    parties: { first: { ...(d.parties?.first ?? {}) }, second: { ...(d.parties?.second ?? {}) } },
    project: { ...(d.project ?? {}) },
    works: { ...(d.works ?? {}) },
    customWorks: Array.isArray(d.customWorks) ? d.customWorks : [],
    money: { ...base.money, ...(d.money ?? {}), payments: Array.isArray(d.money?.payments) ? d.money.payments : [] },
    duration: { ...(d.duration ?? {}) },
    clauses: { ...(d.clauses ?? {}) },
    customClauses: Array.isArray(d.customClauses) ? d.customClauses : [],
    annexes: Array.isArray(d.annexes) ? d.annexes.filter((a) => typeof a === "string") : [],
    options: { ...(d.options ?? {}) },
  };
}

/** وحدات القياس المتداولة */
export const units = ["م²", "م³", "م.ط", "عدد", "طن", "مقطوعة"];

export const supplierLabels: Record<string, string> = {
  first: "الطرف الأول (صاحب العمل)",
  second: "الطرف الثاني (المقاول)",
  shared: "مشترك بين الطرفين (حسب الملاحظات)",
};

export const buildingTypes = ["دار سكنية", "عمارة سكنية", "محل أو بناية تجارية", "مخزن أو مشغل", "بناية خدمية", "أخرى"];

export const startLabels: Record<string, string> = {
  signing: "من تاريخ توقيع العقد",
  site_handover: "من تاريخ تسليم الموقع إلى الطرف الثاني",
  date: "من تاريخ محدد",
};

/** تحويل الأرقام العربية إلى لاتينية وإزالة الفواصل */
export function toNumber(v: string | undefined): number | null {
  if (!v) return null;
  const s = v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[,،\s]/g, "");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

export const newId = () => Math.random().toString(36).slice(2, 10);
