import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import PageHeader from "@/components/ui/PageHeader";
import AccountTabs from "@/components/account/AccountTabs";
import Loading from "@/components/ui/Loading";
import InvitationActions from "@/components/provider/InvitationActions";
import { requireUser } from "@/lib/auth/session";
import { COMPANY_ROLE_LABELS, myInvitations } from "@/lib/market/provider-account";
import { fmtDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "دعوات الانضمام", robots: { index: false } };

export default function InvitationsPage() {
  return (
    <>
      <PageHeader title="دعوات الانضمام" description="دعوات الشركات للانضمام إلى فرقها. لا تُضاف إلى أي فريق إلا بعد قبولك." />
      <AccountTabs current="invitations" />
      <div className="mx-auto max-w-3xl px-6 py-10">
        <Suspense fallback={<Loading />}>
          <List />
        </Suspense>
      </div>
    </>
  );
}

const STATUS: Record<string, string> = { accepted: "مقبولة", declined: "مرفوضة", cancelled: "ألغتها الشركة", expired: "منتهية" };

async function List() {
  const user = await requireUser(undefined, "/invitations");
  const rows = await myInvitations(user.id);
  if (!rows.length) return <p className="border border-dashed border-charcoal/20 p-10 text-center text-sm text-muted">لا توجد دعوات.</p>;
  return (
    <ul className="divide-y divide-charcoal/10 border border-charcoal/10 bg-white">
      {rows.map((i) => {
        const open = i.status === "pending" && !i.expired;
        const label = i.status === "pending" ? (open ? null : "منتهية") : STATUS[i.status];
        return (
          <li key={i.id} className="px-5 py-4" data-testid="invitation" data-invitation-id={i.id}>
            <p className="text-sm font-semibold text-charcoal">{i.company}</p>
            <p className="mt-1 text-xs text-muted">
              الدور: {COMPANY_ROLE_LABELS[i.role]} · {open ? `تنتهي ${fmtDateTime(i.expiresAt)}` : `أُرسلت ${fmtDateTime(i.createdAt)}`}
            </p>
            {open ? <InvitationActions invitationId={i.id} company={i.company} /> : <p className="mt-2 text-xs text-gray">{label}</p>}
            {i.status === "accepted" && (
              <Link href="/provider" className="mt-1 inline-block text-xs text-muted underline hover:text-charcoal">
                لوحة الشركة
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
