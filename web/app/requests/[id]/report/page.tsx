import { brand } from "@/lib/brand";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import Loading from "@/components/ui/Loading";
import PrintButton from "@/components/requests/PrintButton";
import { requireUser } from "@/lib/auth/session";
import { ActionError, loadRequest, usersByIds } from "@/lib/requests/core";
import { quantityItemsOf, reviewCommentsOf } from "@/lib/requests/queries";
import { resolutionLabels, severityLabels } from "@/lib/requests/review-labels";
import { getService } from "@/lib/data/services";
import { fmtDate } from "@/lib/format";
import type { ServiceRequest } from "@/lib/db/schema";

export const metadata: Metadata = { title: "تقرير الطلب", robots: { index: false } };

const CLIENT_VISIBLE = ["delivered", "completed", "revision_requested"];

export default function ReportPage({ params }: PageProps<"/requests/[id]/report">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-6 py-16">
          <Loading />
        </div>
      }
    >
      <Report params={params} />
    </Suspense>
  );
}

const n = (v: string | null) => (v == null ? "" : Number(v).toLocaleString("en-US", { maximumFractionDigits: 3 }));

async function Report({ params }: { params: PageProps<"/requests/[id]/report">["params"] }) {
  const { id } = await params;
  const user = await requireUser(undefined, `/requests/${id}/report`);
  let req: ServiceRequest;
  try {
    req = await loadRequest(user, id);
  } catch (e) {
    if (e instanceof ActionError) notFound();
    throw e;
  }
  if (!["quantities", "design-review"].includes(req.serviceCode)) notFound();
  if (user.role === "client" && !CLIENT_VISIBLE.includes(req.status)) notFound();

  const people = await usersByIds([req.clientId]);
  const client = people.get(req.clientId);
  const service = getService(req.serviceCode)!;
  const isBoq = req.serviceCode === "quantities";
  const items = isBoq ? await quantityItemsOf(req.id) : [];
  const comments = isBoq ? [] : await reviewCommentsOf(req.id);
  const withPrice = items.some((i) => i.unitPrice !== null);
  const total = items.reduce((s, i) => s + (i.unitPrice ? Number(i.quantity) * Number(i.unitPrice) : 0), 0);
  const bySeverity = Object.keys(severityLabels).map((k) => ({ k, count: comments.filter((c) => c.severity === k).length }));

  return (
    <div className="mx-auto max-w-5xl px-6 py-10 print:max-w-none print:px-0 print:py-0">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/requests/${req.id}`} className="flex items-center gap-2 text-sm text-muted hover:text-charcoal">
          <ArrowRight aria-hidden className="size-4 ltr:rotate-180" /> العودة إلى الطلب
        </Link>
        <PrintButton />
      </div>

      <article className="bg-white text-charcoal">
        <header className="flex items-start justify-between gap-6 border-b-2 border-gold pb-6">
          <div>
            <p className="text-xs font-semibold tracking-wide text-gold-ink">
              <span dir="ltr">{brand.short}</span> — {brand.fullName}
            </p>
            <h1 className="mt-2 text-2xl font-bold">{isBoq ? "جدول الكميات" : "تقرير مراجعة التصاميم"}</h1>
            <p className="mt-1 text-sm text-muted">
              {service.title}
              {req.title ? ` — ${req.title}` : ""}
            </p>
          </div>
          <dl className="shrink-0 text-xs leading-6">
            <div className="flex gap-2">
              <dt className="text-muted">رقم الطلب:</dt>
              <dd className="font-mono font-semibold">{req.number}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="text-muted">العميل:</dt>
              <dd>{client?.fullName ?? "—"}</dd>
            </div>
            {req.governorate && (
              <div className="flex gap-2">
                <dt className="text-muted">المحافظة:</dt>
                <dd>{req.governorate}</dd>
              </div>
            )}
            <div className="flex gap-2">
              <dt className="text-muted">تاريخ التقرير:</dt>
              <dd>{fmtDate(new Date())}</dd>
            </div>
          </dl>
        </header>

        {isBoq ? (
          <table className="mt-8 w-full border-collapse text-sm">
            <thead>
              <tr className="bg-charcoal text-white">
                <th className="border border-charcoal px-2 py-2 text-start">رقم</th>
                <th className="border border-charcoal px-2 py-2 text-start">الوصف</th>
                <th className="border border-charcoal px-2 py-2">الوحدة</th>
                <th className="border border-charcoal px-2 py-2">الكمية</th>
                <th className="border border-charcoal px-2 py-2">الهدر %</th>
                {withPrice && <th className="border border-charcoal px-2 py-2">سعر الوحدة</th>}
                {withPrice && <th className="border border-charcoal px-2 py-2">المبلغ</th>}
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.id} className="break-inside-avoid align-top">
                  <td className="border border-charcoal/20 px-2 py-1.5 font-mono text-xs">{i.itemNo}</td>
                  <td className="border border-charcoal/20 px-2 py-1.5">
                    {i.description}
                    {(i.location || i.drawingRef) && <div className="text-xs text-muted">{[i.location, i.drawingRef].filter(Boolean).join(" — ")}</div>}
                    {i.measurementBasis && <div className="text-xs text-muted">أساس القياس: {i.measurementBasis}</div>}
                  </td>
                  <td className="border border-charcoal/20 px-2 py-1.5 text-center">{i.unit}</td>
                  <td className="border border-charcoal/20 px-2 py-1.5 text-center font-mono" dir="ltr">
                    {n(i.quantity)}
                  </td>
                  <td className="border border-charcoal/20 px-2 py-1.5 text-center font-mono" dir="ltr">
                    {n(i.wastePct)}
                  </td>
                  {withPrice && (
                    <td className="border border-charcoal/20 px-2 py-1.5 text-center font-mono" dir="ltr">
                      {n(i.unitPrice)}
                    </td>
                  )}
                  {withPrice && (
                    <td className="border border-charcoal/20 px-2 py-1.5 text-center font-mono" dir="ltr">
                      {i.unitPrice ? (Number(i.quantity) * Number(i.unitPrice)).toLocaleString("en-US", { maximumFractionDigits: 0 }) : ""}
                    </td>
                  )}
                </tr>
              ))}
              {items.length === 0 && (
                <tr>
                  <td colSpan={7} className="border border-charcoal/20 px-2 py-6 text-center text-muted">
                    لا توجد بنود.
                  </td>
                </tr>
              )}
            </tbody>
            {withPrice && (
              <tfoot>
                <tr className="bg-sand font-bold">
                  <td colSpan={6} className="border border-charcoal/20 px-2 py-2 text-end">
                    الإجمالي (دينار عراقي)
                  </td>
                  <td className="border border-charcoal/20 px-2 py-2 text-center font-mono" dir="ltr">
                    {total.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        ) : (
          <>
            <section className="mt-8 grid grid-cols-4 gap-3">
              {bySeverity.map((s) => (
                <div key={s.k} className="border border-charcoal/15 p-3 text-center">
                  <p className="text-2xl font-bold">{s.count}</p>
                  <p className="text-xs text-muted">ملاحظات {severityLabels[s.k]}</p>
                </div>
              ))}
            </section>
            <ol className="mt-8 space-y-4">
              {comments.map((c) => (
                <li key={c.id} className="break-inside-avoid border border-charcoal/15 p-4">
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                    <span className="font-mono font-bold">#{c.commentNo}</span>
                    <span>التخصص: {c.discipline}</span>
                    <span>الأهمية: {severityLabels[c.severity] ?? c.severity}</span>
                    <span>الحالة: {resolutionLabels[c.resolutionStatus] ?? c.resolutionStatus}</span>
                    {c.drawingRef && <span>المرجع: {c.drawingRef}</span>}
                  </div>
                  <p className="mt-2 whitespace-pre-line text-sm leading-7">{c.description}</p>
                  {c.impact && <p className="mt-1 text-xs leading-6 text-muted">الأثر: {c.impact}</p>}
                  {c.recommendation && <p className="mt-1 text-sm leading-7">التوصية: {c.recommendation}</p>}
                </li>
              ))}
              {comments.length === 0 && <li className="text-sm text-muted">لا توجد ملاحظات.</li>}
            </ol>
          </>
        )}

        <footer className="mt-10 border-t border-charcoal/15 pt-4 text-xs leading-6 text-muted">
          هذا المستند مُعدّ وفق المعلومات والمخططات المقدّمة من العميل حتى تاريخه. الكميات والملاحظات تقديرية هندسياً ولا تُغني عن التحقق الميداني والمطابقة مع
          المخططات المعتمدة والمواصفات النافذة.
        </footer>
      </article>
    </div>
  );
}
