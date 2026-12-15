"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createPortal } from "react-dom";
import { Suspense, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { BadgeCheck, Calculator, ChevronDown, Compass, FileSignature, LayoutGrid, ListChecks, Menu, Phone, Ruler, Search, X, type LucideIcon } from "lucide-react";
import { navBar, supportPhone, type BarItem, type NavItem } from "@/lib/market/nav";
import Logo from "@/components/ui/Logo";
import { brand } from "@/lib/brand";

const ICONS: Record<string, LucideIcon> = { BadgeCheck, Calculator, Compass, FileSignature, LayoutGrid, ListChecks, Ruler };

const isActive = (path: string | null, href: string) =>
  !!path && !href.includes("#") && (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));
const itemActive = (path: string | null, it: BarItem) =>
  isActive(path, it.href) && !(it.key === "tools" && !!path?.startsWith("/tools/prices")) ? true : (it.match ?? []).some((m) => isActive(path, m));

/**
 * ترويسة كل الصفحات (الهوية الرسمية) — ثلاثة أشرطة:
 * 1. شريط علوي صغير #081C36: اسم المنصة والبلد يميناً، ورقم خدمة العملاء يساراً.
 * 2. هيدر أبيض: الشعار، خانة البحث العامة، ثم منطقة الحساب (تُمرَّر من الخادم لأنها تعتمد على الجلسة).
 * 3. شريط قائمة كحلي #0B2545 بعرض الصفحة، ثابت أعلى الشاشة عند التمرير، وفي نهايته زر «اطلب خدمة» البيجي.
 * على الجوال: زر قائمة في الهيدر الأبيض يفتح لوحة كحلية كاملة.
 */
export default function Navbar({ account, prices }: { account: ReactNode; prices?: ReactNode }) {
  const [drawer, setDrawer] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <div className="on-blue bg-navy-deep text-xs text-on-deep print:hidden">
        <div className="mx-auto flex min-h-9 max-w-[1200px] items-center justify-between gap-4 px-5 sm:px-6">
          <p className="max-sm:hidden">
            {brand.fullName} <span aria-hidden className="mx-1.5 text-accent">|</span> {brand.country}
          </p>
          <p className="flex items-center gap-2">
            <Phone aria-hidden className="size-3.5 text-accent" />
            <span>خدمة العملاء:</span>
            <a href={`tel:${supportPhone.tel}`} dir="ltr" className="font-label font-medium tracking-wide underline-offset-4 hover:underline">
              {supportPhone.display}
            </a>
          </p>
        </div>
      </div>

      <div className="z-50 border-b border-line bg-page print:hidden max-lg:sticky max-lg:top-0">
        <div className="mx-auto flex min-h-[76px] max-w-[1200px] items-center justify-between gap-4 px-5 sm:px-6">
          <Logo />
          <form action="/search" method="get" role="search" className="relative hidden w-full max-w-sm lg:block">
            <label htmlFor="header-q" className="sr-only">
              البحث في المنصة
            </label>
            <input
              id="header-q"
              name="q"
              type="search"
              placeholder="ابحث عن خدمة أو مهندس أو شركة"
              className="w-full rounded-field border border-field bg-page py-2.5 ps-4 pe-12 text-sm text-ink placeholder:text-muted transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <button type="submit" className="absolute inset-y-0 end-0 flex w-11 items-center justify-center rounded-e-field text-primary hover:bg-sky" aria-label="بحث">
              <Search aria-hidden className="size-[18px]" />
            </button>
          </form>
          <div className="flex items-center gap-2">
            <div className="hidden sm:block">{account}</div>
            <button
              ref={toggleRef}
              type="button"
              onClick={() => setDrawer(true)}
              className="flex size-11 items-center justify-center rounded-btn border border-heading text-heading transition-colors hover:bg-heading hover:text-white lg:hidden"
              aria-label="فتح القائمة"
              aria-expanded={drawer}
              aria-haspopup="dialog"
            >
              <Menu aria-hidden className="size-5" />
            </button>
          </div>
        </div>
      </div>

      <div className="on-deep sticky top-0 z-50 hidden shadow-sm lg:block print:hidden" data-navbar>
        <div className="mx-auto flex max-w-[1200px] items-stretch justify-between gap-4 px-5 sm:px-6">
          <Suspense fallback={<BarNav path={null} prices={prices} />}>
            <ActiveBarNav prices={prices} />
          </Suspense>
          <div className="flex items-center py-2">
            <Link href="/services" className="inline-flex min-h-10 items-center whitespace-nowrap rounded-btn bg-beige-light px-5 font-head text-sm font-semibold text-heading transition-colors hover:bg-accent-hover">
              اطلب خدمة
            </Link>
          </div>
        </div>
      </div>

      {drawer && (
        <Suspense fallback={null}>
          <MobileDrawer
            account={account}
            prices={prices}
            onClose={() => {
              setDrawer(false);
              toggleRef.current?.focus();
            }}
          />
        </Suspense>
      )}
    </>
  );
}

