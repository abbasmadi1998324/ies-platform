const services = [
  {
    number: "01",
    icon: "📋",
    title: "التندرات والعقود",
    description: "أنشئ طلب مشروعك، واستقبل عروض المقاولين والشركات، وقارن بينها بوضوح",
    tag: "لأصحاب المشاريع",
  },
  {
    number: "02",
    icon: "📐",
    title: "حصر الكميات",
    description: "احصل على حصر دقيق ومنظم لكميات المواد والأعمال المطلوبة لمشروعك",
    tag: "الكميات والتكاليف",
  },
  {
    number: "03",
    icon: "🏗️",
    title: "مراجعة التصاميم",
    description: "اطلب مراجعة مخططاتك الهندسية من مهندسين مختصين قبل التنفيذ",
    tag: "التدقيق الهندسي",
  },
  {
    number: "04",
    icon: "✏️",
    title: "طلب التصميم الهندسي",
    description: "تواصل مع مهندسين ومكاتب متخصصة للحصول على تصميم يناسب مشروعك",
    tag: "التصميم الهندسي",
  },
];

const steps = [
  {
    number: "01",
    title: "أنشئ طلبك",
    description: "حدد نوع الخدمة وأدخل تفاصيل مشروعك واحتياجاتك",
  },
  {
    number: "02",
    title: "استقبل العروض",
    description: "اطلع على عروض المهندسين ومقدمي الخدمات",
  },
  {
    number: "03",
    title: "قارن واختر",
    description: "راجع التفاصيل واختر العرض المناسب لمشروعك",
  },
  {
    number: "04",
    title: "تابع مشروعك",
    description: "تابع مراحل العمل وتواصل مع مقدم الخدمة",
  },
];

