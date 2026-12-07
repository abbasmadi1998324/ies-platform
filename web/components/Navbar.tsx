"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { Menu, Search, X } from "lucide-react";
import { marketNav } from "@/lib/market/nav";
import Logo from "@/components/ui/Logo";

/** الشريط العلوي لسوق الخدمات. منطقة الحساب تُمرَّر من الخادم لأنها تعتمد على الجلسة */
export default function Navbar({ account }: { account: ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-charcoal/10 bg-white/95 backdrop-blur print:hidden">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Logo />

        <nav className="hidden items-center gap-7 lg:flex" aria-label="القائمة الرئيسية">
          {/* المسار الحالي متاح وقت التشغيل فقط؛ تظهر الروابط بلا تمييز حتى يصل */}
          <Suspense fallback={<NavLinks path={null} />}>
            <ActiveNavLinks />
          </Suspense>
        </nav>

        <div className="flex items-center gap-2">
          <Link href="/search" className="hidden rounded-sm p-2 text-muted hover:text-charcoal sm:block" aria-label="البحث">
            <Search className="size-5" />
          </Link>
          <Link
            href="/services"
            className="hidden items-center rounded-sm bg-gold px-4 py-2.5 text-sm font-semibold text-charcoal transition-colors hover:bg-gold/90 md:inline-flex"
          >
            اطلب خدمة هندسية
          </Link>
          <div className="hidden sm:block">{account}</div>
          <button
            type="button"
            onClick={() => setOpen(!open)}
            className="rounded-sm border border-charcoal/15 p-2 text-charcoal lg:hidden"
            aria-label={open ? "إغلاق القائمة" : "فتح القائمة"}
            aria-expanded={open}
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {open && (
        <nav
          className="border-t border-charcoal/10 bg-white px-4 pb-6 sm:px-6 lg:hidden"
          aria-label="قائمة الجوال"
          // إغلاق القائمة عند اختيار أي رابط بداخلها
          onClick={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)}
        >
          {marketNav.map((link) => (
            <Link key={link.href} href={link.href} className="block border-b border-charcoal/5 py-4 text-sm font-medium text-charcoal">
              {link.label}
            </Link>
          ))}
          <Link href="/search" className="block border-b border-charcoal/5 py-4 text-sm font-medium text-charcoal">
            البحث
          </Link>
          <Link href="/services" className="mt-5 flex justify-center rounded-sm bg-gold px-4 py-3 text-sm font-semibold text-charcoal">
            اطلب خدمة هندسية
          </Link>
          <div className="mt-4 sm:hidden">{account}</div>
        </nav>
      )}
    </header>
  );
}

function ActiveNavLinks() {
  return <NavLinks path={usePathname()} />;
}

function NavLinks({ path }: { path: string | null }) {
  const active = (href: string) => !!path && !href.includes("#") && (path === href || path.startsWith(href + "/"));
  return marketNav.map((link) => (
    <Link
      key={link.href}
      href={link.href}
      aria-current={active(link.href) ? "page" : undefined}
      className={`relative py-2 text-sm font-medium transition-colors hover:text-charcoal after:absolute after:bottom-0 after:start-0 after:h-px after:bg-gold after:transition-all hover:after:w-full ${
        active(link.href) ? "text-charcoal after:w-full" : "text-muted after:w-0"
      }`}
    >
      {link.label}
    </Link>
  ));
}
