import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import { VerifiedBadge } from "@/components/market/bits";
import { ProposalStatusPill } from "@/components/market/requests/RequestViews";
import { getCurrentUser } from "@/lib/auth/session";
import { getRequestRow, proposalsForRequest, requestNumber } from "@/lib/market/requests";
import { providerTrust } from "@/lib/market/providers";
import { fmtDate, fmtIqd } from "@/lib/format";
import { btn } from "@/components/ui/controls";

export const metadata: Metadata = { title: "مقارنة العروض", robots: { index: false } };

export default function ComparePage({ params }: PageProps<"/my-requests/[id]/compare">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user?.phone) redirect(`/login?next=/my-requests/${id}/compare`);
  const row = await getRequestRow(id);
  if (!row || row.request.clientId !== user.id) notFound();
  const r = row.request;
  const list = (await proposalsForRequest(r.id)).filter((p) => p.status !== "withdrawn");
  const minPrice = Math.min(...list.map((p) => p.price));
  const minDays = Math.min(...list.map((p) => p.durationDays));
  const maxRev = Math.max(...list.map((p) => p.revisionsIncluded));
  // مؤشرات عامة من الملف المهني (قراءة فقط): التقييم والخبرة
  const trust = await providerTrust(list.map((p) => ({ type: p.providerType, id: p.providerId })));
  const trustOf = (p: (typeof list)[number]) => trust.get(`${p.providerType}:${p.providerId}`);

  const rows: { label: string; cell: (p: (typeof list)[number]) => React.ReactNode }[] = [
    { label: "الحالة", cell: (p) => <ProposalStatusPill status={p.status} /> },
    { label: "السعر", cell: (p) => <span className={p.price === minPrice ? "font-bold text-ok" : "font-bold"}>{fmtIqd(p.price)}{p.price === minPrice && list.length > 1 ? " (الأقل)" : ""}</span> },
    { label: "المدة", cell: (p) => <span className={p.durationDays === minDays && list.length > 1 ? "font-semibold text-ok" : ""}>{p.durationDays} يوماً</span> },
    { label: "البدء / التسليم", cell: (p) => `${p.startDate ? fmtDate(p.startDate) : "عند الاتفاق"} / ${p.deliveryDate ? fmtDate(p.deliveryDate) : "حسب المدة"}` },
    { label: "التعديلات المشمولة", cell: (p) => <span className={p.revisionsIncluded === maxRev && maxRev > 0 && list.length > 1 ? "font-semibold text-ok" : ""}>{p.revisionsIncluded}</span> },
    {
      label: "المخرجات",
      cell: (p) => (
        <ul className="list-inside list-disc">
          {p.deliverables.map((d, i) => (
            <li key={i}>{d}</li>
          ))}
        </ul>
      ),
    },
    { label: "الملفات المسلَّمة", cell: (p) => p.deliveryFiles || "—" },
    { label: "لا يشمل", cell: (p) => p.exclusions || "—" },
    { label: "شروط الدفع", cell: (p) => p.paymentTerms || "—" },
    { label: "مقدم الخدمة", cell: (p) => `${p.provider.subtitle}${p.provider.place ? ` · ${p.provider.place}` : ""} · أنجز ${p.provider.completed} عبر المنصة` },
    {
      label: "تقييم العملاء",
      cell: (p) => {
        const r = trustOf(p)?.rating;
        return r ? `${r.average} من 5 (${r.count} تقييم)` : <span className="text-muted">لا تقييمات بعد</span>;
      },
    },
    { label: "الخبرة", cell: (p) => trustOf(p)?.experience ?? <span className="text-muted">—</span> },
    {
      label: "الملف المهني",
      cell: (p) =>
        p.provider.href ? (
          <Link href={p.provider.href} className="font-semibold text-gold-ink underline decoration-gold/50 underline-offset-4 hover:text-charcoal">
            عرض الملف
          </Link>
        ) : (
          <span className="text-muted">غير متاح للعموم</span>
        ),
    },
  ];

  return (
    <>
      <PageHeader
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "طلباتي", href: "/my-requests" }, { label: requestNumber(r.number), href: `/my-requests/${r.id}` }, { label: "مقارنة العروض" }]}
        title="مقارنة العروض"
        description={`${r.title} — ${list.length} عروض. السعر الأقل ليس دائماً الأنسب: قارن المخرجات والتعديلات المشمولة وما لا يشمله العرض.`}
      />
      <div className="mx-auto max-w-7xl px-6 py-10">
        {list.length === 0 ? (
          <p className="text-sm text-muted">لا توجد عروض للمقارنة.</p>
        ) : (
          <div tabIndex={0} role="region" aria-label="جدول مقارنة العروض" className="overflow-x-auto ies-card">
            <table className="w-full min-w-[640px] text-sm" data-testid="compare-table">
              <thead>
                <tr className="bg-sand">
                  <th scope="col" className="w-40 px-4 py-3 text-start text-xs font-medium text-muted">البند</th>
                  {list.map((p) => (
                    <th key={p.id} scope="col" className="px-4 py-3 text-start align-top">
                      <span className="flex flex-wrap items-center gap-2 font-bold text-charcoal">
                        {p.provider.href ? (
                          <Link href={p.provider.href} className="underline decoration-gold/50 underline-offset-4 hover:text-gold-ink">
                            {p.provider.name}
                          </Link>
                        ) : (
                          p.provider.name
                        )}{" "}
                        <VerifiedBadge verified={p.provider.verified} />
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((row) => (
                  <tr key={row.label}>
                    <th scope="row" className="px-4 py-3 text-start align-top text-xs font-medium text-muted">{row.label}</th>
                    {list.map((p) => (
                      <td key={p.id} className="px-4 py-3 align-top leading-7 text-charcoal">{row.cell(p)}</td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <td />
                  {list.map((p) => (
                    <td key={p.id} className="px-4 py-4">
                      <Link href={`/my-requests/${r.id}/proposals/${p.id}`} className={btn.dark}>
                        التفاصيل والقرار
                      </Link>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
