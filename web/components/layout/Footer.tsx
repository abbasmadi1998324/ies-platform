import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import Logo from "@/components/ui/Logo";
import { brand } from "@/lib/brand";
import { footerLinks } from "@/lib/market/nav";
import { SECTORS } from "@/lib/ui/sectors";

/** تذييل المنصة. الأقسام من سجل lib/ui/sectors — غير المطلق يظهر «قريباً» */
export default function Footer() {
  return (
    <footer className="relative overflow-hidden border-t border-line bg-white text-ink print:hidden">
      
      {/* شريط الدعوة: روابط حقيقية فقط. داخل لوحات التحكم يظهر الشريط السفلي المختصر فقط */}
      <div className="relative border-b border-line bg-ies-ivory dash:hidden">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-10 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xl font-bold text-primary md:text-2xl">لديك مشروع هندسي؟</p>
            <p className="mt-2 text-sm leading-7 text-muted">اطلب الخدمة، واستلم عروضاً من مهندسين وشركات، وقارن قبل أن تقرر.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/services" className="inline-flex min-h-11 items-center gap-2 rounded-sm bg-ies-gold px-5 text-sm font-semibold text-ies-charcoal transition-colors hover:bg-ies-gold600">
              اطلب خدمة هندسية
              <ArrowLeft aria-hidden className="size-4 ltr:rotate-180" />
            </Link>
            <Link href="/join" className="inline-flex min-h-11 items-center rounded-sm border border-ies-line-strong bg-white px-5 text-sm font-semibold text-ies-ink transition-colors hover:border-ies-gray400 hover:bg-ies-paper">
              انضم كمقدم خدمة
            </Link>
          </div>
        </div>
      </div>

      <div className="relative mx-auto grid max-w-7xl gap-x-10 gap-y-12 px-5 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-12 dash:hidden">
        <div className="sm:col-span-2 lg:col-span-4">
          <Logo />
          <p className="mt-6 max-w-md text-sm leading-7 text-muted">{brand.description}</p>
          <p className="mt-4 max-w-md text-xs leading-6 text-gray">
            المنصة وسيط ينظّم الطلب والعروض والاتفاق والتسليم، وتأخذ عمولة معلنة من قيمة الخدمة المكتملة. الدفع الإلكتروني عبر المنصة لم يُفعَّل بعد. الموافقة الإلكترونية لا تغني عن
            الاعتمادات والتراخيص التي يتطلبها القانون لبعض الأعمال.
          </p>
        </div>

        <FooterCol title="أقسام المنصة" className="lg:col-span-3">
          {SECTORS.map((s) => (
            <li key={s.key}>
              <Link href={s.href} className="inline-flex items-center gap-2 transition-colors hover:text-primary">
                {s.name}
                {s.status === "soon" && <span className="rounded-full border border-dashed border-gray/40 px-2 text-[11px] leading-5 text-muted">قريباً</span>}
              </Link>
            </li>
          ))}
        </FooterCol>

        <FooterCol title="السوق الهندسي" className="lg:col-span-2">
          {footerLinks.platform.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="transition-colors hover:text-primary">
                {l.label}
              </Link>
            </li>
          ))}
        </FooterCol>

        <FooterCol title="المساعدة" className="lg:col-span-3">
          {footerLinks.more.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="transition-colors hover:text-primary">
                {l.label}
              </Link>
            </li>
          ))}
          <li>
            <Link href="/join" className="transition-colors hover:text-primary">
              انضم كمقدم خدمة
            </Link>
          </li>
        </FooterCol>
      </div>

      <div className="relative border-t border-line dash:border-0">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-5 py-6 text-xs text-muted sm:flex-row sm:px-6 dash:py-4">
          <p>
            © 2026 <span dir="ltr" className="tracking-wide">{brand.short} — {brand.latinName}</span> · {brand.name} — {brand.country}
          </p>
          <div className="flex items-center gap-5">
            <Link href="/terms" className="transition-colors hover:text-primary">
              شروط الاستخدام
            </Link>
            <Link href="/privacy" className="transition-colors hover:text-primary">
              سياسة الخصوصية
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, className = "", children }: { title: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={className}>
      <h2 className="text-sm font-semibold text-primary">{title}</h2>
      <ul className="mt-5 space-y-3 text-sm text-ink/80">{children}</ul>
    </div>
  );
}
