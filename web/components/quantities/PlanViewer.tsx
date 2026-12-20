"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, Calculator, CheckCircle2, Hand, Layers, Loader2, Maximize, Minus, Plus, Ruler, Crosshair, Trash2 } from "lucide-react";
import { resolveConfig } from "@/config/quantities";
import { scaleMethodLabels, verifyWithDims, type ScaleCandidate } from "@/lib/quantities/plan/scale";
import type { PlanView } from "@/lib/quantities/plan/view";
import type { ExtractResult } from "@/lib/quantities/extract";
import ExtractPanel from "./ExtractPanel";
import SheetPicker from "./SheetPicker";
import { canvasFont, drawExtraction, elKindLabels, overlayElements, type ElKind } from "./extractOverlay";
import { btn, inputClass } from "@/components/ui/controls";

/**
 * عارض المخطط (المرحلة 1): رسم على Canvas بتكبير وتحريك وطبقات، واكتشاف المقياس بثلاث طرق،
 * ومعايرة يدوية بنقطتين، وأداة قياس للتحقق.
 * المرحلة 2: الاستخراج التلقائي للعناصر يُرسم فوق المخطط مرقّماً وملوناً حسب الثقة (النقر على رقم عنصر يختاره). المعايرة تُحفظ في هذا المتصفح فقط حتى تُضاف قاعدة بيانات المشاريع (المرحلة 3).
 */

type Pt = { x: number; y: number };
type Mode = "pan" | "calibrate" | "measure";
type Tf = { s: number; tx: number; ty: number };
type Saved = { a: Pt; b: Pt; meters: number };

const cfg = resolveConfig();
const toNum = (s: string) => {
  const t = s.replace(/[٠-٩]/g, (c) => String("٠١٢٣٤٥٦٧٨٩".indexOf(c))).replace(/[٫,]/g, ".").trim();
  const v = Number(t);
  return t && Number.isFinite(v) ? v : null;
};
const fmt = (v: number, d = 2) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString("en-US", { maximumFractionDigits: d });
const storeKey = (planId: string, page: number) => `ies.qplan.cal.${planId}.${page}`;
const SNAP_PX = 10;

