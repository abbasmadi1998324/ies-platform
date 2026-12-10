import Link from "next/link";
import Logo from "@/components/ui/Logo";
import { brand } from "@/lib/brand";
import { footerLinks } from "@/lib/market/nav";
import { SECTORS } from "@/lib/ui/sectors";

/** تذييل المنصة (التذييل السابق محفوظ في git). الأقسام من سجل lib/ui/sectors — غير المطلق يظهر «قريباً» */
export default function Footer() {
  return (
    <footer className="blueprint-grid-dark bg-charcoal text-white print:hidden">
      <div className="mx-auto grid max-w-7xl gap-x-10 gap-y-12 px-6 py-16 sm:grid-cols-2 lg:grid-cols-12">
        <div className="sm:col-span-2 lg:col-span-4">
          <Logo tone="dark" />
          <p className="mt-6 max-w-md text-sm leading-7 text-white/75">{brand.description}</p>
          <p className="mt-4 max-w-md text-xs leading-6 text-white/60">
            المنصة وسيط ينظّم الطلب والعروض والاتفاق والتسليم، وتأخذ عمولة معلنة من قيمة الخدمة المكتملة. الدفع الإلكتروني عبر المنصة لم يُفعَّل بعد. الموافقة الإلكترونية لا تغني عن
            الاعتمادات والتراخيص التي يتطلبها القانون لبعض الأعمال.
          </p>
        </div>

        <FooterCol title="أقسام المنصة" className="lg:col-span-3">
          {SECTORS.map((s) => (
            <li key={s.key}>
              <Link href={s.href} className="inline-flex items-center gap-2 transition-colors hover:text-white">
                {s.name}
                {s.status === "soon" && <span className="border border-white/20 px-1.5 text-xs text-white/55">قريباً</span>}
              </Link>
            </li>
          ))}
        </FooterCol>

        <FooterCol title="السوق الهندسي" className="lg:col-span-2">
          {footerLinks.platform.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="transition-colors hover:text-white">
                {l.label}
              </Link>
            </li>
          ))}
        </FooterCol>

        <FooterCol title="المساعدة" className="lg:col-span-3">
          {footerLinks.more.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="transition-colors hover:text-white">
                {l.label}
              </Link>
            </li>
          ))}
          <li>
            <Link href="/join" className="transition-colors hover:text-white">
              انضم كمقدم خدمة
            </Link>
          </li>
        </FooterCol>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-6 py-6 text-xs text-white/60 sm:flex-row">
          <p>
            © 2026 <span dir="ltr">{brand.short} — {brand.latinName}</span> · {brand.name} — {brand.country}
          </p>
          <div className="flex items-center gap-5">
            <Link href="/terms" className="hover:text-white">
              شروط الاستخدام
            </Link>
            <Link href="/privacy" className="hover:text-white">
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
      <h2 className="text-sm font-semibold text-gold">{title}</h2>
      <ul className="mt-5 space-y-3 text-sm text-white/75">{children}</ul>
    </div>
  );
}
