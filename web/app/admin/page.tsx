import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { count, eq, inArray, ne } from "drizzle-orm";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import AdminNav from "@/components/admin/AdminNav";
import { requireUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { statusCounts } from "@/lib/requests/queries";
import type { RequestStatus } from "@/lib/db/schema";

export const metadata: Metadata = { title: "لوحة الإدارة", robots: { index: false } };

/**
 * الصفحة الرئيسية للوحة الإدارة: سوق الخدمات أولاً (طلبات السوق، مقدمو الخدمة بانتظار التفعيل، المستخدمون، النزاعات، الإعدادات).
 * قائمة طلبات المسار السابق (فريق المنصة) نُقلت كما هي إلى /admin/legacy-requests.
 */
export default function AdminPage() {
  return (
    <>
      <PageHeader title="لوحة الإدارة" description="إدارة سوق الخدمات الهندسية: الطلبات ومقدمو الخدمة والمستخدمون والنزاعات والإعدادات." />
      <AdminNav current="/admin" />
      <div className="mx-auto max-w-7xl px-6 py-10">
        <Suspense fallback={<Loading />}>
          <Overview />
        </Suspense>
      </div>
    </>
  );
}

/** حالات طلبات المسار السابق التي تنتظر إجراء الإدارة (نفس مجموعة «بانتظار الإدارة» في قائمته) */
const LEGACY_ACTION: RequestStatus[] = ["submitted", "pending_screening", "pending_quote", "assigning", "pending_qa", "ready_for_delivery"];

async function Overview() {
  await requireUser(["admin"], "/admin");
  const db = await getDb();
  const [[mr], [engPending], [coPending], [users], [disputes], legacy] = await Promise.all([
    db.select({ n: count() }).from(schema.marketRequests).where(ne(schema.marketRequests.status, "draft")),
    db.select({ n: count() }).from(schema.engineerProfiles).where(eq(schema.engineerProfiles.status, "pending_verification")),
    db.select({ n: count() }).from(schema.companyProfiles).where(eq(schema.companyProfiles.status, "pending_verification")),
    db.select({ n: count() }).from(schema.users),
    db.select({ n: count() }).from(schema.disputes).where(inArray(schema.disputes.status, ["open", "under_review"])),
    statusCounts(),
  ]);
  const legacyAction = LEGACY_ACTION.reduce((s, st) => s + (legacy[st] ?? 0), 0);
  const cards = [
    { href: "/admin/market-requests", title: "طلبات السوق", value: mr.n, note: "الطلبات المرسلة عبر السوق وحالاتها" },
    { href: "/admin/providers", title: "مقدمو الخدمة بانتظار التفعيل", value: engPending.n + coPending.n, note: `مهندسون ${engPending.n} · شركات ${coPending.n}`, attention: engPending.n + coPending.n > 0 },
    { href: "/admin/users", title: "المستخدمون", value: users.n, note: "الحسابات والصلاحيات" },
    { href: "/admin/disputes", title: "النزاعات والشكاوى المفتوحة", value: disputes.n, note: "مفتوحة أو قيد المراجعة", attention: disputes.n > 0 },
    { href: "/admin/settings", title: "إعدادات السوق", value: null, note: "العمولة ومراجعة الطلبات قبل النشر" },
  ];
  return (
    <div className="space-y-10">
      <section aria-labelledby="market-h">
        <h2 id="market-h" className="mb-4 font-semibold text-primary">سوق الخدمات الهندسية</h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="admin-cards">
          {cards.map((c) => (
            <li key={c.href}>
              <Link href={c.href} className={`flex h-full flex-col rounded-lg border bg-white p-5 shadow-xs transition-[border-color,box-shadow] hover:border-ies-gold hover:shadow-md ${c.attention ? "border-ies-gold/60" : "border-line"}`}>
                <span className="text-sm text-muted">{c.title}</span>
                {c.value !== null && <span className="mt-2 text-3xl font-bold text-charcoal">{c.value}</span>}
                <span className="mt-auto pt-3 text-xs text-muted">{c.note}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="tools-h" className="grid gap-4 md:grid-cols-2">
        <h2 id="tools-h" className="sr-only">
          الأدوات والمسار السابق
        </h2>
        <Link href="/admin/takeoff-rates" className="ies-card p-5 hover:border-ies-gold">
          <span className="font-semibold text-charcoal">مكتبة حصر الكميات والبيانات الهندسية</span>
          <span className="mt-1 block text-xs leading-6 text-muted">معدلات أداة الحصر الآلي (أداة مستقلة تعمل كما هي).</span>
        </Link>
        <Link href="/admin/legacy-requests" className="ies-card p-5 hover:border-ies-gold" data-testid="admin-legacy-link">
          <span className="font-semibold text-charcoal">طلبات المسار السابق (فريق المنصة)</span>
          <span className="mt-1 block text-xs leading-6 text-muted">
            {legacyAction > 0 ? `${legacyAction} طلب بانتظار إجراء الإدارة. ` : ""}الطلبات القائمة قبل السوق: الفرز والتسعير والتعيين والتسليم. لا تُنشأ فيه طلبات جديدة.
          </span>
        </Link>
      </section>
    </div>
  );
}
