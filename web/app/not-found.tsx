import Link from "next/link";
import Button from "@/components/ui/Button";

export default function NotFound() {
  return (
    <section className="blueprint-grid flex min-h-[60vh] items-center justify-center px-6 py-24 text-center">
      <div>
        <div className="text-7xl font-light text-accent-text" aria-hidden>
          404
        </div>
        <div aria-hidden className="mx-auto mt-6 h-0.5 w-16 bg-ies-gold" />
        <h1 className="mt-6 text-2xl font-semibold text-heading md:text-3xl">الصفحة غير موجودة</h1>
        <p className="mx-auto mt-4 max-w-md leading-8 text-muted">
          ربما تم نقل الصفحة أو أن الرابط غير صحيح. يمكنك العودة إلى الرئيسية أو تصفح خدماتنا.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button href="/">العودة للرئيسية</Button>
          <Button href="/services" variant="outline">
            تصفح الخدمات
          </Button>
        </div>
        <nav aria-label="روابط سريعة" className="mt-10 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-muted">
          <Link href="/tools" className="hover:text-charcoal">الأدوات الهندسية</Link>
          <Link href="/engineers" className="hover:text-charcoal">المهندسون</Link>
          <Link href="/companies" className="hover:text-charcoal">الشركات والمكاتب</Link>
          <Link href="/search" className="hover:text-charcoal">البحث</Link>
        </nav>
      </div>
    </section>
  );
}
