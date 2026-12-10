"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { ArrowLeft, Search, X } from "lucide-react";
import { CategoryIcon, MODE_LABELS } from "@/components/market/bits";

export type FinderCategory = {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon: string;
  services: { id: string; slug: string; name: string; description: string; deliveryModes: string[] }[];
};

/** تطبيع بسيط للعربية في البحث: الهمزات والتاء المربوطة والألف المقصورة والتشكيل */
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي");

/** فهرس الخدمات مع بحث وتصفية فوريين في المتصفح على بيانات الكتالوج نفسها */
export default function ServiceFinder({ categories }: { categories: FinderCategory[] }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const [mode, setMode] = useState<string | null>(null);
  const dq = useDeferredValue(q);
  const total = categories.reduce((n, c) => n + c.services.length, 0);

  const results = useMemo(() => {
    const t = norm(dq.trim());
    if (!t && !mode && !cat) return null;
    return categories
      .filter((c) => !cat || c.slug === cat)
      .flatMap((c) =>
        c.services
          .filter((s) => (!mode || s.deliveryModes.includes(mode)) && (!t || norm(`${s.name} ${s.description} ${c.name}`).includes(t)))
          .map((s) => ({ ...s, cat: c })),
      );
  }, [categories, dq, cat, mode]);

  const chip = (active: boolean) =>
    `inline-flex min-h-9 items-center gap-1.5 rounded-sm border px-3 text-sm transition-colors ${active ? "border-charcoal bg-charcoal text-white" : "border-charcoal/15 bg-white text-charcoal hover:border-charcoal"}`;

  return (
    <div>
      <div className="sticky top-16 z-20 -mx-6 border-b border-line bg-white/95 px-6 py-4 backdrop-blur xl:top-[72px]">
        <div className="relative">
          <label htmlFor="svc-q" className="sr-only">
            ابحث في الخدمات
          </label>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2 text-muted" />
          <input
            id="svc-q"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={`ابحث في ${total} خدمة… مثال: مخطط، إشراف، كهرباء`}
            className="min-h-12 w-full rounded-sm border border-charcoal/15 bg-white py-3 pr-12 pl-12 text-base focus:border-gold focus:outline-none"
          />
          {q && (
            <button type="button" onClick={() => setQ("")} className="absolute top-1/2 left-2 flex size-9 -translate-y-1/2 items-center justify-center text-muted hover:text-charcoal" aria-label="مسح البحث">
              <X aria-hidden className="size-4" />
            </button>
          )}
        </div>
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="تصفية حسب القسم وطريقة التنفيذ">
          <button type="button" aria-pressed={!cat} onClick={() => setCat(null)} className={chip(!cat)}>
            كل الأقسام
          </button>
          {categories.map((c) => (
            <button key={c.id} type="button" aria-pressed={cat === c.slug} onClick={() => setCat(cat === c.slug ? null : c.slug)} className={`${chip(cat === c.slug)} shrink-0`}>
              {c.name}
            </button>
          ))}
          <span aria-hidden className="mx-1 w-px shrink-0 bg-line" />
          {Object.entries(MODE_LABELS).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(mode === k ? null : k)} className={`${chip(mode === k)} shrink-0`}>
              {l}
            </button>
          ))}
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {results ? `${results.length} نتيجة` : ""}
      </p>

      {results ? (
        results.length ? (
          <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {results.map((s) => (
              <li key={s.id}>
                <Link href={`/services/${s.cat.slug}/${s.slug}`} className="group flex h-full flex-col border border-line bg-white p-5 transition-colors hover:border-gold">
                  <span className="flex items-center gap-2 text-xs text-muted">
                    <CategoryIcon name={s.cat.icon} className="size-3.5" />
                    {s.cat.name}
                  </span>
                  <span className="mt-2 font-semibold leading-7 text-charcoal group-hover:text-gold-ink">{s.name}</span>
                  {s.description && <span className="mt-1 line-clamp-2 text-sm leading-6 text-muted">{s.description}</span>}
                  <span className="mt-auto flex flex-wrap gap-1.5 pt-3">
                    {s.deliveryModes.map((m) => (
                      <span key={m} className="border border-charcoal/15 px-2 py-0.5 text-xs text-muted">
                        {MODE_LABELS[m] ?? m}
                      </span>
                    ))}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-8 border border-dashed border-charcoal/20 bg-surface-2 px-6 py-12 text-center">
            <p className="font-semibold text-charcoal">لا توجد خدمة مطابقة</p>
            <p className="mt-2 text-sm text-muted">جرّب كلمة أخرى أو أزل التصفية.</p>
            <button
              type="button"
              onClick={() => {
                setQ("");
                setCat(null);
                setMode(null);
              }}
              className="mt-5 inline-flex min-h-11 items-center rounded-sm border border-charcoal px-5 text-sm font-semibold text-charcoal hover:bg-charcoal hover:text-white"
            >
              عرض كل الخدمات
            </button>
          </div>
        )
      ) : (
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {categories.map((c) => (
            <section key={c.id} className="flex flex-col border border-line bg-white" aria-labelledby={`cat-${c.slug}`}>
              <Link href={`/services/${c.slug}`} className="group flex items-start gap-4 border-b border-line p-6 transition-colors hover:bg-sand/50">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-sm bg-charcoal text-gold">
                  <CategoryIcon name={c.icon} />
                </span>
                <span>
                  <span id={`cat-${c.slug}`} className="block text-lg font-bold text-charcoal group-hover:text-gold-ink">
                    {c.name}
                  </span>
                  <span className="mt-1 block text-sm leading-7 text-muted">{c.description}</span>
                </span>
              </Link>
              <ul className="grid gap-x-4 p-6 text-sm sm:grid-cols-2">
                {c.services.slice(0, 8).map((s) => (
                  <li key={s.id}>
                    <Link href={`/services/${c.slug}/${s.slug}`} className="block py-1.5 text-charcoal hover:text-gold-ink">
                      {s.name}
                    </Link>
                  </li>
                ))}
              </ul>
              <Link href={`/services/${c.slug}`} className="group mt-auto flex items-center justify-between border-t border-line px-6 py-3.5 text-sm font-semibold text-charcoal hover:text-gold-ink">
                {c.services.length > 8 ? `كل خدمات القسم (${c.services.length})` : "تفاصيل القسم"}
                <ArrowLeft aria-hidden className="size-4 transition-transform group-hover:-translate-x-1 ltr:rotate-180" />
              </Link>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
