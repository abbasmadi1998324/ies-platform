import "server-only";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { companyChecklist, engineerChecklist, ensureEngineerProfile, loadCompany, loadEngineer, providerContext } from "./provider-account";

/** تحميل بيانات لوحة مقدم الخدمة للمستخدم الحالي (مع التوجيه المناسب) */
export async function loadMyProvider(path: string) {
  const user = await requireUser(undefined, path);
  if (user.role === "admin") redirect("/admin/providers");
  const ctx = await providerContext(user);
  if (ctx.kind === "engineer") {
    await ensureEngineerProfile(user);
    const data = (await loadEngineer(user.id))!;
    return { user, ctx, kind: "engineer" as const, engineer: data, status: data.profile.status, statusNote: data.profile.statusNote, checklist: engineerChecklist(data), publicHref: `/engineers/${data.profile.slug}` };
  }
  if (ctx.kind === "company") {
    const data = (await loadCompany(ctx.companyId))!;
    return { user, ctx, kind: "company" as const, company: data, status: data.company.status, statusNote: data.company.statusNote, checklist: companyChecklist(data), publicHref: `/companies/${data.company.slug}` };
  }
  if (user.accountType === "company") return { user, ctx, kind: "new-company" as const };
  // عميل: لا لوحة مقدم خدمة — يمكنه التحويل من صفحة الحساب
  redirect("/account#provider");
}
