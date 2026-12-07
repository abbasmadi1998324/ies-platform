import Link from "next/link";
import Logo from "@/components/ui/Logo";
import { brand } from "@/lib/brand";
import { footerLinks } from "@/lib/market/nav";

/** تذييل سوق الخدمات (التذييل السابق محفوظ في git على الفرع main) */
export default function Footer() {
  return (
    <footer className="bg-charcoal text-white print:hidden">
      <div className="mx-auto grid max-w-7xl gap-12 px-6 py-16 md:grid-cols-4">
        <div className="md:col-span-2">
          <Logo tone="dark" />
          <p className="mt-6 max-w-md text-sm leading-7 text-white/70">{brand.description}</p>
          <p className="mt-4 max-w-md text-xs leading-6 text-white/50">
            المنصة وسيط ينظّم الطلب والاتفاق والتسليم والدفع، وتأخذ عمولة معلنة من قيمة الخدمة المكتملة والمدفوعة عبرها. الموافقة الإلكترونية لا تغني عن الاعتمادات
            والتراخيص التي يتطلبها القانون لبعض الأعمال.
          </p>
        </div>

        <div>
          <div className="text-sm font-semibold text-gold">المنصة</div>
          <ul className="mt-5 space-y-3 text-sm text-white/70">
            {footerLinks.platform.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="transition-colors hover:text-white">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <div className="text-sm font-semibold text-gold">روابط</div>
          <ul className="mt-5 space-y-3 text-sm text-white/70">
            {footerLinks.more.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="transition-colors hover:text-white">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-6 py-6 text-xs text-white/50 sm:flex-row">
          <p>
            © 2026 {brand.name} — {brand.country}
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
