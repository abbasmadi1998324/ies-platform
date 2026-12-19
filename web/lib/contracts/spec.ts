import { clauseDefs } from "./clauses";
import { groupsForType, specTypeInfo, type DetailKey, type GroupDef, type ItemDef, type SpecType } from "./library";
import { HOUSE_CLAUSES, emptyHouse, houseActive, houseItemMissing, isHouseType, normalizeHouse, type HouseState } from "./house";

/**
 * عقد المواصفات (الإصدار 2): العقد يُبنى من فقرات عمل، لكل فقرة سؤال يجيب عنه الطرف الأول،
 * ويوافق عليه الطرف الثاني أو يقترح تعديلاً، فتنتج "المواصفة النهائية المتفق عليها".
 * الطرفان يعبئان على جهاز واحد. المنصة لا تراجع المحتوى ولا تضع قيماً فنية.
 *
 * نوعان من العقود (ديسمبر 2026):
 *  - العقد الاحترافي (mode غير محدد): فقرات المكتبة الشاملة بأسلوب الإجابة والموافقة — كل العقود السابقة من هذا النوع.
 *  - عقد بناء منزل سكني (mode = "house"): فقرات أساسية بالاختيار والكتابة (lib/contracts/house.ts).
 *    يشترك مع الاحترافي في الأطراف والمبلغ والمدة والشروط والإصدار وملف PDF.
 */

export type ItemState = {
  /** إجابة الطرف الأول */
  first?: string;
  /** رد الطرف الثاني */
  second?: "agree" | "propose";
  /** اقتراح الطرف الثاني للتعديل */
  proposal?: string;
  /** المواصفة النهائية المتفق عليها */
  final?: string;
  details?: Partial<Record<DetailKey, string>>;
  notes?: string;
  na?: boolean;
  excluded?: boolean;
  review?: boolean;
};

export type ItemStatus = "unanswered" | "awaiting" | "proposal" | "agreed" | "excluded" | "na" | "review";

export const statusInfo: Record<ItemStatus, { label: string; tone: "muted" | "wait" | "warn" | "ok" | "off" }> = {
  unanswered: { label: "لم تتم الإجابة", tone: "muted" },
  awaiting: { label: "بانتظار الطرف الثاني", tone: "wait" },
  proposal: { label: "يوجد اقتراح تعديل", tone: "warn" },
  agreed: { label: "متفق عليها", tone: "ok" },
  excluded: { label: "غير مشمولة", tone: "off" },
  na: { label: "غير منطبقة", tone: "off" },
  review: { label: "تحتاج مراجعة فنية", tone: "warn" },
};

export function itemStatus(s: ItemState | undefined): ItemStatus {
  if (s?.excluded) return "excluded";
  if (s?.na) return "na";
  if (s?.review) return "review";
  if (!s?.first?.trim()) return "unanswered";
  if (s.second === "propose") return "proposal";
  if (s.second === "agree" && s.final?.trim()) return "agreed";
  return "awaiting";
}

export type Party = { name?: string; idNumber?: string; license?: string; address?: string; phone?: string; representative?: string };
export type Payment = { id: string; when?: string; amount?: string };
export type ClauseEntry = { has?: boolean | null; fields?: Record<string, string> };
export type CustomClause = { id: string; title?: string; text?: string };

export type GroupState = {
  has?: boolean | null;
  subs?: Record<string, boolean | null>;
  /** مسؤولية توفير المواد */
  supply?: "first" | "second" | "shared";
  /** مسؤولية التنفيذ */
  exec?: "second" | "first" | "other";
  execOther?: string;
};

export type CustomGroup = { id: string; label?: string };
export type CustomItem = { id: string; group: string; title?: string; question?: string };

