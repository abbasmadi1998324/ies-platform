import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import ProviderShell from "@/components/provider/ProviderShell";
import AddMemberForm from "@/components/provider/TeamForm";
import Loading from "@/components/ui/Loading";
import { loadMyProvider } from "@/lib/market/provider-page";
import { COMPANY_ROLE_LABELS } from "@/lib/market/provider-account";
import { updateMember } from "@/lib/actions/provider";
import { formatLocal } from "@/lib/auth/phone";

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

  return (
    <ProviderShell title="فريق الشركة" description="حسابات فرعية بأدوار. الصلاحيات التفصيلية للطلبات والمدفوعات تُفعَّل مع مراحلها." current="/provider/team" company>
      <div className="space-y-6">
        <section className="overflow-x-auto border border-charcoal/10 bg-white">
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
            <tbody className="divide-y divide-charcoal/10">
              {p.company.members.map((m) => {
                const editable = canEdit && m.role !== "owner" && (isOwner || m.role !== "manager");
                return (
                  <tr key={m.userId}>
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
                          <div className="flex gap-2">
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
        {canEdit && (
          <section className="border border-charcoal/10 bg-white p-6">
            <h2 className="mb-4 font-bold text-charcoal">إضافة عضو</h2>
            <AddMemberForm roles={roles} />
          </section>
        )}
      </div>
    </ProviderShell>
  );
}
