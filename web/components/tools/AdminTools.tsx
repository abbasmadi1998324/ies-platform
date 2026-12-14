"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useAction } from "@/components/requests/useAction";
import { ErrorLine } from "@/components/requests/ActionPanels";
import { btn, chip, inputClass, labelClass } from "@/components/ui/controls";
import { addFxRate, addPriceReport, grantPaidAccess, rejectPriceReport, revokePaidAccess, saveToolConfig, setPricesPublic, setToolTiers } from "@/lib/actions/tools";
import { EDITABLE_SECTIONS, SECTION_AR, type EditableLeaf, type LeafValue } from "@/lib/tools/shared/config-edit";
import { TIER_LABELS, TOOL_FEATURES, type Tier, type TierMap, type ToolFeature } from "@/lib/tools/shared/access";
import { GOVERNORATE_AR, MATERIAL_AR, SOURCE_AR, type PriceSource } from "@/lib/tools/shared/labels";
import type { Governorate, PriceKey } from "@/config/tools";

/** واجهات إدارة قسم الأدوات (المرحلة 1). كل الأزرار هنا تعمل فعلاً وتُسجَّل في سجل العمليات */

const Spin = ({ on }: { on: boolean }) => (on ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null);
const Done = ({ on, text = "تم الحفظ وسُجّل." }: { on: boolean; text?: string }) => (on ? <span className="text-sm text-ok">{text}</span> : null);

/* ───────── محرر الإعدادات ───────── */

const show = (v: LeafValue) => (Array.isArray(v) ? v.join("، ") : String(v));
const parseList = (s: string) =>
  s
    .split(/[,،\s]+/)
    .filter(Boolean)
    .map(Number);

