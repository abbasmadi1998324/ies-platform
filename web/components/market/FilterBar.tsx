import { Search } from "lucide-react";

type Opt = { value: string; label: string };
export type FilterSelect = { name: string; label: string; options: Opt[]; value?: string };

/** شريط تصفية يعمل بنموذج GET عادي (بدون JavaScript) — الروابط قابلة للمشاركة والفهرسة */
type Check = { name: string; label: string; checked: boolean };

/**
 * selects: حتى 4 قوائم في الصف الأول مع البحث. checkbox (السابق) وchecks: خانات في الصف الثاني.
 * hidden: معاملات تُحفظ مع النموذج (مثل نوع مقدم الخدمة). resetHref: رابط مسح التصفية حين تكون فعّالة.
 */
export default function FilterBar({
  action,
  q,
  qPlaceholder,
  selects,
  checkbox,
  checks = [],
  hidden = {},
  resetHref,
}: {
  action: string;
  q?: string;
  qPlaceholder: string;
  selects: FilterSelect[];
  checkbox?: Check;
  checks?: Check[];
  hidden?: Record<string, string | undefined>;
  resetHref?: string;
}) {
  const boxes = [...(checkbox ? [checkbox] : []), ...checks];
  return (
    <form action={action} method="get" role="search" className="ies-card p-4">
      {Object.entries(hidden).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))]">
        <label className="relative block sm:col-span-2 lg:col-span-1">
          <span className="sr-only">بحث</span>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted" />
          <input name="q" defaultValue={q} placeholder={qPlaceholder} className="min-h-11 w-full border border-line py-2.5 pr-9 pl-3 text-sm focus:border-heading focus:ring-2 focus:ring-heading focus:outline-none" />
        </label>
        {selects.map((s) => (
          <label key={s.name} className="block">
            <span className="sr-only">{s.label}</span>
            <select name={s.name} defaultValue={s.value ?? ""} className="min-h-11 w-full border border-line bg-white px-3 py-2.5 text-sm focus:border-heading focus:ring-2 focus:ring-heading focus:outline-none">
              <option value="">{s.label}: الكل</option>
              {s.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-3">
        {boxes.map((c) => (
          <label key={c.name} className="flex min-h-10 items-center gap-2 text-sm text-charcoal">
            <input type="checkbox" name={c.name} value="1" defaultChecked={c.checked} className="size-4 accent-gold" />
            {c.label}
          </label>
        ))}
        <div className="ms-auto flex items-center gap-3">
          {resetHref && (
            <a href={resetHref} className="text-sm text-muted underline underline-offset-4 hover:text-charcoal">
              مسح التصفية
            </a>
          )}
          <button type="submit" className="min-h-11 rounded-sm bg-primary px-6 text-sm font-semibold text-white hover:bg-primary-strong hover:text-white">
            تصفية
          </button>
        </div>
      </div>
    </form>
  );
}
