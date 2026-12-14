import SectionHeading from "@/components/ui/SectionHeading";
import { steps } from "@/lib/data/services";

export default function HowItWorks() {
  return (
    <section id="how" className="border-y border-line bg-sand py-24 md:py-28">
      <div className="mx-auto max-w-7xl px-6">
        <SectionHeading
          eyebrow="آلية العمل"
          title="مشروعك بأربع خطوات واضحة"
          description="تجربة منظمة تسهّل عليك الوصول إلى الخدمة المناسبة ومتابعة طلبك."
        />

        <ol className="relative mt-16 grid gap-10 md:grid-cols-4 md:gap-8">
          {/* خط الربط بين الخطوات */}
          <span aria-hidden className="absolute inset-x-[12.5%] top-6 hidden h-px bg-beige/60 md:block" />

          {steps.map((step) => (
            <li key={step.number} className="relative text-center">
              <div className="relative mx-auto flex size-12 items-center justify-center border border-ies-gold bg-white text-sm font-semibold text-charcoal">
                {step.number}
              </div>
              <h3 className="mt-6 text-lg font-semibold text-charcoal">{step.title}</h3>
              <p className="mx-auto mt-3 max-w-56 text-sm leading-7 text-muted">{step.description}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
