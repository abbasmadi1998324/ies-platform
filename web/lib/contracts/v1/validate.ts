import { basePoints, groupsFor, pointsFor, workLabel, type GroupDef, type PointDef, type WorkDef } from "./catalog";
import { clauseDefs } from "../clauses";
import { term } from "../terms";
import { toNumber, type ContractData, type PointValue } from "./types";

export type StepKey = "type" | "parties" | "scope" | "details" | "money" | "clauses" | "review";

export const steps: { key: StepKey; label: string }[] = [
  { key: "type", label: "نوع العقد" },
  { key: "parties", label: "الطرفان والمشروع" },
  { key: "scope", label: "نطاق الأعمال" },
  { key: "details", label: "تفاصيل الأعمال" },
  { key: "money", label: "المبلغ والمدة" },
  { key: "clauses", label: "الشروط" },
  { key: "review", label: "المراجعة والإصدار" },
];

export type Issue = { step: StepKey; path: string; message: string; work?: string };

export type IncludedWork = {
  /** مفتاح العمل في data.works أو معرّف العمل المضاف */
  key: string;
  label: string;
  technical?: string;
  group: GroupDef;
  parentLabel?: string;
  def?: WorkDef;
  custom?: boolean;
  points: PointDef[];
  values: Record<string, PointValue>;
};

/** الأعمال الداخلة في العقد بترتيب الفهرس */
export function includedWorks(d: ContractData): IncludedWork[] {
  const out: IncludedWork[] = [];
  const gov = d.project.governorate;
  for (const g of groupsFor(d.type)) {
    for (const w of g.works) {
      if (d.works[w.key]?.has !== true) continue;
      if (w.children?.length) {
        for (const c of w.children) {
          if (d.works[c.key]?.has !== true) continue;
          out.push(makeWork(c, g, gov, d, workLabel(w.key, gov)));
        }
      } else {
        out.push(makeWork(w, g, gov, d));
      }
    }
    for (const cw of d.customWorks.filter((c) => c.group === g.key)) {
      out.push({ key: cw.id, label: cw.title?.trim() || "عمل مضاف", group: g, custom: true, points: basePoints, values: cw.points ?? {} });
    }
  }
  return out;
}

function makeWork(w: WorkDef, g: GroupDef, gov: string | undefined, d: ContractData, parentLabel?: string): IncludedWork {
  const t = term(w.key, gov);
  return { key: w.key, label: t.label, technical: t.technical, group: g, parentLabel, def: w, points: pointsFor(w), values: d.works[w.key]?.points ?? {} };
}

export function pointResolved(p: PointDef, v: PointValue | undefined): boolean {
  if (p.optional) return true;
  if (v?.na && !p.noNa) return true;
  const value = v?.value?.trim() ?? "";
  if (p.kind === "quantity") return !!value && !!v?.unit;
  if (p.kind === "supplier") return ["first", "second", "shared"].includes(value);
  return value.length > 0;
}

const filled = (v: string | undefined) => !!v && v.trim().length > 0;