export type SpecData = {
  schema: 2;
  type?: SpecType;
  /** "house" = عقد بناء منزل سكني. غير محدد = العقد الاحترافي */
  mode?: "house";
  house?: HouseState;
  /** وصف الأعمال للمقاولة الثانوية والأعمال التخصصية */
  scopeNote?: string;
  contractDate?: string;
  parties: { first: Party; second: Party };
  project: { name?: string; governorate?: string; address?: string; plot?: string; buildingType?: string; floors?: string; area?: string; mainContract?: string };
  groups: Record<string, GroupState>;
  items: Record<string, ItemState>;
  customGroups: CustomGroup[];
  customItems: CustomItem[];
  money: { method?: "lump" | "measured"; total?: string; payments: Payment[] };
  duration: { days?: string; start?: "signing" | "site_handover" | "date"; startDate?: string };
  clauses: Record<string, ClauseEntry>;
  customClauses: CustomClause[];
  annexes: string[];
  options: { witnesses?: boolean | null };
};

export const emptySpec = (type?: SpecType, mode?: "house"): SpecData => ({
  schema: 2,
  type,
  ...(mode === "house" ? { mode, house: emptyHouse() } : {}),
  parties: { first: {}, second: {} },
  project: mode === "house" ? { buildingType: "دار سكنية" } : {},
  groups: {},
  items: {},
  customGroups: [],
  customItems: [],
  money: { payments: [] },
  duration: {},
  clauses: {},
  customClauses: [],
  annexes: [],
  options: {},
});

export const isSpec = (d: unknown): boolean => !!d && typeof d === "object" && (d as { schema?: number }).schema === 2;

const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const obj = <T extends object>(v: unknown): T => (v && typeof v === "object" && !Array.isArray(v) ? (v as T) : ({} as T));

export function normalizeSpec(input: unknown): SpecData {
  const d = obj<Partial<SpecData>>(input);
  const base = emptySpec();
  const house = d.mode === "house";
  return {
    ...base,
    ...d,
    schema: 2,
    type: house ? (isHouseType(d.type) ? d.type : undefined) : specTypeInfo(d.type) ? d.type : undefined,
    mode: house ? "house" : undefined,
    house: house ? normalizeHouse(d.house) : undefined,
    parties: { first: { ...obj(d.parties?.first) }, second: { ...obj(d.parties?.second) } },
    project: { ...obj(d.project) },
    groups: { ...obj(d.groups) },
    items: { ...obj(d.items) },
    customGroups: arr(d.customGroups),
    customItems: arr(d.customItems),
    money: { ...obj(d.money), payments: arr(d.money?.payments) },
    duration: { ...obj(d.duration) },
    clauses: { ...obj(d.clauses) },
    customClauses: arr(d.customClauses),
    annexes: arr<string>(d.annexes).filter((a) => typeof a === "string"),
    options: { ...obj(d.options) },
  };
}

export const toNumber = (v: string | undefined): number | null => {
  if (!v) return null;
  const s = v.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660)).replace(/[,،\s]/g, "");
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null;
};
export const newId = () => Math.random().toString(36).slice(2, 10);

export const supplyLabels: Record<string, string> = { first: "الطرف الأول", second: "الطرف الثاني", shared: "مشترك (حسب ما يرد في كل فقرة)" };
export const execLabels: Record<string, string> = { second: "الطرف الثاني", first: "الطرف الأول", other: "جهة مختصة يُتفق عليها" };
export const startLabels: Record<string, string> = {
  signing: "من تاريخ توقيع العقد",
  site_handover: "من تاريخ تسليم الموقع إلى الطرف الثاني",
  date: "من تاريخ محدد",
};
export const buildingTypes = ["دار سكنية", "عمارة سكنية", "محل أو بناية تجارية", "مخزن أو مشغل", "بناية خدمية", "أخرى"];

