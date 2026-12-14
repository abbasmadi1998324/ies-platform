import Link from "next/link";
import Image from "next/image";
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
import { btn } from "@/components/ui/controls";
import { listCategories } from "@/lib/market/catalog";
import { COMPANY_KINDS, searchCompanies, searchEngineers } from "@/lib/market/providers";
import { SECTORS, TOOL_LINKS, type Sector } from "@/lib/ui/sectors";
// صور معمارية بترخيص CC0 (استخدام تجاري دون قيود) — المصادر في public/images/photos/credits.json
import heroFacade from "@/public/images/photos/hero-facade.jpg";
import lightConcrete from "@/public/images/photos/light-concrete.jpg";
import sandFacade from "@/public/images/photos/sand-facade.jpg";
import floorPlan from "@/public/images/photos/floor-plan.jpg";

const container = "mx-auto max-w-7xl px-5 sm:px-6";
const cardLink = "group ies-card flex flex-col p-6 transition-[border-color,box-shadow,transform] duration-300 hover:-translate-y-0.5 hover:border-khaki hover:shadow-md";

/* ── 1. الواجهة الأولى ─────────────────────────────────────────── */

export function HomeHero() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-sand via-ivory to-ivory">
      <div aria-hidden className="blueprint-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />
      <div className={`${container} relative grid gap-12 py-12 md:py-20 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:gap-16`}>
        <div>
          <p className="inline-flex items-center gap-2.5 rounded-full border border-khaki/60 bg-white/70 px-3.5 py-1.5 text-[13px] font-medium text-ies-ink">
            <span aria-hidden className="size-1.5 bg-ies-gold" />
            منصة رقمية لقطاع الهندسة والبناء في العراق
          </p>
          <h1 className="mt-6 text-display-m text-ies-ink lg:text-display">
            كل ما يحتاجه مشروعك الهندسي
            <span className="mt-1 block text-ies-gold700">في منصة واحدة</span>
          </h1>
          <p className="mt-6 max-w-xl text-base leading-8 text-muted md:text-lg md:leading-9">
            أدوات هندسية رقمية تعمل مباشرة، وسوق يربطك بمهندسين ومكاتب وشركات مؤهلين، واتفاق مكتوب ومساحة عمل لمتابعة التنفيذ والتسليم.
          </p>

          <form action="/search" method="get" role="search" className="mt-8 flex max-w-xl flex-col gap-2 rounded-xl ies-card p-2 shadow-sm sm:flex-row">
            <label className="relative flex-1">
              <span className="sr-only">ابحث عن خدمة أو مهندس</span>
              <Search aria-hidden className="pointer-events-none absolute top-1/2 right-3.5 size-5 -translate-y-1/2 text-gray" />
              <input
                name="q"
                placeholder="ما الخدمة التي تحتاجها؟ مثال: تصميم دار سكنية"
                className="min-h-12 w-full rounded-lg bg-transparent py-3 pr-11 pl-3 text-base text-charcoal placeholder:text-gray focus:outline-none focus-visible:outline-none"
              />
            </label>
            <button type="submit" className={`${btn.primary} min-h-12 px-7`}>
              بحث
            </button>
          </form>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/services" className={`${btn.dark} group`}>
              تصفح الخدمات الهندسية
              <ArrowLeft aria-hidden className="size-4 transition-transform group-hover:-translate-x-1 ltr:rotate-180" />
            </Link>
            <Link href="/tools" className={btn.outline}>
              جرّب الأدوات المجانية
            </Link>
          </div>
        </div>

        <div className="relative">
          <div className="relative aspect-[4/3] overflow-hidden rounded-[24px] shadow-lg sm:aspect-[16/10] lg:aspect-[4/5] lg:rounded-[28px]">
            <Image
              src={heroFacade}
              alt="واجهة مبنى خرساني بلون رملي دافئ تحت سماء صافية"
              fill
              priority
              placeholder="blur"
              sizes="(min-width: 1024px) 560px, 100vw"
              className="object-cover"
            />
            <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-charcoal/45 via-transparent to-transparent" />
          </div>
          <Suspense fallback={<div className="absolute inset-x-4 bottom-4 h-[84px] rounded-2xl bg-white/80 sm:inset-x-6 sm:bottom-6" />}>
            <TrustStrip />
          </Suspense>
        </div>
      </div>
    </section>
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
    <div className="absolute inset-x-4 bottom-4 rounded-2xl border border-white/60 bg-ivory/90 shadow-md backdrop-blur-md sm:inset-x-6 sm:bottom-6">
      <dl className="grid grid-cols-3 divide-x divide-line">
        {items.map(([n, l]) => (
          <div key={l} className="px-2 py-4 text-center">
            <dt className="sr-only">{l}</dt>
            <dd className="text-2xl font-bold text-charcoal md:text-[28px]">{n}</dd>
            <dd className="mt-0.5 text-[11px] leading-5 text-muted sm:text-xs">{l}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/* ── 2. أقسام المنصة ─────────────────────────────────────────── */

export function HomeSectors() {
  return (
    <section className={`${container} py-20 md:py-24`} aria-labelledby="sectors-title">
      <SectionTitle
        id="sectors-title"
        eyebrow="منصة واحدة، حساب واحد"
        title="أقسام المنصة"
        description="الأدوات والسوق الهندسي يعملان اليوم. الأكاديمية والوظائف والمنتجات الرقمية قيد الإعداد، وتظهر هنا حين تعمل فعلاً."
      />
      <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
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
      className={
        soon
          ? "group flex h-full flex-col rounded-lg border border-dashed border-khaki/70 bg-surface-2 p-6 transition-colors hover:border-ies-gold/60"
          : `${cardLink} h-full`
      }
    >
      <div className="flex items-start justify-between gap-3">
        <IconTile icon={s.icon} tone={soon ? "muted" : "dark"} size="lg" />
        {soon ? <SoonBadge /> : s.status === "partial" ? <Badge tone="gold">متاح جزئياً</Badge> : <Badge tone="ok" dot>متاح الآن</Badge>}
      </div>
      <h3 className="mt-5 text-lg font-semibold text-charcoal">{s.name}</h3>
      <p className="mt-1 text-[11px] font-medium uppercase tracking-[0.12em] text-gray" dir="ltr">
        {s.latin}
      </p>
      <p className="mt-3 flex-1 text-sm leading-7 text-muted">{s.description}</p>
      {s.live && (
        <ul className="mt-4 flex flex-wrap gap-x-3 gap-y-1.5">
          {s.live.map((l) => (
            <li key={l} className="inline-flex items-center gap-1 text-xs text-charcoal">
              <CheckCircle2 aria-hidden className="size-3.5 text-ok" />
              {l}
            </li>
          ))}
        </ul>
      )}
      <span className={`mt-5 inline-flex items-center gap-2 border-t border-line pt-4 text-sm font-semibold ${soon ? "text-muted" : "text-charcoal group-hover:text-gold-ink"}`}>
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
    <section className="border-y border-line bg-sand py-20 md:py-24" aria-labelledby="tools-title">
      <div className={container}>
        <SectionTitle
          id="tools-title"
          eyebrow="أدوات IES"
          title="أدوات هندسية تعمل مباشرة ومجاناً"
          description="أدوات تقدمها المنصة نفسها بالحساب الآلي. نتائجها تقديرية وتعتمد على مدخلاتك، ويمكنك من كل أداة طلب مهندس لتدقيق النتيجة."
          link={{ href: "/tools", label: "كل الأدوات" }}
        />
        <div className="mt-10 grid gap-5 lg:grid-cols-[0.9fr_1fr_1fr]">
          <div className="relative hidden min-h-[320px] overflow-hidden rounded-lg border border-line lg:block">
            <Image src={floorPlan} alt="رسم مسقط أفقي معماري قديم لدار سكنية" fill placeholder="blur" sizes="400px" className="object-cover" />
            <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-charcoal/90 via-charcoal/40 to-charcoal/5" />
            <div className="absolute inset-x-0 bottom-0 p-6 text-white">
              <p className="text-sm font-semibold text-khaki">من المخطط إلى الكميات</p>
              <p className="mt-1 text-sm leading-7 text-white/85">ارفع المخطط أو أدخل الفضاءات، وراجع كل معادلة قبل التنزيل.</p>
            </div>
          </div>
          {TOOL_LINKS.map((t) => (
            <Link key={t.href} href={t.href} className={cardLink}>
              <div className="flex items-center gap-4">
                <IconTile icon={t.icon} size="lg" />
                <div>
                  <h3 className="text-lg font-semibold text-charcoal">{t.label}</h3>
                  <p className="mt-0.5 text-sm text-muted">{t.description}</p>
                </div>
              </div>
              <ol className="mt-6 space-y-3 border-t border-line pt-5">
                {steps[t.href].map((st, i) => (
                  <li key={st} className="flex gap-3 text-sm leading-6 text-charcoal">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-gold-soft text-xs font-bold text-gold-ink-strong">{i + 1}</span>
                    {st}
                  </li>
                ))}
              </ol>
              <span className="mt-auto inline-flex items-center gap-2 pt-6 text-sm font-semibold text-charcoal group-hover:text-gold-ink">
                افتح الأداة
                <ArrowLeft aria-hidden className="size-4 transition-transform group-hover:-translate-x-1 ltr:rotate-180" />
              </span>
            </Link>
          ))}
        </div>
        <div className="mt-5 flex flex-col gap-4 rounded-lg border border-dashed border-khaki/70 bg-surface-2 p-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <h3 className="text-base font-semibold text-charcoal">أدوات قيد الإعداد</h3>
            <SoonBadge />
          </div>
          <ul className="flex flex-1 flex-wrap gap-x-5 gap-y-1.5 text-sm text-muted">
            <li>حاسبات هندسية للخرسانة والحديد والطابوق</li>
            <li>تقدير الكلفة والمواد</li>
            <li>تقارير آلية</li>
          </ul>
          <p className="text-xs leading-6 text-muted">لا تظهر أي أداة على أنها متاحة قبل أن تعمل فعلاً.</p>
        </div>
      </div>
    </section>
  );
}

/* ── 4. خدمات السوق الهندسي ─────────────────────────────────────────── */

export function HomeServices() {
  return (
    <section className={`${container} py-20 md:py-24`} aria-labelledby="services-title">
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
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      {cats.map((c) => (
        <li key={c.id}>
          <Link href={`/services/${c.slug}`} className={`${cardLink} h-full gap-3 !p-5`}>
            <span className="flex size-11 items-center justify-center rounded-lg bg-sand text-gold-ink transition-colors group-hover:bg-primary-strong group-hover:text-khaki">
              <CategoryIcon name={c.icon} className="size-5" />
            </span>
            <span className="font-semibold leading-7 text-charcoal">{c.name}</span>
            <span className="mt-auto inline-flex items-center justify-between text-xs text-muted">
              <span>
                <span className="font-semibold text-charcoal">{c.serviceCount}</span> خدمة
              </span>
              <ArrowLeft aria-hidden className="size-4 opacity-0 transition-all group-hover:-translate-x-1 group-hover:opacity-100 ltr:rotate-180" />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/* ── 5. المهندسون والشركات ─────────────────────────────────────────── */

export function HomeProviders() {
  return (
    <section className="border-y border-line bg-surface-2 py-20 md:py-24" aria-labelledby="providers-title">
      <div className={container}>
        <SectionTitle
          id="providers-title"
          eyebrow="المهندسون والشركات"
          title="مقدمو خدمة موثّقون"
          description="لا يظهر هنا إلا من تحققت المنصة من هويته ومؤهلاته. الأعمال والتقييمات من طلبات مكتملة عبر المنصة فقط."
          link={{ href: "/discover", label: "ابحث عن مهندس أو شركة" }}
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
      <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
        <div className="relative min-h-[260px] overflow-hidden rounded-lg border border-line">
          <Image src={sandFacade} alt="واجهة مبنى سكني بلون رملي ونوافذ منتظمة" fill placeholder="blur" sizes="(min-width: 1024px) 600px, 100vw" className="object-cover" />
          <div aria-hidden className="absolute inset-0 bg-gradient-to-l from-charcoal/75 via-charcoal/30 to-transparent rtl:bg-gradient-to-r" />
          <div className="absolute inset-y-0 end-0 flex max-w-sm flex-col justify-end p-7 text-white">
            <p className="text-lg font-bold">ملفات مهنية حقيقية فقط</p>
            <p className="mt-2 text-sm leading-7 text-white/85">تظهر الملفات بعد مراجعة الإدارة. لا ملفات تجريبية ولا تقييمات غير حقيقية.</p>
          </div>
        </div>
        <div className="grid gap-5">
          <BrowseCard href="/engineers" icon={HardHat} title="المهندسون" text="تصفح ملفات المهندسين حسب التخصص والمحافظة وطريقة العمل." />
          <BrowseCard href="/companies" icon={Building2} title="الشركات والمكاتب" text="مكاتب هندسية وشركات تصميم ومقاولات بخدماتها وفرقها." />
        </div>
      </div>
    );
  }
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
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
    <Link href={href} className={`${cardLink} !flex-row items-center gap-4`}>
      <IconTile icon={icon} size="lg" />
      <span className="flex-1">
        <span className="block font-bold text-charcoal">{title}</span>
        <span className="mt-1 block text-sm leading-7 text-muted">{text}</span>
      </span>
      <ArrowLeft aria-hidden className="size-5 text-muted transition-transform group-hover:-translate-x-1 group-hover:text-gold-ink ltr:rotate-180" />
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
    <section id="how" className="scroll-mt-24" aria-labelledby="how-title">
      <div className={`${container} py-20 md:py-24`}>
        <SectionTitle id="how-title" eyebrow="كيف يعمل السوق" title="من الطلب حتى التسليم، بخطوات واضحة" />
        <ol className="relative mt-12 grid gap-5 md:grid-cols-4">
          <span aria-hidden className="absolute start-6 end-[calc(25%-2.4375rem)] top-6 hidden h-px bg-khaki/60 md:block" />
          {steps.map(([t, d], i) => (
            <li key={t} className="relative">
              <span className="relative flex size-12 items-center justify-center rounded-full border border-khaki bg-ivory text-base font-bold text-gold-ink shadow-xs">
                {String(i + 1).padStart(2, "0")}
              </span>
              <p className="mt-5 text-lg font-bold text-charcoal">{t}</p>
              <p className="mt-2 text-sm leading-7 text-muted">{d}</p>
            </li>
          ))}
        </ol>
      </div>

      {/* الثقة: التزامات المنصة الفعلية فقط */}
      <div className="border-y border-line bg-surface">
        <div className={`${container} grid gap-10 py-16 md:py-20 lg:grid-cols-[1fr_1.15fr] lg:items-center`}>
          <div className="relative min-h-[280px] overflow-hidden rounded-[24px] lg:min-h-[420px]">
            <Image src={lightConcrete} alt="ضوء طبيعي يسقط على جدران خرسانية في مبنى حديث" fill placeholder="blur" sizes="(min-width: 1024px) 560px, 100vw" className="object-cover" />
          </div>
          <div>
            <span aria-hidden className="ies-line animate-ies-draw" />
            <p className="mt-4 text-sm font-medium text-ies-gold700">لماذا IES</p>
            <h2 className="mt-2 text-h3-m text-ies-ink md:text-h2">ثقة مبنية على ما يحدث فعلاً، لا على الوعود</h2>
            <ul className="mt-8 grid gap-6 sm:grid-cols-2">
              {benefits.map(([Icon, t, d]) => (
                <li key={t} className="flex gap-4">
                  <IconTile icon={Icon} tone="soft" size="sm" />
                  <span>
                    <span className="block font-semibold text-ink">{t}</span>
                    <span className="mt-1 block text-sm leading-7 text-muted">{d}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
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
    <section className="border-b border-line bg-sand py-20 md:py-24" aria-labelledby="growth-title">
      <div className={container}>
        <SectionTitle
          id="growth-title"
          eyebrow="للمهندسين والطلاب والخريجين"
          title="تعلّم، وابحث عن فرصتك، واستفد من الموارد"
          description="الأكاديمية والوظائف قيد الإعداد، والموارد متاحة جزئياً (أداتان مجانيتان تعملان الآن). نعرض ما سيتضمنه كل قسم، ولا نعرض دورات أو وظائف أو منتجات قبل أن تكون حقيقية ومتاحة."
        />
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {cards.map(({ key, now, points }) => {
            const s = SECTORS.find((x) => x.key === key)!;
            return (
              <Link key={key} href={s.href} className={cardLink}>
                <div className="flex items-start justify-between gap-3">
                  <IconTile icon={s.icon} tone={s.status === "soon" ? "muted" : "dark"} />
                  {s.status === "soon" ? <SoonBadge /> : <Badge tone="gold">متاح جزئياً</Badge>}
                </div>
                <h3 className="mt-5 text-lg font-semibold text-charcoal">{s.name}</h3>
                <ul className="mt-4 flex-1 space-y-2.5">
                  {now?.map((p) => (
                    <li key={p} className="flex items-start gap-2 text-sm leading-6 text-charcoal">
                      <span aria-hidden className="mt-2.5 size-1.5 shrink-0 rounded-full bg-ok" />
                      <span className="flex-1">{p}</span>
                      <Badge tone="ok">متاح الآن</Badge>
                    </li>
                  ))}
                  {points.map((p) => (
                    <li key={p} className="flex items-start gap-2 text-sm leading-6 text-muted">
                      <span aria-hidden className="mt-2.5 size-1.5 shrink-0 rounded-full bg-khaki" />
                      <span className="flex-1">{p}</span>
                      {now && <Badge tone="soon">مخطط</Badge>}
                    </li>
                  ))}
                </ul>
                <span className="mt-6 inline-flex items-center gap-2 border-t border-line pt-4 text-sm font-semibold text-charcoal group-hover:text-gold-ink">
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
    <section className={`${container} py-20 md:py-24`} aria-labelledby="join-title">
      <SectionTitle id="join-title" eyebrow="للمهندسين والشركات" title="انضم إلى السوق الهندسي" />
      <div className="mt-10 grid gap-5 lg:grid-cols-2">
        <div className="relative flex flex-col overflow-hidden rounded-lg bg-primary p-8 text-white">
          <div aria-hidden className="blueprint-grid-dark pointer-events-none absolute inset-0" />
          <div className="relative flex flex-1 flex-col">
            <IconTile icon={HardHat} tone="outline" size="lg" />
            <h3 className="mt-5 text-xl font-semibold text-ivory">أنت مهندس؟</h3>
            <p className="mt-3 text-sm leading-7 text-white/75">ملف مهني بتخصصاتك وخدماتك ووثائق التحقق. تصلك الطلبات المطابقة في محافظتك وعن بُعد، وتقدّم عروضك وتنفّذ من مساحة العمل.</p>
            <ul className="mt-5 grid gap-2 text-sm text-white/80 sm:grid-cols-2">
              {["ملف مهني موثّق", "طلبات مطابقة لتخصصك", "عروض واتفاقات مكتوبة", "تقييمات من أعمال مكتملة"].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <BadgeCheck aria-hidden className="size-4 text-khaki" />
                  {t}
                </li>
              ))}
            </ul>
            <Link href="/join#engineer" className="mt-8 inline-flex min-h-11 items-center self-start rounded-sm bg-ivory px-5 text-sm font-semibold text-charcoal transition-colors hover:bg-khaki">
              شروط الانضمام
            </Link>
          </div>
        </div>
        <div className="ies-card flex flex-col p-8">
          <IconTile icon={Building2} size="lg" />
          <h3 className="mt-5 text-xl font-semibold text-charcoal">مكتب أو شركة؟</h3>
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
          <Link href="/join#company" className={`${btn.outline} mt-8 self-start`}>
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
      <div className={`${container} grid gap-10 py-20 md:py-24 lg:grid-cols-[1fr_2fr]`}>
        <SectionTitle id="faq-title" eyebrow="أسئلة شائعة" title="قبل أن تبدأ" description="لم تجد إجابتك؟ ابدأ بطلب الخدمة وستظهر لك كل خطوة بوضوح." />
        <div className="space-y-3">
          {faq.map(([q, a]) => (
            <details key={q} className="group ies-card px-5 open:shadow-sm">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 font-semibold text-charcoal marker:hidden [&::-webkit-details-marker]:hidden">
                {q}
                <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-sand text-lg leading-none text-gold-ink transition-transform duration-200 group-open:rotate-45">
                  +
                </span>
              </summary>
              <div className="border-t border-line pb-5 pt-4 text-sm leading-8 text-muted">{a}</div>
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
