import { ArrowRight, Building2 } from "lucide-react";
import Button from "@/components/ui/Button";
import Link from "next/link";
import { serviceHref, services } from "@/lib/data/services";

const stats = [
  { value: "العراق", label: "نطاق عملنا" },
  { value: "4 خدمات", label: "في المرحلة الأولى" },
  { value: "منصة واحدة", label: "لإدارة احتياجاتك" },
];

export default function Hero() {
  return (
    <section className="blueprint-grid relative overflow-hidden border-b border-charcoal/10 bg-white">
      <div className="relative mx-auto grid max-w-7xl items-center gap-16 px-6 py-20 md:py-28 lg:grid-cols-2">
        <div>
          <div className="inline-flex items-center gap-3 border border-beige/50 bg-white px-4 py-2 text-sm text-muted">
            <span aria-hidden className="size-1.5 bg-gold" />
            منصة هندسية متكاملة في العراق
          </div>

          <h1 className="mt-8 max-w-2xl text-4xl font-bold leading-[1.45] text-charcoal md:text-6xl md:leading-[1.35]">
            كل ما يحتاجه مشروعك الهندسي
            <span className="mt-2 block text-gold">في مكان واحد</span>
          </h1>

          <p className="mt-7 max-w-xl text-base leading-9 text-muted md:text-lg">
            حصر الكميات، مراجعة التصاميم، وثائق المناقصات، والتصميم الهندسي —
            اطلب الخدمة برقم هاتفك فقط، وتابع عرض السعر والتنفيذ والتسليم من مكان واحد.
          </p>

          <div className="mt-10 flex flex-wrap gap-4">
            <Button href="/services" withArrow>
              اطلب خدمة
            </Button>
            <Button href="/#how" variant="outline">
              كيف تعمل المنصة؟
            </Button>
          </div>

          <dl className="mt-14 grid max-w-lg grid-cols-3 border-t border-charcoal/10 pt-8">
            {stats.map((stat, i) => (
              <div key={stat.label} className={i > 0 ? "border-s border-charcoal/10 ps-5" : "pe-5"}>
                <dt className="sr-only">{stat.label}</dt>
                <dd className="text-lg font-bold text-charcoal md:text-xl">{stat.value}</dd>
                <dd className="mt-1 text-xs text-muted md:text-sm">{stat.label}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* بطاقة مساحة المشروع */}
        <div className="relative">
          <div aria-hidden className="absolute -top-4 -start-4 size-16 border-s-2 border-t-2 border-gold" />
          <div aria-hidden className="absolute -bottom-4 -end-4 size-16 border-e-2 border-b-2 border-gold" />

          <div className="relative border border-charcoal/10 bg-white p-6 shadow-[0_30px_60px_-30px_rgb(34_34_34/0.25)] md:p-8">
            <div className="flex items-center justify-between border-b border-charcoal/10 pb-6">
              <div>
                <div className="text-sm text-muted">مساحة مشروعك</div>
                <div className="mt-1 text-xl font-bold text-charcoal">ابدأ بتنظيم مشروعك</div>
              </div>
              <div className="flex size-12 items-center justify-center bg-sand text-charcoal">
                <Building2 aria-hidden className="size-6" strokeWidth={1.5} />
              </div>
            </div>

            <ul className="mt-6 space-y-3">
              {services.map((service) => {
                const Icon = service.icon;
                return (
                  <li key={service.number}>
                    <Link
                      href={serviceHref(service.slug)}
                      className="group flex items-center gap-4 border border-charcoal/10 p-4 transition-colors hover:border-gold"
                    >
                    <div className="flex size-11 shrink-0 items-center justify-center bg-sand text-charcoal transition-colors group-hover:bg-gold">
                      <Icon aria-hidden className="size-5" strokeWidth={1.5} />
                    </div>
                    <div className="flex-1">
                      <div className="font-semibold text-charcoal">{service.title}</div>
                      <div className="mt-1 text-xs text-muted">{service.tag}</div>
                    </div>
                    <ArrowRight aria-hidden className="size-4 text-gray rtl:-scale-x-100" />
                    </Link>
                  </li>
                );
              })}
            </ul>

            <div className="mt-6 bg-charcoal p-4 text-center text-sm font-medium text-white">
              حلول هندسية وخدمات بناء في مكان واحد
            </div>
          </div>

          <div className="absolute -bottom-6 -end-6 hidden bg-gold px-6 py-3.5 text-sm font-semibold text-charcoal md:block">
            من الفكرة إلى التنفيذ
          </div>
        </div>
      </div>
    </section>
  );
}
