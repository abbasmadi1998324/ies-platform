import { Search } from "lucide-react";

type Opt = { value: string; label: string };
export type FilterSelect = { name: string; label: string; options: Opt[]; value?: string };

/** شريط تصفية يعمل بنموذج GET عادي (بدون JavaScript) — الروابط قابلة للمشاركة والفهرسة */
export default function FilterBar({ action, q, qPlaceholder, selects, checkbox }: { action: string; q?: string; qPlaceholder: string; selects: FilterSelect[]; checkbox?: { name: string; label: string; checked: boolean } }) {
  return (
    <form action={action} method="get" role="search" className="grid gap-3 border border-charcoal/10 bg-white p-4 md:grid-cols-[2fr_repeat(3,1fr)_auto]">
      <label className="relative block">
        <span className="sr-only">بحث</span>
        <Search aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted" />
        <input name="q" defaultValue={q} placeholder={qPlaceholder} className="w-full border border-charcoal/15 py-2.5 pr-9 pl-3 text-sm focus:border-gold focus:outline-none" />
      </label>
      {selects.map((s) => (
        <label key={s.name} className="block">
          <span className="sr-only">{s.label}</span>
          <select name={s.name} defaultValue={s.value ?? ""} className="w-full border border-charcoal/15 bg-white px-3 py-2.5 text-sm focus:border-gold focus:outline-none">
            <option value="">{s.label}: الكل</option>
            {s.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      ))}
      <div className="flex items-center gap-3">
        {checkbox && (
          <label className="flex items-center gap-1.5 text-sm text-charcoal">
            <input type="checkbox" name={checkbox.name} value="1" defaultChecked={checkbox.checked} className="accent-gold" />
            {checkbox.label}
          </label>
        )}
        <button type="submit" className="bg-charcoal px-5 py-2.5 text-sm font-semibold text-white hover:bg-gold hover:text-charcoal">
          تصفية
        </button>
      </div>
    </form>
  );
}