export function ConfigEditor({ version, leaves }: { version: number; leaves: EditableLeaf[] }) {
  const a = useAction();
  const [edits, setEdits] = useState<Record<string, string | boolean>>({});
  const [note, setNote] = useState("");
  const [section, setSection] = useState<(typeof EDITABLE_SECTIONS)[number]>("coefficients");
  const [filter, setFilter] = useState("");
  const [large, setLarge] = useState<string[]>([]);
  const [saved, setSaved] = useState<number | null>(null);

  const visible = leaves.filter((l) => l.section === section && (!filter || l.path.includes(filter.trim())));
  const changed = Object.keys(edits).filter((p) => {
    const leaf = leaves.find((l) => l.path === p)!;
    const e = edits[p];
    return typeof e === "boolean" ? e !== leaf.value : e.trim() !== show(leaf.value);
  });

  function changesPayload() {
    const out: Record<string, unknown> = {};
    for (const p of changed) {
      const leaf = leaves.find((l) => l.path === p)!;
      const e = edits[p];
      out[p] = typeof e === "boolean" ? e : Array.isArray(leaf.value) ? parseList(e) : Number(e.trim());
    }
    return out;
  }

  function save(confirmLarge: boolean) {
    a.run(async () => {
      const res = await saveToolConfig({ baseVersion: version, changes: changesPayload(), note, confirmLarge });
      if (res.ok && res.large.length) {
        setLarge(res.large);
        return { ok: false as const, error: "تغييرات كبيرة (أكثر من نصف القيمة الحالية). راجعها ثم اضغط «تأكيد الحفظ»." };
      }
      if (res.ok) {
        setSaved(res.version);
        setLarge([]);
        setEdits({});
        setNote("");
      }
      return res;
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="أقسام الإعدادات">
        {EDITABLE_SECTIONS.map((s) => (
          <button key={s} type="button" role="tab" aria-selected={s === section} onClick={() => setSection(s)} className={chip(s === section)}>
            {SECTION_AR[s]}
          </button>
        ))}
      </div>
      <div className="max-w-sm">
        <label htmlFor="cfg-filter" className={labelClass}>
          بحث بالمفتاح
        </label>
        <input id="cfg-filter" value={filter} onChange={(e) => setFilter(e.target.value)} dir="ltr" className={inputClass()} placeholder="waste" />
      </div>
      <ul className="divide-y divide-line ies-card">
        {visible.map((l) => {
          const e = edits[l.path];
          const isChanged = changed.includes(l.path);
          return (
            <li key={l.path} className={`grid gap-2 px-4 py-3 sm:grid-cols-[1fr_16rem] sm:items-center ${isChanged ? "bg-ies-gold50" : ""}`}>
              <label htmlFor={`cfg-${l.path}`} className="font-mono text-xs break-all text-ink" dir="ltr">
                {l.path.slice(l.section.length + 1)}
                {large.includes(l.path) && <span className="ms-2 font-sans text-warn">تغيير كبير</span>}
              </label>
              {typeof l.value === "boolean" ? (
                <label className="inline-flex min-h-11 items-center gap-2 text-sm">
                  <input id={`cfg-${l.path}`} type="checkbox" checked={typeof e === "boolean" ? e : l.value} onChange={(ev) => setEdits({ ...edits, [l.path]: ev.target.checked })} className="size-5 accent-ies-gold" />
                  {(typeof e === "boolean" ? e : l.value) ? "مفعّل" : "متوقف"}
                </label>
              ) : (
                <input
                  id={`cfg-${l.path}`}
                  value={typeof e === "string" ? e : show(l.value)}
                  onChange={(ev) => setEdits({ ...edits, [l.path]: ev.target.value })}
                  inputMode="decimal"
                  dir="ltr"
                  className={`${inputClass()} text-right tabular-nums`}
                />
              )}
            </li>
          );
        })}
        {!visible.length && <li className="px-4 py-6 text-sm text-muted">لا توجد قيم مطابقة.</li>}
      </ul>
      <div className="ies-card space-y-3 p-4">
        <p className="text-sm">
          التعديلات غير المحفوظة: <strong className="tabular-nums">{changed.length}</strong>. الحفظ يُنشئ الإصدار <strong className="tabular-nums">{version + 1}</strong>، والنتائج المحفوظة سابقاً تحتفظ بإصدارها.
        </p>
        <div>
          <label htmlFor="cfg-note" className={labelClass}>
            سبب التعديل ومصدره (إلزامي)
          </label>
          <textarea id="cfg-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} className={inputClass()} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={a.pending || !changed.length} onClick={() => save(false)} className={btn.primary}>
            <Spin on={a.pending} /> حفظ إصدار جديد
          </button>
          {large.length > 0 && (
            <button type="button" disabled={a.pending} onClick={() => save(true)} className={btn.danger}>
              تأكيد الحفظ رغم التغيير الكبير
            </button>
          )}
          {saved !== null && <span className="text-sm text-ok">حُفظ الإصدار {saved} وسُجّل.</span>}
        </div>
        <ErrorLine error={a.error} />
      </div>
    </div>
  );
}

/* ───────── الباقات وظهور صفحة الأسعار ───────── */

export function TiersForm({ tiers }: { tiers: TierMap }) {
  const a = useAction();
  const [v, setV] = useState<TierMap>(tiers);
  return (
    <div className="space-y-4">
      <ul className="divide-y divide-line ies-card">
        {(Object.keys(TOOL_FEATURES) as ToolFeature[]).map((k) => (
          <li key={k} className="grid gap-2 px-4 py-3 sm:grid-cols-[1fr_12rem] sm:items-center">
            <label htmlFor={`tier-${k}`} className="text-sm">
              {TOOL_FEATURES[k].label}
            </label>
            <select id={`tier-${k}`} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value as Tier })} className={inputClass()}>
              {(Object.keys(TIER_LABELS) as Tier[]).map((t) => (
                <option key={t} value={t}>
                  {TIER_LABELS[t]}
                </option>
              ))}
            </select>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={a.pending} onClick={() => a.run(() => setToolTiers({ tiers: v }))} className={btn.dark}>
          <Spin on={a.pending} /> حفظ الباقات
        </button>
        <Done on={a.done} />
      </div>
      <ErrorLine error={a.error} />
    </div>
  );
}

export function PricesPublicToggle({ open }: { open: boolean }) {
  const a = useAction();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="text-sm">
        الحالة الآن: <strong>{open ? "ظاهرة للجميع" : "مخفية (معاينة للإدارة فقط)"}</strong>
      </span>
      <button type="button" disabled={a.pending} onClick={() => a.run(() => setPricesPublic({ open: !open }))} className={open ? btn.outline : btn.dark}>
        <Spin on={a.pending} /> {open ? "إخفاء الصفحة" : "إظهار الصفحة للجميع"}
      </button>
      <ErrorLine error={a.error} />
    </div>
  );
}

/* ───────── مؤشر الأسعار ───────── */

const today = () => new Date().toISOString().slice(0, 10);

export function PriceReportForm({ materials, governorates }: { materials: PriceKey[]; governorates: Governorate[] }) {
  const a = useAction();
  const [f, setF] = useState({ material: materials[0], governorate: "baghdad" as Governorate, amount: "", currency: "IQD", reportedOn: today(), source: "platform" as PriceSource, sourceName: "" });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <form
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
      onSubmit={(e) => {
        e.preventDefault();
        a.run(() => addPriceReport({ ...f, amount: Number(f.amount) }), () => setF({ ...f, amount: "", sourceName: f.source === "supplier" ? f.sourceName : "" }));
      }}
    >
      <div>
        <label htmlFor="pr-m" className={labelClass}>
          المادة
        </label>
        <select id="pr-m" value={f.material} onChange={set("material")} className={inputClass()}>
          {materials.map((m) => (
            <option key={m} value={m}>
              {MATERIAL_AR[m]}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="pr-g" className={labelClass}>
          المحافظة
        </label>
        <select id="pr-g" value={f.governorate} onChange={set("governorate")} className={inputClass()}>
          {governorates.map((g) => (
            <option key={g} value={g}>
              {GOVERNORATE_AR[g]}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-[1fr_7rem] gap-2">
        <div>
          <label htmlFor="pr-a" className={labelClass}>
            السعر
          </label>
          <input id="pr-a" value={f.amount} onChange={set("amount")} inputMode="decimal" dir="ltr" required className={`${inputClass()} text-right tabular-nums`} />
        </div>
        <div>
          <label htmlFor="pr-c" className={labelClass}>
            العملة
          </label>
          <select id="pr-c" value={f.currency} onChange={set("currency")} className={inputClass()}>
            <option value="IQD">دينار</option>
            <option value="USD">دولار</option>
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="pr-d" className={labelClass}>
          تاريخ السعر
        </label>
        <input id="pr-d" type="date" value={f.reportedOn} max={today()} onChange={set("reportedOn")} required className={inputClass()} />
      </div>
      <div>
        <label htmlFor="pr-s" className={labelClass}>
          المصدر
        </label>
        <select id="pr-s" value={f.source} onChange={set("source")} className={inputClass()}>
          {(Object.keys(SOURCE_AR) as PriceSource[]).map((s) => (
            <option key={s} value={s}>
              {SOURCE_AR[s]}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="pr-n" className={labelClass}>
          {f.source === "supplier" ? "اسم المورد (إلزامي)" : "اسم المصدر (اختياري)"}
        </label>
        <input id="pr-n" value={f.sourceName} onChange={set("sourceName")} className={inputClass()} />
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-3">
        <button type="submit" disabled={a.pending} className={btn.primary}>
          <Spin on={a.pending} /> إضافة السعر
        </button>
        <Done on={a.done} text="أُضيف السعر وسُجّل." />
      </div>
      <div className="sm:col-span-2 lg:col-span-3">
        <ErrorLine error={a.error} />
      </div>
    </form>
  );
}

export function RejectReport({ id }: { id: string }) {
  const a = useAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className={btn.ghost}>
        استبعاد
      </button>
    );
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div>
        <label htmlFor={`rj-${id}`} className="sr-only">
          سبب الاستبعاد
        </label>
        <input id={`rj-${id}`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="سبب الاستبعاد" className={`${inputClass()} w-56`} />
      </div>
      <button type="button" disabled={a.pending} onClick={() => a.run(() => rejectPriceReport({ id, reason }))} className={btn.danger}>
        <Spin on={a.pending} /> تأكيد
      </button>
      <button type="button" onClick={() => setOpen(false)} className={btn.ghost}>
        إلغاء
      </button>
      <ErrorLine error={a.error} />
    </div>
  );
}

export function FxForm() {
  const a = useAction();
  const [f, setF] = useState({ rate: "", effectiveOn: today(), source: "" });
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        a.run(() => addFxRate({ ...f, rate: Number(f.rate) }), () => setF({ ...f, rate: "" }));
      }}
    >
      <div>
        <label htmlFor="fx-r" className={labelClass}>
          دينار لكل دولار
        </label>
        <input id="fx-r" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} inputMode="decimal" dir="ltr" required className={`${inputClass()} w-36 text-right tabular-nums`} />
      </div>
      <div>
        <label htmlFor="fx-d" className={labelClass}>
          التاريخ
        </label>
        <input id="fx-d" type="date" value={f.effectiveOn} max={today()} onChange={(e) => setF({ ...f, effectiveOn: e.target.value })} required className={inputClass()} />
      </div>
      <div className="min-w-48 flex-1">
        <label htmlFor="fx-s" className={labelClass}>
          المصدر
        </label>
        <input id="fx-s" value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} required className={inputClass()} />
      </div>
      <button type="submit" disabled={a.pending} className={btn.dark}>
        <Spin on={a.pending} /> حفظ
      </button>
      <Done on={a.done} />
      <div className="basis-full">
        <ErrorLine error={a.error} />
      </div>
    </form>
  );
}

/* ───────── منح «مدفوع» ───────── */

export function GrantForm() {
  const a = useAction();
  const [f, setF] = useState({ phone: "", note: "", expiresOn: "" });
  const [minDate] = useState(() => new Date(new Date().getTime() + 864e5).toISOString().slice(0, 10));
  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        a.run(() => grantPaidAccess({ phone: f.phone, note: f.note, expiresOn: f.expiresOn || undefined }), () => setF({ phone: "", note: "", expiresOn: "" }));
      }}
    >
      <div>
        <label htmlFor="gr-p" className={labelClass}>
          رقم هاتف الحساب
        </label>
        <input id="gr-p" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} inputMode="tel" dir="ltr" required placeholder="07XXXXXXXXX" className={`${inputClass()} text-right`} />
      </div>
      <div>
        <label htmlFor="gr-e" className={labelClass}>
          تنتهي في (اختياري)
        </label>
        <input id="gr-e" type="date" min={minDate} value={f.expiresOn} onChange={(e) => setF({ ...f, expiresOn: e.target.value })} className={inputClass()} />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor="gr-n" className={labelClass}>
          السبب (إلزامي)
        </label>
        <input id="gr-n" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} required className={inputClass()} />
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button type="submit" disabled={a.pending} className={btn.primary}>
          <Spin on={a.pending} /> منح «مدفوع»
        </button>
        <Done on={a.done} text="مُنحت الصلاحية وسُجّلت." />
      </div>
      <div className="sm:col-span-2">
        <ErrorLine error={a.error} />
      </div>
    </form>
  );
}

export function RevokeGrant({ id }: { id: string }) {
  const a = useAction();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className={btn.ghost}>
        إلغاء المنحة
      </button>
    );
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label htmlFor={`rv-${id}`} className="sr-only">
        سبب الإلغاء
      </label>
      <input id={`rv-${id}`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="سبب الإلغاء" className={`${inputClass()} w-56`} />
      <button type="button" disabled={a.pending} onClick={() => a.run(() => revokePaidAccess({ id, note }))} className={btn.danger}>
        <Spin on={a.pending} /> تأكيد
      </button>
      <button type="button" onClick={() => setOpen(false)} className={btn.ghost}>
        تراجع
      </button>
      <ErrorLine error={a.error} />
    </div>
  );
}
