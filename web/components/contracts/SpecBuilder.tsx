"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, ChevronDown, Eye, FileCheck2, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { btn, card, inputClass } from "@/components/ui/controls";
import { governorates } from "@/lib/data/request-fields";
import { detailLabels, groupsForType, specTypeInfo, specTypes, type SpecType } from "@/lib/contracts/library";
import {
  activeGroups,
  buildingTypes,
  conditionsFor,
  execLabels,
  isHouse,
  newId,
  sections,
  specWarnings,
  statusCounts,
  statusInfo,
  supplyLabels,
  validateSpec,
  type ActiveGroup,
  type ActiveItem,
  type Issue,
  type ItemState,
  type Party,
  type SectionKey,
  type SpecData,
} from "@/lib/contracts/spec";
import { issueContract, saveContractDraft } from "@/lib/actions/contracts";
import { Choice, Labeled, TextArea, TextInput, YesNo } from "./bits";
import { StepClauses, StepIntro, StepMoney, type Update } from "./MoneyClauses";
import { HouseItems, HouseTypePicker } from "./HouseItems";

/** وضع التندر: صاحب العمل وحده يجيب عن الفقرات، والمقاولون يردّون بعروضهم (لا موافقة طرف ثانٍ) */
export const TenderMode = createContext(false);
const useTender = () => useContext(TenderMode);
type ItemStatusKey = keyof typeof statusInfo;
const statusLabel = (st: ItemStatusKey, tender: boolean) => (tender && st === "awaiting" ? "تمت الإجابة" : statusInfo[st].label);
const statusTone = (st: ItemStatusKey, tender: boolean) => (tender && st === "awaiting" ? "ok" : statusInfo[st].tone);

type Props = {
  id?: string;
  initialData: SpecData;
  contact: { name: string | null; phone: string | null };
};

const annexSuggestions = ["المخططات المعمارية", "المخططات الإنشائية", "مخططات الكهرباء والصحيات", "جدول الكميات", "شهادات المواد", "نسخة من إجازة البناء"];

const toneClass: Record<string, string> = {
  muted: "bg-sand text-muted",
  wait: "bg-beige/20 text-charcoal",
  warn: "bg-danger/10 text-danger",
  ok: "bg-primary text-white",
  off: "border border-line text-muted",
};

