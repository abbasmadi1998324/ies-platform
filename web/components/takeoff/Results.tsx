import { AlertTriangle, ChevronDown } from "lucide-react";
import { basisLabels, basisShort, type Basis, type DerivedValue, type GroupKey, type GroupResult, type MaterialSummary, type SpaceBreakdown, type TakeoffResult } from "@/lib/takeoff/types";

/** عرض نتائج الحصر — مكوّن بدون حالة يعمل في الخادم (صفحة التقرير) وفي المتصفح (الحاسبة) */

export const fmtQ = (n: number | null) => (n === null ? "—" : n.toLocaleString("en-US", { maximumFractionDigits: 2 }));

/** ألوان وظيفية: أزرق للمدخلات والأبعاد الفعلية، أخضر للمحسوب، برتقالي للتقديري */
const tones: Record<Basis, string> = {
  measured: "border-info/40 bg-info-soft text-info",
  derived: "border-ok/40 bg-ok-soft text-ok",
  estimated: "border-warn/40 bg-warn-soft text-warn",
  unavailable: "border-dashed border-gray/60 bg-white text-muted",
};

/** مجموعات الخدمات (كهرباء وصحيات) بالبنفسجي */
export const isServiceGroup = (g: GroupKey) => g === "electrical" || g === "plumbing";

export function BasisBadge({ basis, long = false }: { basis: Basis; long?: boolean }) {
  return (
    <span title={basisLabels[basis]} className={`inline-flex items-center whitespace-nowrap border px-2 py-0.5 text-xs font-medium ${tones[basis]} rounded-full`}>
      {long ? basisLabels[basis] : basisShort[basis]}
    </span>
  );
}