function ActiveBarNav({ prices }: { prices?: ReactNode }) {
  return <BarNav path={usePathname()} prices={prices} />;
}

const barLink = (active: boolean) =>
  `relative flex min-h-[52px] items-center gap-1.5 whitespace-nowrap px-3.5 font-head text-[14.5px] font-semibold transition-colors after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:bg-beige-light after:transition-opacity xl:px-4 ${
    active ? "bg-blue-deep text-white after:opacity-100" : "text-on-deep hover:bg-blue-deep/70 after:opacity-0"
  }`;

/** رابط في شريط القائمة: العنصر الحالي بخلفية #13315C وخط سفلي #D9C3A0 بسماكة 3px */
export function BarLink({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className={barLink(active)}>
      {label}
    </Link>
  );
}

/** رابط يحدد حالته النشطة بنفسه (لرابط «أسعار المواد» المرسوم من الخادم) */
export function PathHeaderLink({ href, label }: { href: string; label: string }) {
  return <BarLink href={href} label={label} active={isActive(usePathname(), href)} />;
}

function BarNav({ path, prices }: { path: string | null; prices?: ReactNode }) {
  const render = (it: BarItem) =>
    it.menu ? <BarMenu key={it.key} item={it} active={itemActive(path, it)} path={path} /> : <BarLink key={it.key} href={it.href} label={it.label} active={itemActive(path, it)} />;
  return (
    <nav aria-label="القائمة الرئيسية" className="flex items-stretch">
      {navBar.before.map(render)}
      {prices}
      {navBar.after.map(render)}
    </nav>
  );
}

