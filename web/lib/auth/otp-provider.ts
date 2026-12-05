import { appSecret } from "@/lib/env";
import "server-only";
import { createHash, randomInt } from "node:crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";

export type OtpChannel = "whatsapp" | "sms";

export type SendResult = { ok: true; devCode?: string } | { ok: false; error: string };
export type CheckResult = { ok: true } | { ok: false; error: string; exhausted?: boolean };

/**
 * مزوّد رموز التحقق:
 * - twilio: Twilio Verify (واتساب أو SMS) — للإنتاج.
 * - console: يولّد الرمز محلياً ويطبعه في سجل الخادم — للتطوير فقط، ممنوع في الإنتاج.
 */
export function otpProviderName(): "twilio" | "console" | "none" {
  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_VERIFY_SERVICE_SID) {
    return "twilio";
  }
  if (process.env.NODE_ENV !== "production") return "console";
  return "none";
}

const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_CHECKS = 5;

export async function sendOtp(phone: string, channel: OtpChannel): Promise<SendResult> {
  const provider = otpProviderName();

  if (provider === "twilio") {
    const res = await twilio("Verifications", { To: phone, Channel: channel, Locale: "ar" });
    if (res.ok) return { ok: true };
    console.error("[otp] Twilio send failed", res.status, await safeText(res));
    return {
      ok: false,
      error:
        channel === "whatsapp"
          ? "تعذّر الإرسال عبر واتساب. جرّب الإرسال برسالة SMS."
          : "تعذّر إرسال الرسالة. تأكد من الرقم وحاول مجدداً بعد قليل.",
    };
  }

  if (provider === "console") {
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const db = await getDb();
    await db.insert(schema.otpCodes).values({
      phone,
      codeHash: hashCode(phone, code),
      expiresAt: new Date(Date.now() + CODE_TTL_MS),
    });
    console.info(`[otp:console] ${phone} via ${channel} → ${code}`);
    return { ok: true, devCode: code };
  }

  return { ok: false, error: "خدمة التحقق غير مفعّلة حالياً. يرجى المحاولة لاحقاً." };
}

export async function checkOtp(phone: string, code: string): Promise<CheckResult> {
  const provider = otpProviderName();

  if (provider === "twilio") {
    const res = await twilio("VerificationCheck", { To: phone, Code: code });
    if (res.ok) {
      const body = (await res.json()) as { status?: string };
      if (body.status === "approved") return { ok: true };
      return { ok: false, error: "الرمز غير صحيح." };
    }
    // 404 = لا يوجد تحقق نشط (انتهت صلاحيته أو استُنفدت المحاولات)
    if (res.status === 404) return { ok: false, error: "انتهت صلاحية الرمز. اطلب رمزاً جديداً.", exhausted: true };
    console.error("[otp] Twilio check failed", res.status, await safeText(res));
    return { ok: false, error: "تعذّر التحقق من الرمز. حاول مجدداً." };
  }

  if (provider === "console") {
    const db = await getDb();
    const [row] = await db
      .select()
      .from(schema.otpCodes)
      .where(
        and(
          eq(schema.otpCodes.phone, phone),
          isNull(schema.otpCodes.consumedAt),
          gt(schema.otpCodes.expiresAt, new Date()),
        ),
      )
      .orderBy(desc(schema.otpCodes.createdAt))
      .limit(1);

    if (!row || row.attempts >= MAX_CHECKS) {
      return { ok: false, error: "انتهت صلاحية الرمز. اطلب رمزاً جديداً.", exhausted: true };
    }
    if (row.codeHash !== hashCode(phone, code)) {
      await db
        .update(schema.otpCodes)
        .set({ attempts: row.attempts + 1 })
        .where(eq(schema.otpCodes.id, row.id));
      return { ok: false, error: "الرمز غير صحيح." };
    }
    await db.update(schema.otpCodes).set({ consumedAt: new Date() }).where(eq(schema.otpCodes.id, row.id));
    return { ok: true };
  }

  return { ok: false, error: "خدمة التحقق غير مفعّلة حالياً." };
}

function hashCode(phone: string, code: string) {
  const secret = appSecret();
  return createHash("sha256").update(`${secret}:${phone}:${code}`).digest("hex");
}

async function twilio(endpoint: "Verifications" | "VerificationCheck", params: Record<string, string>) {
  const sid = process.env.TWILIO_ACCOUNT_SID!;
  const token = process.env.TWILIO_AUTH_TOKEN!;
  const service = process.env.TWILIO_VERIFY_SERVICE_SID!;
  return fetch(`https://verify.twilio.com/v2/Services/${service}/${endpoint}`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(params),
    cache: "no-store",
  });
}

async function safeText(res: Response) {
  try {
    return (await res.text()).slice(0, 300);
  } catch {
    return "";
  }
}
