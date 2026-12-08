import Link from "next/link";
import type { ReactNode } from "react";
import { fmtIqd } from "@/lib/format";

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border border-charcoal/10 bg-white p-6">
      <h2 className="text-base font-bold text-charcoal">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function Facts({ items }: { items: [string, ReactNode][] }) {
  const shown = items.filter(([, v]) => v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && !v.length));
  if (!shown.length) return null;
  return (
    <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      {shown.map(([k, v]) => (
        <div key={k}>
          <dt className="text-xs text-muted">{k}</dt>
          <dd className="mt-0.5 text-charcoal">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ServiceList({ services }: { services: { slug: string; name: string; category: string; priceFrom?: number | null }[] }) {
  if (!services.length) return <p className="text-sm text-muted">لم تُضف خدمات بعد.</p>;
  return (
    <ul className="divide-y divide-charcoal/10">
      {services.map((s) => (
        <li key={s.slug} className="flex items-center justify-between gap-4 py-3 text-sm">
          <Link href={`/services/${s.category}/${s.slug}`} className="text-charcoal hover:text-gold">
            {s.name}
          </Link>
          {s.priceFrom ? <span className="shrink-0 text-xs text-muted">يبدأ من {fmtIqd(s.priceFrom)} (تقديري)</span> : null}
        </li>
      ))}
    </ul>
  );
}

/** الطلب لا يُوجَّه لمقدم خدمة بعينه: يُنشر لكل المطابقين (ومنهم صاحب الملف) ويختار العميل من العروض */
export function ContactBox({ accepting }: { accepting: boolean }) {
  return (
    <aside className="border border-charcoal/10 bg-white p-6">
      <p className="font-bold text-charcoal">طلب خدمة من هذا الملف</p>
      <p className="mt-3 text-sm leading-7 text-muted">
        {accepting ? "اختر الخدمة وصف طلبك؛ يصل الطلب إلى كل مقدمي الخدمة المطابقين للخدمة والموقع ومنهم صاحب هذا الملف، فتقارن العروض وتختار. التواصل يتم داخل المنصة لحماية الطرفين." : "صاحب الملف أوقف استقبال الطلبات مؤقتاً."}
      </p>
      <Link href="/services" className="mt-4 flex justify-center border border-charcoal px-4 py-2.5 text-sm font-semibold text-charcoal hover:bg-charcoal hover:text-white">
        اختر الخدمة وابدأ الطلب
      </Link>
    </aside>
  );
}
