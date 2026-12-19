"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, FileDown, Loader2, Plus, RotateCcw, Trash2 } from "lucide-react";
import { resolveConfig, type ConfigOverrides } from "@/config/quantities";
import { computeQuantities } from "@/lib/quantities/engine";
import { openingNo, wallNo } from "@/lib/quantities/engine/walls";
import { roomNo } from "@/lib/quantities/engine/rooms";
import type { ExtractResult } from "@/lib/quantities/extract";
import { floorFinishLabels, type BarN, type BarS, type FloorFinish, type QModel, type QResult, type RebarInput } from "@/lib/quantities/model";
import { applyFoundation, newWall, roomArea, setWallLength, user, wallLength, type FoundationInput } from "@/lib/quantities/workbench";
import { btn, inputClass } from "@/components/ui/controls";
import { BoqView, LinesView, PlanSvg, SrcTag, TableView } from "./QuantityViews";

/**
 * شاشة حصر الكميات من المخطط (ديسمبر 2026):
 *  1. المخطط والمقياس (صفحة العارض) ← 2. مراجعة ما استخرجه النظام وتصحيحه ← 3. المعلومات الأساسية والتسليح ← 4. النتائج والتقرير.
 * الحساب يجري في المتصفح فوراً (محرك صافٍ)، والتقرير PDF يُولَّد في الخادم من النموذج نفسه.
 * لا يُطلب من المستخدم ما يُستخرج من المخطط بثقة (الأطوال والمساحات والفتحات)، بل يراجعه ويصححه فقط.
 */

type Props = { planId: string; page: number; mpu: number | null; fileName: string };
type Saved = { mpu: number; model: QModel; foundation: FoundationInput; overrides: ConfigOverrides };
type Tab = "walls" | "rooms" | "openings";

const storeKey = (planId: string, page: number) => `ies.qtakeoff.${planId}.${page}`;
const r2 = (v: number) => Math.round(v * 100) / 100;

