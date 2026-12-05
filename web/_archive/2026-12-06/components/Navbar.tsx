"use client";

import Link from "next/link";
import { useState } from "react";

const links = [
  { label: "الرئيسية", href: "/" },
  { label: "الخدمات", href: "/#services" },
  { label: "كيف تعمل المنصة", href: "/#how-it-works" },
  { label: "عن المنصة", href: "/#about" },
  { label: "تواصل معنا", href: "/#contact" },
];

export default function Navbar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-[#c6a66b]/20 bg-[#101c2c]/95 text-white backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
        <Link href="/" className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#c6a66b]/50 text-xl font-bold text-[#d8bd87]">
            هـ
          </div>
          <div>
            <div className="text-lg font-bold tracking-wide">الحلول الهندسية وخدمات البناء  </div>
            <div className="text-[10px] tracking-[3px] text-[#c6a66b]">
              ENGINEERING SOLUTIONS
            </div>
          </div>
        </Link>

        <nav className="hidden items-center gap-8 md:flex">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-sm text-slate-300 transition hover:text-[#d8bd87]"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <Link
          href="/login"
          className="hidden rounded-lg bg-[#c6a66b] px-6 py-3 text-sm font-bold text-[#101c2c] transition hover:bg-[#dfc895] md:block"
        >
          ابدأ الآن
        </Link>

        <button
          onClick={() => setOpen(!open)}
          className="rounded-lg border border-[#c6a66b]/40 px-3 py-2 text-xl md:hidden"
          aria-label="فتح القائمة"
        >
          {open ? "×" : "☰"}
        </button>
      </div>

      {open && (
        <nav className="border-t border-white/10 bg-[#101c2c] px-6 py-4 md:hidden">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className="block border-b border-white/10 py-4 text-sm text-slate-200"
            >
              {link.label}
            </Link>
          ))}
          <Link
            href="/login"
            className="mt-4 block rounded-lg bg-[#c6a66b] p-3 text-center font-bold text-[#101c2c]"
          >
            ابدأ الآن
          </Link>
        </nav>
      )}
    </header>
  );
}