export function BasisLegend({ counts }: { counts?: Record<Basis, number> }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted" aria-label="تصنيف مصدر النتائج">
      {(Object.keys(basisLabels) as Basis[]).map((b) => (
        <li key={b} className="flex items-center gap-2">
          <BasisBadge basis={b} />
          <span>
            {basisLabels[b]}
            {counts && <span className="ms-1 font-semibold text-charcoal tabular-nums">({counts[b]})</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function DerivedTable({ rows }: { rows: DerivedValue[] }) {
  return (
    <dl className="grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
      {rows.map((r) => (
        <div key={r.key} className="flex items-start justify-between gap-3 bg-white px-4 py-3">
          <dt className="text-xs leading-6 text-muted">{r.label}</dt>
          <dd className="flex flex-col items-end gap-1 text-end">
            <span className="text-sm font-bold text-charcoal tabular-nums" dir="ltr">
              {fmtQ(r.value)} <span className="text-xs font-normal text-muted">{r.unit}</span>
            </span>
            <BasisBadge basis={r.basis} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function MaterialsTable({ rows }: { rows: MaterialSummary[] }) {
  if (!rows.length) return <p className="text-sm text-muted">لا توجد مواد محسوبة.</p>;
  return (
    <div tabIndex={0} role="region" aria-label="جدول المواد المحسوبة" className="overflow-x-auto border border-line">
      <table className="w-full min-w-[480px] text-sm">
        <thead className="bg-ok-soft text-xs text-ok">
          <tr>
            <th className="px-3 py-2.5 text-start font-semibold">المادة</th>
            <th className="px-3 py-2.5 text-start font-semibold">الكمية مع الهدر</th>
            <th className="px-3 py-2.5 text-start font-semibold">الوحدة</th>
            <th className="px-3 py-2.5 text-start font-semibold">المصدر</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((m) => (
            <tr key={`${m.key}-${m.unit}`}>
              <td className="px-3 py-2 text-charcoal">{m.name}</td>
              <td className="px-3 py-2 font-semibold tabular-nums" dir="ltr">
                {fmtQ(m.qty)}
              </td>
              <td className="px-3 py-2 text-muted">{m.unit}</td>
              <td className="px-3 py-2">
                <BasisBadge basis={m.basis} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function GroupsView({ groups, rateNames, open = false }: { groups: GroupResult[]; rateNames?: Record<string, string>; open?: boolean }) {
  return (
    <div className="space-y-6">
      {groups.map((g) => (
        <section key={g.key} aria-labelledby={`grp-${g.key}`}>
          <h3 id={`grp-${g.key}`} className="mb-2 flex items-center gap-2 text-sm font-semibold text-charcoal">
            <span aria-hidden className={`h-4 w-1 ${isServiceGroup(g.key) ? "bg-svc" : "bg-ies-gold"}`} />
            {g.title}
            {isServiceGroup(g.key) && <span className="border border-svc/30 bg-svc-soft px-2 py-0.5 text-xs font-medium text-svc rounded-full">مستنتجة من الفضاءات — ليست تفاصيل تنفيذية</span>}
          </h3>
          <ul className={`divide-y divide-line border bg-white ${isServiceGroup(g.key) ? "border-svc/25" : "border-line"}`}>
            {g.items.map((it) => (
              <li key={it.id}>
                <details className="group" open={open}>
                  <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-sand/60 [&::-webkit-details-marker]:hidden">
                    <ChevronDown aria-hidden className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
                    <span className="min-w-0 flex-1 text-sm leading-6 text-charcoal">{it.title}</span>
                    <span className="shrink-0 text-sm font-bold tabular-nums text-charcoal" dir="ltr">
                      {it.qty === null ? <AlertTriangle aria-label="غير محسوبة" className="size-4 text-muted" /> : fmtQ(it.qty)}
                    </span>
                    <span className="w-10 shrink-0 text-xs text-muted">{it.unit}</span>
                    <BasisBadge basis={it.basis} />
                  </summary>
                  <div className="space-y-3 border-t border-line bg-sand/30 px-4 py-3 text-xs leading-6 text-muted">
                    {it.missing && it.qty === null && (
                      <p className="text-charcoal">
                        <span className="font-semibold">المعلومة الناقصة: </span>
                        {it.missing}
                      </p>
                    )}
                    {it.method && (
                      <p>
                        <span className="font-semibold text-charcoal">طريقة الحساب: </span>
                        {it.method}
                      </p>
                    )}
                    {it.assumptions.length > 0 && (
                      <ul className="list-inside list-disc border-s-2 border-warn/50 bg-warn-soft px-3 py-2 text-warn">
                        {it.assumptions.map((a) => (
                          <li key={a}>{a}</li>
                        ))}
                      </ul>
                    )}
                    {it.materials.length > 0 && (
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="text-charcoal">
                            <th className="py-1 text-start font-semibold">المادة</th>
                            <th className="py-1 text-start font-semibold">صافي</th>
                            <th className="py-1 text-start font-semibold">الهدر</th>
                            <th className="py-1 text-start font-semibold">مع الهدر</th>
                            <th className="py-1 text-start font-semibold">الوحدة</th>
                          </tr>
                        </thead>
                        <tbody>
                          {it.materials.map((m) => (
                            <tr key={m.key + m.name} className="border-t border-line">
                              <td className="py-1 text-charcoal">{m.name}</td>
                              <td className="py-1 tabular-nums" dir="ltr">
                                {fmtQ(m.net)}
                              </td>
                              <td className="py-1 tabular-nums">{m.wastePct}%</td>
                              <td className="py-1 font-semibold tabular-nums text-charcoal" dir="ltr">
                                {fmtQ(m.qty)}
                              </td>
                              <td className="py-1">{m.unit}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                    {rateNames && it.rates.length > 0 && <p>المعدلات المستخدمة: {[...new Set(it.rates)].map((k) => rateNames[k] ?? k).join("، ")}</p>}
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function NotesLists({ result }: { result: Pick<TakeoffResult, "missing" | "assumptions" | "notes"> }) {
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <ListBox tone="info" title="المعلومات الناقصة" hint="إدخالها أو إرفاق مخططها يرفع دقة النتائج." items={result.missing} empty="لا توجد معلومات ناقصة مؤثرة." />
      <ListBox tone="warn" title="الافتراضات" items={result.assumptions} empty="—" />
      <ListBox title="ملاحظات هندسية" items={result.notes} empty="—" />
    </div>
  );
}

const boxTone = { info: "border-info/25 bg-info-soft", warn: "border-warn/25 bg-warn-soft", none: "border-line bg-white" };
const dotTone = { info: "bg-info", warn: "bg-warn", none: "bg-beige" };

function ListBox({ title, hint, items, empty, tone = "none" }: { title: string; hint?: string; items: string[]; empty: string; tone?: keyof typeof boxTone }) {
  return (
    <section className={`border p-4 ${boxTone[tone]} rounded-lg`}>
      <h3 className={`text-sm font-semibold ${tone === "info" ? "text-info" : tone === "warn" ? "text-warn" : "text-charcoal"}`}>{title}</h3>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
      {items.length ? (
        <ul className="mt-3 space-y-2 text-xs leading-6 text-charcoal">
          {items.map((x) => (
            <li key={x} className="flex gap-2">
              <span aria-hidden className={`mt-2 size-1.5 shrink-0 ${dotTone[tone]}`} />
              {x}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-xs text-muted">{empty}</p>
      )}
    </section>
  );
}

/** ما استنتجته المنصة لكل فضاء من المخطط (كهرباء وصحيات) — بالبنفسجي */
export function SpacesBreakdown({ rows }: { rows: SpaceBreakdown[] }) {
  if (!rows.length) return null;
  const cols: [keyof SpaceBreakdown, string][] = [
    ["lighting", "إنارة"],
    ["switches", "مفاتيح"],
    ["sockets", "برايز"],
    ["power", "صاروخية"],
    ["ac", "تكييف"],
    ["tv", "تلفزيون"],
    ["data", "إنترنت"],
    ["cameras", "كاميرات"],
    ["wc", "مرحاض"],
    ["basin", "مغسلة"],
    ["shower", "شاور"],
    ["sink", "مغسلة مطبخ"],
    ["floorDrain", "مصرف"],
  ];
  const used = cols.filter(([k]) => rows.some((r) => Number(r[k]) > 0));
  return (
    <div tabIndex={0} role="region" aria-label="جدول نقاط الكهرباء والصحيات لكل فضاء" className="overflow-x-auto border border-svc/25">
      <table className="w-full min-w-[720px] text-xs">
        <thead className="bg-svc-soft text-svc">
          <tr>
            <th className="px-3 py-2 text-start font-semibold">الفضاء</th>
            <th className="px-2 py-2 text-start font-semibold">م²</th>
            {used.map(([k, l]) => (
              <th key={k} className="px-2 py-2 text-start font-semibold">
                {l}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-svc/10 bg-white">
          {rows.map((r) => (
            <tr key={r.id} className="align-top">
              <td className="px-3 py-2">
                <span className="font-semibold text-charcoal">
                  {r.name}
                  {r.count > 1 && <span className="text-muted"> ×{r.count}</span>}
                </span>
                <span className="block text-xs text-muted">
                  {r.type} · {r.floor}
                  {r.fixture && ` · ${r.fixture}`}
                </span>
                {r.appliances.length > 0 && <span className="block text-xs text-svc">أجهزة مفترضة: {r.appliances.join("، ")}</span>}
              </td>
              <td className="px-2 py-2 tabular-nums" dir="ltr">
                {fmtQ(r.area)}
              </td>
              {used.map(([k]) => (
                <td key={k} className={`px-2 py-2 tabular-nums ${Number(r[k]) ? "font-semibold text-charcoal" : "text-muted/60"}`}>
                  {Number(r[k]) || "—"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border-t border-svc/15 bg-svc-soft/60 px-3 py-2 text-xs leading-5 text-svc">
        الأعداد لفضاء واحد (تُضرب بعدد الفضاءات المتطابقة). مستنتجة من وظيفة الفضاء وأبعاده ومكتبة البيانات الهندسية، ولا تغني عن مخطط كهربائي وصحي معتمد.
      </p>
    </div>
  );
}