/** الشروط الفنية العامة — تدخل كل عقد (التزامات، لا قيم هندسية) */
export const generalConditions = [
  "يلتزم الطرف الثاني بتنفيذ الأعمال وفق المواصفات المتفق عليها في هذا العقد.",
  "يلتزم الطرف الثاني بالمخططات المعتمدة في كل عمل يرتبط بها، ولا يجوز تعديلها إلا بموافقة تحريرية من الطرف الأول والجهة المصممة.",
  "لا يجوز استبدال أي مادة متفق عليها بمادة أخرى إلا بموافقة تحريرية مسبقة من الطرف الأول.",
  "لا يجوز تغطية أو إغلاق أي عمل (الشيش قبل الصب، التمديدات قبل التقفيل، العزل قبل الحماية) قبل فحصه واستلامه بمحضر.",
  "يسلّم الطرف الثاني شهادات المواد ونتائج الفحوصات في الأعمال التي اتُّفق فيها على ذلك.",
  "يحق للطرف الأول رفض أي عمل غير مطابق للمواصفات المتفق عليها أو للكود الملزم، ويلتزم الطرف الثاني بإعادته على نفقته.",
  "يلتزم الطرف الثاني بمعالجة العيوب التي تظهر في الأعمال المنفذة خلال المدة المتفق عليها.",
  "لا يُحتسب أي عمل إضافي إلا إذا وُثّق تحريرياً ووقّعه الطرفان قبل تنفيذه.",
  "تُحدَّد مسؤولية توفير المواد ومسؤولية التنفيذ لكل مجموعة أعمال كما يرد في هذا العقد.",
  "تُستلم كل مرحلة من مراحل العمل بمحضر موقّع من الطرفين قبل البدء بالمرحلة التي تليها.",
];

/* ───────────── الفقرات الفعّالة ───────────── */

export type ActiveGroup = { key: string; label: string; def?: GroupDef; custom?: boolean; items: ActiveItem[] };
export type ActiveItem = { id: string; key: string; title: string; question: string; hint?: string; required: boolean; details: DetailKey[]; custom?: boolean; state: ItemState; status: ItemStatus };

export const itemId = (group: string, item: string) => `${group}.${item}`;

const ALL_DETAILS: DetailKey[] = ["material", "dims", "method", "inspection", "attachments"];

/** المجموعات التي يشملها العقد وفقراتها الظاهرة */
export function activeGroups(d: SpecData): ActiveGroup[] {
  const out: ActiveGroup[] = [];
  const customFor = (g: string) =>
    d.customItems
      .filter((c) => c.group === g)
      .map<ActiveItem>((c) => {
        const state = d.items[c.id] ?? {};
        return { id: c.id, key: c.id, title: c.title?.trim() || "فقرة مضافة", question: c.question?.trim() || "", required: false, details: ALL_DETAILS, custom: true, state, status: itemStatus(state) };
      });
  for (const g of groupsForType(d.type)) {
    const gs = d.groups[g.key];
    if (!g.always && gs?.has !== true) continue;
    const items = g.items
      .filter((i) => !i.sub || gs?.subs?.[i.sub] === true)
      .map<ActiveItem>((i: ItemDef) => {
        const id = itemId(g.key, i.key);
        const state = d.items[id] ?? {};
        return { id, key: i.key, title: i.title, question: i.question, hint: i.hint, required: !!i.required, details: i.details ?? [], state, status: itemStatus(state) };
      });
    out.push({ key: g.key, label: g.label, def: g, items: [...items, ...customFor(g.key)] });
  }
  // المجموعات المضافة تُدرج قبل "الاستلام النهائي"
  const customGroups = d.customGroups.map<ActiveGroup>((c) => ({ key: c.id, label: c.label?.trim() || "مجموعة مضافة", custom: true, items: customFor(c.id) }));
  const at = out.findIndex((g) => g.key === "handover");
  if (at >= 0) out.splice(at, 0, ...customGroups);
  else out.push(...customGroups);
  return out;
}

/** هل تدخل الفقرة العقد النهائي؟ */
export const inContract = (i: ActiveItem) => i.status === "agreed";

export const isHouse = (d: Pick<SpecData, "mode">) => d.mode === "house";

/** الشروط المعروضة في العقد: عقد المنزل يكتفي بالشروط الأساسية */
export const clausesFor = (d: Pick<SpecData, "mode">) => (isHouse(d) ? clauseDefs.filter((c) => HOUSE_CLAUSES.includes(c.key)) : clauseDefs);

