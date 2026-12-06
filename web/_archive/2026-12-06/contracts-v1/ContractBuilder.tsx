"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, ChevronDown, Eye, FileCheck2, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { btn, card, inputClass } from "@/components/ui/controls";
import { governorates } from "@/lib/data/request-fields";
import { groupsFor, workLabel, type PointDef } from "@/lib/contracts/catalog";
import { clauseDefs, fmtMoney, type ClauseField } from "@/lib/contracts/clauses";
import { term } from "@/lib/contracts/terms";
import {
  buildingTypes,
  contractTypes,
  newId,
  startLabels,
  supplierLabels,
  toNumber,
  units,
  type ContractData,
  type ContractType,
  type Party,
  type PointValue,
} from "@/lib/contracts/types";
import { contractWarnings, includedWorks, pointResolved, steps, validateContract, type IncludedWork, type Issue, type StepKey } from "@/lib/contracts/validate";
import { amountInWords } from "@/lib/contracts/words";
import { issueContract, saveContractDraft } from "@/lib/actions/contracts";
import { Choice, Labeled, TextArea, TextInput, YesNo } from "./bits";

type Props = {
  id?: string;
  initialData: ContractData;
  initialStep: number;
  contact: { name: string | null; phone: string | null };
};

type Update = (fn: (d: ContractData) => void) => void;

const annexSuggestions = ["المخططات المعمارية", "المخططات الإنشائية", "مخططات الكهرباء والصحيات", "جدول الكميات", "نسخة من إجازة البناء", "نسخة من سند العقار"];

