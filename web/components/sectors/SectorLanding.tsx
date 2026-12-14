import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, CheckCircle2, type LucideIcon } from "lucide-react";
import IconTile from "@/components/ui/IconTile";
import Badge, { SoonBadge } from "@/components/ui/Badge";
import SectionTitle from "@/components/ui/SectionTitle";
import { sector, type Sector } from "@/lib/ui/sectors";

/**
 * صفحة تعريف قسم من أقسام المنصة. للأقسام غير المطلقة: تعرض ما سيتضمنه القسم فقط،
 * بلا نماذج ولا تسجيل ولا بيانات تجريبية — والحالة تُقرأ من lib/ui/sectors.
 */
export type Block = { icon: LucideIcon; title: string; text: string };

export default function SectorLanding({
  sectorKey,
  headline,
  intro,
  audience,
  contents,
  spec,
  available,
  children,
}: {
  sectorKey: Sector["key"];
  headline: string;
  intro: string;
  audience: Block[];
  contents: { title: string; items: string[] }[];
  spec?: { title: string; description: string; fields: string[] };
  available?: { href: string; label: string; text: string; icon: LucideIcon }[];
  children?: ReactNode;
}) {
  const s = sector(sectorKey);
  const soon = s.status === "soon";
  return (
    <>
      <section className="blueprint-grid border-b border-line bg-white text-ink">
        <div className="mx-auto max-w-7xl px-6 pb-14 pt-8">
          <nav aria-label="مسار التنقل" className="flex items-center gap-1.5 text-sm text-muted">
            <Link href="/" className="hover:text-primary">
              الرئيسية
            </Link>
            <span aria-hidden>/</span>
            <span aria-current="page" className="font-medium text-ink">
              {s.name}
            </span>
          </nav>
          <div className="mt-10 flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
            <div className="max-w-3xl">
              <div className="flex flex-wrap items-center gap-3">
                <IconTile icon={s.icon} tone="gold" size="lg" />
                <span className="text-sm tracking-wide text-gray" dir="ltr">
                  {s.latin}
                </span>
                {soon ? (
                  <span className="border border-dashed border-line px-2 py-0.5 text-xs text-muted rounded-full">قريباً</span>
                ) : (
                  <span className="border border-secondary/30 bg-accent-soft px-2 py-0.5 text-xs text-secondary-ink rounded-full">متاح جزئياً</span>
                )}
              </div>
              <h1 className="mt-6 text-3xl font-semibold leading-snug text-primary md:text-5xl md:leading-tight">{headline}</h1>
              <p className="mt-5 max-w-2xl text-base leading-8 text-muted md:text-lg md:leading-9">{intro}</p>
            </div>
          </div>
        </div>
      </section>

      {soon && (
        <div className="border-b border-line bg-gold-soft/60">
          <p className="mx-auto max-w-7xl px-6 py-4 text-sm leading-7 text-charcoal">
            <b>القسم قيد الإعداد.</b> لا يوجد فيه تسجيل أو تقديم أو دفع بعد. هذه الصفحة تعرض ما سيتضمنه القسم فقط، وسيُعلن تشغيله هنا وفي القائمة الرئيسية.
          </p>
        </div>
      )}

      {!soon && available && available.length > 0 && (
        <div className="border-b border-line bg-gold-soft/60">
          <p className="mx-auto max-w-7xl px-6 py-4 text-sm leading-7 text-charcoal">
            <b>متاح جزئياً.</b> المتاح الآن: {available.map((a) => a.label).join(" و")} فقط. بقية محتوى القسم مخطط وقيد الإعداد، ويظهر بوسم «قريباً».
          </p>
        </div>
      )}

      {available && available.length > 0 && (
        <section className="mx-auto max-w-7xl px-6 pt-16" aria-labelledby="now-title">
          <SectionTitle id="now-title" eyebrow="متاح الآن" title="ابدأ بما يعمل اليوم" />
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            {available.map((a) => (
              <Link key={a.href} href={a.href} className="group flex items-center gap-4 ies-card p-6 transition-colors hover:border-ies-gold">
                <IconTile icon={a.icon} size="lg" />
                <span className="flex-1">
                  <span className="flex items-center gap-2 font-bold text-charcoal">
                    {a.label} <Badge tone="ok" dot>متاح</Badge>
                  </span>
                  <span className="mt-1 block text-sm leading-7 text-muted">{a.text}</span>
                </span>
                <ArrowLeft aria-hidden className="size-5 text-muted transition-transform group-hover:-translate-x-1 group-hover:text-gold-ink" />
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="mx-auto max-w-7xl px-6 py-16" aria-labelledby="who-title">
        <SectionTitle id="who-title" eyebrow="لمن هذا القسم" title="يخدم القسم" />
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {audience.map((a) => (
            <li key={a.title} className="ies-card p-6">
              <IconTile icon={a.icon} tone="light" />
              <h3 className="mt-4 font-semibold text-charcoal">{a.title}</h3>
              <p className="mt-2 text-sm leading-7 text-muted">{a.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="border-y border-line bg-sand py-16" aria-labelledby="what-title">
        <div className="mx-auto max-w-7xl px-6">
          {/* contents مخطط دائماً (المتاح فعلاً يُمرَّر في available)؛ لذلك يحمل كل بند «قريباً» حتى في الأقسام المتاحة جزئياً */}
          <SectionTitle
            id="what-title"
            eyebrow={soon ? "ما الذي سيتضمنه" : "مخطط للمستقبل"}
            title={soon ? "محتوى القسم" : "ما يُعدّ لهذا القسم"}
            description={soon ? undefined : "البنود التالية غير متاحة بعد ولا يمكن طلبها أو شراؤها الآن. المتاح فعلاً هو ما يظهر أعلاه تحت «متاح الآن» فقط."}
          />
          <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {contents.map((c) => (
              <div key={c.title} className="ies-card p-6">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-semibold text-charcoal">{c.title}</h3>
                  <SoonBadge />
                </div>
                <ul className="mt-4 space-y-2.5">
                  {c.items.map((i) => (
                    <li key={i} className="flex gap-2 text-sm leading-6 text-muted">
                      <span aria-hidden className="mt-2.5 size-1.5 shrink-0 bg-ies-gold" />
                      {i}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {spec && (
        <section className="mx-auto max-w-7xl px-6 py-16" aria-labelledby="spec-title">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr]">
            <SectionTitle id="spec-title" eyebrow="عند الإطلاق" title={spec.title} description={spec.description} />
            <ul className="grid gap-px border border-line bg-line sm:grid-cols-2">
              {spec.fields.map((f) => (
                <li key={f} className="flex items-center gap-3 bg-white px-5 py-4 text-sm text-charcoal">
                  <CheckCircle2 aria-hidden className="size-4 shrink-0 text-gold-ink" />
                  {f}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {children}

      <section className="border-t border-line bg-surface-2">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-6 py-14 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-xl font-semibold text-primary">في الأثناء، المنصة تعمل لمشروعك</h2>
            <p className="mt-2 text-sm leading-7 text-muted">أدوات IES المجانية والسوق الهندسي متاحان الآن بالحساب نفسه.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/tools" className="inline-flex min-h-11 items-center rounded-sm bg-gold px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-strong hover:text-white">
              الأدوات المجانية
            </Link>
            <Link href="/services" className="inline-flex min-h-11 items-center rounded-sm border border-primary px-5 text-sm font-semibold text-charcoal transition-colors hover:bg-primary-strong hover:text-white">
              السوق الهندسي
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