/** الشروط الفنية العامة حسب نوع العقد (عقد المنزل يحدد توفير المواد بفقرة «نوع المقاولة») */
export const conditionsFor = (d: Pick<SpecData, "mode">) => (isHouse(d) ? generalConditions.filter((c) => !c.includes("لكل مجموعة أعمال")) : generalConditions);

/** فقرات عقد المنزل غير المكتملة */
function houseIssues(d: SpecData, add: AddIssue) {
  const h = d.house ?? emptyHouse();
  for (const s of houseActive(isHouseType(d.type) ? d.type : undefined, h)) {
    for (const i of s.active) {
      const m = houseItemMissing(i);
      if (m) add("items", `house.${i.id}`, `${s.label}: ${i.title} — ${m}`, s.key);
    }
  }
  h.extras.forEach((e, n) => {
    if (!filled(e.title) || !filled(e.text)) add("items", `house.extras.${e.id}`, `الفقرة المضافة ${n + 1}: العنوان والمواصفة`, "extras");
  });
}

/* ───────────── التحقق قبل الإصدار ───────────── */

export type SectionKey = "type" | "parties" | "scope" | "items" | "money" | "clauses" | "review";

export const sections: { key: SectionKey; label: string }[] = [
  { key: "type", label: "نوع العقد" },
  { key: "parties", label: "الأطراف والمشروع" },
  { key: "scope", label: "الأعمال المشمولة" },
  { key: "items", label: "فقرات العمل" },
  { key: "money", label: "المبلغ والمدة" },
  { key: "clauses", label: "الشروط" },
  { key: "review", label: "المراجعة والإصدار" },
];

export type Issue = { section: SectionKey; path: string; message: string; group?: string };

const filled = (v: string | undefined) => !!v && v.trim().length > 0;


type AddIssue = (section: SectionKey, path: string, message: string, group?: string) => void;

/** التحقق من الأعمال المشمولة وفقرات العمل — مشترك بين العقد وطلب التندر.
 * tender = صاحب العمل وحده يجيب (المقاولون يردّون بعروضهم)، فلا موافقة طرف ثانٍ. */
function scopeIssues(d: SpecData, add: AddIssue, tender: boolean) {
  const info = specTypeInfo(d.type);
  if (!info) return;
  /* الأعمال المشمولة */
  const groups = groupsForType(d.type);
  if (info.pick) {
    if (!groups.some((g) => !g.always && d.groups[g.key]?.has === true) && !d.customGroups.length) add("scope", "groups", "اختر اختصاصاً واحداً على الأقل");
  } else {
    for (const g of groups) {
      if (g.always) continue;
      const has = d.groups[g.key]?.has;
      if (has !== true && has !== false) add("scope", `groups.${g.key}.has`, g.gate, g.key);
    }
  }
  for (const g of groups) {
    const gs = d.groups[g.key];
    if (gs?.has !== true || !g.subs) continue;
    for (const s of g.subs) {
      const v = gs.subs?.[s.key];
      if (v !== true && v !== false) add("scope", `groups.${g.key}.subs.${s.key}`, `${g.label}: ${s.question}`, g.key);
    }
  }
  for (const c of d.customGroups) if (!filled(c.label)) add("scope", `customGroups.${c.id}`, "اسم المجموعة المضافة");

  /* فقرات العمل */
  const active = activeGroups(d);
  for (const g of active) {
    if (!g.def?.always) {
      const gs = d.groups[g.key];
      if (!gs?.supply) add("items", `groups.${g.key}.supply`, `${g.label}: مسؤولية توفير المواد`, g.key);
      if (!gs?.exec) add("items", `groups.${g.key}.exec`, `${g.label}: مسؤولية التنفيذ`, g.key);
      else if (gs.exec === "other" && !filled(gs.execOther)) add("items", `groups.${g.key}.execOther`, `${g.label}: الجهة المختصة بالتنفيذ`, g.key);
    }
    for (const i of g.items) {
      if (i.custom && !filled(d.customItems.find((c) => c.id === i.id)?.title)) add("items", `items.${i.id}.title`, `${g.label}: عنوان الفقرة المضافة`, g.key);
      const s = i.status;
      if (tender) {
        if (s === "unanswered" && i.required) add("items", `items.${i.id}`, `${g.label}: ${i.title} — فقرة إلزامية لم تتم الإجابة عنها`, g.key);
        continue;
      }
      if (s === "review") add("items", `items.${i.id}`, `${g.label}: ${i.title} — تحتاج مراجعة فنية`, g.key);
      else if (s === "proposal") add("items", `items.${i.id}`, `${g.label}: ${i.title} — يوجد اقتراح تعديل لم يُحسم`, g.key);
      else if (s === "awaiting") add("items", `items.${i.id}`, `${g.label}: ${i.title} — بانتظار الطرف الثاني`, g.key);
      else if (s === "unanswered" && i.required) add("items", `items.${i.id}`, `${g.label}: ${i.title} — فقرة إلزامية لم تتم الإجابة عنها`, g.key);
    }
  }
  const counted = (i: ActiveItem) => (tender ? !["unanswered", "na", "excluded"].includes(i.status) : inContract(i));
  if (!active.some((g) => g.items.some(counted) && !g.def?.always)) add("items", "items", tender ? "أجب عن فقرة عمل واحدة على الأقل" : "لا توجد أي فقرة عمل متفق عليها");
}

