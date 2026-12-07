"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, ArrowRight, Calculator, FileText, Link2, Loader2, Plus, RotateCcw, Trash2 } from "lucide-react";
import { btn, inputClass, labelClass } from "@/components/ui/controls";
import { computeTakeoff } from "@/lib/takeoff/engine";
import {
  defaultInput,
  floorName,
  MAX_CUSTOM,
  MAX_FLOORS,
  newCustom,
  newFloor,
  normalizeInput,
  options,
  totalArea,
  validateInput,
  wallThickness,
  type InputIssue,
  type Num as NumT,
  type TakeoffInput,
} from "@/lib/takeoff/input";
import type { Rate } from "@/lib/takeoff/rates";
import { groupKeys, groupTitles, units, type GroupKey } from "@/lib/takeoff/types";
import { issueEstimate } from "@/lib/actions/takeoff";
import { BasisBadge, BasisLegend, DerivedTable, fmtQ, GroupsView, MaterialsTable, NotesLists, SpacesBreakdown } from "./Results";
import PlanSpaces from "./PlanSpaces";

const DRAFT_KEY = "takeoff-estimate-draft-v1";

const steps = [
  { key: "project", title: "المشروع والطوابق" },
  { key: "plan", title: "المخطط المعماري والفضاءات" },
  { key: "groups", title: "مجموعات الحصر" },
  { key: "summary", title: "الملخص والإصدار" },
] as const;
const SUMMARY = steps.length - 1;
/** مسارات أخطاء كل مرحلة (للتنقل بين المراحل) */
const stepPaths = [["floors"], ["plan", "spaces"]];
const blocks = (i: number, issues: InputIssue[]) => issues.some((x) => (stepPaths[i] ?? []).some((p) => x.path.startsWith(p)));

/* ───────────── عناصر الإدخال ───────────── */

