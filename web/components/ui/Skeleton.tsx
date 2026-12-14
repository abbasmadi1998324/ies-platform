/** هياكل تحميل بأشكال المحتوى الحقيقي — تظهر فوراً أثناء جلب البيانات */
export function Skeleton({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`block animate-pulse rounded-sm bg-beige/60 ${className}`} />;
}

export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="ies-card p-5">
          <div className="flex items-start gap-4">
            <Skeleton className="size-12" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
          <Skeleton className="mt-5 h-3 w-full" />
          <Skeleton className="mt-2 h-3 w-4/5" />
        </div>
      ))}
    </div>
  );
}

/** هيكل صفحة كامل: ترويسة ثم شبكة بطاقات — يُستخدم في ملفات loading.tsx */
export function PageSkeleton({ label = "جارٍ التحميل…", cards = 6 }: { label?: string; cards?: number }) {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      <section className="border-b border-line bg-gradient-to-b from-sand to-ivory">
        <div className="mx-auto max-w-7xl space-y-4 px-6 pb-10 pt-8">
          <Skeleton className="h-3 w-40" />
          <Skeleton className="mt-6 h-8 w-72 max-w-full" />
          <Skeleton className="h-4 w-[32rem] max-w-full" />
        </div>
      </section>
      <div className="mx-auto max-w-7xl px-6 py-10">
        <CardGridSkeleton count={cards} />
      </div>
    </div>
  );
}

/** هيكل لوحة تحكم: قائمة جانبية ومحتوى */
export function DashboardSkeleton({ label = "جارٍ تحميل اللوحة…" }: { label?: string }) {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      <section className="border-b border-line bg-gradient-to-b from-sand to-ivory">
        <div className="mx-auto max-w-7xl space-y-4 px-6 pb-10 pt-8">
          <Skeleton className="h-3 w-40" />
          <Skeleton className="mt-6 h-8 w-64 max-w-full" />
        </div>
      </section>
      <div className="mx-auto grid max-w-7xl gap-8 px-6 py-10 lg:grid-cols-[240px_1fr]">
        <div className="hidden space-y-2 lg:block">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}
