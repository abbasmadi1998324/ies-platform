import type { Metadata } from "next";
import { supportPhone } from "@/lib/market/nav";
import Link from "next/link";
import { Suspense } from "react";
import { Building2, FileSignature, HardHat, Inbox, Info, Send, Workflow } from "lucide-react";
import IconTile from "@/components/ui/IconTile";
import PageHeader from "@/components/ui/PageHeader";
import CommissionNote from "@/components/market/CommissionNote";

export const metadata: Metadata = {
  title: "الانضمام كمقدّم خدمة",
  description: "انضم إلى المنصة كمهندس مستقل أو كمكتب أو شركة هندسية: الشروط والخطوات والعمولة.",
  alternates: { canonical: "/join" },
};

export default function JoinPage() {
  return (
    <>
      <PageHeader crumbs={[{ label: "الرئيسية", href: "/" }, { label: "الانضمام كمقدّم خدمة" }]} title="الانضمام كمقدّم خدمة" description="المنصة سوق للخدمات الهندسية في العراق: يصلك الطلب، تقدم عرضك، ثم تتفق وتنفّذ وتسلّم العمل من مساحة عمل واحدة." />
      <div className="mx-auto max-w-5xl space-y-10 px-5 py-10 sm:px-6 md:py-12">
        {/* أزرار التسجيل أول الصفحة: لا يبحث المهندس عن طريق التسجيل */}
        <div className="flex flex-col gap-4 rounded-xl border border-khaki/60 bg-gold-soft/60 p-5 sm:flex-row sm:items-center sm:justify-between md:p-6" data-testid="join-top-cta">
          <div>
            <p className="font-head text-lg font-bold text-heading">ابدأ التسجيل الآن</p>
            <p className="mt-1 text-sm leading-6 text-muted">التسجيل مجاني، وتدفع عمولة فقط على الخدمات المكتملة عبر المنصة.</p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link href="/register?type=engineer" className="inline-flex min-h-11 items-center gap-2 rounded-btn bg-ies-gold px-5 text-sm font-semibold text-heading transition-colors hover:bg-ies-gold600 hover:text-heading">
              <HardHat aria-hidden className="size-4" />
              سجّل كمهندس
            </Link>
            <Link href="/register?type=company" className="inline-flex min-h-11 items-center gap-2 rounded-btn bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-strong hover:text-white">
              <Building2 aria-hidden className="size-4" />
              سجّل شركتك
            </Link>
          </div>
        </div>

        {/* كيف تعمل المنصة لمقدم الخدمة — من نص الصفحة نفسه */}
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="كيف تعمل المنصة لمقدم الخدمة">
          {[
            { icon: Inbox, t: "يصلك الطلب", d: "الطلبات المطابقة لخدماتك ومحافظتك بعد تفعيل ملفك." },
            { icon: Send, t: "تقدّم عرضك", d: "السعر والمدة والمخرجات والتعديلات المشمولة." },
            { icon: FileSignature, t: "تتفقان", d: "اتفاق مكتوب يوافق عليه الطرفان، وكل تعديل نسخة جديدة." },
            { icon: Workflow, t: "تنفّذ وتسلّم", d: "مراحل وتسليمات ومحادثة وملفات في مساحة عمل واحدة." },
          ].map((s, i) => (
            <li key={s.t} className="ies-card p-5">
              <div className="flex items-center justify-between">
                <IconTile icon={s.icon} size="sm" />
                <span className="text-xs font-bold text-muted">0{i + 1}</span>
              </div>
              <p className="mt-4 font-bold text-charcoal">{s.t}</p>
              <p className="mt-1 text-xs leading-6 text-muted">{s.d}</p>
            </li>
          ))}
        </ol>

        <p className="flex gap-2 border border-info/25 bg-info-soft p-4 text-sm leading-7 text-info rounded-lg">
          <Info aria-hidden className="mt-1 size-4 shrink-0" />
          التسجيل مفتوح الآن. يظهر ملفك للعموم بعد مراجعة الإدارة له. بعد التفعيل تصلك الطلبات المطابقة وتقدّم عروضك عليها. بعد قبول العرض يُعد الاتفاق وتُفتح مساحة العمل. الدفع الإلكتروني عبر المنصة لم يُفعَّل بعد.
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          <section id="engineer" className="flex scroll-mt-24 flex-col ies-card p-6 md:p-7">
            <IconTile icon={HardHat} size="lg" />
            <h2 className="mt-4 text-lg font-semibold text-heading">مهندس مستقل</h2>
            <ol className="mb-6 mt-5 space-y-3 text-sm leading-7 text-muted [counter-reset:s] [&>li]:relative [&>li]:ps-10 [&>li]:[counter-increment:s] [&>li]:before:absolute [&>li]:before:start-0 [&>li]:before:top-0.5 [&>li]:before:flex [&>li]:before:size-7 [&>li]:before:items-center [&>li]:before:justify-center [&>li]:before:rounded-full [&>li]:before:bg-gold-soft [&>li]:before:text-xs [&>li]:before:font-bold [&>li]:before:text-gold-ink [&>li]:before:ring-1 [&>li]:before:ring-khaki/60 [&>li]:before:content-[counter(s)]">
              <li>إنشاء حساب برقم الهاتف وكلمة مرور.</li>
              <li>استكمال الملف المهني: التخصص، المحافظة، الشهادة والخبرة، البرامج.</li>
              <li>اختيار خدمتين على الأقل من أقسام المنصة — لا يُفعَّل الملف قبل ذلك.</li>
              <li>رفع وثائق التحقق (هوية النقابة أو الشهادة). الخدمات الإنشائية وما يتطلب أهلية قانونية لا تظهر إلا بعد التحقق.</li>
            </ol>
            <Link href="/register?type=engineer" className="mt-auto inline-flex min-h-11 items-center justify-center self-start rounded-btn bg-ies-gold px-6 text-sm font-semibold text-heading transition-colors hover:bg-ies-gold600 hover:text-heading">
              سجّل كمهندس
            </Link>
          </section>
          <section id="company" className="flex scroll-mt-24 flex-col ies-card p-6 md:p-7">
            <IconTile icon={Building2} size="lg" />
            <h2 className="mt-4 text-lg font-semibold text-heading">مكتب أو شركة هندسية أو مقاولات</h2>
            <ol className="mb-6 mt-5 space-y-3 text-sm leading-7 text-muted [counter-reset:s] [&>li]:relative [&>li]:ps-10 [&>li]:[counter-increment:s] [&>li]:before:absolute [&>li]:before:start-0 [&>li]:before:top-0.5 [&>li]:before:flex [&>li]:before:size-7 [&>li]:before:items-center [&>li]:before:justify-center [&>li]:before:rounded-full [&>li]:before:bg-gold-soft [&>li]:before:text-xs [&>li]:before:font-bold [&>li]:before:text-gold-ink [&>li]:before:ring-1 [&>li]:before:ring-khaki/60 [&>li]:before:content-[counter(s)]">
              <li>حساب مدير الشركة، ثم ملف الشركة: النوع، التخصصات، المحافظة، الخدمات.</li>
              <li>إضافة أعضاء الفريق بأدوار: مدير مشاريع، مهندس، مسؤول طلبات، محاسب.</li>
              <li>رفع وثائق التسجيل للتحقق.</li>
            </ol>
            <Link href="/register?type=company" className="mt-auto inline-flex min-h-11 items-center justify-center self-start rounded-btn bg-primary px-6 text-sm font-semibold text-white transition-colors hover:bg-primary-strong hover:text-white">
              سجّل شركتك
            </Link>
          </section>
        </div>
        <section className="rounded-lg border border-khaki/70 bg-gold-soft p-6 text-sm leading-7 text-charcoal">
          <h2 className="mb-2 text-base font-semibold">العمولة</h2>
          <Suspense fallback={<span className="text-muted">…</span>}>
            <CommissionNote />
          </Suspense>
        </section>
        <p className="text-sm text-muted">
          للاستفسار: خدمة العملاء <a href={`tel:${supportPhone.tel}`} dir="ltr" className="font-label underline hover:text-charcoal">{supportPhone.display}</a>، أو صفحة <Link href="/about" className="underline hover:text-charcoal">عن المنصة</Link>.
        </p>
      </div>
    </>
  );
}
