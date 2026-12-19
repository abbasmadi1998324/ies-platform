"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Box,
  Building2,
  Calculator,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileSignature,
  HardHat,
  Home,
  Info,
  Layers,
  Loader2,
  MapPin,
  PencilRuler,
  Plus,
  RotateCcw,
  Ruler,
  Share2,
  Sparkles,
  Wallet,
} from "lucide-react";
import { btn, chip, inputClass, labelClass } from "@/components/ui/controls";
import { COST_GOVERNORATES, type CostRates } from "@/config/cost-estimator";
import { DEFAULT_INPUT, decodeInput, encodeInput, estimateCost, fmtBig, fmtIQD, fmtRange, hasFinishing, normalizeInput, type CostInput, type GroupKey } from "@/lib/cost/engine";
import { COST_AR } from "@/lib/cost/labels";
import { GOVERNORATE_AR } from "@/lib/tools/shared/labels";

/**
 * حاسبة «كم تكلف بنايتك؟» — أسئلة واضحة خطوة بخطوة ثم النتيجة.
 * الحساب في المتصفح بنفس محرك التقرير (lib/cost/engine)، والإجابات تُحفظ في المتصفح وتُشارك برابط (?s=).
 */

type StepKey = "where" | "size" | "scope" | "level" | "extras";
const STEP_TITLE: Record<StepKey, { title: string; hint: string; icon: typeof MapPin }> = {
  where: { title: "وين راح تبني؟", hint: "الأسعار تختلف بين المحافظات.", icon: MapPin },
  size: { title: "شكد مساحة البناء؟", hint: "مساحة الطابق الأرضي وعدد الطوابق — نحسب منها «الذرعة».", icon: Ruler },
  scope: { title: "شنو تريد تبني؟", hint: "اختر حدود العمل اللي تريد تعرف كلفته.", icon: Building2 },
  level: { title: "شنو مستوى التشطيب؟", hint: "المواد هي أكبر فرق بالكلفة.", icon: Sparkles },
  extras: { title: "إضافات حول البيت", hint: "اختر اللي تحتاجه — كلها اختيارية.", icon: Plus },
};

const STORE = "ies.cost.v2";
const GROUP_COLOR: Record<GroupKey, string> = {
  structure: "#0B2545",
  finishing: "#5B8BC4",
  extras: "#C9B48F",
  fees: "#8C8579",
};

const num = (s: string) => (s.trim() === "" ? 0 : Number(s.replace(/[^\d.]/g, "")));

