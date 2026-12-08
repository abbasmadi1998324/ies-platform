import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Download, Info } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import { DefList, RequestStatusPill, Section } from "@/components/market/requests/RequestViews";
import { AgreementForm, RegeneratePdf, VersionDecision } from "./AgreementControls";
import { getCurrentUser } from "@/lib/auth/session";
import { getRequestRow, requestNumber } from "@/lib/market/requests";
import {
  AGREEMENT_LOCKED_STATUSES,
  EVENT_LABELS,
  MAX_MILESTONES,
  SIDE_LABELS,
  VERSION_STATUS_LABELS,
  agreementEvents,
  agreementNumber,
  agreementParties,
  agreementRole,
  agreementVersions,
  changedFields,
  ensureAgreement,
  getAgreementByRequest,
  type AgreementVersion,
} from "@/lib/market/agreements";
import type { AgreementTerms } from "@/lib/db/agreement-schema";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { fmtDate, fmtDateTime, fmtIqd } from "@/lib/format";
import { btn } from "@/components/ui/controls";

/** صفحة الاتفاق — نفس العرض للعميل (/my-requests/[id]/agreement) ومقدم الخدمة (/provider/requests/[id]/agreement) */
export default async function AgreementView({ requestId, viewer }: { requestId: string; viewer: "client" | "provider" }) {
  const base = viewer === "client" ? `/my-requests/${requestId}` : `/provider/requests/${requestId}`;
  const user = await getCurrentUser();
  if (!user || !user.phone) redirect(`/login?next=${encodeURIComponent(`${base}/agreement`)}`);
  if (!/^[0-9a-f-]{36}$/i.test(requestId)) notFound();
  const row = await getRequestRow(requestId);
  if (!row) notFound();
  // الصلاحية تُحسم من طرفي الاتفاق المسجّلين، والإنشاء لا يتم إلا لطرف فيه
  const r = row.request;
  const isClient = r.clientId === user.id;
  if (viewer === "client" && !isClient && user.role !== "admin") notFound();
  let a = await getAgreementByRequest(r.id);
  if (!a) {
    // لا يُنشأ الاتفاق إلا عند زيارة طرف فيه (العميل أو مقدم العرض المختار)
    if (!r.acceptedProposalId) notFound();
    const db = await getDb();
    const [p] = await db.select({ providerType: schema.proposals.providerType, providerId: schema.proposals.providerId }).from(schema.proposals).where(eq(schema.proposals.id, r.acceptedProposalId)).limit(1);
    const pre = p ? await agreementRole(user, { clientId: r.clientId, ...p }) : null;
    if (!pre || pre.side === "admin") notFound();
    const created = await ensureAgreement(r.id);
    if (!created) notFound();
    a = created;
  }
  const role = await agreementRole(user, a);
  if (!role || (viewer === "provider" && role.side !== "provider") || (viewer === "client" && role.side === "provider")) notFound();

  const [versions, events, parties] = await Promise.all([agreementVersions(a.id), agreementEvents(a.id), agreementParties(a)]);
  const current = versions.find((v) => v.version === a.currentVersion)!;
  const inForce = a.approvedVersion ? versions.find((v) => v.version === a.approvedVersion) ?? null : null;
  const pending = current.status === "pending" ? current : null;
  const locked = AGREEMENT_LOCKED_STATUSES.includes(r.status);
  const side = role.side;
  const canAct = side !== "admin" && role.canAct && !locked && a.status !== "cancelled";
  const previousOf = (v: AgreementVersion) => versions.find((x) => x.version < v.version) ?? null;
  const pdfHref = (v: number) => `/api/agreements/${a.id}/pdf?v=${v}`;

  return (
    <>
      <PageHeader
        crumbs={
          viewer === "client"
            ? [{ label: "الرئيسية", href: "/" }, { label: "طلباتي", href: "/my-requests" }, { label: requestNumber(r.number), href: base }, { label: "الاتفاق" }]
            : [{ label: "لوحة مقدم الخدمة", href: "/provider" }, { label: "الطلبات", href: "/provider/requests" }, { label: requestNumber(r.number), href: base }, { label: "الاتفاق" }]
        }
        title={`اتفاق الطلب: ${r.title}`}
        description={
          <span className="flex flex-wrap items-center gap-3">
            <RequestStatusPill status={r.status} />
            <span dir="ltr">{agreementNumber(a.number)}</span>
            <span>
              {parties.client.name} و{parties.provider.name}
            </span>
          </span>
        }
        actions={
          <Link href={base} className={btn.outline}>
            العودة إلى الطلب
          </Link>
        }
      />
      <div className="mx-auto grid max-w-7xl gap-6 px-6 py-10 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-6">
          {inForce ? (
            <Note tone="ok">
              النسخة {inForce.version} سارية بموافقة الطرفين منذ {fmtDateTime(inForce.approvedAt)}.
              {pending ? ` توجد نسخة معدّلة (${pending.version}) بانتظار الموافقة؛ تبقى النسخة ${inForce.version} سارية حتى يوافق الطرفان على التعديل.` : ""}
              {!pending && r.status === "awaiting_payment" ? " الخطوة التالية: إذن العميل ببدء العمل ثم إعلان مقدم الخدمة بدء التنفيذ من مساحة العمل. الدفع الإلكتروني غير مفعّل ولا تُحصَّل أي مبالغ عبر المنصة حالياً." : ""}{" "}
              <Link href={`${base}/workspace`} className="font-semibold underline">
                مساحة العمل
              </Link>
            </Note>
          ) : (
            <Note>الاتفاق لا يصبح سارياً إلا بموافقة الطرفين على النسخة نفسها. أي طرف يستطيع اقتراح تعديل، وكل تعديل نسخة جديدة تحتاج موافقة الطرفين من جديد.</Note>
          )}
          {locked && <Note tone="danger">الطلب في حالة لا تسمح بتعديل الاتفاق.</Note>}
          {side === "admin" && <Note>تطّلع بصفتك من إدارة المنصة. الموافقة والتعديل لطرفي الاتفاق فقط.</Note>}

          {pending && (
            <Section title={`النسخة ${pending.version} — ${VERSION_STATUS_LABELS.pending}`} id="pending-h">
              <div className="space-y-5">
                <VersionMeta v={pending} prev={previousOf(pending)} />
                <Approvals v={pending} />
                <TermsBlock t={pending.terms} />
                {side === "provider" && <Earnings price={pending.terms.price} bp={pending.commissionBp} />}
                {canAct &&
                  (user.phoneVerified ? (
                    <VersionDecision agreementId={a.id} version={pending.version} termsHash={pending.termsHash} approvedByMe={!!(side === "client" ? pending.clientApprovedAt : pending.providerApprovedAt)} />
                  ) : (
                    <Note>
                      وثّق رقم هاتفك أولاً لتتمكن من الموافقة على الاتفاق.{" "}
                      <Link href={`/account/verify-phone?next=${encodeURIComponent(`${base}/agreement`)}`} className="font-semibold underline">
                        توثيق الرقم
                      </Link>
                    </Note>
                  ))}
                {side === "provider" && !role.canAct && <p className="text-sm text-muted">دورك في الشركة يسمح بالاطلاع فقط؛ الموافقة لمالك الشركة أو مديرها.</p>}
              </div>
            </Section>
          )}

          {inForce && (
            <Section title={`النسخة السارية (${inForce.version})`} id="inforce-h">
              <div className="space-y-5">
                <Approvals v={inForce} />
                <PdfLine v={inForce} href={pdfHref(inForce.version)} canRetry={side !== "admin"} agreementId={a.id} />
                <TermsBlock t={inForce.terms} />
                {side === "provider" && <Earnings price={inForce.terms.price} bp={inForce.commissionBp} />}
              </div>
            </Section>
          )}

          {!pending && !inForce && (
            <Section title={`النسخة ${current.version} — ${VERSION_STATUS_LABELS[current.status]}`} id="last-h">
              <div className="space-y-5">
                <VersionMeta v={current} prev={previousOf(current)} />
                <TermsBlock t={current.terms} />
                <p className="text-sm text-muted">لا توجد نسخة بانتظار الموافقة. اقترح نسخة معدّلة أدناه.</p>
              </div>
            </Section>
          )}

          {canAct && (
            <Section title={inForce ? "اقتراح تعديل على الاتفاق" : "اقتراح نسخة معدّلة"} id="propose-h">
              <details className="group" open={!pending && !inForce}>
                <summary className="cursor-pointer text-sm font-semibold text-charcoal">فتح نموذج التعديل (يبدأ من نص النسخة {current.version})</summary>
                <div className="mt-5">
                  {user.phoneVerified ? (
                    <AgreementForm agreementId={a.id} baseVersion={current.version} initial={current.terms} maxMilestones={MAX_MILESTONES} />
                  ) : (
                    <p className="text-sm text-muted">وثّق رقم هاتفك أولاً لاقتراح تعديل.</p>
                  )}
                </div>
              </details>
            </Section>
          )}

          <Section title={`النسخ (${versions.length})`} id="versions-h">
            <ul className="divide-y divide-charcoal/10 border border-charcoal/10">
              {versions.map((v) => (
                <li key={v.id} className="flex flex-wrap items-center gap-3 p-4 text-sm">
                  <span className="font-bold text-charcoal">النسخة {v.version}</span>
                  <span className="text-muted">{VERSION_STATUS_LABELS[v.status]}</span>
                  <span className="text-muted">
                    {v.proposedSide === "system" ? "من العرض المختار" : `اقترحها ${SIDE_LABELS[v.proposedSide]}`} · {fmtDateTime(v.createdAt)}
                  </span>
                  <span className="text-muted">{fmtIqd(v.terms.price)} · {v.terms.durationDays} يوماً</span>
                  {v.status === "rejected" && v.rejectReason && <span className="w-full text-danger">رفضها {SIDE_LABELS[v.rejectedSide ?? ""]}: {v.rejectReason}</span>}
                  {v.changeNote && <span className="w-full text-muted">التعديل: {v.changeNote}</span>}
                  {v.pdfKey && (
                    <a href={pdfHref(v.version)} className="text-charcoal underline">
                      PDF
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </Section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="border border-charcoal/10 bg-white p-5">
            <p className="mb-3 text-sm font-bold text-charcoal">سجل الاتفاق</p>
            <ol className="space-y-3 text-sm">
              {events.map(({ e, actor }) => (
                <li key={e.id} className="border-r-2 border-gold/50 pr-3">
                  <p className="font-medium text-charcoal">
                    {EVENT_LABELS[e.action] ?? e.action}
                    {e.version ? ` — النسخة ${e.version}` : ""}
                  </p>
                  <p className="text-xs text-muted">
                    {SIDE_LABELS[e.side] ?? e.side}
                    {actor ? ` (${actor})` : ""} · {fmtDateTime(e.createdAt)}
                  </p>
                  {e.note && <p className="text-xs text-muted">{e.note}</p>}
                </li>
              ))}
            </ol>
          </div>
        </aside>
      </div>
    </>
  );
}

function VersionMeta({ v, prev }: { v: AgreementVersion; prev: AgreementVersion | null }) {
  const changed = changedFields(prev?.terms ?? null, v.terms);
  return (
    <div className="space-y-1 text-sm text-muted">
      <p>{v.proposedSide === "system" ? "أُنشئت من العرض المختار كما قدّمه مقدم الخدمة." : `اقترحها ${SIDE_LABELS[v.proposedSide]} في ${fmtDateTime(v.createdAt)}.`}</p>
      {v.changeNote && <p>سبب التعديل: {v.changeNote}</p>}
      {changed.length > 0 && <p>تغيّر عن النسخة {prev!.version}: <span className="font-semibold text-charcoal">{changed.join("، ")}</span></p>}
    </div>
  );
}

function Approvals({ v }: { v: AgreementVersion }) {
  const cell = (label: string, at: Date | null) => (
    <div className={`border p-3 text-sm ${at ? "border-ok/30 bg-ok-soft text-ok" : "border-charcoal/15 text-muted"}`}>
      <p className="font-semibold">{label}</p>
      <p>{at ? `وافق في ${fmtDateTime(at)}` : "لم يوافق بعد"}</p>
    </div>
  );
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {cell("العميل", v.clientApprovedAt)}
      {cell("مقدم الخدمة", v.providerApprovedAt)}
    </div>
  );
}

function TermsBlock({ t }: { t: AgreementTerms }) {
  return (
    <DefList
      rows={[
        { label: "نطاق العمل", value: <span className="whitespace-pre-line">{t.scope}</span> },
        { label: "السعر الإجمالي", value: fmtIqd(t.price) },
        { label: "مدة التنفيذ", value: `${t.durationDays} يوماً` },
        { label: "البدء / التسليم", value: `${t.startDate ? fmtDate(t.startDate) : "عند بدء التنفيذ"} — ${t.deliveryDate ? fmtDate(t.deliveryDate) : "وفق المدة"}` },
        {
          label: "المخرجات",
          value: (
            <ul className="list-inside list-disc space-y-1">
              {t.deliverables.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          ),
        },
        { label: "ملفات التسليم", value: t.deliveryFiles || "—" },
        { label: "التعديلات المشمولة", value: String(t.revisionsIncluded) },
        {
          label: "مراحل التنفيذ",
          value: t.milestones.length ? (
            <ul className="space-y-1">
              {t.milestones.map((m, i) => (
                <li key={i}>
                  {m.title} — {m.percent}% ({fmtIqd(Math.round((t.price * m.percent) / 100))})
                </li>
              ))}
            </ul>
          ) : (
            "لم تُحدد"
          ),
        },
        { label: "شروط الدفع", value: <span className="whitespace-pre-line">{t.paymentTerms || "—"}</span> },
        { label: "ما لا يشمله", value: <span className="whitespace-pre-line">{t.exclusions || "—"}</span> },
        { label: "ملاحظات", value: <span className="whitespace-pre-line">{t.notes || "—"}</span> },
      ]}
    />
  );
}

/** لمقدم الخدمة فقط: العمولة وصافي المستحق (حساب تقني — لا تحصيل فعلي في هذه المرحلة) */
function Earnings({ price, bp }: { price: number; bp: number }) {
  const fee = Math.round((price * bp) / 10000);
  return (
    <p className="border border-charcoal/10 bg-sand p-3 text-sm text-charcoal">
      عمولة المنصة {(bp / 100).toLocaleString("en-US")}%: {fmtIqd(fee)} · صافي مستحقك: <strong>{fmtIqd(price - fee)}</strong>
    </p>
  );
}

function PdfLine({ v, href, canRetry, agreementId }: { v: AgreementVersion; href: string; canRetry: boolean; agreementId: string }) {
  if (v.pdfKey)
    return (
      <a href={href} className={btn.outline}>
        <Download aria-hidden className="size-4" /> تنزيل الاتفاق النهائي PDF ({v.pdfPages} صفحة)
      </a>
    );
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted">{v.pdfError ?? "لم يُنشأ ملف PDF بعد."}</p>
      {canRetry && <RegeneratePdf agreementId={agreementId} version={v.version} />}
    </div>
  );
}

function Note({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "ok" | "danger" }) {
  const cls = { info: "border-info/25 bg-info-soft text-info", ok: "border-ok/30 bg-ok-soft text-ok", danger: "border-danger/30 bg-danger/5 text-danger" }[tone];
  return (
    <div role="status" className={`flex gap-2 border p-4 text-sm leading-7 ${cls}`}>
      <Info aria-hidden className="mt-1 size-4 shrink-0" />
      <span>{children}</span>
    </div>
  );
}
