import Link from "next/link";
import { ArrowRight } from "lucide-react";
import SectionHeading from "@/components/ui/SectionHeading";
import { serviceHref, services } from "@/lib/data/services";

export default function Services({ showHeading = true }: { showHeading?: boolean }) {
  return (
    <section id="services" className={`mx-auto max-w-7xl px-6 ${showHeading ? "py-24 md:py-28" : "py-16 md:py-20"}`}>
      {showHeading && (
        <SectionHeading
          eyebrow="خدماتنا الرئيسية"
          title="كل ما يحتاجه مشروعك الهندسي"
          description="خدمات أساسية تساعدك على إدارة احتياجات مشروعك والتواصل مع المختصين في مكان واحد."
        />
      )}

      <div className={`${showHeading ? "mt-16" : ""} grid border-s border-t border-charcoal/10 sm:grid-cols-2 lg:grid-cols-4`}>
        {services.map((service) => {
          const Icon = service.icon;
          return (
            <article
              key={service.number}
              className="group relative flex flex-col border-e border-b border-charcoal/10 bg-white p-8 transition-colors duration-300 hover:bg-sand"
            >
              <span aria-hidden className="absolute inset-x-0 top-0 h-0.5 origin-right scale-x-0 bg-gold transition-transform duration-300 group-hover:scale-x-100 ltr:origin-left" />

              <div className="flex items-start justify-between">
                <div className="flex size-14 items-center justify-center border border-charcoal/10 bg-white text-charcoal transition-colors group-hover:border-gold">
                  <Icon aria-hidden className="size-6" strokeWidth={1.5} />
                </div>
                <span aria-hidden className="text-3xl font-light text-beige">
                  {service.number}
                </span>
              </div>

              <div className="mt-8 text-xs font-medium text-muted">{service.tag}</div>
              <h3 className="mt-2 text-xl font-bold text-charcoal">{service.title}</h3>
              <p className="mt-4 flex-1 text-sm leading-8 text-muted">{service.description}</p>

              {/* الرابط يغطي البطاقة كاملة عبر after:inset-0 */}
              <Link
                href={serviceHref(service.slug)}
                className="mt-8 inline-flex after:absolute after:inset-0 items-center gap-2 self-start border-b border-gold pb-1 text-sm font-semibold text-charcoal"
              >
                اطلب الخدمة
                <ArrowRight aria-hidden className="size-4 transition-transform rtl:-scale-x-100 group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
              </Link>
            </article>
          );
        })}
      </div>
    </section>
  );
}
