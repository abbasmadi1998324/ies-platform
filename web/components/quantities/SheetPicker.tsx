"use client";

import { useMemo, useState } from "react";
import { LayoutGrid, Search } from "lucide-react";
import type { SheetInfo } from "@/lib/plan/types";
import { inputClass } from "@/components/ui/controls";

/**
 * اختيار مخطط من ملف فيه عدة مخططات (لوحة أوتوكاد بعشرات المساقط، أو صفحة PDF بمسقطين).
 * كل مخطط معاينة مصغرة من خطوطه الرئيسية مع عنوانه وأسماء فضاءاته، والبحث بالاسم.
 * الاختيار يحمّل المخطط وحده؛ الحصر لا يخلط جدران مخططين أبداً.
 */

const T = 132;

function Thumb({ s }: { s: SheetInfo }) {
  const { box, outline } = s;
  const w = box.x1 - box.x0 || 1;
  const h = box.y1 - box.y0 || 1;
  const k = (T - 12) / Math.max(w, h);
  const ox = (T - w * k) / 2;
  const oy = (T - h * k) / 2;
  let d = "";
  for (let i = 0; i + 3 < outline.length; i += 4) {
    d += `M${(ox + (outline[i] - box.x0) * k).toFixed(1)} ${(oy + (outline[i + 1] - box.y0) * k).toFixed(1)}L${(ox + (outline[i + 2] - box.x0) * k).toFixed(1)} ${(oy + (outline[i + 3] - box.y0) * k).toFixed(1)}`;
  }
  return (
    <svg viewBox={`0 0 ${T} ${T}`} className="block aspect-square w-full" aria-hidden>
      <path d={d} fill="none" stroke="currentColor" strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export default function SheetPicker({ sheets, mpu, current, onPick }: { sheets: SheetInfo[]; mpu: number | null; current: number; onPick: (n: number) => void }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(true);
  const list = useMemo(() => {
    const t = q.trim();
    return sheets.map((s, i) => ({ s, n: i + 1 })).filter(({ s, n }) => !t || String(n) === t || (s.title ?? "").includes(t) || s.spaces.some((x) => x.includes(t)));
  }, [sheets, q]);
  const cur = sheets[current - 1];
  // الأبعاد بالمتر بمقياس المخطط المعروض (ملفات CAD مقياسها واحد لكل اللوحة)؛ بلا مقياس تُعرض بوحدات الرسم
  const size = (s: SheetInfo) => {
    const k = mpu && mpu > 0 ? mpu : 1;
    const v = `${((s.box.x1 - s.box.x0) * k).toFixed(1)} × ${((s.box.y1 - s.box.y0) * k).toFixed(1)}`;
    return mpu && mpu > 0 ? `${v} m` : v;
  };

  return (
    <section className="rounded-md border border-line bg-white p-4" aria-label="اختيار المخطط">
      <div className="flex flex-wrap items-center gap-3">
        <LayoutGrid aria-hidden className="size-5 text-primary" />
        <div className="min-w-0 flex-1">
          <h2 className="font-bold text-ink">هذا الملف فيه {sheets.length} مخططاً منفصلاً</h2>
          <p className="text-sm text-muted">
            اختر المخطط المطلوب حصره. المعروض الآن: <b className="text-ink">مخطط {current}</b>
            {cur?.title ? ` — ${cur.title}` : ""}. كل مخطط يُحصر وحده، فلا تختلط جدران مخططين.
          </p>
        </div>
        <button type="button" onClick={() => setOpen((v) => !v)} className="rounded-sm border border-line px-3 py-1.5 text-sm text-primary hover:bg-accent-soft" aria-expanded={open}>
          {open ? "إخفاء المخططات" : "تغيير المخطط"}
        </button>
      </div>
      {open && (
        <>
          <label className="relative mt-3 block max-w-sm">
            <span className="sr-only">بحث في المخططات</span>
            <Search aria-hidden className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث برقم المخطط أو اسمه أو اسم فضاء (مثلاً: طابق اول)" className={`${inputClass} ps-9`} />
          </label>
          <ul className="mt-3 grid max-h-[420px] grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-4 lg:grid-cols-6">
            {list.map(({ s, n }) => (
              <li key={n}>
                <button
                  type="button"
                  onClick={() => (onPick(n), setOpen(false))}
                  aria-current={n === current ? "page" : undefined}
                  className={`w-full rounded-sm border p-1.5 text-start transition ${n === current ? "border-primary bg-accent-soft text-primary" : "border-line text-charcoal hover:border-primary/60"}`}
                >
                  <Thumb s={s} />
                  <span className="mt-1 block truncate text-[12.5px] font-bold">
                    {n}. {s.title ?? "مخطط"}
                  </span>
                  <span className="block truncate text-[11px] text-muted" dir="ltr">
                    {size(s)}
                  </span>
                  {s.spaces.length > 0 && <span className="block truncate text-[11px] text-muted">{s.spaces.slice(0, 3).join("، ")}</span>}
                </button>
              </li>
            ))}
            {!list.length && <li className="col-span-full p-3 text-sm text-muted">لا مخطط يطابق البحث.</li>}
          </ul>
        </>
      )}
    </section>
  );
}
