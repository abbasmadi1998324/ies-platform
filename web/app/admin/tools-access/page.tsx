import type { Metadata } from "next";
import { Suspense } from "react";
import PageHeader from "@/components/ui/PageHeader";
import AdminNav from "@/components/admin/AdminNav";
import Loading from "@/components/ui/Loading";
import Badge from "@/components/ui/Badge";
import MigrationPending from "@/components/tools/MigrationPending";
import { GrantForm, RevokeGrant } from "@/components/tools/AdminTools";
import { requireUser } from "@/lib/auth/session";
import { listGrants } from "@/lib/tools/server";
import { grantActive } from "@/lib/tools/shared/access";
import { fmtDate, fmtDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "صلاحيات الأدوات | لوحة الإدارة", robots: { index: false } };

export default function ToolsAccessPage() {
  return (
    <>
      <PageHeader
        title="صلاحيات الأدوات المدفوعة"
        description="منح باقة «مدفوع» يدوياً لحسابات معينة لتجربة الأدوات المدفوعة قبل ربط الدفع، بتاريخ انتهاء اختياري. كل منح وإلغاء يُسجَّل مع اسم المدير وسببه، ولا تُحذف السجلات."
        crumbs={[{ label: "لوحة الإدارة", href: "/admin" }, { label: "صلاحيات الأدوات" }]}
      />
      <AdminNav current="/admin/tools-access" />
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <Suspense fallback={<Loading />}>
          <Content />
        </Suspense>
      </div>
    </>
  );
}

async function Content() {
  await requireUser(["admin"], "/admin/tools-access");
  const { grants, ready } = await listGrants();
  const now = new Date();
  return (
    <div className="space-y-10">
      {!ready && <MigrationPending />}
      {ready && (
        <section aria-labelledby="new" className="space-y-4">
          <h2 id="new" className="text-lg font-semibold text-heading">
            منح جديد
          </h2>
          <div className="ies-card p-4 sm:p-6">
            <GrantForm />
          </div>
        </section>
      )}
      <section aria-labelledby="list" className="space-y-4">
        <h2 id="list" className="text-lg font-semibold text-heading">
          المنح
        </h2>
        {grants.length ? (
          <ul className="divide-y divide-line ies-card text-sm" data-testid="grants">
            {grants.map((g) => {
              const active = grantActive(g, now);
              return (
                <li key={g.id} data-grant={g.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0 space-y-1">
                    <p className="text-ink">
                      <strong>{g.name ?? "—"}</strong>{" "}
                      <span dir="ltr" className="tabular-nums text-muted">
                        {g.phone}
                      </span>
                    </p>
                    <p className="text-xs text-muted">
                      {g.note} · من {fmtDateTime(g.createdAt)} {g.expiresAt ? `حتى ${fmtDate(g.expiresAt)}` : "بلا تاريخ انتهاء"}
                    </p>
                    {g.revokedAt && (
                      <p className="text-xs text-danger">
                        أُلغيت في {fmtDateTime(g.revokedAt)}: {g.revokeNote}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={active ? "ok" : "neutral"}>{active ? "سارية" : g.revokedAt ? "ملغاة" : "منتهية"}</Badge>
                    {!g.revokedAt && <RevokeGrant id={g.id} />}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted">لا توجد منح.</p>
        )}
      </section>
    </div>
  );
}
