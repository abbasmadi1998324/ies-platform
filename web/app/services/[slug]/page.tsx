import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Check, ChevronLeft, MessageCircle, ShieldCheck, Users } from "lucide-react";
import { getService, serviceHref, services } from "@/lib/data/services";

export function generateStaticParams() {
  return services.map((service) => ({ slug: service.slug }));
}

export async function generateMetadata({ params }: PageProps<"/services/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const service = getService(slug);
  if (!service) return {};
  return {
    title: `${service.title} | الحلول الهندسية`,
    description: service.intro,
  };
}

export default async function ServicePage({ params }: PageProps<"/services/[slug]">) {
  const { slug } = await params;
  const service = getService(slug);
  if (!service) notFound();

  const Icon = service.icon;
  const others = services.filter((s) => s.slug !== service.slug);

  return (
    <>
      {/* رأس الصفحة */}
      <section className="blueprint-grid border-b border-charcoal/10">
        <div className="mx-auto max-w-7xl px-6 pb-16 pt-10 md:pb-20">
          <nav aria-label="مسار التنقل" className="flex items-center gap-1.5 text-xs text-muted">
            <Link href="/" className="hover:text-charcoal">
              الرئيسية
            </Link>
            <ChevronLeft aria-hidden className="size-3.5 ltr:rotate-180" />
            <Link href="/services" className="hover:text-charcoal">
              الخدمات
            </Link>
            <ChevronLeft aria-hidden className="size-3.5 ltr:rotate-180" />
            <span aria-current="page" className="text-charcoal">
              {service.title}
            </span>
          </nav>

          <div className="mt-12 flex flex-col gap-8 md:flex-row md:items-start">
            <div className="flex size-20 shrink-0 items-center justify-center bg-charcoal text-gold">
              <Icon aria-hidden className="size-9" strokeWidth={1.25} />
            </div>
            <div className="max-w-3xl">
              <div className="flex items-center gap-3 text-sm text-muted">
                <span aria-hidden className="text-beige">{service.number}</span>
                <span aria-hidden className="h-px w-6 bg-gold" />
                {service.tag}
              </div>
              <h1 className="mt-3 text-3xl font-bold leading-snug text-charcoal md:text-5xl">{service.title}</h1>
              <p className="mt-6 text-base leading-9 text-muted md:text-lg">{service.intro}</p>
              <Link
                href={`/requests/new/${service.slug}`}
                className="group mt-8 inline-flex items-center gap-3 rounded-sm bg-gold px-7 py-3.5 text-sm font-semibold text-charcoal transition-colors hover:bg-charcoal hover:text-white"
              >
                اطلب الخدمة الآن
                <ArrowRight aria-hidden className="size-4 rtl:-scale-x-100" />
              </Link>
              {service.slug === "tenders" && (
                <Link
                  href="/contracts/new"
                  className="mt-8 inline-flex items-center gap-3 rounded-sm border border-charcoal/20 bg-white px-7 py-3.5 text-sm font-semibold text-charcoal transition-colors hover:border-charcoal sm:ms-3"
                >
                  أنشئ عقد مقاولة بنفسك
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl gap-14 px-6 py-16 md:py-20 lg:grid-cols-12 lg:gap-12">
        {/* معلومات الخدمة */}
        <aside className="space-y-12 lg:col-span-5">
          <div>
            <h2 className="text-xl font-bold text-charcoal">ماذا تحصل عليه</h2>
            <ul className="mt-6 space-y-4">
              {service.features.map((feature) => (
                <li key={feature} className="flex items-start gap-3 text-sm leading-7 text-charcoal">
                  <span className="mt-1 flex size-5 shrink-0 items-center justify-center bg-sand text-charcoal">
                    <Check aria-hidden className="size-3.5" strokeWidth={2.5} />
                  </span>
                  {feature}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-xl font-bold text-charcoal">كيف تتم الخدمة</h2>
            <ol className="mt-6">
              {service.process.map((step, i) => (
                <li key={step.title} className="relative flex gap-5 pb-7 last:pb-0">
                  {i < service.process.length - 1 && (
                    <span aria-hidden className="absolute start-[15px] top-9 bottom-0 w-px bg-beige/50" />
                  )}
                  <span className="relative flex size-8 shrink-0 items-center justify-center border border-gold bg-white text-xs font-semibold text-charcoal">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div className="pt-1">
                    <div className="font-semibold text-charcoal">{step.title}</div>
                    <p className="mt-1 text-sm leading-7 text-muted">{step.description}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="border border-charcoal/10 p-6">
            <h2 className="flex items-center gap-2.5 text-base font-bold text-charcoal">
              <Users aria-hidden className="size-5 text-gold" strokeWidth={1.5} />
              لمن هذه الخدمة؟
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm text-muted">
              {service.audience.map((item) => (
                <li key={item} className="flex items-center gap-2.5">
                  <span aria-hidden className="size-1.5 shrink-0 bg-beige" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </aside>

        {/* بدء الطلب */}
        <section id="request" aria-labelledby="request-title" className="lg:col-span-7">
          <div className="relative border border-charcoal/10 bg-white p-6 shadow-[0_30px_60px_-40px_rgb(34_34_34/0.3)] md:p-10">
            <span aria-hidden className="absolute inset-x-0 top-0 h-0.5 bg-gold" />
            <h2 id="request-title" className="text-2xl font-bold text-charcoal">
              اطلب الخدمة
            </h2>
            <p className="mt-2 text-sm leading-7 text-muted">نموذج مرحلي يناسب هذه الخدمة، تُحفظ إجاباتك تلقائياً ويمكنك إكماله لاحقاً.</p>
            <ol className="mt-8 space-y-5">
              {[
                { icon: Check, title: "أجب عن أسئلة الخدمة وارفع المخططات", text: "ابدأ مباشرة بدون تسجيل. PDF أو DWG أو صور أو Excel حسب الخدمة." },
                { icon: MessageCircle, title: "اكتب اسمك ورقمك في النهاية", text: "رقمك هو حسابك لمتابعة الطلب — بدون كلمة مرور." },
                { icon: ShieldCheck, title: "استلم عرض السعر قبل أي التزام", text: "لا يبدأ العمل إلا بعد موافقتك على السعر ومدة الإنجاز." },
              ].map((s) => (
                <li key={s.title} className="flex gap-4">
                  <span className="flex size-10 shrink-0 items-center justify-center bg-sand text-charcoal">
                    <s.icon aria-hidden className="size-5" strokeWidth={1.5} />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-charcoal">{s.title}</p>
                    <p className="mt-1 text-sm leading-7 text-muted">{s.text}</p>
                  </div>
                </li>
              ))}
            </ol>
            <Link
              href={`/requests/new/${service.slug}`}
              className="mt-10 inline-flex w-full items-center justify-center gap-3 rounded-sm bg-gold px-7 py-4 text-sm font-semibold text-charcoal transition-colors hover:bg-charcoal hover:text-white sm:w-auto"
            >
              ابدأ طلب {service.title}
              <ArrowRight aria-hidden className="size-4 rtl:-scale-x-100" />
            </Link>
          </div>
        </section>
      </div>

      {/* خدمات أخرى */}
      <section className="border-t border-charcoal/10 bg-sand">
        <div className="mx-auto max-w-7xl px-6 py-16">
          <h2 className="text-xl font-bold text-charcoal">خدمات أخرى قد تحتاجها</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {others.map((other) => {
              const OtherIcon = other.icon;
              return (
                <Link
                  key={other.slug}
                  href={serviceHref(other.slug)}
                  className="group flex items-center gap-4 border border-charcoal/10 bg-white p-5 transition-colors hover:border-gold"
                >
                  <span className="flex size-11 shrink-0 items-center justify-center bg-sand text-charcoal transition-colors group-hover:bg-gold">
                    <OtherIcon aria-hidden className="size-5" strokeWidth={1.5} />
                  </span>
                  <span className="flex-1">
                    <span className="block font-semibold text-charcoal">{other.title}</span>
                    <span className="mt-0.5 block text-xs text-muted">{other.tag}</span>
                  </span>
                  <ArrowRight aria-hidden className="size-4 text-gray rtl:-scale-x-100" />
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
