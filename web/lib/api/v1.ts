import "server-only";
import type { User } from "@/lib/db/schema";

/**
 * واجهة API الإصدار 1 — لتطبيقات الجوال لاحقاً.
 * المصادقة: Authorization: Bearer <token> (رمز جلسة يُصدر من /api/v1/auth/login).
 * الردود JSON: { data } عند النجاح، و { error: { code, message } } عند الفشل.
 */

export const ok = (data: unknown, status = 200) => Response.json({ data }, { status, headers: { "Cache-Control": "no-store" } });
export const err = (code: string, message: string, status = 400, extra?: Record<string, unknown>) =>
  Response.json({ error: { code, message, ...extra } }, { status, headers: { "Cache-Control": "no-store" } });

export async function readJson(req: Request): Promise<Record<string, unknown> | null> {
  if (!req.headers.get("content-type")?.includes("application/json")) return null;
  try {
    const v = await req.json();
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** بيانات المستخدم المسموح إرجاعها للتطبيق */
export function publicUser(u: Pick<User, "id" | "phone" | "fullName" | "email" | "governorate" | "role" | "accountType"> & { mustChangePassword?: boolean }) {
  return {
    id: u.id,
    phone: u.phone,
    fullName: u.fullName,
    email: u.email,
    governorate: u.governorate,
    role: u.role,
    accountType: u.accountType ?? null,
    mustChangePassword: !!u.mustChangePassword,
  };
}