export default function PlanViewer({ planId }: { planId: string }) {
  const [page, setPage] = useState(1);
  const [view, setView] = useState<PlanView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [showDims, setShowDims] = useState(true);
  const [mode, setMode] = useState<Mode>("pan");
  const [pts, setPts] = useState<Pt[]>([]);
  const [meters, setMeters] = useState("");
  const [manual, setManual] = useState<Saved | null>(null);
  const [measures, setMeasures] = useState<{ a: Pt; b: Pt }[]>([]);
  const [hover, setHover] = useState<Pt | null>(null);
  const [ex, setEx] = useState<ExtractResult | null>(null);
  const [exLoading, setExLoading] = useState(false);
  const [exError, setExError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [shown, setShown] = useState<Set<ElKind>>(() => new Set(Object.keys(elKindLabels) as ElKind[]));

  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const tf = useRef<Tf>({ s: 1, tx: 0, ty: 0 });
  const raf = useRef(0);
  /** مواقع تسميات العناصر المرسومة (لاختيارها بالنقر) */
  const labelPos = useRef(new Map<string, Pt>());

  /* ── التحميل ── */
  useEffect(() => {
    let alive = true;
    fetch(`/api/quantities/plans/${planId}/drawing?page=${page}`)
      .then(async (r) => {
        const j = await r.json().catch(() => ({ error: "تعذّرت قراءة المخطط." }));
        if (!r.ok) throw new Error(j.error ?? "تعذّرت قراءة المخطط.");
        return j as PlanView;
      })
      .then((v) => {
        if (!alive) return;
        setView(v);
        setHidden(new Set());
        try {
          const s = localStorage.getItem(storeKey(planId, page));
          setManual(s ? (JSON.parse(s) as Saved) : null);
        } catch {
          setManual(null);
        }
        if (v.kind === "pdf-raster" || v.kind === "image") {
          const im = new Image();
          im.onload = () => {
            if (!alive) return;
            if (v.kind === "image") setView({ ...v, bbox: { x0: 0, y0: 0, x1: im.naturalWidth, y1: im.naturalHeight }, raster: { width: im.naturalWidth, height: im.naturalHeight } });
            setImg(im);
          };
          im.onerror = () => alive && setError("تعذّر تحميل صورة الصفحة.");
          im.src = `/api/quantities/plans/${planId}/image?page=${page}`;
        } else setImg(null);
      })
      .catch((e: Error) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [planId, page]);

  /* ── المقياس الفعّال: اليدوي يتقدم على المكتشف ── */
  const dimPairs = useMemo(() => (view?.dims ?? []).map((d) => ({ a: { x: d.x1, y: d.y1 }, b: { x: d.x2, y: d.y2 }, value: d.value, len: Math.hypot(d.x2 - d.x1, d.y2 - d.y1) })), [view]);
  const manualCand: ScaleCandidate | null = useMemo(() => {
    if (!manual) return null;
    const L = Math.hypot(manual.b.x - manual.a.x, manual.b.y - manual.a.y);
    if (!(L > 0)) return null;
    const mpu = manual.meters / L;
    const checks = verifyWithDims(mpu, dimPairs, cfg);
    return { method: "manual", metersPerUnit: mpu, checks, confidence: dimPairs.length ? checks.matched / dimPairs.length : null, detail: `${fmt(manual.meters, 3)} م بين نقطتين` };
  }, [manual, dimPairs]);
  const active = manualCand ?? view?.scale.chosen ?? null;
  const mpu = active?.metersPerUnit ?? null;

  /* ── الاستخراج التلقائي (المرحلة 2) ── */
  const els = useMemo(() => (ex ? overlayElements(ex, cfg) : []), [ex]);
  const stale = !!ex && !!mpu && Math.abs(ex.mpu / mpu - 1) > 1e-9;
  const runExtract = () => {
    if (!mpu) return;
    setExLoading(true);
    setExError(null);
    fetch(`/api/quantities/plans/${planId}/extract?page=${page}&mpu=${mpu}`)
      .then(async (r) => {
        const j = await r.json().catch(() => ({ error: "تعذّر استخراج العناصر." }));
        if (!r.ok) throw new Error(j.error ?? "تعذّر استخراج العناصر.");
        return j as ExtractResult;
      })
      .then((r) => {
        setEx(r);
        setSelected(null);
      })
      .catch((e: Error) => setExError(e.message))
      .finally(() => setExLoading(false));
  };

  /* ── الرسم ── */
  const draw = useCallback(() => {
    const c = canvas.current;
    if (!c || !view) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const { s, tx, ty } = tf.current;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * tx, dpr * ty);
    const px = 1 / s; // بكسل شاشة واحد بوحدات الرسم
    if (img && view.raster) ctx.drawImage(img, 0, 0, view.raster.width, view.raster.height);
    for (const l of view.layers) {
      if (hidden.has(l.name)) continue;
      ctx.lineWidth = px;
      ctx.strokeStyle = "#16181B"; // IES ink
      ctx.beginPath();
      for (let i = 0; i < l.segs.length; i += 4) {
        ctx.moveTo(l.segs[i], l.segs[i + 1]);
        ctx.lineTo(l.segs[i + 2], l.segs[i + 3]);
      }
      for (let i = 0; i < l.arcs.length; i += 5) {
        ctx.moveTo(l.arcs[i] + l.arcs[i + 2] * Math.cos(l.arcs[i + 3]), l.arcs[i + 1] + l.arcs[i + 2] * Math.sin(l.arcs[i + 3]));
        ctx.arc(l.arcs[i], l.arcs[i + 1], l.arcs[i + 2], l.arcs[i + 3], l.arcs[i + 4]);
      }
      ctx.stroke();
      if (l.fills.length) {
        ctx.strokeStyle = "#CFC9BD"; // IES line-strong (تهشير)
        ctx.beginPath();
        for (let i = 0; i < l.fills.length; i += 4) {
          ctx.moveTo(l.fills[i], l.fills[i + 1]);
          ctx.lineTo(l.fills[i + 2], l.fills[i + 3]);
        }
        ctx.stroke();
      }
    }
    // النصوص (تُرسم فقط إذا كانت مقروءة بحجمها الحالي)
    ctx.fillStyle = "#2E5E7E"; // IES steel
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const t of view.texts) {
      if (hidden.has(t.layer) || t.h * s < 4) continue;
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.rot);
      ctx.font = `${t.h}px ${canvasFont()}`;
      ctx.fillText(t.s, 0, 0);
      ctx.restore();
    }
    // الأبعاد المقروءة: الأخضر متوافق مع المقياس الفعّال، والبرتقالي غير متوافق
    if (showDims) {
      ctx.lineWidth = 3 * px;
      for (const d of dimPairs) {
        const ok = mpu ? verifyWithDims(mpu, [d], cfg).matched === 1 : true;
        ctx.strokeStyle = ok ? "rgba(46,107,78,0.75)" : "rgba(196,120,20,0.85)";
        ctx.beginPath();
        ctx.moveTo(d.a.x, d.a.y);
        ctx.lineTo(d.b.x, d.b.y);
        ctx.stroke();
      }
    }
    // خطوط المعايرة والقياس
    const line = (a: Pt, b: Pt, color: string, label?: string) => {
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2 * px;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      for (const p of [a, b]) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4 * px, 0, Math.PI * 2);
        ctx.fill();
      }
      if (label) {
        ctx.save();
        ctx.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
        ctx.font = `bold ${13 * px}px ${canvasFont()}`;
        const w = ctx.measureText(label).width + 8 * px;
        ctx.fillStyle = "rgba(255,255,255,0.92)";
        ctx.fillRect(-w / 2, -18 * px, w, 16 * px);
        ctx.fillStyle = color;
        ctx.fillText(label, 0, -10 * px);
        ctx.restore();
      }
    };
    labelPos.current = ex ? drawExtraction(ctx, ex, els, px, shown, selected) : new Map();
    if (manual) line(manual.a, manual.b, "#A8873F", `معايرة ${fmt(manual.meters, 3)} م`);
    for (const m of measures) line(m.a, m.b, "#B3261E", mpu ? `${fmt(Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y) * mpu)} م` : "بلا مقياس");
    if (pts.length === 1) line(pts[0], hover ?? pts[0], mode === "calibrate" ? "#A8873F" : "#B3261E");
    if (pts.length === 2) line(pts[0], pts[1], "#A8873F");
  }, [view, img, hidden, showDims, dimPairs, mpu, manual, measures, pts, hover, mode, ex, els, shown, selected]);

  // schedule ثابت (لا يتغير مع كل حالة) حتى لا تُعاد الملاءمة عند كل نقرة
  const drawRef = useRef(draw);
  const schedule = useCallback(() => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => drawRef.current());
  }, []);
  useEffect(() => {
    drawRef.current = draw;
    schedule();
  }, [draw, schedule]);

  const fit = useCallback(() => {
    const c = canvas.current;
    if (!c || !view) return;
    const W = c.clientWidth;
    const H = c.clientHeight;
    const b = view.bbox;
    const bw = Math.max(b.x1 - b.x0, 1e-9);
    const bh = Math.max(b.y1 - b.y0, 1e-9);
    const s = Math.min(W / bw, H / bh) * 0.94;
    tf.current = { s, tx: (W - bw * s) / 2 - b.x0 * s, ty: (H - bh * s) / 2 - b.y0 * s };
    schedule();
  }, [view, schedule]);

  // مقاس اللوحة مع حجم الحاوية
  useEffect(() => {
    const c = canvas.current;
    const w = wrap.current;
    if (!c || !w) return;
    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      c.width = Math.round(w.clientWidth * dpr);
      c.height = Math.round(w.clientHeight * dpr);
      schedule();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(w);
    return () => ro.disconnect();
  }, [schedule]);

  useEffect(() => {
    fit();
  }, [fit]);

  /** تبديل الصفحة: تصفير الحالة قبل التحميل */
  const goPage = (n: number) => {
    if (n === page) return;
    setLoading(true);
    setError(null);
    setPts([]);
    setMeasures([]);
    setEx(null);
    setExError(null);
    setSelected(null);
    setPage(n);
  };

  /* ── التفاعل ── */
  const toWorld = (sx: number, sy: number): Pt => ({ x: (sx - tf.current.tx) / tf.current.s, y: (sy - tf.current.ty) / tf.current.s });
  const snap = useCallback(
    (p: Pt): Pt => {
      if (!view) return p;
      const lim = SNAP_PX / tf.current.s;
      let best: Pt = p;
      let bd = lim;
      for (const l of view.layers) {
        if (hidden.has(l.name)) continue;
        for (let i = 0; i < l.segs.length; i += 2) {
          const d = Math.hypot(l.segs[i] - p.x, l.segs[i + 1] - p.y);
          if (d < bd) {
            bd = d;
            best = { x: l.segs[i], y: l.segs[i + 1] };
          }
        }
      }
      return best;
    },
    [view, hidden],
  );
  const zoomAt = (sx: number, sy: number, k: number) => {
    const t = tf.current;
    const s = Math.min(Math.max(t.s * k, 1e-6), 1e7);
    tf.current = { s, tx: sx - ((sx - t.tx) * s) / t.s, ty: sy - ((sy - t.ty) * s) / t.s };
    schedule();
  };

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<{ x: number; y: number; moved: boolean; pinch?: number } | null>(null);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = c.getBoundingClientRect();
      zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0015));
    };
    c.addEventListener("wheel", onWheel, { passive: false });
    return () => c.removeEventListener("wheel", onWheel);
  });

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX - r.left, y: e.clientY - r.top });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      drag.current = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, moved: true, pinch: Math.hypot(a.x - b.x, a.y - b.y) };
    } else drag.current = { x: e.clientX - r.left, y: e.clientY - r.top, moved: false };
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - r.left;
    const sy = e.clientY - r.top;
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: sx, y: sy });
    const d = drag.current;
    if (d && pointers.current.size === 2 && d.pinch) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      tf.current = { ...tf.current, tx: tf.current.tx + mx - d.x, ty: tf.current.ty + my - d.y };
      zoomAt(mx, my, dist / d.pinch);
      drag.current = { x: mx, y: my, moved: true, pinch: dist };
      return;
    }
    if (d && pointers.current.size === 1) {
      if (!d.moved && Math.hypot(sx - d.x, sy - d.y) > 4) d.moved = true;
      if (d.moved) {
        tf.current = { ...tf.current, tx: tf.current.tx + sx - d.x, ty: tf.current.ty + sy - d.y };
        d.x = sx;
        d.y = sy;
        schedule();
        return;
      }
    }
    if (mode !== "pan" && pts.length === 1) setHover(snap(toWorld(sx, sy)));
  };
  const onUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const d = drag.current;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size > 0) return;
    drag.current = null;
    if (!d || d.moved) return;
    if (mode === "pan") {
      // اختيار عنصر مستخرج بالنقر على رقمه
      const w = toWorld(e.clientX - r.left, e.clientY - r.top);
      const lim = 14 / tf.current.s;
      let best: string | null = null;
      let bd = lim;
      for (const el of els) {
        if (!shown.has(el.kind)) continue;
        const at = labelPos.current.get(el.id) ?? el.anchor;
        const dd = Math.hypot(at.x - w.x, at.y - w.y);
        if (dd < bd) {
          bd = dd;
          best = el.id;
        }
      }
      if (best || selected) setSelected(best);
      return;
    }
    const p = snap(toWorld(e.clientX - r.left, e.clientY - r.top));
    if (mode === "measure") {
      if (pts.length === 0) setPts([p]);
      else {
        setMeasures((m) => [...m, { a: pts[0], b: p }]);
        setPts([]);
        setHover(null);
      }
    } else if (mode === "calibrate") {
      if (pts.length >= 2) setPts([p]);
      else setPts([...pts, p]);
      setHover(null);
    }
  };

  const applyManual = () => {
    const m = toNum(meters);
    if (pts.length !== 2 || !m || m <= 0) return;
    const saved = { a: pts[0], b: pts[1], meters: m };
    setManual(saved);
    try {
      localStorage.setItem(storeKey(planId, page), JSON.stringify(saved));
    } catch {
      /* التخزين المحلي غير متاح */
    }
    setPts([]);
    setMeters("");
    setMode("measure");
  };
  const clearManual = () => {
    setManual(null);
    try {
      localStorage.removeItem(storeKey(planId, page));
    } catch {
      /* لا شيء */
    }
  };

  const scale = view?.scale;
  const unitsPerM = (c: ScaleCandidate) => fmt(1 / c.metersPerUnit, 4);

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-5 py-6 sm:px-6">
      {view?.sheets && view.sheets.length > 1 && <SheetPicker sheets={view.sheets} mpu={view.scale.chosen?.metersPerUnit ?? null} current={page} onPick={goPage} />}
      {view && view.pages > 1 && !view.sheets?.length && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold text-ink">الصفحة:</span>
          {Array.from({ length: view.pages }, (_, i) => i + 1).map((n) => (
            <button key={n} type="button" onClick={() => goPage(n)} aria-current={n === page ? "page" : undefined} className={`min-h-9 min-w-9 rounded-sm border px-2 ${n === page ? "border-primary bg-primary text-white" : "border-line bg-white text-primary hover:bg-accent-soft"}`}>
              {n}
            </button>
          ))}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="أدوات العرض">
            <button type="button" className={mode === "pan" ? btn.primary : btn.outline} onClick={() => (setMode("pan"), setPts([]))}>
              <Hand aria-hidden className="size-4" /> تحريك
            </button>
            <button type="button" className={mode === "calibrate" ? btn.primary : btn.outline} onClick={() => (setMode("calibrate"), setPts([]))}>
              <Crosshair aria-hidden className="size-4" /> معايرة يدوية
            </button>
            <button type="button" className={mode === "measure" ? btn.primary : btn.outline} onClick={() => (setMode("measure"), setPts([]))}>
              <Ruler aria-hidden className="size-4" /> قياس
            </button>
            <span className="mx-1 h-6 w-px bg-line" aria-hidden />
            <button type="button" className={btn.icon} aria-label="تكبير" onClick={() => canvas.current && zoomAt(canvas.current.clientWidth / 2, canvas.current.clientHeight / 2, 1.4)}>
              <Plus aria-hidden className="size-4" />
            </button>
            <button type="button" className={btn.icon} aria-label="تصغير" onClick={() => canvas.current && zoomAt(canvas.current.clientWidth / 2, canvas.current.clientHeight / 2, 1 / 1.4)}>
              <Minus aria-hidden className="size-4" />
            </button>
            <button type="button" className={btn.icon} aria-label="ملاءمة المخطط للشاشة" onClick={fit}>
              <Maximize aria-hidden className="size-4" />
            </button>
          </div>
          <p className="text-xs text-muted" aria-live="polite">
            {mode === "pan" && "اسحب للتحريك، واستعمل عجلة الفأرة أو إصبعين للتكبير."}
            {mode === "calibrate" && (pts.length < 2 ? `انقر طرفَي بُعد معروف الطول (${pts.length}/2). النقرة تلتصق بأقرب نهاية خط.` : "أدخل الطول الحقيقي بالمتر ثم «اعتماد المعايرة».")}
            {mode === "measure" && (mpu ? "انقر نقطتين لقياس المسافة بالمتر. قارنها ببُعد مكتوب للتحقق من المقياس." : "لا يوجد مقياس بعد: عايِر المخطط أولاً.")}
          </p>
          <div ref={wrap} className="relative h-[62vh] min-h-[360px] overflow-hidden rounded-md border border-line bg-white">
            <canvas
              ref={canvas}
              className={`absolute inset-0 size-full touch-none ${mode === "pan" ? "cursor-grab active:cursor-grabbing" : "cursor-crosshair"}`}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={(e) => {
                pointers.current.delete(e.pointerId);
                drag.current = null;
              }}
              aria-label="لوحة عرض المخطط"
              role="img"
            />
            {loading && (
              <div className="absolute inset-0 flex items-center justify-center gap-2 bg-white/80 text-sm text-muted">
                <Loader2 aria-hidden className="size-5 animate-spin" /> جارٍ قراءة المخطط… (ملفات DWG الكبيرة قد تستغرق دقيقة)
              </div>
            )}
            {error && (
              <div role="alert" className="absolute inset-x-4 top-4 rounded-sm bg-danger-soft px-3 py-2 text-sm text-danger">
                {error}
              </div>
            )}
          </div>
        </div>

        <aside className="space-y-4">
          <section className="ies-card space-y-3 p-4" aria-labelledby="scale-title">
            <h2 id="scale-title" className="text-base font-semibold text-heading">
              المقياس
            </h2>
            {active ? (
              <div className="rounded-sm bg-accent-soft p-3 text-sm">
                <p className="font-bold text-primary">
                  1 م = <span dir="ltr">{unitsPerM(active)}</span> {view?.unit === "pt" ? "نقطة" : view?.unit === "px" ? "بكسل" : "وحدة رسم"}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {scaleMethodLabels[active.method]} — {active.detail}
                </p>
                {active.checks.total > 0 && (
                  <p className={`mt-1 text-xs ${active.checks.matched / active.checks.total >= cfg.plan.dimGoodShare.value / 100 ? "text-ok" : "text-warn"}`}>
                    التحقق: {active.checks.matched} من {active.checks.total} بُعداً مكتوباً متوافق
                    {active.checks.maxErrPct !== null && ` (أكبر خطأ ${active.checks.maxErrPct}%)`}
                  </p>
                )}
              </div>
            ) : (
              !loading && <p className="rounded-sm bg-warn-soft p-3 text-sm text-warn">لا يوجد مقياس. عايِر المخطط يدوياً بنقطتين على بُعد معروف.</p>
            )}

            {mode === "calibrate" && pts.length === 2 && (
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-ink" htmlFor="cal-m">
                  الطول الحقيقي بين النقطتين (م)
                </label>
                <input id="cal-m" dir="ltr" inputMode="decimal" className={inputClass()} value={meters} onChange={(e) => setMeters(e.target.value)} placeholder="مثال: 4.5" />
                <button type="button" className={btn.primary} disabled={!toNum(meters)} onClick={applyManual}>
                  اعتماد المعايرة
                </button>
              </div>
            )}
            {manual && (
              <button type="button" className={btn.ghost} onClick={clearManual}>
                <Trash2 aria-hidden className="size-4" /> إلغاء المعايرة اليدوية والرجوع للمكتشف
              </button>
            )}

            {scale && scale.candidates.length > 0 && (
              <div>
                <h3 className="mb-1 text-sm font-semibold text-ink">طرق الاكتشاف الآلي</h3>
                <ul className="space-y-2 text-xs">
                  {scale.candidates.map((c) => (
                    <li key={c.method} className="rounded-sm border border-line p-2">
                      <p className="font-semibold text-ink">
                        {scaleMethodLabels[c.method]}: 1 م = <span dir="ltr">{unitsPerM(c)}</span>
                      </p>
                      <p className="text-muted">{c.detail}</p>
                    </li>
                  ))}
                </ul>
                {scale.agree === true && (
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-ok">
                    <CheckCircle2 aria-hidden className="size-4" /> الطرق متفقة (الفرق {scale.spreadPct}%).
                  </p>
                )}
              </div>
            )}
            {view?.warnings.map((w, i) => (
              <p key={i} className="flex items-start gap-1.5 text-xs text-warn">
                <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
                {w}
              </p>
            ))}
          </section>

          {/* الخطوة التالية: الحصر (مراجعة ما استُخرج وتصحيحه ثم الحساب والتقرير) */}
          <section className="ies-card space-y-2 border-primary/30 p-4" aria-labelledby="next-step-title">
            <h2 id="next-step-title" className="flex items-center gap-2 text-base font-semibold text-heading">
              <Calculator aria-hidden className="size-5 text-gold-ink" /> حصر الكميات
            </h2>
            {mpu && view && view.kind !== "pdf-raster" && view.kind !== "image" ? (
              <>
                <p className="text-xs leading-6 text-muted">تأكد أن المقياس صحيح، ثم انتقل لمراجعة الجدران والغرف المستخرجة وتصحيحها وحساب الكميات.</p>
                <Link href={`/quantities/plan/${planId}/takeoff?page=${page}&mpu=${mpu}`} className={`${btn.primary} w-full justify-center`}>
                  متابعة إلى الحصر <ArrowLeft aria-hidden className="size-4 ltr:rotate-180" />
                </Link>
              </>
            ) : (
              <p className="text-xs leading-6 text-warn">{view && (view.kind === "pdf-raster" || view.kind === "image") ? "المخطط صورة بلا خطوط: الاستخراج التلقائي غير متاح. ارفع ملف PDF مصدّراً من أوتوكاد أو ملف DWG/DXF." : "عايِر المخطط أولاً (أو انتظر اكتشاف المقياس) لتتمكن من الحصر."}</p>
            )}
          </section>

          <ExtractPanel
            cfg={cfg}
            ex={ex}
            els={els}
            loading={exLoading}
            error={exError}
            canRun={!!mpu && !loading && !!view && view.kind !== "pdf-raster" && view.kind !== "image"}
            stale={stale}
            onRun={runExtract}
            selected={selected}
            onSelect={setSelected}
            shown={shown}
            onToggle={(k) =>
              setShown((h) => {
                const n = new Set(h);
                if (n.has(k)) n.delete(k);
                else n.add(k);
                return n;
              })
            }
          />

          {measures.length > 0 && (
            <section className="ies-card space-y-2 p-4" aria-labelledby="measures-title">
              <div className="flex items-center justify-between">
                <h2 id="measures-title" className="text-base font-semibold text-heading">
                  القياسات
                </h2>
                <button type="button" className={btn.ghost} onClick={() => setMeasures([])}>
                  مسح
                </button>
              </div>
              <ol className="list-decimal space-y-1 ps-5 text-sm tabular-nums">
                {measures.map((m, i) => (
                  <li key={i}>{mpu ? `${fmt(Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y) * mpu)} م` : "بلا مقياس"}</li>
                ))}
              </ol>
            </section>
          )}

          {view && view.layers.length > 0 && (
            <section className="ies-card space-y-2 p-4" aria-labelledby="layers-title">
              <h2 id="layers-title" className="flex items-center gap-2 text-base font-semibold text-heading">
                <Layers aria-hidden className="size-4" /> الطبقات ({view.layers.length})
              </h2>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="size-4 accent-primary" checked={showDims} onChange={(e) => setShowDims(e.target.checked)} />
                إبراز الأبعاد المقروءة ({dimPairs.length})
              </label>
              <div className="flex gap-2 text-xs">
                <button type="button" className="text-secondary-ink underline" onClick={() => setHidden(new Set())}>
                  إظهار الكل
                </button>
                <button type="button" className="text-secondary-ink underline" onClick={() => setHidden(new Set(view.layers.map((l) => l.name)))}>
                  إخفاء الكل
                </button>
              </div>
              <ul className="max-h-72 space-y-1 overflow-y-auto text-sm">
                {view.layers.map((l) => (
                  <li key={l.name}>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        checked={!hidden.has(l.name)}
                        onChange={(e) =>
                          setHidden((h) => {
                            const n = new Set(h);
                            if (e.target.checked) n.delete(l.name);
                            else n.add(l.name);
                            return n;
                          })
                        }
                      />
                      <span className="min-w-0 flex-1 truncate" dir="auto" title={l.name}>
                        {l.name}
                      </span>
                      <span className="text-xs text-muted tabular-nums">{l.count}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <p className="text-xs text-muted">المعايرة اليدوية تُحفظ في هذا المتصفح فقط في هذه المرحلة. حفظ المشروع على الخادم يأتي مع شاشة التصحيح.</p>
        </aside>
      </div>
    </div>
  );
}
