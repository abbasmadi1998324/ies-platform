import Button from "@/components/ui/Button";
import SectionHeading from "@/components/ui/SectionHeading";

export default function ContactCta() {
  return (
    <section id="start" className="px-6 pb-24 md:pb-28">
      <div className="relative mx-auto max-w-5xl border border-beige/50 bg-sand px-6 py-16 text-center md:py-20">
        <span aria-hidden className="absolute -top-px start-1/2 h-0.5 w-24 -translate-x-1/2 bg-gold rtl:translate-x-1/2" />
        <SectionHeading
          eyebrow="ابدأ الآن"
          title="مشروعك يستحق بداية منظمة"
          description="لا حاجة لتسجيل معقّد: أدخل رقم هاتفك، استلم رمز التحقق على واتساب أو برسالة نصية، وأرسل طلبك خلال دقائق."
        />
        <div className="mt-10">
          <Button href="/services" withArrow>
            اختر الخدمة وابدأ
          </Button>
        </div>
      </div>
    </section>
  );
}
