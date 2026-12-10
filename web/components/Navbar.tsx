"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createPortal } from "react-dom";
import { Suspense, useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  BadgeCheck,
  Briefcase,
  Building2,
  Calculator,
  ChevronDown,
  Compass,
  FileSignature,
  GraduationCap,
  LayoutGrid,
  Library,
  ListChecks,
  Menu,
  Plus,
  Ruler,
  Search,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { mainNav, type NavGroup, type NavItem } from "@/lib/market/nav";
import Logo from "@/components/ui/Logo";

const ICONS: Record<string, LucideIcon> = { BadgeCheck, Briefcase, Building2, Calculator, Compass, FileSignature, GraduationCap, LayoutGrid, Library, ListChecks, Ruler, UserRound };

const isActive = (path: string | null, href: string) => !!path && !href.includes("#") && (path === href || path.startsWith(href + "/"));
const groupActive = (path: string | null, g: NavGroup) => isActive(path, g.href) || g.items.some((i) => isActive(path, i.href));

/**
 * الشريط العلوي. منطقة الحساب تُمرَّر من الخادم لأنها تعتمد على الجلسة.
 * القوائم المنسدلة ودرج الجوال لا تُرسم في الصفحة إلا عند فتحها.
 */
export default function Navbar({ account }: { account: ReactNode }) {
  const [drawer, setDrawer] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  return (
    <header className="sticky top-0 z-50 border-b border-charcoal/10 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85 print:hidden">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 xl:h-[72px]">
        <Logo latin="wide" />

        <Suspense fallback={<DesktopNav path={null} />}>
          <ActiveDesktopNav />
        </Suspense>

        <div className="flex items-center gap-2">
          <Link
            href="/search"
            className="hidden size-10 items-center justify-center rounded-sm text-muted transition-colors hover:bg-sand hover:text-charcoal sm:flex"
            aria-label="البحث"
          >
            <Search aria-hidden className="size-5" />
          </Link>
          {/* ظاهر بكل العروض: أيقونة على الجوال والأجهزة الصغيرة، «اطلب خدمة» من md، والعنوان الكامل حين تتسع المساحة */}
          <Link
            href="/services"
            className="inline-flex min-h-10 min-w-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-sm bg-gold px-2.5 text-sm font-semibold text-charcoal transition-colors hover:bg-charcoal hover:text-white md:px-3.5"
          >
            <Plus aria-hidden className="size-4 shrink-0" />
            <span className="max-md:sr-only">
              اطلب خدمة
              <span className="hidden 2xl:inline [header:not(:has(a[href='/notifications']))_&]:lg:inline"> هندسية</span>
            </span>
          </Link>
          <div className="hidden sm:block">{account}</div>
          <button
            ref={toggleRef}
            type="button"
            onClick={() => setDrawer(true)}
            className="flex size-10 items-center justify-center rounded-sm border border-charcoal/15 text-charcoal transition-colors hover:border-charcoal xl:hidden"
            aria-label="فتح القائمة"
            aria-expanded={drawer}
            aria-haspopup="dialog"
          >
            <Menu aria-hidden className="size-5" />
          </button>
        </div>
      </div>

      {drawer && (
        <Suspense fallback={null}>
          <MobileDrawer
            account={account}
            onClose={() => {
              setDrawer(false);
              toggleRef.current?.focus();
            }}
          />
        </Suspense>
      )}
    </header>
  );
}

function ActiveDesktopNav() {
  return <DesktopNav path={usePathname()} />;
}

/** القائمة الرئيسية على الشاشات الكبيرة: مجموعات تُفتح بالنقر، تُغلق بـ Escape أو النقر خارجها */
function DesktopNav({ path }: { path: string | null }) {
  const [open, setOpen] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({});

  const close = useCallback((focusKey?: string) => {
    setOpen(null);
    if (focusKey) buttons.current[focusKey]?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close(open);
    const onDown = (e: PointerEvent) => !navRef.current?.contains(e.target as Node) && close();
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open, close]);

  // إغلاق القائمة عند الانتقال إلى صفحة أخرى
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) {
    setLastPath(path);
    setOpen(null);
  }

  return (
    <nav ref={navRef} className="hidden items-center gap-0.5 xl:flex" aria-label="القائمة الرئيسية">
      {mainNav.map((g) => {
        const expanded = open === g.key;
        const active = groupActive(path, g);
        return (
          <div key={g.key} className="relative">
            <button
              ref={(el) => {
                buttons.current[g.key] = el;
              }}
              type="button"
              aria-expanded={expanded}
              aria-controls={`menu-${g.key}`}
              onClick={() => setOpen(expanded ? null : g.key)}
              className={`relative flex min-h-10 items-center gap-1 whitespace-nowrap rounded-sm px-2.5 text-sm font-medium transition-colors after:absolute after:inset-x-2.5 after:-bottom-4 after:h-0.5 after:bg-gold after:transition-opacity hover:text-charcoal ${
                active ? "text-charcoal after:opacity-100" : "text-muted after:opacity-0"
              } ${expanded ? "bg-sand text-charcoal" : ""}`}
            >
              {g.label}
              <ChevronDown aria-hidden className={`size-4 transition-transform ${expanded ? "rotate-180" : ""}`} />
            </button>
            {expanded && <MenuPanel group={g} path={path} onPick={() => close()} />}
          </div>
        );
      })}
    </nav>
  );
}

