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
  Star,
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
    <div className="rounded-lg border border-dashed border-khaki/70 bg-surface-2 px-6 py-12 text-center">
      <span aria-hidden className="mx-auto flex size-14 items-center justify-center rounded-full bg-sand text-gold-ink">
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
    <span className="inline-flex items-center gap-1 rounded-full border border-primary/15 bg-sky px-2 py-0.5 text-xs font-semibold text-primary" title="تحققت إدارة المنصة من الهوية والمؤهلات">
      <BadgeCheck aria-hidden className="size-3.5" /> موثّق
    </span>
  );
}

export const MODE_LABELS: Record<string, string> = { remote: "عن بُعد", onsite: "ميدانية" };
export const PROVIDER_LABELS: Record<string, string> = { engineer: "مهندس مستقل", company: "مكتب أو شركة", contractor: "مقاول" };

export function Chip({ children, tone = "default" }: { children: ReactNode; tone?: "default" | "gold" | "info" }) {
  const t = tone === "gold" ? "border-ies-gold/30 bg-gold-soft text-gold-ink-strong" : tone === "info" ? "border-info/20 bg-info-soft text-info" : "border-line bg-white text-muted";
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs ${t}`}>{children}</span>;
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
  /** متوسط تقييم العملاء وعدده — يُعرض فقط إن وُجد تقييم فعلي */
  rating?: { average: number; count: number } | null;
  /** حالة استقبال الطلبات — تُعرض إن مُرّرت */
  accepting?: boolean;
  /** سطر الخبرة (سنوات الخبرة أو سنة التأسيس) إن وُجد */
  experience?: string | null;
  /** نوع مقدم الخدمة (في الاكتشاف الموحّد) */
  kindLabel?: string;
};

export function ProviderCard({ p }: { p: ProviderCardData }) {
  return (
    <Link href={p.href} className="group flex h-full flex-col ies-card p-5 transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-khaki hover:shadow-md motion-reduce:hover:translate-y-0">
      <div className="flex items-start gap-4">
        <div aria-hidden className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-heading text-lg font-bold text-beige-light">
          {p.initials}
        </div>
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-bold text-charcoal">
            {p.name} <VerifiedBadge verified={p.verified} />
          </p>
          <p className="mt-1 text-sm text-muted">{p.kindLabel ? <span className="text-gold-ink">{p.kindLabel}{p.subtitle ? " · " : ""}</span> : null}{p.subtitle}</p>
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
      {p.experience && <p className="mt-3 text-xs text-muted">{p.experience}</p>}
      <div aria-hidden className="min-h-4 flex-1" />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line pt-3.5 text-xs text-muted">
        <span>{p.completed > 0 ? `${p.completed} عمل مكتمل عبر المنصة` : "لا أعمال مكتملة عبر المنصة بعد"}</span>
        {p.rating && (
          <span className="inline-flex items-center gap-1 font-semibold text-charcoal" aria-label={`التقييم ${p.rating.average} من 5 من ${p.rating.count} تقييم`}>
            <Star aria-hidden className="size-3.5 fill-olive text-olive" />
            {p.rating.average} <span className="font-normal text-muted">({p.rating.count})</span>
          </span>
        )}
        {p.accepting !== undefined && (
          <span className={`ms-auto inline-flex items-center gap-1 ${p.accepting ? "text-ok" : "text-muted"}`}>
            <span aria-hidden className={`size-1.5 rounded-full ${p.accepting ? "bg-ok" : "bg-primary/30"}`} />
            {p.accepting ? "يستقبل الطلبات" : "متوقف مؤقتاً"}
          </span>
        )}
      </div>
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
