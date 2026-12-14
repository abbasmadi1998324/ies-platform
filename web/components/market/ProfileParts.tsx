import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, BadgeCheck, ChevronLeft, ExternalLink, ImageIcon, MapPin, ShieldCheck } from "lucide-react";
import { fmtDate, fmtIqd } from "@/lib/format";
import { VerifiedBadge } from "@/components/market/bits";

export function Section({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="scroll-mt-28 ies-card p-6 md:p-7">
      <h2 className="flex items-center gap-3 text-lg font-semibold text-primary">
        <span aria-hidden className="h-5 w-1 rounded-full bg-olive" />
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
  actions,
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
  /** أزرار الترويسة (طلب خدمة، الروابط المهنية...) */
  actions?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden border-b border-line bg-gradient-to-b from-sand to-ivory">
      <div aria-hidden className="blueprint-grid pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
      <div className="relative mx-auto max-w-7xl px-5 pt-7 sm:px-6">
        <nav aria-label="مسار التنقل" className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-muted">
          {crumbs.map((c, i) => (
            <span key={i} className="flex items-center gap-1.5">
              {i > 0 && <ChevronLeft aria-hidden className="size-3.5 ltr:rotate-180" />}
              {c.href ? (
                <Link href={c.href} className="transition-colors hover:text-gold-ink">
                  {c.label}
                </Link>
              ) : (
                <span aria-current="page" className="text-charcoal">
                  {c.label}
                </span>
              )}
            </span>
          ))}
        </nav>

        <div className="mt-6 rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-7">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
            {image ? (
              <span className={`relative block shrink-0 overflow-hidden rounded-2xl border border-line bg-white ${imageShape === "portrait" ? "h-28 w-24" : "size-24"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- مصدر الصور غير محدد بعد (تخزين محلي أو خارجي) */}
                <img src={image.src} alt={image.alt} className={`size-full ${imageShape === "portrait" ? "object-cover" : "object-contain p-2"}`} />
              </span>
            ) : (
              <span aria-hidden className="flex size-20 shrink-0 items-center justify-center rounded-2xl bg-primary text-2xl font-bold text-khaki sm:size-24 sm:text-3xl">
                {initials}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold leading-snug text-primary md:text-[34px]">
                {name} <VerifiedBadge verified={verified} />
              </h1>
              <p className="mt-1 text-base text-muted">{subtitle}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted">
                {place && (
                  <span className="flex items-center gap-1">
                    <MapPin aria-hidden className="size-4 text-gold-ink" /> {place}
                  </span>
                )}
                {chips}
              </div>
            </div>
            {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
          </div>
          <dl className="mt-7 grid grid-cols-2 gap-3 md:grid-cols-4">
            {stats.map(([k, v]) => (
              <div key={k} className="rounded-lg bg-surface-2 px-4 py-3.5 ring-1 ring-line">
                <dt className="text-xs text-muted">{k}</dt>
                <dd className="mt-1 text-lg font-bold text-charcoal">{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <nav aria-label="أقسام الملف" className="mt-4 flex gap-1 overflow-x-auto [scrollbar-width:none]">
          {sections.filter((s) => !s.hidden).map((s) => (
            <a key={s.id} href={`#${s.id}`} className="relative shrink-0 px-3.5 py-3 text-sm font-semibold text-muted transition-colors after:absolute after:inset-x-2 after:bottom-0 after:h-[3px] after:rounded-t-full after:bg-transparent hover:text-charcoal hover:after:bg-khaki">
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
            <li key={it.id} className="ies-card">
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
    <ul className="divide-y divide-line">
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
    <aside id="request" className="scroll-mt-28 ies-card p-6">
      <p className="flex items-center justify-between gap-3 font-bold text-charcoal">
        طلب خدمة من هذا الملف
        <span className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${accepting ? "border-ok/25 bg-ok-soft text-ok" : "border-line text-muted"}`}>{accepting ? "يستقبل الطلبات" : "متوقف مؤقتاً"}</span>
      </p>
      <p className="mt-3 text-sm leading-7 text-muted">
        {accepting ? "اختر الخدمة وصف طلبك؛ يصل الطلب إلى كل مقدمي الخدمة المطابقين للخدمة والموقع ومنهم صاحب هذا الملف، فتقارن العروض وتختار. التواصل يتم داخل المنصة لحماية الطرفين." : "صاحب الملف أوقف استقبال الطلبات مؤقتاً."}
      </p>
      <Link href="/services" className="mt-5 flex min-h-11 items-center justify-center rounded-sm bg-ies-gold px-4 text-sm font-semibold text-ies-charcoal transition-colors hover:bg-ies-gold600 hover:text-ies-charcoal">
        اختر الخدمة وابدأ الطلب
      </Link>
    </aside>
  );
}

/** الخدمات مجمّعة حسب القسم، ولكل خدمة زر يبدأ الطلب بالمسار الحالي نفسه (يصل الطلب لكل المطابقين) */
export function ServiceGroups({ services, accepting }: { services: { slug: string; name: string; category: string; categoryName: string; priceFrom?: number | null }[]; accepting: boolean }) {
  if (!services.length) return <p className="text-sm text-muted">لم تُضف خدمات بعد.</p>;
  const groups = new Map<string, typeof services>();
  for (const sv of services) groups.set(sv.categoryName, [...(groups.get(sv.categoryName) ?? []), sv]);
  return (
    <div className="space-y-6">
      {[...groups].map(([name, list]) => (
        <div key={name}>
          <h3 className="text-sm font-semibold text-gold-ink">{name}</h3>
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {list.map((sv) => (
              <li key={sv.slug} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 text-sm">
                <Link href={`/services/${sv.category}/${sv.slug}`} className="min-w-0 flex-1 font-medium text-charcoal hover:text-gold-ink">
                  {sv.name}
                </Link>
                {sv.priceFrom ? <span className="shrink-0 text-xs text-muted">يبدأ من {fmtIqd(sv.priceFrom)} (تقديري)</span> : null}
                {accepting && (
                  <Link
                    href={`/services/${sv.category}/${sv.slug}/request`}
                    className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-sm border border-line bg-white px-3 text-xs font-semibold text-charcoal transition-colors hover:border-ies-gold hover:bg-gold-soft/60"
                  >
                    اطلب هذه الخدمة <ArrowLeft aria-hidden className="size-3.5 ltr:rotate-180" />
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** قائمة شرائح (البرامج، اللغات، التخصصات الفرعية) — لا ترسم شيئاً إن كانت فارغة */
export function ChipList({ items }: { items: string[] }) {
  const list = items.map((i) => i.trim()).filter(Boolean);
  if (!list.length) return null;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {list.map((i) => (
        <li key={i} className="rounded-full border border-line bg-surface-2 px-3 py-1 text-xs text-charcoal">
          {i}
        </li>
      ))}
    </ul>
  );
}

/** الروابط المهنية التي أضافها صاحب الملف (http/https فقط، تُفتح خارج المنصة) */
export function ProfileLinks({ links }: { links: { label: string; url: string }[] }) {
  if (!links.length) return null;
  return (
    <ul className="space-y-2 text-sm">
      {links.map((l) => (
        <li key={l.url}>
          <a href={l.url} target="_blank" rel="noopener noreferrer nofollow ugc" className="inline-flex items-center gap-1.5 text-charcoal underline decoration-gold/50 underline-offset-4 hover:text-gold-ink">
            {l.label} <ExternalLink aria-hidden className="size-3.5" />
          </a>
        </li>
      ))}
    </ul>
  );
}

/**
 * ما تحققت منه المنصة فعلاً، مشتق من حالة الملف فقط (لا شارات وثائق في هذه المرحلة).
 * موثّق: راجعت الإدارة الهوية والمؤهلات. فعّال: وافقت الإدارة على ظهور الملف دون توثيق المؤهلات.
 */
export function TrustPanel({ status, kind, verifiedAt, completed, ratingCount }: { status: string; kind: "engineer" | "company"; verifiedAt?: Date | string | null; completed: number; ratingCount: number }) {
  const verified = status === "verified";
  const who = kind === "engineer" ? "صاحب الملف" : "الجهة";
  return (
    <aside className="ies-card p-6" aria-labelledby="trust-title">
      <p id="trust-title" className="flex items-center gap-2 font-bold text-charcoal">
        <ShieldCheck aria-hidden className="size-5 text-gold-ink" /> ما تحققت منه المنصة
      </p>
      <ul className="mt-4 space-y-3 text-sm leading-6">
        <li className="flex gap-2">
          {verified ? <BadgeCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-ok" /> : <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-primary/30" />}
          <span className={verified ? "text-charcoal" : "text-muted"}>
            {verified
              ? `راجعت إدارة المنصة هوية ${who} و${kind === "engineer" ? "مؤهلاته" : "وثائقها"} ووثّقت الملف${verifiedAt ? ` (${fmtDate(verifiedAt)})` : ""}.`
              : `وافقت إدارة المنصة على ظهور الملف. ${kind === "engineer" ? "المؤهلات المهنية" : "وثائق الجهة"} لم توثَّق بعد، لذلك لا تظهر الخدمات التي تتطلب أهلية خاصة.`}
          </span>
        </li>
        <li className="flex gap-2 text-muted">
          <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-olive" />
          {completed > 0 || ratingCount > 0
            ? `الأعمال المكتملة والتقييمات المعروضة مسجّلة من طلبات اكتملت عبر المنصة.`
            : `لا توجد بعد أعمال مكتملة أو تقييمات عبر المنصة.`}
        </li>
        <li className="flex gap-2 text-muted">
          <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-olive" />
          النبذة والشهادات والخبرة والبرامج كما أدخلها {who}.
        </li>
      </ul>
    </aside>
  );
}

/** شريط طلب ثابت أسفل الشاشة على الجوال والأجهزة اللوحية (يختفي على الشاشات العريضة حيث صندوق الطلب ظاهر بجانب المحتوى) */
export function MobileRequestBar({ name, accepting }: { name: string; accepting: boolean }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 px-4 py-3 backdrop-blur lg:hidden print:hidden">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
        <p className="min-w-0 truncate text-xs text-muted">
          <span className="font-semibold text-charcoal">{name}</span> · {accepting ? "يستقبل الطلبات" : "متوقف مؤقتاً"}
        </p>
        <a href="#request" className="inline-flex min-h-11 shrink-0 items-center rounded-sm bg-ies-gold px-4 text-sm font-semibold text-ies-charcoal transition-colors hover:bg-ies-gold600">
          اطلب خدمة
        </a>
      </div>
    </div>
  );
}

/** حالة استقبال الطلبات على الترويسة الداكنة */
export function AcceptingChip({ accepting }: { accepting: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${accepting ? "border-ok/30 bg-ok-soft text-ok" : "border-line bg-white text-muted"}`}>
      <span aria-hidden className={`size-1.5 rounded-full ${accepting ? "bg-ok" : "bg-primary/30"}`} />
      {accepting ? "يستقبل الطلبات" : "متوقف مؤقتاً"}
    </span>
  );
}
