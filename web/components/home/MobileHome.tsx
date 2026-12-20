import Link from "next/link";
import { Suspense } from "react";
import {
  Boxes,
  Calculator,
  ChevronLeft,
  DraftingCompass,
  FileSearch,
  FileSignature,
  Layers,
  MessagesSquare,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { Greeting } from "@/components/layout/MobileSlots";

/**
 * الصفحة الرئيسية على الجوال (أقل من lg) — بأسلوب التطبيقات حسب المرجع المعتمد (ديسمبر 2026):
 * قسم كحلي برسم هندسي من الهوية (بلا صور) وتحية ← زرّان كبيران (أداة هندسية / طلب خدمة) يتداخلان مع الحافة ←
 * «أبرز الخدمات» شبكة 3×2 (كتابة سوداء وأيقونات بنية) ← بانر الأدوات الذكية. كل الروابط صفحات حقيقية في المنصة.
 * الكمبيوتر لا يتأثر: هذا القسم lg:hidden، والقسم الرئيسي للكمبيوتر يبقى كما هو.
 */

const SERVICES: { href: string; label: string; Icon: LucideIcon }[] = [
  { href: "/contracts", label: "إنشاء العقود", Icon: FileSignature },
  { href: "/services/design", label: "التصميم الهندسي", Icon: DraftingCompass },
  { href: "/quantities", label: "حصر الكميات", Icon: Boxes },
  { href: "/services/plan-review", label: "مراجعة التصاميم", Icon: FileSearch },
  { href: "/services/consulting", label: "الاستشارات الهندسية", Icon: MessagesSquare },
  { href: "/tools/cost", label: "حاسبة كلفة البناء", Icon: Calculator },
];

export default function MobileHome() {
  return (
    <section className="bg-alt pb-10 lg:hidden" aria-labelledby="m-hero-title" data-mobile-home>
      {/* ── القسم الكحلي: صورة البناية + التحية ── */}
      <div className="relative isolate overflow-hidden bg-[#0B2545] text-white">
        {/* خلفية هندسية بلا صور: شبكة مخطط خفيفة + توهج أزرق + هيكل إنشائي متساوي القياس من دليل الهوية (مسار ذهبي) + رمز IES شفاف */}
        <div
          aria-hidden
          className="absolute inset-0 -z-10 opacity-60 [background-image:linear-gradient(rgb(255_255_255/0.045)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/0.045)_1px,transparent_1px)] [background-size:28px_28px]"
        />
        <div aria-hidden className="absolute -end-24 -top-16 -z-10 size-[340px] rounded-full bg-[#1D4E89]/45 blur-3xl" />
        {/* eslint-disable-next-line @next/next/no-img-element -- رسم SVG ثابت من دليل الهوية */}
        <img
          src="/brand/visual/IES_iso-structure_navy.svg"
          alt=""
          aria-hidden
          fetchPriority="high"
          className="absolute -end-10 top-3 -z-10 w-[68%] max-w-[300px] opacity-90 [mask-image:linear-gradient(to_bottom,black_55%,transparent_96%)]"
        />
        {/* eslint-disable-next-line @next/next/no-img-element -- رمز الهوية */}
        <img src="/brand/logo/IES_mark_navy_reverse.svg" alt="" aria-hidden className="absolute -start-6 bottom-20 -z-10 w-40 opacity-[0.05]" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-24 bg-gradient-to-b from-transparent to-alt" />
        <div className="mx-auto max-w-lg px-5 pb-[118px] pt-7">
          <h1 id="m-hero-title" className="font-head text-[30px] font-bold leading-[1.45] [text-wrap:balance]">
            <Suspense fallback="مرحباً بك">
              <Greeting />
            </Suspense>
            <span className="block">شنو تحتاج اليوم؟</span>
          </h1>
          <p className="mt-2 max-w-[17rem] text-[13.5px] leading-6 text-[#C9D2DE]">مهندسون ومكاتب موثّقون، وأدوات هندسية تشتغل من موبايلك.</p>
        </div>
      </div>

      <div className="mx-auto max-w-lg px-4">
        {/* ── الزرّان الكبيران ── */}
        <div className="relative -mt-[92px] grid grid-cols-2 gap-3">
          <Link
            href="/tools"
            className="group flex min-h-[150px] flex-col items-center justify-center gap-3 rounded-[22px] bg-gradient-to-b from-[#B8915A] to-[#7E5C30] p-4 text-center text-white shadow-[0_18px_34px_-16px_rgb(94_68_34/0.9)] ring-1 ring-white/25 transition active:scale-[0.98]"
          >
            <Layers aria-hidden className="size-9" strokeWidth={1.6} />
            <span className="font-head text-[17px] font-bold leading-7">
              استخدم
              <br />
              أداة هندسية
            </span>
          </Link>
          <Link
            href="/services"
            className="group flex min-h-[150px] flex-col items-center justify-center gap-3 rounded-[22px] bg-gradient-to-b from-[#2563A8] to-[#13315C] p-4 text-center text-white shadow-[0_18px_34px_-16px_rgb(11_37_69/0.95)] ring-1 ring-white/20 transition active:scale-[0.98]"
          >
            <UsersRound aria-hidden className="size-9" strokeWidth={1.6} />
            <span className="font-head text-[17px] font-bold leading-7">
              اطلب خدمة
              <br />
              هندسية
            </span>
          </Link>
        </div>

        {/* ── أبرز الخدمات ── */}
        <h2 className="mt-9 font-head text-[19px] font-bold text-[#1A1A1A]">
          أبرز الخدمات
          <span aria-hidden className="mt-2 block h-[3px] w-14 rounded-full bg-[#B8915A]" />
        </h2>
        <ul className="mt-4 grid grid-cols-3 gap-2.5">
          {SERVICES.map(({ href, label, Icon }) => (
            <li key={href}>
              <Link
                href={href}
                className="flex h-full min-h-[112px] flex-col items-center justify-center gap-2.5 rounded-[18px] border border-line/70 bg-white px-1.5 py-3 text-center shadow-[0_6px_18px_-14px_rgb(11_37_69/0.45)] transition active:scale-[0.97] active:bg-beige-soft"
              >
                <Icon aria-hidden className="size-[30px] text-[#8B6332]" strokeWidth={1.6} />
                <span className="text-[13px] font-bold leading-5 text-[#1A1A1A]">{label}</span>
              </Link>
            </li>
          ))}
        </ul>

        {/* ── بانر الأدوات الذكية ── */}
        <Link
          href="/tools"
          className="relative mt-6 flex min-h-[132px] items-center overflow-hidden rounded-[22px] bg-[#0B2545] text-white shadow-[0_16px_30px_-18px_rgb(11_37_69/0.9)] transition active:scale-[0.99]"
        >
          <span
            aria-hidden
            className="absolute inset-0 opacity-70 [background-image:linear-gradient(rgb(255_255_255/0.05)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/0.05)_1px,transparent_1px)] [background-size:22px_22px]"
          />
          {/* eslint-disable-next-line @next/next/no-img-element -- رسم SVG ثابت من دليل الهوية */}
          <img src="/brand/visual/IES_iso-structure_navy.svg" alt="" aria-hidden loading="lazy" className="absolute -bottom-6 -end-6 w-[46%] max-w-[220px] opacity-95" />
          <span className="relative flex w-full items-center gap-3 px-5">
            <span className="font-head text-[17px] font-bold leading-8">
              أدوات ذكية
              <br />
              لحساب وتنظيم مشروعك
            </span>
            <span aria-hidden className="ms-auto me-[38%] flex size-9 shrink-0 items-center justify-center rounded-full bg-beige-light text-heading">
              <ChevronLeft className="size-5 ltr:rotate-180" strokeWidth={2.4} />
            </span>
          </span>
        </Link>
      </div>
    </section>
  );
}
