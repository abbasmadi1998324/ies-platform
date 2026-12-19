import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, BadgeCheck, Check, FileCheck2, FileSignature, Receipt } from "lucide-react";
import { CategoryIcon, ProviderCard } from "@/components/market/bits";
import { companyCard, engineerCard } from "@/components/market/providerCards";
import SectionTitle from "@/components/ui/SectionTitle";
import Badge from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";
import { btn } from "@/components/ui/controls";
import { governorates } from "@/lib/data/request-fields";
import { listCategories } from "@/lib/market/catalog";
import { listServiceOptions } from "@/lib/market/home";
import { searchCompanies, searchEngineers } from "@/lib/market/providers";
import { TOOL_LINKS } from "@/lib/ui/sectors";

/**
 * الصفحة الرئيسية — الهوية الرسمية (ثيم واحد).
 * الترتيب: القسم الرئيسي وصندوق «ابدأ طلبك» ← الخدمات الهندسية ← إجراءات الطلب ← لماذا المنصة ←
 * الأدوات الهندسية ← المهندسون والشركات الموثّقون ← صندوق الانضمام.
 * البيانات من الكتالوج وقاعدة البيانات فقط، ولا أرقام أو ادعاءات غير موجودة.
 * الصفحة السابقة: components/home/MarketHome.tsx ومحفوظة أيضاً في /legacy/home.
 */

const wrap = "mx-auto w-full max-w-[1200px] px-5 sm:px-6";
const section = "py-20 md:py-24";
const boxField =
  "min-h-12 w-full rounded-field border border-white/70 bg-page px-3.5 text-[15px] text-ink focus:outline-none focus:ring-2 focus:ring-beige-light";

/* ── 1. القسم الرئيسي ─────────────────────────────────────────── */

