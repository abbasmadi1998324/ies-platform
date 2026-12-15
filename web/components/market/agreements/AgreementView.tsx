import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CheckCircle2, CircleDashed, Download, FileSignature, Info } from "lucide-react";
import Tabs from "@/components/ui/Tabs";
import PageHeader from "@/components/ui/PageHeader";
import { RequestStatusPill, Section } from "@/components/market/requests/RequestViews";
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
      <div className="mx-auto max-w-7xl px-5 pb-12 pt-6 sm:px-6">
        <div className="mb-5 space-y-3">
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
        </div>

        <Tabs
          label="أقسام الاتفاق"
          tabs={[
            {
              id: "agreement",
              label: "الاتفاق",
              alert: pending && canAct && !(side === "client" ? pending.clientApprovedAt : pending.providerApprovedAt) ? "action" : undefined,
              panel: (
                <div className="space-y-6">
                  {pending && (
                    <TermsDoc
                      v={pending}
                      number={agreementNumber(a.number)}
                      title={`النسخة ${pending.version} — ${VERSION_STATUS_LABELS.pending}`}
                      id="pending-h"
                      tone="pending"
                      before={
                        <>
                          <VersionMeta v={pending} prev={previousOf(pending)} />
                          <Approvals v={pending} />
                        </>
                      }
                      after={
                        <>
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
                        </>
                      }
                    />
                  )}

                  {inForce && (
                    <TermsDoc
                      v={inForce}
                      number={agreementNumber(a.number)}
                      title={`النسخة السارية (${inForce.version})`}
                      id="inforce-h"
                      tone="inforce"
                      headerAction={<PdfLine v={inForce} href={pdfHref(inForce.version)} canRetry={side !== "admin"} agreementId={a.id} />}
                      before={<Approvals v={inForce} />}
                      after={side === "provider" ? <Earnings price={inForce.terms.price} bp={inForce.commissionBp} /> : null}
                    />
                  )}

                  {!pending && !inForce && (
                    <TermsDoc
                      v={current}
                      number={agreementNumber(a.number)}
                      title={`النسخة ${current.version} — ${VERSION_STATUS_LABELS[current.status]}`}
                      id="last-h"
                      tone="draft"
                      before={<VersionMeta v={current} prev={previousOf(current)} />}
                      after={<p className="text-sm text-muted">لا توجد نسخة بانتظار الموافقة. اقترح نسخة معدّلة أدناه.</p>}
                    />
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
                </div>
              ),
            },
            {
              id: "versions",
              label: "سجل النسخ",
              count: versions.length,
              panel: (
                <Section title={`النسخ (${versions.length})`} id="versions-h">
                  <ol className="relative space-y-4 border-s border-line ps-6">
                    {[...versions].reverse().map((v) => {
                      const live = inForce?.version === v.version;
                      return (
                        <li key={v.id} className="relative text-sm">
                          <span aria-hidden className={`absolute -start-[1.95rem] top-3 size-3 rounded-full border-2 border-white ring-1 ${live ? "bg-ok ring-ok/40" : v.status === "pending" ? "bg-khaki ring-khaki" : v.status === "rejected" ? "bg-danger ring-danger/40" : "bg-beige ring-line"}`} />
                          <div className={`rounded-lg border bg-white p-4 ${live ? "border-ok/40" : "border-line"}`}>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                              <span className="font-bold text-charcoal">النسخة {v.version}</span>
                              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${live ? "border-ok/30 bg-ok-soft text-ok" : v.status === "pending" ? "border-warn/30 bg-warn-soft text-warn" : v.status === "rejected" ? "border-danger/30 bg-danger-soft text-danger" : "border-line text-muted"}`}>
                                {VERSION_STATUS_LABELS[v.status]}
                              </span>
                              <span className="ms-auto font-semibold text-charcoal">
                                {fmtIqd(v.terms.price)} · {v.terms.durationDays} يوماً
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-muted">
                              {v.proposedSide === "system" ? "من العرض المختار" : `اقترحها ${SIDE_LABELS[v.proposedSide]}`} · {fmtDateTime(v.createdAt)}
                            </p>
                            {v.changeNote && <p className="mt-2 text-muted">التعديل: {v.changeNote}</p>}
                            {v.status === "rejected" && v.rejectReason && <p className="mt-2 text-danger">رفضها {SIDE_LABELS[v.rejectedSide ?? ""]}: {v.rejectReason}</p>}
                            {v.pdfKey && (
                              <a href={pdfHref(v.version)} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-gold-ink underline-offset-4 hover:underline">
                                <Download aria-hidden className="size-3.5" /> PDF
                              </a>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </Section>
              ),
            },
            {
              id: "log",
              label: "سجل الأحداث",
              count: events.length,
              panel: (
                <Section title="سجل الاتفاق" id="agr-log-h">
                  <ol className="relative space-y-4 border-s border-line ps-5 text-sm">
                    {events.map(({ e, actor }) => (
                      <li key={e.id} className="relative">
                        <span aria-hidden className="absolute -start-[1.6rem] top-1.5 size-2.5 rounded-full border-2 border-white bg-olive ring-1 ring-line" />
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
                </Section>
              ),
            },
          ]}
        />
      </div>
    </>
  );
}

/** نص الاتفاق بشكل وثيقة: أرقام رئيسية، النطاق، المراحل، والشروط — عرض فقط */
function TermsDoc({
  v,
  number,
  title,
  id,
  tone,
  headerAction,
  before,
  after,
}: {
  v: AgreementVersion;
  number: string;
  title: string;
  id: string;
  tone: "inforce" | "pending" | "draft";
  headerAction?: React.ReactNode;
  before?: React.ReactNode;
  after?: React.ReactNode;
}) {
  const t = v.terms;
  const head = { inforce: "on-deep", pending: "bg-gold-soft text-charcoal border-b border-khaki/60", draft: "bg-surface-2 text-charcoal border-b border-line" }[tone];
  const Icon = tone === "inforce" ? CheckCircle2 : tone === "pending" ? CircleDashed : FileSignature;
  return (
    <article className="ies-card overflow-hidden" aria-labelledby={id}>
      <header className={`flex flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-6 ${head}`}>
        <div className="flex items-center gap-3">
          <Icon aria-hidden className={`size-6 shrink-0 ${tone === "inforce" ? "text-khaki" : "text-gold-ink"}`} />
          <div>
            <p className={`text-xs ${tone === "inforce" ? "text-white/65" : "text-muted"}`} dir="ltr">
              {number}
            </p>
            <h2 id={id} className="text-base font-semibold">
              {title}
            </h2>
          </div>
        </div>
        {headerAction && <div className={tone === "inforce" ? "[&_a]:border-white/30 [&_a]:bg-white [&_a]:text-charcoal" : ""}>{headerAction}</div>}
      </header>

      <div className="space-y-6 p-5 sm:p-6">
        {before && <div className="space-y-4">{before}</div>}

        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line md:grid-cols-4">
          <Fig label="السعر الإجمالي" value={fmtIqd(t.price)} strong />
          <Fig label="مدة التنفيذ" value={`${t.durationDays} يوماً`} />
          <Fig label="التعديلات المشمولة" value={String(t.revisionsIncluded)} />
          <Fig label="البدء / التسليم" value={`${t.startDate ? fmtDate(t.startDate) : "عند بدء التنفيذ"} — ${t.deliveryDate ? fmtDate(t.deliveryDate) : "وفق المدة"}`} small />
        </dl>

        <div>
          <h3 className="text-xs font-semibold text-muted">نطاق العمل</h3>
          <p className="mt-1.5 whitespace-pre-line text-sm leading-7 text-charcoal">{t.scope}</p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <h3 className="text-xs font-semibold text-muted">المخرجات</h3>
            <ul className="mt-2 space-y-1.5 text-sm text-charcoal">
              {t.deliverables.map((d, i) => (
                <li key={i} className="flex gap-2">
                  <span aria-hidden className="mt-2.5 size-1.5 shrink-0 rounded-full bg-olive" />
                  {d}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-semibold text-muted">ملفات التسليم</h3>
            <p className="mt-2 text-sm text-charcoal">{t.deliveryFiles || "—"}</p>
          </div>
        </div>

        <div>
          <h3 className="text-xs font-semibold text-muted">مراحل التنفيذ</h3>
          {t.milestones.length ? (
            <div tabIndex={0} role="region" aria-label="جدول مراحل التنفيذ" className="mt-2 overflow-x-auto rounded-lg border border-line">
              <table className="w-full min-w-[22rem] text-sm">
                <tbody>
                  {t.milestones.map((m, i) => (
                    <tr key={i} className="border-b border-line last:border-0">
                      <td className="w-10 px-3 py-2.5 text-center font-bold text-muted">{i + 1}</td>
                      <td className="px-3 py-2.5 text-charcoal">{m.title}</td>
                      <td className="px-3 py-2.5 text-muted">{m.percent}%</td>
                      <td className="px-3 py-2.5 text-end font-semibold text-charcoal">{fmtIqd(Math.round((t.price * m.percent) / 100))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-2 text-sm text-charcoal">لم تُحدد</p>
          )}
        </div>

        <dl className="grid gap-5 border-t border-line pt-5 text-sm md:grid-cols-3">
          <div>
            <dt className="text-xs font-semibold text-muted">شروط الدفع</dt>
            <dd className="mt-1.5 whitespace-pre-line leading-7 text-charcoal">{t.paymentTerms || "—"}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-muted">ما لا يشمله</dt>
            <dd className="mt-1.5 whitespace-pre-line leading-7 text-charcoal">{t.exclusions || "—"}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-muted">ملاحظات</dt>
            <dd className="mt-1.5 whitespace-pre-line leading-7 text-charcoal">{t.notes || "—"}</dd>
          </div>
        </dl>

        {after && <div className="space-y-4 border-t border-line pt-5">{after}</div>}
      </div>
    </article>
  );
}

function Fig({ label, value, strong, small }: { label: string; value: string; strong?: boolean; small?: boolean }) {
  return (
    <div className="bg-white p-4">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`mt-1 font-bold text-charcoal ${strong ? "text-lg" : small ? "text-xs leading-6" : "text-base"}`}>{value}</dd>
    </div>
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
    <div className={`rounded-lg border p-3 text-sm ${at ? "border-ok/30 bg-ok-soft text-ok" : "border-line bg-white text-muted"}`}>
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

/** لمقدم الخدمة فقط: العمولة وصافي المستحق (حساب تقني — لا تحصيل فعلي في هذه المرحلة) */
function Earnings({ price, bp }: { price: number; bp: number }) {
  const fee = Math.round((price * bp) / 10000);
  return (
    <p className="rounded-lg border border-line bg-sand p-3 text-sm text-charcoal">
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
  const cls = { info: "border-info/25 bg-info-soft text-info", ok: "border-ok/30 bg-ok-soft text-ok", danger: "border-danger/30 bg-danger-soft text-danger" }[tone];
  return (
    <div role="status" className={`flex gap-2 border p-4 text-sm leading-7 ${cls} rounded-lg`}>
      <Info aria-hidden className="mt-1 size-4 shrink-0" />
      <span>{children}</span>
    </div>
  );
}
