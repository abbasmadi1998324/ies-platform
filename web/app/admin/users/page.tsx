import type { Metadata } from "next";
import { Suspense } from "react";
import { desc, ilike, or } from "drizzle-orm";
import { Search } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import AdminNav from "@/components/admin/AdminNav";
import Loading from "@/components/ui/Loading";
import UserRow from "@/components/admin/UserRow";
import { requireUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { formatLocal } from "@/lib/auth/phone";
import { fmtDate } from "@/lib/format";
import { btn, inputClass } from "@/components/ui/controls";

export const metadata: Metadata = { title: "المستخدمون | لوحة الإدارة", robots: { index: false } };

export default function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  return (
    <>
      <PageHeader
        title="المستخدمون والصلاحيات"
        description="الأدوار هنا لفريق المنصة (مهندس الفريق، مدير). مقدمو الخدمة في السوق يُراجَعون من «مقدمو الخدمة». كلمة المرور المؤقتة تُسلَّم للمستخدم بعد التحقق من هويته. لا يمكنك تعديل حسابك بنفسك."
        crumbs={[{ label: "لوحة الإدارة", href: "/admin" }, { label: "المستخدمون" }]}
      />
      <AdminNav current="/admin/users" />
      <div className="mx-auto max-w-7xl px-6 py-10">
        <Suspense fallback={<Loading />}>
          <UsersList searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function UsersList({ searchParams }: { searchParams: PageProps<"/admin/users">["searchParams"] }) {
  const me = await requireUser(["admin"], "/admin/users");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 60) : "";
  const db = await getDb();
  const like = `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
  const users = await db
    .select()
    .from(schema.users)
    .where(q ? or(ilike(schema.users.fullName, like), ilike(schema.users.phone, like)) : undefined)
    .orderBy(desc(schema.users.createdAt))
    .limit(300);

  return (
    <div>
      <form action="/admin/users" role="search" className="mb-4 flex flex-wrap gap-3">
        <label htmlFor="uq" className="sr-only">
          بحث
        </label>
        <input id="uq" name="q" defaultValue={q} placeholder="الاسم أو رقم الهاتف" className={`${inputClass()} max-w-sm`} />
        <button className={btn.dark}>
          <Search aria-hidden className="size-4" /> بحث
        </button>
      </form>
      <p className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-live="polite">
        <span>
          النتائج: <strong className="text-charcoal">{users.length}</strong>
          {users.length === 300 ? " (أول 300 — استخدم البحث للتضييق)" : ""}
        </span>
        <span>
          الموقوفون: <strong className="text-charcoal">{users.filter((u) => !u.isActive).length}</strong>
        </span>
      </p>
      <ul className="divide-y divide-line overflow-hidden ies-card">
        <li aria-hidden className="hidden bg-surface-2 px-5 py-2.5 text-xs font-semibold text-muted md:grid md:grid-cols-[1fr_15rem_140px]">
          <span>المستخدم</span>
          <span>الدور</span>
          <span>الحساب</span>
        </li>
        {users.map((u) => (
          <UserRow
            key={u.id}
            user={{
              id: u.id,
              name: u.fullName ?? "بدون اسم",
              phone: formatLocal(u.phone),
              governorate: u.governorate,
              role: u.role,
              isActive: u.isActive,
              joined: fmtDate(u.createdAt),
              lastLogin: u.lastLoginAt ? fmtDate(u.lastLoginAt) : "—",
              accountType: u.accountType,
              hasPassword: !!u.passwordHash,
              phoneVerified: !!u.phoneVerifiedAt,
            }}
            self={u.id === me.id}
          />
        ))}
        {users.length === 0 && <li className="p-8 text-center text-sm text-muted">لا يوجد مستخدمون مطابقون.</li>}
      </ul>
    </div>
  );
}
