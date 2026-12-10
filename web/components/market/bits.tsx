import Link from "next/link";
import type { ReactNode } from "react";
import {
  BadgeCheck,
  Building2,
  Calculator,
  FileSearch,
  Hammer,
  HardHat,
  Inbox,
  Layers,
  MapPin,
  MessagesSquare,
  PencilRuler,
  Route,
  Sofa,
  Zap,
  type LucideIcon,
} from "lucide-react";

/** أيقونات الأقسام (الاسم مخزّن في قاعدة البيانات ويُعدَّل من الإدارة) */
const ICONS: Record<string, LucideIcon> = { PencilRuler, Building2, Sofa, Zap, Route, FileSearch, MessagesSquare, Calculator, HardHat, Hammer, Layers };

export function CategoryIcon({ name, className = "size-6" }: { name: string; className?: string }) {
  const I = ICONS[name] ?? Layers;
  return <I aria-hidden className={className} />;
}

export function EmptyState({ title, children, action, icon: Icon = Inbox }: { title: string; children?: ReactNode; action?: ReactNode; icon?: LucideIcon }) {
  return (
    <div className="border border-dashed border-charcoal/20 bg-surface-2 px-6 py-12 text-center">
      <span aria-hidden className="mx-auto flex size-12 items-center justify-center rounded-sm border border-line bg-white text-muted">
        <Icon className="size-5" strokeWidth={1.75} />
      </span>
      <p className="mt-4 text-base font-semibold text-charcoal">{title}</p>
      {children && <div className="mx-auto mt-2 max-w-xl text-sm leading-7 text-muted">{children}</div>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  );
}

export function VerifiedBadge({ verified }: { verified: boolean }) {
  if (!verified) return null;
  return (
    <span className="inline-flex items-center gap-1 border border-ok/30 bg-ok-soft px-2 py-0.5 text-xs font-semibold text-ok" title="تحققت إدارة المنصة من الهوية والمؤهلات">
      <BadgeCheck aria-hidden className="size-3.5" /> موثّق
    </span>
  );
}

export const MODE_LABELS: Record<string, string> = { remote: "عن بُعد", onsite: "ميدانية" };
export const PROVIDER_LABELS: Record<string, string> = { engineer: "مهندس مستقل", company: "مكتب أو شركة", contractor: "مقاول" };

export function Chip({ children, tone = "default" }: { children: ReactNode; tone?: "default" | "gold" | "info" }) {
  const t = tone === "gold" ? "border-gold/40 bg-gold/10 text-charcoal" : tone === "info" ? "border-info/30 bg-info-soft text-info" : "border-charcoal/15 bg-white text-muted";
  return <span className={`inline-flex items-center border px-2 py-0.5 text-xs ${t}`}>{children}</span>;
}

export type ProviderCardData = {
  href: string;
  name: string;
  subtitle: string;
  place: string | null;
  verified: boolean;
  completed: number;
  initials: string;
  tags: string[];
};

export function ProviderCard({ p }: { p: ProviderCardData }) {
  return (
    <Link href={p.href} className="group flex h-full flex-col border border-charcoal/10 bg-white p-5 transition-colors hover:border-gold">
      <div className="flex items-start gap-4">
        <div aria-hidden className="flex size-14 shrink-0 items-center justify-center bg-charcoal text-lg font-bold text-gold">
          {p.initials}
        </div>
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-bold text-charcoal">
            {p.name} <VerifiedBadge verified={p.verified} />
          </p>
          <p className="mt-1 text-sm text-muted">{p.subtitle}</p>
          {p.place && (
            <p className="mt-1 flex items-center gap-1 text-xs text-muted">
              <MapPin aria-hidden className="size-3.5" /> {p.place}
            </p>
          )}
        </div>
      </div>
      {p.tags.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {p.tags.slice(0, 4).map((t) => (
            <Chip key={t}>{t}</Chip>
          ))}
        </div>
      )}
      <p className="mt-auto pt-4 text-xs text-muted">{p.completed > 0 ? `${p.completed} عمل مكتمل عبر المنصة` : "لا أعمال مكتملة عبر المنصة بعد"}</p>
    </Link>
  );
}

export const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join(" ");
