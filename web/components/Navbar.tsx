"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createPortal } from "react-dom";
import { Suspense, useCallback, useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import {
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  Building2,
  Calculator,
  ChevronDown,
  Compass,
  FileSignature,
  GraduationCap,
  Home,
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

const ICONS: Record<string, LucideIcon> = { BadgeCheck, Briefcase, Building2, Calculator, Compass, FileSignature, GraduationCap, Home, LayoutGrid, Library, ListChecks, Ruler, UserRound };

const isActive = (path: string | null, href: string) =>
  !!path && !href.includes("#") && (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));
const groupActive = (path: string | null, g: NavGroup) => isActive(path, g.href) || g.items.some((i) => isActive(path, i.href));

/**
 * الشريط العلوي. منطقة الحساب تُمرَّر من الخادم لأنها تعتمد على الجلسة.
 * القوائم الكبيرة ودرج الجوال لا تُرسم في الصفحة إلا عند فتحها.
 */
export default function Navbar({ account }: { account: ReactNode }) {
  const [drawer, setDrawer] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-white/95 backdrop-blur-md supports-[backdrop-filter]:bg-white/90 print:hidden">
      <div className="relative mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 xl:h-[72px]">
        <div className="flex min-w-0 items-center gap-3">
          <Logo latin="never" />
          {/* شارة تظهر داخل لوحات التحكم فقط لتمييزها عن الموقع العام */}
          <span className="hidden items-center whitespace-nowrap rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-semibold leading-none text-primary sm:dash:inline-flex">لوحة التحكم</span>
        </div>

        <Suspense fallback={<DesktopNav path={null} />}>
          <ActiveDesktopNav />
        </Suspense>

        <div className="flex items-center gap-2">
          <Link
            href="/search"
            className="hidden size-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-accent-soft hover:text-primary sm:flex"
            aria-label="البحث"
          >
            <Search aria-hidden className="size-[18px]" />
          </Link>
          {/* ظاهر بكل العروض: أيقونة على الجوال والأجهزة الصغيرة، «اطلب خدمة» من md، والعنوان الكامل حين تتسع المساحة */}
          <Link
            href="/services"
            className="inline-flex min-h-10 min-w-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-sm bg-ies-gold px-2.5 text-sm font-semibold text-ies-charcoal transition-colors hover:bg-ies-gold600 md:px-4"
          >
            <Plus aria-hidden className="size-4 shrink-0" />
            <span className="max-md:sr-only">
              اطلب خدمة
              <span className="hidden [header:not(:has(a[href='/notifications']))_&]:lg:inline"> هندسية</span>
            </span>
          </Link>
          <div className="hidden sm:block">{account}</div>
          <button
            ref={toggleRef}
            type="button"
            onClick={() => setDrawer(true)}
            className="flex size-10 items-center justify-center rounded-sm border border-line bg-white text-primary transition-colors hover:border-secondary/45 hover:bg-accent-soft/60 xl:hidden dash:flex"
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

/**
 * القائمة الرئيسية على الشاشات الكبيرة.
 * المجموعات تُفتح بالنقر أو اللمس أو بالمرور بالفأرة أو بسهم الأسفل من لوحة المفاتيح،
 * وتُغلق بـ Escape أو النقر خارجها أو مغادرة الفأرة. الروابط المباشرة تبقى روابط عادية.
 */
function DesktopNav({ path }: { path: string | null }) {
  const [open, setOpen] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({});
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  useEffect(() => () => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
  }, []);

  // إغلاق القائمة عند الانتقال إلى صفحة أخرى
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) {
    setLastPath(path);
    setOpen(null);
  }

  const hoverOpen = (key: string, pointerType: string) => {
    if (pointerType !== "mouse") return;
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setOpen(key), 90);
  };
  const hoverClose = (pointerType: string) => {
    if (pointerType !== "mouse") return;
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setOpen(null), 220);
  };

  const onButtonKey = (e: ReactKeyboardEvent<HTMLButtonElement>, key: string) => {
    if (e.key !== "ArrowDown") return;
    e.preventDefault();
    setOpen(key);
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`#menu-${key} a`)?.focus());
  };

  const itemBase =
    "relative flex min-h-10 items-center gap-1 whitespace-nowrap rounded-sm px-2.5 text-[14px] font-medium transition-colors after:absolute after:inset-x-2.5 after:-bottom-[15px] after:h-[2px] after:bg-ies-gold after:transition-opacity hover:text-ies-ink 2xl:px-3";

  return (
    <nav ref={navRef} className="hidden items-center xl:flex dash:hidden" aria-label="القائمة الرئيسية">
      {mainNav.map((g) => {
        const active = groupActive(path, g);
        const tone = active ? "font-semibold text-ies-ink after:opacity-100" : "text-ink/80 after:opacity-0";
        if (!g.items.length) {
          return (
            <Link key={g.key} href={g.href} aria-current={isActive(path, g.href) ? "page" : undefined} className={`${itemBase} ${tone}`}>
              {g.label}
            </Link>
          );
        }
        const expanded = open === g.key;
        return (
          <div
            key={g.key}
            onPointerEnter={(e) => hoverOpen(g.key, e.pointerType)}
            onPointerLeave={(e) => hoverClose(e.pointerType)}
          >
            <button
              ref={(el) => {
                buttons.current[g.key] = el;
              }}
              type="button"
              aria-expanded={expanded}
              aria-controls={`menu-${g.key}`}
              onClick={() => setOpen(expanded ? null : g.key)}
              onKeyDown={(e) => onButtonKey(e, g.key)}
              className={`${itemBase} ${tone} ${expanded ? "bg-surface text-primary" : ""}`}
            >
              {g.label}
              <ChevronDown aria-hidden className={`size-4 opacity-70 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`} />
            </button>
            {expanded && <MegaPanel group={g} path={path} onPick={() => close()} />}
          </div>
        );
      })}
    </nav>
  );
}