export default function ContractBuilder(props: Props) {
  const router = useRouter();
  const [data, setData] = useState<ContractData>(props.initialData);
  /** تظهر النقاط الناقصة باللون الأحمر بعد أول محاولة إصدار */
  const [showMissing, setShowMissing] = useState(false);
  const [save, setSave] = useState<{ status: "idle" | "saving" | "saved" | "error"; error?: string }>({ status: "idle" });
  const [issuing, setIssuing] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [contactName, setContactName] = useState(props.contact.name ?? "");
  const [contactPhone, setContactPhone] = useState("");
  const [contactErrors, setContactErrors] = useState<Record<string, string>>({});
  const idRef = useRef(props.id);
  const dirty = useRef(false);
  const saving = useRef<Promise<string | null> | null>(null);
  const topRef = useRef<HTMLDivElement>(null);

  const update: Update = (fn) => {
    dirty.current = true;
    setData((prev) => {
      const next = structuredClone(prev);
      fn(next);
      return next;
    });
  };

  const issues = useMemo(() => validateContract(data), [data]);
  const missing = useMemo(() => new Set(issues.map((i) => i.path)), [issues]);
  const show = (path: string) => showMissing && missing.has(path);
  const countFor = (key: StepKey) => issues.filter((i) => i.step === key).length;
  const sections = steps.filter((s) => s.key !== "type");

  const persist = useCallback(async (): Promise<string | null> => {
    if (!data.type) return null;
    if (!dirty.current && idRef.current) return idRef.current;
    if (saving.current) await saving.current;
    const run = (async () => {
      setSave({ status: "saving" });
      dirty.current = false;
      const res = await saveContractDraft({ id: idRef.current, data, step: 0 });
      if (!res.ok) {
        dirty.current = true;
        setSave({ status: "error", error: res.error });
        return null;
      }
      if (!idRef.current) {
        idRef.current = res.id;
        window.history.replaceState(null, "", `/contracts/${res.id}`);
      }
      setSave({ status: "saved" });
      return res.id;
    })();
    saving.current = run.finally(() => (saving.current = null));
    return run;
  }, [data]);

  // حفظ تلقائي بعد التوقف عن الكتابة
  useEffect(() => {
    if (!dirty.current || !data.type) return;
    const t = setTimeout(() => persist(), 2500);
    return () => clearTimeout(t);
  }, [data, persist]);

  const jump = (k: StepKey) => document.getElementById(`sec-${k}`)?.scrollIntoView({ behavior: "smooth", block: "start" });

  async function preview() {
    const id = await persist();
    if (id) window.open(`/api/contracts/${id}/preview`, "_blank", "noopener");
  }

  async function issue() {
    setShowMissing(true);
    if (issues.length) {
      setBanner(`باقي ${issues.length} نقطة لم يُتفق عليها بعد (مؤشرة باللون الأحمر). أكملوها أو علّموها «لا ينطبق» ثم أصدروا العقد.`);
      jump(issues[0].step);
      return;
    }
    const errs: Record<string, string> = {};
    if (contactName.trim().length < 3) errs["contact.name"] = "أدخل الاسم الكامل (3 أحرف على الأقل)";
    if (!props.contact.phone && !/^(\+?964|0)?7\d{9}$/.test(contactPhone.replace(/[\s-]/g, "").replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)))) {
      errs["contact.phone"] = "أدخل رقم موبايل عراقي صحيح، مثل 07801234567";
    }
    setContactErrors(errs);
    if (Object.keys(errs).length) return;

    setIssuing(true);
    setBanner(null);
    dirty.current = true;
    const id = await persist();
    if (!id) {
      setIssuing(false);
      return;
    }
    const res = await issueContract(id, { name: contactName, phone: contactPhone });
    setIssuing(false);
    if (!res.ok) return setBanner(res.error);
    if (res.contactErrors) return setContactErrors(res.contactErrors);
    if (res.issues?.length) return setBanner(`باقي ${res.issues.length} نقطة لم يُتفق عليها بعد.`);
    router.replace(`/contracts/${id}?issued=${res.version ?? 1}`);
  }

  return (
    <div ref={topRef} className="scroll-mt-24">
      <StepType data={data} update={update} />

      {data.type && (
        <>
          {/* روابط الأقسام */}
          <nav aria-label="أقسام العقد" className="sticky top-[4.25rem] z-20 -mx-6 mt-10 flex gap-2 overflow-x-auto border-y border-charcoal/10 bg-white/95 px-6 py-3 backdrop-blur">
            {sections.map((s, i) => {
              const n = countFor(s.key);
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => jump(s.key)}
                  className="flex shrink-0 items-center gap-1.5 rounded-sm border border-charcoal/15 bg-white px-3 py-1.5 text-xs text-muted transition-colors hover:border-charcoal hover:text-charcoal"
                >
                  <span className="tabular-nums text-beige">{String(i + 1).padStart(2, "0")}</span>
                  {s.label}
                  {s.key !== "review" &&
                    (n ? (
                      <span className={`rounded-full px-1.5 text-[10px] font-semibold ${showMissing ? "bg-danger/10 text-danger" : "bg-sand text-muted"}`}>{n}</span>
                    ) : (
                      <CheckCircle2 aria-label="مكتمل" className="size-3.5 text-gold" />
                    ))}
                </button>
              );
            })}
          </nav>

          <div className="space-y-14">
            <Section k="parties">
              <StepParties data={data} update={update} show={show} />
            </Section>
            <Section k="scope">
              <StepScope data={data} update={update} show={show} />
            </Section>
            <Section k="details">
              <StepDetails data={data} update={update} showMissing={showMissing} />
            </Section>
            <Section k="money">
              <StepMoney data={data} update={update} show={show} />
            </Section>
            <Section k="clauses">
              <StepClauses data={data} update={update} show={show} />
            </Section>
            <Section k="review">
              <StepReview
                data={data}
                update={update}
                issues={issues}
                jump={jump}
                contact={props.contact}
                contactName={contactName}
                setContactName={(v) => {
                  setContactName(v);
                  setContactErrors((e) => ({ ...e, "contact.name": "" }));
                }}
                contactPhone={contactPhone}
                setContactPhone={(v) => {
                  setContactPhone(v);
                  setContactErrors((e) => ({ ...e, "contact.phone": "" }));
                }}
                contactErrors={contactErrors}
              />
            </Section>
          </div>

          {banner && (
            <p role="alert" className="mt-6 flex items-start gap-2 border border-danger/30 bg-danger/5 p-4 text-sm text-danger">
              <AlertCircle className="mt-0.5 size-4 shrink-0" /> {banner}
            </p>
          )}

          <div className="sticky bottom-0 z-10 -mx-6 mt-10 flex flex-col-reverse gap-3 border-t border-charcoal/10 bg-white/95 px-6 py-4 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3 text-xs text-muted" aria-live="polite">
              {save.status === "saving" && (
                <>
                  <Loader2 className="size-3.5 animate-spin" /> جارٍ الحفظ…
                </>
              )}
              {save.status === "saved" && (
                <>
                  <CheckCircle2 className="size-3.5 text-gold" /> حُفظت المسودة
                </>
              )}
              {save.status === "error" && <span className="text-danger">{save.error}</span>}
              {save.status !== "saving" && (
                <button
                  type="button"
                  className={btn.ghost}
                  onClick={() => {
                    dirty.current = true;
                    persist();
                  }}
                >
                  <Save className="size-4" /> حفظ المسودة
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-3">
              <button type="button" className={btn.outline} onClick={preview}>
                <Eye className="size-4" /> معاينة العقد
              </button>
              <button type="button" className={btn.primary} onClick={issue} disabled={issuing}>
                {issuing ? <Loader2 className="size-4 animate-spin" /> : <FileCheck2 className="size-4" />}
                {issuing ? "جارٍ إصدار العقد…" : "إصدار العقد (PDF)"}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Section({ k, children }: { k: StepKey; children: React.ReactNode }) {
  return (
    <div id={`sec-${k}`} className="scroll-mt-36 border-t border-charcoal/10 pt-10 first:border-t-0">
      {children}
    </div>
  );
}

/* ───────────── 1. نوع العقد ───────────── */

function StepType({ data, update }: { data: ContractData; update: Update }) {
  return (
    <section>
      <StepIntro title="اختر نوع العقد" text="كل نوع يعرض الأعمال الخاصة به فقط. يمكنكم استبعاد أي عمل غير موجود لاحقاً." />
      <div className="grid gap-4 md:grid-cols-3">
        {contractTypes.map((t) => {
          const active = data.type === t.value;
          return (
            <button
              key={t.value}
              type="button"
              aria-pressed={active}
              onClick={() => update((d) => void (d.type = t.value as ContractType))}
              className={`flex flex-col items-start gap-2 border p-5 text-start transition-colors ${active ? "border-charcoal bg-charcoal text-white" : "border-charcoal/15 bg-white hover:border-charcoal/40"}`}
            >
              <span className="text-base font-bold">{t.label}</span>
              <span className={`text-sm leading-7 ${active ? "text-white/80" : "text-muted"}`}>{t.description}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-8 border border-charcoal/10 bg-sand p-5 text-sm leading-7 text-muted">
        <p className="font-semibold text-charcoal">شلون تشتغل هذه الأداة؟</p>
        <p className="mt-1">
          نعطيكم قائمة بكل النقاط اللي لازم تتفقون عليها: شنو العمل، كميته، مواده ومنشأها، طريقة تنفيذه، وشلون يُستلم. الطرفان (صاحب العمل والمقاول) يملآنها معاً،
          وأي نقطة ما تخص عملكم تعلّمونها «لا ينطبق». لا يصدر العقد حتى تُحسم كل النقاط، حتى ما تبقى نقطة غير متفق عليها.
        </p>
        <p className="mt-1">المنصة ليست طرفاً في العقد ولا تراجع محتواه أو تضمن صحته الفنية أو القانونية. يُنصح بمراجعته مع مهندس أو محامٍ قبل التوقيع.</p>
      </div>
    </section>
  );
}

/* ───────────── 2. الطرفان والمشروع ───────────── */

function StepParties({ data, update, show }: { data: ContractData; update: Update; show: (p: string) => boolean }) {
  const party = (k: "first" | "second", title: string, role: string) => {
    const p = data.parties[k];
    const set = (field: keyof Party) => (v: string) => update((d) => void (d.parties[k][field] = v));
    return (
      <fieldset className={`${card} p-5`}>
        <legend className="px-1 text-sm font-bold text-charcoal">
          {title} <span className="font-normal text-muted">({role})</span>
        </legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Labeled id={`${k}-name`} label="الاسم الكامل" missing={show(`parties.${k}.name`)}>
            <TextInput id={`${k}-name`} value={p.name} onChange={set("name")} missing={show(`parties.${k}.name`)} placeholder="الاسم الرباعي واللقب" />
          </Labeled>
          <Labeled id={`${k}-id`} label="رقم البطاقة الوطنية" optional>
            <TextInput id={`${k}-id`} value={p.idNumber} onChange={set("idNumber")} dir="ltr" />
          </Labeled>
          {k === "second" && (
            <Labeled id={`${k}-license`} label="هوية المقاول أو إجازة المقاولة" optional>
              <TextInput id={`${k}-license`} value={p.license} onChange={set("license")} placeholder="الرقم والجهة المانحة إن وجدت" />
            </Labeled>
          )}
          <Labeled id={`${k}-address`} label="العنوان" missing={show(`parties.${k}.address`)}>
            <TextInput id={`${k}-address`} value={p.address} onChange={set("address")} missing={show(`parties.${k}.address`)} placeholder="المحافظة، المنطقة، المحلة" />
          </Labeled>
          <Labeled id={`${k}-phone`} label="رقم الهاتف" optional>
            <TextInput id={`${k}-phone`} value={p.phone} onChange={set("phone")} dir="ltr" inputMode="tel" />
          </Labeled>
          <Labeled id={`${k}-rep`} label="يمثله (إن وُجد وكيل أو ممثل)" optional>
            <TextInput id={`${k}-rep`} value={p.representative} onChange={set("representative")} />
          </Labeled>
        </div>
      </fieldset>
    );
  };
  const proj = (field: keyof ContractData["project"]) => (v: string) => update((d) => void (d.project[field] = v));
  return (
    <section className="space-y-6">
      <StepIntro title="الطرفان وبيانات العقار" text="هذه البيانات تظهر في الصفحة الأولى من العقد." />
      <div className="max-w-xs">
        <Labeled id="contract-date" label="تاريخ تحرير العقد" missing={show("contractDate")}>
          <TextInput id="contract-date" type="date" value={data.contractDate} onChange={(v) => update((d) => void (d.contractDate = v))} missing={show("contractDate")} />
        </Labeled>
      </div>
      {party("first", "الطرف الأول", "صاحب العمل")}
      {party("second", "الطرف الثاني", "المقاول")}
      <fieldset className={`${card} p-5`}>
        <legend className="px-1 text-sm font-bold text-charcoal">العقار موضوع العقد</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Labeled id="p-gov" label="المحافظة" missing={show("project.governorate")}>
            <select id="p-gov" value={data.project.governorate ?? ""} onChange={(e) => proj("governorate")(e.target.value)} className={inputClass(show("project.governorate"))}>
              <option value="">اختر المحافظة</option>
              {governorates.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
            </select>
          </Labeled>
          <Labeled id="p-address" label="الموقع (القضاء، المنطقة، المحلة)" missing={show("project.address")}>
            <TextInput id="p-address" value={data.project.address} onChange={proj("address")} missing={show("project.address")} />
          </Labeled>
          <Labeled id="p-plot" label="رقم القطعة والمقاطعة" optional>
            <TextInput id="p-plot" value={data.project.plot} onChange={proj("plot")} placeholder="مثلاً: 125/3 م 14 الكرادة" />
          </Labeled>
          <Labeled id="p-type" label="نوع البناء" missing={show("project.buildingType")}>
            <select id="p-type" value={data.project.buildingType ?? ""} onChange={(e) => proj("buildingType")(e.target.value)} className={inputClass(show("project.buildingType"))}>
              <option value="">اختر</option>
              {buildingTypes.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
          </Labeled>
          <Labeled id="p-floors" label="عدد الطوابق" optional>
            <TextInput id="p-floors" value={data.project.floors} onChange={proj("floors")} placeholder="مثلاً: طابقان مع سطح" />
          </Labeled>
          <Labeled id="p-area" label="المساحة (م²)" optional>
            <TextInput id="p-area" value={data.project.area} onChange={proj("area")} inputMode="numeric" dir="ltr" />
          </Labeled>
          <Labeled id="p-name" label="اسم المشروع" optional>
            <TextInput id="p-name" value={data.project.name} onChange={proj("name")} />
          </Labeled>
        </div>
      </fieldset>
    </section>
  );
}

/* ───────────── 3. نطاق الأعمال ───────────── */

function StepScope({ data, update, show }: { data: ContractData; update: Update; show: (p: string) => boolean }) {
  const gov = data.project.governorate;
  const setHas = (key: string, v: boolean) => update((d) => void (d.works[key] = { ...(d.works[key] ?? {}), has: v }));
  return (
    <section className="space-y-5">
      <StepIntro
        title="شنو الأعمال اللي يشملها العقد؟"
        text="أجيبوا على كل عمل بـ«نعم» أو «لا». الأعمال اللي جوابها «لا» ما تدخل العقد. وإذا عندكم عمل غير موجود بالقائمة أضيفوه بالقسم المناسب."
      />
      {groupsFor(data.type).map((g) => {
        const customs = data.customWorks.filter((c) => c.group === g.key);
        return (
          <div key={g.key} className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-charcoal/10 bg-sand px-5 py-3">
              <h3 className="text-sm font-bold text-charcoal">{g.label}</h3>
              <button
                type="button"
                className="text-xs text-muted underline-offset-4 hover:text-charcoal hover:underline"
                onClick={() =>
                  update((d) => {
                    for (const w of g.works) d.works[w.key] = { ...(d.works[w.key] ?? {}), has: false };
                  })
                }
              >
                لا يوجد أي عمل من هذا القسم
              </button>
            </div>
            <ul className="divide-y divide-charcoal/5">
              {g.works.map((w) => {
                const has = data.works[w.key]?.has;
                const t = term(w.key, gov);
                return (
                  <li key={w.key} className="px-5 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-charcoal">{t.label}</p>
                        {t.synonyms?.length ? <p className="text-xs text-muted">ويسمى أيضاً: {t.synonyms.join("، ")}</p> : null}
                      </div>
                      <YesNo label={`هل يوجد ${t.label}؟`} value={has} onChange={(v) => setHas(w.key, v)} missing={show(`works.${w.key}.has`)} yes="يوجد" no="لا يوجد" />
                    </div>
                    {has === true && w.children?.length ? (
                      <ul className="mt-3 space-y-2 border-s-2 border-gold/50 ps-4">
                        {w.children.map((c) => (
                          <li key={c.key} className="flex flex-wrap items-center justify-between gap-3">
                            <span className="text-sm text-charcoal">{workLabel(c.key, gov)}</span>
                            <YesNo label={`هل يوجد ${workLabel(c.key, gov)}؟`} value={data.works[c.key]?.has} onChange={(v) => setHas(c.key, v)} missing={show(`works.${c.key}.has`)} yes="يوجد" no="لا يوجد" />
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                );
              })}
              {customs.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <TextInput
                      value={c.title}
                      placeholder="اسم العمل المضاف"
                      missing={show(`custom.${c.id}.title`)}
                      onChange={(v) => update((d) => void (d.customWorks.find((x) => x.id === c.id)!.title = v))}
                    />
                  </div>
                  <button
                    type="button"
                    className={btn.ghost}
                    aria-label="إزالة العمل المضاف"
                    onClick={() => update((d) => void (d.customWorks = d.customWorks.filter((x) => x.id !== c.id)))}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
            <div className="border-t border-charcoal/5 px-5 py-2.5">
              <button type="button" className={btn.ghost} onClick={() => update((d) => void d.customWorks.push({ id: newId(), group: g.key, title: "" }))}>
                <Plus className="size-4" /> إضافة عمل آخر في «{g.label}»
              </button>
            </div>
          </div>
        );
      })}
    </section>
  );
}

/* ───────────── 4. تفاصيل الأعمال ───────────── */

function StepDetails({ data, update, showMissing }: { data: ContractData; update: Update; showMissing: boolean }) {
  const works = includedWorks(data);
  const [open, setOpen] = useState<string | null>(() => works.find((w) => w.points.some((p) => !pointResolved(p, w.values[p.key])))?.key ?? works[0]?.key ?? null);
  if (!works.length) {
    return (
      <section>
        <StepIntro title="تفاصيل الأعمال" text="" />
        <p className="border border-charcoal/10 bg-sand p-6 text-sm text-muted">لم تحددوا أي عمل بعد. ارجعوا إلى «نطاق الأعمال» وأجيبوا بـ«يوجد» على الأعمال المشمولة.</p>
      </section>
    );
  }
  const setPoint = (w: IncludedWork, key: string, patch: Partial<PointValue>) =>
    update((d) => {
      if (w.custom) {
        const cw = d.customWorks.find((c) => c.id === w.key);
        if (!cw) return;
        cw.points = { ...(cw.points ?? {}), [key]: { ...(cw.points?.[key] ?? {}), ...patch } };
      } else {
        const entry = (d.works[w.key] ??= { has: true });
        entry.points = { ...(entry.points ?? {}), [key]: { ...(entry.points?.[key] ?? {}), ...patch } };
      }
    });

  return (
    <section className="space-y-3">
      <StepIntro
        title="تفاصيل كل عمل"
        text="لكل عمل نقاط لازم تتفقون عليها. اكتبوا ما اتفقتم عليه بكلماتكم، وإذا النقطة ما تخص هذا العمل علّموها «لا ينطبق». النصوص الرمادية داخل الحقول أمثلة فقط ولا تدخل العقد."
      />
      {works.map((w) => {
        const remaining = w.points.filter((p) => !pointResolved(p, w.values[p.key])).length;
        const isOpen = open === w.key;
        return (
          <div key={w.key} className={card}>
            <button
              type="button"
              onClick={() => setOpen(isOpen ? null : w.key)}
              aria-expanded={isOpen}
              className="flex w-full items-center justify-between gap-3 px-5 py-4 text-start"
            >
              <span>
                <span className="block text-xs text-muted">
                  {w.group.label}
                  {w.parentLabel ? ` · ${w.parentLabel}` : ""}
                  {w.custom ? " · عمل مضاف" : ""}
                </span>
                <span className="text-sm font-bold text-charcoal">{w.label}</span>
              </span>
              <span className="flex items-center gap-3">
                {remaining ? (
                  <span className={`text-xs font-medium ${showMissing ? "text-danger" : "text-muted"}`}>باقي {remaining}</span>
                ) : (
                  <span className="flex items-center gap-1 text-xs font-medium text-charcoal">
                    <CheckCircle2 className="size-4 text-gold" /> متفق عليه
                  </span>
                )}
                <ChevronDown className={`size-4 text-muted transition-transform ${isOpen ? "rotate-180" : ""}`} />
              </span>
            </button>
            {isOpen && (
              <div className="grid gap-5 border-t border-charcoal/10 px-5 py-5">
                {w.points.map((p) => (
                  <PointInput
                    key={p.key}
                    id={`${w.key}-${p.key}`}
                    point={p}
                    value={w.values[p.key]}
                    onChange={(patch) => setPoint(w, p.key, patch)}
                    missing={showMissing && !pointResolved(p, w.values[p.key])}
                    sharedNote={p.key === "notes" && w.values.supplier?.value === "shared"}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}

function PointInput({
  id,
  point,
  value,
  onChange,
  missing,
  sharedNote,
}: {
  id: string;
  point: PointDef;
  value: PointValue | undefined;
  onChange: (patch: Partial<PointValue>) => void;
  missing: boolean;
  sharedNote?: boolean;
}) {
  const na = !!value?.na && !point.noNa;
  const label = (
    <>
      {point.label} <span className="font-normal text-muted">— {point.question}</span>
    </>
  );
  const naToggle = !point.noNa && !point.optional && (
    <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-xs text-muted">
      <input type="checkbox" checked={na} onChange={(e) => onChange({ na: e.target.checked })} className="size-4 accent-charcoal" />
      لا ينطبق على هذا العمل
    </label>
  );

  if (point.kind === "supplier") {
    return (
      <Labeled label={label} missing={missing}>
        <Choice
          label={point.label}
          value={value?.value}
          missing={missing}
          options={Object.entries(supplierLabels).map(([v, l]) => ({ value: v, label: l }))}
          onChange={(v) => onChange({ value: v })}
        />
      </Labeled>
    );
  }
  if (point.kind === "quantity") {
    return (
      <Labeled id={id} label={label} missing={missing}>
        <div className="flex gap-2">
          <div className="flex-1">
            <TextInput id={id} value={value?.value} onChange={(v) => onChange({ value: v })} placeholder={point.hint} disabled={na} missing={missing && !value?.value} />
          </div>
          <select
            aria-label="وحدة القياس"
            value={value?.unit ?? ""}
            disabled={na}
            onChange={(e) => onChange({ unit: e.target.value })}
            className={`${inputClass(missing && !value?.unit)} w-28`}
          >
            <option value="">الوحدة</option>
            {units.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </div>
        {naToggle}
      </Labeled>
    );
  }
  return (
    <Labeled id={id} label={label} optional={point.optional && !sharedNote} missing={missing || (sharedNote && !value?.value?.trim())}>
      <TextArea
        id={id}
        value={value?.value}
        onChange={(v) => onChange({ value: v })}
        placeholder={sharedNote ? "بيّنوا شنو يجهز الطرف الأول وشنو يجهز الطرف الثاني" : point.hint}
        disabled={na}
        missing={missing}
      />
      {naToggle}
    </Labeled>
  );
}

/* ───────────── 5. المبلغ والدفعات والمدة ───────────── */

function StepMoney({ data, update, show }: { data: ContractData; update: Update; show: (p: string) => boolean }) {
  const total = toNumber(data.money.total);
  const sum = data.money.payments.reduce((s, p) => s + (toNumber(p.amount) ?? 0), 0);
  return (
    <section className="space-y-6">
      <StepIntro title="مبلغ العقد والدفعات ومدة التنفيذ" text="المبالغ بالدينار العراقي. اكتبوا الأرقام فقط." />
      <div className={`${card} space-y-5 p-5`}>
        <Labeled label="طريقة تحديد مبلغ العقد" missing={show("money.method")}>
          <Choice
            label="طريقة تحديد المبلغ"
            value={data.money.method}
            missing={show("money.method")}
            onChange={(v) => update((d) => void (d.money.method = v))}
            options={[
              { value: "lump", label: "مبلغ مقطوع لكل الأعمال" },
              { value: "measured", label: "حسب الكميات المنفذة وأسعار الوحدة" },
            ]}
          />
        </Labeled>
        {data.money.method && (
          <Labeled
            id="m-total"
            label={data.money.method === "lump" ? "مبلغ العقد الإجمالي (دينار عراقي)" : "المبلغ التخميني للعقد (دينار عراقي)"}
            optional={data.money.method === "measured"}
            missing={show("money.total")}
            hint={total ? amountInWords(total) : data.money.method === "measured" ? "عند اختيار «حسب الكميات» يُرفق جدول الكميات وأسعار الوحدة كملحق للعقد." : undefined}
          >
            <TextInput id="m-total" value={data.money.total} onChange={(v) => update((d) => void (d.money.total = v))} inputMode="numeric" dir="ltr" missing={show("money.total")} />
          </Labeled>
        )}
      </div>

      <div className={`${card} p-5`}>
        <h3 className="text-sm font-bold text-charcoal">الدفعات</h3>
        <p className="mt-1 text-xs text-muted">متى تُدفع كل دفعة وكم مبلغها. مثلاً: دفعة عند توقيع العقد، دفعة بعد صب السقف…</p>
        {show("money.payments") && <p className="mt-2 text-xs font-medium text-danger">أضيفوا دفعة واحدة على الأقل.</p>}
        <div className="mt-4 space-y-3">
          {data.money.payments.map((p, i) => (
            <div key={p.id} className="grid items-start gap-3 sm:grid-cols-[2rem_1fr_12rem_auto]">
              <span className="pt-2.5 text-sm font-semibold text-muted">{i + 1}</span>
              <TextInput
                value={p.when}
                placeholder="موعد الاستحقاق"
                missing={show(`payments.${p.id}.when`)}
                onChange={(v) => update((d) => void (d.money.payments.find((x) => x.id === p.id)!.when = v))}
              />
              <TextInput
                value={p.amount}
                placeholder="المبلغ"
                inputMode="numeric"
                dir="ltr"
                missing={show(`payments.${p.id}.amount`)}
                onChange={(v) => update((d) => void (d.money.payments.find((x) => x.id === p.id)!.amount = v))}
              />
              <button type="button" className={btn.ghost} aria-label={`حذف الدفعة ${i + 1}`} onClick={() => update((d) => void (d.money.payments = d.money.payments.filter((x) => x.id !== p.id)))}>
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <button type="button" className={btn.ghost} onClick={() => update((d) => void d.money.payments.push({ id: newId() }))}>
            <Plus className="size-4" /> إضافة دفعة
          </button>
          {sum > 0 && (
            <span className={`text-xs ${data.money.method === "lump" && total && sum !== total ? "font-medium text-danger" : "text-muted"}`}>
              مجموع الدفعات: {fmtMoney(String(sum))} {total ? `من ${fmtMoney(String(total))}` : ""}
            </span>
          )}
        </div>
      </div>

      <div className={`${card} grid gap-4 p-5 sm:grid-cols-2`}>
        <Labeled id="d-days" label="مدة التنفيذ (يوم)" missing={show("duration.days")}>
          <TextInput id="d-days" value={data.duration.days} onChange={(v) => update((d) => void (d.duration.days = v))} inputMode="numeric" dir="ltr" missing={show("duration.days")} />
        </Labeled>
        <Labeled id="d-start" label="تبدأ المدة" missing={show("duration.start")}>
          <select
            id="d-start"
            value={data.duration.start ?? ""}
            onChange={(e) => update((d) => void (d.duration.start = (e.target.value || undefined) as ContractData["duration"]["start"]))}
            className={inputClass(show("duration.start"))}
          >
            <option value="">اختر</option>
            {Object.entries(startLabels).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Labeled>
        {data.duration.start === "date" && (
          <Labeled id="d-date" label="تاريخ البدء" missing={show("duration.startDate")}>
            <TextInput id="d-date" type="date" value={data.duration.startDate} onChange={(v) => update((d) => void (d.duration.startDate = v))} missing={show("duration.startDate")} />
          </Labeled>
        )}
      </div>
    </section>
  );
}

/* ───────────── 6. الشروط ───────────── */

function StepClauses({ data, update, show }: { data: ContractData; update: Update; show: (p: string) => boolean }) {
  const setField = (key: string, field: string, v: string) =>
    update((d) => {
      const entry = (d.clauses[key] ??= {});
      entry.fields = { ...(entry.fields ?? {}), [field]: v };
    });
  return (
    <section className="space-y-4">
      <StepIntro title="الشروط العامة" text="لكل شرط: هل تريدون تضمينه في العقد؟ إذا «نعم» املأوا ما اتفقتم عليه. لا توجد أرقام جاهزة — أنتم تحددونها." />
      {clauseDefs.map((c) => {
        const entry = data.clauses[c.key];
        const on = c.always || entry?.has === true;
        return (
          <div key={c.key} className={`${card} p-5`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-charcoal">{c.title}</h3>
                <p className="mt-0.5 text-xs leading-6 text-muted">{c.question}</p>
              </div>
              {!c.always && (
                <YesNo
                  label={c.title}
                  value={entry?.has}
                  missing={show(`clauses.${c.key}.has`)}
                  yes="تضمين"
                  no="لا"
                  onChange={(v) => update((d) => void (d.clauses[c.key] = { ...(d.clauses[c.key] ?? {}), has: v }))}
                />
              )}
            </div>
            {on && c.fields.length > 0 && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {c.fields.map((f) => (
                  <ClauseFieldInput key={f.key} id={`${c.key}-${f.key}`} field={f} value={entry?.fields?.[f.key]} missing={show(`clauses.${c.key}.${f.key}`)} onChange={(v) => setField(c.key, f.key, v)} />
                ))}
              </div>
            )}
          </div>
        );
      })}

      <div className={`${card} p-5`}>
        <h3 className="text-sm font-bold text-charcoal">شروط أخرى اتفقتم عليها</h3>
        <div className="mt-3 space-y-4">
          {data.customClauses.map((c, i) => (
            <div key={c.id} className="space-y-2 border-s-2 border-gold/50 ps-4">
              <div className="flex gap-2">
                <div className="flex-1">
                  <TextInput
                    value={c.title}
                    placeholder={`عنوان الشرط ${i + 1}`}
                    missing={show(`customClauses.${c.id}`) && !c.title?.trim()}
                    onChange={(v) => update((d) => void (d.customClauses.find((x) => x.id === c.id)!.title = v))}
                  />
                </div>
                <button type="button" className={btn.ghost} aria-label="حذف الشرط" onClick={() => update((d) => void (d.customClauses = d.customClauses.filter((x) => x.id !== c.id)))}>
                  <Trash2 className="size-4" />
                </button>
              </div>
              <TextArea
                value={c.text}
                rows={3}
                placeholder="نص الشرط كما اتفقتم عليه"
                missing={show(`customClauses.${c.id}`) && !c.text?.trim()}
                onChange={(v) => update((d) => void (d.customClauses.find((x) => x.id === c.id)!.text = v))}
              />
            </div>
          ))}
        </div>
        <button type="button" className={`${btn.ghost} mt-2`} onClick={() => update((d) => void d.customClauses.push({ id: newId() }))}>
          <Plus className="size-4" /> إضافة شرط
        </button>
      </div>
    </section>
  );
}

function ClauseFieldInput({ id, field, value, missing, onChange }: { id: string; field: ClauseField; value: string | undefined; missing: boolean; onChange: (v: string) => void }) {
  if (field.kind === "party" || field.kind === "choice") {
    const options = field.kind === "party" ? [{ value: "first", label: "الطرف الأول" }, { value: "second", label: "الطرف الثاني" }] : (field.options ?? []);
    return (
      <div className="sm:col-span-2">
        <Labeled label={field.label} missing={missing}>
          <Choice label={field.label} value={value} options={options} missing={missing} onChange={onChange} />
        </Labeled>
      </div>
    );
  }
  return (
    <Labeled id={id} label={field.label} missing={missing} hint={field.unit && field.kind === "number" ? `بالـ${field.unit}` : undefined}>
      <TextInput id={id} value={value} onChange={onChange} missing={missing} placeholder={field.hint} inputMode={field.kind === "number" ? "numeric" : undefined} dir={field.kind === "number" ? "ltr" : undefined} />
    </Labeled>
  );
}

/* ───────────── 7. المراجعة والإصدار ───────────── */

function StepReview({
  data,
  update,
  issues,
  jump,
  contact,
  contactName,
  setContactName,
  contactPhone,
  setContactPhone,
  contactErrors,
}: {
  data: ContractData;
  update: Update;
  issues: Issue[];
  jump: (k: StepKey) => void;
  contact: Props["contact"];
  contactName: string;
  setContactName: (v: string) => void;
  contactPhone: string;
  setContactPhone: (v: string) => void;
  contactErrors: Record<string, string>;
}) {
  const works = includedWorks(data);
  const warnings = contractWarnings(data);
  const byStep = steps.map((s) => ({ ...s, items: issues.filter((i) => i.step === s.key) })).filter((s) => s.items.length);
  const [annex, setAnnex] = useState("");
  const addAnnex = (a: string) => {
    const v = a.trim();
    if (!v || data.annexes.includes(v)) return;
    update((d) => void d.annexes.push(v));
  };

  return (
    <section className="space-y-6">
      <StepIntro title="المراجعة والإصدار" text="قبل الإصدار تأكدوا أن كل نقطة متفق عليها. عاينوا العقد بصيغته النهائية ثم أصدروه كملف PDF واحد." />

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="الأعمال المشمولة" value={String(works.length)} />
        <Stat label="البنود غير المحسومة" value={String(issues.length)} danger={issues.length > 0} />
        <Stat label="الشروط المضمّنة" value={String(clauseDefs.filter((c) => c.always || data.clauses[c.key]?.has).length + data.customClauses.length)} />
      </div>

      {byStep.length ? (
        <div className="border border-danger/30 bg-danger/5 p-5">
          <p className="text-sm font-bold text-danger">نقاط لم يُتفق عليها بعد ({issues.length})</p>
          <div className="mt-3 space-y-4">
            {byStep.map((s) => (
              <div key={s.key}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-charcoal">{s.label}</p>
                  <button type="button" className="text-xs font-medium text-charcoal underline underline-offset-4" onClick={() => jump(s.key)}>
                    انتقال للإكمال
                  </button>
                </div>
                <ul className="mt-1 list-disc space-y-0.5 ps-5 text-xs leading-6 text-muted">
                  {s.items.slice(0, 12).map((i) => (
                    <li key={i.path}>{i.message}</li>
                  ))}
                  {s.items.length > 12 && <li>و{s.items.length - 12} نقاط أخرى</li>}
                </ul>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <p className="flex items-center gap-2 border border-charcoal/10 bg-sand p-4 text-sm text-charcoal">
          <CheckCircle2 className="size-4 text-gold" /> كل النقاط محسومة. العقد جاهز للإصدار.
        </p>
      )}

      {warnings.map((w) => (
        <p key={w} className="flex items-start gap-2 border border-gold/40 bg-gold/5 p-4 text-sm text-charcoal">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-gold" /> {w}
        </p>
      ))}

      <div className={`${card} p-5`}>
        <h3 className="text-sm font-bold text-charcoal">ملاحق العقد</h3>
        <p className="mt-1 text-xs text-muted">الوثائق التي تُرفق بالعقد ويوقّع عليها الطرفان (تُذكر أسماؤها في العقد، وتُرفق ورقياً عند التوقيع).</p>
        <ul className="mt-3 space-y-2">
          {data.annexes.map((a, i) => (
            <li key={a} className="flex items-center justify-between gap-2 border border-charcoal/10 px-3 py-2 text-sm">
              <span>
                {i + 1}. {a}
              </span>
              <button type="button" className={btn.ghost} aria-label={`إزالة ${a}`} onClick={() => update((d) => void (d.annexes = d.annexes.filter((x) => x !== a)))}>
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          {annexSuggestions
            .filter((s) => !data.annexes.includes(s))
            .map((s) => (
              <button key={s} type="button" onClick={() => addAnnex(s)} className="rounded-sm border border-dashed border-charcoal/25 px-2.5 py-1 text-xs text-muted hover:border-charcoal hover:text-charcoal">
                + {s}
              </button>
            ))}
        </div>
        <div className="mt-3 flex gap-2">
          <div className="flex-1">
            <TextInput value={annex} onChange={setAnnex} placeholder="ملحق آخر" />
          </div>
          <button
            type="button"
            className={btn.outline}
            onClick={() => {
              addAnnex(annex);
              setAnnex("");
            }}
          >
            إضافة
          </button>
        </div>
      </div>

      <div className={`${card} grid gap-5 p-5 sm:grid-cols-2`}>
        <Labeled label="خانات توقيع لشاهدين؟">
          <YesNo label="خانات الشهود" value={data.options.witnesses ?? false} onChange={(v) => update((d) => void (d.options.witnesses = v))} />
        </Labeled>
        <Labeled label="إظهار الأسماء الفنية بجانب أسماء الأعمال؟" hint="مثلاً: الأعمدة (Columns)">
          <YesNo label="الأسماء الفنية" value={data.options.showTechnical ?? false} onChange={(v) => update((d) => void (d.options.showTechnical = v))} />
        </Labeled>
      </div>

      <div className={`${card} p-5`}>
        <h3 className="text-sm font-bold text-charcoal">بيانات من يُصدر العقد</h3>
        <p className="mt-1 text-xs text-muted">لحفظ العقد في حسابك والرجوع إليه وتحميله لاحقاً. لا يظهر رقمك في العقد إلا إذا كتبته في بيانات أحد الطرفين.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Labeled id="c-name" label="اسمك الكامل" missing={!!contactErrors["contact.name"]}>
            <TextInput id="c-name" value={contactName} onChange={setContactName} missing={!!contactErrors["contact.name"]} />
            {contactErrors["contact.name"] && <p className="mt-1 text-xs text-danger">{contactErrors["contact.name"]}</p>}
          </Labeled>
          {contact.phone ? (
            <Labeled label="رقم الموبايل">
              <p className="py-2.5 text-sm text-charcoal" dir="ltr">
                {contact.phone.replace(/^\+964/, "0")}
              </p>
            </Labeled>
          ) : (
            <Labeled id="c-phone" label="رقم الموبايل" missing={!!contactErrors["contact.phone"]}>
              <TextInput id="c-phone" value={contactPhone} onChange={setContactPhone} dir="ltr" inputMode="tel" placeholder="07XX XXX XXXX" missing={!!contactErrors["contact.phone"]} />
              {contactErrors["contact.phone"] && <p className="mt-1 text-xs text-danger">{contactErrors["contact.phone"]}</p>}
            </Labeled>
          )}
        </div>
      </div>

      <p className="text-xs leading-6 text-muted">
        المنصة ليست طرفاً في هذا العقد ولا تراجع محتواه، وكل ما فيه من اتفاق الطرفين. يُنصح بمراجعته مع مهندس أو محامٍ قبل التوقيع.
      </p>
    </section>
  );
}

function Stat({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className="border border-charcoal/10 bg-white p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${danger ? "text-danger" : "text-charcoal"}`}>{value}</p>
    </div>
  );
}

function StepIntro({ title, text }: { title: string; text: string }) {
  return (
    <div className="mb-6">
      <h2 className="text-xl font-bold text-charcoal">{title}</h2>
      {text && <p className="mt-1 max-w-3xl text-sm leading-7 text-muted">{text}</p>}
    </div>
  );
}
