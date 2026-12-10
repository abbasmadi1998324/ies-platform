import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { desc } from "drizzle-orm";
import PageHeader from "@/components/ui/PageHeader";
import AdminNav from "@/components/admin/AdminNav";
import Loading from "@/components/ui/Loading";
import RateEditor from "@/components/takeoff/RateEditor";
import { requireUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { loadRates } from "@/lib/takeoff/server";
import { defaultRates, rateCategoryTitles, type RateCategory } from "@/lib/takeoff/rates";
import { fmtDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "مكتبة معدلات حصر الكميات والبيانات الهندسية | الإدارة", robots: { index: false } };

export default function TakeoffRatesPage() {
  return (
    <>
      <PageHeader
        title="مكتبة المعادلات ومعدلات الاستهلاك والبيانات الهندسية"
        description="كل رقم هندسي يستخدمه حصر الكميات موجود هنا فقط، ومنها مكتبة البيانات الهندسية (أنواع الفضاءات ومتطلباتها، الأجهزة وأحمالها، الإنارة، الأسلاك والقواطع، التجهيزات الصحية والأنابيب) التي تُستنتج منها الكهرباء والصحيات في مسار «بمخططات محدودة». القيم الابتدائية تحتاج مراجعة واعتماد هندسي. كل حفظ يُنشئ إصداراً جديداً ويُسجَّل، والتقارير الصادرة سابقاً تحتفظ بالمعدلات التي حُسبت بها."
        crumbs={[{ label: "لوحة الإدارة", href: "/admin" }, { label: "معدلات حصر الكميات" }]}
      />
      <AdminNav current="/admin/takeoff-rates" />
      <div className="mx-auto max-w-5xl px-6 py-10">
        <Suspense fallback={<Loading />}>
          <Rates />
        </Suspense>
      </div>
    </>
  );
}

async function Rates() {
  await requireUser(["admin"], "/admin/takeoff-rates");
  const rates = await loadRates();
  const db = await getDb();
  const history = await db.select().from(schema.takeoffRateHistory).orderBy(desc(schema.takeoffRateHistory.createdAt)).limit(15);
  const names = Object.fromEntries(rates.map((r) => [r.key, r.name]));
  const approved = rates.filter((r) => r.approved).length;
  const categories = Object.keys(rateCategoryTitles) as RateCategory[];

  return (
    <div className="space-y-10">
      <p className="border border-charcoal/10 bg-sand/60 p-4 text-sm leading-7 text-charcoal">
        المعتمد: <strong className="tabular-nums">{approved}</strong> من <strong className="tabular-nums">{rates.length}</strong> معدلاً.{" "}
        {approved < rates.length && "تقارير الحصر تنبّه المستخدم عند استخدام معدل غير معتمد."}{" "}
        <Link href="/quantities/estimate" className="font-semibold underline underline-offset-4">
          تجربة الحصر بمخططات محدودة
        </Link>
      </p>
      {categories.map((c) => {
        const list = rates.filter((r) => r.category === c);
        if (!list.length) return null;
        return (
          <section key={c} aria-labelledby={`cat-${c}`}>
            <h2 id={`cat-${c}`} className="mb-3 flex items-center gap-2 text-base font-bold text-charcoal">
              <span aria-hidden className="h-4 w-1 bg-gold" />
              {rateCategoryTitles[c]}
            </h2>
            <div className="space-y-2">
              {list.map((r) => (
                <RateEditor
                  key={`${r.key}@${r.version}`}
                  rate={r}
                  defaults={Object.fromEntries((defaultRates.find((x) => x.key === r.key)?.params ?? []).map((p) => [p.key, p.value]))}
                />
              ))}
            </div>
          </section>
        );
      })}
      <section aria-labelledby="hist">
        <h2 id="hist" className="mb-3 text-base font-bold text-charcoal">
          آخر التعديلات
        </h2>
        {history.length ? (
          <ul className="divide-y divide-charcoal/10 border border-charcoal/10 bg-white text-sm">
            {history.map((h) => (
              <li key={h.id} className="flex flex-wrap justify-between gap-2 px-4 py-2.5">
                <span>
                  {names[h.key] ?? h.key} — إصدار {h.version}
                  {h.note && <span className="text-muted"> · {h.note}</span>}
                </span>
                <span className="text-xs text-muted">{fmtDateTime(h.createdAt)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">لم تُعدّل أي قيمة بعد.</p>
        )}
      </section>
    </div>
  );
}
