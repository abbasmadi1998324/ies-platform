import type { ReactNode } from "react";
import { FileText, MessageSquare } from "lucide-react";
import { fmtDate, fmtDateTime, fmtIqd } from "@/lib/format";
import { PROPOSAL_STATUS_LABELS, REQUEST_STATUS_LABELS, type ProposalStatus, type RequestStatus } from "@/lib/market/requests";
import type { ProposalTerms } from "@/lib/db/market-request-schema";

const REQ_TONE: Partial<Record<RequestStatus, string>> = {
  draft: "border-charcoal/15 bg-white text-muted",
  pending_review: "border-warn/30 bg-warn-soft text-warn",
  published: "border-info/30 bg-info-soft text-info",
  receiving_proposals: "border-gold bg-gold/15 text-charcoal",
  negotiating: "border-gold bg-gold/15 text-charcoal",
  awaiting_selection: "border-gold bg-gold/15 text-charcoal",
  awaiting_agreement: "border-ok/30 bg-ok-soft text-ok",
  cancelled: "border-danger/30 bg-danger/5 text-danger",
};

export function RequestStatusPill({ status }: { status: RequestStatus }) {
  return <span className={`inline-flex whitespace-nowrap border px-2.5 py-1 text-xs font-medium ${REQ_TONE[status] ?? "border-charcoal/15 bg-sand text-charcoal"}`}>{REQUEST_STATUS_LABELS[status]}</span>;
}

const PROP_TONE: Record<ProposalStatus, string> = {
  submitted: "border-info/30 bg-info-soft text-info",
  revision_requested: "border-warn/30 bg-warn-soft text-warn",
  accepted: "border-ok/30 bg-ok-soft text-ok",
  rejected: "border-danger/30 bg-danger/5 text-danger",
  not_selected: "border-charcoal/15 bg-white text-muted",
  withdrawn: "border-charcoal/15 bg-white text-muted",
};

export function ProposalStatusPill({ status }: { status: ProposalStatus }) {
  return <span className={`inline-flex whitespace-nowrap border px-2.5 py-1 text-xs font-medium ${PROP_TONE[status]}`}>{PROPOSAL_STATUS_LABELS[status]}</span>;
}

export function Section({ title, children, actions, id }: { title: string; children: ReactNode; actions?: ReactNode; id?: string }) {
  return (
    <section className="border border-charcoal/10 bg-white" aria-labelledby={id}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-charcoal/10 px-5 py-3.5">
        <h2 id={id} className="text-base font-bold text-charcoal">
          {title}
        </h2>
        {actions}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

export function DefList({ rows }: { rows: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
      {rows.map((r) => (
        <div key={r.label}>
          <dt className="text-xs text-muted">{r.label}</dt>
          <dd className="mt-1 whitespace-pre-line text-sm leading-7 text-charcoal">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function budgetText(min: number | null, max: number | null) {
  if (min && max) return `${fmtIqd(min)} — ${fmtIqd(max)}`;
  if (max) return `حتى ${fmtIqd(max)}`;
  if (min) return `من ${fmtIqd(min)}`;
  return "لم تُحدد";
}

export function FileList({ files, actions }: { files: { id: string; fileName: string; size: number; createdAt: Date }[]; actions?: (id: string) => ReactNode }) {
  if (!files.length) return <p className="text-sm text-muted">لا توجد ملفات مرفقة.</p>;
  return (
    <ul className="divide-y divide-charcoal/10 border border-charcoal/10">
      {files.map((f) => (
        <li key={f.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
          <FileText aria-hidden className="size-4 text-gold-ink" />
          <a href={`/api/market/files/${f.id}`} className="min-w-0 flex-1 truncate font-medium text-charcoal hover:text-gold-ink" dir="auto">
            {f.fileName}
          </a>
          <span className="text-xs text-muted" dir="ltr">{f.size < 1048576 ? `${Math.max(1, Math.round(f.size / 1024))} KB` : `${(f.size / 1048576).toFixed(1)} MB`}</span>
          {actions?.(f.id)}
        </li>
      ))}
    </ul>
  );
}

/** شروط العرض كاملة */
export function TermsView({ t }: { t: ProposalTerms }) {
  return (
    <DefList
      rows={[
        { label: "السعر", value: <span className="text-base font-bold">{fmtIqd(t.price)}</span> },
        { label: "مدة التنفيذ", value: `${t.durationDays} يوماً` },
        { label: "تاريخ البدء المتوقع", value: t.startDate ? fmtDate(t.startDate) : "عند الاتفاق" },
        { label: "تاريخ التسليم المتوقع", value: t.deliveryDate ? fmtDate(t.deliveryDate) : "حسب المدة" },
        { label: "التعديلات المشمولة", value: t.revisionsIncluded ? `${t.revisionsIncluded}` : "لا تشمل تعديلات" },
        { label: "الملفات التي ستُسلَّم", value: t.deliveryFiles || "—" },
        { label: "وصف العمل", value: t.description },
        {
          label: "المخرجات",
          value: (
            <ul className="list-inside list-disc">
              {t.deliverables.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          ),
        },
        { label: "ما لا يشمله العرض", value: t.exclusions || "—" },
        { label: "شروط الدفع", value: t.paymentTerms || "—" },
        { label: "ملاحظات", value: t.notes || "—" },
      ]}
    />
  );
}

export function Thread({ messages, me }: { messages: { msg: { id: string; side: string; body: string; createdAt: Date; senderId: string }; sender: string | null }[]; me: "client" | "provider" }) {
  if (!messages.length)
    return (
      <p className="flex items-center gap-2 text-sm text-muted">
        <MessageSquare aria-hidden className="size-4" /> لا توجد رسائل بعد.
      </p>
    );
  return (
    <ol className="space-y-3">
      {messages.map(({ msg, sender }) => (
        <li key={msg.id} className={`max-w-[85%] border p-3 text-sm leading-7 ${msg.side === me ? "ms-auto border-gold/40 bg-gold/10" : "border-charcoal/10 bg-sand"}`}>
          <p className="text-xs text-muted">
            {msg.side === "client" ? "العميل" : "مقدم الخدمة"}
            {sender && msg.side === me ? ` · ${sender}` : ""} · {fmtDateTime(msg.createdAt)}
          </p>
          <p className="mt-1 whitespace-pre-line text-charcoal">{msg.body}</p>
        </li>
      ))}
    </ol>
  );
}

export function LogList({ rows }: { rows: { log: { id: string; toStatus: string; note: string | null; createdAt: Date } }[] }) {
  return (
    <ol className="space-y-2 text-sm">
      {rows.map(({ log }) => (
        <li key={log.id} className="flex flex-wrap gap-x-3 text-muted">
          <span className="text-charcoal">{REQUEST_STATUS_LABELS[log.toStatus as RequestStatus] ?? log.toStatus}</span>
          <span>{fmtDateTime(log.createdAt)}</span>
          {log.note && <span>— {log.note}</span>}
        </li>
      ))}
    </ol>
  );
}
