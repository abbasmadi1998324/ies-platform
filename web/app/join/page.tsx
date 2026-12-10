import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Building2, HardHat, Info } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import CommissionNote from "@/components/market/CommissionNote";

export const metadata: Metadata = {
  title: "انضم كمقدم خدمة",
  description: "انضم إلى المنصة كمهندس مستقل أو كمكتب أو شركة هندسية: الشروط والخطوات والعمولة.",
  alternates: { canonical: "/join" },
};

export default function JoinPage() {
  return (
    <>
      <PageHeader crumbs={[{ label: "الرئيسية", href: "/" }, { label: "انضم كمقدم خدمة" }]} title="انضم كمقدم خدمة" description="المنصة سوق للخدمات الهندسية في العراق: يصلك الطلب، تقدم عرضك، ثم تتفق وتنفّذ وتسلّم العمل من مساحة عمل واحدة." />
      <div className="mx-auto max-w-5xl space-y-8 px-6 py-10">
        <p className="flex gap-2 border border-info/25 bg-info-soft p-4 text-sm leading-7 text-info">
          <Info aria-hidden className="mt-1 size-4 shrink-0" />
          التسجيل مفتوح الآن. يظهر ملفك للعموم بعد مراجعة الإدارة له. بعد التفعيل تصلك الطلبات المطابقة وتقدّم عروضك عليها. بعد قبول العرض يُعد الاتفاق وتُفتح مساحة العمل. الدفع الإلكتروني عبر المنصة لم يُفعَّل بعد.
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          <section id="engineer" className="scroll-mt-24 border border-charcoal/10 bg-white p-6">
            <HardHat aria-hidden className="size-7 text-gold-ink" />
            <h2 className="mt-3 text-lg font-bold text-charcoal">مهندس مستقل</h2>
            <ol className="mt-4 list-decimal space-y-2 pr-5 text-sm leading-7 text-muted">
              <li>إنشاء حساب برقم الهاتف وكلمة مرور.</li>
              <li>استكمال الملف المهني: التخصص، المحافظة، الشهادة والخبرة، البرامج.</li>
              <li>اختيار خدمتين على الأقل من أقسام المنصة — لا يُفعَّل الملف قبل ذلك.</li>
              <li>رفع وثائق التحقق (هوية النقابة أو الشهادة). الخدمات الإنشائية وما يتطلب أهلية قانونية لا تظهر إلا بعد التحقق.</li>
            </ol>
            <Link href="/register?type=engineer" className="mt-5 inline-flex bg-gold px-5 py-2.5 text-sm font-semibold text-charcoal hover:bg-charcoal hover:text-white">
              سجّل كمهندس
            </Link>
          </section>
          <section id="company" className="scroll-mt-24 border border-charcoal/10 bg-white p-6">
            <Building2 aria-hidden className="size-7 text-gold-ink" />
            <h2 className="mt-3 text-lg font-bold text-charcoal">مكتب أو شركة هندسية أو مقاولات</h2>
            <ol className="mt-4 list-decimal space-y-2 pr-5 text-sm leading-7 text-muted">
              <li>حساب مدير الشركة، ثم ملف الشركة: النوع، التخصصات، المحافظة، الخدمات.</li>
              <li>إضافة أعضاء الفريق بأدوار: مدير مشاريع، مهندس، مسؤول طلبات، محاسب.</li>
              <li>رفع وثائق التسجيل للتحقق.</li>
            </ol>
            <Link href="/register?type=company" className="mt-5 inline-flex bg-gold px-5 py-2.5 text-sm font-semibold text-charcoal hover:bg-charcoal hover:text-white">
              سجّل شركتك
            </Link>
          </section>
        </div>
        <section className="border border-charcoal/10 bg-white p-6 text-sm leading-7 text-charcoal">
          <h2 className="mb-2 text-base font-bold">العمولة</h2>
          <Suspense fallback={<span className="text-muted">…</span>}>
            <CommissionNote />
          </Suspense>
        </section>
        <p className="text-sm text-muted">
          لديك سؤال؟ <Link href="/#faq" className="underline hover:text-charcoal">الأسئلة الشائعة</Link>
        </p>
      </div>
    </>
  );
}
