import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, gt } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { User, UserRole } from "@/lib/db/schema";

const COOKIE = "eng_session";
const SESSION_DAYS = 30;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function clientIp(): Promise<string | null> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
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

export type CurrentUser = Pick<User, "id" | "phone" | "fullName" | "email" | "governorate" | "role">;

/** المستخدم الحالي أو null — مرة واحدة لكل طلب */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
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
    })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.tokenHash, hashToken(token)), gt(schema.sessions.expiresAt, new Date())))
    .limit(1);
  if (!row || !row.isActive) return null;
  const { isActive: _ignored, ...user } = row;
  void _ignored;
  return user;
});

/** يتطلب تسجيل الدخول، ويتحقق من الدور إن طُلب */
export async function requireUser(roles?: UserRole[], next?: string): Promise<CurrentUser & { phone: string }> {
  const user = await getCurrentUser();
  // حساب الضيف (بلا رقم) يُعامل كغير مسجّل في الصفحات التي تتطلب حساباً؛ مسوداته تنتقل عند الدخول
  if (!user || !user.phone) redirect(`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  if (roles && !roles.includes(user.role)) redirect("/dashboard");
  return user as CurrentUser & { phone: string };
}

export function homeFor(role: UserRole) {
  return role === "admin" ? "/admin" : role === "engineer" ? "/engineer" : "/dashboard";
}