export default function CostWizard({ rates, contractHref }: { rates: CostRates; contractHref: Record<string, string> }) {
  const [input, setInput] = useState<CostInput>(DEFAULT_INPUT);
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const set = <K extends keyof CostInput>(k: K, v: CostInput[K]) => setInput((p) => ({ ...p, [k]: v }));

  // تحميل: رابط مشاركة (?s=) يفتح النتيجة مباشرة، وإلا آخر إجابات محفوظة في المتصفح
  useEffect(() => {
    const shared = decodeInput(new URLSearchParams(window.location.search).get("s"));
    if (shared) {
      setInput(shared);
      setDone(true);
    } else {
      try {
        const saved = JSON.parse(localStorage.getItem(STORE) ?? "null");
        if (saved) setInput(normalizeInput(saved));
      } catch {
        /* تجاهل */
      }
    }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORE, JSON.stringify(input));
    } catch {
      /* تجاهل */
    }
  }, [input, loaded]);

  const steps = useMemo<StepKey[]>(() => ["where", "size", "scope", ...(hasFinishing(input.scope) ? (["level"] as StepKey[]) : []), "extras"], [input.scope]);
  const cur = steps[Math.min(step, steps.length - 1)];
  const result = useMemo(() => estimateCost(input, rates), [input, rates]);

  const go = (d: number) => {
    const next = step + d;
    if (next >= steps.length) {
      setDone(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setStep(Math.max(0, next));
  };

  if (done)
    return (
      <Result
        input={input}
        rates={rates}
        result={result}
        contractHref={contractHref[input.scope]}
        onEdit={(s) => {
          setDone(false);
          setStep(s);
          if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
        }}
        onReset={() => {
          setInput(DEFAULT_INPUT);
          setDone(false);
          setStep(0);
          if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
        }}
      />
    );

  const T = STEP_TITLE[cur];
  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-5 py-8 sm:px-6 lg:grid-cols-[1fr_320px]">
      <div className="min-w-0">
        {/* التقدّم */}
        <ol className="mb-6 flex gap-1.5" aria-label="مراحل الأسئلة">
          {steps.map((s, idx) => (
            <li
              key={s}
              aria-current={idx === step ? "step" : undefined}
              title={STEP_TITLE[s].title}
              className={`h-1.5 flex-1 rounded-full transition-colors ${idx < step ? "bg-primary" : idx === step ? "bg-heading" : "bg-line"}`}
            >
              <span className="sr-only">
                {idx + 1}. {STEP_TITLE[s].title}
                {idx < step ? " (تمت)" : ""}
              </span>
            </li>
          ))}
        </ol>

        <form
          className="ies-card p-6 sm:p-8"
          onSubmit={(e) => {
            e.preventDefault();
            go(1);
          }}
        >
          <p className="text-xs font-semibold text-muted">
            السؤال {step + 1} من {steps.length}
          </p>
          <div className="mt-2 flex items-start gap-3">
            <span className="mt-1 flex size-10 shrink-0 items-center justify-center rounded-lg bg-sky text-primary">
              <T.icon aria-hidden className="size-5" strokeWidth={1.7} />
            </span>
            <div>
              <h2 className="font-head text-xl font-bold text-heading sm:text-2xl">{T.title}</h2>
              <p className="mt-1 text-sm text-muted">{T.hint}</p>
            </div>
          </div>

          <div className="mt-7">
            {cur === "where" && (
              <fieldset>
                <legend className="sr-only">المحافظة</legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {COST_GOVERNORATES.map((g) => (
                    <label key={g} className={`${chip(input.gov === g)} cursor-pointer justify-between`}>
                      <input type="radio" name="gov" className="sr-only" checked={input.gov === g} onChange={() => set("gov", g)} />
                      {GOVERNORATE_AR[g]}
                      {input.gov === g && <Check aria-hidden className="size-4 text-primary" />}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            {cur === "size" && (
              <div className="space-y-7">
                <div>
                  <label htmlFor="ga" className={labelClass}>
                    مساحة الطابق الأرضي (م²)
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      id="ga"
                      inputMode="decimal"
                      className={`${inputClass(input.groundArea < 20)} max-w-40 text-lg font-semibold`}
                      value={input.groundArea || ""}
                      onChange={(e) => set("groundArea", num(e.target.value))}
                      aria-describedby="ga-hint"
                    />
                    {[100, 150, 200, 250, 300].map((a) => (
                      <button key={a} type="button" className={chip(input.groundArea === a, "pill")} onClick={() => set("groundArea", a)}>
                        {a}
                      </button>
                    ))}
                  </div>
                  <p id="ga-hint" className="mt-1.5 text-xs text-muted">
                    مساحة البناء نفسه (مو مساحة الأرض كاملة). مثال: قطعة 200 م² بيها حديقة، البناء يكون حوالي 150 م².
                  </p>
                </div>

                <fieldset>
                  <legend className={labelClass}>عدد الطوابق</legend>
                  <div className="grid grid-cols-3 gap-2">
                    {([1, 2, 3] as const).map((f) => (
                      <Choice key={f} on={input.floors === f} onClick={() => set("floors", f)} title={f === 1 ? "طابق واحد" : f === 2 ? "طابقين" : "ثلاث طوابق"}>
                        <Floors n={f} />
                      </Choice>
                    ))}
                  </div>
                </fieldset>

                <p className="flex gap-2 rounded-md bg-surface-2 px-4 py-3 text-sm leading-6 text-charcoal">
                  <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
                  الستارة وبيتونة الدرج والسياج الخارجي محسوبة تلقائياً ({rates.annexM2} م² ملحقات لكل بناء).
                </p>

                <div className="grid gap-4 sm:grid-cols-3">
                  <NumberField id="ra" label="غرفة أو نص طابق فوق السطح (م²)" hint="0 إذا ماكو" value={input.roofArea} onChange={(v) => set("roofArea", v)} />
                  <NumberField id="ba" label="البلكونات (م²) — اختياري" hint="تنحسب بنص مساحتها" value={input.balconyArea} onChange={(v) => set("balconyArea", v)} />
                  <NumberField id="bs" label="السرداب (م²) — اختياري" hint="اكتب 0 إذا ماكو سرداب" value={input.basementArea} onChange={(v) => set("basementArea", v)} />
                </div>
              </div>
            )}

            {cur === "scope" && (
              <div>
                <div className="grid gap-3 sm:grid-cols-3">
                  {(["structure", "turnkey", "finishes"] as const).map((s) => (
                    <Choice key={s} on={input.scope === s} onClick={() => set("scope", s)} title={COST_AR.scope[s].title} large>
                      <ul className="mt-2 space-y-1 text-start">
                        {COST_AR.scope[s].includes.map((x) => (
                          <li key={x} className="flex gap-1.5 text-xs leading-5 text-muted">
                            <Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-ok" />
                            {x}
                          </li>
                        ))}
                      </ul>
                    </Choice>
                  ))}
                </div>
              </div>
            )}

            {cur === "level" && (
              <div className="grid gap-3 sm:grid-cols-2">
                {(["normal", "good", "premium", "luxury"] as const).map((l) => (
                  <Choice key={l} on={input.level === l} onClick={() => set("level", l)} title={COST_AR.level[l].title} large>
                    <ul className="mt-2 space-y-1 text-start">
                      {COST_AR.level[l].examples.map((x) => (
                        <li key={x} className="flex gap-1.5 text-xs leading-5 text-muted">
                          <span aria-hidden className="mt-2 size-1 shrink-0 rounded-full bg-muted" />
                          {x}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 border-t border-line pt-2 text-xs font-semibold text-primary">
                      تسليم مفتاح حوالي {Math.round((rates.turnkey[l] * (rates.governorates[input.gov] ?? 1)) / 1000)} ألف/م²
                    </p>
                  </Choice>
                ))}
              </div>
            )}

            {cur === "extras" && (
              <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2">
                  <fieldset>
                    <legend className={labelClass}>باب خارجي</legend>
                    <div className="flex flex-wrap gap-2">
                      {(["none", "pedestrian", "car"] as const).map((g) => (
                        <button key={g} type="button" className={chip(input.gate === g, "pill")} onClick={() => set("gate", g)} aria-pressed={input.gate === g}>
                          {COST_AR.gate[g]}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                  <NumberField id="pv" label="تبليط الحديقة والكراج (م²)" value={input.pavingArea} onChange={(v) => set("pavingArea", v)} />
                  <fieldset>
                    <legend className={labelClass}>خزانات الماء</legend>
                    <Stepper value={input.tanks} min={0} max={10} onChange={(v) => set("tanks", v)} label="خزانات" />
                  </fieldset>
                </div>
                <fieldset>
                  <legend className={labelClass}>طاقة شمسية</legend>
                  <div className="flex flex-wrap gap-2">
                    {[0, 3, 5, 8, 10].map((k) => (
                      <button key={k} type="button" className={chip(input.solarKw === k, "pill")} onClick={() => set("solarKw", k)} aria-pressed={input.solarKw === k}>
                        {k === 0 ? "لا" : `${k} كيلوواط`}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className={labelClass}>الخرائط الهندسية</legend>
                  <div className="flex flex-wrap gap-2">
                    {(["none", "arch", "full"] as const).map((p) => (
                      <button key={p} type="button" className={chip(input.plans === p, "pill")} onClick={() => set("plans", p)} aria-pressed={input.plans === p}>
                        {COST_AR.plans[p]}
                        {p !== "none" && <span className="text-xs text-muted">({fmtBig(rates.plans[p])})</span>}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Toggle on={input.supervision} onChange={(v) => set("supervision", v)} title="إشراف هندسي" text={`ننصح به — ${rates.supervisionPct}% من الكلفة`} />
                  <Toggle on={input.permit} onChange={(v) => set("permit", v)} title="إجازة البناء" text={`رسوم تقديرية حوالي ${fmtBig(rates.permit)} دينار`} />
                </div>
              </div>
            )}
          </div>

          <div className="mt-8 flex items-center justify-between gap-3 border-t border-line pt-6">
            {step > 0 ? (
              <button type="button" className={btn.ghost} onClick={() => go(-1)}>
                <ArrowRight aria-hidden className="size-4 ltr:rotate-180" /> السابق
              </button>
            ) : (
              <span />
            )}
            <button type="submit" className={btn.primary} disabled={input.groundArea < 20}>
              {step === steps.length - 1 ? "احسب الكلفة" : "التالي"}
              {step === steps.length - 1 ? <Calculator aria-hidden className="size-4" /> : <ArrowLeft aria-hidden className="size-4 ltr:rotate-180" />}
            </button>
          </div>
        </form>
      </div>

      {/* ملخص حي */}
      <aside className="lg:sticky lg:top-24 lg:self-start" aria-label="ملخص إجاباتك">
        <div className="ies-card overflow-hidden">
          <div className="bg-heading px-5 py-4 text-white">
            <p className="text-xs text-white/70">تقدير مبدئي يتحدّث مع إجاباتك</p>
            <p className="mt-1 font-head text-2xl font-bold" aria-live="polite">
              {fmtRange(result.low, result.high)}{" "}
              <span className=" text-sm font-normal text-white/80">دينار</span>
            </p>
          </div>
          <dl className="divide-y divide-line text-sm">
            <Row k="المحافظة" v={GOVERNORATE_AR[input.gov]} />
            <Row k="الذرعة" v={`${Math.round(result.ziraa.total + result.ziraa.basement).toLocaleString("en-US")} م²`} />
            <Row k="نوع العمل" v={COST_AR.scope[input.scope].title} />
            {hasFinishing(input.scope) && <Row k="التشطيب" v={COST_AR.level[input.level].title} />}
          </dl>
          <p className="flex gap-2 bg-surface-2 px-5 py-3 text-xs leading-5 text-muted">
            <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            «الذرعة» طريقة حساب المقاولين بالعراق: الطوابق كاملة + {rates.annexM2} م² ملحقات (ستارة وبيتونة وسياج) + غرفة السطح + البلكونات بنص مساحتها.
          </p>
        </div>
      </aside>
    </div>
  );
}

/* ───────── النتيجة ───────── */

function Result({
  input,
  rates,
  result: r,
  contractHref,
  onEdit,
  onReset,
}: {
  input: CostInput;
  rates: CostRates;
  result: ReturnType<typeof estimateCost>;
  contractHref: string;
  onEdit: (step: number) => void;
  onReset: () => void;
}) {
  const [pdf, setPdf] = useState<"idle" | "busy" | "error">("idle");
  const [copied, setCopied] = useState(false);
  const share = typeof window === "undefined" ? "" : `${window.location.origin}/tools/cost?s=${encodeURIComponent(encodeInput(input))}`;
  const built = r.ziraa.total + r.ziraa.basement;
  const waText = [
    `تقدير كلفة بناء — ${GOVERNORATE_AR[input.gov]}`,
    `${COST_AR.scope[input.scope].title}${hasFinishing(input.scope) ? ` · تشطيب ${COST_AR.level[input.level].title}` : ""} · ذرعة ${Math.round(built)} م²`,
    `الكلفة: ${fmtRange(r.low, r.high)} دينار`,
    `المدة: ${r.months[0]}–${r.months[1]} شهر`,
    "",
    `احسب كلفة بيتك: ${share}`,
  ].join("\n");

  async function downloadPdf() {
    setPdf("busy");
    try {
      const res = await fetch("/api/tools/cost/report", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ input }) });
      if (!res.ok) throw new Error();
      const type = res.headers.get("Content-Type") ?? "";
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      if (type.includes("pdf")) {
        const a = document.createElement("a");
        a.href = url;
        a.download = "تقدير-كلفة-البناء.pdf";
        a.click();
      } else window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setPdf("idle");
    } catch {
      setPdf("error");
    }
  }

  const max = Math.max(...r.groups.map((g) => g.amount), 1);
  const totalGroups = r.groups.reduce((s, g) => s + g.amount, 0) + r.supervision + r.contingency;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-5 py-8 sm:px-6">
      {/* الرقم الرئيسي */}
      <section className="overflow-hidden rounded-xl bg-heading text-white shadow-sm" aria-labelledby="res-title">
        <div className="grid gap-6 p-6 sm:p-8 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <p id="res-title" className="flex items-center gap-2 text-sm text-white/75">
              <Wallet aria-hidden className="size-4" /> الكلفة التقديرية لبيتك
            </p>
            <p className="mt-2 font-head text-4xl font-bold leading-tight sm:text-5xl">
              {fmtRange(r.low, r.high)}{" "}
              <span className="ms-1 text-lg font-normal text-white/80">دينار</span>
            </p>
            <p className="mt-2 text-sm text-white/75">
              الرقم الأوسط {fmtIQD(r.total)}
              {input.scope === "turnkey" ? ` · منها الهيكل ${fmtBig(r.structureCost)}` : ""}
              {r.supervision > 0 ? " · يشمل الإشراف" : ""}
            </p>
            <div className="mt-5 flex flex-wrap gap-2 text-xs">
              {[GOVERNORATE_AR[input.gov], COST_AR.scope[input.scope].title, ...(hasFinishing(input.scope) ? [`تشطيب ${COST_AR.level[input.level].title}`] : []), `${input.floors} ${input.floors === 1 ? "طابق" : "طوابق"}`].map((x) => (
                <span key={x} className="rounded-full bg-white/10 px-3 py-1 ring-1 ring-white/20">
                  {x}
                </span>
              ))}
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-3 self-center">
            <Stat icon={Ruler} k="الذرعة" v={`${Math.round(built).toLocaleString("en-US")} م²`} />
            <Stat icon={Calculator} k="كلفة المتر" v={`${Math.round(r.perM2 / 1000).toLocaleString("en-US")} ألف`} />
            <Stat icon={Clock} k="مدة التنفيذ" v={`${r.months[0]}–${r.months[1]} شهر`} />
            <Stat icon={Layers} k="المحافظة" v={r.factor === 1 ? "الأسعار الأساسية" : `× ${r.factor}`} />
          </dl>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-white/15 bg-black/10 px-6 py-4 sm:px-8">
          <button type="button" className={btn.gold} onClick={downloadPdf} disabled={pdf === "busy"}>
            {pdf === "busy" ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Download aria-hidden className="size-4" />}
            تقرير PDF
          </button>
          <a href={`https://wa.me/?text=${encodeURIComponent(waText)}`} target="_blank" rel="noopener noreferrer" className={btn.onDeep}>
            <Share2 aria-hidden className="size-4" /> شارك على واتساب
          </a>
          <button
            type="button"
            className={btn.onDeep}
            onClick={() => {
              navigator.clipboard?.writeText(share).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              });
            }}
          >
            {copied ? <CheckCircle2 aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
            {copied ? "تم النسخ" : "نسخ الرابط"}
          </button>
          <button type="button" className={btn.onDeep} onClick={() => onEdit(0)}>
            <PencilRuler aria-hidden className="size-4" /> تعديل الإجابات
          </button>
          {pdf === "error" && (
            <p role="alert" className="w-full text-sm text-[#FFD9D2]">
              تعذّر إصدار التقرير. حاول مجدداً.
            </p>
          )}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        {/* توزيع الكلفة */}
        <section className="ies-card p-6" aria-labelledby="split-title">
          <h2 id="split-title" className="font-head text-lg font-bold text-heading">
            وين تروح فلوسك؟
          </h2>
          <div className="mt-4 flex h-4 overflow-hidden rounded-full bg-line" role="img" aria-label="توزيع الكلفة على المراحل">
            {r.groups.map((g) => (
              <span key={g.key} style={{ width: `${(g.amount / totalGroups) * 100}%`, background: GROUP_COLOR[g.key] }} title={g.label} />
            ))}
            {r.supervision > 0 && <span style={{ width: `${(r.supervision / totalGroups) * 100}%`, background: "#7BA05B" }} />}
            {r.contingency > 0 && <span style={{ width: `${(r.contingency / totalGroups) * 100}%`, background: "#D7D2C8" }} />}
          </div>
          <ul className="mt-5 space-y-3">
            {r.groups.map((g) => (
              <li key={g.key}>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex items-center gap-2 font-semibold text-charcoal">
                    <span aria-hidden className="size-2.5 rounded-sm" style={{ background: GROUP_COLOR[g.key] }} />
                    {g.label}
                  </span>
                  <span className="tabular-nums text-heading">
                    {fmtIQD(g.amount)}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 rounded-full bg-surface-2">
                  <div className="h-1.5 rounded-full" style={{ width: `${(g.amount / max) * 100}%`, background: GROUP_COLOR[g.key] }} />
                </div>
              </li>
            ))}
            {r.supervision > 0 && <LineRow color="#7BA05B" label={`الإشراف الهندسي (${rates.supervisionPct}%)`} amount={r.supervision} />}
            {r.contingency > 0 && <LineRow color="#D7D2C8" label={`احتياط للطوارئ (${rates.contingencyPct}%)`} amount={r.contingency} />}
          </ul>
        </section>

        {/* المراحل */}
        <section className="ies-card p-6" aria-labelledby="stages-title">
          <h2 id="stages-title" className="font-head text-lg font-bold text-heading">
            تفصيل المراحل
          </h2>
          <p className="mt-1 text-xs text-muted">يفيدك بتقسيم الدفعات مع المقاول.</p>
          <div className="mt-4 space-y-5">
            {r.stages.map((s) => (
              <div key={s.group}>
                <h3 className="flex items-center gap-2 text-sm font-semibold text-heading">
                  <span aria-hidden className="size-2.5 rounded-sm" style={{ background: GROUP_COLOR[s.group] }} />
                  {s.label}
                </h3>
                <ul className="mt-2 divide-y divide-line rounded-md border border-line text-sm">
                  {s.items.map((x) => (
                    <li key={x.label} className="flex justify-between gap-3 px-3 py-2">
                      <span className="text-charcoal">{x.label}</span>
                      <span className="tabular-nums text-muted">
                        {fmtBig(x.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* طريقة الحساب */}
      <details className="ies-card group p-6">
        <summary className="flex cursor-pointer items-center justify-between font-head text-lg font-bold text-heading">
          كيف حسبناها؟
          <span className="text-sm font-normal text-primary group-open:hidden">اعرض التفاصيل</span>
        </summary>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="border-b border-line text-start text-xs text-muted">
                <th className="py-2 text-start font-semibold">البند</th>
                <th className="py-2 text-start font-semibold">الكمية</th>
                <th className="py-2 text-start font-semibold">سعر الوحدة (د.ع)</th>
                <th className="py-2 text-end font-semibold">المبلغ (د.ع)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {r.lines.map((l) => (
                <tr key={l.key}>
                  <td className="py-2.5 pe-3 text-charcoal">
                    {l.label}
                    <span className="block text-xs text-muted">{l.formula}</span>
                  </td>
                  <td className="py-2.5 pe-3 tabular-nums text-charcoal">
                    {(Math.round(l.qty * 100) / 100).toLocaleString("en-US")} {l.unit}
                  </td>
                  <td className="py-2.5 pe-3 tabular-nums text-charcoal">{Math.round(l.rate).toLocaleString("en-US")}</td>
                  <td className="py-2.5 text-end tabular-nums" dir="ltr">
                    {l.amount.toLocaleString("en-US")}
                  </td>
                </tr>
              ))}
              {r.supervision > 0 && (
                <tr>
                  <td className="py-2.5 text-charcoal">الإشراف الهندسي</td>
                  <td />
                  <td className="py-2.5 text-xs text-muted">{rates.supervisionPct}% من كلفة البناء</td>
                  <td className="py-2.5 text-end tabular-nums" dir="ltr">
                    {r.supervision.toLocaleString("en-US")}
                  </td>
                </tr>
              )}
              {r.contingency > 0 && (
                <tr>
                  <td className="py-2.5 text-charcoal">احتياط للطوارئ وفروقات الأسعار</td>
                  <td />
                  <td className="py-2.5 text-xs text-muted">{rates.contingencyPct}% من المجموع</td>
                  <td className="py-2.5 text-end tabular-nums" dir="ltr">
                    {r.contingency.toLocaleString("en-US")}
                  </td>
                </tr>
              )}
              <tr className="font-semibold text-heading">
                <td className="py-3">المجموع (مقرّباً)</td>
                <td />
                <td />
                <td className="py-3 text-end tabular-nums" dir="ltr">
                  {r.total.toLocaleString("en-US")}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        {r.notes.length > 0 && (
          <ul className="mt-4 space-y-1.5 text-sm text-muted">
            {r.notes.map((x) => (
              <li key={x} className="flex gap-2">
                <Info aria-hidden className="mt-1 size-3.5 shrink-0" />
                {x}
              </li>
            ))}
          </ul>
        )}
      </details>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="ies-card p-6">
          <h2 className="font-head text-lg font-bold text-heading">ما يشمله التقدير</h2>
          <ul className="mt-3 space-y-1.5 text-sm text-charcoal">
            {COST_AR.scope[input.scope].includes.map((x) => (
              <li key={x} className="flex gap-2">
                <Check aria-hidden className="mt-1 size-4 shrink-0 text-ok" />
                {x}
              </li>
            ))}
          </ul>
          <h3 className="mt-5 text-sm font-semibold text-heading">ما لا يشمله</h3>
          <ul className="mt-2 space-y-1.5 text-sm text-muted">
            {COST_AR.excluded.map((x) => (
              <li key={x} className="flex gap-2">
                <span aria-hidden className="mt-2.5 size-1.5 shrink-0 rounded-full bg-muted" />
                {x}
              </li>
            ))}
          </ul>
        </section>

        <section className="ies-card p-6" aria-labelledby="next-title">
          <h2 id="next-title" className="font-head text-lg font-bold text-heading">
            الخطوة الجاية
          </h2>
          <ul className="mt-4 grid gap-3">
            <NextLink href={contractHref} icon={FileSignature} title="اكتب عقد بناء بهذه المواصفات" text="عقد بصيغة عراقية يحفظ حقك مع المقاول" />
            <NextLink href="/quantities" icon={Calculator} title="احسب الكميات من مخططك" text="طابوق وكونكريت وحديد من الخريطة نفسها" />
            <NextLink href="/services/consulting" icon={HardHat} title="اطلب إشراف أو استشارة تنفيذ" text="مهندسون موثّقون بالمنصة" />
            <NextLink href="/plan-3d" icon={Box} title="شوف بيتك 3D" text="ارفع المخطط وشوفه مجسّم مجاناً" />
          </ul>
        </section>
      </div>

      <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface-2 p-5 text-xs leading-6 text-muted sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p>
            <strong className="text-charcoal">تقدير أولي للتخطيط، وليس عرض سعر.</strong> الأسعار محدّثة بتاريخ {rates.updatedOn}، وتختلف حسب المقاول والمواد ووقت التنفيذ.
          </p>
          <p className="mt-1">طريقة الحساب: كميات المواد لكل متر مربع من الذرعة × أسعار السوق، مع أجور القالب والبناء للمتر المربع، وتسليم المفتاح بسعر المتر حسب المستوى.</p>
        </div>
        <button type="button" className={`${btn.ghost} shrink-0`} onClick={onReset}>
          <RotateCcw aria-hidden className="size-4" /> حساب جديد
        </button>
      </section>
    </div>
  );
}

/* ───────── عناصر صغيرة ───────── */

function Choice({ on, onClick, title, text, children, large }: { on: boolean; onClick: () => void; title: string; text?: string; children?: ReactNode; large?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`relative flex h-full flex-col items-start rounded-lg border p-4 text-start transition-[border-color,background-color,box-shadow] ${
        on ? "border-primary bg-tint shadow-[0_0_0_1px_var(--color-primary)]" : "border-line bg-card hover:border-ies-line-strong hover:bg-surface"
      } ${large ? "min-h-32" : ""}`}
    >
      {on && (
        <span className="absolute end-3 top-3 flex size-5 items-center justify-center rounded-full bg-primary text-white">
          <Check aria-hidden className="size-3.5" />
        </span>
      )}
      <span className="pe-6 font-semibold text-heading">{title}</span>
      {text && <span className="mt-1 text-xs leading-5 text-muted">{text}</span>}
      {children}
    </button>
  );
}

function Floors({ n }: { n: number }) {
  return (
    <span aria-hidden className="mt-2 flex flex-col-reverse gap-0.5">
      {Array.from({ length: 3 }, (_, i) => (
        <span key={i} className={`h-2.5 w-12 rounded-[2px] ${i < n ? "bg-primary" : "bg-line"}`} />
      ))}
    </span>
  );
}

function NumberField({ id, label, hint, value, onChange, className = "" }: { id: string; label: string; hint?: string; value: number; onChange: (v: number) => void; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <input id={id} inputMode="decimal" className={inputClass()} value={value || ""} placeholder="0" onChange={(e) => onChange(num(e.target.value))} aria-describedby={hint ? `${id}-h` : undefined} />
      {hint && (
        <p id={`${id}-h`} className="mt-1 text-xs text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (v: number) => void; label: string }) {
  return (
    <div className="inline-flex items-center rounded-btn border border-line">
      <button type="button" className="flex size-11 items-center justify-center text-lg text-heading hover:bg-surface disabled:opacity-40" disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`إنقاص ${label}`}>
        −
      </button>
      <span className="min-w-10 text-center font-semibold tabular-nums" aria-live="polite">
        {value}
      </span>
      <button type="button" className="flex size-11 items-center justify-center text-lg text-heading hover:bg-surface disabled:opacity-40" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`زيادة ${label}`}>
        +
      </button>
    </div>
  );
}

function Toggle({ on, onChange, title, text }: { on: boolean; onChange: (v: boolean) => void; title: string; text: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className={`flex items-center justify-between gap-3 rounded-lg border p-4 text-start transition-colors ${on ? "border-primary bg-tint" : "border-line hover:bg-surface"}`}>
      <span>
        <span className="block font-semibold text-heading">{title}</span>
        <span className="block text-xs text-muted">{text}</span>
      </span>
      <span aria-hidden className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${on ? "bg-primary" : "bg-line"}`}>
        <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-[inset-inline-start] ${on ? "start-[1.375rem]" : "start-0.5"}`} />
      </span>
    </button>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-3 px-5 py-2.5">
      <dt className="text-muted">{k}</dt>
      <dd className="font-semibold text-heading">{v}</dd>
    </div>
  );
}

function Stat({ icon: Icon, k, v }: { icon: typeof Ruler; k: string; v: string }) {
  return (
    <div className="rounded-lg bg-white/10 p-3 ring-1 ring-white/15">
      <dt className="flex items-center gap-1.5 text-xs text-white/70">
        <Icon aria-hidden className="size-3.5" />
        {k}
      </dt>
      <dd className="mt-1 font-semibold">{v}</dd>
    </div>
  );
}

function LineRow({ color, label, amount }: { color: string; label: string; amount: number }) {
  return (
    <li className="flex items-center justify-between gap-3 text-sm">
      <span className="flex items-center gap-2 text-muted">
        <span aria-hidden className="size-2.5 rounded-sm" style={{ background: color }} />
        {label}
      </span>
      <span className="tabular-nums text-muted">
        {fmtIQD(amount)}
      </span>
    </li>
  );
}

function NextLink({ href, icon: Icon, title, text }: { href: string; icon: typeof Home; title: string; text: string }) {
  return (
    <li>
      <Link href={href} className="group flex items-center gap-3 rounded-lg border border-line p-3 transition-colors hover:border-primary hover:bg-tint">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-sky text-primary">
          <Icon aria-hidden className="size-5" strokeWidth={1.7} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-heading">{title}</span>
          <span className="block text-xs text-muted">{text}</span>
        </span>
        <ArrowLeft aria-hidden className="size-4 text-muted transition-transform group-hover:-translate-x-0.5 ltr:rotate-180" />
      </Link>
    </li>
  );
}
