import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CheckCircle2, Download, Eye } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import { btn, card } from "@/components/ui/controls";
import ContractBuilder from "@/components/contracts/ContractBuilder";
import ReopenButton from "@/components/contracts/ReopenButton";
import { getCurrentUser, requireUser } from "@/lib/auth/session";
import { contractVersions, getOwnedContract } from "@/lib/contracts/queries";
import { includedWorks } from "@/lib/contracts/validate";
import { normalizeContract, typeInfo } from "@/lib/contracts/types";
import { fmtDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "العقد | الحلول الهندسية", robots: { index: false } };

export default function ContractPage({ params, searchParams }: PageProps<"/contracts/[id]">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-6 py-16">
          <Loading />
        </div>
      }
    >
      <Contract params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Contract({ params, searchParams }: PageProps<"/contracts/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const user = (await getCurrentUser()) ?? (await requireUser(undefined, `/contracts/${id}`));
  const row = await getOwnedContract(user, id);
  if (!row) notFound();
  const data = normalizeContract(row.data);
  const info = typeInfo(data.type);
  const crumbs = [{ label: "الرئيسية", href: "/" }, { label: "العقود", href: "/contracts" }, { label: row.number ?? "مسودة" }];

  if (row.status === "draft") {
    return (
      <>
        <PageHeader
          title={row.title ?? info?.label ?? "عقد"}
          description={row.number ? `العقد ${row.number} مفتوح للتعديل. عند إصداره تُحفظ نسخة جديدة.` : "مسودة — تُحفظ عند الانتقال بين المراحل."}
          crumbs={crumbs}
        />
        <div className="mx-auto max-w-5xl px-6 py-10">
          <ContractBuilder key={`${row.status}-${row.updatedAt.getTime()}`} id={row.id} initialData={data} initialStep={row.currentStep} contact={{ name: user.fullName, phone: user.phone }} />
        </div>
      </>
    );
  }

  const versions = await contractVersions(row.id);
  const latest = versions[0];
  const works = includedWorks(data);
  return (
    <>
      <PageHeader
        title={row.title ?? info?.label ?? "عقد"}
        description={
          <>
            <span dir="ltr">{row.number}</span> · {info?.title}
          </>
        }
        crumbs={crumbs}
        actions={
          <>
            {latest && (
              <a href={`/api/contracts/${row.id}/pdf`} className={btn.primary}>
                <Download className="size-4" /> تحميل العقد (PDF)
              </a>
            )}
            <a href={`/api/contracts/${row.id}/preview`} target="_blank" rel="noopener" className={btn.outline}>
              <Eye className="size-4" /> عرض
            </a>
          </>
        }
      />
      <div className="mx-auto max-w-5xl space-y-8 px-6 py-10">
        {sp.issued && (
          <p role="status" className="flex items-center gap-2 border border-charcoal/10 bg-sand p-4 text-sm text-charcoal">
            <CheckCircle2 className="size-4 text-gold" /> صدر العقد بنجاح. حمّلوا الملف واطبعوه من نسختين، ثم يوقّع الطرفان على كل صفحة وعلى الملاحق.
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <Fact label="الطرف الأول (صاحب العمل)" value={data.parties.first.name} />
          <Fact label="الطرف الثاني (المقاول)" value={data.parties.second.name} />
          <Fact label="الأعمال المشمولة" value={`${works.length} عمل`} />
        </div>

        <section className={card}>
          <h2 className="border-b border-charcoal/10 px-5 py-3 text-sm font-bold text-charcoal">النسخ الصادرة</h2>
          <ul className="divide-y divide-charcoal/10">
            {versions.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                <span>
                  <span className="font-semibold text-charcoal">النسخة {v.version}</span>
                  <span className="ms-2 text-xs text-muted">
                    {fmtDateTime(v.createdAt)} · {v.pages} صفحة · {(v.sizeBytes / 1024).toFixed(0)} ك.ب
                  </span>
                  <span className="mt-0.5 block font-mono text-[10px] text-muted" dir="ltr" title="بصمة الملف SHA-256 للتحقق من أنه لم يُعدّل">
                    SHA-256: {v.sha256.slice(0, 32)}…
                  </span>
                </span>
                <a href={`/api/contracts/${row.id}/pdf?v=${v.version}`} className={btn.ghost}>
                  <Download className="size-4" /> تحميل
                </a>
              </li>
            ))}
          </ul>
        </section>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <ReopenButton id={row.id} />
          <Link href="/contracts" className={btn.ghost}>
            كل العقود
          </Link>
        </div>
        <p className="text-xs leading-6 text-muted">المنصة ليست طرفاً في هذا العقد ولا تراجع محتواه. يُنصح بمراجعته مع مهندس أو محامٍ قبل التوقيع.</p>
      </div>
    </>
  );
}

function Fact({ label, value }: { label: string; value: string | undefined }) {
  return (
    <div className="border border-charcoal/10 bg-white p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-sm font-semibold text-charcoal">{value || "—"}</p>
    </div>
  );
}