export default function Home() {
  return (
    <main dir="rtl" className="min-h-screen bg-[#f7f9fc] text-slate-900">

      {/* Navigation */}
      <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <a href="#" className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#102b46] text-xl font-bold text-white">
              ح
            </div>
            <div>
              <div className="text-lg font-extrabold text-[#102b46]">
                الحلول الهندسية
              </div>
              <div className="text-[10px] tracking-widest text-slate-500">
                ENGINEERING SOLUTIONS
              </div>
            </div>
          </a>

          <nav className="hidden items-center gap-8 text-sm font-medium text-slate-600 md:flex">
            <a href="#services" className="transition hover:text-teal-600">الخدمات</a>
            <a href="#how" className="transition hover:text-teal-600">كيف تعمل المنصة</a>
            <a href="#about" className="transition hover:text-teal-600">عن المنصة</a>
            <a href="#contact" className="transition hover:text-teal-600">تواصل معنا</a>
          </nav>

          <a href="#services" className="rounded-lg bg-[#102b46] px-5 py-3 text-sm font-bold text-white transition hover:bg-teal-700">
            ابدأ الآن
          </a>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden bg-[#102b46]">
        <div className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-teal-400/10 blur-3xl" />
        <div className="absolute -bottom-40 -left-20 h-96 w-96 rounded-full bg-blue-400/10 blur-3xl" />

        <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-6 py-24 md:grid-cols-2 md:py-32">
          <div>
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-teal-300/30 bg-white/5 px-4 py-2 text-sm text-teal-200">
              <span className="h-2 w-2 rounded-full bg-teal-400" />
              منصة هندسية متكاملة في العراق
            </div>

            <h1 className="max-w-2xl text-4xl font-black leading-[1.5] text-white md:text-6xl">
              كل ما يحتاجه مشروعك الهندسي
              <span className="block text-teal-300">في مكان واحد</span>
            </h1>

            <p className="mt-7 max-w-xl text-base leading-9 text-slate-300 md:text-lg">
              نربط أصحاب المشاريع بالمهندسين والمقاولين ومقدمي الخدمات،
              ونساعدك على تنظيم أعمال البناء والهندسة من الفكرة إلى التنفيذ.
            </p>

            <div className="mt-10 flex flex-wrap gap-4">
              <a href="#services" className="rounded-xl bg-amber-400 px-8 py-4 font-bold text-[#102b46] shadow-lg shadow-amber-400/20 transition hover:bg-amber-300">
                اكتشف خدماتنا ←
              </a>
              <a href="#how" className="rounded-xl border border-white/30 px-8 py-4 font-bold text-white transition hover:bg-white/10">
                كيف تعمل المنصة؟
              </a>
            </div>

            <div className="mt-12 flex flex-wrap gap-8 text-sm text-slate-300">
              <div>
                <div className="text-xl font-bold text-white">العراق</div>
                <div className="mt-1">نطاق عملنا</div>
              </div>
              <div>
                <div className="text-xl font-bold text-white">4 خدمات</div>
                <div className="mt-1">في المرحلة الأولى</div>
              </div>
              <div>
                <div className="text-xl font-bold text-white">منصة واحدة</div>
                <div className="mt-1">لإدارة احتياجاتك</div>
              </div>
            </div>
          </div>

          <div className="relative">
            <div className="rounded-3xl border border-white/15 bg-white/10 p-5 shadow-2xl backdrop-blur">
              <div className="rounded-2xl bg-white p-6">
                <div className="flex items-center justify-between border-b border-slate-100 pb-5">
                  <div>
                    <div className="text-sm text-slate-500">مساحة مشروعك</div>
                    <div className="mt-1 text-xl font-extrabold text-[#102b46]">ابدأ بتنظيم مشروعك</div>
                  </div>
                  <div className="rounded-xl bg-teal-50 p-3 text-2xl">🏗️</div>
                </div>

                <div className="mt-5 space-y-3">
                  {services.map((service) => (
                    <div key={service.number} className="flex items-center gap-4 rounded-xl border border-slate-100 p-4 transition hover:border-teal-300">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-2xl">
                        {service.icon}
                      </div>
                      <div className="flex-1">
                        <div className="font-bold text-[#102b46]">{service.title}</div>
                        <div className="mt-1 text-xs text-slate-500">{service.tag}</div>
                      </div>
                      <span className="text-teal-600">←</span>
                    </div>
                  ))}
                </div>
                <div className="mt-5 rounded-xl bg-[#102b46] p-4 text-center text-sm font-bold text-white">
                  حلول هندسية وخدمات بناء في مكان واحد
                </div>
              </div>
            </div>
            <div className="absolute -bottom-5 -left-5 hidden rounded-2xl bg-amber-400 px-6 py-4 font-bold text-[#102b46] shadow-xl md:block">
              من الفكرة إلى التنفيذ
            </div>
          </div>
        </div>
      </section>

      {/* Services */}
      <section id="services" className="mx-auto max-w-7xl px-6 py-24">
        <div className="mx-auto mb-14 max-w-2xl text-center">
          <div className="text-sm font-bold text-teal-700">خدماتنا الرئيسية</div>
          <h2 className="mt-4 text-3xl font-black text-[#102b46] md:text-4xl">
            كل ما يحتاجه مشروعك الهندسي
          </h2>
          <p className="mt-5 leading-8 text-slate-500">
            خدمات أساسية تساعدك على إدارة احتياجات مشروعك والتواصل مع المختصين في مكان واحد.
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {services.map((service) => (
            <article key={service.number} className="group rounded-2xl border border-slate-200 bg-white p-7 shadow-sm transition duration-300 hover:-translate-y-2 hover:border-teal-300 hover:shadow-xl">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-300">{service.number}</span>
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-3xl transition group-hover:bg-teal-100">
                  {service.icon}
                </div>
              </div>
              <div className="mt-8 text-xl font-extrabold text-[#102b46]">
                {service.title}
              </div>
              <p className="mt-4 min-h-24 text-sm leading-8 text-slate-500">
                {service.description}
              </p>
              <a href="#contact" className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-teal-700 transition group-hover:gap-4">
                اطلب الخدمة <span>←</span>
              </a>
            </article>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="border-y border-slate-100 bg-white py-24">
        <div className="mx-auto max-w-7xl px-6">
          <div className="mx-auto mb-16 max-w-2xl text-center">
            <div className="text-sm font-bold text-teal-700">آلية العمل</div>
            <h2 className="mt-4 text-3xl font-black text-[#102b46] md:text-4xl">
              مشروعك بأربع خطوات واضحة
            </h2>
            <p className="mt-5 leading-8 text-slate-500">
              تجربة منظمة تسهّل عليك الوصول إلى الخدمة المناسبة ومتابعة طلبك.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-4">
            {steps.map((step) => (
              <div key={step.number} className="relative rounded-2xl bg-[#f7f9fc] p-7">
                <div className="text-4xl font-black text-teal-600/25">{step.number}</div>
                <h3 className="mt-6 text-xl font-extrabold text-[#102b46]">{step.title}</h3>
                <p className="mt-3 text-sm leading-8 text-slate-500">{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* About */}
      <section id="about" className="mx-auto grid max-w-7xl items-center gap-12 px-6 py-24 md:grid-cols-2">
        <div>
          <div className="text-sm font-bold text-teal-700">عن المنصة</div>
          <h2 className="mt-4 text-3xl font-black leading-relaxed text-[#102b46] md:text-4xl">
            نعمل على تنظيم قطاع البناء والخدمات الهندسية
          </h2>
          <p className="mt-6 leading-9 text-slate-600">
            الحلول الهندسية منصة عراقية تهدف إلى تسهيل الوصول إلى الخدمات الهندسية،
            وتنظيم التعامل بين أصحاب المشاريع والمهندسين والمقاولين ومقدمي الخدمات.
            نبدأ بخدمات أساسية، ونعمل على تطوير المنصة تدريجياً لتكون مساحة متكاملة
            لاحتياجات البناء والهندسة في العراق.
          </p>
        </div>

        <div className="rounded-3xl bg-[#102b46] p-9 text-white md:p-12">
          <div className="text-4xl">◇</div>
          <h3 className="mt-7 text-2xl font-extrabold">رؤيتنا</h3>
          <p className="mt-5 leading-9 text-slate-300">
            بناء بيئة رقمية موثوقة تجعل الخدمات الهندسية أكثر تنظيماً ووضوحاً،
            وتمنح أصحاب المشاريع والمختصين وسيلة أفضل للتعاون وإنجاز الأعمال.
          </p>
          <div className="mt-8 h-1 w-20 rounded-full bg-amber-400" />
        </div>
      </section>

      {/* Contact CTA */}
      <section id="contact" className="bg-[#102b46] px-6 py-20 text-center text-white">
        <div className="mx-auto max-w-3xl">
          <div className="text-sm font-bold text-teal-300">ابدأ الآن</div>
          <h2 className="mt-5 text-3xl font-black md:text-4xl">
            مشروعك يستحق بداية منظمة
          </h2>
          <p className="mt-5 leading-8 text-slate-300">
            اكتشف خدماتنا، وتعرّف على طريقة عمل المنصة، وابدأ بتنظيم احتياجات مشروعك الهندسي.
          </p>
          <a href="#services" className="mt-9 inline-block rounded-xl bg-amber-400 px-9 py-4 font-bold text-[#102b46] transition hover:bg-amber-300">
            اكتشف الخدمات
          </a>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#0b2035] px-6 py-8 text-center text-sm text-slate-400">
        <div className="font-bold text-white">الحلول الهندسية | Engineering Solutions</div>
        <p className="mt-3">منصة للخدمات الهندسية وحلول البناء في العراق</p>
        <p className="mt-5">© 2026 جميع الحقوق محفوظة</p>
      </footer>

    </main>
);
}
