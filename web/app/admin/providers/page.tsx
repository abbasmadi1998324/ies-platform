import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { desc, eq, sql } from "drizzle-orm";
import PageHeader from "@/components/ui/PageHeader";
import AdminNav from "@/components/admin/AdminNav";
import Loading from "@/components/ui/Loading";
import { requireUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { STATUS_LABELS, type ProviderStatus } from "@/lib/market/provider-account";
import { COMPANY_KINDS } from "@/lib/market/providers";
import { fmtDate } from "@/lib/format";

export const metadata: Metadata = { title: "مقدمو الخدمة | لوحة الإدارة", robots: { index: false } };

const TABS: (ProviderStatus | "all")[] = ["pending_verification", "incomplete", "active", "verified", "rejected", "suspended", "banned", "all"];

export default function ProvidersAdmin({ searchParams }: PageProps<"/admin/providers">) {
  return (
    <>
      <PageHeader title="مقدمو الخدمة" description="مراجعة ملفات المهندسين والشركات ووثائق التحقق وتغيير حالتها. كل قرار يُسجَّل." crumbs={[{ label: "لوحة الإدارة", href: "/admin" }, { label: "مقدمو الخدمة" }]} />
      <AdminNav current="/admin/providers" />
      <div className="mx-auto max-w-7xl px-6 py-10">
        <Suspense fallback={<Loading />}>
          <List searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function List({ searchParams }: { searchParams: PageProps<"/admin/providers">["searchParams"] }) {
  await requireUser(["admin"], "/admin/providers");
  const sp = await searchParams;
  const tab = (TABS as string[]).includes(String(sp.status)) ? (String(sp.status) as (typeof TABS)[number]) : "pending_verification";
  const db = await getDb();
  const E = schema.engineerProfiles;
  const C = schema.companyProfiles;
  const [eng, com, counts] = await Promise.all([
    db
      .select({ id: E.userId, name: E.displayName, status: E.status, governorate: E.governorate, updated: E.updatedAt, phone: schema.users.phone })
      .from(E)
      .innerJoin(schema.users, eq(schema.users.id, E.userId))
      .where(tab === "all" ? undefined : eq(E.status, tab))
      .orderBy(desc(E.updatedAt))
      .limit(200),
    db
      .select({ id: C.id, name: C.name, kind: C.kind, status: C.status, governorate: C.governorate, updated: C.updatedAt })
      .from(C)
      .where(tab === "all" ? undefined : eq(C.status, tab))
      .orderBy(desc(C.updatedAt))
      .limit(200),
    db.execute(sql`select status::text as status, count(*)::int as n from (select status from engineer_profiles union all select status from company_profiles) t group by status`),
  ]);
  const countRows = ((counts as unknown as { rows?: { status: string; n: number }[] }).rows ?? (counts as unknown as { status: string; n: number }[])) as { status: string; n: number }[];
  const count = (s: string) => (s === "all" ? countRows.reduce((a, r) => a + Number(r.n), 0) : Number(countRows.find((r) => r.status === s)?.n ?? 0));
  const rows = [
    ...eng.map((e) => ({ href: `/admin/providers/engineer/${e.id}`, name: e.name, type: "مهندس مستقل", status: e.status, governorate: e.governorate, updated: e.updated })),
    ...com.map((c) => ({ href: `/admin/providers/company/${c.id}`, name: c.name, type: COMPANY_KINDS[c.kind] ?? "شركة", status: c.status, governorate: c.governorate, updated: c.updated })),
  ].sort((a, b) => +b.updated - +a.updated);

  return (
    <div className="space-y-6">
      <nav aria-label="تصفية حسب الحالة" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link
            key={t}
            href={`/admin/providers?status=${t}`}
            aria-current={tab === t ? "page" : undefined}
            className={`border px-3 py-1.5 text-sm ${tab === t ? "border-charcoal bg-charcoal text-white" : "border-charcoal/15 text-charcoal hover:border-charcoal"}`}
          >
            {t === "all" ? "الكل" : STATUS_LABELS[t]} ({count(t)})
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <p className="border border-dashed border-charcoal/20 p-10 text-center text-sm text-muted">لا توجد ملفات في هذه الحالة.</p>
      ) : (
        <ul className="divide-y divide-charcoal/10 border border-charcoal/10 bg-white">
          {rows.map((r) => (
            <li key={r.href}>
              <Link href={r.href} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-sand/50">
                <span>
                  <span className="block font-semibold text-charcoal">{r.name}</span>
                  <span className="text-xs text-muted">
                    {r.type} · {r.governorate ?? "—"} · آخر تعديل {fmtDate(r.updated)}
                  </span>
                </span>
                <span className="text-xs text-muted">{STATUS_LABELS[r.status]}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
