"use client";

import { Loader2 } from "lucide-react";
import { updateUser } from "@/lib/actions/workflow";
import { useAction } from "@/components/requests/useAction";
import { ErrorLine } from "@/components/requests/ActionPanels";
import { inputClass } from "@/components/ui/controls";
import PasswordReset from "./PasswordReset";
import PhoneConfirm from "./PhoneConfirm";

type Role = "client" | "engineer" | "admin";

export default function UserRow({
  user,
  self,
}: {
  user: { id: string; name: string; phone: string; governorate: string | null; role: Role; isActive: boolean; joined: string; lastLogin: string; accountType?: string | null; hasPassword?: boolean; phoneVerified?: boolean };
  self: boolean;
}) {
  const typeLabel = user.accountType === "engineer" ? "مهندس مستقل" : user.accountType === "company" ? "شركة" : user.accountType === "customer" ? "عميل" : null;
  const a = useAction();
  return (
    <li className={`grid gap-3 px-5 py-3 transition-colors hover:bg-surface-2 md:grid-cols-[1fr_15rem_140px] md:items-center ${user.isActive ? "" : "bg-danger-soft/50"}`}>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-charcoal">
          {user.name} {self && <span className="text-xs font-normal text-muted">(أنت)</span>}
          {!user.isActive && <span className="ms-2 text-xs font-normal text-danger">موقوف</span>}
        </p>
        <p className="mt-0.5 text-xs text-muted">
          <span dir="ltr">{user.phone}</span>
          {user.governorate ? ` · ${user.governorate}` : ""} · انضم {user.joined} · آخر دخول {user.lastLogin}
          {typeLabel ? ` · حساب السوق: ${typeLabel}` : ""}
          {user.hasPassword === false ? " · بلا كلمة مرور (النسخة السابقة)" : ""}
        </p>
        <div className="mt-1 flex flex-wrap items-start gap-x-4 gap-y-1">
          <PasswordReset userId={user.id} disabled={self} />
          <PhoneConfirm userId={user.id} verified={!!user.phoneVerified} disabled={self} />
        </div>
        <ErrorLine error={a.error} />
      </div>
      <div className="flex items-center gap-2">
        <label htmlFor={`role-${user.id}`} className="sr-only">
          الدور
        </label>
        <select
          id={`role-${user.id}`}
          value={user.role}
          disabled={self || a.pending}
          onChange={(e) => a.run(() => updateUser(user.id, { role: e.target.value as Role }))}
          className={inputClass()}
        >
          <option value="client">مستخدم (عميل/مقدم خدمة)</option>
          <option value="engineer">مهندس فريق المنصة</option>
          <option value="admin">مدير</option>
        </select>
        {a.pending && <Loader2 aria-hidden className="size-4 shrink-0 animate-spin text-muted" />}
      </div>
      <button
        type="button"
        disabled={self || a.pending}
        onClick={() => a.run(() => updateUser(user.id, { isActive: !user.isActive }))}
        className={`rounded-sm border px-3 py-2 text-xs font-semibold disabled:opacity-50 ${
          user.isActive ? "border-danger/40 text-danger hover:bg-danger hover:text-white" : "border-line text-charcoal hover:border-primary"
        }`}
      >
        {user.isActive ? "إيقاف الحساب" : "إعادة التفعيل"}
      </button>
    </li>
  );
}
