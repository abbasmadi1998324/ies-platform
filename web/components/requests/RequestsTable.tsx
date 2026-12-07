import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import StatusBadge from "@/components/ui/StatusBadge";
import { getService } from "@/lib/data/services";
import { fmtDate } from "@/lib/format";
import type { RequestRow } from "@/lib/requests/queries";
import type { UserRole } from "@/lib/db/schema";
import { awaitingRole } from "@/lib/requests/status";
import { designStageOf } from "@/lib/requests/design-stages";
import { DesignStageBadge } from "./DesignStages";

/** جدول طلبات موحّد (بطاقات على الجوال) */
export default function RequestsTable({ rows, viewer, empty }: { rows: RequestRow[]; viewer: UserRole; empty: React.ReactNode }) {
  if (!rows.length) return <div className="border border-dashed border-charcoal/20 p-10 text-center text-sm text-muted">{empty}</div>;
  const showClient = viewer !== "client";

  return (
    <ul className="divide-y divide-charcoal/10 border border-charcoal/10 bg-white">
      {rows.map((r) => {
        const mine = awaitingRole(r.status) === viewer;
        const href = r.status === "draft" && viewer === "client" ? `/requests/new/${r.serviceCode}?id=${r.id}` : `/requests/${r.id}`;
        return (
          <li key={r.id}>
            <Link href={href} className="group grid gap-2 px-5 py-4 transition-colors hover:bg-sand/60 md:grid-cols-[150px_1fr_auto_auto] md:items-center md:gap-6">
              <div className="flex items-center gap-2">
                {mine && <span aria-label="مطلوب إجراء منك" className="size-2 shrink-0 bg-gold" />}
                <span className="font-mono text-sm font-semibold text-charcoal">{r.number ?? "مسودة"}</span>
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-charcoal">{r.title || getService(r.serviceCode)?.title}</p>
                <p className="mt-0.5 truncate text-xs text-muted">
                  {getService(r.serviceCode)?.title}
                  {r.governorate ? ` · ${r.governorate}` : ""}
                  {showClient && r.clientName ? ` · ${r.clientName}` : ""}
                  {r.dueDate ? ` · التسليم ${fmtDate(r.dueDate)}` : ""}
                </p>
              </div>
              <div>
                {r.serviceCode === "design-request" && designStageOf(r.status, !!r.reviewStarted) ? (
                  <DesignStageBadge stage={designStageOf(r.status, !!r.reviewStarted)!} />
                ) : (
                  <StatusBadge status={r.status} />
                )}
              </div>
              <div className="flex items-center gap-2 text-xs text-muted">
                <span>{fmtDate(r.updatedAt)}</span>
                <ChevronLeft aria-hidden className="size-4 transition-transform group-hover:-translate-x-0.5 ltr:rotate-180" />
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
