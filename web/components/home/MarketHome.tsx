import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowLeft,
  BadgeCheck,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  FolderKanban,
  HardHat,
  Handshake,
  MessagesSquare,
  Search,
  ShieldCheck,
  Star,
  UsersRound,
} from "lucide-react";
import { CategoryIcon, initialsOf, ProviderCard } from "@/components/market/bits";
import CommissionNote from "@/components/market/CommissionNote";
import IconTile from "@/components/ui/IconTile";
import SectionTitle from "@/components/ui/SectionTitle";
import Badge, { SoonBadge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";
import { listCategories } from "@/lib/market/catalog";
import { COMPANY_KINDS, searchCompanies, searchEngineers } from "@/lib/market/providers";
import { SECTORS, TOOL_LINKS, type Sector } from "@/lib/ui/sectors";

/* ── 1. الواجهة الأولى ─────────────────────────────────────────── */

export function HomeHero() {
  return (
    <section className="blueprint-grid-dark relative overflow-hidden bg-charcoal text-white">
      <div aria-hidden className="pointer-events-none absolute -end-32 -top-32 size-[28rem] rounded-full bg-gold/10 blur-3xl" />
      <div className="relative mx-auto grid max-w-7xl gap-12 px-6 py-16 md:py-24 lg:grid-cols-[1.25fr_1fr] lg:items-center">
        <div>
          <p className="inline-flex items-center gap-3 border border-gold/40 px-3 py-1.5 text-sm text-beige">
            <span aria-hidden className="size-1.5 bg-gold" />
            منصة رقمية لقطاع الهندسة والبناء في العراق
          </p>
          <h1 className="mt-7 text-4xl font-bold leading-[1.35] md:text-[3.25rem] md:leading-[1.3]">
            كل ما يحتاجه مشروعك الهندسي
            <span className="block text-gold">في منصة واحدة</span>
          </h1>
          <p className="mt-6 max-w-xl text-base leading-8 text-white/75 md:text-lg md:leading-9">
            أدوات هندسية رقمية تعمل مباشرة، وسوق يربطك بمهندسين ومكاتب وشركات مؤهلين، واتفاق مكتوب ومساحة عمل لمتابعة التنفيذ والتسليم.
          </p>

          <form action="/search" method="get" role="search" className="mt-9 flex max-w-xl flex-col gap-2 sm:flex-row">
            <label className="relative flex-1">
              <span className="sr-only">ابحث عن خدمة أو مهندس</span>
              <Search aria-hidden className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2 text-muted" />
              <input
                name="q"
                placeholder="ما الخدمة التي تحتاجها؟ مثال: تصميم دار سكنية"
                className="min-h-13 w-full rounded-sm border border-white/10 bg-white py-3.5 pr-12 pl-4 text-base text-charcoal placeholder:text-muted focus:border-gold focus:outline-none"
              />
            </label>
            <button type="submit" className="min-h-13 rounded-sm bg-gold px-7 font-semibold text-charcoal transition-colors hover:bg-white">
              بحث
            </button>
          </form>

          <div className="mt-6 flex flex-wrap gap-3 text-sm">
            <Link href="/services" className="inline-flex min-h-11 items-center gap-2 rounded-sm border border-white/25 px-5 font-semibold text-white transition-colors hover:border-gold hover:text-gold">
              تصفح الخدمات الهندسية
            </Link>
            <Link href="/tools" className="inline-flex min-h-11 items-center gap-2 rounded-sm border border-white/25 px-5 font-semibold text-white transition-colors hover:border-gold hover:text-gold">
              جرّب الأدوات المجانية
            </Link>
          </div>
        </div>

        <PlatformMap />
      </div>
      <Suspense fallback={<div className="h-[61px] border-t border-white/10" />}>
        <TrustStrip />
      </Suspense>
    </section>
  );
}

/** خريطة أقسام المنصة في الواجهة الأولى — الحالة من سجل الأقسام */
function PlatformMap() {
  return (
    <div className="hidden border border-white/10 bg-white/[0.03] p-2 backdrop-blur-sm lg:block">
      <p className="px-3 pb-2 pt-2 text-xs font-medium tracking-wide text-beige">أقسام المنصة</p>
      <ul className="grid gap-1">
        {SECTORS.map((s) => {
          const live = s.status !== "soon";
          return (
            <li key={s.key}>
              <Link
                href={s.href}
                className={`group flex items-center gap-3 rounded-sm px-3 py-2.5 transition-colors ${live ? "hover:bg-white/[0.06]" : "opacity-70 hover:opacity-100"}`}
              >
                <span
                  aria-hidden
                  className={`flex size-9 shrink-0 items-center justify-center rounded-sm ${live ? "bg-gold text-charcoal" : "border border-dashed border-white/25 text-white/60"}`}
                >
                  <s.icon className="size-4" strokeWidth={1.75} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{s.name}</span>
                  <span className="block truncate text-xs text-white/60">{s.short}</span>
                </span>
                {s.status === "soon" ? (
                  <span className="shrink-0 border border-white/20 px-1.5 text-xs text-white/60">قريباً</span>
                ) : s.status === "partial" ? (
                  <span className="shrink-0 border border-gold/40 px-1.5 text-xs text-gold">جزئياً</span>
                ) : (
                  <ArrowLeft aria-hidden className="size-4 shrink-0 text-white/40 transition-transform group-hover:-translate-x-1 group-hover:text-gold" />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** أرقام حقيقية من الكتالوج فقط */
async function TrustStrip() {
  const cats = await listCategories();
  const services = cats.reduce((n, c) => n + c.serviceCount, 0);
  const items = [
    [String(cats.length), "أقسام خدمات هندسية"],
    [String(services), "خدمة يمكن طلبها"],
    [String(TOOL_LINKS.length), "أدوات مجانية تعمل الآن"],
  ];
  return (
    <div className="relative border-t border-white/10">
      <dl className="mx-auto grid max-w-7xl grid-cols-3 divide-x divide-white/10 px-6">
        {items.map(([n, l]) => (
          <div key={l} className="px-2 py-4 text-center">
            <dt className="sr-only">{l}</dt>
            <dd className="text-xl font-bold text-gold md:text-2xl">{n}</dd>
            <dd className="mt-0.5 text-xs text-white/65 md:text-sm">{l}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/* ── 2. أقسام المنصة ─────────────────────────────────────────── */

export function HomeSectors() {
  return (
    <section className="mx-auto max-w-7xl px-6 py-20" aria-labelledby="sectors-title">
      <SectionTitle
        id="sectors-title"
        eyebrow="منصة واحدة، حساب واحد"
        title="أقسام المنصة"
        description="الأدوات والسوق الهندسي يعملان اليوم. الأكاديمية والوظائف والمنتجات الرقمية قيد الإعداد، وتظهر هنا حين تعمل فعلاً."
      />
      <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SECTORS.map((s) => (
          <li key={s.key}>
            <SectorCard s={s} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function SectorCard({ s }: { s: Sector }) {
  const soon = s.status === "soon";
  return (
    <Link
      href={s.href}
      className={`group relative flex h-full flex-col border p-6 transition-colors ${soon ? "border-dashed border-charcoal/20 bg-surface-2 hover:border-charcoal/40" : "border-line bg-white hover:border-gold"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <IconTile icon={s.icon} tone={soon ? "muted" : "dark"} size="lg" />
        {soon ? <SoonBadge /> : s.status === "partial" ? <Badge tone="gold">متاح جزئياً</Badge> : <Badge tone="ok" dot>متاح الآن</Badge>}
      </div>
      <h3 className="mt-5 text-lg font-bold text-charcoal">{s.name}</h3>
      <p className="mt-0.5 text-xs tracking-wide text-muted" dir="ltr">
        {s.latin}
      </p>
      <p className="mt-3 flex-1 text-sm leading-7 text-muted">{s.description}</p>
      {s.live && (
        <ul className="mt-4 flex flex-wrap gap-1.5">
          {s.live.map((l) => (
            <li key={l} className="inline-flex items-center gap-1 text-xs text-charcoal">
              <CheckCircle2 aria-hidden className="size-3.5 text-ok" />
              {l}
            </li>
          ))}
        </ul>
      )}
      <span className={`mt-5 inline-flex items-center gap-2 text-sm font-semibold ${soon ? "text-muted" : "text-charcoal group-hover:text-gold-ink"}`}>
        {soon ? "ما الذي سيتضمنه؟" : "ادخل القسم"}
        <ArrowLeft aria-hidden className="size-4 transition-transform group-hover:-translate-x-1 ltr:rotate-180" />
      </span>
    </Link>
  );
}

/* ── 3. أدوات IES ─────────────────────────────────────────── */

export function HomeTools() {
  const steps: Record<string, string[]> = {
    "/quantities": ["ارفع المخطط المعماري أو أدخل الفضاءات", "راجع المعادلات والأسعار القابلة للتعديل", "نزّل جدول الكميات والتقدير"],
    "/contracts": ["اختر نوع العقد وأطرافه", "احسم البنود والمبالغ والدفعات", "راجع العقد ونزّله PDF"],
  };
  return (
    <section className="border-y border-line bg-sand py-20" aria-labelledby="tools-title">
      <div className="mx-auto max-w-7xl px-6">
        <SectionTitle
          id="tools-title"
          eyebrow="أدوات IES"
          title="أدوات هندسية تعمل مباشرة ومجاناً"
          description="أدوات تقدمها المنصة نفسها بالحساب الآلي. نتائجها تقديرية وتعتمد على مدخلاتك، ويمكنك من كل أداة طلب مهندس لتدقيق النتيجة."
          link={{ href: "/tools", label: "كل الأدوات" }}
        />
        <div className="mt-10 grid gap-4 lg:grid-cols-[1fr_1fr_0.8fr]">
          {TOOL_LINKS.map((t) => (
            <Link key={t.href} href={t.href} className="group flex flex-col border border-line bg-white p-6 transition-colors hover:border-gold">
              <div className="flex items-center gap-4">
                <IconTile icon={t.icon} size="lg" />
                <div>
                  <h3 className="text-lg font-bold text-charcoal">{t.label}</h3>
                  <p className="mt-0.5 text-sm text-muted">{t.description}</p>
                </div>
              </div>
              <ol className="mt-6 space-y-3 border-t border-line pt-5">
                {steps[t.href].map((st, i) => (
                  <li key={st} className="flex gap-3 text-sm text-charcoal">
                    <span className="flex size-6 shrink-0 items-center justify-center border border-gold/50 text-xs font-bold text-gold-ink">{i + 1}</span>
                    {st}
                  </li>
                ))}
              </ol>
              <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-charcoal group-hover:text-gold-ink">
                افتح الأداة
                <ArrowLeft aria-hidden className="size-4 transition-transform group-hover:-translate-x-1 ltr:rotate-180" />
              </span>
            </Link>
          ))}
          <div className="flex flex-col border border-dashed border-charcoal/20 bg-surface-2 p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-charcoal">أدوات قيد الإعداد</h3>
              <SoonBadge />
            </div>
            <ul className="mt-4 space-y-2.5 text-sm text-muted">
              <li>حاسبات هندسية للخرسانة والحديد والطابوق</li>
              <li>تقدير الكلفة والمواد</li>
              <li>تقارير آلية</li>
            </ul>
            <p className="mt-auto pt-6 text-xs leading-6 text-muted">لا تظهر أي أداة هنا على أنها متاحة قبل أن تعمل فعلاً.</p>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── 4. خدمات السوق الهندسي ─────────────────────────────────────────── */

export function HomeServices() {
  return (
    <section className="mx-auto max-w-7xl px-6 py-20" aria-labelledby="services-title">
      <SectionTitle
        id="services-title"
        eyebrow="السوق الهندسي"
        title="خدمات هندسية يقدمها مهندسون وشركات مؤهلون"
        description="اختر القسم ثم الخدمة، وصف مشروعك، واستلم عروضاً من مقدمي خدمة مطابقين للتخصص والموقع."
        link={{ href: "/services", label: "جميع الخدمات" }}
      />
      <div className="mt-10">
        <Suspense fallback={<Skeleton className="h-72 w-full" />}>
          <HomeCategories />
        </Suspense>
      </div>
    </section>
  );
}

export async function HomeCategories() {
  const cats = await listCategories();
  return (
    <ul className="grid gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-5">
      {cats.map((c) => (
        <li key={c.id} className="bg-white">
          <Link href={`/services/${c.slug}`} className="group flex h-full flex-col gap-3 p-5 transition-colors hover:bg-sand/60">
            <span className="flex size-11 items-center justify-center rounded-sm bg-sand text-charcoal transition-colors group-hover:bg-charcoal group-hover:text-gold">
              <CategoryIcon name={c.icon} className="size-5" />
            </span>
            <span className="font-semibold leading-7 text-charcoal">{c.name}</span>
            <span className="mt-auto text-xs text-muted">{c.serviceCount} خدمة</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/* ── 5. المهندسون والشركات ─────────────────────────────────────────── */

export function HomeProviders() {
  return (
    <section className="border-y border-line bg-surface-2 py-20" aria-labelledby="providers-title">
      <div className="mx-auto max-w-7xl px-6">
        <SectionTitle
          id="providers-title"
          eyebrow="المهندسون والشركات"
          title="مقدمو خدمة موثّقون"
          description="لا يظهر هنا إلا من تحققت المنصة من هويته ومؤهلاته. الأعمال والتقييمات من طلبات مكتملة عبر المنصة فقط."
          link={{ href: "/engineers", label: "كل المهندسين" }}
        />
        <div className="mt-10">
          <Suspense fallback={<Skeleton className="h-48 w-full" />}>
            <HomeFeatured />
          </Suspense>
        </div>
      </div>
    </section>
  );
}

/** مقدمو خدمة موثّقون فعلاً — لا ملفات تجريبية. عند عدم وجودهم تظهر روابط التصفح فقط */
export async function HomeFeatured() {
  const [eng, com] = await Promise.all([searchEngineers({ verified: true, limit: 6 }), searchCompanies({ verified: true, limit: 3 })]);
  if (eng.length + com.length === 0) {
    return (
      <div className="grid gap-4 md:grid-cols-2">
        <BrowseCard href="/engineers" icon={HardHat} title="المهندسون" text="تصفح ملفات المهندسين حسب التخصص والمحافظة وطريقة العمل." />
        <BrowseCard href="/companies" icon={Building2} title="الشركات والمكاتب" text="مكاتب هندسية وشركات تصميم ومقاولات بخدماتها وفرقها." />
      </div>
    );
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {eng.map((e) => (
        <ProviderCard key={e.slug} p={{ href: `/engineers/${e.slug}`, name: e.name, subtitle: e.title || e.specialty || "مهندس", place: e.governorate, verified: true, completed: e.completed, initials: initialsOf(e.name), tags: [] }} />
      ))}
      {com.map((c) => (
        <ProviderCard key={c.slug} p={{ href: `/companies/${c.slug}`, name: c.name, subtitle: COMPANY_KINDS[c.kind] ?? "شركة", place: c.governorate, verified: true, completed: c.completed, initials: initialsOf(c.name), tags: [] }} />
      ))}
    </div>
  );
}

function BrowseCard({ href, icon, title, text }: { href: string; icon: typeof HardHat; title: string; text: string }) {
  return (
    <Link href={href} className="group flex items-center gap-4 border border-line bg-white p-6 transition-colors hover:border-gold">
      <IconTile icon={icon} size="lg" />
      <span className="flex-1">
        <span className="block font-bold text-charcoal">{title}</span>
        <span className="mt-1 block text-sm leading-7 text-muted">{text}</span>
      </span>
      <ArrowLeft aria-hidden className="size-5 text-muted transition-transform group-hover:-translate-x-1 group-hover:text-gold-ink" />
    </Link>
  );
}

/* ── 6. كيف يعمل السوق ─────────────────────────────────────────── */

const steps = [
  ["اطلب الخدمة", "اختر الخدمة، صف مشروعك وارفع المخططات والصور. يمكنك البدء دون تسجيل."],
  ["استلم العروض", "يقدم المهندسون والشركات المطابقون عروضاً بالسعر والمدة والمخرجات وعدد التعديلات."],
  ["اتفق بوضوح", "اتفاق مكتوب يوافق عليه الطرفان، بنطاق العمل والمراحل والسعر."],
  ["نفّذ واستلم", "متابعة المراحل والمحادثة والتسليمات والتعديلات من مساحة عمل واحدة، ثم التقييم."],
];

const benefits: [typeof ShieldCheck, string, string][] = [
  [ShieldCheck, "تحقق من المؤهلات", "الخدمات التي تتطلب أهلية قانونية (كالتصميم الإنشائي) لا تُعرض إلا لمقدمي خدمة تحققت المنصة من وثائقهم."],
  [FileText, "اتفاق موثق", "كل اتفاق بإصدار ورقم مرجعي وموافقة مسجلة لكل طرف."],
  [MessagesSquare, "مساحة عمل واحدة", "المراسلات والمرفقات والمراحل والتسليم والتعديلات في مكان واحد مع سجل زمني."],
  [Star, "تقييمات حقيقية فقط", "لا يُقيَّم مقدم الخدمة إلا من عميل أكمل معه عملاً عبر المنصة."],
];

export function HomeHow() {
  return (
    <section id="how" className="scroll-mt-24 mx-auto max-w-7xl px-6 py-20" aria-labelledby="how-title">
      <SectionTitle id="how-title" eyebrow="كيف يعمل السوق" title="من الطلب حتى التسليم، بخطوات واضحة" />
      <ol className="mt-10 grid gap-px border border-line bg-line md:grid-cols-4">
        {steps.map(([t, d], i) => (
          <li key={t} className="relative bg-white p-6">
            <span className="text-3xl font-bold text-gold-ink/80">{String(i + 1).padStart(2, "0")}</span>
            <p className="mt-3 font-bold text-charcoal">{t}</p>
            <p className="mt-2 text-sm leading-7 text-muted">{d}</p>
          </li>
        ))}
      </ol>
      <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {benefits.map(([Icon, t, d]) => (
          <li key={t} className="flex gap-4">
            <IconTile icon={Icon} tone="light" size="sm" />
            <span>
              <span className="block font-semibold text-charcoal">{t}</span>
              <span className="mt-1 block text-sm leading-7 text-muted">{d}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ── 7–9. التعلّم والمهن والموارد (قريباً) ─────────────────────────────────────────── */

export function HomeGrowth() {
  // now: ما يعمل فعلاً اليوم؛ points: مخطط فقط (يظهر بوسم «مخطط» في الأقسام المتاحة جزئياً)
  const cards: { key: Sector["key"]; now?: string[]; points: string[] }[] = [
    { key: "academy", points: ["دورات AutoCAD وRevit وETABS", "دورات حصر الكميات وإدارة المشاريع", "ورش ومحاضرات وبرامج تأهيل الخريجين"] },
    { key: "careers", points: ["وظائف في الشركات والمكاتب الهندسية", "فرص لحديثي التخرج وتدريب صيفي للطلاب", "ملفات CV وPortfolio للمهندسين"] },
    { key: "resources", now: ["حصر الكميات ومنشئ العقود (مجاناً)"], points: ["نماذج وقوالب وأدلة مواد البناء", "منتجات رقمية: Excel وCAD وقوائم فحص"] },
  ];
  return (
    <section className="border-y border-line bg-sand py-20" aria-labelledby="growth-title">
      <div className="mx-auto max-w-7xl px-6">
        <SectionTitle
          id="growth-title"
          eyebrow="للمهندسين والطلاب والخريجين"
          title="تعلّم، وابحث عن فرصتك، واستفد من الموارد"
          description="الأكاديمية والوظائف قيد الإعداد، والموارد متاحة جزئياً (أداتان مجانيتان تعملان الآن). نعرض ما سيتضمنه كل قسم، ولا نعرض دورات أو وظائف أو منتجات قبل أن تكون حقيقية ومتاحة."
        />
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {cards.map(({ key, now, points }) => {
            const s = SECTORS.find((x) => x.key === key)!;
            return (
              <Link key={key} href={s.href} className="group flex flex-col border border-line bg-white p-6 transition-colors hover:border-gold">
                <div className="flex items-start justify-between gap-3">
                  <IconTile icon={s.icon} tone={s.status === "soon" ? "muted" : "dark"} />
                  {s.status === "soon" ? <SoonBadge /> : <Badge tone="gold">متاح جزئياً</Badge>}
                </div>
                <h3 className="mt-5 text-lg font-bold text-charcoal">{s.name}</h3>
                <ul className="mt-4 flex-1 space-y-2.5">
                  {now?.map((p) => (
                    <li key={p} className="flex items-start gap-2 text-sm leading-6 text-charcoal">
                      <span aria-hidden className="mt-2.5 size-1.5 shrink-0 bg-ok" />
                      <span className="flex-1">{p}</span>
                      <Badge tone="ok">متاح الآن</Badge>
                    </li>
                  ))}
                  {points.map((p) => (
                    <li key={p} className="flex items-start gap-2 text-sm leading-6 text-muted">
                      <span aria-hidden className="mt-2.5 size-1.5 shrink-0 bg-gold" />
                      <span className="flex-1">{p}</span>
                      {now && <Badge tone="soon">مخطط</Badge>}
                    </li>
                  ))}
                </ul>
                <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-charcoal group-hover:text-gold-ink">
                  تعرّف على القسم
                  <ArrowLeft aria-hidden className="size-4 transition-transform group-hover:-translate-x-1 ltr:rotate-180" />
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ── 10. الشركات والانضمام ─────────────────────────────────────────── */

export function HomeJoin() {
  return (
    <section className="mx-auto max-w-7xl px-6 py-20" aria-labelledby="join-title">
      <SectionTitle id="join-title" eyebrow="للمهندسين والشركات" title="انضم إلى السوق الهندسي" />
      <div className="mt-10 grid gap-4 lg:grid-cols-2">
        <div className="blueprint-grid-dark flex flex-col bg-charcoal p-8 text-white">
          <IconTile icon={HardHat} tone="outline" size="lg" />
          <h3 className="mt-5 text-xl font-bold">أنت مهندس؟</h3>
          <p className="mt-3 text-sm leading-7 text-white/75">ملف مهني بتخصصاتك وخدماتك ووثائق التحقق. تصلك الطلبات المطابقة في محافظتك وعن بُعد، وتقدّم عروضك وتنفّذ من مساحة العمل.</p>
          <ul className="mt-5 grid gap-2 text-sm text-white/80 sm:grid-cols-2">
            {["ملف مهني موثّق", "طلبات مطابقة لتخصصك", "عروض واتفاقات مكتوبة", "تقييمات من أعمال مكتملة"].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <BadgeCheck aria-hidden className="size-4 text-gold" />
                {t}
              </li>
            ))}
          </ul>
          <Link href="/join#engineer" className="mt-8 inline-flex min-h-11 items-center self-start rounded-sm bg-gold px-5 text-sm font-semibold text-charcoal transition-colors hover:bg-white">
            شروط الانضمام
          </Link>
        </div>
        <div className="flex flex-col border border-line bg-white p-8">
          <IconTile icon={Building2} size="lg" />
          <h3 className="mt-5 text-xl font-bold text-charcoal">مكتب أو شركة؟</h3>
          <p className="mt-3 text-sm leading-7 text-muted">صفحة للشركة بخدماتها وتخصصاتها، وفريق بأدوار وصلاحيات ودعوات، وإدارة الطلبات والمشاريع من لوحة الشركة.</p>
          <ul className="mt-5 grid gap-2 text-sm text-charcoal sm:grid-cols-2">
            {[
              [UsersRound, "فريق بأدوار وصلاحيات"],
              [FolderKanban, "إدارة الطلبات والمشاريع"],
              [ClipboardCheck, "توثيق الشركة"],
              [Handshake, "اتفاقات مكتوبة مع العملاء"],
            ].map(([Icon, t]) => {
              const I = Icon as typeof UsersRound;
              return (
                <li key={t as string} className="flex items-center gap-2">
                  <I aria-hidden className="size-4 text-gold-ink" />
                  {t as string}
                </li>
              );
            })}
          </ul>
          <Link href="/join#company" className="mt-8 inline-flex min-h-11 items-center self-start rounded-sm border border-charcoal px-5 text-sm font-semibold text-charcoal transition-colors hover:bg-charcoal hover:text-white">
            سجّل شركتك
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ── الأسئلة الشائعة ─────────────────────────────────────────── */

export function HomeFaq() {
  const faq: [string, React.ReactNode][] = [
    ["هل أحتاج إلى حساب لطلب خدمة؟", "يمكنك تصفح الخدمات والمهندسين والأدوات دون حساب. لإرسال الطلب ومتابعة العروض تحتاج رقم هاتف وكلمة مرور."],
    ["ما الفرق بين أدوات IES والسوق الهندسي؟", "الأدوات تقدمها المنصة نفسها بالحساب الآلي وتعطيك نتيجة تقديرية فوراً. السوق الهندسي يربطك بمهندس أو شركة ينفّذ لك الخدمة باتفاق مكتوب."],
    [
      "كم تأخذ المنصة؟",
      <Suspense key="c" fallback="…">
        <CommissionNote />
      </Suspense>,
    ],
    ["هل الدفع الإلكتروني مفعّل؟", "ليس بعد. سيُفعَّل الدفع عبر مزودي دفع عراقيين بعد اعتماد حساب التاجر رسمياً، وسيُعلن ذلك هنا. لا تدفع لأي جهة خارج المنصة باسمها."],
    ["هل الخدمات الإنشائية مضمونة قانونياً؟", "تُعرض الخدمات التي تتطلب أهلية لمقدمين تحققت المنصة من وثائقهم، لكن المسؤولية المهنية والموافقات الرسمية (البلدية، النقابة) تبقى وفق القوانين النافذة وعلى مقدم الخدمة وصاحب المشروع."],
    ["متى تُطلق الأكاديمية والوظائف؟", "هي قيد الإعداد. لا نعلن مواعيد قبل جاهزيتها، وستظهر في القائمة الرئيسية حين تعمل فعلاً."],
    ["ماذا حدث لطلباتي السابقة؟", "طلباتك السابقة باقية كما هي ويمكنك متابعتها من لوحة حسابك. الأقسام السابقة محفوظة في صفحة الأقسام السابقة."],
  ];
  return (
    <section id="faq" className="scroll-mt-24 border-t border-line bg-surface-2" aria-labelledby="faq-title">
      <div className="mx-auto grid max-w-7xl gap-10 px-6 py-20 lg:grid-cols-[1fr_2fr]">
        <SectionTitle id="faq-title" eyebrow="أسئلة شائعة" title="قبل أن تبدأ" />
        <div className="divide-y divide-line border-y border-line bg-white">
          {faq.map(([q, a]) => (
            <details key={q} className="group px-5 py-1">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 py-3 font-semibold text-charcoal marker:hidden [&::-webkit-details-marker]:hidden">
                {q}
                <span aria-hidden className="text-xl leading-none text-gold-ink transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <div className="pb-5 text-sm leading-8 text-muted">{a}</div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/** توافق: الاسم السابق ما زال مُصدَّراً لمن يستورده */
export function HomeStatic() {
  return (
    <>
      <HomeHow />
      <HomeJoin />
    </>
  );
}
