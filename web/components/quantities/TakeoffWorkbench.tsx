"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, ArrowLeft, ArrowRight, BadgeCheck, BrickWall, Building2, CheckCircle2, Combine, FileDown, Loader2, PaintRoller, Layers3, Plus, RotateCcw, Ruler, Settings2, Trash2, Wrench, type LucideIcon } from "lucide-react";
import { resolveConfig, type ConfigOverrides } from "@/config/quantities";
import { computeQuantities } from "@/lib/quantities/engine";
import { openingNo, wallNo } from "@/lib/quantities/engine/walls";
import { roomNo } from "@/lib/quantities/engine/rooms";
import type { ExtractResult } from "@/lib/quantities/extract";
import { floorFinishLabels, type BarN, type BarS, type FloorFinish, type QModel, type QResult, type RebarInput } from "@/lib/quantities/model";
import { applyElements, applyFoundation, newWall, roomArea, setWallLength, user, wallLength, type ElementsInput, type FoundationInput } from "@/lib/quantities/workbench";
import { btn, inputClass } from "@/components/ui/controls";
import { BoqView, LinesView, PlanSvg, SelectionCard, SrcTag, TableView } from "./QuantityViews";
import { reviewLabels, type ReviewStatus } from "@/lib/quantities/review";
import { materialSummary, modeLabels, modeSections, type SummaryGroup, type TakeoffMode } from "@/lib/quantities/material-summary";

/**
 * شاشة حصر الكميات من المخطط (ديسمبر 2026):
 *  1. المخطط والمقياس (صفحة العارض) ← 2. مراجعة ما استخرجه النظام وتصحيحه ← 3. المعلومات الأساسية والتسليح ← 4. النتائج والتقرير.
 * الحساب يجري في المتصفح فوراً (محرك صافٍ)، والتقرير PDF يُولَّد في الخادم من النموذج نفسه.
 * لا يُطلب من المستخدم ما يُستخرج من المخطط بثقة (الأطوال والمساحات والفتحات)، بل يراجعه ويصححه فقط.
 */

type Props = { planId: string; page: number; mpu: number | null; fileName: string; canApprove: boolean; userName: string | null };
type Saved = { mpu: number; model: QModel; foundation: FoundationInput; overrides: ConfigOverrides; status?: ReviewStatus; elements?: ElementsInput; mode?: TakeoffMode };
type Tab = "walls" | "rooms" | "openings";
type WizStep = 1 | 2 | 3 | 4;

const storeKey = (planId: string, page: number) => `ies.qtakeoff.${planId}.${page}`;
const r2 = (v: number) => Math.round(v * 100) / 100;