export default function TakeoffWorkbench({ planId, page, mpu, fileName }: Props) {
  const [ex, setEx] = useState<ExtractResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [model, setModel] = useState<QModel | null>(null);
  const [foundation, setFoundation] = useState<FoundationInput>({ type: "" });
  const [overrides, setOverrides] = useState<ConfigOverrides>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("walls");
  const [restored, setRestored] = useState(false);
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
          setRestored(true);
        } else {
          setModel(res.model);
          setFoundation({ type: "" });
          setOverrides({});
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
      localStorage.setItem(storeKey(planId, page), JSON.stringify({ mpu: ex.mpu, model, foundation, overrides } satisfies Saved));
    } catch {
      /* تجاهل */
    }
  }, [model, foundation, overrides, ex, planId, page]);

  const cfg = useMemo(() => resolveConfig(overrides), [overrides]);
  const applied = useMemo(() => (model ? applyFoundation(model, foundation) : null), [model, foundation]);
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

  const edit = (fn: (m: QModel) => QModel) => setModel((m) => (m ? fn(m) : m));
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
        body: JSON.stringify({ model: applied!.model, overrides, missing: applied!.missing, page }),
      });
      if (!r.ok) throw new Error((await r.text()) || "تعذّر إصدار التقرير.");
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
  const scaleDetail = mpu ? "المقياس من صفحة المخطط (المعايرة أو الأبعاد المكتوبة)" : "المقياس المكتشف تلقائياً من الأبعاد المكتوبة";

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-5 py-8 sm:px-6">
      <Steps />

      {restored && (
        <p className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-sand px-4 py-3 text-sm text-charcoal">
          استُعيدت تصحيحاتك السابقة لهذا المخطط من هذا المتصفح.
          <button type="button" className={btn.ghost} onClick={() => load(true)}>
            <RotateCcw aria-hidden className="size-4" /> إعادة القراءة من المخطط
          </button>
        </p>
      )}

      {/* الملخص */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" aria-label="ملخص القراءة">
        <Stat label="المقياس" value={`${(ex.mpu * 100).toFixed(3)} سم/وحدة`} note={scaleDetail} />
        <Stat label="الجدران" value={`${model.walls.length} جداراً · ${r2(totalWall)} م`} note={`خارجية ${model.walls.filter((w) => w.kind.v === "external").length} · داخلية ${model.walls.filter((w) => w.kind.v === "internal").length}`} />
        <Stat label="الغرف" value={`${model.rooms.length} فضاءً`} note={`مجموع المساحات ${r2(model.rooms.reduce((s, r) => s + roomArea(r.polygon), 0))} م²`} />
        <Stat label="مساحة البناء" value={result ? `${result.builtArea.total} م²` : "—"} note={model.footprint ? "من حدود المبنى المستخرجة" : "لم تُحدَّد حدود المبنى"} />
        <Stat label="الفتحات" value={`${model.openings.length}`} note={`أبواب ${model.openings.filter((o) => o.type === "door").length} · شبابيك ${model.openings.filter((o) => o.type === "window").length}`} />
      </section>
      {ex.warnings.length > 0 && (
        <ul className="space-y-1 rounded-md border border-warn/30 bg-warn-soft/50 p-4 text-sm text-warn">
          {ex.warnings.map((w, i) => (
            <li key={i} className="flex items-start gap-2">
              <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" /> {w}
            </li>
          ))}
        </ul>
      )}

      {/* 2. المراجعة والتصحيح */}
      <section className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]" aria-labelledby="review-title">
        <div className="ies-card p-4">
          <h2 id="review-title" className="mb-1 text-base font-semibold text-heading">
            ما اكتشفه النظام من المخطط
          </h2>
          <p className="mb-3 text-xs text-muted">
            <Swatch c="#B3261E" /> جدار خارجي · <Swatch c="#1E5AA8" /> جدار داخلي · <Swatch c="#C6A45C" /> الجدار المختار · الغرف ملوّنة بمساحاتها. انقر جداراً لتعديله.
          </p>
          <PlanSvg
            m={model}
            selected={selected}
            onSelect={(id) => {
              setSelected(id);
              if (id) setTab("walls");
            }}
          />
        </div>

        <div className="ies-card p-4">
          <div role="tablist" aria-label="التصحيح" className="mb-3 flex gap-2">
            {(
              [
                ["walls", `الجدران (${model.walls.length})`],
                ["rooms", `الغرف (${model.rooms.length})`],
                ["openings", `الفتحات (${model.openings.length})`],
              ] as [Tab, string][]
            ).map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-sm border px-3 py-1.5 text-sm ${tab === k ? "border-primary bg-primary text-white" : "border-line bg-white text-charcoal"}`}>
                {l}
              </button>
            ))}
          </div>
          {tab === "walls" && <WallsEditor model={model} edit={edit} selected={selected} setSelected={setSelected} low={low} />}
          {tab === "rooms" && <RoomsEditor model={model} edit={edit} />}
          {tab === "openings" && <OpeningsEditor model={model} edit={edit} />}
        </div>
      </section>

      {/* 3. المعلومات الأساسية */}
      <section className="ies-card space-y-5 p-5" aria-labelledby="basics-title">
        <h2 id="basics-title" className="text-base font-semibold text-heading">
          المعلومات الأساسية
        </h2>
        <p className="text-xs text-muted">القيم المؤشرة «قيمة افتراضية» من إعدادات المنصة: أكّدها أو عدّلها. لا يُفترض أي رقم للأسس والتسليح؛ تُحسب بعد إدخالها فقط.</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="عدد الطوابق" src={model.floor.count.src}>
            <Num value={model.floor.count.v} step={1} onChange={(v) => v && edit((m) => ({ ...m, floor: { ...m.floor, count: user(Math.round(v)) } }))} />
          </Field>
          <Field label="ارتفاع الطابق (م)" src={model.floor.height.src}>
            <Num value={model.floor.height.v} onChange={(v) => v && edit((m) => ({ ...m, floor: { ...m.floor, height: user(v) } }))} />
          </Field>
          <Field label="سمك السقف (م)" src={model.floor.slab.src}>
            <Num value={model.floor.slab.v} onChange={(v) => v && edit((m) => ({ ...m, floor: { ...m.floor, slab: user(v) } }))} />
          </Field>
          <Field label="عمق الجسر (م)" src={model.floor.beamDepth.src}>
            <Num value={model.floor.beamDepth.v} onChange={(v) => v !== null && edit((m) => ({ ...m, floor: { ...m.floor, beamDepth: user(v) } }))} />
          </Field>
        </div>

        <fieldset className="rounded-md border border-line p-4">
          <legend className="px-1 text-sm font-semibold text-charcoal">الطابوق والمونة</legend>
          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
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
            <Field label="هدر الطابوق (%)">
              <Num value={cfg.brick.waste.value} step={1} onChange={(v) => setCfg("brick", "waste", v)} />
            </Field>
            <Field label="خلطة المونة 1:n">
              <Num value={cfg.mortar.sand.value} step={1} onChange={(v) => setCfg("mortar", "sand", v)} />
            </Field>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted">تطبيق سماكة على كل الجدران:</span>
            {(["external", "internal"] as const).map((k) => (
              <ThicknessAll key={k} kind={k} onApply={(t) => edit((m) => ({ ...m, walls: m.walls.map((w) => (w.kind.v === k ? { ...w, t: user(t) } : w)) }))} />
            ))}
          </div>
        </fieldset>

        <fieldset className="rounded-md border border-line p-4">
          <legend className="px-1 text-sm font-semibold text-charcoal">الأسس</legend>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="نوع الأساس">
              <select value={foundation.type} onChange={(e) => setFoundation((f) => ({ ...f, type: e.target.value as FoundationInput["type"] }))} className={inputClass()}>
                <option value="">لم يُحدد (لا تُحسب الأسس)</option>
                <option value="strip">شريطي تحت الجدران</option>
                <option value="isolated">قواعد منفصلة</option>
                <option value="raft">حصيري (لبشة)</option>
              </select>
            </Field>
            <Field label="عمق الحفر (م)">
              <Num value={foundation.depth ?? null} onChange={(v) => setFoundation((f) => ({ ...f, depth: v }))} />
            </Field>
            {foundation.type === "strip" && (
              <>
                <Field label="عرض الأساس (م)">
                  <Num value={foundation.width ?? null} onChange={(v) => setFoundation((f) => ({ ...f, width: v }))} />
                </Field>
                <Field label="سمك الأساس (م)">
                  <Num value={foundation.thickness ?? null} onChange={(v) => setFoundation((f) => ({ ...f, thickness: v }))} />
                </Field>
              </>
            )}
            {foundation.type === "raft" && (
              <Field label="سمك الحصيرة (م)">
                <Num value={foundation.thickness ?? null} onChange={(v) => setFoundation((f) => ({ ...f, thickness: v }))} />
              </Field>
            )}
          </div>
          {foundation.type === "strip" && <p className="mt-2 text-xs text-muted">طول الأسس = مجموع محاور الجدران المستخرجة ({r2(totalWall)} م)، مع معالجة التقاطعات في حساب الخرسانة.</p>}
          {foundation.type === "isolated" && (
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
          )}
          {applied.missing.length > 0 && <p className="mt-2 text-xs text-warn">ينقص: {applied.missing.join("، ")}</p>}
        </fieldset>

        <RebarForm rebar={rebar} setRebar={setRebar} hasFootings={foundation.type === "isolated"} hasStrips={foundation.type === "strip"} hasRaft={foundation.type === "raft"} stripLen={r2(totalWall)} />
      </section>

      {/* 4. النتائج */}
      {result ? (
        <Results result={result} low={low} onPdf={downloadPdf} pdfBusy={pdfBusy} pdfError={pdfError} />
      ) : (
        <p className="text-sm text-danger">تعذّر الحساب بهذه القيم. راجع المدخلات.</p>
      )}
    </div>
  );
}

/* ───────────── أجزاء الشاشة ───────────── */

function Steps() {
  const steps = ["المخطط والمقياس", "مراجعة الجدران والغرف وتصحيحها", "المعلومات الأساسية والتسليح", "النتائج والتقرير"];
  return (
    <ol className="grid gap-2 sm:grid-cols-4" aria-label="خطوات الحصر">
      {steps.map((s, i) => (
        <li key={s} className={`flex items-center gap-2 rounded-md border px-3 py-2 text-sm ${i === 0 ? "border-line bg-sand text-muted" : "border-primary/30 bg-white text-charcoal"}`}>
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">{i + 1}</span>
          {s}
        </li>
      ))}
    </ol>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="ies-card p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-lg font-bold text-charcoal tabular-nums">{value}</p>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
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

function RoomsEditor({ model, edit }: EditProps) {
  const patch = (id: string, fn: (r: QModel["rooms"][number]) => QModel["rooms"][number]) => edit((m) => ({ ...m, rooms: m.rooms.map((r) => (r.id === id ? fn(r) : r)) }));
  return (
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
            <tr key={r.id} className="border-t border-line/70">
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
                <button type="button" className="text-muted hover:text-danger" aria-label={`حذف ${roomNo(i)}`} onClick={() => edit((m) => ({ ...m, rooms: m.rooms.filter((x) => x.id !== r.id) }))}>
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

function Results({ result, low, onPdf, pdfBusy, pdfError }: { result: QResult; low: number; onPdf: () => void; pdfBusy: boolean; pdfError: string | null }) {
  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-heading">النتائج</h2>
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
          {result.warnings.map((w, i) => (
            <li key={i} className="flex items-start gap-2 text-warn">
              <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
              {w}
            </li>
          ))}
        </ul>
      </section>

      <section className="ies-card space-y-3 p-4" aria-labelledby="boq-title">
        <h3 id="boq-title" className="text-base font-semibold text-heading">
          جدول الكميات (بلا أسعار)
        </h3>
        <BoqView boq={result.boq} low={low} />
      </section>

      {result.sections.map((s) => (
        <section key={s.key} className="ies-card space-y-4 p-4" aria-labelledby={`sec-${s.key}`}>
          <h3 id={`sec-${s.key}`} className="text-base font-semibold text-heading">
            {s.title}
          </h3>
          {s.tables.map((t) => (
            <TableView key={t.key} t={t} low={low} />
          ))}
          <LinesView lines={s.lines} low={low} />
        </section>
      ))}

      <p className="text-xs leading-6 text-muted">
        النتائج محسوبة من المخطط والمدخلات والمعادلات المعروضة. الكميات المستخرجة آلياً تحتاج مراجعة مهندس، ولا تُعد حصراً معتمداً قبل التحقق منها.
      </p>
    </div>
  );
}