export function validateSpec(d: SpecData): Issue[] {
  const issues: Issue[] = [];
  const add = (section: SectionKey, path: string, message: string, group?: string) => issues.push({ section, path, message, group });
  const info = specTypeInfo(d.type);
  if (!info) {
    add("type", "type", "اختر نوع العقد");
    return issues;
  }

  if (!filled(d.contractDate)) add("parties", "contractDate", "تاريخ تحرير العقد");
  for (const [k, label] of [["first", `الطرف الأول (${info.first})`], ["second", `الطرف الثاني (${info.second})`]] as const) {
    const p = d.parties[k];
    if (!filled(p.name) || p.name!.trim().length < 3) add("parties", `parties.${k}.name`, `اسم ${label}`);
    if (!filled(p.address)) add("parties", `parties.${k}.address`, `عنوان ${label}`);
  }
  if (!filled(d.project.governorate)) add("parties", "project.governorate", "محافظة المشروع");
  if (!filled(d.project.address)) add("parties", "project.address", "موقع المشروع");
  if (!filled(d.project.buildingType)) add("parties", "project.buildingType", "نوع البناء");

  if (isHouse(d)) houseIssues(d, add);
  else scopeIssues(d, add, false);

  /* المبلغ والمدة */
  if (!d.money.method) add("money", "money.method", "طريقة تحديد مبلغ العقد");
  if (d.money.method === "lump" && !(toNumber(d.money.total) ?? 0)) add("money", "money.total", "مبلغ العقد الإجمالي");
  if (d.money.total && toNumber(d.money.total) === null) add("money", "money.total", "اكتب المبلغ أرقاماً فقط");
  if (!d.money.payments.length) add("money", "money.payments", "أضف دفعة واحدة على الأقل");
  d.money.payments.forEach((p, n) => {
    if (!filled(p.when)) add("money", `payments.${p.id}.when`, `الدفعة ${n + 1}: موعد الاستحقاق`);
    if (!(toNumber(p.amount) ?? 0)) add("money", `payments.${p.id}.amount`, `الدفعة ${n + 1}: المبلغ`);
  });
  if (!(toNumber(d.duration.days) ?? 0)) add("money", "duration.days", "مدة التنفيذ بالأيام");
  if (!d.duration.start) add("money", "duration.start", "بداية احتساب المدة");
  if (d.duration.start === "date" && !filled(d.duration.startDate)) add("money", "duration.startDate", "تاريخ بدء المدة");

  /* الشروط */
  for (const c of clausesFor(d)) {
    const e = d.clauses[c.key];
    if (!c.always && e?.has !== true && e?.has !== false) {
      add("clauses", `clauses.${c.key}.has`, `${c.title}: تضمين أم لا؟`);
      continue;
    }
    if (c.always || e?.has) {
      for (const f of c.fields) {
        const v = e?.fields?.[f.key];
        if (!filled(v)) add("clauses", `clauses.${c.key}.${f.key}`, `${c.title}: ${f.label}`);
        else if (f.kind === "number" && toNumber(v) === null) add("clauses", `clauses.${c.key}.${f.key}`, `${c.title}: ${f.label} (أرقام فقط)`);
      }
    }
  }
  d.customClauses.forEach((c, n) => {
    if (!filled(c.title) || !filled(c.text)) add("clauses", `customClauses.${c.id}`, `الشرط المضاف ${n + 1}: العنوان والنص`);
  });
  return issues;
}

