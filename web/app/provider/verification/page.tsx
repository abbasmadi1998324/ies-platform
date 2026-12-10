import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Download, Lock } from "lucide-react";
import ProviderShell from "@/components/provider/ProviderShell";
import DocUploader from "@/components/provider/DocUploader";
import Loading from "@/components/ui/Loading";
import { loadMyProvider } from "@/lib/market/provider-page";
import { DOC_KINDS } from "@/lib/market/provider-account";
import { archiveDocument } from "@/lib/actions/provider";
import { fmtDate } from "@/lib/format";
import { storageDriver } from "@/lib/storage";

export const metadata: Metadata = { title: "وثائق التحقق", robots: { index: false } };

const DOC_STATUS = { pending: "بانتظار المراجعة", accepted: "مقبولة", rejected: "مرفوضة" } as const;

export default function VerificationPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const p = await loadMyProvider("/provider/verification");
  if (p.kind === "new-company") redirect("/provider/profile");
  const kinds: Record<string, string> = p.kind === "engineer" ? DOC_KINDS.engineer : DOC_KINDS.company;
  const docs = p.kind === "engineer" ? p.engineer.docs : p.company.docs;
  const canEdit = p.kind === "engineer" || (p.ctx.kind === "company" && p.ctx.canEdit);

  return (
    <ProviderShell title="وثائق التحقق" current="/provider/verification" company={p.kind === "company"}>
      <div className="space-y-6">
        <p className="flex gap-2 border border-charcoal/10 bg-sand p-4 text-sm leading-7 text-charcoal">
          <Lock aria-hidden className="mt-1 size-4 shrink-0 text-gold-ink" />
          الوثائق خاصة: يطّلع عليها فريق التحقق في المنصة فقط ولا تظهر في صفحتك العامة. ارفع نسخاً واضحة. التوثيق يعني أن المنصة اطّلعت على الوثائق، ولا يغني عن المسؤولية المهنية والموافقات الرسمية.
        </p>
        {canEdit && storageDriver() !== "none" && (
          <section className="border border-charcoal/10 bg-white p-6">
            <DocUploader kinds={kinds} />
          </section>
        )}
        {storageDriver() === "none" && <p className="text-sm text-warn">خدمة تخزين الملفات غير مفعّلة حالياً.</p>}
        <section className="border border-charcoal/10 bg-white">
          {docs.length === 0 ? (
            <p className="p-6 text-sm text-muted">لم تُرفع وثائق بعد.</p>
          ) : (
            <ul className="divide-y divide-charcoal/10">
              {docs.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                  <div>
                    <p className="font-semibold text-charcoal">{kinds[d.kind] ?? d.kind}</p>
                    <p className="text-xs text-muted">
                      {d.fileName} · {fmtDate(d.createdAt)} · {DOC_STATUS[d.status]}
                      {d.note ? ` — ${d.note}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <a href={`/api/provider/documents/${d.id}`} className="inline-flex items-center gap-1 text-xs text-muted hover:text-charcoal">
                      <Download aria-hidden className="size-3.5" /> تحميل
                    </a>
                    {canEdit && d.status !== "accepted" && (
                      <form action={archiveDocument}>
                        <input type="hidden" name="id" value={d.id} />
                        <button className="text-xs text-muted underline hover:text-danger">إخفاء</button>
                      </form>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </ProviderShell>
  );
}
