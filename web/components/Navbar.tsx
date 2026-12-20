"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createPortal } from "react-dom";
import { Suspense, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, BadgeCheck, Box, Briefcase, Building2, Calculator, ChevronDown, ChevronLeft, Compass, FileSearch, FileSignature, HardHat, House, Info, LayoutGrid, ListChecks, Menu, MessageCircle, MessagesSquare, PencilRuler, Phone, Plus, Ruler, Search, Users, Wallet, Wrench, X, type LucideIcon } from "lucide-react";
import { navBar, supportPhone, type BarItem, type NavItem } from "@/lib/market/nav";
import Logo from "@/components/ui/Logo";
import { brand } from "@/lib/brand";

const ICONS: Record<string, LucideIcon> = { BadgeCheck, Box, Briefcase, Building2, Calculator, HardHat, Compass, FileSearch, FileSignature, LayoutGrid, ListChecks, MessagesSquare, PencilRuler, Ruler, Wallet };
/** أيقونات عناصر القائمة الرئيسية في لوحة الجوال */
const GROUP_ICONS: Record<string, LucideIcon> = { home: House, services: LayoutGrid, tools: Wrench, network: Users, careers: Briefcase, about: Info, prices: Building2, providers: HardHat };
const waLink = (tel: string) => `https://wa.me/${tel.replace(/\D/g, "")}`;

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
          <p className="flex min-w-0 items-center gap-3">
            <span className="max-lg:hidden">
              {brand.fullName} <span aria-hidden className="mx-1.5 text-accent">|</span> {brand.country}
              <span aria-hidden className="mx-3 text-on-deep/30">•</span>
            </span>
            {/* دعوة المهندسين ظاهرة في كل الصفحات وعلى كل الشاشات */}
            <Link href="/join" className="inline-flex items-center gap-1.5 font-semibold text-accent underline-offset-4 hover:underline" data-testid="topbar-join">
              <HardHat aria-hidden className="size-3.5" />
              <span className="sm:hidden">مهندس؟ انضم كمقدّم خدمة</span>
              <span className="max-sm:hidden">مهندس أو مكتب أو شركة هندسية؟ انضم كمقدّم خدمة</span>
              <ArrowLeft aria-hidden className="size-3.5 ltr:rotate-180" />
            </Link>
          </p>
          <p className="flex shrink-0 items-center gap-2">
            <Phone aria-hidden className="size-3.5 text-accent" />
            <span className="max-sm:hidden">خدمة العملاء:</span>
            <a href={`tel:${supportPhone.tel}`} dir="ltr" className="font-label font-medium tracking-wide underline-offset-4 hover:underline">
              {supportPhone.display}
            </a>
          </p>
        </div>
      </div>

      <div className="z-50 border-b border-line bg-page/95 print:hidden max-lg:sticky max-lg:top-0 max-lg:shadow-[0_6px_20px_-14px_rgb(11_37_69/0.35)] max-lg:backdrop-blur-md">
        <div className="mx-auto flex min-h-[64px] max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6 lg:min-h-[76px]">
          <Logo />
          <form action="/search" method="get" role="search" className="relative hidden w-full max-w-[17rem] lg:block xl:max-w-sm">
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
              className="flex size-11 items-center justify-center rounded-xl bg-heading text-white shadow-[0_6px_16px_-8px_rgb(11_37_69/0.7)] transition active:scale-95 hover:bg-blue-deep lg:hidden"
              aria-label="فتح القائمة"
              aria-expanded={drawer}
              aria-haspopup="dialog"
            >
              <Menu aria-hidden className="size-[22px]" strokeWidth={2.2} />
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

      <Suspense fallback={<MobileTabBar path={null} onMore={() => setDrawer(true)} />}>
        <ActiveTabBar onMore={() => setDrawer(true)} />
      </Suspense>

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
  `relative flex min-h-[52px] items-center gap-1.5 whitespace-nowrap px-2.5 font-head text-[14px] font-semibold transition-colors after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:bg-beige-light after:transition-opacity xl:px-4 xl:text-[14.5px] ${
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

function ActiveTabBar({ onMore }: { onMore: () => void }) {
  return <MobileTabBar path={usePathname()} onMore={onMore} />;
}

/**
 * شريط التبويب السفلي للجوال (بأسلوب التطبيقات): الرئيسية · الأدوات · [اطلب خدمة] · الوظائف · المزيد.
 * ثابت أسفل الشاشة مع مراعاة حافة الأجهزة (safe-area)، ويُخفى على الشاشات الكبيرة وعند الطباعة.
 */
function MobileTabBar({ path, onMore }: { path: string | null; onMore: () => void }) {
  const tab = (active: boolean) =>
    `relative flex flex-1 flex-col items-center justify-center gap-1 pt-2 pb-1.5 text-[11px] font-semibold leading-none transition-colors ${active ? "text-heading" : "text-[#5A6473] hover:text-heading"}`;
  const dot = (active: boolean) => (active ? <span aria-hidden className="absolute top-0 h-[3px] w-8 rounded-b-full bg-accent-text" /> : null);
  const homeA = isActive(path, "/");
  const toolsA = ["/tools", "/quantities", "/contracts", "/plan-3d"].some((h) => isActive(path, h)) && !path?.startsWith("/tools/prices");
  const jobsA = isActive(path, "/careers");
  return (
    <nav
      aria-label="التنقل السريع"
      data-tabbar
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-page/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-16px_rgb(11_37_69/0.35)] backdrop-blur-md lg:hidden print:hidden"
    >
      <div className="mx-auto flex h-16 max-w-md items-stretch px-2">
        <Link href="/" aria-current={homeA ? "page" : undefined} className={tab(homeA)}>
          {dot(homeA)}
          <House aria-hidden className="size-[22px]" strokeWidth={homeA ? 2.3 : 1.8} />
          الرئيسية
        </Link>
        <Link href="/tools" aria-current={toolsA ? "page" : undefined} className={tab(toolsA)}>
          {dot(toolsA)}
          <Wrench aria-hidden className="size-[22px]" strokeWidth={toolsA ? 2.3 : 1.8} />
          الأدوات
        </Link>
        <div className="flex flex-1 items-start justify-center">
          <Link
            href="/services"
            aria-label="اطلب خدمة"
            className="-mt-5 flex flex-col items-center gap-1 text-[11px] font-bold leading-none text-heading"
          >
            <span className="flex size-14 items-center justify-center rounded-2xl bg-gradient-to-b from-[#13315C] to-[#0B2545] text-beige-light shadow-[0_10px_22px_-8px_rgb(11_37_69/0.75)] ring-4 ring-page transition active:scale-95">
              <Plus aria-hidden className="size-7" strokeWidth={2.4} />
            </span>
            اطلب خدمة
          </Link>
        </div>
        <Link href="/careers" aria-current={jobsA ? "page" : undefined} className={tab(jobsA)}>
          {dot(jobsA)}
          <Briefcase aria-hidden className="size-[22px]" strokeWidth={jobsA ? 2.3 : 1.8} />
          الوظائف
        </Link>
        <button type="button" onClick={onMore} className={tab(false)} aria-haspopup="dialog">
          <Menu aria-hidden className="size-[22px]" strokeWidth={1.8} />
          المزيد
        </button>
      </div>
    </nav>
  );
}

/** لوحة الجوال: لوحة جانبية كحلية تنزلق من اليمين فوق خلفية معتمة، تحبس التركيز، تقفل التمرير، وتُغلق بـ Escape أو عند اختيار رابط أو بالنقر خارجها */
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
    `group flex min-h-[56px] w-full items-center gap-3.5 rounded-xl px-3 text-start font-head text-[16px] font-bold transition-colors ${
      active ? "bg-white/[0.09] text-white ring-1 ring-beige-light/40" : "text-white hover:bg-white/[0.06]"
    }`;
  const tile = (active: boolean) =>
    `flex size-10 shrink-0 items-center justify-center rounded-lg transition-colors ${active ? "bg-beige-light text-heading" : "bg-white/[0.08] text-beige-light group-hover:bg-white/[0.12]"}`;

  const render = (g: BarItem) => {
    const act = itemActive(path, g);
    const Icon = GROUP_ICONS[g.key] ?? LayoutGrid;
    if (!g.menu) {
      return (
        <Link key={g.key} href={g.href} aria-current={act ? "page" : undefined} className={row(act)}>
          <span aria-hidden className={tile(act)}>
            <Icon className="size-5" strokeWidth={1.9} />
          </span>
          {g.label}
          <ChevronLeft aria-hidden className="ms-auto size-5 text-white/40 rtl:rotate-0 ltr:rotate-180" />
        </Link>
      );
    }
    const expanded = openGroup === g.key;
    return (
      <div key={g.key} className={expanded ? "rounded-2xl bg-white/[0.04] pb-2" : ""}>
        <button type="button" aria-expanded={expanded} onClick={() => setOpenGroup(expanded ? null : g.key)} className={row(act)}>
          <span aria-hidden className={tile(act)}>
            <Icon className="size-5" strokeWidth={1.9} />
          </span>
          {g.label}
          <span aria-hidden className={`ms-auto flex size-8 items-center justify-center rounded-full bg-white/[0.08] transition-transform duration-200 ${expanded ? "rotate-180" : ""}`}>
            <ChevronDown className="size-4" />
          </span>
        </button>
        {expanded && (
          <ul className="mt-1 space-y-1 px-2">
            {g.menu.map((m) => {
              const MI = m.icon ? ICONS[m.icon] : undefined;
              const on = isActive(path, m.href);
              return (
                <li key={m.href + m.label}>
                  <Link
                    href={m.href}
                    aria-current={on ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors ${on ? "bg-white text-heading" : "text-white hover:bg-white/[0.07]"}`}
                  >
                    {MI && (
                      <span aria-hidden className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${on ? "bg-sky text-royal" : "bg-[#0B2545] text-beige-light ring-1 ring-white/10"}`}>
                        <MI className="size-[18px]" strokeWidth={1.8} />
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="block text-[14.5px] font-semibold leading-6">{m.label}</span>
                      {m.description && <span className={`block truncate text-xs leading-5 ${on ? "text-[#4A5465]" : "text-[#C9D2DE]"}`}>{m.description}</span>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  };

  // يُرسم في body حتى يغطي الشاشة كاملة فوق الأشرطة الثابتة
  return createPortal(
    <div className="fixed inset-0 z-[60] lg:hidden" onClick={(e) => (e.target as HTMLElement).closest("a") && onClose()}>
      <button type="button" tabIndex={-1} aria-label="إغلاق القائمة" onClick={onClose} className="absolute inset-0 animate-fade-in bg-[#06142A]/60 backdrop-blur-[2px]" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="on-deep absolute inset-y-0 start-0 flex w-[min(90vw,400px)] animate-slide-in flex-col bg-gradient-to-b from-[#0B2545] via-[#0B2545] to-[#081C36] shadow-2xl"
      >
        <div className="flex min-h-[68px] shrink-0 items-center justify-between gap-3 px-5">
          <div className="min-w-0">
            <h2 id={titleId} className="truncate font-head text-[17px] font-bold leading-7 text-white">
              {brand.name}
            </h2>
            <p dir="ltr" className="truncate text-end font-label text-[11px] font-medium tracking-[0.02em] text-beige-light/90">
              {brand.latinName}
            </p>
          </div>
          <button
            type="button"
            data-autofocus
            onClick={onClose}
            className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/[0.08] text-white transition hover:bg-white/[0.14] active:scale-95"
            aria-label="إغلاق القائمة"
          >
            <X aria-hidden className="size-5" strokeWidth={2.2} />
          </button>
        </div>
        <div aria-hidden className="mx-5 h-px bg-gradient-to-l from-beige-light/70 via-white/15 to-transparent" />

        <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-5 pt-4 [scrollbar-width:thin] [scrollbar-color:rgb(255_255_255/0.2)_transparent]">
          <form action="/search" method="get" role="search" className="relative">
            <label htmlFor="drawer-q" className="sr-only">
              البحث في المنصة
            </label>
            <Search aria-hidden className="pointer-events-none absolute inset-y-0 start-4 my-auto size-[18px] text-[#5A6473]" />
            <input
              id="drawer-q"
              name="q"
              type="search"
              placeholder="ابحث عن خدمة أو مهندس أو شركة"
              className="w-full rounded-xl border-0 bg-white py-3.5 pe-4 ps-11 text-[15px] text-ink shadow-inner placeholder:text-[#6B7482] focus:outline-none focus:ring-2 focus:ring-beige-light"
            />
          </form>

          <div className="mt-5 rounded-2xl bg-white/[0.06] p-4 ring-1 ring-beige-light/30">
            <p className="flex items-center gap-2 font-head text-[15px] font-bold text-white">
              <HardHat aria-hidden className="size-5 text-beige-light" />
              إنت مهندس أو مكتب أو شركة؟
            </p>
            <p className="mt-1 text-[13px] leading-6 text-[#C9D2DE]">سجّل كمقدّم خدمة، وتصلك طلبات العملاء المطابقة لتخصصك ومحافظتك.</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Link href="/register?type=engineer" className="flex min-h-11 items-center justify-center rounded-xl bg-beige-light px-2 text-[13.5px] font-bold text-heading transition hover:bg-accent-hover">
                سجّل كمهندس
              </Link>
              <Link href="/register?type=company" className="flex min-h-11 items-center justify-center rounded-xl bg-white/[0.1] px-2 text-[13.5px] font-bold text-white ring-1 ring-white/15 transition hover:bg-white/[0.16]">
                سجّل شركتك
              </Link>
            </div>
            <Link href="/join" className="mt-2 flex items-center justify-center gap-1 text-[12.5px] font-semibold text-beige-light underline-offset-4 hover:underline">
              شلون تشتغل المنصة للمهندس؟
              <ArrowLeft aria-hidden className="size-3.5 ltr:rotate-180" />
            </Link>
          </div>

          <p className="mb-2 mt-6 px-3 text-[11px] font-bold tracking-wide text-beige-light">القائمة الرئيسية</p>
          <nav aria-label="قائمة الجوال" className="space-y-1.5">
            {navBar.before.map(render)}
            <div className="[&>a]:min-h-[56px] [&>a]:rounded-xl [&>a]:px-4 [&>a]:text-[16px] [&>a]:font-bold [&>a]:after:hidden">{prices}</div>
            {navBar.after.map(render)}
          </nav>

          <p className="mb-2 mt-6 px-3 text-[11px] font-bold tracking-wide text-beige-light">تواصل معنا</p>
          <div className="grid grid-cols-2 gap-2">
            <a href={`tel:${supportPhone.tel}`} className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-white/[0.08] px-3 text-sm font-semibold text-white ring-1 ring-white/10 transition hover:bg-white/[0.13]">
              <Phone aria-hidden className="size-4 text-beige-light" />
              اتصال
            </a>
            <a href={waLink(supportPhone.tel)} target="_blank" rel="noopener noreferrer" className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-white/[0.08] px-3 text-sm font-semibold text-white ring-1 ring-white/10 transition hover:bg-white/[0.13]">
              <MessageCircle aria-hidden className="size-4 text-beige-light" />
              واتساب
            </a>
          </div>
          <p dir="ltr" className="mt-2 text-center font-label text-sm font-semibold tracking-wider text-[#C9D2DE]">
            {supportPhone.display}
          </p>
        </div>

        <div className="shrink-0 space-y-3 border-t border-white/10 bg-[#081C36] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <Link href="/services" className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-beige-light px-4 font-head text-[15px] font-bold text-heading shadow-[0_10px_24px_-12px_rgb(217_195_160/0.8)] transition hover:bg-accent-hover active:scale-[0.99]">
            <Plus aria-hidden className="size-5" strokeWidth={2.4} />
            اطلب خدمة الآن
          </Link>
          <div className="rounded-xl bg-white p-3 sm:hidden" style={{ ["--c-focus" as string]: "var(--c-royal)", ["--c-accent" as string]: "var(--c-beige)" }}>
            {account}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