export default function SpecBuilder(props: Props) {
  const router = useRouter();
  const [data, setData] = useState<SpecData>(props.initialData);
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

  const update: Update = (fn) => {
    dirty.current = true;
    setData((prev) => {
      const next = structuredClone(prev);
      fn(next);
      return next;
    });
  };

  const issues = useMemo(() => validateSpec(data), [data]);
  const missing = useMemo(() => new Set(issues.map((i) => i.path)), [issues]);
  const show = (path: string) => showMissing && missing.has(path);
  const countFor = (key: SectionKey) => issues.filter((i) => i.section === key).length;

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

  useEffect(() => {
    if (!dirty.current || !data.type) return;
    const t = setTimeout(() => persist(), 2500);
    return () => clearTimeout(t);
  }, [data, persist]);

  const jump = (target: string) => document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" });

  async function preview() {
    dirty.current = true;
    const id = await persist();
    if (id) window.open(`/api/contracts/${id}/preview`, "_blank", "noopener");
  }

  async function issue() {
    setShowMissing(true);
    if (issues.length) {
      setBanner(`باقي ${issues.length} نقطة غير محسومة (مؤشرة باللون الأحمر). لا يصدر العقد قبل حسمها.`);
      const first = issues[0];
      jump(first.group ? `grp-${first.group}` : `sec-${first.section}`);
      return;
    }
    const errs: Record<string, string> = {};
    if (contactName.trim().length < 3) errs["contact.name"] = "أدخل الاسم الكامل (3 أحرف على الأقل)";
    if (!props.contact.phone && !/^(\+?964|0)?7\d{9}$/.test(contactPhone.replace(/[\s-]/g, "").replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660)))) {
      errs["contact.phone"] = "أدخل رقم موبايل عراقي صحيح، مثل 07801234567";
    }
    setContactErrors(errs);
    if (Object.keys(errs).length) return;
    setIssuing(true);
    setBanner(null);
    dirty.current = true;
    const id = await persist();
    if (!id) return setIssuing(false);
    const res = await issueContract(id, { name: contactName, phone: contactPhone });
    setIssuing(false);
    if (!res.ok) return setBanner(res.error);
    if (res.contactErrors) return setContactErrors(res.contactErrors);
    if (res.issues?.length) return setBanner(`باقي ${res.issues.length} نقطة غير محسومة.`);
    router.replace(`/contracts/${id}?issued=${res.version ?? 1}`);
  }

  const house = isHouse(data);
  const sectionLabel = (key: SectionKey, label: string) => (house && key === "items" ? "مواصفات البناء" : label);

  return (
    <div>
      {house ? <HouseTypePicker data={data} update={update} /> : <StepType data={data} update={update} />}

      {data.type && (
        <>
          <nav aria-label="أقسام العقد" className="sticky top-[4.25rem] z-20 -mx-6 mt-10 flex gap-2 overflow-x-auto border-y border-line bg-white/95 px-6 py-3 backdrop-blur">
            {sections
              .filter((s) => s.key !== "type" && !(house && s.key === "scope"))
              .map((s, n) => {
                const c = countFor(s.key);
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => jump(`sec-${s.key}`)}
                    className="flex shrink-0 items-center gap-1.5 rounded-sm border border-line bg-white px-3 py-1.5 text-xs text-muted transition-colors hover:border-primary hover:text-charcoal"
                  >
                    <span className="tabular-nums text-accent-text">{String(n + 1).padStart(2, "0")}</span>
                    {sectionLabel(s.key, s.label)}
                    {s.key !== "review" &&
                      (c ? (
                        <span className={`rounded-full px-1.5 text-xs font-semibold ${showMissing ? "bg-danger/10 text-danger" : "bg-sand text-muted"}`}>{c}</span>
                      ) : (
                        <CheckCircle2 aria-label="مكتمل" className="size-3.5 text-gold-ink" />
                      ))}
                  </button>
                );
              })}
          </nav>

          <div className="space-y-14">
            <Section k="parties">
              <StepParties data={data} update={update} show={show} />
            </Section>
            {!house && (
              <Section k="scope">
                <StepScope data={data} update={update} show={show} />
              </Section>
            )}
            <Section k="items">
              {house ? <HouseItems data={data} update={update} show={show} /> : <StepItems data={data} update={update} show={show} showMissing={showMissing} />}
            </Section>
            <Section k="money">
              <StepMoney data={data} update={update} show={show} />
            </Section>
            <Section k="clauses">
              <StepClauses data={data} update={update} show={show} />
              <div className={`${card} mt-4 p-5`}>
                <h3 className="text-sm font-semibold text-charcoal">الشروط الفنية العامة (تدخل كل عقد)</h3>
                <ol className="mt-2 list-decimal space-y-1 ps-5 text-xs leading-6 text-muted">
                  {conditionsFor(data).map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ol>
              </div>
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
            <p role="alert" className="mt-6 flex items-start gap-2 border border-danger/30 bg-danger-soft p-4 text-sm text-danger rounded-lg">
              <AlertCircle className="mt-0.5 size-4 shrink-0" /> {banner}
            </p>
          )}

          <div className="sticky bottom-0 z-10 -mx-6 mt-10 flex flex-col-reverse gap-3 border-t border-line bg-white/95 px-6 py-4 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3 text-xs text-muted" aria-live="polite">
              {save.status === "saving" && (
                <>
                  <Loader2 className="size-3.5 animate-spin" /> جارٍ الحفظ…
                </>
              )}
              {save.status === "saved" && (
                <>
                  <CheckCircle2 className="size-3.5 text-gold-ink" /> حُفظت المسودة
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

function Section({ k, children }: { k: SectionKey; children: ReactNode }) {
  return (
    <div id={`sec-${k}`} className="scroll-mt-36 border-t border-line pt-10">
      {children}
    </div>
  );
}

/* ───────────── نوع العقد ───────────── */

export function StepType({ data, update }: { data: SpecData; update: Update }) {
  const tender = useTender();
  return (
    <section>
      <StepIntro title="نوع العقد" text="كل نوع يعرض فقرات العمل المناسبة له. يمكنكم دائماً إضافة فقرات أو مجموعات أخرى." />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {specTypes.map((t) => {
          const active = data.type === t.value;
          return (
            <button
              key={t.value}
              type="button"
              aria-pressed={active}
              onClick={() => update((d) => void (d.type = t.value as SpecType))}
              className={`flex flex-col items-start gap-2 rounded-lg border p-5 text-start transition-colors ${active ? "border-primary bg-primary text-white" : "border-line bg-white hover:border-gray/50"}`}
            >
              <span className="text-base font-bold">{t.label}</span>
              <span className={`text-sm leading-7 ${active ? "text-white/80" : "text-muted"}`}>{t.description}</span>
              <span className={`text-xs ${active ? "text-white/70" : "text-muted"}`}>
                الطرف الأول: {t.first} · الطرف الثاني: {t.second}
              </span>
            </button>
          );
        })}
      </div>
      {tender ? (
        <div className="mt-6 border border-line bg-sand p-5 text-sm leading-7 text-muted rounded-lg">
          أجب عن أسئلة «هل توجد…؟» ثم عن سؤال كل فقرة عمل. هذه الإجابات هي المواصفات التي يسعّر عليها المقاولون، وتُنقل كما هي إلى عقد المقاولة بعد اختيار العرض. الفقرة التي لا تخص مشروعك علّمها «غير منطبقة».
        </div>
      ) : (
      <div className="mt-8 border border-line bg-sand p-5 text-sm leading-7 text-muted rounded-lg">
        <p className="font-semibold text-charcoal">شلون يُبنى العقد؟</p>
        <p className="mt-1">
          العقد يتكون من فقرات عمل. كل فقرة فيها سؤال واضح (مثلاً: ما نوع الطابوق المعتمد؟). يجيب الطرف الأول، ثم يوافق الطرف الثاني أو يقترح تعديلاً، وتُكتب المواصفة النهائية المتفق
          عليها. الطرفان يعبئان معاً على هذا الجهاز.
        </p>
        <p className="mt-1">لا يصدر العقد مع وجود فقرة إلزامية غير محسومة. المنصة ليست طرفاً في العقد ولا تراجع محتواه، والقيم الفنية تستند إلى تصميمكم ومواصفاتكم والكود المعتمد.</p>
      </div>
      )}
    </section>
  );
}

/* ───────────── الأطراف والمشروع ───────────── */

function StepParties({ data, update, show }: { data: SpecData; update: Update; show: (p: string) => boolean }) {
  const info = specTypeInfo(data.type)!;
  const party = (k: "first" | "second", title: string, role: string) => {
    const p = data.parties[k];
    const set = (field: keyof Party) => (v: string) => update((d) => void (d.parties[k][field] = v));
    return (
      <fieldset className={`${card} p-5`}>
        <legend className="px-1 text-sm font-bold text-charcoal">
          {title} <span className="font-normal text-muted">({role})</span>
        </legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Labeled id={`${k}-name`} label="الاسم الكامل أو اسم الشركة" missing={show(`parties.${k}.name`)}>
            <TextInput id={`${k}-name`} value={p.name} onChange={set("name")} missing={show(`parties.${k}.name`)} />
          </Labeled>
          <Labeled id={`${k}-id`} label="رقم البطاقة الوطنية" optional>
            <TextInput id={`${k}-id`} value={p.idNumber} onChange={set("idNumber")} dir="ltr" />
          </Labeled>
          {k === "second" && (
            <Labeled id={`${k}-license`} label="هوية المقاول أو إجازة المقاولة" optional>
              <TextInput id={`${k}-license`} value={p.license} onChange={set("license")} />
            </Labeled>
          )}
          <Labeled id={`${k}-address`} label="العنوان" missing={show(`parties.${k}.address`)}>
            <TextInput id={`${k}-address`} value={p.address} onChange={set("address")} missing={show(`parties.${k}.address`)} />
          </Labeled>
          <Labeled id={`${k}-phone`} label="رقم الهاتف" optional>
            <TextInput id={`${k}-phone`} value={p.phone} onChange={set("phone")} dir="ltr" inputMode="tel" />
          </Labeled>
          <Labeled id={`${k}-rep`} label="يمثله" optional>
            <TextInput id={`${k}-rep`} value={p.representative} onChange={set("representative")} />
          </Labeled>
        </div>
      </fieldset>
    );
  };
  const proj = (field: keyof SpecData["project"]) => (v: string) => update((d) => void (d.project[field] = v));
  return (
    <section className="space-y-6">
      <StepIntro title="الأطراف والمشروع" text="تظهر هذه البيانات في الصفحة الأولى من العقد." />
      <div className="max-w-xs">
        <Labeled id="contract-date" label="تاريخ تحرير العقد" missing={show("contractDate")}>
          <TextInput id="contract-date" type="date" value={data.contractDate} onChange={(v) => update((d) => void (d.contractDate = v))} missing={show("contractDate")} />
        </Labeled>
      </div>
      {party("first", "الطرف الأول", info.first)}
      {party("second", "الطرف الثاني", info.second)}
      <fieldset className={`${card} p-5`}>
        <legend className="px-1 text-sm font-bold text-charcoal">المشروع</legend>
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
            <TextInput id="p-plot" value={data.project.plot} onChange={proj("plot")} />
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
            <TextInput id="p-floors" value={data.project.floors} onChange={proj("floors")} />
          </Labeled>
          <Labeled id="p-area" label="المساحة (م²)" optional>
            <TextInput id="p-area" value={data.project.area} onChange={proj("area")} inputMode="numeric" dir="ltr" />
          </Labeled>
          <Labeled id="p-name" label="اسم المشروع" optional>
            <TextInput id="p-name" value={data.project.name} onChange={proj("name")} />
          </Labeled>
          {data.type === "subcontract" && (
            <Labeled id="p-main" label="العقد الرئيسي (رقمه أو أطرافه)" optional>
              <TextInput id="p-main" value={data.project.mainContract} onChange={proj("mainContract")} />
            </Labeled>
          )}
        </div>
      </fieldset>
    </section>
  );
}

/* ───────────── الأعمال المشمولة ───────────── */

export function StepScope({ data, update, show }: { data: SpecData; update: Update; show: (p: string) => boolean }) {
  const info = specTypeInfo(data.type)!;
  const groups = groupsForType(data.type).filter((g) => !g.always);
  const setHas = (key: string, v: boolean) => update((d) => void (d.groups[key] = { ...(d.groups[key] ?? {}), has: v }));
  const setSub = (key: string, sub: string, v: boolean) =>
    update((d) => {
      const gs = (d.groups[key] ??= {});
      gs.subs = { ...(gs.subs ?? {}), [sub]: v };
    });

  return (
    <section className="space-y-5">
      <StepIntro
        title="الأعمال المشمولة"
        text={
          info.pick
            ? "اختاروا الاختصاصات التي يشملها هذا العقد. تظهر فقرات كل اختصاص في القسم التالي."
            : "أجيبوا عن كل سؤال. «نعم» تُظهر فقرات العمل التفصيلية، و«لا» تُخفيها ولا تظهر في العقد."
        }
      />
      {info.pick && (
        <>
          {show("groups") && <p className="text-xs font-medium text-danger">اختاروا اختصاصاً واحداً على الأقل.</p>}
          <div className="flex flex-wrap gap-2">
            {groups.map((g) => {
              const on = data.groups[g.key]?.has === true;
              return (
                <button
                  key={g.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setHas(g.key, !on)}
                  className={`rounded-sm border px-3 py-2 text-sm transition-colors ${on ? "border-primary bg-primary text-white" : "border-line bg-white text-charcoal hover:border-gray/50"}`}
                >
                  {on ? "✓ " : "+ "}
                  {g.label}
                </button>
              );
            })}
          </div>
          <Labeled id="scope-note" label="وصف الأعمال باختصار" optional>
            <TextArea id="scope-note" value={data.scopeNote} onChange={(v) => update((d) => void (d.scopeNote = v))} placeholder="مثلاً: تنفيذ أعمال الكهرباء الداخلية للطابقين الأرضي والأول" />
          </Labeled>
        </>
      )}
      <div className={card}>
        <ul className="divide-y divide-line">
          {groups
            .filter((g) => !info.pick || data.groups[g.key]?.has === true)
            .map((g) => {
              const gs = data.groups[g.key];
              return (
                <li key={g.key} className="px-5 py-3">
                  {!info.pick && (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-sm font-medium text-charcoal">{g.gate}</p>
                      <YesNo label={g.gate} value={gs?.has} onChange={(v) => setHas(g.key, v)} missing={show(`groups.${g.key}.has`)} />
                    </div>
                  )}
                  {info.pick && <p className="text-sm font-semibold text-charcoal">{g.label}</p>}
                  {gs?.has === true && g.subs?.length ? (
                    <ul className="mt-3 space-y-2 border-s-2 border-ies-gold/50 ps-4">
                      {g.subs.map((s) => (
                        <li key={s.key} className="flex flex-wrap items-center justify-between gap-3">
                          <span className="text-sm text-charcoal">{s.question}</span>
                          <YesNo label={s.question} value={gs.subs?.[s.key]} onChange={(v) => setSub(g.key, s.key, v)} missing={show(`groups.${g.key}.subs.${s.key}`)} />
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          {data.customGroups.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <TextInput
                  value={c.label}
                  placeholder="اسم المجموعة المضافة"
                  missing={show(`customGroups.${c.id}`)}
                  onChange={(v) => update((d) => void (d.customGroups.find((x) => x.id === c.id)!.label = v))}
                />
              </div>
              <button
                type="button"
                className={btn.ghost}
                aria-label="إزالة المجموعة"
                onClick={() =>
                  update((d) => {
                    d.customGroups = d.customGroups.filter((x) => x.id !== c.id);
                    d.customItems = d.customItems.filter((x) => x.group !== c.id);
                  })
                }
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
        <div className="border-t border-line px-5 py-2.5">
          <button type="button" className={btn.ghost} onClick={() => update((d) => void d.customGroups.push({ id: `cg_${newId()}` }))}>
            <Plus className="size-4" /> إضافة مجموعة أعمال أخرى
          </button>
        </div>
      </div>
    </section>
  );
}

/* ───────────── فقرات العمل ───────────── */

export function StepItems({ data, update, show, showMissing }: { data: SpecData; update: Update; show: (p: string) => boolean; showMissing: boolean }) {
  const tender = useTender();
  const groups = activeGroups(data);
  const counts = statusCounts(data);
  const keys = (Object.keys(statusInfo) as ItemStatusKey[]).filter((k) => !tender || !["proposal", "agreed"].includes(k));
  const setItem = (id: string, fn: (s: ItemState) => void) =>
    update((d) => {
      const s = (d.items[id] ??= {});
      fn(s);
    });
  return (
    <section className="space-y-4">
      <StepIntro
        title="فقرات العمل"
        text={
          tender
            ? "أجب عن سؤال كل فقرة بما تريده في مشروعك. الفقرة التي لا تخص مشروعك علّمها «غير منطبقة»، وإذا لم تكن متأكداً علّمها «تحتاج مراجعة فنية» ليراجعها فريق المنصة. النصوص الرمادية أمثلة فقط."
            : "لكل فقرة: يجيب الطرف الأول، ثم يضغط الطرف الثاني «موافق» أو يقترح تعديلاً. الفقرة التي لا تخص مشروعكم علّموها «غير منطبقة». النصوص الرمادية أمثلة فقط ولا تدخل العقد."
        }
      />
      <div className="flex flex-wrap gap-2 text-xs">
        {keys.map((k) => (
          <span key={k} className={`rounded-sm px-2 py-1 ${toneClass[statusTone(k, tender)]}`}>
            {statusLabel(k, tender)}: {counts[k]}
          </span>
        ))}
      </div>
      {groups.map((g, gi) => (
        <GroupCard key={g.key} group={g} index={gi} data={data} update={update} setItem={setItem} show={show} showMissing={showMissing} />
      ))}
    </section>
  );
}

function GroupCard({
  group: g,
  index,
  data,
  update,
  setItem,
  show,
  showMissing,
}: {
  group: ActiveGroup;
  index: number;
  data: SpecData;
  update: Update;
  setItem: (id: string, fn: (s: ItemState) => void) => void;
  show: (p: string) => boolean;
  showMissing: boolean;
}) {
  const tender = useTender();
  const [open, setOpen] = useState(index === 0);
  const gs = data.groups[g.key];
  const agreed = g.items.filter((i) => i.status === (tender ? "awaiting" : "agreed")).length;
  const blocking = g.items.filter((i) => blockingStatus(i, tender)).length;
  const needsResp = !g.def?.always;
  const info = specTypeInfo(data.type);
  const role = (label: string) => (info ? label.replace("الطرف الأول", `الطرف الأول (${info.first})`).replace("الطرف الثاني", `الطرف الثاني (${info.second})`) : label);
  const setGroup = (fn: (s: NonNullable<SpecData["groups"][string]>) => void) => update((d) => fn((d.groups[g.key] ??= {})));

  return (
    <div id={`grp-${g.key}`} className={`${card} scroll-mt-36`}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 bg-sand px-5 py-4 text-start">
        <span className="text-sm font-bold text-charcoal">
          <span className="me-2 tabular-nums text-accent-text">{index + 1}</span>
          {g.label}
        </span>
        <span className="flex items-center gap-3 text-xs">
          <span className="text-muted">
            {tender ? "تمت الإجابة" : "متفق عليها"} {agreed} من {g.items.length}
          </span>
          {blocking > 0 && <span className={`font-semibold ${showMissing ? "text-danger" : "text-muted"}`}>غير محسومة {blocking}</span>}
          <ChevronDown className={`size-4 text-muted transition-transform ${open ? "rotate-180" : ""}`} />
        </span>
      </button>
      {open && (
        <div className="space-y-3 p-4 sm:p-5">
          {needsResp && (
            <div className="grid gap-4 border border-line p-4 sm:grid-cols-2 rounded-lg">
              <Labeled label="مسؤولية توفير المواد لهذه المجموعة" missing={show(`groups.${g.key}.supply`)}>
                <Choice
                  label="مسؤولية توفير المواد"
                  value={gs?.supply}
                  missing={show(`groups.${g.key}.supply`)}
                  options={Object.entries(supplyLabels).map(([value, label]) => ({ value: value as "first", label: role(label) }))}
                  onChange={(v) => setGroup((s) => void (s.supply = v))}
                />
              </Labeled>
              <Labeled label="مسؤولية التنفيذ" missing={show(`groups.${g.key}.exec`) || show(`groups.${g.key}.execOther`)}>
                <Choice
                  label="مسؤولية التنفيذ"
                  value={gs?.exec}
                  missing={show(`groups.${g.key}.exec`)}
                  options={Object.entries(execLabels).map(([value, label]) => ({ value: value as "second", label: role(label) }))}
                  onChange={(v) => setGroup((s) => void (s.exec = v))}
                />
                {gs?.exec === "other" && (
                  <div className="mt-2">
                    <TextInput value={gs.execOther} placeholder="اسم الجهة المختصة" missing={show(`groups.${g.key}.execOther`)} onChange={(v) => setGroup((s) => void (s.execOther = v))} />
                  </div>
                )}
              </Labeled>
            </div>
          )}
          {g.items.map((i, ii) => (
            <ItemCard key={i.id} item={i} number={`${index + 1}-${ii + 1}`} data={data} update={update} setItem={setItem} showMissing={showMissing} />
          ))}
          <button type="button" className={btn.ghost} onClick={() => update((d) => void d.customItems.push({ id: `ci_${newId()}`, group: g.key }))}>
            <Plus className="size-4" /> إضافة فقرة في «{g.label}»
          </button>
        </div>
      )}
    </div>
  );
}

const blockingStatus = (i: ActiveItem, tender: boolean) => (tender ? false : ["review", "proposal", "awaiting"].includes(i.status)) || (i.required && i.status === "unanswered");

function ItemCard({
  item: i,
  number,
  data,
  update,
  setItem,
  showMissing,
}: {
  item: ActiveItem;
  number: string;
  data: SpecData;
  update: Update;
  setItem: (id: string, fn: (s: ItemState) => void) => void;
  showMissing: boolean;
}) {
  const tender = useTender();
  const [open, setOpen] = useState(false);
  const s = i.state;
  const red = showMissing && blockingStatus(i, tender);
  const off = i.status === "na" || i.status === "excluded";
  const custom = i.custom ? data.customItems.find((c) => c.id === i.id) : undefined;
  const fid = `it-${i.id.replace(/[^\w-]/g, "-")}`;

  return (
    <div className={`border ${red ? "border-danger/50" : "border-line"} bg-white`} data-item={i.id}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-start justify-between gap-3 px-4 py-3 text-start">
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-charcoal">
            <span className="ml-2 inline-block tabular-nums text-accent-text" dir="ltr">
              {number}
            </span>
            {i.title}
            {i.required && <span className="ms-2 text-xs font-medium text-muted">إلزامية</span>}
          </span>
          {!open && i.question && <span className="mt-0.5 block truncate text-xs text-muted">{i.question}</span>}
        </span>
        <span className={`shrink-0 rounded-sm px-2 py-0.5 text-xs font-medium ${toneClass[statusTone(i.status, tender)]}`}>{statusLabel(i.status, tender)}</span>
      </button>
      {open && (
        <div className="space-y-4 border-t border-line px-4 py-4">
          {custom && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Labeled id={`${fid}-title`} label="عنوان الفقرة">
                <TextInput id={`${fid}-title`} value={custom.title} onChange={(v) => update((d) => void (d.customItems.find((c) => c.id === i.id)!.title = v))} />
              </Labeled>
              <Labeled id={`${fid}-q`} label="السؤال للطرفين">
                <TextInput id={`${fid}-q`} value={custom.question} onChange={(v) => update((d) => void (d.customItems.find((c) => c.id === i.id)!.question = v))} />
              </Labeled>
            </div>
          )}
          {!custom && <p className="text-sm font-medium leading-7 text-charcoal">{i.question}</p>}

          {!off && (
            <>
              <Labeled id={`${fid}-first`} label={tender ? "المواصفة المطلوبة (إجابة صاحب العمل)" : "إجابة الطرف الأول"}>
                <TextArea
                  id={`${fid}-first`}
                  value={s.first}
                  placeholder={i.hint ?? "اكتبوا التفاصيل كما اتفقتم عليها"}
                  onChange={(v) =>
                    setItem(i.id, (x) => {
                      x.first = v;
                      if (x.second === "agree") x.second = undefined;
                      x.final = undefined;
                    })
                  }
                  missing={showMissing && i.status === "unanswered" && i.required}
                />
              </Labeled>

              {!tender && s.first?.trim() && (
                <div className="border-s-2 border-ies-gold/60 ps-4">
                  <p className="mb-2 text-sm font-medium text-charcoal">رد الطرف الثاني</p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      aria-pressed={s.second === "agree"}
                      onClick={() =>
                        setItem(i.id, (x) => {
                          x.second = "agree";
                          x.final = x.first;
                        })
                      }
                      className={`rounded-sm border px-3 py-1.5 text-sm ${s.second === "agree" ? "border-primary bg-primary text-white" : "border-line bg-white text-charcoal"}`}
                    >
                      موافق
                    </button>
                    <button
                      type="button"
                      aria-pressed={s.second === "propose"}
                      onClick={() =>
                        setItem(i.id, (x) => {
                          x.second = "propose";
                          x.final = undefined;
                        })
                      }
                      className={`rounded-sm border px-3 py-1.5 text-sm ${s.second === "propose" ? "border-danger bg-danger/10 text-danger" : "border-line bg-white text-charcoal"}`}
                    >
                      اقتراح تعديل
                    </button>
                  </div>
                  {s.second === "propose" && (
                    <div className="mt-3 space-y-2">
                      <TextArea id={`${fid}-proposal`} value={s.proposal} placeholder="التعديل الذي يقترحه الطرف الثاني" onChange={(v) => setItem(i.id, (x) => void (x.proposal = v))} />
                      <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                        <button
                          type="button"
                          disabled={!s.proposal?.trim()}
                          className={btn.outline}
                          onClick={() =>
                            setItem(i.id, (x) => {
                              x.final = x.proposal;
                              x.second = "agree";
                            })
                          }
                        >
                          الطرف الأول يعتمد الاقتراح
                        </button>
                        أو عدّلوا إجابة الطرف الأول ليوافق عليها الطرف الثاني من جديد.
                      </div>
                    </div>
                  )}
                </div>
              )}

              {!tender && i.status === "agreed" && (
                <div className="border border-ies-gold/50 bg-ies-gold/5 p-3 rounded-lg">
                  <p className="text-xs font-semibold text-charcoal">المواصفة النهائية المتفق عليها</p>
                  <p className="mt-1 whitespace-pre-line text-sm leading-7 text-charcoal">{s.final}</p>
                </div>
              )}

              {(
                <details className="group">
                  <summary className="cursor-pointer text-xs font-medium text-muted hover:text-charcoal">تفاصيل إضافية (اختيارية)</summary>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {i.details.map((k) => (
                      <Labeled key={k} id={`${fid}-${k}`} label={detailLabels[k]}>
                        <TextArea id={`${fid}-${k}`} rows={1} value={s.details?.[k]} onChange={(v) => setItem(i.id, (x) => void (x.details = { ...(x.details ?? {}), [k]: v }))} />
                      </Labeled>
                    ))}
                    <Labeled id={`${fid}-notes`} label="ملاحظات">
                      <TextArea id={`${fid}-notes`} rows={1} value={s.notes} onChange={(v) => setItem(i.id, (x) => void (x.notes = v))} />
                    </Labeled>
                  </div>
                </details>
              )}
            </>
          )}

          <div className="flex flex-wrap items-center gap-4 border-t border-line pt-3 text-xs text-muted">
            {(
              [
                ["na", "غير منطبقة على مشروعنا"],
                ["excluded", "غير مشمولة بهذا العقد"],
                ["review", "تحتاج مراجعة فنية"],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  className="size-4 accent-charcoal"
                  checked={!!s[k]}
                  onChange={(e) =>
                    setItem(i.id, (x) => {
                      x.na = x.excluded = x.review = false;
                      x[k] = e.target.checked;
                    })
                  }
                />
                {label}
              </label>
            ))}
            {custom && (
              <button
                type="button"
                className="ms-auto inline-flex items-center gap-1 hover:text-danger"
                onClick={() =>
                  update((d) => {
                    d.customItems = d.customItems.filter((c) => c.id !== i.id);
                    delete d.items[i.id];
                  })
                }
              >
                <Trash2 className="size-3.5" /> حذف الفقرة المضافة
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ───────────── المراجعة والإصدار ───────────── */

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
  data: SpecData;
  update: Update;
  issues: Issue[];
  jump: (target: string) => void;
  contact: Props["contact"];
  contactName: string;
  setContactName: (v: string) => void;
  contactPhone: string;
  setContactPhone: (v: string) => void;
  contactErrors: Record<string, string>;
}) {
  const house = isHouse(data);
  const counts = statusCounts(data);
  const warnings = specWarnings(data);
  const bySection = sections
    .map((s) => ({ ...s, label: house && s.key === "items" ? "مواصفات البناء" : s.label, items: issues.filter((i) => i.section === s.key) }))
    .filter((s) => s.items.length);
  const houseMissing = issues.filter((i) => i.section === "items").length;
  const [annex, setAnnex] = useState("");
  const addAnnex = (a: string) => {
    const v = a.trim();
    if (v && !data.annexes.includes(v)) update((d) => void d.annexes.push(v));
  };

  return (
    <section className="space-y-6">
      <StepIntro title="المراجعة والإصدار" text="عاينوا العقد بصيغته النهائية ثم أصدروه كملف PDF واحد. لا يظهر في العقد إلا ما اتُّفق عليه." />
      {house ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Stat label="فقرات مواصفات البناء الناقصة" value={houseMissing} danger={houseMissing > 0} />
          <Stat label="نقاط غير محسومة في العقد كله" value={issues.length} danger={issues.length > 0} />
        </div>
      ) : (
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="فقرات متفق عليها" value={counts.agreed} />
        <Stat label="بانتظار الطرف الثاني" value={counts.awaiting} danger={counts.awaiting > 0} />
        <Stat label="اقتراحات تعديل / مراجعة فنية" value={counts.proposal + counts.review} danger={counts.proposal + counts.review > 0} />
        <Stat label="غير منطبقة أو غير مشمولة" value={counts.na + counts.excluded} />
      </div>
      )}

      {bySection.length ? (
        <div className="border border-danger/30 bg-danger-soft p-5 rounded-lg">
          <p className="text-sm font-bold text-danger">نقاط غير محسومة ({issues.length}) — لا يصدر العقد قبل حسمها</p>
          <div className="mt-3 space-y-4">
            {bySection.map((s) => (
              <div key={s.key}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-charcoal">{s.label}</p>
                  <button type="button" className="text-xs font-medium text-charcoal underline underline-offset-4" onClick={() => jump(`sec-${s.key}`)}>
                    انتقال
                  </button>
                </div>
                <ul className="mt-1 list-disc space-y-0.5 ps-5 text-xs leading-6 text-muted">
                  {s.items.slice(0, 15).map((i) => (
                    <li key={i.path}>{i.message}</li>
                  ))}
                  {s.items.length > 15 && <li>و{s.items.length - 15} نقاط أخرى</li>}
                </ul>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <p className="flex items-center gap-2 border border-line bg-sand p-4 text-sm text-charcoal rounded-lg">
          <CheckCircle2 className="size-4 text-gold-ink" /> كل النقاط الإلزامية محسومة. العقد جاهز للإصدار.
        </p>
      )}

      {warnings.map((w) => (
        <p key={w} className="flex items-start gap-2 border border-ies-gold/40 bg-ies-gold/5 p-4 text-sm text-charcoal rounded-lg">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-gold-ink" /> {w}
        </p>
      ))}

      <div className={`${card} p-5`}>
        <h3 className="text-sm font-semibold text-charcoal">المرفقات والملاحق</h3>
        <p className="mt-1 text-xs text-muted">تُذكر أسماؤها في العقد وتُرفق ورقياً عند التوقيع.</p>
        <ul className="mt-3 space-y-2">
          {data.annexes.map((a, n) => (
            <li key={a} className="flex items-center justify-between gap-2 border border-line px-3 py-2 text-sm">
              <span>
                {n + 1}. {a}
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
              <button key={s} type="button" onClick={() => addAnnex(s)} className="rounded-sm border border-dashed border-gray/50 px-2.5 py-1 text-xs text-muted hover:border-primary hover:text-charcoal">
                + {s}
              </button>
            ))}
        </div>
        <div className="mt-3 flex gap-2">
          <div className="flex-1">
            <TextInput value={annex} onChange={setAnnex} placeholder="مرفق آخر" />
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

      <div className={`${card} p-5`}>
        <Labeled label="خانات توقيع لشاهدين؟">
          <YesNo label="خانات الشهود" value={data.options.witnesses ?? false} onChange={(v) => update((d) => void (d.options.witnesses = v))} />
        </Labeled>
      </div>

      <div className={`${card} p-5`}>
        <h3 className="text-sm font-semibold text-charcoal">بيانات من يُصدر العقد</h3>
        <p className="mt-1 text-xs text-muted">لحفظ العقد في حسابك والرجوع إليه. لا يظهر رقمك في العقد إلا إذا كتبته في بيانات أحد الطرفين.</p>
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

      <p className="text-xs leading-6 text-muted">المنصة ليست طرفاً في هذا العقد ولا تراجع محتواه. يُنصح بمراجعته مع مهندس أو محامٍ قبل التوقيع.</p>
    </section>
  );
}

function Stat({ label, value, danger }: { label: string; value: number; danger?: boolean }) {
  return (
    <div className="ies-card p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${danger ? "text-danger" : "text-charcoal"}`}>{value}</p>
    </div>
  );
}