const toNum = (s: string): NumT => {
  const t = s.replace(/[٠-٩]/g, (c) => String("٠١٢٣٤٥٦٧٨٩".indexOf(c))).replace(/[٫,]/g, ".").trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

function Num({
  id,
  label,
  value,
  onChange,
  unit,
  placeholder,
  hint,
  error,
  optional,
}: {
  id: string;
  label: string;
  value: NumT;
  onChange: (v: NumT) => void;
  unit?: string;
  placeholder?: string;
  hint?: string;
  error?: string;
  optional?: boolean;
}) {
  const [txt, setTxt] = useState(value === null ? "" : String(value));
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
        {optional && <span className="ms-1.5 text-xs font-normal text-muted">(اختياري)</span>}
      </label>
      <div className="relative">
        <input
          id={id}
          inputMode="decimal"
          dir="ltr"
          value={txt}
          placeholder={placeholder}
          aria-invalid={!!error}
          aria-describedby={error || hint ? `${id}-msg` : undefined}
          onChange={(e) => {
            setTxt(e.target.value);
            onChange(toNum(e.target.value));
          }}
          className={`${inputClass(!!error)} text-right ${unit ? "pl-12" : ""}`}
        />
        {unit && <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-muted">{unit}</span>}
      </div>
      {(error || hint) && (
        <p id={`${id}-msg`} className={`mt-1 text-xs leading-5 ${error ? "text-danger" : "text-muted"}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

function Text({ id, label, value, onChange, placeholder, error, optional }: { id: string; label: string; value: string; onChange: (v: string) => void; placeholder?: string; error?: string; optional?: boolean }) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
        {optional && <span className="ms-1.5 text-xs font-normal text-muted">(اختياري)</span>}
      </label>
      <input id={id} value={value} placeholder={placeholder} aria-invalid={!!error} onChange={(e) => onChange(e.target.value)} className={inputClass(!!error)} />
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}

function Choice<T extends string>({ name, label, value, list, onChange }: { name: string; label: string; value: T; list: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <fieldset>
      <legend className={labelClass}>{label}</legend>
      <div className="flex flex-wrap gap-2">
        {list.map(([v, l]) => (
          <label key={v} className="cursor-pointer">
            <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} className="peer sr-only" />
            <span className="inline-block rounded-sm border border-charcoal/15 bg-white px-3 py-2 text-sm text-charcoal transition-colors peer-checked:border-gold peer-checked:bg-sand peer-checked:font-semibold peer-focus-visible:ring-2 peer-focus-visible:ring-gold/40 hover:border-gold">
              {l}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Toggle({ id, label, checked, onChange, hint }: { id: string; label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-3 py-1">
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden
        className="relative mt-0.5 h-5 w-9 shrink-0 rounded-full border border-charcoal/20 bg-white transition-colors peer-checked:border-gold peer-checked:bg-gold peer-focus-visible:ring-2 peer-focus-visible:ring-gold/40 after:absolute after:top-0.5 after:size-3.5 after:rounded-full after:bg-charcoal/40 after:transition-all after:content-[''] after:start-0.5 peer-checked:after:start-[18px] peer-checked:after:bg-white"
      />
      <span>
        <span className="text-sm text-charcoal">{label}</span>
        {hint && <span className="block text-xs leading-5 text-muted">{hint}</span>}
      </span>
    </label>
  );
}

const cardTone = {
  none: { box: "border-charcoal/10", head: "border-charcoal/10", title: "text-charcoal", bar: "bg-gold" },
  input: { box: "border-info/25", head: "border-info/20 bg-info-soft", title: "text-info", bar: "bg-info" },
  svc: { box: "border-svc/25", head: "border-svc/20 bg-svc-soft", title: "text-svc", bar: "bg-svc" },
};

function Card({ title, linked, children, tone = "none" }: { title: string; linked?: string[]; children: React.ReactNode; tone?: keyof typeof cardTone }) {
  const t = cardTone[tone];
  return (
    <section className={`border bg-white ${t.box}`}>
      <header className={`flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3.5 ${t.head}`}>
        <h3 className={`flex items-center gap-2 text-sm font-bold ${t.title}`}>
          <span aria-hidden className={`h-4 w-1 ${t.bar}`} />
          {title}
        </h3>
        {linked && linked.length > 0 && (
          <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
            <Link2 aria-hidden className="size-3.5" />
            يستخدم: {linked.join(" · ")}
          </p>
        )}
      </header>
      <div className="grid gap-5 p-5 sm:grid-cols-2">{children}</div>
    </section>
  );
}

const Full = ({ children }: { children: React.ReactNode }) => <div className="sm:col-span-2">{children}</div>;

/* ───────────── الحاسبة ───────────── */

export default function Estimator({ rates, initial, governorates, aiEnabled }: { rates: Rate[]; initial: TakeoffInput | null; governorates: string[]; aiEnabled: boolean }) {
  const router = useRouter();
  const [d, setD] = useState<TakeoffInput>(() => initial ?? defaultInput());
  const [formKey, setFormKey] = useState(0);
  const [step, setStep] = useState(0);
  const [attempt, setAttempt] = useState<null | "steps" | "issue">(null);
  const [serverIssues, setServerIssues] = useState<InputIssue[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const loaded = useRef(!!initial);
  const topRef = useRef<HTMLDivElement>(null);

  // استرجاع المسودة المحفوظة في هذا المتصفح (مرة واحدة)
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- تحميل لمرة واحدة من التخزين المحلي بعد التركيب
        setD(normalizeInput(JSON.parse(raw)));
        setFormKey((k) => k + 1);
      }
    } catch {
      /* تجاهل مسودة تالفة */
    }
  }, []);
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
      } catch {
        /* التخزين غير متاح */
      }
    }, 400);
    return () => clearTimeout(t);
  }, [d]);

  // إعادة الحساب الفورية عند أي تعديل
  const result = useMemo(() => computeTakeoff(d, rates), [d, rates]);
  const rateNames = useMemo(() => Object.fromEntries(rates.map((r) => [r.key, r.name])), [rates]);
  const items = useMemo(() => result.groups.flatMap((g) => g.items), [result]);
  const auto = (id: string) => {
    const it = items.find((i) => i.id === id);
    return it && it.basis !== "measured" && it.qty !== null ? `تلقائي: ${fmtQ(it.qty)}` : "تلقائي";
  };

  const set = <K extends keyof TakeoffInput>(k: K, patch: Partial<TakeoffInput[K]>) => setD((p) => ({ ...p, [k]: { ...(p[k] as object), ...patch } }));
  const issues = useMemo(() => {
    if (!attempt) return serverIssues;
    const v = validateInput(d, { forIssue: attempt === "issue" });
    return [...(attempt === "steps" ? v.filter((i) => blocks(0, [i]) || blocks(1, [i])) : v), ...serverIssues];
  }, [attempt, d, serverIssues]);
  const err = (path: string) => issues.find((i) => i.path === path)?.message;
  const total = totalArea(d);
  const has = (g: GroupKey) => d.groups.includes(g);
  const rateVal = (key: string, param: string) => rates.find((r) => r.key === key)?.params.find((p) => p.key === param)?.value;

  const go = (i: number) => {
    setStep(i);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const baseIssues = validateInput(d, { forIssue: false });
  /** أول مرحلة ناقصة قبل المرحلة i (المخطط المعماري شرط للانتقال إلى المجموعات والملخص) */
  const firstBlocked = (i: number) => [0, 1].find((k) => k < i && blocks(k, baseIssues));
  const tryGo = (i: number) => {
    const b = firstBlocked(i);
    if (b === undefined) return go(i);
    setAttempt((a) => a ?? "steps");
    go(b);
  };
  const next = () => tryGo(step + 1);
  const derivedCount = (key: string) => result.derived.find((x) => x.key === key)?.value;
  const itemQty = (id: string) => items.find((i) => i.id === id)?.qty ?? null;

  const reset = () => {
    if (!confirm("مسح كل المدخلات والبدء من جديد؟")) return;
    localStorage.removeItem(DRAFT_KEY);
    setD(defaultInput());
    setAttempt(null);
    setServerIssues([]);
    setFormKey((k) => k + 1);
    go(0);
  };

  const issue = async () => {
    setError(null);
    setAttempt("issue");
    setServerIssues([]);
    if (validateInput(d, { forIssue: true }).length) return;
    setPending(true);
    try {
      const res = await issueEstimate(d);
      if (!res.ok) setError(res.error);
      else if (res.issues?.length) setServerIssues(res.issues);
      else if (res.id) {
        localStorage.removeItem(DRAFT_KEY);
        router.push(`/quantities/estimates/${res.id}`);
        return;
      }
    } catch {
      setError("تعذر الاتصال بالخادم. حاول مجدداً.");
    }
    setPending(false);
  };

  const s = d.structure;
  const thick = wallThickness[d.masonry.unit];

  return (
    <div ref={topRef} className="scroll-mt-24">
      {/* شريط المراحل */}
      <ol aria-label="مراحل الحصر بمخططات محدودة" className="mb-8 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {steps.map((st, i) => (
          <li key={st.key}>
            <button
              type="button"
              onClick={() => (i <= step ? go(i) : tryGo(i))}
              aria-current={i === step ? "step" : undefined}
              className={`w-full border-t-2 pt-2.5 text-start text-xs leading-5 sm:text-sm ${i === step ? "border-gold font-bold text-charcoal" : i < step ? "border-charcoal text-charcoal" : "border-charcoal/15 text-muted"}`}
            >
              <span className="me-1.5 tabular-nums">{i + 1}.</span>
              {st.title}
            </button>
          </li>
        ))}
      </ol>

      <div className={step < SUMMARY ? "grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]" : ""}>
        <div key={formKey} className="min-w-0 space-y-6">
          {/* ───── 1) المشروع والطوابق ───── */}
          {step === 0 && (
            <>
              <Card title="بيانات المشروع" tone="input">
                <Text id="p-name" label="اسم المشروع" value={d.project.name} onChange={(v) => set("project", { name: v })} placeholder="مثال: بيت سكني — حي الجامعة" error={err("project.name")} />
                <Text id="p-owner" label="اسم صاحب المشروع" value={d.project.owner} onChange={(v) => set("project", { owner: v })} error={err("project.owner")} />
                <Text id="p-phone" label="رقم الهاتف" value={d.project.phone} onChange={(v) => set("project", { phone: v })} placeholder="07xxxxxxxxx" error={err("project.phone")} />
                <div>
                  <label htmlFor="p-gov" className={labelClass}>
                    المحافظة
                  </label>
                  <select id="p-gov" value={d.project.governorate} onChange={(e) => set("project", { governorate: e.target.value })} className={inputClass(!!err("project.governorate"))}>
                    <option value="">اختر</option>
                    {governorates.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                  {err("project.governorate") && <p className="mt-1 text-xs text-danger">{err("project.governorate")}</p>}
                </div>
                <Full>
                  <Text id="p-loc" label="موقع المشروع" value={d.project.location} onChange={(v) => set("project", { location: v })} placeholder="المدينة، الحي، أقرب نقطة دالة" optional />
                </Full>
                <div>
                  <p className={labelClass}>نوع المشروع</p>
                  <p className="rounded-sm border border-charcoal/15 bg-sand px-3.5 py-2.5 text-sm text-charcoal">بيت سكني</p>
                  <p className="mt-1 text-xs text-muted">هذا المسار متاح حالياً للبيوت السكنية. للمشاريع الأخرى اطلب «حصر كميات بمخططات كاملة».</p>
                </div>
                <Num id="p-land" label="مساحة الأرض" unit="م²" value={d.project.landArea} onChange={(v) => set("project", { landArea: v })} optional />
                <Num
                  id="p-front"
                  label="واجهة الأرض (العرض)"
                  unit="م"
                  value={d.project.frontage}
                  onChange={(v) => set("project", { frontage: v })}
                  optional
                  hint="مع العمق: يُشتق منهما محيط البناء والجدران الخارجية."
                />
                <Num id="p-depth" label="عمق الأرض" unit="م" value={d.project.depth} onChange={(v) => set("project", { depth: v })} optional hint="يُستخدم أيضاً لطول خط المجاري الرئيسي." />
              </Card>

              <section className="border border-info/25 bg-white">
                <header className="flex flex-wrap items-center justify-between gap-2 border-b border-info/20 bg-info-soft px-5 py-3.5">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-info">
                    <span aria-hidden className="h-4 w-1 bg-info" />
                    الطوابق
                  </h3>
                  <p className="text-xs text-muted">
                    إجمالي مساحة البناء (تلقائي):{" "}
                    <strong className="text-sm text-charcoal tabular-nums" dir="ltr">
                      {fmtQ(total)}
                    </strong>{" "}
                    م²
                  </p>
                </header>
                <div className="space-y-3 p-5">
                  <p className="text-xs leading-6 text-muted">أدخل مساحة البناء الفعلية لكل طابق (ليست مساحة الأرض)، وارتفاعه من أرضيته إلى أرضية الطابق الذي فوقه.</p>
                  {d.floors.map((f, i) => (
                    <div key={f.id} className="grid items-start gap-3 border border-charcoal/10 p-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
                      <Text
                        id={`f-name-${f.id}`}
                        label="الطابق"
                        value={f.name}
                        onChange={(v) => setD((p) => ({ ...p, floors: p.floors.map((x) => (x.id === f.id ? { ...x, name: v } : x)) }))}
                      />
                      <Num
                        id={`f-area-${f.id}`}
                        label="مساحة البناء"
                        unit="م²"
                        value={f.area}
                        error={err(`floors.${i}.area`)}
                        onChange={(v) => setD((p) => ({ ...p, floors: p.floors.map((x) => (x.id === f.id ? { ...x, area: v } : x)) }))}
                      />
                      <Num
                        id={`f-h-${f.id}`}
                        label="الارتفاع"
                        unit="م"
                        value={f.height}
                        error={err(`floors.${i}.height`)}
                        onChange={(v) => setD((p) => ({ ...p, floors: p.floors.map((x) => (x.id === f.id ? { ...x, height: v } : x)) }))}
                      />
                      <div className="flex items-end sm:h-full sm:pb-0.5">
                        {d.floors.length > 1 && (
                          <button
                            type="button"
                            aria-label={`حذف ${f.name}`}
                            onClick={() => {
                              if (d.spaces.some((x) => x.floorId === f.id) && !confirm(`حذف ${f.name} مع فضاءاته من الجدول؟`)) return;
                              setD((p) => ({ ...p, floors: p.floors.filter((x) => x.id !== f.id), spaces: p.spaces.filter((x) => x.floorId !== f.id) }));
                            }}
                            className={`${btn.ghost} text-danger hover:text-danger sm:mt-7`}
                          >
                            <Trash2 aria-hidden className="size-4" />
                            <span className="sm:sr-only">حذف الطابق</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  {d.floors.length < MAX_FLOORS && (
                    <button
                      type="button"
                      className={btn.outline}
                      onClick={() =>
                        setD((p) => {
                          const last = p.floors[p.floors.length - 1];
                          return { ...p, floors: [...p.floors, { ...newFloor(p.floors.length), area: last?.area ?? null, height: last?.height ?? 3.2, name: floorName(p.floors.length) }] };
                        })
                      }
                    >
                      <Plus aria-hidden className="size-4" /> إضافة طابق
                    </button>
                  )}
                </div>
              </section>

            </>
          )}

          {/* ───── 2) المخطط المعماري والفضاءات ───── */}
          {step === 1 && <PlanSpaces d={d} setD={setD} err={err} aiEnabled={aiEnabled} />}

          {/* ───── 3) مجموعات الحصر ───── */}
          {step === 2 && (
            <>
              <section className="border border-charcoal/10 bg-white p-5">
                <h3 className="text-sm font-bold text-charcoal">ما الذي تريد حصره؟</h3>
                <p className="mt-1 text-xs text-muted">تظهر أسئلة المجموعة المختارة فقط. القيم الافتراضية مناسبة لأغلب البيوت ويمكنك تعديلها.</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {groupKeys.map((g) => (
                    <label key={g} className="cursor-pointer">
                      <input
                        type="checkbox"
                        className="peer sr-only"
                        checked={has(g)}
                        onChange={(e) => setD((p) => ({ ...p, groups: e.target.checked ? groupKeys.filter((x) => x === g || p.groups.includes(x)) : p.groups.filter((x) => x !== g) }))}
                      />
                      <span className="inline-block rounded-sm border border-charcoal/15 bg-white px-3 py-2 text-sm text-muted transition-colors peer-checked:border-gold peer-checked:bg-sand peer-checked:text-charcoal peer-focus-visible:ring-2 peer-focus-visible:ring-gold/40 hover:border-gold">
                        {groupTitles[g]}
                      </span>
                    </label>
                  ))}
                </div>
                {err("groups") && <p className="mt-2 text-xs text-danger">{err("groups")}</p>}
              </section>

              {has("structure") && (
                <Card title={groupTitles.structure} linked={["مساحات الطوابق", "الارتفاعات"]}>
                  <Full>
                    <Choice name="foundation" label="نوع الأساس" value={s.foundation} list={options.foundation} onChange={(v) => set("structure", { foundation: v })} />
                  </Full>
                  <Full>
                    <Choice
                      name="frame"
                      label="نوع الهيكل"
                      value={s.frame}
                      list={options.frame}
                      onChange={(v) => set("structure", { frame: v, columns: v === "frame", beams: v === "frame" })}
                    />
                  </Full>
                  <Toggle id="s-cols" label="يوجد أعمدة" checked={s.columns} onChange={(v) => set("structure", { columns: v })} />
                  <Toggle id="s-beams" label="يوجد جسور" checked={s.beams} onChange={(v) => set("structure", { beams: v })} />
                  <Full>
                    <Choice name="slab" label="نوع السقف" value={s.slab} list={options.slab} onChange={(v) => set("structure", { slab: v })} />
                  </Full>
                  {s.slab === "other" ? (
                    <Full>
                      <Text id="s-slab-other" label="صف نوع السقف" value={s.slabOther} onChange={(v) => set("structure", { slabOther: v })} placeholder="مثال: سقف شيلمان وطابوق" />
                    </Full>
                  ) : (
                    <Num
                      id="s-slab-t"
                      label="سماكة السقف الفعلية"
                      unit="سم"
                      value={s.slabThickness}
                      onChange={(v) => set("structure", { slabThickness: v })}
                      optional
                      placeholder={`افتراضي: ${fmtQ((rateVal(s.slab === "hordi" ? "struct.slab.hordi" : s.slab === "ribbed" ? "struct.slab.ribbed" : "struct.slab.solid", "thickness_m") ?? 0) * 100)}`}
                      hint="إن كانت معروفة تصبح خرسانة السقف المصمت محسوبة من أبعاد فعلية."
                    />
                  )}
                  <Choice name="concrete" label="توريد الخرسانة" value={s.concrete} list={options.concrete} onChange={(v) => set("structure", { concrete: v })} />
                  <div className="space-y-1">
                    <Toggle id="s-stairs" label="يوجد درج خرساني" checked={s.stairs} onChange={(v) => set("structure", { stairs: v })} />
                    {s.stairs && <Toggle id="s-roofstair" label="الدرج يصل إلى السطح" checked={s.roofStair} onChange={(v) => set("structure", { roofStair: v })} />}
                    <Toggle id="s-ground" label="أرضية خرسانية للطابق الأرضي" checked={s.groundSlab} onChange={(v) => set("structure", { groundSlab: v })} />
                  </div>
                </Card>
              )}

              {has("masonry") && (
                <Card title={groupTitles.masonry} linked={["محيط الطوابق", "فضاءات المخطط", "الارتفاعات", "الفتحات"]}>
                  <Full>
                    <Choice
                      name="m-unit"
                      label="نوع الطابوق"
                      value={d.masonry.unit}
                      list={options.masonryUnit}
                      onChange={(v) => set("masonry", { unit: v, extThickness: wallThickness[v].ext[0], intThickness: wallThickness[v].int[0], binder: v === "thermostone" ? "adhesive" : "mortar" })}
                    />
                  </Full>
                  <Choice
                    name="m-ext"
                    label="سماكة الجدران الخارجية"
                    value={String(d.masonry.extThickness)}
                    list={thick.ext.map((t) => [String(t), `${t} سم`] as const)}
                    onChange={(v) => set("masonry", { extThickness: Number(v) })}
                  />
                  <Choice
                    name="m-int"
                    label="سماكة الجدران الداخلية"
                    value={String(d.masonry.intThickness)}
                    list={thick.int.map((t) => [String(t), `${t} سم`] as const)}
                    onChange={(v) => set("masonry", { intThickness: Number(v) })}
                  />
                  {d.masonry.unit === "thermostone" && <Choice name="m-binder" label="مادة الربط" value={d.masonry.binder} list={options.binder} onChange={(v) => set("masonry", { binder: v })} />}
                  <Full>
                    <p className="border border-ok/25 bg-ok-soft px-3 py-2 text-xs leading-6 text-ok">
                      الجدران الداخلية تُحسب من فضاءات المخطط المعماري: {fmtQ(derivedCount("int_len") ?? 0)} م.ط في كل الطوابق.
                    </p>
                  </Full>
                  <Toggle id="m-parapet" label="ستارة على السطح" checked={d.masonry.parapet} onChange={(v) => set("masonry", { parapet: v })} />
                </Card>
              )}

              {has("plaster") && (
                <Card title={groupTitles.plaster} linked={["مساحات الجدران", "السقوف"]}>
                  <div className="space-y-2">
                    <Toggle id="pl-int" label="لبخ داخلي" checked={d.plaster.internal} onChange={(v) => set("plaster", { internal: v })} />
                    {d.plaster.internal && <Choice name="pl-int-m" label="مادة اللبخ الداخلي" value={d.plaster.internalMaterial} list={options.plasterMaterial} onChange={(v) => set("plaster", { internalMaterial: v })} />}
                  </div>
                  <div className="space-y-2">
                    <Toggle id="pl-ceil" label="لبخ السقوف" checked={d.plaster.ceilings} onChange={(v) => set("plaster", { ceilings: v })} />
                    {d.plaster.ceilings && <Choice name="pl-ceil-m" label="مادة لبخ السقوف" value={d.plaster.ceilingMaterial} list={options.plasterMaterial} onChange={(v) => set("plaster", { ceilingMaterial: v })} />}
                  </div>
                  <Toggle id="pl-ext" label="لبخ خارجي (سمنت ورمل)" checked={d.plaster.external} onChange={(v) => set("plaster", { external: v })} />
                  <Full>
                    <p className="mb-2 text-xs text-muted">السماكة الافتراضية قابلة للتعديل:</p>
                    <div className="grid gap-4 sm:grid-cols-3">
                      {d.plaster.internal && (
                        <Num id="pl-t-int" label="سماكة الداخلي" unit="سم" value={d.plaster.intThickness} onChange={(v) => set("plaster", { intThickness: v })} placeholder={`افتراضي: ${fmtQ((rateVal("plaster.internal", "thickness_m") ?? 0) * 100)}`} />
                      )}
                      {d.plaster.external && (
                        <Num id="pl-t-ext" label="سماكة الخارجي" unit="سم" value={d.plaster.extThickness} onChange={(v) => set("plaster", { extThickness: v })} placeholder={`افتراضي: ${fmtQ((rateVal("plaster.external", "thickness_m") ?? 0) * 100)}`} />
                      )}
                      {d.plaster.ceilings && (
                        <Num id="pl-t-ceil" label="سماكة السقوف" unit="سم" value={d.plaster.ceilThickness} onChange={(v) => set("plaster", { ceilThickness: v })} placeholder={`افتراضي: ${fmtQ((rateVal("plaster.ceiling", "thickness_m") ?? 0) * 100)}`} />
                      )}
                    </div>
                  </Full>
                </Card>
              )}

              {has("tiling") && (
                <Card title={groupTitles.tiling} linked={["مساحات الطوابق", `الحمامات: ${derivedCount("baths") ?? "—"}`, `المطابخ: ${derivedCount("kitchens") ?? "—"}`]}>
                  <Full>
                    <Toggle id="t-floors" label="أرضيات سيراميك أو بورسلين" checked={d.tiling.floors} onChange={(v) => set("tiling", { floors: v })} />
                  </Full>
                  {d.tiling.floors && (
                    <>
                      <Choice name="t-fm" label="المادة" value={d.tiling.floorMaterial} list={options.floorMaterial} onChange={(v) => set("tiling", { floorMaterial: v })} />
                      <Choice name="t-lay" label="طريقة التثبيت" value={d.tiling.laying} list={options.laying} onChange={(v) => set("tiling", { laying: v })} />
                      <Full>
                        <Choice name="t-size" label="مقاس البلاط" value={d.tiling.floorTile} list={options.floorTile} onChange={(v) => set("tiling", { floorTile: v })} />
                      </Full>
                    </>
                  )}
                  <div className="space-y-2">
                    <Toggle id="t-bath" label="تكسية جدران الحمامات" checked={d.tiling.bathWalls} onChange={(v) => set("tiling", { bathWalls: v })} />
                    {d.tiling.bathWalls && <Num id="t-bath-h" label="ارتفاع تكسية الحمام" unit="م" value={d.tiling.bathHeight} onChange={(v) => set("tiling", { bathHeight: v })} />}
                  </div>
                  <div className="space-y-2">
                    <Toggle id="t-kit" label="تكسية جدران المطبخ" checked={d.tiling.kitchenWalls} onChange={(v) => set("tiling", { kitchenWalls: v })} />
                    {d.tiling.kitchenWalls && <Num id="t-kit-h" label="ارتفاع تكسية المطبخ" unit="م" value={d.tiling.kitchenHeight} onChange={(v) => set("tiling", { kitchenHeight: v })} />}
                  </div>
                  {(d.tiling.bathWalls || d.tiling.kitchenWalls) && (
                    <Full>
                      <Choice name="t-wsize" label="مقاس سيراميك الجدران" value={d.tiling.wallTile} list={options.wallTile} onChange={(v) => set("tiling", { wallTile: v })} />
                    </Full>
                  )}
                  {s.stairs && (
                    <div className="space-y-2">
                      <Toggle id="t-stairs" label="تغليف الدرج" checked={d.tiling.stairs} onChange={(v) => set("tiling", { stairs: v })} />
                      {d.tiling.stairs && <Choice name="t-sm" label="مادة الدرج" value={d.tiling.stairsMaterial} list={options.stairsMaterial} onChange={(v) => set("tiling", { stairsMaterial: v })} />}
                    </div>
                  )}
                  <Toggle id="t-skirt" label="وزرة" checked={d.tiling.skirting} onChange={(v) => set("tiling", { skirting: v })} />

                </Card>
              )}

              {has("paint") && (
                <Card title={groupTitles.paint} linked={["مساحات اللبخ", "التكسية"]}>
                  <div className="space-y-1">
                    <Toggle id="pa-int" label="صبغ داخلي" checked={d.paint.internal} onChange={(v) => set("paint", { internal: v })} />
                    <Toggle id="pa-ext" label="صبغ خارجي" checked={d.paint.external} onChange={(v) => set("paint", { external: v })} />
                    {d.paint.internal && <Toggle id="pa-ceil" label="يشمل السقوف" checked={d.paint.ceilings} onChange={(v) => set("paint", { ceilings: v })} />}
                    {d.paint.internal && <Toggle id="pa-putty" label="معجون" checked={d.paint.putty} onChange={(v) => set("paint", { putty: v })} />}
                    <Toggle id="pa-primer" label="أساس (برايمر)" checked={d.paint.primer} onChange={(v) => set("paint", { primer: v })} />
                  </div>
                  <div className="space-y-4">
                    <Choice name="pa-coats" label="عدد أوجه الصبغ" value={String(d.paint.coats)} list={[["1", "وجه"], ["2", "وجهان"], ["3", "3 أوجه"]] as const} onChange={(v) => set("paint", { coats: Number(v) })} />
                    {d.paint.putty && d.paint.internal && (
                      <Choice name="pa-pc" label="أوجه المعجون" value={String(d.paint.puttyCoats)} list={[["1", "وجه"], ["2", "وجهان"], ["3", "3 أوجه"]] as const} onChange={(v) => set("paint", { puttyCoats: Number(v) })} />
                    )}
                  </div>
                </Card>
              )}

              {has("insulation") && (
                <Card title={groupTitles.insulation} linked={["مساحة السطح", `الحمامات: ${derivedCount("baths") ?? "—"}`]}>
                  <div className="space-y-1">
                    <Toggle id="in-roof" label="عزل السطح" checked={d.insulation.roof} onChange={(v) => set("insulation", { roof: v })} />
                    <Toggle id="in-bath" label="عزل الحمامات" checked={d.insulation.baths} onChange={(v) => set("insulation", { baths: v })} />
                    <Toggle id="in-tank" label="عزل خزانات أرضية" checked={d.insulation.tanks} onChange={(v) => set("insulation", { tanks: v })} />
                  </div>
                  <Choice name="in-sys" label="نوع العزل" value={d.insulation.system} list={options.insulation} onChange={(v) => set("insulation", { system: v })} />
                  {d.insulation.tanks && (
                    <>
                      <Num id="in-tc" label="عدد الخزانات" value={d.insulation.tankCount} onChange={(v) => set("insulation", { tankCount: v })} placeholder="افتراضي: 1" optional />
                      <Num id="in-tv" label="حجم الخزان" unit="م³" value={d.insulation.tankVolume} onChange={(v) => set("insulation", { tankVolume: v })} placeholder={`افتراضي: ${rateVal("insul.areas", "tank_volume_m3")}`} optional />
                    </>
                  )}
                </Card>
              )}

              {has("openings") && (
                <Card title={groupTitles.openings} linked={["تُخصم من الجدران واللبخ والصبغ"]}>
                  <Full>
                    <p className="text-xs leading-6 text-muted">الأعداد تُشتق تلقائياً من فضاءات المخطط (أبواب وشبابيك كل نوع فضاء). أدخلها فقط إن كانت معروفة بدقة، وأدخل الأبعاد الفعلية إن توفرت.</p>
                  </Full>
                  <Num id="o-ext" label="عدد الأبواب الخارجية" value={d.openings.extDoors} onChange={(v) => set("openings", { extDoors: v })} placeholder={auto("openings.ext_doors")} />
                  <Num id="o-int" label="عدد الأبواب الداخلية" value={d.openings.intDoors} onChange={(v) => set("openings", { intDoors: v })} placeholder={auto("openings.int_doors")} />
                  <Num id="o-win" label="عدد الشبابيك" value={d.openings.windows} onChange={(v) => set("openings", { windows: v })} placeholder={auto("openings.windows")} />
                  <div />
                  <Num id="o-ew" label="عرض الباب الخارجي" unit="م" value={d.openings.extDoorW} onChange={(v) => set("openings", { extDoorW: v })} placeholder={`نموذجي: ${rateVal("openings.sizes", "ext_door_w")}`} optional />
                  <Num id="o-eh" label="ارتفاع الباب الخارجي" unit="م" value={d.openings.extDoorH} onChange={(v) => set("openings", { extDoorH: v })} placeholder={`نموذجي: ${rateVal("openings.sizes", "ext_door_h")}`} optional />
                  <Num id="o-iw" label="عرض الباب الداخلي" unit="م" value={d.openings.intDoorW} onChange={(v) => set("openings", { intDoorW: v })} placeholder={`نموذجي: ${rateVal("openings.sizes", "int_door_w")}`} optional />
                  <Num id="o-ih" label="ارتفاع الباب الداخلي" unit="م" value={d.openings.intDoorH} onChange={(v) => set("openings", { intDoorH: v })} placeholder={`نموذجي: ${rateVal("openings.sizes", "int_door_h")}`} optional />
                  <Num id="o-ww" label="عرض الشباك" unit="م" value={d.openings.windowW} onChange={(v) => set("openings", { windowW: v })} placeholder={`نموذجي: ${rateVal("openings.sizes", "window_w")}`} optional />
                  <Num id="o-wh" label="ارتفاع الشباك" unit="م" value={d.openings.windowH} onChange={(v) => set("openings", { windowH: v })} placeholder={`نموذجي: ${rateVal("openings.sizes", "window_h")}`} optional />
                </Card>
              )}

              {has("electrical") && (
                <Card title={groupTitles.electrical} tone="svc" linked={["فضاءات المخطط", "مكتبة البيانات الهندسية"]}>
                  <Full>
                    <p className="text-xs leading-6 text-svc">
                      لا تُدخل نقاطاً أو برايز. تحلل المنصة كل فضاء من المخطط (وظيفته وأبعاده ومحيطه والأجهزة المتوقعة فيه) وتستنتج الإنارة والمفاتيح والبرايز الاعتيادية والصاروخية
                      والتلفزيون والإنترنت والكاميرات والتكييف والدوائر واللوحات والقواطع والأسلاك والأنابيب والكيبل الرئيسي.
                    </p>
                  </Full>
                  <Full>
                    <ServiceStats
                      rows={[
                        ["نقاط الإنارة", itemQty("electrical.lighting")],
                        ["برايز اعتيادية", itemQty("electrical.sockets")],
                        ["برايز صاروخية", itemQty("electrical.power")],
                        ["نقاط التكييف", itemQty("electrical.ac")],
                        ["تلفزيون / إنترنت", itemQty("electrical.tv") === null && itemQty("electrical.data") === null ? null : `${itemQty("electrical.tv") ?? 0} / ${itemQty("electrical.data") ?? 0}`],
                        ["الحمل المركب", derivedCount("elec_load") === undefined ? null : `${fmtQ(derivedCount("elec_load")!)} ك.واط`],
                        ["القاطع الرئيسي", derivedCount("elec_main") === undefined ? null : `${derivedCount("elec_main")} أمبير`],
                        ["اللوحات", itemQty("electrical.panels")],
                      ]}
                    />
                  </Full>
                  <Full>
                    <p className="text-xs leading-6 text-muted">النتائج تقديرية وليست تفاصيل تنفيذية. تفاصيل كل فضاء والأجهزة المفترضة فيه في الملخص.</p>
                  </Full>
                </Card>
              )}

              {has("plumbing") && (
                <Card title={groupTitles.plumbing} tone="svc" linked={["فضاءات المخطط", "عمق الأرض", "مكتبة التجهيزات الصحية"]}>
                  <Full>
                    <p className="text-xs leading-6 text-svc">
                      لا تُدخل أطوال أنابيب أو وصلات. تُستنتج نقاط التغذية والصرف والأنابيب وأقطارها والوصلات والمراحيض والمغاسل والشاورات والخلاطات والخزان والسخانات والمناهل من
                      الحمامات والمطابخ والفضاءات الخدمية في المخطط.
                    </p>
                  </Full>
                  <Full>
                    <ServiceStats
                      rows={[
                        ["مراحيض", itemQty("plumbing.wc")],
                        ["مغاسل", itemQty("plumbing.basin")],
                        ["شاورات", itemQty("plumbing.shower")],
                        ["نقاط التغذية", itemQty("plumbing.supply")],
                        ["نقاط الصرف", itemQty("plumbing.drain")],
                        ["سخانات", itemQty("plumbing.geysers")],
                        ["خزانات", itemQty("plumbing.tanks")],
                        ["الساكنون المفترضون", derivedCount("persons") ?? null],
                      ]}
                    />
                  </Full>
                  <div className="space-y-2">
                    <Toggle id="pb-tank" label="يوجد تانكي (خزان علوي)" checked={d.plumbing.roofTank} onChange={(v) => set("plumbing", { roofTank: v })} hint="عدد الخزانات يُحسب من عدد الساكنين." />
                    <Toggle id="pb-pump" label="يوجد مضخة ماء" checked={d.plumbing.pump} onChange={(v) => set("plumbing", { pump: v })} />
                  </div>
                  <Choice name="pb-drain" label="طريقة تصريف المجاري" value={d.plumbing.drainage} list={options.drainage} onChange={(v) => set("plumbing", { drainage: v })} />
                </Card>
              )}

              {has("extras") && (
                <Card title={groupTitles.extras}>
                  <Full>
                    <p className="text-xs leading-6 text-muted">فقرات اختيارية: فعّل ما يوجد في مشروعك فقط.</p>
                  </Full>
                  <div className="space-y-3">
                    <Toggle id="x-facade" label="تشطيب خاص للواجهة الأمامية" checked={d.extras.facade} onChange={(v) => set("extras", { facade: v })} hint="تُخصم مساحتها من الصبغ الخارجي." />
                    {d.extras.facade && (
                      <>
                        <Choice name="x-ff" label="نوع التشطيب" value={d.extras.facadeFinish} list={options.facadeFinish} onChange={(v) => set("extras", { facadeFinish: v })} />
                        {d.extras.facadeFinish === "other" && <Text id="x-fo" label="حدد التشطيب" value={d.extras.facadeOther} onChange={(v) => set("extras", { facadeOther: v })} />}
                        <Num id="x-fa" label="مساحة الواجهة" unit="م²" value={d.extras.facadeArea} onChange={(v) => set("extras", { facadeArea: v })} placeholder={auto("extras.facade")} optional />
                      </>
                    )}
                  </div>
                  <div className="space-y-3">
                    <Toggle id="x-bal" label="محجّر للدرج" checked={d.extras.balustrade} onChange={(v) => set("extras", { balustrade: v })} />
                    {d.extras.balustrade && <Choice name="x-bt" label="نوع المحجّر" value={d.extras.balustradeType} list={options.balustrade} onChange={(v) => set("extras", { balustradeType: v })} />}
                  </div>
                  <div className="space-y-3">
                    <Toggle id="x-gyp" label="جبس بورد وأسقف ثانوية" checked={d.extras.gypsum} onChange={(v) => set("extras", { gypsum: v })} />
                    {d.extras.gypsum && <Num id="x-ga" label="المساحة" unit="م²" value={d.extras.gypsumArea} onChange={(v) => set("extras", { gypsumArea: v })} placeholder={auto("extras.gypsum")} optional />}
                  </div>
                  <div className="space-y-3">
                    <Toggle id="x-kit" label="مطابخ وخزائن ثابتة" checked={d.extras.kitchens} onChange={(v) => set("extras", { kitchens: v })} />
                    {d.extras.kitchens && <Num id="x-kl" label="طول الكاونتر" unit="م" value={d.extras.kitchenLength} onChange={(v) => set("extras", { kitchenLength: v })} placeholder={auto("extras.kitchens")} optional />}
                  </div>
                  <Full>
                    <Toggle id="x-decor" label="ديكورات" checked={d.extras.decor} onChange={(v) => set("extras", { decor: v })} hint="لا تُحصر تقديرياً — تُسجّل كمعلومة ناقصة." />
                    {d.extras.decor && (
                      <div className="mt-2">
                        <Text id="x-dn" label="وصف مختصر" value={d.extras.decorNote} onChange={(v) => set("extras", { decorNote: v })} optional />
                      </div>
                    )}
                  </Full>
                  <Full>
                    <p className={labelClass}>أعمال إضافية</p>
                    <div className="space-y-2">
                      {d.extras.custom.map((c, i) => (
                        <div key={c.id} className="grid items-end gap-2 border border-charcoal/10 p-3 sm:grid-cols-[2fr_1fr_1fr_auto]">
                          <Text
                            id={`c-n-${c.id}`}
                            label="العمل"
                            value={c.name}
                            error={err(`extras.custom.${i}.name`)}
                            onChange={(v) => set("extras", { custom: d.extras.custom.map((x) => (x.id === c.id ? { ...x, name: v } : x)) })}
                          />
                          <div>
                            <label htmlFor={`c-u-${c.id}`} className={labelClass}>
                              الوحدة
                            </label>
                            <select
                              id={`c-u-${c.id}`}
                              value={c.unit}
                              onChange={(e) => set("extras", { custom: d.extras.custom.map((x) => (x.id === c.id ? { ...x, unit: e.target.value } : x)) })}
                              className={inputClass()}
                            >
                              {[units.count, units.m2, units.m3, units.m, units.kg, units.ton, units.lump].map((u) => (
                                <option key={u}>{u}</option>
                              ))}
                            </select>
                          </div>
                          <Num id={`c-q-${c.id}`} label="الكمية" value={c.qty} onChange={(v) => set("extras", { custom: d.extras.custom.map((x) => (x.id === c.id ? { ...x, qty: v } : x)) })} />
                          <button
                            type="button"
                            aria-label="حذف العمل"
                            onClick={() => set("extras", { custom: d.extras.custom.filter((x) => x.id !== c.id) })}
                            className={`${btn.ghost} text-danger hover:text-danger`}
                          >
                            <Trash2 aria-hidden className="size-4" />
                          </button>
                        </div>
                      ))}
                      {d.extras.custom.length < MAX_CUSTOM && (
                        <button type="button" className={btn.outline} onClick={() => set("extras", { custom: [...d.extras.custom, newCustom()] })}>
                          <Plus aria-hidden className="size-4" /> إضافة عمل
                        </button>
                      )}
                    </div>
                  </Full>
                </Card>
              )}
            </>
          )}

          {/* ───── 4) الملخص والإصدار ───── */}
          {step === SUMMARY && (
            <div className="space-y-8">
              <section className="border border-gold/50 bg-sand/60 p-5 text-sm leading-7 text-charcoal">
                <p className="font-bold">راجع الملخص قبل الإصدار</p>
                <p className="mt-1 text-muted">
                  النتائج تقديرية بقدر ما تعتمد على معدلات هندسية، وكل فقرة موسومة بمصدرها. يُعاد الحساب عند الإصدار بالمعدلات المعتمدة حالياً، ويُحفظ التقرير مع المعدلات التي حُسب بها.
                </p>
                <div className="mt-4">
                  <BasisLegend counts={result.counts} />
                </div>
              </section>

              <section>
                <h2 className="mb-3 text-base font-bold text-charcoal">بيانات المشروع والطوابق</h2>
                <dl className="grid gap-px border border-charcoal/10 bg-charcoal/10 text-sm sm:grid-cols-2">
                  {[
                    ["اسم المشروع", d.project.name || "—"],
                    ["صاحب المشروع", d.project.owner || "—"],
                    ["الموقع", [d.project.governorate, d.project.location].filter(Boolean).join(" — ") || "—"],
                    ["الأرض", d.project.frontage && d.project.depth ? `${fmtQ(d.project.frontage)} × ${fmtQ(d.project.depth)} م` : d.project.landArea ? `${fmtQ(d.project.landArea)} م²` : "—"],
                    ["الطوابق", d.floors.map((f) => `${f.name}: ${fmtQ(f.area)} م² × ${fmtQ(f.height)} م`).join("، ")],
                    ["المخطط المعماري", d.plan?.name ?? "لم يُرفع"],
                    ["الفضاءات / الحمامات / المطابخ", `${derivedCount("spaces") ?? 0} / ${derivedCount("baths") ?? 0} / ${derivedCount("kitchens") ?? 0}`],
                  ].map(([k, v]) => (
                    <div key={k} className="bg-white px-4 py-3">
                      <dt className="text-xs text-muted">{k}</dt>
                      <dd className="mt-0.5 text-charcoal">{v}</dd>
                    </div>
                  ))}
                </dl>
                {issues.some((i) => i.path.startsWith("plan") || i.path.startsWith("spaces")) && (
                  <div role="alert" className="mt-3 border border-danger/30 bg-danger/5 p-4 text-sm text-danger">
                    <p className="font-semibold">المخطط المعماري وجدول الفضاءات شرط للإصدار:</p>
                    <ul className="mt-1 list-inside list-disc">
                      {issues
                        .filter((i) => i.path.startsWith("plan") || i.path.startsWith("spaces"))
                        .map((i) => (
                          <li key={i.path}>{i.message}</li>
                        ))}
                    </ul>
                    <button type="button" className={`${btn.outline} mt-3`} onClick={() => go(1)}>
                      المخطط والفضاءات
                    </button>
                  </div>
                )}
                {issues.some((i) => i.path.startsWith("project")) && (
                  <div role="alert" className="mt-3 border border-danger/30 bg-danger/5 p-4 text-sm text-danger">
                    <p className="font-semibold">أكمل بيانات المشروع قبل الإصدار:</p>
                    <ul className="mt-1 list-inside list-disc">
                      {issues
                        .filter((i) => i.path.startsWith("project"))
                        .map((i) => (
                          <li key={i.path}>{i.message}</li>
                        ))}
                    </ul>
                    <button type="button" className={`${btn.outline} mt-3`} onClick={() => go(0)}>
                      تعديل بيانات المشروع
                    </button>
                  </div>
                )}
              </section>

              <section>
                <h2 className="mb-3 text-base font-bold text-charcoal">قيم مشتقة تُبنى عليها الحسابات</h2>
                <DerivedTable rows={result.derived} />
              </section>
              <section>
                <h2 className="mb-3 text-base font-bold text-charcoal">ملخص المواد</h2>
                <MaterialsTable rows={result.materials} />
              </section>
              {result.spaces && result.spaces.length > 0 && (
                <section>
                  <h2 className="mb-1 text-base font-bold text-svc">ما استنتجته المنصة لكل فضاء (كهرباء وصحيات)</h2>
                  <p className="mb-3 text-xs text-muted">راجعه: إن اختلف استخدام فضاء أو أجهزته عن المفترض فعدّل نوعه في جدول الفضاءات.</p>
                  <SpacesBreakdown rows={result.spaces} />
                </section>
              )}
              <section>
                <h2 className="mb-3 text-base font-bold text-charcoal">فقرات العمل</h2>
                <GroupsView groups={result.groups} rateNames={rateNames} />
              </section>
              <NotesLists result={result} />
            </div>
          )}

          {/* التنقل */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-charcoal/10 pt-6">
            <div className="flex gap-2">
              {step > 0 && (
                <button type="button" className={btn.outline} onClick={() => go(step - 1)}>
                  <ArrowRight aria-hidden className="size-4" /> السابق
                </button>
              )}
              <button type="button" className={btn.ghost} onClick={reset}>
                <RotateCcw aria-hidden className="size-4" /> البدء من جديد
              </button>
            </div>
            {step < SUMMARY ? (
              <button type="button" className={btn.dark} onClick={next}>
                {step === 0 ? "التالي: المخطط المعماري" : step === 1 ? "التالي: مجموعات الحصر" : "التالي: الملخص"} <ArrowLeft aria-hidden className="size-4" />
              </button>
            ) : (
              <button type="button" className={btn.primary} disabled={pending || !result.groups.length || !d.plan} onClick={issue}>
                {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Calculator aria-hidden className="size-4" />}
                إصدار التقرير
              </button>
            )}
          </div>
          {error && (
            <p role="alert" className="flex items-center gap-2 text-sm text-danger">
              <AlertCircle aria-hidden className="size-4" /> {error}
            </p>
          )}
        </div>

        {/* لوحة النتائج الحية */}
        {step < SUMMARY && <LivePanel result={result} total={total} hasPlan={!!d.plan && d.spaces.length > 0} onSummary={() => tryGo(SUMMARY)} />}
      </div>
    </div>
  );
}

function ServiceStats({ rows }: { rows: [string, number | string | null | undefined][] }) {
  const shown = rows.filter(([, v]) => v !== null && v !== undefined);
  if (!shown.length) return <p className="border border-dashed border-svc/30 px-3 py-2 text-xs text-muted">تظهر النتائج بعد إدخال فضاءات المخطط.</p>;
  return (
    <dl className="grid grid-cols-2 gap-px border border-svc/20 bg-svc/15 sm:grid-cols-4">
      {shown.map(([k, v]) => (
        <div key={k} className="bg-svc-soft px-3 py-2">
          <dt className="text-[11px] text-svc">{k}</dt>
          <dd className="text-sm font-bold text-charcoal tabular-nums">{typeof v === "number" ? fmtQ(v) : v}</dd>
        </div>
      ))}
    </dl>
  );
}

function LivePanel({ result, total, hasPlan, onSummary }: { result: ReturnType<typeof computeTakeoff>; total: number; hasPlan: boolean; onSummary: () => void }) {
  const pick = (key: string) => result.materials.find((m) => m.key === key);
  const concrete = result.derived.find((x) => x.key === "concrete");
  const rows = [
    concrete ? { label: "الخرسانة الإنشائية", qty: concrete.value, unit: concrete.unit, basis: concrete.basis } : null,
    ...["steel", "bricks", "cement", "sand", "gypsum"].map((k) => {
      const m = pick(k);
      return m ? { label: m.name, qty: m.qty, unit: m.unit, basis: m.basis } : null;
    }),
  ].filter(Boolean) as { label: string; qty: number; unit: string; basis: Parameters<typeof BasisBadge>[0]["basis"] }[];
  const n = result.groups.reduce((s, g) => s + g.items.length, 0);

  return (
    <aside aria-label="النتائج الحية" className="lg:sticky lg:top-24 lg:self-start">
      <div className="border border-charcoal/10 bg-white">
        <div className="border-b border-charcoal/10 bg-charcoal px-5 py-4 text-white">
          <p className="text-xs text-white/70">إجمالي مساحة البناء</p>
          <p className="mt-1 text-2xl font-bold tabular-nums" dir="ltr">
            {fmtQ(total)} <span className="text-sm font-normal text-white/70">م²</span>
          </p>
        </div>
        <div className="space-y-4 p-5">
          {!hasPlan ? (
            <p className="flex gap-2 border border-info/25 bg-info-soft p-3 text-sm leading-7 text-info">
              <FileText aria-hidden className="mt-1 size-4 shrink-0" />
              ارفع المخطط المعماري وأكمل جدول فضاءاته لتظهر الكميات هنا. لا يُحسب حصر بدون المخطط.
            </p>
          ) : n === 0 ? (
            <p className="text-sm leading-7 text-muted">أدخل مساحة وارتفاع كل طابق لتظهر الكميات هنا وتتحدث مع كل تعديل.</p>
          ) : (
            <>
              <p className="text-xs text-muted" aria-live="polite">
                {n} فقرة عمل محسوبة — تتحدث تلقائياً مع كل تعديل.
              </p>
              <ul className="divide-y divide-charcoal/10 text-sm">
                {rows.map((r) => (
                  <li key={r.label} className="flex items-center justify-between gap-2 py-2">
                    <span className="text-charcoal">{r.label}</span>
                    <span className="flex items-center gap-2">
                      <span className="font-semibold tabular-nums" dir="ltr">
                        {fmtQ(r.qty)}
                      </span>
                      <span className="text-xs text-muted">{r.unit}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <ul className="space-y-1.5 text-xs text-muted">
                {(["measured", "derived", "estimated", "unavailable"] as const).map((b) =>
                  result.counts[b] ? (
                    <li key={b} className="flex items-center justify-between">
                      <BasisBadge basis={b} long />
                      <span className="tabular-nums">{result.counts[b]}</span>
                    </li>
                  ) : null,
                )}
              </ul>
              {result.missing.length > 0 && (
                <p className="border-t border-charcoal/10 pt-3 text-xs leading-6 text-muted">
                  <span className="font-semibold text-charcoal">{result.missing.length} معلومات ناقصة</span> تؤثر في الدقة — تظهر في الملخص.
                </p>
              )}
            </>
          )}
          <button type="button" onClick={onSummary} className={`${btn.outline} w-full`}>
            عرض الملخص الكامل
          </button>
        </div>
      </div>
      <p className="mt-3 text-[11px] leading-5 text-muted">النتائج لا تغني عن «حصر كميات بمخططات كاملة».</p>
    </aside>
  );
}
