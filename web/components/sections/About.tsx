import { Compass } from "lucide-react";
import SectionHeading from "@/components/ui/SectionHeading";

export default function About() {
  return (
    <section id="about" className="mx-auto grid max-w-7xl items-center gap-14 px-6 py-24 md:py-28 lg:grid-cols-2">
      <div>
        <SectionHeading
          align="start"
          eyebrow="عن المنصة"
          title="نعمل على تنظيم قطاع البناء والخدمات الهندسية"
        />
        <p className="mt-6 leading-9 text-muted">
          الحلول الهندسية منصة عراقية تهدف إلى تسهيل الوصول إلى الخدمات الهندسية،
          وتنظيم التعامل بين أصحاب المشاريع والمهندسين والمقاولين ومقدمي الخدمات.
          نبدأ بخدمات أساسية، ونعمل على تطوير المنصة تدريجياً لتكون مساحة متكاملة
          لاحتياجات البناء والهندسة في العراق.
        </p>
      </div>

      <div className="blueprint-grid relative bg-charcoal p-10 text-white md:p-14">
        <div>
          <div className="flex size-14 items-center justify-center border border-gold/60 text-gold">
            <Compass aria-hidden className="size-7" strokeWidth={1.25} />
          </div>
          <h3 className="mt-8 text-2xl font-bold">رؤيتنا</h3>
          <p className="mt-5 leading-9 text-white/75">
            بناء بيئة رقمية موثوقة تجعل الخدمات الهندسية أكثر تنظيماً ووضوحاً،
            وتمنح أصحاب المشاريع والمختصين وسيلة أفضل للتعاون وإنجاز الأعمال.
          </p>
          <div aria-hidden className="mt-8 h-0.5 w-20 bg-gold" />
        </div>
      </div>
    </section>
  );
}
