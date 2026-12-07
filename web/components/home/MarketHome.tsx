import Link from "next/link";
import { Suspense } from "react";
import { Building2, Calculator, CheckCircle2, FileText, HardHat, Search, ShieldCheck } from "lucide-react";
import { CategoryIcon, initialsOf, ProviderCard } from "@/components/market/bits";
import CommissionNote from "@/components/market/CommissionNote";
import { listCategories } from "@/lib/market/catalog";
import { COMPANY_KINDS, searchCompanies, searchEngineers } from "@/lib/market/providers";
import { brand } from "@/lib/brand";

export function HomeHero() {
  return (
    <section className="blueprint-grid border-b border-charcoal/10 bg-white">
      <div className="mx-auto max-w-5xl px-6 py-20 text-center md:py-28">
        <p className="inline-flex items-center gap-3 border border-beige/50 bg-white px-4 py-2 text-sm text-muted">
          <span aria-hidden className="size-1.5 bg-gold" />
          {brand.tagline}
        </p>
        <h1 className="mt-8 text-4xl font-bold leading-[1.45] text-charcoal md:text-6xl md:leading-[1.35]">
          اعثر على المهندس المناسب
          <span className="mt-2 block text-gold">لكل مرحلة من مشروعك</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-base leading-9 text-muted md:text-lg">
          تصميم، إنشائي، كهرباء وصحيات، حصر كميات، إشراف ومقاولات — مهندسون مستقلون ومكاتب وشركات في العراق، باتفاق واضح ودفع محمي عبر المنصة.
        </p>
        <form action="/search" method="get" role="search" className="mx-auto mt-10 flex max-w-2xl gap-2">
          <label className="relative flex-1">
            <span className="sr-only">ابحث عن خدمة أو مهندس</span>
            <Search aria-hidden className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2 text-muted" />
            <input name="q" placeholder="ما الخدمة التي تحتاجها؟ مثال: تصميم دار سكنية" className="w-full border border-charcoal/20 bg-white py-4 pr-12 pl-4 focus:border-gold focus:outline-none" />
          </label>
          <button type="submit" className="bg-charcoal px-7 font-semibold text-white hover:bg-gold hover:text-charcoal">
            بحث
          </button>
        </form>
        <div className="mt-6 flex flex-wrap justify-center gap-3 text-sm">
          <Link href="/services" className="bg-gold px-5 py-2.5 font-semibold text-charcoal hover:bg-charcoal hover:text-white">
            تصفح الخدمات
          </Link>
          <Link href="/join" className="border border-charcoal px-5 py-2.5 font-semibold text-charcoal hover:bg-charcoal hover:text-white">
            انضم كمهندس أو شركة
          </Link>
        </div>
      </div>
    </section>
  );
}

