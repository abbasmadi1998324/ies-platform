"use client";

import { useRef, useState } from "react";
import { AlertTriangle, Check, ExternalLink, FileUp, Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { btn, inputClass } from "@/components/ui/controls";
import { extractPlanSpaces } from "@/lib/actions/takeoff";
import { finishPlanUpload, startPlanUpload } from "@/lib/actions/uploads";
import { directUpload } from "@/components/uploads/directUpload";
import { MAX_SPACES, newSpace, options, spaceArea, type Space, type SpaceType, type TakeoffInput } from "@/lib/takeoff/input";
import { fmtQ } from "./Results";

/**
 * المخطط المعماري (شرط أساسي) وجدول الفضاءات.
 * الجدول يُستخرج آلياً من المخطط بالذكاء الاصطناعي أو يُدخل يدوياً، ويراجعه المستخدم سطراً سطراً.
 * منه تُحسب الجدران الداخلية والفتحات والكهرباء والصحيات — بدل كثافة التقسيمات أو أعداد يدخلها المستخدم.
 */

const toNum = (s: string) => {
  const t = s.replace(/[٠-٩]/g, (c) => String("٠١٢٣٤٥٦٧٨٩".indexOf(c))).replace(/[٫,]/g, ".").trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

function Cell({ id, label, value, onChange, invalid, width = "w-20" }: { id: string; label: string; value: number | null; onChange: (v: number | null) => void; invalid?: boolean; width?: string }) {
  const [txt, setTxt] = useState(value === null ? "" : String(value));
  return (
    <input
      id={id}
      aria-label={label}
      inputMode="decimal"
      dir="ltr"
      value={txt}
      aria-invalid={invalid}
      onChange={(e) => {
        setTxt(e.target.value);
        onChange(toNum(e.target.value));
      }}
      className={`${inputClass(!!invalid)} ${width} px-2 py-1.5 text-right text-sm`}
    />
  );
}

const sizeLabel = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} ميغابايت` : `${Math.max(1, Math.round(b / 1024))} كيلوبايت`);

export default function PlanSpaces({
  d,
  setD,
  err,
  aiEnabled,
}: {
  d: TakeoffInput;
  setD: React.Dispatch<React.SetStateAction<TakeoffInput>>;
  err: (path: string) => string | undefined;
  aiEnabled: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [msg, setMsg] = useState<{ tone: "error" | "info" | "ok"; text: string } | null>(null);
  const [rowsKey, setRowsKey] = useState(0);

  const upload = async (file: File) => {
    setMsg(null);
    setUploading(true);
    try {
      let body: { id?: string; name?: string; size?: number; kind?: "pdf" | "image" | "dwg"; error?: string };
      try {
        const r = await directUpload(file, () => startPlanUpload({ name: file.name, size: file.size }), finishPlanUpload);
        body = { id: r.id, name: r.name, size: r.size, kind: r.kind as "pdf" | "image" | "dwg" };
      } catch (e) {
        body = { error: e instanceof Error ? e.message : undefined };
      }
      if (!body.id) setMsg({ tone: "error", text: body.error ?? "تعذر رفع المخطط. حاول مجدداً." });
      else {
        setD((p) => ({ ...p, plan: { id: body.id!, name: body.name ?? file.name, size: body.size ?? file.size, kind: body.kind ?? "pdf" } }));
        setMsg({
          tone: "ok",
          text: body.kind === "dwg" ? "رُفع المخطط. ملفات DWG/DXF لا تُقرأ آلياً — أدخل الفضاءات يدوياً أو ارفع نسخة PDF." : "رُفع المخطط. يمكنك الآن استخراج الفضاءات آلياً أو إدخالها يدوياً.",
        });
      }
    } catch {
      setMsg({ tone: "error", text: "تعذر الاتصال بالخادم. حاول مجدداً." });
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const extract = async () => {
    if (!d.plan) return;
    if (d.spaces.length && !confirm("سيُستبدل جدول الفضاءات الحالي بنتيجة الاستخراج الآلي. متابعة؟")) return;
    setMsg(null);
    setExtracting(true);
    try {
      const res = await extractPlanSpaces(
        d.plan.id,
        d.floors.map((f) => ({ id: f.id, name: f.name })),
      );
      if (!res.ok) setMsg({ tone: "error", text: res.error });
      else if (res.notConfigured) setMsg({ tone: "info", text: "الاستخراج الآلي غير مفعّل على المنصة حالياً. أدخل الفضاءات يدوياً من المخطط — الحساب يعمل بالطريقة نفسها." });
      else {
        setD((p) => ({ ...p, spaces: res.spaces, extraction: { at: res.at, model: res.model, warnings: [res.scaleNote, ...res.warnings].filter(Boolean), count: res.spaces.length } }));
        setRowsKey((k) => k + 1);
        setMsg(
          res.spaces.length
            ? { tone: "ok", text: `اقتُرح ${res.spaces.length} فضاءً. راجع النوع والأبعاد والطابق لكل سطر قبل المتابعة.` }
            : { tone: "error", text: "لم يُستخرج أي فضاء من الملف. أدخل الفضاءات يدوياً أو ارفع مخططاً أوضح." },
        );
      }
    } catch {
      setMsg({ tone: "error", text: "تعذر الاتصال بالخادم. حاول مجدداً." });
    }
    setExtracting(false);
  };

  const update = (id: string, patch: Partial<Space>) => setD((p) => ({ ...p, spaces: p.spaces.map((x) => (x.id === id ? { ...x, ...patch, source: "user" } : x)) }));
  const remove = (id: string) => setD((p) => ({ ...p, spaces: p.spaces.filter((x) => x.id !== id) }));
  const addRow = (floorId: string) => setD((p) => ({ ...p, spaces: [...p.spaces, newSpace(floorId)] }));

  return (
    <>
      {/* ───── المخطط المعماري ───── */}
      <section className="border border-info/25 bg-white" aria-labelledby="plan-h">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-info/20 bg-info-soft px-5 py-3.5">
          <h3 id="plan-h" className="flex items-center gap-2 text-sm font-semibold text-info">
            <span aria-hidden className="h-4 w-1 bg-info" />
            المخطط المعماري
            <span className="border border-info/30 bg-white px-1.5 py-0.5 text-xs font-medium rounded-full">مطلوب</span>
          </h3>
          <p className="text-xs text-info">لا يُصدر أي حصر بدون المخطط المعماري</p>
        </header>
        <div className="space-y-4 p-5">
          <p className="text-xs leading-6 text-muted">
            ارفع المسقط المعماري لكل الطوابق (PDF أو صورة واضحة). منه تُحدد الفضاءات ووظائفها وأبعادها، وتُستنتج الجدران الداخلية والأبواب والكهرباء والصحيات. إن كانت
            لديك كل المخططات (إنشائي، كهربائي، صحي) فاطلب «حصر كميات بمخططات كاملة».
          </p>
          {d.plan ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border border-info/20 bg-info-soft/60 px-4 py-3">
              <p className="flex min-w-0 items-center gap-2 text-sm text-charcoal">
                <Check aria-hidden className="size-4 shrink-0 text-info" strokeWidth={3} />
                <span className="truncate font-semibold" dir="auto">
                  {d.plan.name}
                </span>
                <span className="shrink-0 text-xs text-muted">{sizeLabel(d.plan.size)}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                <a href={`/api/takeoff/plans/${d.plan.id}`} target="_blank" rel="noopener" className={btn.ghost}>
                  <ExternalLink aria-hidden className="size-4" /> عرض
                </a>
                <button type="button" className={btn.outline} disabled={uploading} onClick={() => fileRef.current?.click()}>
                  استبدال المخطط
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              aria-describedby="plan-err"
              className={`flex w-full flex-col items-center gap-2 border-2 border-dashed px-4 py-8 text-center transition-colors hover:border-info hover:bg-info-soft/50 ${err("plan") ? "border-danger/60" : "border-info/30"}`}
            >
              {uploading ? <Loader2 aria-hidden className="size-6 animate-spin text-info" /> : <FileUp aria-hidden className="size-6 text-info" />}
              <span className="text-sm font-semibold text-charcoal">{uploading ? "جارٍ رفع المخطط..." : "اختر ملف المخطط المعماري"}</span>
              <span className="text-xs text-muted">PDF، JPG، PNG، WEBP، DWG — حتى 20 ميغابايت</span>
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.webp,.dwg,.dxf"
            className="sr-only"
            aria-label="ملف المخطط المعماري"
            data-testid="plan-file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void upload(f);
            }}
          />
          {err("plan") && (
            <p id="plan-err" className="text-xs text-danger">
              {err("plan")}
            </p>
          )}
          {msg && (
            <p role={msg.tone === "error" ? "alert" : "status"} className={`text-xs leading-6 ${msg.tone === "error" ? "text-danger" : msg.tone === "ok" ? "text-ok" : "text-info"}`}>
              {msg.text}
            </p>
          )}
        </div>
      </section>

      {/* ───── جدول الفضاءات ───── */}
      <section className="border border-info/25 bg-white" aria-labelledby="spaces-h">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-info/20 bg-info-soft px-5 py-3.5">
          <h3 id="spaces-h" className="flex items-center gap-2 text-sm font-semibold text-info">
            <span aria-hidden className="h-4 w-1 bg-info" />
            فضاءات المخطط
          </h3>
          <p className="text-xs text-info">
            {d.spaces.length} فضاء · {fmtQ(Math.round(d.spaces.reduce((s, x) => s + spaceArea(x), 0) * 100) / 100)} م²
          </p>
        </header>
        <div className="space-y-5 p-5">
          {d.plan && d.plan.kind !== "dwg" && (
            <div className="border border-warn/25 bg-warn-soft p-4 rounded-lg">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-sm font-semibold text-warn">
                  <Sparkles aria-hidden className="size-4" /> استخراج آلي بالذكاء الاصطناعي
                </p>
                <button type="button" className={btn.dark} disabled={extracting || !aiEnabled} onClick={extract}>
                  {extracting ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Sparkles aria-hidden className="size-4" />}
                  {extracting ? "جارٍ قراءة المخطط..." : d.spaces.length ? "إعادة الاستخراج" : "استخراج الفضاءات من المخطط"}
                </button>
              </div>
              <ul className="mt-2 list-inside list-disc space-y-0.5 text-xs leading-6 text-warn">
                <li>يقرأ نموذج ذكاء اصطناعي المسقط ويقترح الفضاءات وأنواعها وأبعادها — الدقة غير مضمونة، فراجع كل سطر وعدّله.</li>
                <li>يُرسل ملف المخطط وأسماء الطوابق فقط، دون اسمك أو رقمك أو بيانات المشروع.</li>
                <li>لكل استخراج كلفة تشغيل على المنصة، لذا يُسمح بثلاث محاولات لكل مخطط. القراءة قد تستغرق دقيقة أو أكثر.</li>
              </ul>
              {!aiEnabled && <p className="mt-2 text-xs font-semibold text-warn">الاستخراج الآلي غير مفعّل على المنصة حالياً — أدخل الفضاءات يدوياً.</p>}
            </div>
          )}
          {d.extraction && d.extraction.warnings.length > 0 && (
            <div className="border border-warn/25 bg-warn-soft p-4 text-xs leading-6 text-warn rounded-lg">
              <p className="flex items-center gap-2 font-semibold">
                <AlertTriangle aria-hidden className="size-4" /> ملاحظات الاستخراج الآلي — راجعها
              </p>
              <ul className="mt-1 list-inside list-disc">
                {d.extraction.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          )}
          {err("spaces") && <p className="text-xs text-danger">{err("spaces")}</p>}

          {d.floors.map((f) => {
            const rows = d.spaces.map((x, i) => ({ x, i })).filter(({ x }) => x.floorId === f.id);
            const covered = rows.reduce((s, { x }) => s + (x.type === "outdoor" ? 0 : spaceArea(x)), 0);
            const ratio = f.area ? covered / f.area : 0;
            const fit = rows.length && f.area ? ratio >= 0.6 && ratio <= 1.1 : null;
            return (
              <div key={f.id} className="space-y-2" data-testid={`floor-spaces-${f.id}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-bold text-charcoal">{f.name}</p>
                  <p className={`text-xs ${fit === null ? "text-muted" : fit ? "text-ok" : "text-warn"}`}>
                    مجموع الفضاءات الداخلية {fmtQ(Math.round(covered * 100) / 100)} م² من مساحة البناء {fmtQ(f.area)} م²
                    {fit === false && " — راجع الأبعاد أو الفضاءات الناقصة"}
                  </p>
                </div>
                {err(`spaces.floor.${f.id}`) && <p className="text-xs text-danger">{err(`spaces.floor.${f.id}`)}</p>}
                {rows.length > 0 && (
                  <div tabIndex={0} role="region" aria-label="جدول فضاءات الطابق" className="overflow-x-auto border border-line" key={rowsKey}>
                    <table className="w-full min-w-[640px] text-sm">
                      <thead className="bg-info-soft text-xs text-info">
                        <tr>
                          <th className="px-2 py-2 text-start font-semibold">نوع الفضاء</th>
                          <th className="px-2 py-2 text-start font-semibold">الاسم في المخطط</th>
                          <th className="px-2 py-2 text-start font-semibold">الطول (م)</th>
                          <th className="px-2 py-2 text-start font-semibold">العرض (م)</th>
                          <th className="px-2 py-2 text-start font-semibold">العدد</th>
                          <th className="px-2 py-2 text-start font-semibold">المساحة</th>
                          <th className="px-2 py-2 text-start font-semibold">
                            <span className="sr-only">إجراءات</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {rows.map(({ x, i }) => {
                          const dimsErr = err(`spaces.${i}.dims`);
                          return (
                            <tr key={x.id} className="align-middle">
                              <td className="px-2 py-1.5">
                                <select
                                  aria-label="نوع الفضاء"
                                  value={x.type}
                                  onChange={(e) => update(x.id, { type: e.target.value as SpaceType })}
                                  className={`${inputClass()} w-36 px-2 py-1.5 text-sm`}
                                >
                                  {options.spaceType.map(([k, l]) => (
                                    <option key={k} value={k}>
                                      {l}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-2 py-1.5">
                                <input
                                  aria-label="اسم الفضاء"
                                  value={x.name}
                                  placeholder="اختياري"
                                  onChange={(e) => update(x.id, { name: e.target.value })}
                                  className={`${inputClass()} w-32 px-2 py-1.5 text-sm`}
                                />
                              </td>
                              <td className="px-2 py-1.5">
                                <Cell id={`sp-l-${x.id}`} label="طول الفضاء" value={x.length} invalid={!!dimsErr && x.length === null} onChange={(v) => update(x.id, { length: v })} />
                              </td>
                              <td className="px-2 py-1.5">
                                <Cell id={`sp-w-${x.id}`} label="عرض الفضاء" value={x.width} invalid={!!dimsErr && x.width === null} onChange={(v) => update(x.id, { width: v })} />
                              </td>
                              <td className="px-2 py-1.5">
                                <Cell id={`sp-n-${x.id}`} label="عدد الفضاءات المتطابقة" width="w-14" value={x.count} onChange={(v) => update(x.id, { count: Math.max(1, Math.min(50, Math.round(v ?? 1))) })} />
                              </td>
                              <td className="px-2 py-1.5 text-xs tabular-nums text-ok" dir="ltr">
                                {spaceArea(x) ? `${fmtQ(Math.round(spaceArea(x) * 100) / 100)} م²` : "—"}
                              </td>
                              <td className="px-2 py-1.5">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`whitespace-nowrap border px-1.5 py-0.5 text-xs ${x.source === "ai" ? "border-warn/40 bg-warn-soft text-warn" : "border-info/30 bg-info-soft text-info"}`}
                                    title={x.source === "ai" ? "اقترحه الاستخراج الآلي ولم يُعدَّل" : "أدخله أو عدّله المستخدم"}
                                  >
                                    {x.source === "ai" ? "آلي" : "مراجَع"}
                                  </span>
                                  <button type="button" aria-label={`حذف ${x.name || "الفضاء"}`} onClick={() => remove(x.id)} className="p-1 text-danger hover:bg-danger-soft">
                                    <Trash2 aria-hidden className="size-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                {d.spaces.length < MAX_SPACES && (
                  <button type="button" className={btn.outline} onClick={() => addRow(f.id)}>
                    <Plus aria-hidden className="size-4" /> إضافة فضاء لـ{f.name}
                  </button>
                )}
              </div>
            );
          })}
          <p className="border-t border-line pt-3 text-xs leading-6 text-muted">
            <span className="font-semibold text-charcoal">لماذا الفضاءات؟</span> الجدران الداخلية تُحسب من محيطات الفضاءات الفعلية، والإنارة والبرايز والتكييف من وظيفة كل فضاء ومساحته
            ومحيطه، والصحيات من الحمامات والمطبخ — لا من مساحة البناء وحدها.
          </p>
        </div>
      </section>
    </>
  );
}
