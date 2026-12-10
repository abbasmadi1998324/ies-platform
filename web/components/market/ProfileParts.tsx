import Link from "next/link";
import type { ReactNode } from "react";
import { ImageIcon, MapPin } from "lucide-react";
import { fmtIqd } from "@/lib/format";
import { VerifiedBadge } from "@/components/market/bits";

export function Section({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="scroll-mt-28 border border-line bg-white p-6 md:p-7">
      <h2 className="flex items-center gap-3 text-lg font-bold text-charcoal">
        <span aria-hidden className="h-4 w-1 bg-gold" />
        {title}
      </h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

/** صورة عامة (صورة شخصية، شعار شركة، صورة عمل). الواجهة جاهزة لها؛ لا يوجد مصدر بيانات لها بعد */
export type ProfileImage = { src: string; alt: string };

/** قسم في ملف مقدم الخدمة: hidden يخفيه من شريط الأقسام حين لا توجد له بيانات */
export type ProfileSectionLink = { id: string; label: string; hidden?: boolean };

/** ترويسة الملف المهني (مهندس أو شركة) بأسلوب صفحات Portfolio — بيانات عامة فقط.
 *  image اختيارية (صورة المهندس أو شعار الشركة)؛ بدونها تظهر الأحرف الأولى كما الآن */
export function ProfileHero({
  crumbs,
  name,
  initials,
  subtitle,
  verified,
  place,
  chips,
  stats,
  sections,
  image,
  imageShape = "square",
}: {
  crumbs: { label: string; href?: string }[];
  name: string;
  initials: string;
  subtitle: string;
  verified: boolean;
  place?: string | null;
  chips?: ReactNode;
  stats: [string, ReactNode][];
  sections: ProfileSectionLink[];
  image?: ProfileImage | null;
  /** square للشعارات، portrait لصورة المهندس */
  imageShape?: "square" | "portrait";
}) {
  return (
    <section className="blueprint-grid-dark bg-charcoal text-white">
      <div className="mx-auto max-w-7xl px-6 pt-8">
        <nav aria-label="مسار التنقل" className="flex flex-wrap items-center gap-1.5 text-sm text-white/60">
          {crumbs.map((c, i) => (
            <span key={i} className="flex items-center gap-1.5">
              {i > 0 && <span aria-hidden>/</span>}
              {c.href ? (
                <Link href={c.href} className="hover:text-white">
                  {c.label}
                </Link>
              ) : (
                <span aria-current="page" className="text-white">
                  {c.label}
                </span>
              )}
            </span>
          ))}
        </nav>
        <div className="mt-8 flex flex-col gap-6 sm:flex-row sm:items-center">
          {image ? (
            <span className={`relative block shrink-0 border border-gold/50 bg-white ${imageShape === "portrait" ? "h-28 w-24" : "size-24"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- مصدر الصور غير محدد بعد (تخزين محلي أو خارجي) */}
              <img src={image.src} alt={image.alt} className={`size-full ${imageShape === "portrait" ? "object-cover" : "object-contain p-2"}`} />
              <span aria-hidden className="absolute -bottom-1.5 -end-1.5 size-3.5 bg-gold" />
            </span>
          ) : (
            <span aria-hidden className="relative flex size-24 shrink-0 items-center justify-center border border-gold/50 bg-white/[0.04] text-3xl font-bold text-gold">
              {initials}
              <span className="absolute -bottom-1.5 -end-1.5 size-3.5 bg-gold" />
            </span>
          )}
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-3 text-3xl font-bold leading-snug md:text-4xl">
              {name} <VerifiedBadge verified={verified} />
            </h1>
            <p className="mt-1 text-base text-white/75 md:text-lg">{subtitle}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-white/70">
              {place && (
                <span className="flex items-center gap-1">
                  <MapPin aria-hidden className="size-4" /> {place}
                </span>
              )}
              {chips}
            </div>
          </div>
        </div>
        <dl className="mt-10 grid grid-cols-2 gap-px border border-white/10 bg-white/10 md:grid-cols-4">
          {stats.map(([k, v]) => (
            <div key={k} className="bg-charcoal px-5 py-4">
              <dt className="text-xs text-white/60">{k}</dt>
              <dd className="mt-1 text-lg font-bold text-white">{v}</dd>
            </div>
          ))}
        </dl>
        <nav aria-label="أقسام الملف" className="mt-2 flex gap-1 overflow-x-auto">
          {sections.filter((s) => !s.hidden).map((s) => (
            <a key={s.id} href={`#${s.id}`} className="shrink-0 border-b-2 border-transparent px-3 py-3 text-sm text-white/70 transition-colors hover:border-gold hover:text-white">
              {s.label}
            </a>
          ))}
        </nav>
      </div>
    </section>
  );
}

/** عنصر في معرض الأعمال السابقة. البنية جاهزة للعرض فقط؛ لا يوجد جدول أو مصدر بيانات له بعد */
export type PortfolioItem = {
  id: string;
  title: string;
  summary?: string | null;
  category?: string | null;
  place?: string | null;
  year?: number | null;
  image?: ProfileImage | null;
  href?: string | null;
};

/**
 * معرض الأعمال والمشاريع السابقة (للمهندس أو الشركة).
 * لا يرسم شيئاً حين تكون القائمة فارغة، فلا يظهر قسم فارغ أو محتوى وهمي.
 * الاستخدام لاحقاً: <ProfilePortfolio id="portfolio" items={...} /> مع إضافة { id: "portfolio", label: "الأعمال السابقة" } لأقسام الترويسة.
 */
export function ProfilePortfolio({ items, id = "portfolio", title = "الأعمال والمشاريع السابقة" }: { items: PortfolioItem[]; id?: string; title?: string }) {
  if (!items.length) return null;
  return (
    <Section title={title} id={id}>
      <ul className="grid gap-4 sm:grid-cols-2">
        {items.map((it) => {
          const body = (
            <>
              <div className="flex aspect-[16/10] items-center justify-center overflow-hidden border-b border-line bg-surface-2">
                {it.image ? (
                  // eslint-disable-next-line @next/next/no-img-element -- مصدر الصور غير محدد بعد
                  <img src={it.image.src} alt={it.image.alt} loading="lazy" className="size-full object-cover" />
                ) : (
                  <ImageIcon aria-hidden className="size-8 text-charcoal/25" />
                )}
              </div>
              <div className="p-4">
                <p className="font-semibold text-charcoal">{it.title}</p>
                {(it.category || it.place || it.year) && (
                  <p className="mt-1 text-xs text-muted">{[it.category, it.place, it.year].filter(Boolean).join(" · ")}</p>
                )}
                {it.summary && <p className="mt-2 line-clamp-3 text-sm leading-7 text-muted">{it.summary}</p>}
              </div>
            </>
          );
          return (
            <li key={it.id} className="border border-line bg-white">
              {it.href ? (
                <Link href={it.href} className="block transition-colors hover:bg-surface-2">
                  {body}
                </Link>
              ) : (
                body
              )}
            </li>
          );
        })}
      </ul>
    </Section>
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
          <Link href={`/services/${s.category}/${s.slug}`} className="text-charcoal hover:text-gold-ink">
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
    <aside className="border border-line bg-white p-6">
      <p className="flex items-center justify-between gap-3 font-bold text-charcoal">
        طلب خدمة من هذا الملف
        <span className={`shrink-0 whitespace-nowrap border px-2 py-0.5 text-xs font-medium ${accepting ? "border-ok/25 bg-ok-soft text-ok" : "border-charcoal/15 text-muted"}`}>{accepting ? "يستقبل الطلبات" : "متوقف مؤقتاً"}</span>
      </p>
      <p className="mt-3 text-sm leading-7 text-muted">
        {accepting ? "اختر الخدمة وصف طلبك؛ يصل الطلب إلى كل مقدمي الخدمة المطابقين للخدمة والموقع ومنهم صاحب هذا الملف، فتقارن العروض وتختار. التواصل يتم داخل المنصة لحماية الطرفين." : "صاحب الملف أوقف استقبال الطلبات مؤقتاً."}
      </p>
      <Link href="/services" className="mt-5 flex min-h-11 items-center justify-center rounded-sm bg-gold px-4 text-sm font-semibold text-charcoal transition-colors hover:bg-charcoal hover:text-white">
        اختر الخدمة وابدأ الطلب
      </Link>
    </aside>
  );
}
