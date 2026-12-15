import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import ProviderShell from "@/components/provider/ProviderShell";
import AddMemberForm from "@/components/provider/TeamForm";
import Loading from "@/components/ui/Loading";
import { loadMyProvider } from "@/lib/market/provider-page";
import { COMPANY_ROLE_LABELS, companyPendingInvitations } from "@/lib/market/provider-account";
import { cancelInvitation, changeMemberRole, updateMember } from "@/lib/actions/provider";
import { formatLocal } from "@/lib/auth/phone";
import { fmtDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "فريق الشركة", robots: { index: false } };

export default function TeamPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const p = await loadMyProvider("/provider/team");
  if (p.kind === "new-company") redirect("/provider/profile");
  if (p.kind !== "company" || p.ctx.kind !== "company") redirect("/provider");
  const canEdit = p.ctx.canEdit;
  const isOwner = p.ctx.role === "owner";
  const roles = Object.entries(COMPANY_ROLE_LABELS)
    .filter(([k]) => k !== "owner" && (isOwner || k !== "manager"))
    .map(([value, label]) => ({ value, label }));
  const invitations = canEdit ? await companyPendingInvitations(p.ctx.companyId) : [];

  return (
    <ProviderShell title="فريق الشركة" description="حسابات فرعية بأدوار. الصلاحيات التفصيلية للطلبات والمدفوعات تُفعَّل مع مراحلها." current="/provider/team" company>
      <div className="space-y-6">
        <section tabIndex={0} role="region" aria-label="جدول أعضاء الفريق" className="overflow-x-auto ies-card">
          <table className="w-full text-sm">
            <thead className="bg-sand text-xs text-muted">
              <tr>
                <th className="p-3 text-start font-medium">العضو</th>
                <th className="p-3 text-start font-medium">الدور</th>
                <th className="p-3 text-start font-medium">في الصفحة العامة</th>
                <th className="p-3 text-start font-medium">الحالة</th>
                {canEdit && <th className="p-3" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {p.company.members.map((m) => {
                const editable = canEdit && m.role !== "owner" && (isOwner || m.role !== "manager");
                return (
                  <tr key={m.userId} data-member={m.userId} data-role={m.role} data-active={m.active ? "1" : "0"}>
                    <td className="p-3">
                      <span className="block text-charcoal">{m.name ?? "—"}</span>
                      <span className="text-xs text-muted" dir="ltr">
                        {formatLocal(m.phone)}
                      </span>
                    </td>
                    <td className="p-3">{COMPANY_ROLE_LABELS[m.role]}</td>
                    <td className="p-3">{m.isPublic ? m.publicTitle || "نعم" : "لا"}</td>
                    <td className="p-3">{m.active ? "فعال" : "معطّل"}</td>
                    {canEdit && (
                      <td className="p-3">
                        {editable && (
                          <div className="flex flex-wrap items-center gap-2">
                            <form action={changeMemberRole} className="flex items-center gap-1">
                              <input type="hidden" name="userId" value={m.userId} />
                              <select name="role" defaultValue={m.role} aria-label="الدور الجديد" className="border border-line bg-white px-1.5 py-1 text-xs">
                                {roles.map((r) => (
                                  <option key={r.value} value={r.value}>
                                    {r.label}
                                  </option>
                                ))}
                              </select>
                              <button className="text-xs text-muted underline hover:text-charcoal">تغيير الدور</button>
                            </form>
                            <form action={updateMember}>
                              <input type="hidden" name="userId" value={m.userId} />
                              <input type="hidden" name="op" value="togglePublic" />
                              <button className="text-xs text-muted underline hover:text-charcoal">{m.isPublic ? "إخفاء من الصفحة" : "إظهار في الصفحة"}</button>
                            </form>
                            <form action={updateMember}>
                              <input type="hidden" name="userId" value={m.userId} />
                              <input type="hidden" name="op" value={m.active ? "deactivate" : "activate"} />
                              <button className="text-xs text-muted underline hover:text-danger">{m.active ? "تعطيل" : "تفعيل"}</button>
                            </form>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
        {canEdit && invitations.length > 0 && (
          <section tabIndex={0} role="region" aria-label="جدول الدعوات المعلّقة" className="overflow-x-auto ies-card" data-testid="pending-invitations">
            <h2 className="p-4 font-semibold text-heading">دعوات بانتظار الرد</h2>
            <table className="w-full text-sm">
              <thead className="bg-sand text-xs text-muted">
                <tr>
                  <th className="p-3 text-start font-medium">الرقم</th>
                  <th className="p-3 text-start font-medium">الدور</th>
                  <th className="p-3 text-start font-medium">تنتهي</th>
                  <th className="p-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {invitations.map((i) => (
                  <tr key={i.id}>
                    <td className="p-3" dir="ltr">
                      <span className="block text-end">{formatLocal(i.phone)}</span>
                    </td>
                    <td className="p-3">{COMPANY_ROLE_LABELS[i.role]}</td>
                    <td className="p-3">{i.expired ? "منتهية" : fmtDateTime(i.expiresAt)}</td>
                    <td className="p-3">
                      {(isOwner || i.role !== "manager") && (
                        <form action={cancelInvitation}>
                          <input type="hidden" name="invitationId" value={i.id} />
                          <button className="text-xs text-muted underline hover:text-danger">إلغاء الدعوة</button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
        {canEdit && (
          <section className="ies-card p-6">
            <h2 className="mb-1 font-semibold text-heading">دعوة عضو</h2>
            <p className="mb-4 text-xs text-muted">يصل العضو إشعار بالدعوة، ولا يُضاف إلى الفريق إلا بعد قبوله. تنتهي الدعوة بعد 7 أيام.</p>
            <AddMemberForm roles={roles} />
          </section>
        )}
      </div>
    </ProviderShell>
  );
}
