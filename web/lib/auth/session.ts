import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, gt } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { User, UserRole } from "@/lib/db/schema";
import { resolveClientIp } from "@/lib/auth/client-ip";

const COOKIE = "eng_session";
const SESSION_DAYS = 30;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** عنوان العميل الحقيقي — القاعدة وإعداداتها في lib/auth/client-ip.ts */
export async function clientIp(): Promise<string | null> {
  const h = await headers();
  return resolveClientIp((name) => h.get(name));
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const h = await headers();
  const db = await getDb();
  await db.insert(schema.sessions).values({
    tokenHash: hashToken(token),
    userId,
    expiresAt,
    userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
    ip: await clientIp(),
  });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.delete(schema.sessions).where(eq(schema.sessions.tokenHash, hashToken(token)));
  }
  store.delete(COOKIE);
}

export type CurrentUser = Pick<User, "id" | "phone" | "fullName" | "email" | "governorate" | "role"> & {
  /** سوق الخدمات — اختيارية لتوافق الكود السابق */
  accountType?: User["accountType"];
  hasPassword?: boolean;
  mustChangePassword?: boolean;
  /** أُثبتت ملكية رقم الهاتف برمز OTP */
  phoneVerified?: boolean;
};

/** البحث عن جلسة صالحة برمزها (ملف تعريف الارتباط للويب أو Bearer لتطبيق الجوال) */
async function userForToken(token: string): Promise<CurrentUser | null> {
  // مقارنة انتهاء الجلسة بالوقت الحالي يجب أن تتم وقت الطلب لا أثناء التصيير المسبق
  await io();
  const db = await getDb();
  const [row] = await db
    .select({
      id: schema.users.id,
      phone: schema.users.phone,
      fullName: schema.users.fullName,
      email: schema.users.email,
      governorate: schema.users.governorate,
      role: schema.users.role,
      isActive: schema.users.isActive,
      accountType: schema.users.accountType,
      passwordHash: schema.users.passwordHash,
      mustChangePassword: schema.users.mustChangePassword,
      phoneVerifiedAt: schema.users.phoneVerifiedAt,
    })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.tokenHash, hashToken(token)), gt(schema.sessions.expiresAt, new Date())))
    .limit(1);
  if (!row || !row.isActive) return null;
  const { isActive: _ignored, passwordHash, phoneVerifiedAt, ...user } = row;
  void _ignored;
  return { ...user, hasPassword: !!passwordHash, phoneVerified: !!phoneVerifiedAt };
}

/** المستخدم الحالي أو null — مرة واحدة لكل طلب */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  return userForToken(token);
});

/** واجهة API: المستخدم من ترويسة Authorization: Bearer */
export async function userFromBearer(req: Request): Promise<CurrentUser | null> {
  const m = /^Bearer\s+([A-Za-z0-9_-]{20,})$/.exec(req.headers.get("authorization") ?? "");
  return m ? userForToken(m[1]) : null;
}

/** واجهة API: إصدار رمز جلسة بدون ملف تعريف ارتباط (يُعاد للتطبيق مرة واحدة) */
export async function issueApiToken(userId: string, userAgent: string | null) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const db = await getDb();
  await db.insert(schema.sessions).values({ tokenHash: hashToken(token), userId, expiresAt, userAgent: userAgent?.slice(0, 300) ?? null, ip: null });
  return { token, expiresAt };
}

export async function revokeApiToken(req: Request) {
  const m = /^Bearer\s+([A-Za-z0-9_-]{20,})$/.exec(req.headers.get("authorization") ?? "");
  if (!m) return;
  const db = await getDb();
  await db.delete(schema.sessions).where(eq(schema.sessions.tokenHash, hashToken(m[1])));
}

/** إنهاء كل جلسات المستخدم عدا الحالية (بعد تغيير كلمة المرور) */
export async function revokeOtherSessions(userId: string) {
  const token = (await cookies()).get(COOKIE)?.value;
  const db = await getDb();
  const all = await db.select({ id: schema.sessions.id, tokenHash: schema.sessions.tokenHash }).from(schema.sessions).where(eq(schema.sessions.userId, userId));
  const keep = token ? hashToken(token) : null;
  for (const s of all) if (s.tokenHash !== keep) await db.delete(schema.sessions).where(eq(schema.sessions.id, s.id));
}

/** يتطلب تسجيل الدخول، ويتحقق من الدور إن طُلب */
export async function requireUser(roles?: UserRole[], next?: string): Promise<CurrentUser & { phone: string }> {
  const user = await getCurrentUser();
  // حساب الضيف (بلا رقم) يُعامل كغير مسجّل في الصفحات التي تتطلب حساباً؛ مسوداته تنتقل عند الدخول
  if (!user || !user.phone) redirect(`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  if (roles && !roles.includes(user.role)) redirect(homeFor(user.role, user.accountType));
  return user as CurrentUser & { phone: string };
}

/** الصفحة الرئيسية للمستخدم بعد الدخول. مقدمو الخدمة في السوق (مهندس/شركة) إلى لوحة مقدم الخدمة، والعميل إلى طلباته في السوق.
 *  طلبات المسار السابق (فريق المنصة) تبقى في /dashboard لأصحابها. */
export function homeFor(role: UserRole, accountType?: User["accountType"] | null) {
  if (role === "admin") return "/admin";
  if (role === "engineer") return "/engineer";
  if (accountType === "engineer" || accountType === "company") return "/provider";
  return "/my-requests";
}
