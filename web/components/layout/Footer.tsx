import Link from "next/link";
import { MapPin } from "lucide-react";
import Logo from "@/components/ui/Logo";
import { navLinks, serviceHref, services } from "@/lib/data/services";

export default function Footer() {
  return (
    <footer className="print:hidden bg-charcoal text-white">
      <div className="mx-auto grid max-w-7xl gap-12 px-6 py-16 md:grid-cols-3">
        <div>
          <Logo tone="dark" />
          <p className="mt-6 max-w-xs text-sm leading-7 text-white/70">
            منصة للخدمات الهندسية وحلول البناء في العراق: حصر الكميات، مراجعة التصاميم، وثائق المناقصات، والتصميم.
          </p>
          <div className="mt-5 flex items-center gap-2 text-sm text-beige">
            <MapPin aria-hidden className="size-4" />
            البصرة، العراق
          </div>
        </div>

        <div>
          <div className="text-sm font-semibold text-gold">الخدمات</div>
          <ul className="mt-5 space-y-3 text-sm text-white/70">
            {services.map((service) => (
              <li key={service.number}>
                <Link href={serviceHref(service.slug)} className="transition-colors hover:text-white">
                  {service.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <div className="text-sm font-semibold text-gold">روابط</div>
          <ul className="mt-5 space-y-3 text-sm text-white/70">
            {navLinks.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="transition-colors hover:text-white">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-6 py-6 text-xs text-white/50 sm:flex-row">
          <p>© 2026 الحلول الهندسية — جميع الحقوق محفوظة</p>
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