export async function HomeCategories() {
  const cats = await listCategories();
  return (
    <ul className="grid gap-px border border-charcoal/10 bg-charcoal/10 sm:grid-cols-2 lg:grid-cols-5">
      {cats.map((c) => (
        <li key={c.id} className="bg-white">
          <Link href={`/services/${c.slug}`} className="group flex h-full flex-col gap-3 p-5 hover:bg-sand/50">
            <span className="flex size-10 items-center justify-center bg-sand text-charcoal group-hover:bg-gold">
              <CategoryIcon name={c.icon} className="size-5" />
            </span>
            <span className="font-semibold text-charcoal">{c.name}</span>
            <span className="mt-auto text-xs text-muted">{c.serviceCount} خدمة</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** يظهر فقط إن وُجد مقدمو خدمة موثّقون فعلاً — لا ملفات تجريبية */
export async function HomeFeatured() {
  const [eng, com] = await Promise.all([searchEngineers({ verified: true, limit: 6 }), searchCompanies({ verified: true, limit: 3 })]);
  if (eng.length + com.length === 0) return null;
  return (
    <section className="mx-auto max-w-7xl px-6 py-20">
      <h2 className="text-2xl font-bold text-charcoal md:text-3xl">مقدمو خدمة موثّقون</h2>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {eng.map((e) => (
          <ProviderCard key={e.slug} p={{ href: `/engineers/${e.slug}`, name: e.name, subtitle: e.title || e.specialty || "مهندس", place: e.governorate, verified: true, completed: e.completed, initials: initialsOf(e.name), tags: [] }} />
        ))}
        {com.map((c) => (
          <ProviderCard key={c.slug} p={{ href: `/companies/${c.slug}`, name: c.name, subtitle: COMPANY_KINDS[c.kind] ?? "شركة", place: c.governorate, verified: true, completed: c.completed, initials: initialsOf(c.name), tags: [] }} />
        ))}
      </div>
    </section>
  );
}

const steps = [
  ["اطلب الخدمة", "اختر الخدمة، صف مشروعك وارفع المخططات والصور. يمكنك البدء دون تسجيل."],
  ["استلم العروض", "يقدم المهندسون والشركات المطابقون عروضاً بالسعر والمدة والمخرجات وعدد التعديلات."],
  ["اتفق بوضوح", "اتفاق مكتوب يوافق عليه الطرفان، بنطاق العمل والمراحل والسعر."],
  ["نفّذ واستلم", "متابعة المراحل والمحادثة والتسليمات من مساحة واحدة، والدفع لمقدم الخدمة بعد الاستلام."],
];

const benefits: [typeof ShieldCheck, string, string][] = [
  [ShieldCheck, "تحقق من المؤهلات", "الخدمات التي تتطلب أهلية قانونية (كالتصميم الإنشائي) لا تُعرض إلا لمقدمي خدمة تحققت المنصة من وثائقهم."],
  [FileText, "اتفاق موثق", "كل اتفاق بإصدار ورقم مرجعي وموافقة مسجلة لكل طرف."],
  [CheckCircle2, "تقييمات حقيقية فقط", "لا يُقيَّم مقدم الخدمة إلا من عميل أكمل معه عملاً عبر المنصة."],
];

export function HomeStatic() {
  return (
    <>
      <section id="how" className="scroll-mt-20 border-y border-charcoal/10 bg-sand py-20">
        <div className="mx-auto max-w-7xl px-6">
          <h2 className="text-2xl font-bold text-charcoal md:text-3xl">كيف تعمل المنصة</h2>
          <ol className="mt-10 grid gap-4 md:grid-cols-4">
            {steps.map(([t, d], i) => (
              <li key={t} className="border border-charcoal/10 bg-white p-6">
                <span className="text-2xl font-bold text-gold">{String(i + 1).padStart(2, "0")}</span>
                <p className="mt-3 font-bold text-charcoal">{t}</p>
                <p className="mt-2 text-sm leading-7 text-muted">{d}</p>
              </li>
            ))}
          </ol>
          <ul className="mt-10 grid gap-4 md:grid-cols-3">
            {benefits.map(([Icon, t, d]) => (
              <li key={t} className="flex gap-4">
                <Icon aria-hidden className="size-6 shrink-0 text-gold" />
                <span>
                  <span className="block font-semibold text-charcoal">{t}</span>
                  <span className="mt-1 block text-sm leading-7 text-muted">{d}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-4 px-6 py-20 md:grid-cols-2">
        <div className="bg-charcoal p-8 text-white">
          <HardHat aria-hidden className="size-8 text-gold" />
          <h2 className="mt-4 text-xl font-bold">أنت مهندس؟</h2>
          <p className="mt-3 text-sm leading-7 text-white/70">اعرض خدماتك على أصحاب المشاريع في محافظتك وعن بُعد، وقدّم عروضك، واستلم مستحقاتك عبر المنصة.</p>
          <Link href="/join#engineer" className="mt-6 inline-flex bg-gold px-5 py-2.5 text-sm font-semibold text-charcoal hover:bg-white">
            شروط الانضمام
          </Link>
        </div>
        <div className="border border-charcoal/10 bg-white p-8">
          <Building2 aria-hidden className="size-8 text-gold" />
          <h2 className="mt-4 text-xl font-bold text-charcoal">مكتب أو شركة؟</h2>
          <p className="mt-3 text-sm leading-7 text-muted">صفحة للشركة بخدماتها وفريقها، وحسابات فرعية لمدير المشاريع والمهندسين والمحاسب.</p>
          <Link href="/join#company" className="mt-6 inline-flex border border-charcoal px-5 py-2.5 text-sm font-semibold text-charcoal hover:bg-charcoal hover:text-white">
            سجّل شركتك
          </Link>
        </div>
      </section>

      <section className="border-t border-charcoal/10 bg-sand py-20">
        <div className="mx-auto max-w-7xl px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="text-2xl font-bold text-charcoal md:text-3xl">أدوات مجانية</h2>
            <Link href="/tools" className="text-sm text-muted hover:text-charcoal">كل الأدوات</Link>
          </div>
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            <Link href="/quantities" className="flex gap-4 border border-charcoal/10 bg-white p-6 hover:border-gold">
              <Calculator aria-hidden className="size-7 shrink-0 text-gold" />
              <span>
                <span className="block font-bold text-charcoal">حصر كميات تقديري</span>
                <span className="mt-1 block text-sm leading-7 text-muted">من المخطط المعماري وفضاءاته، بمعادلات وأسعار قابلة للتعديل.</span>
              </span>
            </Link>
            <Link href="/contracts" className="flex gap-4 border border-charcoal/10 bg-white p-6 hover:border-gold">
              <FileText aria-hidden className="size-7 shrink-0 text-gold" />
              <span>
                <span className="block font-bold text-charcoal">منشئ مواصفات العقود</span>
                <span className="mt-1 block text-sm leading-7 text-muted">مواصفات عقد مقاولة بصيغة عراقية وملف PDF.</span>
              </span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

export function HomeFaq() {
  const faq: [string, React.ReactNode][] = [
    ["هل أحتاج إلى حساب لطلب خدمة؟", "يمكنك تصفح الخدمات والمهندسين دون حساب. لإرسال الطلب ومتابعة العروض تحتاج رقم هاتف وكلمة مرور."],
    [
      "كم تأخذ المنصة؟",
      <Suspense key="c" fallback="…">
        <CommissionNote />
      </Suspense>,
    ],
    ["هل الدفع الإلكتروني مفعّل؟", "ليس بعد. سيُفعَّل الدفع عبر مزودي دفع عراقيين بعد اعتماد حساب التاجر رسمياً، وسيُعلن ذلك هنا. لا تدفع لأي جهة خارج المنصة باسمها."],
    ["هل الخدمات الإنشائية مضمونة قانونياً؟", "تُعرض الخدمات التي تتطلب أهلية لمقدمين تحققت المنصة من وثائقهم، لكن المسؤولية المهنية والموافقات الرسمية (البلدية، النقابة) تبقى وفق القوانين النافذة وعلى مقدم الخدمة وصاحب المشروع."],
    ["ماذا حدث لطلباتي السابقة؟", "طلباتك السابقة باقية كما هي ويمكنك متابعتها من لوحة حسابك. الأقسام السابقة محفوظة في صفحة الأقسام السابقة."],
  ];
  return (
    <section id="faq" className="scroll-mt-20 mx-auto max-w-4xl px-6 py-20">
      <h2 className="text-2xl font-bold text-charcoal md:text-3xl">أسئلة شائعة</h2>
      <div className="mt-8 divide-y divide-charcoal/10 border-y border-charcoal/10">
        {faq.map(([q, a]) => (
          <details key={q} className="group py-5">
            <summary className="cursor-pointer list-none font-semibold text-charcoal marker:hidden">{q}</summary>
            <div className="mt-3 text-sm leading-8 text-muted">{a}</div>
          </details>
        ))}
      </div>
    </section>
  );
}