export function HeroV2() {
  const points = ["مهندسون وشركات موثّقون بالمستندات", "عروض مكتوبة بالسعر والمدة قبل البدء", "اتفاق موثّق ومتابعة حتى التسليم"];
  return (
    <section className="bg-page" aria-labelledby="hero-title">
      <div className={`${wrap} grid items-center gap-12 py-14 md:py-20 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14`}>
        <div>
          <p className="inline-flex items-center rounded-full border border-join-line bg-beige-soft px-3.5 py-1 text-sm font-semibold text-accent-text">منصة هندسية رسمية للمشاريع في العراق</p>
          <h1 id="hero-title" className="mt-5 text-h1-m text-heading md:text-h1">
            خدمات هندسية موثوقة لمشاريع البناء، من الطلب حتى التسليم
          </h1>
          <p className="mt-5 max-w-xl text-base leading-[1.8] text-muted">
            تُوصِل المنصة طلبك إلى مهندسين ومكاتب وشركات هندسية تحققت من وثائقهم، فتقارن عروضهم المكتوبة، وتعتمد اتفاقاً واضحاً، وتتابع التنفيذ حتى التسليم.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="#start-request" className={`${btn.primary} min-h-12 px-6`}>
              اطلب خدمة الآن
            </Link>
            <Link href="/services" className={`${btn.secondary} min-h-12 px-6`}>
              تصفح الخدمات
            </Link>
          </div>
          <ul className="mt-8 grid gap-3 sm:grid-cols-3 sm:gap-4">
            {points.map((p) => (
              <li key={p} className="flex items-start gap-2 text-sm font-medium leading-6 text-ink">
                <span aria-hidden className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-sky text-primary">
                  <Check className="size-3.5" strokeWidth={2.4} />
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>
        <Suspense fallback={<Skeleton className="h-[430px] w-full" />}>
          <StartBox />
        </Suspense>
      </div>
    </section>
  );
}

/**
 * صندوق «ابدأ طلبك»: يرسل إلى /requests/start الذي يحدد قسم الخدمة ويفتح نموذج الطلب الموجود
 * مع تعبئة المحافظة والمساحة مسبقاً (قيم أولية فقط يعدّلها العميل).
 */
async function StartBox() {
  const services = await listServiceOptions();
  const groups = services.reduce<Record<string, typeof services>>((acc, s) => ((acc[s.category] ??= []).push(s), acc), {});
  return (
    <div id="start-request" className="on-gradient scroll-mt-24 rounded-lg p-6 shadow-md md:p-8">
      <h2 className="text-[22px] leading-9 text-on-deep">ابدأ طلبك</h2>
      <span aria-hidden className="mt-3 block h-[3px] w-12 bg-accent" />
      <p className="mt-3 text-sm leading-7 text-on-deep-muted">اختر الخدمة والمحافظة، ثم أكمل بيانات الطلب في الخطوة التالية.</p>
      <form action="/requests/start" method="get" className="mt-6 space-y-4">
        <div>
          <label htmlFor="start-service" className="mb-1.5 block text-sm font-semibold text-on-deep">
            نوع الخدمة
          </label>
          <select id="start-service" name="service" required defaultValue="" className={boxField}>
            <option value="" disabled>
              اختر الخدمة
            </option>
            {Object.entries(groups).map(([cat, list]) => (
              <optgroup key={cat} label={cat}>
                {list.map((s) => (
                  <option key={s.slug} value={s.slug}>
                    {s.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="start-gov" className="mb-1.5 block text-sm font-semibold text-on-deep">
              المحافظة
            </label>
            <select id="start-gov" name="governorate" defaultValue="" className={boxField}>
              <option value="">اختر المحافظة</option>
              {governorates.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="start-area" className="mb-1.5 block text-sm font-semibold text-on-deep">
              مساحة المشروع (م²)
            </label>
            <input id="start-area" name="area" type="number" inputMode="numeric" min={1} max={1000000} placeholder="مثال: 200" className={boxField} />
          </div>
        </div>
        <button type="submit" className={`${btn.gold} min-h-12 w-full font-head`}>
          متابعة الطلب
          <ArrowLeft aria-hidden className="size-4 ltr:rotate-180" />
        </button>
      </form>
    </div>
  );
}

/* ── 2. الخدمات الهندسية: أقسام الكتالوج الفعّالة (طلب تصميم · مراجعة التصميم · الاستشارات) ── */

export function ServicesV2() {
  return (
    <section className="bg-alt" aria-labelledby="services-title">
      <div className={`${section} ${wrap}`}>
        <SectionTitle id="services-title" title="الخدمات الهندسية" description="طلب تصميم، أو مراجعة تصميم، أو استشارة هندسية: صِف مشروعك لتصلك عروض من مقدّمي خدمة مطابقين للتخصص والمحافظة." link={{ href: "/services", label: "جميع الخدمات الهندسية" }} />
        <Suspense fallback={<Skeleton className="mt-12 h-80 w-full" />}>
          <ServiceCards />
        </Suspense>
      </div>
    </section>
  );
}

async function ServiceCards() {
  const cats = (await listCategories()).slice(0, 6);
  return (
    <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {cats.map((c) => (
        <li key={c.id}>
          <article className="ies-card flex h-full flex-col border-b-[3px] border-b-accent p-6">
            <span aria-hidden className="flex size-12 items-center justify-center rounded-md bg-sky text-primary">
              <CategoryIcon name={c.icon} className="size-6" />
            </span>
            <h3 className="mt-5 text-h3-m text-heading md:text-h3">{c.name}</h3>
            <p className="mt-2 line-clamp-2 text-[15px] leading-7 text-muted">{c.description}</p>
            <Link href={`/services/${c.slug}`} className="group mt-auto inline-flex items-center gap-2 pt-5 text-sm font-semibold text-primary underline-offset-4 hover:underline">
              عرض الخدمات ({c.serviceCount})
              <span className="sr-only"> في {c.name}</span>
              <ArrowLeft aria-hidden className="size-4 transition-transform group-hover:-translate-x-1 ltr:rotate-180" />
            </Link>
          </article>
        </li>
      ))}
    </ul>
  );
}

/* ── 3. إجراءات الطلب ─────────────────────────────────────────── */

export function StepsV2() {
  const steps = [
    { title: "تقديم الطلب", text: "اختيار الخدمة، ووصف المشروع، وإرفاق المخططات إن وُجدت. تقديم الطلب مجاني." },
    { title: "استلام العروض", text: "عروض مكتوبة من مقدّمي خدمة مطابقين للتخصص والمحافظة، تتضمن السعر والمدة ونطاق العمل." },
    { title: "اعتماد الاتفاق", text: "اختيار العرض المناسب، ثم اتفاق موثّق يوافق عليه الطرفان قبل بدء العمل." },
    { title: "التنفيذ والتسليم", text: "متابعة العمل وتبادل الملفات والملاحظات حتى التسليم والمراجعة والتقييم." },
  ];
  return (
    <section id="how" className="scroll-mt-24 bg-page" aria-labelledby="how-title">
      <div className={`${section} ${wrap}`}>
        <SectionTitle id="how-title" title="إجراءات الطلب" description="أربع مراحل واضحة من تقديم الطلب حتى استلام العمل." />
        <ol className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.title} className="flex flex-col items-center text-center">
              <span className="on-gradient flex size-14 items-center justify-center rounded-full font-label text-xl font-semibold" aria-hidden>
                {i + 1}
              </span>
              <h3 className="mt-4 text-h3-m text-heading md:text-h3">
                <span className="sr-only">المرحلة {i + 1}: </span>
                {s.title}
              </h3>
              <p className="mt-2 max-w-xs text-[15px] leading-7 text-muted">{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ── 4. لماذا المنصة (التدرج الأزرق) ─────────────────────────── */

export function WhyV2() {
  const items = [
    { icon: BadgeCheck, title: "التحقق من مقدّمي الخدمة", text: "تراجع إدارة المنصة وثائق المهندسين والشركات قبل منحهم شارة التوثيق." },
    { icon: Receipt, title: "وضوح الأسعار", text: "يتضمن كل عرض سعره ومدته ونطاق عمله قبل اتخاذ القرار." },
    { icon: FileSignature, title: "اتفاق مكتوب", text: "يُوثَّق الاتفاق بنسخة يوافق عليها الطرفان، ويُحفظ سجل لكل تعديل." },
    { icon: FileCheck2, title: "مستندات رسمية", text: "تقارير الحصر والعقود بملفات PDF جاهزة للطباعة." },
  ];
  return (
    <section className="on-gradient" aria-labelledby="why-title">
      <div className={`${section} ${wrap}`}>
        <SectionTitle id="why-title" tone="dark" title="لماذا المنصة" />
        <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {items.map(({ icon: Icon, title, text }) => (
            <li key={title} className="rounded-lg border border-white/15 border-t-[3px] border-t-accent bg-white/[0.06] p-6">
              <Icon aria-hidden className="size-7 text-accent" strokeWidth={1.6} />
              <h3 className="mt-4 text-h3-m text-on-deep md:text-h3">{title}</h3>
              <p className="mt-2 text-[15px] leading-7 text-on-deep-muted">{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ── 5. الأدوات الهندسية: المكتملة فعلاً فقط، صفوفاً مرتبة ─────────────────────── */

export function ToolsV2() {
  return (
    <section className="bg-page" aria-labelledby="tools-title">
      <div className={`${section} ${wrap}`}>
        <SectionTitle id="tools-title" title="الأدوات الهندسية" description="تعملها المنصة تلقائياً من مدخلاتك، ونتائجها تعتمد على البيانات والافتراضات المعروضة." link={{ href: "/tools", label: "جميع الأدوات الهندسية" }} />
        <ul className="ies-card mx-auto mt-12 max-w-4xl divide-y divide-line">
          {TOOL_LINKS.map((t) => (
            <li key={t.href}>
              <Link href={t.href} className="group flex items-center gap-4 p-5 transition-colors hover:bg-surface sm:gap-5 sm:px-6">
                <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-md bg-sky text-primary">
                  <t.icon className="size-6" strokeWidth={1.6} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-head text-[17px] font-semibold text-heading">{t.label}</span>
                  <span className="mt-0.5 block text-sm leading-6 text-muted">{t.description}</span>
                </span>
                <Badge tone="gold">مجاني</Badge>
                <ArrowLeft aria-hidden className="size-5 shrink-0 text-primary transition-transform group-hover:-translate-x-1 ltr:rotate-180 max-sm:hidden" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ── 6. المهندسون والشركات الموثّقون: من البيانات الحقيقية، ويُخفى القسم إن لم يوجد أحد ─── */

export function EngineersV2() {
  return (
    <Suspense fallback={null}>
      <VerifiedProviders />
    </Suspense>
  );
}

async function VerifiedProviders() {
  const [eng, com] = await Promise.all([searchEngineers({ verified: true, limit: 6 }), searchCompanies({ verified: true, limit: 6 })]);
  const cards = [...eng.map((e) => engineerCard(e, { kindLabel: true })), ...com.map((c) => companyCard(c, { kindLabel: true }))].slice(0, 6);
  if (!cards.length) return null;
  return (
    <section className="bg-alt" aria-labelledby="engineers-title">
      <div className={`${section} ${wrap}`}>
        <SectionTitle id="engineers-title" title="المهندسون والشركات الموثّقون" description="لا يظهر هنا إلا من تحققت المنصة من وثائقه. الأعمال والتقييمات من طلبات مكتملة عبر المنصة فقط." link={{ href: "/discover?verified=1", label: "جميع المهندسين والشركات" }} />
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((p) => (
            <ProviderCard key={p.href} p={p} />
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── 7. صندوق الانضمام ─────────────────────────── */

export function JoinBand() {
  return (
    <section className="bg-page" aria-labelledby="join-title">
      <div className={`${section} ${wrap}`}>
        <div className="flex flex-col gap-8 rounded-lg border border-join-line bg-join p-8 md:flex-row md:items-center md:justify-between md:p-10">
          <div className="max-w-2xl">
            <h2 id="join-title" className="text-h2-m text-heading md:text-[28px] md:leading-[42px]">
              الانضمام إلى المنصة كمقدّم خدمة
            </h2>
            <span aria-hidden className="ies-line mt-4" />
            <p className="mt-4 text-base leading-8 text-muted">للمهندسين والمكاتب والشركات الهندسية: أنشئ ملفك المهني، وارفع وثائق التحقق، وقدّم عروضك على الطلبات المطابقة لتخصصك ومحافظتك.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/register?type=engineer" className={`${btn.primary} min-h-12 px-6`}>
              التسجيل كمهندس
            </Link>
            <Link href="/join" className={`${btn.secondary} min-h-12 px-6`}>
              شروط الانضمام
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