export default function TakeoffWorkbench({ planId, page, mpu, fileName, canApprove, userName }: Props) {
  const [ex, setEx] = useState<ExtractResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [model, setModel] = useState<QModel | null>(null);
  const [foundation, setFoundation] = useState<FoundationInput>({ type: "" });
  const [overrides, setOverrides] = useState<ConfigOverrides>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("walls");
  const [restored, setRestored] = useState(false);
  /** حالة النتائج: آلية أولية ⇐ بعد مراجعة المستخدم ⇐ مراجعة هندسياً (للمهندسين ومقدمي الخدمة فقط) */
  const [status, setStatus] = useState<ReviewStatus>("auto");
  /** العناصر الإنشائية المضافة (لا يُحسب غير المضاف) */
  const [elements, setElements] = useState<ElementsInput>({});
  /** نوع الحصر: الهيكل أو التشطيبات — يحدد المدخلات والنتائج والتقرير */
  const [mode, setMode] = useState<TakeoffMode>("structure");
  /** خطوات الشاشة: ① المخطط ② نوع الحصر ③ المدخلات ④ النتائج */
  const [step, setStep] = useState<WizStep>(1);
  const [fixing, setFixing] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const loaded = useRef(false);

  const load = (fresh: boolean) => {
    setError(null);
    setEx(null);
    fetch(`/api/quantities/plans/${planId}/extract?page=${page}${mpu ? `&mpu=${mpu}` : ""}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "تعذّرت قراءة المخطط.");
        return j as ExtractResult;
      })
      .then((res) => {
        setEx(res);
        let saved: Saved | null = null;
        if (!fresh) {
          try {
            const s = localStorage.getItem(storeKey(planId, page));
            if (s) saved = JSON.parse(s) as Saved;
          } catch {
            /* لا تخزين في هذا المتصفح */
          }
        }
        if (saved && Math.abs(saved.mpu / res.mpu - 1) < 1e-9) {
          setModel(saved.model);
          setFoundation(saved.foundation ?? { type: "" });
          setOverrides(saved.overrides ?? {});
          setStatus(saved.status ?? "auto");
          setElements(saved.elements ?? {});
          setMode(saved.mode ?? "structure");
          setRestored(true);
        } else {
          setModel(res.model);
          setFoundation({ type: "" });
          setOverrides({});
          setStatus("auto");
          setElements({});
          setRestored(false);
        }
        loaded.current = true;
      })
      .catch((e: Error) => setError(e.message));
  };

  useEffect(() => {
    load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planId, page, mpu]);

  // حفظ العمل في هذا المتصفح
  useEffect(() => {
    if (!loaded.current || !model || !ex) return;
    try {
      localStorage.setItem(storeKey(planId, page), JSON.stringify({ mpu: ex.mpu, model, foundation, overrides, status, elements, mode } satisfies Saved));
    } catch {
      /* تجاهل */
    }
  }, [model, foundation, overrides, status, elements, mode, ex, planId, page]);

  const cfg = useMemo(() => resolveConfig(overrides), [overrides]);
  const applied = useMemo(() => {
    if (!model) return null;
    const c = resolveConfig(overrides);
    const f = applyFoundation(model, foundation);
    const e = applyElements(f.model, foundation.type, elements, { riser: c.stairs.riser.value, tread: c.stairs.tread.value, waist: c.stairs.waist.value, width: c.stairs.width.value });
    return { model: e.model, missing: [...(elements.foundation ? f.missing : []), ...e.missing] };
  }, [model, foundation, elements, overrides]);
  const result = useMemo<QResult | null>(() => {
    if (!applied) return null;
    try {
      return computeQuantities(applied.model, cfg);
    } catch {
      return null;
    }
  }, [applied, cfg]);
  const low = cfg.general.lowConfidence.value;

  if (error)
    return (
      <div className="mx-auto max-w-3xl px-5 py-10">
        <p role="alert" className="flex items-start gap-2 rounded-md border border-danger/30 bg-danger-soft p-4 text-sm text-danger">
          <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" /> {error}
        </p>
        <Link href={`/quantities/plan/${planId}`} className={`${btn.outline} mt-4`}>
          العودة إلى المخطط والمقياس
        </Link>
      </div>
    );
  if (!ex || !model || !applied)
    return (
      <p className="flex items-center justify-center gap-2 py-20 text-sm text-muted">
        <Loader2 aria-hidden className="size-4 animate-spin" /> جارٍ قراءة المخطط واستخراج الجدران والغرف…
      </p>
    );

  // أي تعديل بعد المراجعة يعيد النتائج إلى «بعد مراجعة المستخدم» على الأكثر: الاعتماد الهندسي يخص نسخة بعينها
  const edit = (fn: (m: QModel) => QModel) => {
    setModel((m) => (m ? fn(m) : m));
    setStatus((st) => (st === "approved" ? "reviewed" : st));
  };
  const setCfg = (g: keyof ConfigOverrides, k: string, v: number | null) =>
    setOverrides((o) => {
      const grp = { ...((o[g] as Record<string, number>) ?? {}) };
      if (v === null) delete grp[k];
      else grp[k] = v;
      return { ...o, [g]: grp };
    });
  const rebar: RebarInput = model.rebar ?? {};
  const setRebar = (fn: (r: RebarInput) => RebarInput) => edit((m) => ({ ...m, rebar: fn(m.rebar ?? {}) }));

  async function downloadPdf() {
    setPdfBusy(true);
    setPdfError(null);
    try {
      const r = await fetch(`/api/quantities/plans/${planId}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: applied!.model, overrides, missing: applied!.missing, page, mpu: ex!.mpu, status, mode }),
      });
      if (!r.ok) {
        const t = (await r.text().catch(() => "")).trim();
        // رد نصي قصير = رسالة الخادم؛ غير ذلك (فارغ أو صفحة خطأ) نعرض رمز الحالة ليُعرف السبب
        throw new Error(t && t.length < 400 && !t.startsWith("<") ? t : `تعذّر إصدار التقرير (رمز ${r.status}).`);
      }
      const type = r.headers.get("Content-Type") ?? "";
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      if (type.includes("pdf")) {
        const a = document.createElement("a");
        a.href = url;
        a.download = `حصر-كميات-${fileName.replace(/\.[^.]+$/, "")}.pdf`;
        a.click();
      } else window.open(url, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      setPdfError((e as Error).message);
    } finally {
      setPdfBusy(false);
    }
  }

  const totalWall = model.walls.reduce((s, w) => s + wallLength(w), 0);

  const extCount = model.walls.filter((w) => w.kind.v === "external").length;
  const extLen = model.walls.filter((w) => w.kind.v === "external").reduce((s, w) => s + wallLength(w), 0);
  const roomsArea = model.rooms.reduce((s, r) => s + roomArea(r.polygon), 0);
  const doors = model.openings.filter((o) => o.type === "door").length;
  const windows = model.openings.filter((o) => o.type === "window").length;
  const conflicts = ex.dimCheck?.filter((c) => !c.ok).length ?? 0;
  const go = (n: WizStep) => {
    setStep(n);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-5 py-8 sm:px-6">
      <Wizard step={step} go={go} />

      {restored && step === 1 && (
        <p className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-sand px-4 py-3 text-sm text-charcoal">
          استُعيدت تصحيحاتك السابقة لهذا المخطط من هذا المتصفح.
          <button type="button" className={btn.ghost} onClick={() => load(true)}>
            <RotateCcw aria-hidden className="size-4" /> إعادة القراءة من المخطط
          </button>
        </p>
      )}

      {/* ① المخطط وما قُرئ منه */}
      {step === 1 && (
        <>
          <section className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(300px,1fr)]" aria-labelledby="plan-title">
            <div className="ies-card p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 id="plan-title" className="text-lg font-bold text-heading">
                  المخطط كما قرأه النظام
                </h2>
                <p className="flex flex-wrap items-center gap-3 text-xs text-muted">
                  <span>
                    <Swatch c="#B3261E" /> جدار خارجي
                  </span>
                  <span>
                    <Swatch c="#1E5AA8" /> جدار داخلي
                  </span>
                  <span>
                    <Swatch c="#C6A45C" /> المختار
                  </span>
                </p>
              </div>
              <PlanSvg
                m={model}
                cfg={cfg}
                clean={!fixing}
                selected={selected}
                onSelect={(id) => {
                  setSelected(id);
                  if (id) setTab(model.rooms.some((r) => r.id === id) ? "rooms" : "walls");
                }}
              />
              {selected && result && <SelectionCard m={model} result={result} id={selected} onClose={() => setSelected(null)} />}
            </div>

            <aside className="space-y-4">
              <div className="ies-card p-5">
                <h3 className="text-base font-bold text-heading">ما قرأناه من المخطط</h3>
                <dl className="mt-3 divide-y divide-line/70 text-sm">
                  <Fact label="مساحة البناء" value={result ? `${result.builtArea.perFloor.toLocaleString("en-US")} م²` : "—"} />
                  <Fact label="الغرف والفضاءات" value={`${model.rooms.length} · ${r2(roomsArea)} م²`} />
                  <Fact label="الجدران الخارجية" value={`${extCount} · ${r2(extLen)} م`} />
                  <Fact label="الجدران الداخلية" value={`${model.walls.length - extCount} · ${r2(totalWall - extLen)} م`} />
                  <Fact label="الأبواب والشبابيك" value={`${doors} باب · ${windows} شباك`} />
                </dl>
                <p className="mt-3 text-xs text-muted">انقر أي غرفة أو جدار على المخطط لعرض قياساته.</p>
              </div>

              {(ex.warnings.length > 0 || conflicts > 0) && (
                <details className="ies-card p-4 text-sm">
                  <summary className="flex cursor-pointer items-center gap-2 font-semibold text-warn">
                    <AlertTriangle aria-hidden className="size-4" /> ملاحظات القراءة ({ex.warnings.length + (conflicts ? 1 : 0)})
                  </summary>
                  <ul className="mt-2 space-y-1.5 text-xs leading-6 text-charcoal">
                    {ex.warnings.map((w, i) => (
                      <li key={i}>• {w}</li>
                    ))}
                  </ul>
                  {ex.dimCheck?.length > 0 && (
                    <div className="mt-3">
                      <DimCheckView checks={ex.dimCheck} />
                    </div>
                  )}
                </details>
              )}

              <div className="flex flex-col gap-2">
                <button type="button" className={`${btn.primary} justify-center py-3 text-base`} onClick={() => (setFixing(false), go(2))}>
                  <CheckCircle2 aria-hidden className="size-5" /> القراءة صحيحة، التالي
                </button>
                <button type="button" className={`${btn.outline} justify-center`} onClick={() => setFixing((v) => !v)} aria-expanded={fixing}>
                  <Wrench aria-hidden className="size-4" /> {fixing ? "إخفاء التصحيح" : "تصحيح الجدران أو الغرف"}
                </button>
              </div>
            </aside>
          </section>

          {fixing && (
            <section className="ies-card p-4" aria-label="تصحيح القراءة">
              <div role="tablist" aria-label="التصحيح" className="mb-3 flex flex-wrap gap-2">
                {(
                  [
                    ["walls", `الجدران (${model.walls.length})`],
                    ["rooms", `الغرف (${model.rooms.length})`],
                    ["openings", `الأبواب والشبابيك (${model.openings.length})`],
                  ] as [Tab, string][]
                ).map(([k, l]) => (
                  <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-sm border px-3 py-1.5 text-sm ${tab === k ? "border-primary bg-primary text-white" : "border-line bg-white text-charcoal"}`}>
                    {l}
                  </button>
                ))}
              </div>
              {tab === "walls" && (
                <>
                  <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-muted">سماكة موحّدة:</span>
                    {(["external", "internal"] as const).map((k) => (
                      <ThicknessAll key={k} kind={k} onApply={(t) => edit((m) => ({ ...m, walls: m.walls.map((w) => (w.kind.v === k ? { ...w, t: user(t) } : w)) }))} />
                    ))}
                  </div>
                  <WallsEditor model={model} edit={edit} selected={selected} setSelected={setSelected} low={low} />
                </>
              )}
              {tab === "rooms" && <RoomsEditor model={model} edit={edit} selected={selected} setSelected={setSelected} />}
              {tab === "openings" && <OpeningsEditor model={model} edit={edit} />}
            </section>
          )}
        </>
      )}

      {/* ② نوع الحصر */}
      {step === 2 && (
        <section className="ies-card p-6" aria-labelledby="mode-title">
          <h2 id="mode-title" className="text-lg font-bold text-heading">
            شنو تريد تحصر؟
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2" role="radiogroup" aria-label="نوع الحصر">
            {(
              [
                ["structure", Building2, "الكونكريت والحديد والطابوق", "الأساس، الجسور، الأعمدة، السقف، الدرج، والجدران."],
                ["finishes", PaintRoller, "اللياسة والصبغ والأرضيات", "لكل غرفة من المخطط: البياض، الصبغ، التبليط، الكاشي، واللبخ الخارجي."],
              ] as [TakeoffMode, typeof Building2, string, string][]
            ).map(([k, Icon, head, note]) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={mode === k}
                onClick={() => (setMode(k), go(3))}
                className={`flex items-start gap-4 rounded-lg border-2 p-5 text-start transition ${mode === k ? "border-primary bg-accent-soft" : "border-line bg-white hover:border-primary/50"}`}
              >
                <span className="flex size-12 shrink-0 items-center justify-center rounded-md bg-primary text-white">
                  <Icon aria-hidden className="size-6" />
                </span>
                <span>
                  <span className="block text-lg font-bold text-heading">{modeLabels[k]}</span>
                  <span className="mt-0.5 block text-sm font-semibold text-charcoal">{head}</span>
                  <span className="mt-1 block text-xs text-muted">{note}</span>
                </span>
              </button>
            ))}
          </div>
          <NavRow back={() => go(1)} next={() => go(3)} />
        </section>
      )}

      {/* ③ المدخلات */}
      {step === 3 && (
        <section className="space-y-4" aria-labelledby="inputs-title">
          <h2 id="inputs-title" className="text-lg font-bold text-heading">
            معلومات {modeLabels[mode]}
          </h2>

          <InputGroup icon={Building2} title="البناية">
            <Field label="عدد الطوابق">
              <Num value={model.floor.count.v} step={1} onChange={(v) => v && edit((m) => ({ ...m, floor: { ...m.floor, count: user(Math.round(v)) } }))} />
            </Field>
            <Field label="ارتفاع الطابق (م)">
              <Num value={model.floor.height.v} onChange={(v) => v && edit((m) => ({ ...m, floor: { ...m.floor, height: user(v) } }))} />
            </Field>
            <Field label="سمك السقف (م)">
              <Num value={model.floor.slab.v} onChange={(v) => v && edit((m) => ({ ...m, floor: { ...m.floor, slab: user(v) } }))} />
            </Field>
          </InputGroup>

          {mode === "structure" && (
            <>
              <InputGroup icon={BrickWall} title="الجدران" note={`الطابوق = مساحة الجدران من المخطط (بعد خصم الأبواب والشبابيك) × ${cfg.brick.perM2.value} طابوقة لكل م².`}>
                <Field label="طابوق لكل م²">
                  <Num value={cfg.brick.perM2.value} step={1} onChange={(v) => setCfg("brick", "perM2", v)} />
                </Field>
                <Field label="هدر الطابوق (%)">
                  <Num value={cfg.brick.perM2Waste.value} step={1} onChange={(v) => setCfg("brick", "perM2Waste", v)} />
                </Field>
              </InputGroup>

              <ElementsForm
                elements={elements}
                setElements={setElements}
                foundation={foundation}
                setFoundation={setFoundation}
                cfg={cfg}
                setCfg={setCfg}
                totalWall={r2(totalWall)}
                slab={model.floor.slab.v}
                setSlab={(v) => edit((m) => ({ ...m, floor: { ...m.floor, slab: user(v) } }))}
                footprintArea={model.footprint ? r2(roomArea(model.footprint.polygon)) : null}
                foundColumns={model.columns.length}
                foundStairs={model.stairs.length}
                openings={model.openings.length}
                missing={applied.missing}
              />
            </>
          )}

          {mode === "finishes" && (
            <InputGroup icon={PaintRoller} title="التشطيبات" note="نوع أرضية كل غرفة يُغيَّر من «تصحيح الجدران أو الغرف» في الخطوة الأولى.">
              <Field label="عدد أوجه الصبغ">
                <Num value={cfg.paint.coats.value} step={1} onChange={(v) => setCfg("paint", "coats", v ? Math.round(v) : null)} />
              </Field>
              <Field label="مقاس بلاطة الأرضية (سم)">
                <Num value={cfg.tiles.floorTileL.value * 100} step={5} onChange={(v) => (setCfg("tiles", "floorTileL", v ? v / 100 : null), setCfg("tiles", "floorTileW", v ? v / 100 : null))} />
              </Field>
              <Field label="هدر البلاط (%)">
                <Num value={cfg.tiles.waste.value} step={1} onChange={(v) => setCfg("tiles", "waste", v)} />
              </Field>
            </InputGroup>
          )}

          <details className="ies-card p-4">
            <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-charcoal">
              <Settings2 aria-hidden className="size-4" /> إعدادات متقدمة (للمهندس)
            </summary>
            <div className="mt-4 space-y-4">
              {mode === "structure" ? (
                <>
                  <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
                    <Field label="عمق الجسر (م)">
                      <Num value={model.floor.beamDepth.v} onChange={(v) => v !== null && edit((m) => ({ ...m, floor: { ...m.floor, beamDepth: user(v) } }))} />
                    </Field>
                    <Field label="طول الطابوقة (سم)">
                      <Num value={cfg.brick.l.value * 100} onChange={(v) => setCfg("brick", "l", v ? v / 100 : null)} />
                    </Field>
                    <Field label="عرض الطابوقة (سم)">
                      <Num value={cfg.brick.w.value * 100} onChange={(v) => setCfg("brick", "w", v ? v / 100 : null)} />
                    </Field>
                    <Field label="ارتفاع الطابوقة (سم)">
                      <Num value={cfg.brick.h.value * 100} onChange={(v) => setCfg("brick", "h", v ? v / 100 : null)} />
                    </Field>
                    <Field label="سمك المونة (سم)">
                      <Num value={cfg.brick.joint.value * 100} onChange={(v) => setCfg("brick", "joint", v !== null ? v / 100 : null)} />
                    </Field>
                    <Field label="خلطة المونة 1:n">
                      <Num value={cfg.mortar.sand.value} step={1} onChange={(v) => setCfg("mortar", "sand", v)} />
                    </Field>
                  </div>
                  <details className="rounded-md border border-line p-4">
                    <summary className="cursor-pointer text-sm font-semibold text-charcoal">تسليح مفصّل من المخطط الإنشائي</summary>
                    <p className="mt-2 text-xs text-muted">إذا أدخلت تفاصيل تسليح عنصر هنا، يُحسب حديده من التفاصيل بدل النسبة.</p>
                    <RebarForm rebar={rebar} setRebar={setRebar} hasFootings={foundation.type === "isolated"} hasStrips={foundation.type === "strip"} hasRaft={foundation.type === "raft"} stripLen={r2(totalWall)} />
                  </details>
                </>
              ) : (
                <>
                  <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
                    <Field label="سمك اللبخ السمنتي (سم)">
                      <Num value={cfg.plaster.cementThickness.value * 100} step={0.5} onChange={(v) => setCfg("plaster", "cementThickness", v ? v / 100 : null)} />
                    </Field>
                    <Field label="سمك البياض الجصي (سم)">
                      <Num value={cfg.plaster.gypsumThickness.value * 100} step={0.5} onChange={(v) => setCfg("plaster", "gypsumThickness", v ? v / 100 : null)} />
                    </Field>
                    <Field label="تغطية لتر الصبغ (م²/وجه)">
                      <Num value={cfg.paint.coverage.value} step={0.5} onChange={(v) => setCfg("paint", "coverage", v)} />
                    </Field>
                  </div>
                  <Toggle on={cfg.plaster.includeReveals.value > 0} label="حساب أكتاف الفتحات في اللياسة" onChange={(on) => setCfg("plaster", "includeReveals", on ? 1 : 0)} />
                </>
              )}
            </div>
          </details>

          <NavRow back={() => go(2)} next={() => go(4)} nextLabel="احسب الكميات" />
        </section>
      )}

      {/* ④ النتائج */}
      {step === 4 && (
        <>
          {result ? (
            <Results result={result} groups={materialSummary(applied.model, cfg, result, mode)} mode={mode} low={low} onPdf={downloadPdf} pdfBusy={pdfBusy} pdfError={pdfError} />
          ) : (
            <p className="text-sm text-danger">تعذّر الحساب بهذه القيم. راجع المدخلات.</p>
          )}
          <ReviewBar status={status} setStatus={setStatus} canApprove={canApprove} userName={userName} />
          <NavRow back={() => go(3)} backLabel="تعديل المدخلات" />
        </>
      )}
    </div>
  );
}

/* ───────────── أجزاء الشاشة ───────────── */

const WIZ: [WizStep, string][] = [
  [1, "المخطط"],
  [2, "نوع الحصر"],
  [3, "المعلومات"],
  [4, "النتائج"],
];

function Wizard({ step, go }: { step: WizStep; go: (n: WizStep) => void }) {
  return (
    <nav aria-label="خطوات الحصر">
      <ol className="grid grid-cols-4 gap-2">
        {WIZ.map(([n, label]) => {
          const active = n === step;
          const done = n < step;
          return (
            <li key={n}>
              <button
                type="button"
                onClick={() => go(n)}
                aria-current={active ? "step" : undefined}
                className={`flex w-full items-center gap-2 rounded-md border px-3 py-2.5 text-sm transition ${active ? "border-primary bg-primary text-white" : done ? "border-primary/40 bg-accent-soft text-primary" : "border-line bg-white text-muted hover:border-primary/40"}`}
              >
                <span className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${active ? "bg-white text-primary" : done ? "bg-primary text-white" : "bg-surface text-muted"}`}>{done ? "✓" : n}</span>
                <span className="truncate font-semibold">{label}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <dt className="text-muted">{label}</dt>
      <dd className="font-bold tabular-nums text-ink">{value}</dd>
    </div>
  );
}

function InputGroup({ icon: Icon, title, note, children }: { icon: LucideIcon; title: string; note?: string; children: ReactNode }) {
  return (
    <section className="ies-card p-5">
      <h3 className="flex items-center gap-2 text-base font-bold text-heading">
        <span className="flex size-8 items-center justify-center rounded-md bg-accent-soft text-primary">
          <Icon aria-hidden className="size-4" />
        </span>
        {title}
      </h3>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
      <div className="mt-4 grid gap-4 sm:grid-cols-3">{children}</div>
    </section>
  );
}

function NavRow({ back, next, backLabel = "رجوع", nextLabel = "التالي" }: { back?: () => void; next?: () => void; backLabel?: string; nextLabel?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 pt-2">
      {back ? (
        <button type="button" className={btn.outline} onClick={back}>
          <ArrowRight aria-hidden className="size-4" /> {backLabel}
        </button>
      ) : (
        <span />
      )}
      {next && (
        <button type="button" className={`${btn.primary} px-6 py-2.5 text-base`} onClick={next}>
          {nextLabel} <ArrowLeft aria-hidden className="size-4" />
        </button>
      )}
    </div>
  );
}


const Swatch = ({ c }: { c: string }) => <span aria-hidden className="inline-block size-2.5 rounded-sm align-middle" style={{ background: c }} />;

function Field({ label, src, children }: { label: string; src?: QModel["floor"]["height"]["src"]; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 flex items-center justify-between gap-2 text-xs font-semibold text-ink">
        {label}
        {src && <SrcTag src={src} conf={null} low={0} />}
      </span>
      {children}
    </label>
  );
}

/** حقل رقمي يقبل الفراغ (null = غير معروف) */
function Num({ value, onChange, step = 0.01, placeholder }: { value: number | null | undefined; onChange: (v: number | null) => void; step?: number; placeholder?: string }) {
  const show = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(r2(v)));
  const [text, setText] = useState(show(value));
  // مزامنة النص عند تغيّر القيمة من خارج الحقل (مثل «تطبيق على كل الجدران»)
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    if (text.trim() === "" ? value !== null && value !== undefined : Number(text) !== value) setText(show(value));
  }
  return (
    <input
      type="number"
      dir="ltr"
      inputMode="decimal"
      step={step}
      value={text}
      placeholder={placeholder ?? "—"}
      onChange={(e) => {
        setText(e.target.value);
        const raw = e.target.value.trim();
        if (raw === "") return onChange(null);
        const v = Number(raw);
        if (Number.isFinite(v) && v >= 0) onChange(v);
      }}
      className={inputClass()}
    />
  );
}

function ThicknessAll({ kind, onApply }: { kind: "external" | "internal"; onApply: (t: number) => void }) {
  const [v, setV] = useState<number | null>(null);
  return (
    <span className="inline-flex items-center gap-1">
      <span>{kind === "external" ? "الخارجية" : "الداخلية"}</span>
      <span className="w-20">
        <Num value={v} onChange={setV} placeholder="م" />
      </span>
      <button type="button" className={btn.ghost} disabled={!v} onClick={() => v && onApply(v)}>
        تطبيق
      </button>
    </span>
  );
}

type EditProps = { model: QModel; edit: (fn: (m: QModel) => QModel) => void };

function WallsEditor({ model, edit, selected, setSelected, low }: EditProps & { selected: string | null; setSelected: (id: string | null) => void; low: number }) {
  const [L, setL] = useState<number | null>(null);
  const [T, setT] = useState<number | null>(null);
  const [K, setK] = useState<"external" | "internal">("internal");
  const patch = (id: string, fn: (w: QModel["walls"][number]) => QModel["walls"][number]) => edit((m) => ({ ...m, walls: m.walls.map((w) => (w.id === id ? fn(w) : w)) }));
  return (
    <div className="space-y-3">
      <div className="max-h-[60vh] overflow-auto rounded-sm border border-line">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="sticky top-0 bg-surface text-xs text-muted">
            <tr>
              <th className="px-2 py-2 text-start">الجدار</th>
              <th className="px-2 py-2 text-start">النوع</th>
              <th className="px-2 py-2 text-start">الطول (م)</th>
              <th className="px-2 py-2 text-start">السماكة (م)</th>
              <th className="px-2 py-2 text-start">تحت جسر</th>
              <th className="px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {model.walls.map((w, i) => (
              <tr key={w.id} className={`border-t border-line/70 ${selected === w.id ? "bg-gold-soft" : ""}`} onClick={() => setSelected(w.id)}>
                <td className="px-2 py-1.5 font-semibold">
                  {wallNo(i)}
                  <span className="block">
                    <SrcTag src={w.geo.src} conf={w.geo.conf ?? null} low={low} />
                  </span>
                </td>
                <td className="px-2 py-1.5">
                  <select value={w.kind.v} onChange={(e) => patch(w.id, (x) => ({ ...x, kind: user(e.target.value as "external" | "internal") }))} className={inputClass()}>
                    <option value="external">خارجي</option>
                    <option value="internal">داخلي</option>
                  </select>
                </td>
                <td className="w-24 px-2 py-1.5">
                  <Num value={wallLength(w)} onChange={(v) => v && patch(w.id, (x) => setWallLength(x, v))} />
                </td>
                <td className="w-24 px-2 py-1.5">
                  <Num value={w.t.v} onChange={(v) => v && patch(w.id, (x) => ({ ...x, t: user(v) }))} />
                </td>
                <td className="px-2 py-1.5 text-center">
                  <input type="checkbox" aria-label="تحت جسر" checked={w.underBeam.v} onChange={(e) => patch(w.id, (x) => ({ ...x, underBeam: user(e.target.checked) }))} className="size-4 accent-primary" />
                </td>
                <td className="px-2 py-1.5">
                  <button type="button" className="text-muted hover:text-danger" aria-label={`حذف ${wallNo(i)}`} onClick={() => edit((m) => ({ ...m, walls: m.walls.filter((x) => x.id !== w.id), openings: m.openings.filter((o) => o.wallId !== w.id) }))}>
                    <Trash2 className="size-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-end gap-2 rounded-sm border border-dashed border-line p-3">
        <span className="w-full text-xs font-semibold text-charcoal">جدار لم يكتشفه النظام</span>
        <label className="w-24 text-xs">
          الطول (م)
          <Num value={L} onChange={setL} />
        </label>
        <label className="w-24 text-xs">
          السماكة (م)
          <Num value={T} onChange={setT} />
        </label>
        <select value={K} onChange={(e) => setK(e.target.value as "external" | "internal")} className={`${inputClass()} w-28`}>
          <option value="internal">داخلي</option>
          <option value="external">خارجي</option>
        </select>
        <button type="button" className={btn.outline} disabled={!L || !T} onClick={() => L && T && edit((m) => ({ ...m, walls: [...m.walls, newWall(m, L, T, K)] }))}>
          <Plus aria-hidden className="size-4" /> إضافة
        </button>
      </div>
    </div>
  );
}

function RoomsEditor({ model, edit, selected, setSelected }: EditProps & { selected: string | null; setSelected: (id: string | null) => void }) {
  const patch = (id: string, fn: (r: QModel["rooms"][number]) => QModel["rooms"][number]) => edit((m) => ({ ...m, rooms: m.rooms.map((r) => (r.id === id ? fn(r) : r)) }));
  const [mergeWith, setMergeWith] = useState("");
  const [mergeMsg, setMergeMsg] = useState<string | null>(null);
  const sel = model.rooms.find((r) => r.id === selected) ?? null;
  async function merge() {
    if (!sel || !mergeWith) return;
    // jsts تُحمَّل عند الحاجة فقط
    const { mergeRooms } = await import("@/lib/quantities/merge");
    const before = roomArea(sel.polygon) + roomArea(model.rooms.find((r) => r.id === mergeWith)?.polygon ?? []);
    const r = mergeRooms(model, sel.id, mergeWith);
    if (r.error) return setMergeMsg(r.error);
    const after = roomArea(r.model.rooms.find((x) => x.id === sel.id)!.polygon);
    edit(() => r.model);
    setMergeWith("");
    setMergeMsg(`دُمجت الغرفتان: ${r2(before)} م² ⇐ ${r2(after)} م² (الفرق مساحة الخط الفاصل بينهما).`);
  }
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted">انقر صف الغرفة لتمييزها وجدرانها على المخطط. إذا قسّم خطُّ أثاث أو حوضٌ غرفةً واحدة إلى جزأين، اختر الجزء الأول ثم «دمج مع» الجزء الثاني.</p>
      {sel && (
        <div className="flex flex-wrap items-end gap-2 rounded-md border border-line bg-sand p-3 text-sm">
          <span className="font-semibold">دمج {roomNo(model.rooms.indexOf(sel))} مع:</span>
          <select value={mergeWith} onChange={(e) => (setMergeWith(e.target.value), setMergeMsg(null))} className={`${inputClass()} max-w-[220px]`} aria-label="الغرفة المدمجة">
            <option value="">اختر غرفة ملاصقة</option>
            {model.rooms.map((r, i) =>
              r.id === sel.id ? null : (
                <option key={r.id} value={r.id}>
                  {roomNo(i)} — {r.name} ({r2(roomArea(r.polygon))} م²)
                </option>
              ),
            )}
          </select>
          <button type="button" className={btn.outline} disabled={!mergeWith} onClick={merge}>
            <Combine aria-hidden className="size-4" /> دمج
          </button>
          {mergeMsg && <p className="w-full text-xs text-charcoal">{mergeMsg}</p>}
        </div>
      )}
      <div className="max-h-[60vh] overflow-auto rounded-sm border border-line">
        <table className="w-full min-w-[520px] text-sm">
          <thead className="sticky top-0 bg-surface text-xs text-muted">
            <tr>
              <th className="px-2 py-2 text-start">الغرفة</th>
              <th className="px-2 py-2 text-start">الاسم</th>
              <th className="px-2 py-2 text-start">النوع</th>
              <th className="px-2 py-2 text-start">الأرضية</th>
              <th className="px-2 py-2 text-start">المساحة (م²)</th>
              <th className="px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {model.rooms.map((r, i) => (
              <tr key={r.id} className={`border-t border-line/70 ${selected === r.id ? "bg-gold-soft" : ""}`} onClick={() => (setSelected(r.id), setMergeMsg(null))}>
                <td className="px-2 py-1.5 font-semibold">{roomNo(i)}</td>
                <td className="px-2 py-1.5">
                  <input value={r.name} onChange={(e) => patch(r.id, (x) => ({ ...x, name: e.target.value.slice(0, 60) }))} className={inputClass()} />
                </td>
                <td className="px-2 py-1.5">
                  <select value={r.wet.v ?? ""} onChange={(e) => patch(r.id, (x) => ({ ...x, wet: user((e.target.value || null) as "bath" | "kitchen" | null) }))} className={inputClass()}>
                    <option value="">غرفة عادية</option>
                    <option value="bath">حمام/مرافق</option>
                    <option value="kitchen">مطبخ</option>
                  </select>
                </td>
                <td className="px-2 py-1.5">
                  <select value={r.floor.v} onChange={(e) => patch(r.id, (x) => ({ ...x, floor: user(e.target.value as FloorFinish) }))} className={inputClass()}>
                    {(Object.keys(floorFinishLabels) as FloorFinish[]).map((k) => (
                      <option key={k} value={k}>
                        {floorFinishLabels[k]}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-2 py-1.5 tabular-nums">{r2(roomArea(r.polygon))}</td>
                <td className="px-2 py-1.5">
                  <button type="button" className="text-muted hover:text-danger" aria-label={`حذف ${roomNo(i)}`} onClick={(e) => (e.stopPropagation(), edit((m) => ({ ...m, rooms: m.rooms.filter((x) => x.id !== r.id) })))}>
                    <Trash2 className="size-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function OpeningsEditor({ model, edit }: EditProps) {
  const patch = (id: string, fn: (o: QModel["openings"][number]) => QModel["openings"][number]) => edit((m) => ({ ...m, openings: m.openings.map((o) => (o.id === id ? fn(o) : o)) }));
  if (!model.openings.length) return <p className="text-sm text-muted">لم تُكتشف فتحات. الأبواب المرسومة فجواتٍ بلا رمز تُعامل فتحات مرور ولا تُخصم من البناء.</p>;
  return (
    <div className="max-h-[60vh] overflow-auto rounded-sm border border-line">
      <table className="w-full min-w-[520px] text-sm">
        <thead className="sticky top-0 bg-surface text-xs text-muted">
          <tr>
            <th className="px-2 py-2 text-start">الفتحة</th>
            <th className="px-2 py-2 text-start">النوع</th>
            <th className="px-2 py-2 text-start">العرض (م)</th>
            <th className="px-2 py-2 text-start">الارتفاع (م)</th>
            <th className="px-2 py-2 text-start">الجلسة (م)</th>
            <th className="px-2 py-2" />
          </tr>
        </thead>
        <tbody>
          {model.openings.map((o, i) => (
            <tr key={o.id} className="border-t border-line/70">
              <td className="px-2 py-1.5 font-semibold">{openingNo(i)}</td>
              <td className="px-2 py-1.5">
                <select value={o.type} onChange={(e) => patch(o.id, (x) => ({ ...x, type: e.target.value as "door" | "window" | "opening" }))} className={inputClass()}>
                  <option value="door">باب</option>
                  <option value="window">شباك</option>
                  <option value="opening">فتحة</option>
                </select>
              </td>
              <td className="w-24 px-2 py-1.5">
                <Num value={o.width.v} onChange={(v) => v && patch(o.id, (x) => ({ ...x, width: user(v) }))} />
              </td>
              <td className="w-24 px-2 py-1.5">
                <Num value={o.height.v} onChange={(v) => v && patch(o.id, (x) => ({ ...x, height: user(v) }))} />
              </td>
              <td className="w-24 px-2 py-1.5">
                <Num value={o.sill.v} onChange={(v) => v !== null && patch(o.id, (x) => ({ ...x, sill: user(v) }))} />
              </td>
              <td className="px-2 py-1.5">
                <button type="button" className="text-muted hover:text-danger" aria-label={`حذف ${openingNo(i)}`} onClick={() => edit((m) => ({ ...m, openings: m.openings.filter((x) => x.id !== o.id) }))}>
                  <Trash2 className="size-4" />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** صفوف قابلة للإضافة بحقول رقمية */
function Rows<T extends Record<string, unknown>>({ rows, onChange, cols, blank, label }: { rows: T[]; onChange: (r: T[]) => void; cols: [keyof T & string, string][]; blank: T; label: string }) {
  return (
    <div className="mt-3 space-y-2">
      {rows.map((r, i) => (
        <div key={i} className="flex flex-wrap items-end gap-2">
          <span className="w-16 pb-2 text-xs font-semibold text-muted">
            {label} {i + 1}
          </span>
          {cols.map(([k, l]) => (
            <label key={k} className="w-28 text-xs">
              {l}
              <Num value={(r[k] as number | null | undefined) ?? null} onChange={(v) => onChange(rows.map((x, j) => (j === i ? { ...x, [k]: v } : x)))} />
            </label>
          ))}
          <button type="button" className="pb-2 text-muted hover:text-danger" aria-label={`حذف ${label} ${i + 1}`} onClick={() => onChange(rows.filter((_, j) => j !== i))}>
            <Trash2 className="size-4" />
          </button>
        </div>
      ))}
      <button type="button" className={btn.ghost} onClick={() => onChange([...rows, { ...blank }])}>
        <Plus aria-hidden className="size-4" /> إضافة {label}
      </button>
    </div>
  );
}

/* ───────────── تفاصيل التسليح ───────────── */

function BarNField({ label, v, set }: { label: string; v: BarN | undefined; set: (b: BarN) => void }) {
  return (
    <div className="flex items-end gap-1 text-xs">
      <span className="w-24 pb-2 font-semibold text-charcoal">{label}</span>
      <label className="w-16">
        العدد
        <Num value={v?.n ?? null} step={1} onChange={(n) => set({ ...v, n })} />
      </label>
      <label className="w-16">
        القطر ملم
        <Num value={v?.d ?? null} step={1} onChange={(d) => set({ ...v, d })} />
      </label>
    </div>
  );
}
function BarSField({ label, v, set }: { label: string; v: BarS | undefined; set: (b: BarS) => void }) {
  return (
    <div className="flex items-end gap-1 text-xs">
      <span className="w-24 pb-2 font-semibold text-charcoal">{label}</span>
      <label className="w-16">
        القطر ملم
        <Num value={v?.d ?? null} step={1} onChange={(d) => set({ ...v, d })} />
      </label>
      <label className="w-16">
        التباعد م
        <Num value={v?.s ?? null} onChange={(s) => set({ ...v, s })} />
      </label>
    </div>
  );
}

function Toggle({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm font-semibold text-charcoal">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-primary" />
      {label}
    </label>
  );
}

function RebarForm({ rebar, setRebar, hasStrips, hasFootings, hasRaft, stripLen }: { rebar: RebarInput; setRebar: (fn: (r: RebarInput) => RebarInput) => void; hasStrips: boolean; hasFootings: boolean; hasRaft: boolean; stripLen: number }) {
  const G = rebar.general ?? {};
  const setG = (k: keyof NonNullable<RebarInput["general"]>, v: number | null) => setRebar((r) => ({ ...r, general: { ...(r.general ?? {}), [k]: v } }));
  return (
    <fieldset className="space-y-4 rounded-md border border-line p-4">
      <legend className="px-1 text-sm font-semibold text-charcoal">حديد التسليح (من المخطط الإنشائي)</legend>
      <p className="text-xs leading-6 text-muted">
        أدخل البيانات كما في المخطط الإنشائي. لا تُفترض أي قيمة: العنصر الذي تنقصه معلومة لا يُحسب ويُذكر ما ينقصه، وتقديره الأولي بالنسب (إن ظهر) للاسترشاد فقط ولا يدخل المجموع.
      </p>
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Field label="الغطاء الخرساني (سم)">
          <Num value={G.cover ?? null} onChange={(v) => setG("cover", v)} />
        </Field>
        <Field label="طول التراكب (× القطر)">
          <Num value={G.lap ?? null} step={1} onChange={(v) => setG("lap", v)} />
        </Field>
        <Field label="طول التثبيت (× القطر)">
          <Num value={G.anchor ?? null} step={1} onChange={(v) => setG("anchor", v)} />
        </Field>
        <Field label="طول الخطاف (× القطر)">
          <Num value={G.hook ?? null} step={1} onChange={(v) => setG("hook", v)} />
        </Field>
        <Field label="طول السيخ التجاري (م)">
          <Num value={G.stock ?? null} onChange={(v) => setG("stock", v)} />
        </Field>
      </div>

      {hasStrips && (
        <div className="space-y-2 rounded-sm border border-line p-3">
          <Toggle on={!!rebar.strips} label="تسليح الأسس الشريطية" onChange={(on) => setRebar((r) => ({ ...r, strips: on ? { length: null } : undefined }))} />
          {rebar.strips && (
            <div className="flex flex-wrap gap-4">
              <label className="w-32 text-xs">
                الطول الكلي (م)
                <Num value={rebar.strips.length ?? stripLen} onChange={(v) => setRebar((r) => ({ ...r, strips: { ...r.strips, length: v } }))} />
              </label>
              <label className="w-32 text-xs">
                عرض الأساس (م)
                <Num value={rebar.strips.width ?? null} onChange={(v) => setRebar((r) => ({ ...r, strips: { ...r.strips, width: v } }))} />
              </label>
              <BarNField label="الطولي" v={rebar.strips.long} set={(b) => setRebar((r) => ({ ...r, strips: { ...r.strips, long: b } }))} />
              <BarSField label="العرضي" v={rebar.strips.trans} set={(b) => setRebar((r) => ({ ...r, strips: { ...r.strips, trans: b } }))} />
            </div>
          )}
        </div>
      )}

      {hasFootings && (
        <div className="space-y-2 rounded-sm border border-line p-3">
          <Toggle on={!!rebar.footings} label="تسليح القواعد المنفصلة" onChange={(on) => setRebar((r) => ({ ...r, footings: on ? [{}] : undefined }))} />
          {rebar.footings?.map((F, i) => {
            const set = (p: Partial<typeof F>) => setRebar((r) => ({ ...r, footings: (r.footings ?? []).map((x, j) => (j === i ? { ...x, ...p } : x)) }));
            return (
              <div key={i} className="flex flex-wrap items-end gap-3 border-t border-line/60 pt-2">
                <span className="text-xs font-semibold">نوع {i + 1}</span>
                <label className="w-20 text-xs">
                  العدد
                  <Num value={F.count ?? null} step={1} onChange={(v) => set({ count: v })} />
                </label>
                <label className="w-20 text-xs">
                  الطول م
                  <Num value={F.l ?? null} onChange={(v) => set({ l: v })} />
                </label>
                <label className="w-20 text-xs">
                  العرض م
                  <Num value={F.w ?? null} onChange={(v) => set({ w: v })} />
                </label>
                <BarSField label="الاتجاه الطويل" v={F.x} set={(b) => set({ x: b })} />
                <BarSField label="الاتجاه القصير" v={F.y} set={(b) => set({ y: b })} />
              </div>
            );
          })}
          {rebar.footings && (
            <button type="button" className={btn.ghost} onClick={() => setRebar((r) => ({ ...r, footings: [...(r.footings ?? []), {}] }))}>
              <Plus aria-hidden className="size-4" /> نوع قاعدة آخر
            </button>
          )}
        </div>
      )}

      {hasRaft && (
        <div className="space-y-2 rounded-sm border border-line p-3">
          <Toggle on={!!rebar.raft} label="تسليح الحصيرة" onChange={(on) => setRebar((r) => ({ ...r, raft: on ? {} : undefined }))} />
          {rebar.raft && (
            <div className="flex flex-wrap gap-4">
              <BarSField label="سفلي طولي" v={rebar.raft.bottomX} set={(b) => setRebar((r) => ({ ...r, raft: { ...r.raft, bottomX: b } }))} />
              <BarSField label="سفلي عرضي" v={rebar.raft.bottomY} set={(b) => setRebar((r) => ({ ...r, raft: { ...r.raft, bottomY: b } }))} />
              <BarSField label="علوي طولي" v={rebar.raft.topX} set={(b) => setRebar((r) => ({ ...r, raft: { ...r.raft, topX: b } }))} />
              <BarSField label="علوي عرضي" v={rebar.raft.topY} set={(b) => setRebar((r) => ({ ...r, raft: { ...r.raft, topY: b } }))} />
            </div>
          )}
        </div>
      )}

      <div className="space-y-2 rounded-sm border border-line p-3">
        <Toggle on={!!rebar.slab} label="تسليح السقف" onChange={(on) => setRebar((r) => ({ ...r, slab: on ? {} : undefined }))} />
        {rebar.slab && (
          <div className="flex flex-wrap gap-4">
            <BarSField label="سفلي طولي" v={rebar.slab.bottomX} set={(b) => setRebar((r) => ({ ...r, slab: { ...r.slab, bottomX: b } }))} />
            <BarSField label="سفلي عرضي" v={rebar.slab.bottomY} set={(b) => setRebar((r) => ({ ...r, slab: { ...r.slab, bottomY: b } }))} />
            <BarSField label="علوي طولي" v={rebar.slab.topX} set={(b) => setRebar((r) => ({ ...r, slab: { ...r.slab, topX: b } }))} />
            <BarSField label="علوي عرضي" v={rebar.slab.topY} set={(b) => setRebar((r) => ({ ...r, slab: { ...r.slab, topY: b } }))} />
          </div>
        )}
      </div>

      <div className="space-y-2 rounded-sm border border-line p-3">
        <Toggle on={!!rebar.columns} label="تسليح الأعمدة" onChange={(on) => setRebar((r) => ({ ...r, columns: on ? [{}] : undefined }))} />
        {rebar.columns?.map((C, i) => {
          const set = (p: Partial<typeof C>) => setRebar((r) => ({ ...r, columns: (r.columns ?? []).map((x, j) => (j === i ? { ...x, ...p } : x)) }));
          return (
            <div key={i} className="flex flex-wrap items-end gap-3 border-t border-line/60 pt-2">
              <span className="text-xs font-semibold">نوع {i + 1}</span>
              <label className="w-16 text-xs">
                العدد
                <Num value={C.count ?? null} step={1} onChange={(v) => set({ count: v })} />
              </label>
              <label className="w-16 text-xs">
                ب سم
                <Num value={C.b ?? null} step={1} onChange={(v) => set({ b: v })} />
              </label>
              <label className="w-16 text-xs">
                ع سم
                <Num value={C.h ?? null} step={1} onChange={(v) => set({ h: v })} />
              </label>
              <label className="w-20 text-xs">
                الارتفاع م
                <Num value={C.height ?? null} onChange={(v) => set({ height: v })} />
              </label>
              <BarNField label="الطولي" v={C.long} set={(b) => set({ long: b })} />
              <BarSField label="الأتاري" v={C.tie} set={(b) => set({ tie: b })} />
            </div>
          );
        })}
        {rebar.columns && (
          <button type="button" className={btn.ghost} onClick={() => setRebar((r) => ({ ...r, columns: [...(r.columns ?? []), {}] }))}>
            <Plus aria-hidden className="size-4" /> نوع عمود آخر
          </button>
        )}
      </div>

      <div className="space-y-2 rounded-sm border border-line p-3">
        <Toggle on={!!rebar.beams} label="تسليح الجسور والجسور الأرضية" onChange={(on) => setRebar((r) => ({ ...r, beams: on ? [{ kind: "beams" }] : undefined }))} />
        {rebar.beams?.map((B, i) => {
          const set = (p: Partial<typeof B>) => setRebar((r) => ({ ...r, beams: (r.beams ?? []).map((x, j) => (j === i ? { ...x, ...p } : x)) }));
          return (
            <div key={i} className="flex flex-wrap items-end gap-3 border-t border-line/60 pt-2">
              <select value={B.kind ?? "beams"} onChange={(e) => set({ kind: e.target.value as "beams" | "groundBeams" })} className={`${inputClass()} w-32`}>
                <option value="beams">جسر سقف</option>
                <option value="groundBeams">جسر أرضي</option>
              </select>
              <label className="w-20 text-xs">
                الطول م
                <Num value={B.length ?? null} onChange={(v) => set({ length: v })} />
              </label>
              <label className="w-16 text-xs">
                ب سم
                <Num value={B.b ?? null} step={1} onChange={(v) => set({ b: v })} />
              </label>
              <label className="w-16 text-xs">
                ع سم
                <Num value={B.h ?? null} step={1} onChange={(v) => set({ h: v })} />
              </label>
              <BarNField label="العلوي" v={B.top} set={(b) => set({ top: b })} />
              <BarNField label="السفلي" v={B.bottom} set={(b) => set({ bottom: b })} />
              <BarSField label="الأتاري" v={B.tie} set={(b) => set({ tie: b })} />
            </div>
          );
        })}
        {rebar.beams && (
          <button type="button" className={btn.ghost} onClick={() => setRebar((r) => ({ ...r, beams: [...(r.beams ?? []), { kind: "beams" }] }))}>
            <Plus aria-hidden className="size-4" /> جسر آخر
          </button>
        )}
      </div>

      <div className="space-y-2 rounded-sm border border-line p-3">
        <Toggle on={!!rebar.lintels} label="تسليح الأعتاب (لكل فتحات المخطط)" onChange={(on) => setRebar((r) => ({ ...r, lintels: on ? {} : undefined }))} />
        {rebar.lintels && <BarNField label="الطولي" v={rebar.lintels.long} set={(b) => setRebar((r) => ({ ...r, lintels: { long: b } }))} />}
      </div>

      <div className="space-y-2 rounded-sm border border-line p-3">
        <Toggle on={!!rebar.stairs} label="تسليح الدرج" onChange={(on) => setRebar((r) => ({ ...r, stairs: on ? [{}] : undefined }))} />
        {rebar.stairs?.map((T, i) => {
          const set = (p: Partial<typeof T>) => setRebar((r) => ({ ...r, stairs: (r.stairs ?? []).map((x, j) => (j === i ? { ...x, ...p } : x)) }));
          return (
            <div key={i} className="flex flex-wrap items-end gap-3 border-t border-line/60 pt-2">
              <label className="w-20 text-xs">
                القلبات
                <Num value={T.count ?? null} step={1} onChange={(v) => set({ count: v })} />
              </label>
              <label className="w-20 text-xs">
                العرض م
                <Num value={T.width ?? null} onChange={(v) => set({ width: v })} />
              </label>
              <label className="w-24 text-xs">
                الطول المائل م
                <Num value={T.length ?? null} onChange={(v) => set({ length: v })} />
              </label>
              <BarSField label="الرئيسي" v={T.main} set={(b) => set({ main: b })} />
              <BarSField label="التوزيع" v={T.dist} set={(b) => set({ dist: b })} />
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

/* ───────────── النتائج ───────────── */

function Results({ result, groups, mode, low, onPdf, pdfBusy, pdfError }: { result: QResult; groups: SummaryGroup[]; mode: TakeoffMode; low: number; onPdf: () => void; pdfBusy: boolean; pdfError: string | null }) {
  const keep = new Set<string>(modeSections[mode]);
  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-heading">نتائج {modeLabels[mode]}</h2>
        <div className="flex flex-col items-end gap-1">
          <button type="button" className={btn.primary} onClick={onPdf} disabled={pdfBusy}>
            {pdfBusy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <FileDown aria-hidden className="size-4" />}
            {pdfBusy ? "جارٍ إعداد التقرير…" : "تقرير PDF"}
          </button>
          {pdfError && <p className="text-xs text-danger">{pdfError}</p>}
        </div>
      </section>

      <section className="ies-card space-y-2 p-4" aria-label="التدقيق والتنبيهات">
        <h3 className="text-sm font-semibold text-heading">التدقيق والتنبيهات</h3>
        <ul className="space-y-1 text-sm">
          {result.indicators.map((i) => (
            <li key={i.key} className={`flex items-center gap-2 ${i.ok ? "text-ok" : "text-danger"}`}>
              {i.ok ? <CheckCircle2 aria-hidden className="size-4" /> : <AlertTriangle aria-hidden className="size-4" />}
              {i.label}: <b className="tabular-nums">{i.value}</b> {i.unit} <span className="text-muted">(المعتاد {i.min}–{i.max})</span>
              {!i.ok && <span className="text-xs">— راجع الجدران والسماكات</span>}
            </li>
          ))}
          {result.warnings.filter((w) => !w.includes("ثقة")).map((w, i) => (
            <li key={i} className="flex items-start gap-2 text-warn">
              <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
              {w}
            </li>
          ))}
        </ul>
      </section>

      {groups.some((g) => g.total) && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {groups
            .filter((g) => g.total && g.key !== "walls")
            .slice(0, 4)
            .map((g) => (
              <div key={g.key} className="rounded-lg bg-[#0B2545] p-4 text-white shadow-sm">
                <p className="text-sm text-white/75">{g.title}</p>
                <p className="mt-1 text-2xl font-bold tabular-nums">
                  {g.total!.qty.toLocaleString("en-US")} <span className="text-sm font-semibold text-[#D9B26A]">{g.total!.unit}</span>
                </p>
              </div>
            ))}
        </div>
      )}

      {groups.length ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {groups.map((g) => (
            <SummaryCard key={g.key} g={g} />
          ))}
        </div>
      ) : (
        <p className="ies-card p-4 text-sm text-muted">{mode === "structure" ? "أضف العناصر الإنشائية من الأعلى حتى تظهر كمياتها." : "لا فضاءات في المخطط لحساب التشطيبات — راجع الغرف."}</p>
      )}

      <details className="ies-card p-4">
        <summary className="cursor-pointer text-base font-semibold text-heading">جدول الكميات الموحّد والتفاصيل</summary>
        <div className="mt-4 space-y-6">
        <BoqView boq={result.boq.filter((b) => keep.has(b.section))} low={low} plain />

      {result.sections.filter((s) => keep.has(s.key)).map((s) => (
        <section key={s.key} className="ies-card space-y-4 p-4" aria-labelledby={`sec-${s.key}`}>
          <h3 id={`sec-${s.key}`} className="text-base font-semibold text-heading">
            {s.title}
          </h3>
          <LinesView lines={s.lines.filter((l) => !l.estimate)} low={low} plain />
          {s.tables.some((t) => t.rows.length) && (
            <details>
              <summary className="cursor-pointer text-sm font-semibold text-primary">جداول التفاصيل</summary>
              <div className="mt-3 space-y-4">
                {s.tables.map((t) => (
                  <TableView key={t.key} t={t} low={low} plain />
                ))}
              </div>
            </details>
          )}
        </section>
      ))}
        </div>
      </details>

      <p className="text-xs leading-6 text-muted">
        الكميات محسوبة من أطوال المخطط ومساحاته والمدخلات أعلاه بالمعادلات المعروضة في «طريقة الحساب». راجع الجدران والغرف قبل اعتمادها.
      </p>
    </div>
  );
}

/* ───────────── مطابقة الأبعاد وحالة النتائج ───────────── */

function DimCheckView({ checks }: { checks: ExtractResult["dimCheck"] }) {
  const [open, setOpen] = useState(false);
  const bad = checks.filter((c) => !c.ok);
  return (
    <section className="ies-card p-5" aria-labelledby="dims-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="dims-title" className="flex items-center gap-2 text-base font-semibold text-heading">
          <Ruler aria-hidden className="size-4" /> مطابقة الأبعاد المكتوبة مع القياس
        </h2>
        <button type="button" className={btn.ghost} onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? "إخفاء الجدول" : `عرض الأبعاد (${checks.length})`}
        </button>
      </div>
      <p className="mt-2 text-sm text-charcoal">
        {checks.length - bad.length} من {checks.length} بُعداً مكتوباً تطابق القياس من المخطط.
        {bad.length > 0 ? (
          <span className="text-warn"> {bad.length} بُعداً متعارضاً: راجعها — قد يكون الرسم غير مطابق لرقمه المكتوب أو النص مربوطاً بخط غير خطه.</span>
        ) : (
          " لا توجد أبعاد متعارضة."
        )}
      </p>
      {open && (
        <div className="mt-3 max-h-80 overflow-auto rounded-sm border border-line">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface text-xs text-muted">
              <tr>
                <th className="px-2 py-2 text-start">#</th>
                <th className="px-2 py-2 text-start">المكتوب (م)</th>
                <th className="px-2 py-2 text-start">المقاس (م)</th>
                <th className="px-2 py-2 text-start">الحالة</th>
              </tr>
            </thead>
            <tbody>
              {[...checks]
                .sort((a, b) => Number(a.ok) - Number(b.ok) || Math.abs(b.diffPct) - Math.abs(a.diffPct))
                .map((c, i) => (
                  <tr key={i} className={`border-t border-line/70 ${c.ok ? "" : "bg-warn-soft/40"}`}>
                    <td className="px-2 py-1.5 tabular-nums">{i + 1}</td>
                    <td className="px-2 py-1.5 tabular-nums">{r2(c.value)}</td>
                    <td className="px-2 py-1.5 tabular-nums">{r2(c.measured)}</td>
                    <td className={`px-2 py-1.5 ${c.ok ? "text-success" : "text-warn"}`}>{c.ok ? "مطابق" : "يحتاج مراجعة"}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function ReviewBar({ status, setStatus, canApprove, userName }: { status: ReviewStatus; setStatus: (s: ReviewStatus) => void; canApprove: boolean; userName: string | null }) {
  const steps: ReviewStatus[] = ["auto", "reviewed", "approved"];
  return (
    <section className="ies-card p-5" aria-labelledby="status-title">
      <h2 id="status-title" className="flex items-center gap-2 text-base font-semibold text-heading">
        <BadgeCheck aria-hidden className="size-4" /> حالة النتائج: {reviewLabels[status].title}
      </h2>
      <p className="mt-1 text-sm text-muted">{reviewLabels[status].note}</p>
      <ol className="mt-3 grid gap-2 sm:grid-cols-3">
        {steps.map((k, i) => {
          const active = k === status;
          const done = steps.indexOf(status) > i;
          return (
            <li key={k} className={`rounded-md border px-3 py-2 text-sm ${active ? "border-primary bg-accent-soft text-primary" : done ? "border-line text-success" : "border-line text-muted"}`}>
              <span className="font-bold">{i + 1}. </span>
              {reviewLabels[k].title}
            </li>
          );
        })}
      </ol>
      <div className="mt-3 flex flex-wrap gap-2">
        {status === "auto" && (
          <button type="button" className={btn.primary} onClick={() => setStatus("reviewed")}>
            <CheckCircle2 aria-hidden className="size-4" /> راجعت الجدران والغرف والفتحات والمدخلات
          </button>
        )}
        {status === "reviewed" && canApprove && (
          <button type="button" className={btn.primary} onClick={() => setStatus("approved")}>
            <BadgeCheck aria-hidden className="size-4" /> اعتماد هندسي باسم {userName ?? "المهندس"}
          </button>
        )}
        {status === "reviewed" && !canApprove && <p className="text-xs text-muted">الاعتماد الهندسي متاح للمهندسين ومقدمي الخدمة المسجلين في المنصة.</p>}
        {status !== "auto" && (
          <button type="button" className={btn.ghost} onClick={() => setStatus("auto")}>
            إلغاء المراجعة
          </button>
        )}
      </div>
    </section>
  );
}

/* ───────────── العناصر الإنشائية: كل عنصر يُضاف بحده ───────────── */

type CfgSetter = (g: keyof ConfigOverrides, k: string, v: number | null) => void;

function ElementsForm(p: {
  elements: ElementsInput;
  setElements: (fn: (e: ElementsInput) => ElementsInput) => void;
  foundation: FoundationInput;
  setFoundation: (fn: (f: FoundationInput) => FoundationInput) => void;
  cfg: ReturnType<typeof resolveConfig>;
  setCfg: CfgSetter;
  totalWall: number;
  slab: number;
  setSlab: (v: number) => void;
  footprintArea: number | null;
  foundColumns: number;
  foundStairs: number;
  openings: number;
  missing: string[];
}) {
  const { elements: e, setElements, foundation, setFoundation, cfg, setCfg } = p;
  const set = (patch: Partial<ElementsInput>) => setElements((x) => ({ ...x, ...patch }));
  const ratio = (key: keyof typeof cfg.rebar) => (
    <Field label="حديد (كغم/م³)">
      <Num value={cfg.rebar[key].value} step={5} onChange={(v) => setCfg("rebar", key, v)} />
    </Field>
  );
  return (
    <section className="ies-card p-5">
      <h3 className="flex items-center gap-2 text-base font-bold text-heading">
        <span className="flex size-8 items-center justify-center rounded-md bg-accent-soft text-primary">
          <Layers3 aria-hidden className="size-4" />
        </span>
        العناصر الإنشائية
      </h3>
      <p className="mb-3 mt-1 text-xs text-muted">أشّر على العناصر الموجودة في مشروعك وأدخل أبعادها. غير المؤشر لا يُحسب. الحديد = كونكريت العنصر × النسبة، والهدر على المجموع.</p>
      <div className="mb-3 grid gap-3 sm:grid-cols-3">
        <Field label="هدر الحديد (%)">
          <Num value={cfg.rebar.waste.value} step={1} onChange={(v) => setCfg("rebar", "waste", v)} />
        </Field>
      </div>
      <div className="space-y-2">
        <ElCard on={!!e.foundation} toggle={(v) => set({ foundation: v })} title="الأساس">
          <Field label="نوع الأساس">
            <select value={foundation.type} onChange={(ev) => setFoundation((f) => ({ ...f, type: ev.target.value as FoundationInput["type"] }))} className={inputClass()}>
              <option value="">اختر</option>
              <option value="strip">شريطي تحت الجدران</option>
              <option value="isolated">قواعد منفصلة</option>
              <option value="raft">حصيري (لبشة)</option>
            </select>
          </Field>
          {foundation.type === "strip" && (
            <>
              <Field label="عرض الأساس (م)">
                <Num value={foundation.width ?? null} onChange={(v) => setFoundation((f) => ({ ...f, width: v }))} />
              </Field>
              <Field label="سمك الأساس (م)">
                <Num value={foundation.thickness ?? null} onChange={(v) => setFoundation((f) => ({ ...f, thickness: v }))} />
              </Field>
              {ratio("strips")}
            </>
          )}
          {foundation.type === "raft" && (
            <>
              <Field label="سمك الحصيرة (م)">
                <Num value={foundation.thickness ?? null} onChange={(v) => setFoundation((f) => ({ ...f, thickness: v }))} />
              </Field>
              {ratio("raft")}
            </>
          )}
          {foundation.type === "isolated" && (
            <>
              <div className="sm:col-span-2 lg:col-span-3">
                <Rows
                  rows={foundation.footings ?? []}
                  onChange={(rows) => setFoundation((f) => ({ ...f, footings: rows }))}
                  blank={{}}
                  cols={[
                    ["count", "العدد"],
                    ["l", "الطول (م)"],
                    ["w", "العرض (م)"],
                    ["h", "السمك (م)"],
                  ]}
                  label="قاعدة"
                />
              </div>
              {ratio("footings")}
            </>
          )}
          {foundation.type === "strip" && <p className="text-xs text-muted sm:col-span-2 lg:col-span-4">الطول من المخطط: مجموع محاور الجدران {p.totalWall} م.</p>}
          <label className="flex items-center gap-2 text-sm text-charcoal sm:col-span-2 lg:col-span-4">
            <input type="checkbox" checked={!!e.blinding} onChange={(ev) => set({ blinding: ev.target.checked })} className="size-4 accent-primary" />
            أضف خرسانة النظافة تحت الأساس (سمك {cfg.concrete.blindingThickness.value} م)
          </label>
        </ElCard>

        <ElCard on={!!e.groundBeams?.on} toggle={(v) => set({ groundBeams: { ...e.groundBeams, on: v } })} title="الجسر الأرضي" note={`تحت كل الجدران — الطول من المخطط ${p.totalWall} م`}>
          <Field label="العرض (م)">
            <Num value={e.groundBeams?.w ?? null} onChange={(v) => set({ groundBeams: { ...e.groundBeams, w: v } })} />
          </Field>
          <Field label="العمق (م)">
            <Num value={e.groundBeams?.d ?? null} onChange={(v) => set({ groundBeams: { ...e.groundBeams, d: v } })} />
          </Field>
          {ratio("groundBeams")}
        </ElCard>

        <ElCard on={!!e.columns?.on} toggle={(v) => set({ columns: { ...e.columns, on: v } })} title="الأعمدة" note={p.foundColumns ? `اكتُشف ${p.foundColumns} عموداً في المخطط؛ أدخل العدد والمقطع لاستبدالها.` : "العدد لكل طابق."}>
          <Field label="العدد">
            <Num value={e.columns?.count ?? null} step={1} onChange={(v) => set({ columns: { ...e.columns, count: v } })} />
          </Field>
          <Field label="العرض (م)">
            <Num value={e.columns?.w ?? null} onChange={(v) => set({ columns: { ...e.columns, w: v } })} />
          </Field>
          <Field label="العمق (م)">
            <Num value={e.columns?.d ?? null} onChange={(v) => set({ columns: { ...e.columns, d: v } })} />
          </Field>
          {ratio("columns")}
        </ElCard>

        <ElCard on={!!e.beams?.on} toggle={(v) => set({ beams: { ...e.beams, on: v } })} title="الجسور">
          <Field label="مجموع الأطوال (م)">
            <Num value={e.beams?.length ?? null} onChange={(v) => set({ beams: { ...e.beams, length: v } })} />
          </Field>
          <Field label="العرض (م)">
            <Num value={e.beams?.w ?? null} onChange={(v) => set({ beams: { ...e.beams, w: v } })} />
          </Field>
          <Field label="العمق الكلي (م)">
            <Num value={e.beams?.d ?? null} onChange={(v) => set({ beams: { ...e.beams, d: v } })} />
          </Field>
          {ratio("beams")}
        </ElCard>

        <ElCard on={!!e.slab} toggle={(v) => set({ slab: v })} title="السقف (البلاطة)" note={p.footprintArea ? `المساحة من المخطط ${p.footprintArea} م² لكل طابق` : "لم تُحدَّد حدود البناء من المخطط"}>
          <Field label="السمك (م)">
            <Num value={p.slab} onChange={(v) => v && p.setSlab(v)} />
          </Field>
          {ratio("slab")}
        </ElCard>

        <ElCard
          on={!!e.stairs?.on}
          toggle={(v) => set({ stairs: { ...e.stairs, on: v } })}
          title="الدرج"
          note={`الباية الوحدة ${cfg.stairs.width.value} × ${cfg.stairs.riser.value} × ${cfg.stairs.tread.value} م (العرض × الارتفاع × العمق) — أدخل عدد البايات فقط.`}
        >
          <Field label="عدد البايات">
            <Num value={e.stairs?.steps ?? null} step={1} onChange={(v) => set({ stairs: { ...e.stairs, steps: v } })} />
          </Field>
          {ratio("stairs")}
        </ElCard>

        <ElCard on={!!e.lintels} toggle={(v) => set({ lintels: v })} title="الأعتاب (فوق الأبواب والشبابيك)" note={`${p.openings} فتحة من المخطط`}>
          {ratio("lintels")}
        </ElCard>
      </div>
      {p.missing.length > 0 && <p className="mt-3 text-xs text-warn">ينقص: {p.missing.join("، ")}</p>}
    </section>
  );
}

/** بطاقة عنصر إنشائي: مربع اختيار، وحقوله تظهر عند إضافته (خارج ElementsForm حتى لا تفقد الحقول التركيز) */
function ElCard({ on, toggle, title, note, children }: { on: boolean; toggle: (v: boolean) => void; title: string; note?: string; children?: ReactNode }) {
  return (
    <div className={`rounded-md border p-3 ${on ? "border-primary/50 bg-white" : "border-line bg-surface/60"}`}>
      <label className="flex items-center gap-2 text-sm font-semibold text-charcoal">
        <input type="checkbox" checked={on} onChange={(ev) => toggle(ev.target.checked)} className="size-4 accent-primary" />
        {title}
      </label>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
      {on && children && <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{children}</div>}
    </div>
  );
}

/** بطاقة مادة: تفصيلها بحسب العنصر أو الفضاء، ثم المجموع النهائي بخط عريض */
function SummaryCard({ g }: { g: SummaryGroup }) {
  return (
    <section className="ies-card p-4" aria-label={g.title}>
      <h3 className="mb-2 text-base font-bold text-heading">{g.title}</h3>
      <table className="w-full text-sm">
        <tbody>
          {g.rows.map((r, i) => (
            <tr key={i} className="border-b border-line/60">
              <td className="py-1.5 text-charcoal">{r.label}</td>
              <td className="py-1.5 text-end font-semibold tabular-nums text-ink">{r.qty.toLocaleString("en-US")}</td>
              <td className="w-14 py-1.5 ps-2 text-xs text-muted">{r.unit}</td>
            </tr>
          ))}
          {g.total && (
            <tr className="bg-accent-soft">
              <td className="px-2 py-2 font-bold text-heading">{g.total.label}</td>
              <td className="py-2 text-end text-base font-bold tabular-nums text-heading">{g.total.qty.toLocaleString("en-US")}</td>
              <td className="w-14 py-2 ps-2 text-xs font-semibold text-heading">{g.total.unit}</td>
            </tr>
          )}
          {g.extra?.map((r, i) => (
            <tr key={`x${i}`} className="border-t border-line/60">
              <td className="py-1.5 text-charcoal">{r.label}</td>
              <td className="py-1.5 text-end font-semibold tabular-nums text-ink">{r.qty.toLocaleString("en-US")}</td>
              <td className="w-14 py-1.5 ps-2 text-xs text-muted">{r.unit}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