/** قائمة منسدلة: زر يفتح لوحة الروابط، وتُغلق بـ Escape أو بالنقر خارجها أو باختيار رابط */
function BarMenu({ item, active, path }: { item: BarItem; active: boolean; path: string | null }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    const onFocus = (e: FocusEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    document.addEventListener("focusin", onFocus);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("focusin", onFocus);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative flex">
      <button ref={btnRef} type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)} className={barLink(active)}>
        {item.label}
        <ChevronDown aria-hidden className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div id={id} className="absolute start-0 top-full z-50 w-[22rem] animate-fade-in rounded-b-lg border border-line bg-page p-2 text-ink shadow-pop" style={{ ["--c-focus" as string]: "var(--c-royal)", ["--c-accent" as string]: "var(--c-beige)" }}>
          <ul className="space-y-0.5">
            {item.menu!.map((m) => (
              <li key={m.href + m.label}>
                <MenuLink item={m} active={isActive(path, m.href)} onPick={() => setOpen(false)} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function MenuLink({ item, active, onPick }: { item: NavItem; active: boolean; onPick: () => void }) {
  const Icon = item.icon ? ICONS[item.icon] : undefined;
  return (
    <Link
      href={item.href}
      onClick={onPick}
      aria-current={active ? "page" : undefined}
      className={`group flex items-start gap-3 rounded-md p-3 transition-colors hover:bg-surface ${active ? "bg-sky" : ""}`}
    >
      {Icon && (
        <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-md bg-sky text-primary">
          <Icon className="size-[18px]" strokeWidth={1.6} />
        </span>
      )}
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-heading">{item.label}</span>
        {item.description && <span className="mt-0.5 block text-xs leading-5 text-muted">{item.description}</span>}
      </span>
    </Link>
  );
}

/** لوحة الجوال: كحلية بكامل الشاشة، تحبس التركيز، تقفل التمرير، وتُغلق بـ Escape أو عند اختيار رابط */
function MobileDrawer({ account, prices, onClose }: { account: ReactNode; prices?: ReactNode; onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const path = usePathname();
  const [openGroup, setOpenGroup] = useState<string | null>(() => navBar.before.find((g) => g.menu && itemActive(path, g))?.key ?? null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;
      const f = [...panelRef.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input,[tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const row = (active: boolean) =>
    `flex min-h-12 w-full items-center gap-3 rounded-md px-3 text-start font-head text-[15px] font-semibold transition-colors ${active ? "bg-blue-deep text-white shadow-[inset_-3px_0_0_var(--c-beige-light)]" : "text-on-deep hover:bg-blue-deep/70"}`;

  const render = (g: BarItem) => {
    const act = itemActive(path, g);
    if (!g.menu) {
      return (
        <Link key={g.key} href={g.href} aria-current={act ? "page" : undefined} className={row(act)}>
          {g.label}
        </Link>
      );
    }
    const expanded = openGroup === g.key;
    return (
      <div key={g.key}>
        <button type="button" aria-expanded={expanded} onClick={() => setOpenGroup(expanded ? null : g.key)} className={row(act)}>
          {g.label}
          <ChevronDown aria-hidden className={`ms-auto size-5 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`} />
        </button>
        {expanded && (
          <ul className="mt-1 space-y-0.5 border-s border-on-deep/20 ps-3 ms-3">
            {g.menu.map((m) => (
              <li key={m.href + m.label}>
                <Link href={m.href} aria-current={isActive(path, m.href) ? "page" : undefined} className="flex min-h-11 items-center rounded-md px-3 text-sm text-on-deep hover:bg-blue-deep/70 aria-[current=page]:font-semibold">
                  {m.label}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  };

  // يُرسم في body حتى يغطي الشاشة كاملة فوق الأشرطة الثابتة
  return createPortal(
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="on-deep fixed inset-0 z-[60] flex animate-fade-in flex-col lg:hidden"
      // إغلاق اللوحة عند اختيار أي رابط بداخلها
      onClick={(e) => (e.target as HTMLElement).closest("a") && onClose()}
    >
      <div className="flex min-h-[68px] shrink-0 items-center justify-between border-b border-on-deep/15 px-5">
        <h2 id={titleId} className="text-base font-semibold text-on-deep">
          القائمة
        </h2>
        <button
          type="button"
          data-autofocus
          onClick={onClose}
          className="flex size-11 items-center justify-center rounded-btn border border-on-deep/40 text-on-deep hover:bg-blue-deep"
          aria-label="إغلاق القائمة"
        >
          <X aria-hidden className="size-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-5">
        <form action="/search" method="get" role="search" className="relative">
          <label htmlFor="drawer-q" className="sr-only">
            البحث في المنصة
          </label>
          <input
            id="drawer-q"
            name="q"
            type="search"
            placeholder="ابحث عن خدمة أو مهندس أو شركة"
            className="w-full rounded-field border border-on-deep/40 bg-page py-3 ps-4 pe-12 text-base text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-beige-light"
          />
          <button type="submit" className="absolute inset-y-0 end-0 flex w-11 items-center justify-center rounded-e-field text-primary" aria-label="بحث">
            <Search aria-hidden className="size-[18px]" />
          </button>
        </form>

        <nav aria-label="قائمة الجوال" className="mt-5 space-y-1">
          {navBar.before.map(render)}
          <div className="[&>a]:min-h-12 [&>a]:rounded-md [&>a]:after:hidden">{prices}</div>
          {navBar.after.map(render)}
        </nav>
      </div>

      <div className="shrink-0 space-y-3 border-t border-on-deep/15 p-5">
        <Link href="/services" className="flex min-h-12 items-center justify-center rounded-btn bg-beige-light px-4 font-head text-sm font-semibold text-heading hover:bg-accent-hover">
          اطلب خدمة
        </Link>
        <div className="rounded-lg bg-page p-3 sm:hidden" style={{ ["--c-focus" as string]: "var(--c-royal)", ["--c-accent" as string]: "var(--c-beige)" }}>
          {account}
        </div>
      </div>
    </div>,
    document.body,
  );
}