export function specWarnings(d: SpecData): string[] {
  const out: string[] = [];
  const total = toNumber(d.money.total);
  const sum = d.money.payments.reduce((s, p) => s + (toNumber(p.amount) ?? 0), 0);
  if (d.money.method === "lump" && total && sum && sum !== total) {
    out.push(`مجموع الدفعات (${sum.toLocaleString("en-US")}) لا يساوي مبلغ العقد (${total.toLocaleString("en-US")}).`);
  }
  if (isHouse(d)) return out;
  const unanswered = activeGroups(d).flatMap((g) => g.items).filter((i) => i.status === "unanswered" && !i.required).length;
  if (unanswered) out.push(`${unanswered} فقرة اختيارية بلا إجابة — لن تظهر في العقد. أجيبوا عنها أو علّموها «غير منطبقة» إذا لا تخص مشروعكم.`);
  return out;
}

export function statusCounts(d: SpecData) {
  const counts: Record<ItemStatus, number> = { unanswered: 0, awaiting: 0, proposal: 0, agreed: 0, excluded: 0, na: 0, review: 0 };
  for (const g of activeGroups(d)) for (const i of g.items) counts[i.status]++;
  return counts;
}

/* ───────────── مواصفات التندر ───────────── */

/** الجزء الذي يُحفظ في طلب التندر: النوع والأعمال المشمولة وإجابات صاحب العمل عن الفقرات */
export type TenderSpec = Pick<SpecData, "schema" | "type" | "groups" | "items" | "customGroups" | "customItems">;

const str = (v: unknown, max = 4000) => (typeof v === "string" ? v.slice(0, max) : undefined);

export function sanitizeTenderSpec(raw: unknown): TenderSpec {
  const d = normalizeSpec(raw);
  const items: Record<string, ItemState> = {};
  for (const [k, v] of Object.entries(d.items).slice(0, 600)) {
    const x = obj<ItemState>(v);
    const details = Object.fromEntries(Object.entries(obj<Record<string, unknown>>(x.details)).map(([dk, dv]) => [dk, str(dv, 2000)]).filter(([, dv]) => dv));
    items[k.slice(0, 80)] = { first: str(x.first), details, notes: str(x.notes, 2000), na: x.na === true || undefined, excluded: x.excluded === true || undefined, review: x.review === true || undefined };
  }
  return {
    schema: 2,
    type: d.type,
    groups: d.groups,
    items,
    customGroups: d.customGroups.slice(0, 30).map((c) => ({ id: String(c.id).slice(0, 40), label: str(c.label, 200) })),
    customItems: d.customItems.slice(0, 200).map((c) => ({ id: String(c.id).slice(0, 40), group: String(c.group).slice(0, 40), title: str(c.title, 200), question: str(c.question, 500) })),
  };
}

export function validateTenderSpec(raw: unknown): Issue[] {
  const d = normalizeSpec(raw);
  const issues: Issue[] = [];
  if (!specTypeInfo(d.type)) return [{ section: "type", path: "type", message: "اختر نوع العقد" }];
  scopeIssues(d, (section, path, message, group) => issues.push({ section, path, message, group }), true);
  return issues;
}
