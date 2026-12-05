"use client";

import Link from "next/link";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { navLinks } from "@/lib/data/services";
import Logo from "@/components/ui/Logo";

export default function Navbar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-charcoal/10 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
        <Logo />

        <nav className="hidden items-center gap-9 lg:flex" aria-label="القائمة الرئيسية">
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

        <Link
          href="/#contact"
          className="hidden rounded-sm bg-charcoal px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-gold hover:text-charcoal lg:block"
        >
          ابدأ الآن
        </Link>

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

      {open && (
        <nav className="border-t border-charcoal/10 bg-white px-6 pb-6 lg:hidden" aria-label="قائمة الجوال">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className="block border-b border-charcoal/5 py-4 text-sm font-medium text-charcoal"
            >
              {link.label}
            </Link>
          ))}
          <Link
            href="/#contact"
            onClick={() => setOpen(false)}
            className="mt-5 block rounded-sm bg-charcoal p-3.5 text-center text-sm font-semibold text-white"
          >
            ابدأ الآن
          </Link>
        </nav>
      )}
    </header>
  );
}
