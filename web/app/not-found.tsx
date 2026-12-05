import Button from "@/components/ui/Button";

export default function NotFound() {
  return (
    <section className="blueprint-grid flex min-h-[60vh] items-center justify-center px-6 py-24 text-center">
      <div>
        <div className="text-7xl font-light text-beige" aria-hidden>
          404
        </div>
        <div aria-hidden className="mx-auto mt-6 h-0.5 w-16 bg-gold" />
        <h1 className="mt-6 text-2xl font-bold text-charcoal md:text-3xl">الصفحة غير موجودة</h1>
        <p className="mx-auto mt-4 max-w-md leading-8 text-muted">
          ربما تم نقل الصفحة أو أن الرابط غير صحيح. يمكنك العودة إلى الرئيسية أو تصفح خدماتنا.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button href="/">العودة للرئيسية</Button>
          <Button href="/services" variant="outline">
            تصفح الخدمات
          </Button>
        </div>
      </div>
    </section>
  );
}
