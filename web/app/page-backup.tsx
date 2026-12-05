import Link from "next/link";

const services = [
  { number: "01", title: "التندرات والعقود", description: "إنشاء طلبات التندر وتنظيم الاتفاقيات بين صاحب المشروع والمقاول.", icon: "📋" },
  { number: "02", title: "حصر الكميات", description: "إعداد ومراجعة جداول الكميات للأعمال الهندسية.", icon: "📐" },
  { number: "03", title: "مراجعة التصاميم", description: "مراجعة المخططات الهندسية وتقديم الملاحظات الفنية.", icon: "🏗️" },
  { number: "04", title: "طلب التصميم", description: "اطلب تصميماً معمارياً أو إنشائياً لمشروعك.", icon: "✏️" },
];

export default function Home() {
  return (
    <main dir="rtl" className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <div>
            <h1 className="text-2xl font-black text-blue-950">حلول هندسية</h1>
            <p className="text-xs text-slate-500">منصة البناء والخدمات الهندسية</p>
          </div>
          <nav className="hidden gap-7 text-sm font-medium md:flex">
            <a href="#services">الخدمات</a>
            <a href="#about">عن المنصة</a>
            <a href="#contact">تواصل معنا</a>
          </nav>
          <button className="rounded-lg bg-blue-950 px-5 py-3 text-sm font-bold text-white">
            تسجيل الدخول
          </button>
        </div>
      </header>

      <section className="bg-blue-950 px-6 py-24 text-center text-white">
        <div className="mx-auto max-w-4xl">
          <span className="mb-6 inline-block rounded-full border border-blue-300/30 px-5 py-2 text-sm text-blue-200">
            منصة هندسية عراقية متكاملة
          </span>
          <h2 className="text-4xl font-black leading-tight md:text-6xl">
            كل خدمات البناء والهندسة
            <br />
            في مكان واحد
          </h2>
          <p className="mx-auto mt-7 max-w-2xl text-lg leading-9 text-blue-100">
            نربط أصحاب المشاريع بالمهندسين والمقاولين ومقدمي الخدمات، لتنظيم العمل الهندسي من الفكرة إلى التنفيذ.
          </p>
          <a href="#services" className="mt-9 inline-block rounded-xl bg-amber-400 px-9 py-4 font-black text-blue-950">
            اكتشف خدماتنا
          </a>
        </div>
      </section>

      <section id="services" className="mx-auto max-w-7xl px-6 py-20">
        <div className="mb-12 text-center">
          <p className="font-bold text-amber-600">خدماتنا</p>
          <h2 className="mt-3 text-3xl font-black text-blue-950">
            ماذا تحتاج لمشروعك؟
          </h2>
          <p className="mt-4 text-slate-500">
            اختر الخدمة الهندسية المناسبة وابدأ طلبك بسهولة.
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {services.map((service) => (
            <div key={service.number} className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
              <div className="flex items-center justify-between">
                <span className="text-4xl">{service.icon}</span>
                <span className="text-sm font-bold text-amber-600">{service.number}</span>
              </div>
              <h3 className="mt-7 text-xl font-black text-blue-950">{service.title}</h3>
              <p className="mt-4 min-h-20 text-sm leading-7 text-slate-500">
                {service.description}
              </p>
              <button className="mt-5 font-bold text-blue-800">
                اطلب الخدمة ←
              </button>
            </div>
          ))}
        </div>
      </section>

      <section id="about" className="bg-white px-6 py-16 text-center">
        <h2 className="text-2xl font-black text-blue-950">نبني الثقة بين أطراف المشروع</h2>
        <p className="mx-auto mt-5 max-w-2xl leading-8 text-slate-600">
          هدفنا تنظيم التعاملات الهندسية وتسهيل الوصول إلى الخدمات والمختصين في العراق، بدايةً من البصرة.
        </p>
      </section>

      <footer id="contact" className="bg-slate-950 px-6 py-8 text-center text-white">
        <p className="font-bold">حلول هندسية وخدمات البناء</p>
        <p className="mt-2 text-sm text-slate-400">منصة تجمع أصحاب المشاريع بالخبرات الهندسية</p>
      </footer>
    </main>
  );
}