/** كل البنود غير المتفق عليها بعد — لا يصدر العقد حتى تصبح القائمة فارغة */
export function validateContract(d: ContractData): Issue[] {
  const issues: Issue[] = [];
  const add = (step: StepKey, path: string, message: string, work?: string) => issues.push({ step, path, message, work });

  if (!d.type) {
    add("type", "type", "اختر نوع العقد");
    return issues;
  }

  /* الطرفان والمشروع */
  if (!filled(d.contractDate)) add("parties", "contractDate", "تاريخ تحرير العقد");
  for (const [k, name] of [["first", "الطرف الأول"], ["second", "الطرف الثاني"]] as const) {
    const p = d.parties[k];
    if (!filled(p.name) || p.name!.trim().length < 3) add("parties", `parties.${k}.name`, `اسم ${name} الكامل`);
    if (!filled(p.address)) add("parties", `parties.${k}.address`, `عنوان ${name}`);
  }
  if (!filled(d.project.governorate)) add("parties", "project.governorate", "محافظة العقار");
  if (!filled(d.project.address)) add("parties", "project.address", "موقع العقار (المنطقة والمحلة)");
  if (!filled(d.project.buildingType)) add("parties", "project.buildingType", "نوع البناء");

  /* نطاق الأعمال */
  const gov = d.project.governorate;
  for (const g of groupsFor(d.type)) {
    for (const w of g.works) {
      const has = d.works[w.key]?.has;
      if (has !== true && has !== false) add("scope", `works.${w.key}.has`, `هل يوجد: ${workLabel(w.key, gov)}؟`);
      if (has === true && w.children?.length) {
        for (const c of w.children) {
          const ch = d.works[c.key]?.has;
          if (ch !== true && ch !== false) add("scope", `works.${c.key}.has`, `${workLabel(w.key, gov)}: هل يوجد ${workLabel(c.key, gov)}؟`);
        }
        if (w.children.every((c) => d.works[c.key]?.has === false)) add("scope", `works.${w.key}.has`, `${workLabel(w.key, gov)}: اختر نوعاً واحداً على الأقل أو أجب بـ"لا"`);
      }
    }
  }
  for (const cw of d.customWorks) {
    if (!filled(cw.title)) add("scope", `custom.${cw.id}.title`, "اسم العمل المضاف");
  }

  /* تفاصيل الأعمال */
  const works = includedWorks(d);
  if (!works.length) add("scope", "works", "لم يُحدد أي عمل يشمله العقد");
  for (const w of works) {
    for (const p of w.points) {
      if (!pointResolved(p, w.values[p.key])) add("details", `${w.key}.${p.key}`, `${w.label}: ${p.label}`, w.key);
    }
    if (w.values.supplier?.value === "shared" && !filled(w.values.notes?.value)) {
      add("details", `${w.key}.notes`, `${w.label}: بيّن في الملاحظات توزيع تجهيز المواد بين الطرفين`, w.key);
    }
  }

  /* المبلغ والدفعات والمدة */
  if (!d.money.method) add("money", "money.method", "طريقة تحديد مبلغ العقد");
  if (d.money.method === "lump" && !(toNumber(d.money.total) ?? 0)) add("money", "money.total", "مبلغ العقد الإجمالي");
  if (d.money.total && toNumber(d.money.total) === null) add("money", "money.total", "اكتب المبلغ أرقاماً فقط");
  if (!d.money.payments.length) add("money", "money.payments", "أضف دفعة واحدة على الأقل وحدد موعدها");
  d.money.payments.forEach((p, i) => {
    if (!filled(p.when)) add("money", `payments.${p.id}.when`, `الدفعة ${i + 1}: موعد الاستحقاق`);
    if (!(toNumber(p.amount) ?? 0)) add("money", `payments.${p.id}.amount`, `الدفعة ${i + 1}: المبلغ`);
  });
  if (!(toNumber(d.duration.days) ?? 0)) add("money", "duration.days", "مدة التنفيذ بالأيام");
  if (!d.duration.start) add("money", "duration.start", "بداية احتساب المدة");
  if (d.duration.start === "date" && !filled(d.duration.startDate)) add("money", "duration.startDate", "تاريخ بدء المدة");

  /* الشروط */
  for (const c of clauseDefs) {
    const entry = d.clauses[c.key];
    if (!c.always && entry?.has !== true && entry?.has !== false) {
      add("clauses", `clauses.${c.key}.has`, `${c.title}: تضمين أم لا؟`);
      continue;
    }
    if (c.always || entry?.has === true) {
      for (const f of c.fields) {
        const v = entry?.fields?.[f.key];
        if (!filled(v)) add("clauses", `clauses.${c.key}.${f.key}`, `${c.title}: ${f.label}`);
        else if (f.kind === "number" && toNumber(v) === null) add("clauses", `clauses.${c.key}.${f.key}`, `${c.title}: ${f.label} (أرقام فقط)`);
      }
    }
  }
  d.customClauses.forEach((c, i) => {
    if (!filled(c.title) || !filled(c.text)) add("clauses", `customClauses.${c.id}`, `الشرط المضاف ${i + 1}: العنوان والنص`);
  });

  return issues;
}

/** ملاحظات لا تمنع الإصدار لكنها تستحق الانتباه */
export function contractWarnings(d: ContractData): string[] {
  const out: string[] = [];
  const total = toNumber(d.money.total);
  const sum = d.money.payments.reduce((s, p) => s + (toNumber(p.amount) ?? 0), 0);
  if (d.money.method === "lump" && total && sum && sum !== total) {
    out.push(`مجموع الدفعات (${sum.toLocaleString("en-US")}) لا يساوي مبلغ العقد (${total.toLocaleString("en-US")}). تأكدوا من الاتفاق على ذلك.`);
  }
  return out;
}
