import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { ExternalLink, FileDown, FileSpreadsheet, FileStack, Pencil } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import { btn } from "@/components/ui/controls";
import { BasisLegend, DerivedTable, fmtQ, GroupsView, MaterialsTable, NotesLists, SpacesBreakdown } from "@/components/takeoff/Results";
import { getCurrentUser } from "@/lib/auth/session";
import { getEstimate } from "@/lib/takeoff/server";
import { rateCategoryTitles } from "@/lib/takeoff/rates";
import { labelOf, options, spaceArea, totalArea } from "@/lib/takeoff/input";
import { groupTitles } from "@/lib/takeoff/types";
import { fmtDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "تقرير حصر الكميات", robots: { index: false } };

export default function EstimateReportPage({ params }: PageProps<"/quantities/estimates/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Report params={params} />
    </Suspense>
  );
}

async function Report({ params }: { params: PageProps<"/quantities/estimates/[id]">["params"] }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/quantities/estimates/${id}`);
  const e = await getEstimate(user, id);
  if (!e) notFound();
  const { input: d, result: r } = e;
  const rateNames = Object.fromEntries(e.rates.map((x) => [x.key, x.name]));
  const pending = e.rates.filter((x) => !x.approved).length;
  /** تقارير الإصدار 2 (بمخططات محدودة) مبنية على المخطط المعماري وفضاءاته */
  const v2 = d.spaces.length > 0;
  const derivedOf = (k: string) => r.derived.find((x) => x.key === k)?.value;

  return (
    <>
      <PageHeader
        title={e.title}
        description={
          <>
            {v2 ? "تقرير حصر كميات بمخططات محدودة" : "تقرير حصر تقديري"} رقم <span dir="ltr">{e.number}</span> — صدر {fmtDateTime(e.createdAt)}. النتائج المعتمدة على معدلات هندسية
            تقديرية وليست نهائية.
          </>
        }
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "حصر الكميات", href: "/quantities" }, { label: e.number }]}
        actions={
          <div className="flex flex-wrap gap-2">
            <a href={`/api/takeoff/${e.id}/pdf`} className={btn.primary}>
              <FileDown aria-hidden className="size-4" /> PDF
            </a>
            <a href={`/api/takeoff/${e.id}/xlsx`} className={btn.outline}>
              <FileSpreadsheet aria-hidden className="size-4" /> Excel
            </a>
            {user.id === e.ownerId && (
              <Link href={`/quantities/estimate?from=${e.id}`} className={btn.outline}>
                <Pencil aria-hidden className="size-4" /> تعديل المدخلات
              </Link>
            )}
          </div>
        }
      />
      <div className="mx-auto max-w-6xl space-y-12 px-6 py-10">
        {pending > 0 && (
          <p role="note" className="border border-ies-gold/60 bg-sand/70 p-4 text-sm leading-7 text-charcoal rounded-lg">
            {pending} من المعدلات المستخدمة قيم ابتدائية لم يعتمدها مهندس المنصة بعد. الكميات المعتمدة عليها للتقدير الأولي فقط، ولا تصلح للتعاقد أو الشراء قبل مراجعتها.
          </p>
        )}

        <Block n={1} title="معلومات المشروع">
          <dl className="grid gap-px overflow-hidden rounded-lg border border-line bg-line text-sm sm:grid-cols-2 lg:grid-cols-3">
            {[
              ["اسم المشروع", d.project.name],
              ["صاحب المشروع", d.project.owner],
              ["الهاتف", <span key="p" dir="ltr">{d.project.phone}</span>],
              ["الموقع", [d.project.governorate, d.project.location].filter(Boolean).join(" — ") || "—"],
              ["نوع المشروع", "بيت سكني"],
              ["مساحة الأرض", d.project.landArea ? `${fmtQ(d.project.landArea)} م²` : "—"],
              ["واجهة × عمق الأرض", d.project.frontage && d.project.depth ? `${fmtQ(d.project.frontage)} × ${fmtQ(d.project.depth)} م` : "—"],
              v2
                ? ["الفضاءات / الحمامات / المطابخ (من المخطط)", `${derivedOf("spaces") ?? "—"} / ${derivedOf("baths") ?? "—"} / ${derivedOf("kitchens") ?? "—"}`]
                : ["الحمامات / المطابخ", `${d.rooms.bathrooms ?? "—"} / ${d.rooms.kitchens ?? "—"}`],
              [
                "المخطط المعماري",
                d.plan ? (
                  <a key="pl" href={`/api/takeoff/plans/${d.plan.id}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 font-semibold text-info underline underline-offset-4">
                    <ExternalLink aria-hidden className="size-3.5" /> {d.plan.name}
                  </a>
                ) : (
                  "— (تقرير صادر قبل اشتراط المخطط)"
                ),
              ],
              ["المجموعات المحسوبة", d.groups.map((g) => groupTitles[g]).join("، ")],
            ].map(([k, v], i) => (
              <div key={i} className="bg-white px-4 py-3">
                <dt className="text-xs text-muted">{k}</dt>
                <dd className="mt-0.5 text-charcoal">{v}</dd>
              </div>
            ))}
          </dl>
        </Block>

        <Block n={2} title={v2 ? "الطوابق وفضاءات المخطط المعماري" : "مساحات الطوابق"}>
          <div tabIndex={0} role="region" aria-label="جدول الطوابق والمساحات" className="overflow-x-auto border border-line">
            <table className="w-full min-w-[420px] text-sm">
              <thead className="bg-sand text-xs text-charcoal">
                <tr>
                  <th className="px-4 py-2.5 text-start font-semibold">الطابق</th>
                  <th className="px-4 py-2.5 text-start font-semibold">مساحة البناء (م²)</th>
                  <th className="px-4 py-2.5 text-start font-semibold">الارتفاع (م)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {d.floors.map((f) => (
                  <tr key={f.id}>
                    <td className="px-4 py-2.5">{f.name}</td>
                    <td className="px-4 py-2.5 tabular-nums">{fmtQ(f.area)}</td>
                    <td className="px-4 py-2.5 tabular-nums">{fmtQ(f.height)}</td>
                  </tr>
                ))}
                <tr className="bg-sand/50 font-bold">
                  <td className="px-4 py-2.5">الإجمالي (محسوب تلقائياً)</td>
                  <td className="px-4 py-2.5 tabular-nums">{fmtQ(totalArea(d))}</td>
                  <td className="px-4 py-2.5" />
                </tr>
              </tbody>
            </table>
          </div>
          {v2 && (
            <div className="mt-6">
              <p className="mb-2 text-sm font-bold text-info">جدول الفضاءات</p>
              <p className="mb-2 text-xs text-muted">
                {d.extraction ? `اقتُرح آلياً من المخطط (${d.extraction.count} فضاء) ثم راجعه المستخدم. ` : "أُدخل يدوياً من المخطط. "}
                السطور الموسومة «آلي» لم يعدّلها المستخدم. يخضع الجدول لمراجعة فريق المنصة عند طلب الاعتماد.
              </p>
              <div tabIndex={0} role="region" aria-label="جدول الفضاءات المستخرجة من المخطط" className="overflow-x-auto border border-info/25">
                <table className="w-full min-w-[560px] text-sm">
                  <thead className="bg-info-soft text-xs text-info">
                    <tr>
                      <th className="px-3 py-2 text-start font-semibold">الطابق</th>
                      <th className="px-3 py-2 text-start font-semibold">الفضاء</th>
                      <th className="px-3 py-2 text-start font-semibold">النوع</th>
                      <th className="px-3 py-2 text-start font-semibold">الأبعاد (م)</th>
                      <th className="px-3 py-2 text-start font-semibold">العدد</th>
                      <th className="px-3 py-2 text-start font-semibold">المساحة (م²)</th>
                      <th className="px-3 py-2 text-start font-semibold">المصدر</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {d.spaces.map((x) => (
                      <tr key={x.id}>
                        <td className="px-3 py-2">{d.floors.find((f) => f.id === x.floorId)?.name}</td>
                        <td className="px-3 py-2">{x.name || "—"}</td>
                        <td className="px-3 py-2">{labelOf(options.spaceType, x.type)}</td>
                        <td className="px-3 py-2 tabular-nums" dir="ltr">
                          {fmtQ(x.length)} × {fmtQ(x.width)}
                        </td>
                        <td className="px-3 py-2 tabular-nums">{x.count}</td>
                        <td className="px-3 py-2 tabular-nums text-ok">{fmtQ(Math.round(spaceArea(x) * 100) / 100)}</td>
                        <td className="px-3 py-2 text-xs">{x.source === "ai" ? <span className="text-warn">آلي</span> : <span className="text-info">مراجَع</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          <p className="mt-4 text-xs text-muted">قيم مشتقة من بيانات المشروع وتُبنى عليها الحسابات:</p>
          <div className="mt-2">
            <DerivedTable rows={r.derived} />
          </div>
        </Block>

        <Block n={3} title="ملخص الكميات (المواد)">
          <MaterialsTable rows={r.materials} />
        </Block>

        <Block n={4} title="فقرات العمل والمواد المرتبطة بكل فقرة">
          <div className="mb-4">
            <BasisLegend counts={r.counts} />
          </div>
          {r.spaces && r.spaces.length > 0 && (
            <div className="mb-6">
              <p className="mb-2 text-sm font-bold text-svc">ما استنتجته المنصة لكل فضاء (كهرباء وصحيات)</p>
              <SpacesBreakdown rows={r.spaces} />
            </div>
          )}
          <GroupsView groups={r.groups} rateNames={rateNames} />
        </Block>

        <Block n={5} title="المعلومات الناقصة والافتراضات والملاحظات الهندسية">
          <NotesLists result={r} />
        </Block>

        <Block n={6} title="معدلات الاستهلاك المستخدمة">
          <p className="mb-3 text-xs leading-6 text-muted">لقطة من مكتبة المعدلات لحظة إصدار التقرير — لا تتغير بتعديل المكتبة لاحقاً.</p>
          <div tabIndex={0} role="region" aria-label="جدول معدلات الاستهلاك المستخدمة" className="overflow-x-auto border border-line">
            <table className="w-full min-w-[760px] text-xs">
              <thead className="bg-sand text-charcoal">
                <tr>
                  <th className="px-3 py-2.5 text-start font-semibold">المعدل</th>
                  <th className="px-3 py-2.5 text-start font-semibold">القيم</th>
                  <th className="px-3 py-2.5 text-start font-semibold">الهدر</th>
                  <th className="px-3 py-2.5 text-start font-semibold">المصدر</th>
                  <th className="px-3 py-2.5 text-start font-semibold">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line align-top">
                {e.rates.map((x) => (
                  <tr key={x.key}>
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-charcoal">{x.name}</p>
                      <p className="text-muted">{rateCategoryTitles[x.category]}</p>
                    </td>
                    <td className="px-3 py-2.5 leading-6">
                      {x.params.length ? x.params.map((p) => `${p.label}: ${p.value} ${p.unit}`).join(" · ") : "—"}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums">{x.wastePct}%</td>
                    <td className="max-w-xs px-3 py-2.5 leading-6 text-muted">{x.source}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {x.approved ? "معتمد" : "بانتظار الاعتماد"}
                      <span className="block text-muted">
                        إصدار {x.version} · {x.updatedAt}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-muted">
            إصدار محرك الحساب {e.engineVersion} · بصمة المكتبة <span dir="ltr">{e.ratesFingerprint}</span>
          </p>
        </Block>

        <section className="flex flex-col items-start gap-4 border border-line bg-sand/50 p-6 md:flex-row md:items-center md:justify-between rounded-lg">
          <div>
            <p className="font-bold text-charcoal">تحتاج كميات دقيقة للتعاقد أو الشراء؟</p>
            <p className="mt-1 text-sm leading-7 text-muted">إن توفرت لديك المخططات كاملة (إنشائي، كهربائي، صحي)، اطلب الحصر من مهندس أو شركة في المنصة وفق الأبعاد والتفاصيل الفعلية، وقارن بين العروض.</p>
          </div>
          <Link href="/services/quantity-surveying/qs-full-project" className={btn.dark}>
            <FileStack aria-hidden className="size-4" /> حصر كميات بمخططات كاملة
          </Link>
        </section>
        <p className="text-xs leading-6 text-muted">
          {labelOf(options.concrete, d.structure.concrete)} · الحصر منفصل عن التسعير: لا تتضمن هذه الكميات أسعار مواد أو أجور تنفيذ.
        </p>
      </div>
    </>
  );
}

function Block({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`b-${n}`}>
      <h2 id={`b-${n}`} className="mb-4 flex items-center gap-3 text-lg font-semibold text-heading">
        <span aria-hidden className="flex size-7 items-center justify-center bg-primary text-xs text-white tabular-nums">
          {n}
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}
