import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Download } from "lucide-react";
import { desc, eq } from "drizzle-orm";
import PageHeader from "@/components/ui/PageHeader";
import AdminNav from "@/components/admin/AdminNav";
import Loading from "@/components/ui/Loading";
import { RequestStatusPill, Section } from "@/components/market/requests/RequestViews";
import { AdminStatement, GrantAccess, ResolveDispute } from "@/components/market/disputes/AdminDisputeControls";
import { requireUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { REQUEST_STATUS_LABELS, getRequestRow, requestNumber } from "@/lib/market/requests";
import { agreementNumber, agreementParties, getAgreement, versionOf } from "@/lib/market/agreements";
import { ITEM_KIND_LABELS, ITEM_STATUS_LABELS, SIDE_NAMES, STAGE_STATUS_LABELS, WS_EVENT_LABELS, getWorkspace, workspaceEvents, workspaceItems, workspaceStages, workspaceSubmissions, workspaceThread } from "@/lib/market/workspace";
import {
  ACCESS_WINDOW_MS,
  ACTIVE_DISPUTE,
  DISPUTE_CATEGORIES,
  DISPUTE_KIND_LABELS,
  DISPUTE_STATUS_LABELS,
  RESOLUTION_LABELS,
  activeGrant,
  disputeAccessLog,
  disputeMessages,
  disputeNumber,
  disputesForRequest,
  getDispute,
  logAccess,
} from "@/lib/market/completion";
import { fmtDateTime, fmtIqd } from "@/lib/format";

export const metadata: Metadata = { title: "نزاع | لوحة الإدارة", robots: { index: false } };

const SUB_LABELS: Record<string, string> = { pending: "بانتظار قرار العميل", approved: "مقبول", rejected: "طُلب تعديله" };
const ACCESS_ACTION_LABELS: Record<string, string> = { grant: "تسجيل سبب الاطلاع", view: "عرض الأدلة", download: "تنزيل ملف", action: "إجراء" };

export default function AdminDisputePage({ params }: PageProps<"/admin/disputes/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(["admin"], `/admin/disputes/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await getDispute(id);
  if (!d) notFound();
  const row = await getRequestRow(d.requestId);
  const ws = await getWorkspace(d.workspaceId);
  const a = ws ? await getAgreement(ws.agreementId) : null;
  if (!row || !ws || !a) notFound();
  const r = row.request;
  const parties = await agreementParties(a);
  const label = `${DISPUTE_KIND_LABELS[d.kind]} ${disputeNumber(d.number)}`;
  const active = (ACTIVE_DISPUTE as readonly string[]).includes(d.status);
  const grant = await activeGrant(d.id, user.id);

  const header = (
    <>
    <PageHeader
      crumbs={[{ label: "لوحة الإدارة", href: "/admin" }, { label: "النزاعات والشكاوى", href: "/admin/disputes" }, { label: disputeNumber(d.number) }]}
      title={label}
      description={
        <span className="flex flex-wrap items-center gap-3">
          <span className="border border-charcoal/15 px-2 py-0.5 text-xs" data-testid="dispute-status">
            {DISPUTE_STATUS_LABELS[d.status]}
          </span>
          <RequestStatusPill status={r.status} />
          <span dir="ltr">{requestNumber(r.number)}</span>
          <span dir="ltr">{agreementNumber(a.number)}</span>
          <span>
            {parties.client.name} و{parties.provider.name}
          </span>
        </span>
      }
    />
    <AdminNav current="/admin/disputes" />
    </>
  );

  // بيانات وصفية فقط قبل تسجيل سبب الاطلاع
  if (!grant)
    return (
      <>
        {header}
        <div className="mx-auto max-w-3xl space-y-6 px-6 py-10">
          <p className="text-sm text-muted">
            {DISPUTE_CATEGORIES[d.category] ?? d.category} · فتحه {SIDE_NAMES[d.openedSide]} · {fmtDateTime(d.createdAt)}
          </p>
          <GrantAccess disputeId={d.id} />
        </div>
      </>
    );

  await logAccess({ disputeId: d.id, adminId: user.id, action: "view", reason: grant.reason });
  const db = await getDb();
  const [stages, submissions, items, events, thread, msgs, log, others, files, inForce] = await Promise.all([
    workspaceStages(ws.id, true),
    workspaceSubmissions(ws.id),
    workspaceItems(ws.id),
    workspaceEvents(ws.id),
    workspaceThread(a.proposalId),
    disputeMessages([d.id]),
    disputeAccessLog(d.id),
    disputesForRequest(r.id),
    // الإدارة ترى كل ملفات مساحة العمل بما فيها المخفية (للاطلاع فقط)
    db
      .select({ f: schema.workspaceFiles, uploader: schema.users.fullName })
      .from(schema.workspaceFiles)
      .innerJoin(schema.users, eq(schema.users.id, schema.workspaceFiles.uploadedBy))
      .where(eq(schema.workspaceFiles.workspaceId, ws.id))
      .orderBy(desc(schema.workspaceFiles.createdAt)),
    a.approvedVersion ? versionOf(a.id, a.approvedVersion) : null,
  ]);
  const fileUrl = (fileId: string) => `/api/admin/disputes/${d.id}/files/${fileId}`;
  const linkFiles = (pred: (f: (typeof files)[number]["f"]) => boolean) => files.filter(({ f }) => pred(f));
  const resolutionOptions = (d.kind === "dispute" ? ["continue", "complete", "cancel"] : ["none"]).map((v) => ({ value: v, label: RESOLUTION_LABELS[v] }));
  const expires = new Date(grant.createdAt.getTime() + ACCESS_WINDOW_MS);

  return (
    <>
      {header}
      <div className="mx-auto grid max-w-7xl gap-6 px-6 py-10 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-6" data-testid="dispute-evidence">
          <p className="border border-info/25 bg-info-soft p-4 text-sm leading-7 text-info">
            اطلاع استثنائي للقراءة فقط — السبب: {grant.reason} · ينتهي {fmtDateTime(expires)}. كل عرض وتنزيل وإجراء يُسجَّل. لا يمكن تعديل أي دليل أو حذفه.
          </p>

          <Section title={`${label} — ${DISPUTE_CATEGORIES[d.category] ?? d.category}`} id="d-h">
            <div className="space-y-3 text-sm">
              <p className="text-xs text-muted">
                فتحه {SIDE_NAMES[d.openedSide]} · {fmtDateTime(d.createdAt)}
                {d.previousRequestStatus && ` · حالة الطلب قبل النزاع: ${REQUEST_STATUS_LABELS[d.previousRequestStatus as keyof typeof REQUEST_STATUS_LABELS] ?? d.previousRequestStatus}`}
              </p>
              <p className="whitespace-pre-line text-charcoal">{d.description}</p>
              {d.desiredOutcome && <p className="text-muted">الحل المطلوب: {d.desiredOutcome}</p>}
              <div>
                <p className="text-xs text-muted">أدلة النزاع:</p>
                <AdminFiles disputeId={d.id} list={linkFiles((f) => f.disputeId === d.id)} />
              </div>
              {msgs.length > 0 && (
                <ol className="space-y-2 border-t border-charcoal/10 pt-3" data-testid="dispute-statements">
                  {msgs.map(({ m, author }) => (
                    <li key={m.id} className="border-r-2 border-gold/50 pr-3">
                      <p className="text-xs text-muted">
                        {SIDE_NAMES[m.side] ?? m.side} ({author}) · {fmtDateTime(m.createdAt)}
                      </p>
                      <p className="whitespace-pre-line">{m.body}</p>
                    </li>
                  ))}
                </ol>
              )}
              {d.resolvedAt && (
                <p className="border-t border-charcoal/10 pt-3">
                  {d.status === "withdrawn" ? `سُحب في ${fmtDateTime(d.resolvedAt)}` : `القرار (${fmtDateTime(d.resolvedAt)}): ${RESOLUTION_LABELS[d.resolution ?? ""] ?? d.resolution}`}
                  {d.resolutionNote && <span className="block whitespace-pre-line text-muted">{d.resolutionNote}</span>}
                </p>
              )}
              {others.length > 1 && (
                <p className="text-xs text-muted">
                  نزاعات وشكاوى أخرى على الطلب:{" "}
                  {others
                    .filter((o) => o.id !== d.id)
                    .map((o) => (
                      <Link key={o.id} href={`/admin/disputes/${o.id}`} className="ms-2 underline">
                        {disputeNumber(o.number)} ({DISPUTE_STATUS_LABELS[o.status]})
                      </Link>
                    ))}
                </p>
              )}
            </div>
          </Section>

          {active && (
            <Section title="إجراءات الإدارة" id="actions-h">
              <div className="space-y-6">
                <AdminStatement disputeId={d.id} />
                <ResolveDispute disputeId={d.id} options={resolutionOptions} />
              </div>
            </Section>
          )}

          <Section title="الاتفاق الساري" id="ag-h">
            <p className="text-sm text-muted">
              النسخة {a.approvedVersion} · السعر {inForce ? fmtIqd(inForce.terms.price) : "—"} · المدة {inForce?.terms.durationDays ?? "—"} يوماً · التعديلات المشمولة {inForce?.terms.revisionsIncluded ?? 0} (المستخدم{" "}
              {ws.changeRequestsUsed})
            </p>
            {inForce && <p className="mt-2 whitespace-pre-line text-sm text-charcoal">{inForce.terms.scope}</p>}
          </Section>

          <Section title="المراحل والتسليمات" id="st-h">
            <ol className="space-y-3 text-sm">
              {stages.map((s) => (
                <li key={s.id} className="border border-charcoal/10 p-3">
                  <p className="font-semibold">
                    {s.position + 1}. {s.title} — {s.percent}% · {STAGE_STATUS_LABELS[s.status]}
                  </p>
                  {submissions
                    .filter((b) => b.stageId === s.id)
                    .map((b) => (
                      <div key={b.id} className="mt-2 border-t border-charcoal/10 pt-2">
                        <p>
                          تسليم {fmtDateTime(b.createdAt)} — {SUB_LABELS[b.status]}
                        </p>
                        <p className="whitespace-pre-line text-muted">{b.note}</p>
                        {b.decisionNote && <p className="text-danger">ملاحظة العميل: {b.decisionNote}</p>}
                        <AdminFiles disputeId={d.id} list={linkFiles((f) => f.submissionId === b.id)} />
                      </div>
                    ))}
                </li>
              ))}
              {submissions
                .filter((b) => b.kind === "final")
                .map((b) => (
                  <li key={b.id} className="border border-gold/30 p-3">
                    <p className="font-semibold">
                      تسليم نهائي {fmtDateTime(b.createdAt)} — {SUB_LABELS[b.status]}
                    </p>
                    <p className="whitespace-pre-line text-muted">{b.note}</p>
                    {b.decisionNote && <p className="text-danger">ملاحظة العميل: {b.decisionNote}</p>}
                    <AdminFiles disputeId={d.id} list={linkFiles((f) => f.submissionId === b.id)} />
                  </li>
                ))}
            </ol>
          </Section>

          <Section title="طلبات التوضيح والتعديل" id="it-h">
            <ul className="space-y-3 text-sm">
              {items.map((it) => (
                <li key={it.id} className="border border-charcoal/10 p-3">
                  <p className="font-semibold">
                    {ITEM_KIND_LABELS[it.kind]} · {ITEM_STATUS_LABELS[it.status]} · {fmtDateTime(it.createdAt)}
                  </p>
                  <p className="whitespace-pre-line">{it.body}</p>
                  {it.response && <p className="mt-1 whitespace-pre-line text-muted">الرد: {it.response}</p>}
                  <AdminFiles disputeId={d.id} list={linkFiles((f) => f.requestItemId === it.id)} />
                </li>
              ))}
              {!items.length && <li className="text-muted">لا توجد.</li>}
            </ul>
          </Section>

          <Section title="المحادثة" id="th-h">
            <ol className="max-h-[32rem] space-y-2 overflow-y-auto text-sm">
              {thread.map(({ msg, sender }) => (
                <li key={msg.id} className="border border-charcoal/10 p-2">
                  <p className="text-xs text-muted">
                    {SIDE_NAMES[msg.side]} ({sender}) · {fmtDateTime(msg.createdAt)}
                  </p>
                  <p className="whitespace-pre-line">{msg.body}</p>
                  <AdminFiles disputeId={d.id} list={linkFiles((f) => f.messageId === msg.id)} />
                </li>
              ))}
              {!thread.length && <li className="text-muted">لا توجد رسائل.</li>}
            </ol>
          </Section>

          <Section title={`كل الملفات (${files.length})`} id="fl-h">
            <ul className="divide-y divide-charcoal/10 text-sm" data-testid="admin-files">
              {files.map(({ f, uploader }) => (
                <li key={f.id} className="flex flex-wrap items-center gap-3 py-2" data-file-id={f.id}>
                  <a href={fileUrl(f.id)} className="font-medium underline">
                    {f.fileName}
                  </a>
                  <span className="text-xs text-muted">
                    {SIDE_NAMES[f.side]} ({uploader}) · {fmtDateTime(f.createdAt)}
                    {f.disputeId && " · دليل نزاع"}
                    {f.archivedAt && ` · أخفاه صاحبه ${fmtDateTime(f.archivedAt)}`}
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="max-h-[40vh] overflow-y-auto border border-charcoal/10 bg-white p-5">
            <p className="mb-3 text-sm font-bold text-charcoal">سجل اطلاع الإدارة</p>
            <ol className="space-y-2 text-xs" data-testid="access-log">
              {log.map(({ g, admin }) => (
                <li key={g.id} className="border-r-2 border-gold/50 pr-3" data-action={g.action}>
                  <p className="font-medium text-charcoal">
                    {ACCESS_ACTION_LABELS[g.action] ?? g.action} — {admin}
                  </p>
                  <p className="text-muted">
                    {fmtDateTime(g.createdAt)}
                    {g.ip && ` · ${g.ip}`}
                  </p>
                  {g.action === "grant" && <p className="text-muted">السبب: {g.reason}</p>}
                </li>
              ))}
            </ol>
          </div>
          <div className="max-h-[40vh] overflow-y-auto border border-charcoal/10 bg-white p-5">
            <p className="mb-3 text-sm font-bold text-charcoal">السجل الزمني لمساحة العمل</p>
            <ol className="space-y-2 text-xs">
              {events.map(({ e, actor }) => (
                <li key={e.id} className="border-r-2 border-gold/50 pr-3">
                  <p className="font-medium text-charcoal">{WS_EVENT_LABELS[e.action] ?? e.action}</p>
                  <p className="text-muted">
                    {SIDE_NAMES[e.side] ?? e.side}
                    {actor ? ` (${actor})` : ""} · {fmtDateTime(e.createdAt)}
                  </p>
                  {e.note && <p className="text-muted">{e.note}</p>}
                </li>
              ))}
            </ol>
          </div>
        </aside>
      </div>
    </>
  );
}

type AdminFile = { f: { id: string; fileName: string } };

function AdminFiles({ list, disputeId }: { list: AdminFile[]; disputeId: string }) {
  if (!list.length) return null;
  return (
    <ul className="mt-1 flex flex-wrap gap-2">
      {list.map(({ f }) => (
        <li key={f.id}>
          <a href={`/api/admin/disputes/${disputeId}/files/${f.id}`} className="inline-flex items-center gap-1 border border-charcoal/15 bg-white px-2 py-0.5 text-xs text-charcoal hover:border-charcoal">
            <Download aria-hidden className="size-3" /> {f.fileName}
          </a>
        </li>
      ))}
    </ul>
  );
}