/** القائمة الكبيرة: عمود تعريفي هادئ، وعناصر بأيقونات ووصف قصير */
function MegaPanel({ group, path, onPick }: { group: NavGroup; path: string | null; onPick: () => void }) {
  const GroupIcon = group.icon ? ICONS[group.icon] : undefined;
  return (
    <div id={`menu-${group.key}`} className="absolute inset-x-4 top-full z-10 pt-2 sm:inset-x-6">
      <div className="mx-auto grid max-w-4xl animate-fade-in gap-2 rounded-xl border border-line bg-white p-2 shadow-md md:grid-cols-[250px_1fr]">
        <div className="flex flex-col rounded-lg bg-surface p-6">
          {GroupIcon && (
            <span aria-hidden className="flex size-11 items-center justify-center rounded-lg bg-accent-soft text-primary">
              <GroupIcon className="size-5" strokeWidth={1.6} />
            </span>
          )}
          <p className="mt-4 text-lg font-bold text-primary">{group.label}</p>
          {group.description && <p className="mt-2 text-sm leading-7 text-muted">{group.description}</p>}
          {group.footer && (
            <Link
              href={group.footer.href}
              onClick={onPick}
              className="group/f mt-auto inline-flex items-center gap-2 pt-6 text-sm font-semibold text-secondary-ink transition-colors hover:text-primary"
            >
              {group.footer.label}
              <ArrowLeft aria-hidden className="size-4 transition-transform group-hover/f:-translate-x-1 ltr:rotate-180" />
            </Link>
          )}
        </div>
        <ul className={`grid content-start gap-1 p-2 ${group.items.length > 2 ? "sm:grid-cols-2" : ""}`}>
          {group.items.map((item) => (
            <li key={item.href + item.label}>
              <MenuLink item={item} active={isActive(path, item.href)} onPick={onPick} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function StatusTag({ status }: { status?: "soon" | "partial" }) {
  if (status === "soon") return <span className="rounded-full border border-dashed border-gray/40 px-2 text-[11px] font-medium leading-5 text-muted">قريباً</span>;
  if (status === "partial") return <span className="rounded-full border border-secondary/25 bg-accent-soft px-2 text-[11px] font-medium leading-5 text-primary">جزئياً</span>;
  return null;
}

function MenuLink({ item, active, onPick }: { item: NavItem; active: boolean; onPick: () => void }) {
  const Icon = item.icon ? ICONS[item.icon] : undefined;
  const soon = item.status === "soon";
  return (
    <Link
      href={item.href}
      onClick={onPick}
      aria-current={active ? "page" : undefined}
      className={`group flex items-start gap-3 rounded-lg p-3 transition-colors hover:bg-surface focus-visible:bg-surface ${active ? "bg-ies-gold100" : ""}`}
    >
      {Icon && (
        <span
          aria-hidden
          className={`flex size-10 shrink-0 items-center justify-center rounded-lg transition-colors ${
            soon ? "border border-dashed border-gray/35 text-gray" : "border border-line bg-white text-secondary group-hover:border-secondary/40 group-hover:text-primary"
          }`}
        >
          <Icon className="size-[18px]" strokeWidth={1.6} />
        </span>
      )}
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
          {item.label}
          <StatusTag status={item.status} />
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
  const [openGroup, setOpenGroup] = useState<string | null>(() => mainNav.find((g) => g.items.length && groupActive(path, g))?.key ?? "tools");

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
      <div className="absolute inset-0 animate-fade-in bg-ink/35 backdrop-blur-[2px]" aria-hidden onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="absolute inset-y-0 start-0 flex w-[min(92vw,400px)] animate-slide-in flex-col bg-white shadow-lg"
        // إغلاق الدرج عند اختيار أي رابط بداخله
        onClick={(e) => (e.target as HTMLElement).closest("a") && onClose()}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-4">
          <h2 id={titleId} className="text-base font-semibold text-primary">
            القائمة
          </h2>
          <button
            type="button"
            data-autofocus
            onClick={onClose}
            className="flex size-10 items-center justify-center rounded-sm border border-line bg-white text-primary hover:bg-accent-soft/60"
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
            <Search aria-hidden className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted" />
            <input
              id="drawer-q"
              name="q"
              placeholder="ابحث عن خدمة أو مهندس"
              className="w-full rounded-sm border border-line bg-white py-3 pr-10 pl-3 text-base shadow-xs focus:border-secondary focus:outline-none focus:ring-4 focus:ring-secondary/15"
            />
          </form>

          <nav aria-label="قائمة الجوال" className="mt-4 space-y-1.5">
            {mainNav.map((g) => {
              const Icon = g.icon ? ICONS[g.icon] : undefined;
              if (!g.items.length) {
                const act = isActive(path, g.href);
                return (
                  <Link
                    key={g.key}
                    href={g.href}
                    aria-current={act ? "page" : undefined}
                    className={`flex min-h-12 items-center gap-3 rounded-lg px-3 text-base font-semibold transition-colors hover:bg-surface ${act ? "bg-ies-gold100 text-ies-ink" : "text-ink"}`}
                  >
                    {Icon && <Icon aria-hidden className="size-[18px] text-ies-gold700" strokeWidth={1.6} />}
                    {g.label}
                    <span className="ms-auto">
                      <StatusTag status={g.status} />
                    </span>
                  </Link>
                );
              }
              const expanded = openGroup === g.key;
              return (
                <div key={g.key} className={`rounded-lg transition-colors ${expanded ? "bg-surface" : ""}`}>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => setOpenGroup(expanded ? null : g.key)}
                    className="flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-start text-base font-semibold text-ink"
                  >
                    {Icon && <Icon aria-hidden className="size-[18px] text-ies-gold700" strokeWidth={1.6} />}
                    {g.label}
                    <ChevronDown aria-hidden className={`ms-auto size-5 text-muted transition-transform duration-200 ${expanded ? "rotate-180" : ""}`} />
                  </button>
                  {expanded && (
                    <ul className="space-y-1 px-1.5 pb-2">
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

        <div className="shrink-0 space-y-3 border-t border-line bg-surface p-4">
          <Link href="/services" className="flex min-h-12 items-center justify-center gap-2 rounded-sm bg-ies-gold px-4 text-sm font-semibold text-ies-charcoal hover:bg-ies-gold600">
            <Plus aria-hidden className="size-4" />
            اطلب خدمة هندسية
          </Link>
          <div className="sm:hidden">{account}</div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
