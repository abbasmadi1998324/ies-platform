"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export type TabDef = {
  id: string;
  label: string;
  /** رقم صغير بجانب العنوان (عدد العناصر) */
  count?: number;
  /** تنبيه: نقطة ملوّنة تدل على إجراء مطلوب أو حالة حرجة */
  alert?: "action" | "danger";
  panel: ReactNode;
};

/**
 * تبويبات عامة بنمط WAI-ARIA: الأسهم والـ Home/End للتنقل، والتبويب الحالي يُحفظ في عنوان الصفحة (#id)
 * ليبقى عند التحديث ويمكن الربط إليه. كل اللوحات تُرسم من الخادم؛ غير النشطة مخفية بـ hidden.
 * روابط داخلية بالشكل href="#id" تنقل إلى التبويب المطابق.
 */
export default function Tabs({ tabs, initial, label, sticky = true }: { tabs: TabDef[]; initial?: string; label: string; sticky?: boolean }) {
  const ids = tabs.map((t) => t.id);
  const first = initial && ids.includes(initial) ? initial : ids[0];
  const [active, setActive] = useState(first);
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const listRef = useRef<HTMLDivElement>(null);

  // مزامنة مع عنوان الصفحة: عند التحميل وعند النقر على رابط #id
  useEffect(() => {
    const sync = () => {
      const h = decodeURIComponent(location.hash.slice(1));
      if (h && ids.includes(h)) setActive(h);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids.join("|")]);

  const select = (id: string, focus = false) => {
    setActive(id);
    if (location.hash.slice(1) !== id) history.replaceState(null, "", `#${id}`);
    if (focus) refs.current[id]?.focus();
    // إبقاء التبويب المختار ظاهراً في شريط التمرير الأفقي على الجوال
    refs.current[id]?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const i = ids.indexOf(active);
    const rtl = getComputedStyle(listRef.current ?? document.documentElement).direction === "rtl";
    const next = { ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1 } as Record<string, number>;
    let to: number | null = null;
    if (e.key in next) to = (i + next[e.key] + ids.length) % ids.length;
    else if (e.key === "Home") to = 0;
    else if (e.key === "End") to = ids.length - 1;
    if (to === null) return;
    e.preventDefault();
    select(ids[to], true);
  };

  return (
    <div data-tabs>
      <div
        className={`${sticky ? "sticky top-16 z-20 xl:top-[72px]" : ""} -mx-1 border-b border-line bg-white/95 px-1 backdrop-blur supports-[backdrop-filter]:bg-white/85`}
      >
        <div ref={listRef} role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto [scrollbar-width:none] max-md:[mask-image:linear-gradient(to_right,transparent,black_16px,black_calc(100%-16px),transparent)] [&::-webkit-scrollbar]:hidden">
          {tabs.map((t) => {
            const on = t.id === active;
            return (
              <button
                key={t.id}
                ref={(el) => {
                  refs.current[t.id] = el;
                }}
                type="button"
                role="tab"
                id={`tab-${t.id}`}
                aria-controls={`panel-${t.id}`}
                aria-selected={on}
                tabIndex={on ? 0 : -1}
                onClick={() => select(t.id)}
                onKeyDown={onKey}
                data-tab={t.id}
                className={`relative flex min-h-12 shrink-0 items-center gap-2 whitespace-nowrap px-3.5 text-sm font-semibold transition-colors after:absolute after:inset-x-2 after:bottom-0 after:h-[3px] after:rounded-t-full ${
                  on ? "text-ies-ink after:bg-ies-gold" : "text-muted after:bg-transparent hover:text-ies-ink"
                }`}
              >
                {t.alert && <span aria-hidden className={`size-2 rounded-full ${t.alert === "danger" ? "bg-danger" : "bg-ies-gold600"}`} />}
                {t.label}
                {t.count !== undefined && (
                  <span className={`min-w-6 rounded-full px-1.5 text-center text-[11px] leading-5 ${on ? "bg-ies-ink text-white" : "bg-ies-ivory text-muted ring-1 ring-line"}`}>{t.count}</span>
                )}
                {t.alert && <span className="sr-only">{t.alert === "danger" ? " (تنبيه)" : " (إجراء مطلوب)"}</span>}
              </button>
            );
          })}
        </div>
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={t.id !== active} tabIndex={0} className="pt-6 focus:outline-none" data-panel={t.id}>
          {t.panel}
        </div>
      ))}
    </div>
  );
}