function MenuPanel({ group, path, onPick }: { group: NavGroup; path: string | null; onPick: () => void }) {
  const wide = group.items.length > 2;
  return (
    <div
      id={`menu-${group.key}`}
      className={`absolute start-0 top-[calc(100%+12px)] animate-fade-in border border-line bg-white p-2 shadow-pop ${wide ? "w-[560px]" : "w-[360px]"}`}
    >
      <ul className={`grid gap-1 ${wide ? "grid-cols-2" : ""}`}>
        {group.items.map((item) => (
          <li key={item.href + item.label}>
            <MenuLink item={item} active={isActive(path, item.href)} onPick={onPick} />
          </li>
        ))}
      </ul>
      {group.footer && (
        <Link
          href={group.footer.href}
          onClick={onPick}
          className="mt-2 flex items-center justify-between border-t border-line px-3 pb-1 pt-3 text-sm font-semibold text-charcoal hover:text-gold-ink"
        >
          {group.footer.label}
          <span aria-hidden>←</span>
        </Link>
      )}
    </div>
  );
}

function MenuLink({ item, active, onPick }: { item: NavItem; active: boolean; onPick: () => void }) {
  const Icon = item.icon ? ICONS[item.icon] : undefined;
  const soon = item.status === "soon";
  return (
    <Link
      href={item.href}
      onClick={onPick}
      aria-current={active ? "page" : undefined}
      className={`group flex items-start gap-3 rounded-sm p-3 transition-colors hover:bg-sand ${active ? "bg-sand" : ""}`}
    >
      {Icon && (
        <span
          aria-hidden
          className={`flex size-9 shrink-0 items-center justify-center rounded-sm ${soon ? "border border-dashed border-charcoal/25 text-muted" : "bg-charcoal text-gold"}`}
        >
          <Icon className="size-4" strokeWidth={1.75} />
        </span>
      )}
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-charcoal">
          {item.label}
          {item.status === "soon" && <span className="border border-dashed border-charcoal/25 px-1.5 text-xs font-medium text-muted">قريباً</span>}
          {item.status === "partial" && <span className="border border-gold/50 bg-gold-soft px-1.5 text-xs font-medium text-gold-ink-strong">جزئياً</span>}
        </span>
        {item.description && <span className="mt-0.5 block text-xs leading-5 text-muted">{item.description}</span>}
      </span>
    </Link>
  );
}

/** درج الجوال: نافذة حوارية تحبس التركيز، تقفل التمرير، وتُغلق بـ Escape أو بالخلفية أو عند اختيار رابط */
function MobileDrawer({ account, onClose }: { account: ReactNode; onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const path = usePathname();
  const [openGroup, setOpenGroup] = useState<string | null>(() => mainNav.find((g) => groupActive(path, g))?.key ?? "tools");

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

  // يُرسم في body: الشريط العلوي يستخدم backdrop-blur الذي يحبس العناصر الثابتة داخل حدوده
  return createPortal(
    <div className="fixed inset-0 z-[60] xl:hidden">
      <div className="absolute inset-0 animate-fade-in bg-charcoal/40" aria-hidden onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="absolute inset-y-0 start-0 flex w-[min(92vw,380px)] animate-slide-in flex-col bg-white shadow-pop"
        // إغلاق الدرج عند اختيار أي رابط بداخله
        onClick={(e) => (e.target as HTMLElement).closest("a") && onClose()}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-4">
          <h2 id={titleId} className="text-base font-bold text-charcoal">
            القائمة
          </h2>
          <button
            type="button"
            data-autofocus
            onClick={onClose}
            className="flex size-10 items-center justify-center rounded-sm border border-charcoal/15 text-charcoal"
            aria-label="إغلاق القائمة"
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4">
          <form action="/search" method="get" role="search" className="relative">
            <label htmlFor="drawer-q" className="sr-only">
              ابحث عن خدمة أو مهندس
            </label>
            <Search aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted" />
            <input
              id="drawer-q"
              name="q"
              placeholder="ابحث عن خدمة أو مهندس"
              className="w-full rounded-sm border border-charcoal/15 bg-white py-3 pr-10 pl-3 text-base focus:border-gold focus:outline-none"
            />
          </form>

          <nav aria-label="قائمة الجوال" className="mt-4 divide-y divide-line border-y border-line">
            {mainNav.map((g) => {
              const expanded = openGroup === g.key;
              return (
                <div key={g.key}>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => setOpenGroup(expanded ? null : g.key)}
                    className="flex min-h-12 w-full items-center justify-between py-3 text-start text-base font-semibold text-charcoal"
                  >
                    {g.label}
                    <ChevronDown aria-hidden className={`size-5 text-muted transition-transform ${expanded ? "rotate-180" : ""}`} />
                  </button>
                  {expanded && (
                    <ul className="space-y-1 pb-3">
                      {g.items.map((item) => (
                        <li key={item.href + item.label}>
                          <MenuLink item={item} active={isActive(path, item.href)} onPick={() => {}} />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        <div className="shrink-0 space-y-3 border-t border-line p-4">
          <Link href="/services" className="flex min-h-12 items-center justify-center rounded-sm bg-gold px-4 text-sm font-semibold text-charcoal">
            اطلب خدمة هندسية
          </Link>
          <div className="sm:hidden">{account}</div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
