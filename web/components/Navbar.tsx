"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Menu, X } from "lucide-react";
import { navLinks } from "@/lib/data/services";
import Logo from "@/components/ui/Logo";

/** الشريط العلوي. منطقة الحساب تُمرَّر من الخادم لأنها تعتمد على الجلسة */
export default function Navbar({ account }: { account: ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-charcoal/10 bg-white/95 backdrop-blur print:hidden">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-3.5">
        <Logo />

        <nav className="hidden items-center gap-8 lg:flex" aria-label="القائمة الرئيسية">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="relative py-2 text-sm font-medium text-muted transition-colors hover:text-charcoal after:absolute after:bottom-0 after:start-0 after:h-px after:w-0 after:bg-gold after:transition-all hover:after:w-full"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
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
          className="border-t border-charcoal/10 bg-white px-6 pb-6 lg:hidden"
          aria-label="قائمة الجوال"
          // إغلاق القائمة عند اختيار أي رابط بداخلها
          onClick={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)}
        >
          {navLinks.map((link) => (
            <Link key={link.href} href={link.href} className="block border-b border-charcoal/5 py-4 text-sm font-medium text-charcoal">
              {link.label}
            </Link>
          ))}
          <div className="mt-5 sm:hidden">{account}</div>
        </nav>
      )}
    </header>
  );
}
