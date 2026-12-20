import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { and, count, desc, eq, gt, isNull, lt, lte, ne, or, sql, type SQL } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { appSecret } from "@/lib/env";
import { brand } from "@/lib/brand";
import { stagingLockValid } from "@/lib/env-guard";

/**
 * رموز التحقق من ملكية رقم الهاتف (OTP).
 *
 * المزوّدون (OTP_PROVIDER أو الاكتشاف التلقائي):
 * - ultramsg: واتساب عبر بوابة UltraMsg (رقم واتساب أعمال مربوط بكود QR). المنصة تولّد الرمز وتخزّن بصمته فقط.
 *   حل مؤقت غير رسمي من واتساب (قد يُحظر الرقم): لرموز التحقق فقط، لا رسائل جماعية. البديل الرسمي لاحقاً: WhatsApp Cloud API.
 * - sms_http: بوابة SMS عبر HTTP (مزوّد عراقي أو غيره). المنصة تولّد الرمز وتخزّن بصمته فقط، والمزوّد يوصل النص.
 * - twilio: Twilio Verify (واتساب أو SMS) — Twilio يولّد الرمز ويتحقق منه.
 * - console: للتطوير والاختبار فقط — يُطبع الرمز في سجل الخادم ويُعرض على الشاشة. **ممنوع في الإنتاج تلقائياً.**
 * - staging_log: نسخة التجربة المقفلة فقط (STAGING_OTP_LOG مع STAGING_BASIC_AUTH) — الرمز في سجل الخادم لا على الشاشة.
 * - none: لا مزوّد — العمليات التي تتطلب التحقق تُرفض برسالة واضحة.
 *
 * الحماية: صلاحية 10 دقائق، 5 محاولات للرمز، استخدام واحد، الرمز الجديد يُبطل السابق،
 * انتظار 60 ثانية بين الطلبات، حد لكل رقم (ساعة/يوم) ولكل IP، وسقف عام بالساعة لحماية رصيد الرسائل.
 * الرمز مرتبط بغرضه: رمز التسجيل لا يصلح لاستعادة كلمة المرور.
 */

export type OtpChannel = "whatsapp" | "sms";
export type OtpPurpose = "register" | "reset" | "legacy_claim" | "verify_phone" | "login";
export type ProviderName = "ultramsg" | "sms_http" | "twilio" | "console" | "staging_log" | "none";

export type SendResult = { ok: true; devCode?: string } | { ok: false; error: string; retryAfter?: number };
export type CheckResult = { ok: true } | { ok: false; error: string; exhausted?: boolean };

const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_CHECKS = 5;
const COOLDOWN_S = 60;
const PER_PHONE_HOUR = 5;
const PER_PHONE_DAY = 10;
const PER_IP_HOUR = 20;

const isProd = () => process.env.NODE_ENV === "production";
const devRelaxed = () => !isProd() && process.env.DEV_DISABLE_RATE_LIMIT === "true";

/**
 * نسخة التجربة (staging) بلا مزوّد رسائل: STAGING_OTP_LOG=true يكتب الرمز في سجل الخادم.
 * لا يعمل إلا والموقع مقفل بـ STAGING_BASIC_AUTH صالحة (user:password بكلمة مرور 12+ حرفاً)؛ غير ذلك = لا مزوّد.
 * الرمز عشوائي كالمعتاد وكل الحدود سارية — ليس رمزاً ثابتاً ولا باباً خلفياً. **ممنوع ضبطه في الإنتاج.**
 */
export function otpProviderName(): ProviderName {
  if (process.env.STAGING_OTP_LOG === "true") return stagingLockValid(process.env) ? "staging_log" : "none";
  const forced = process.env.OTP_PROVIDER;
  const smsReady = !!(process.env.SMS_HTTP_URL && process.env.SMS_HTTP_TOKEN);
  const twilioReady = !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_VERIFY_SERVICE_SID);
  const ultramsgReady = !!(process.env.ULTRAMSG_INSTANCE_ID && process.env.ULTRAMSG_TOKEN);
  if (forced === "ultramsg") return ultramsgReady ? "ultramsg" : "none";
  if (forced === "sms_http") return smsReady ? "sms_http" : "none";
  if (forced === "twilio") return twilioReady ? "twilio" : "none";
  if (forced === "console") return isProd() ? "none" : "console";
  if (forced === "none") return "none";
  if (ultramsgReady) return "ultramsg";
  if (smsReady) return "sms_http";
  if (twilioReady) return "twilio";
  return isProd() ? "none" : "console";
}

/** هل التحقق من الهاتف متاح الآن؟ (بدونه يُغلق التسجيل) */
export const otpAvailable = () => otpProviderName() !== "none";

function hashCode(phone: string, purpose: string, code: string) {
  return createHmac("sha256", appSecret()).update(`${purpose}:${phone}:${code}`).digest("hex");
}

function sameHash(a: string, b: string) {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

async function countSends(where: SQL | undefined) {
  const db = await getDb();
  const [r] = await db.select({ n: count() }).from(schema.otpCodes).where(where);
  return Number(r?.n ?? 0);
}

/**
 * طلب رمز جديد مع كل حدود الحماية.
 * التنفيذ «احجز ثم احسب»: يُدرج سجل الرمز أولاً ثم تُحسب السجلات بما فيها سجله؛ إن تجاوز أي حد يُحذف سجله ويُرفض.
 * بذلك لا تتجاوز الطلبات المتزامنة فترة الانتظار ولا الحدود (عند التزاحم يُرفض الطلب ولا يُتجاوز الحد).
 */
export async function requestOtp(input: { phone: string; purpose: OtpPurpose; ip: string | null; channel?: OtpChannel }): Promise<SendResult> {
  const provider = otpProviderName();
  if (provider === "none") return { ok: false, error: "خدمة رسائل التحقق غير مفعّلة حالياً، لذلك لا يمكن إتمام هذه العملية الآن." };
  const { phone, purpose, ip } = input;
  const db = await getDb();
  const O = schema.otpCodes;
  const now = Date.now();
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");

  // 1) الحجز
  const [mine] = await db
    .insert(O)
    .values({ phone, purpose, codeHash: provider === "twilio" ? "twilio-verify" : hashCode(phone, purpose, code), provider, ip, expiresAt: new Date(now + CODE_TTL_MS) })
    .returning({ id: O.id, createdAt: O.createdAt });
  const release = async (r: SendResult) => {
    await db.delete(O).where(eq(O.id, mine.id));
    return r;
  };

  // 2) الحدود: تُحسب السجلات التي سبقت هذا الحجز (وهو منها) — أسبق الطلبات المتزامنة يفوز ولا يُتجاوز الحد
  const upToMine = or(lt(O.createdAt, mine.createdAt), and(eq(O.createdAt, mine.createdAt), lte(O.id, mine.id)));
  const beforeMine = or(lt(O.createdAt, mine.createdAt), and(eq(O.createdAt, mine.createdAt), lt(O.id, mine.id)));
  const [prev] = await db
    .select({ createdAt: O.createdAt })
    .from(O)
    .where(and(eq(O.phone, phone), eq(O.purpose, purpose), beforeMine, gt(O.createdAt, new Date(now - COOLDOWN_S * 1000))))
    .orderBy(desc(O.createdAt))
    .limit(1);
  if (prev) {
    const wait = Math.max(1, COOLDOWN_S - Math.floor((now - prev.createdAt.getTime()) / 1000));
    return release({ ok: false, error: `انتظر ${wait} ثانية قبل طلب رمز جديد.`, retryAfter: wait });
  }
  if ((await countSends(and(eq(O.phone, phone), upToMine, gt(O.createdAt, new Date(now - 3600_000))))) > PER_PHONE_HOUR) return release({ ok: false, error: "طلبت رموزاً كثيرة لهذا الرقم. حاول بعد ساعة." });
  if ((await countSends(and(eq(O.phone, phone), upToMine, gt(O.createdAt, new Date(now - 86_400_000))))) > PER_PHONE_DAY) return release({ ok: false, error: "تجاوزت الحد اليومي لرموز هذا الرقم. حاول غداً أو تواصل مع الإدارة." });
  if (!devRelaxed()) {
    if (ip && (await countSends(and(eq(O.ip, ip), upToMine, gt(O.createdAt, new Date(now - 3600_000))))) > PER_IP_HOUR) return release({ ok: false, error: "طلبات كثيرة من هذا الجهاز. حاول لاحقاً." });
    const globalMax = Number(process.env.OTP_GLOBAL_HOURLY_MAX ?? 300);
    if ((await countSends(and(upToMine, gt(O.createdAt, new Date(now - 3600_000))))) > globalMax) {
      console.error("[otp] global hourly cap reached");
      return release({ ok: false, error: "خدمة التحقق مشغولة حالياً. حاول بعد قليل." });
    }
  }

  // 3) الرمز الجديد يُبطل أي رمز سابق غير مستخدم لنفس الرقم والغرض
  await db.update(O).set({ expiresAt: new Date(now) }).where(and(eq(O.phone, phone), eq(O.purpose, purpose), ne(O.id, mine.id), isNull(O.consumedAt), gt(O.expiresAt, new Date(now))));

  // 4) الإرسال — عند الفشل يُحذف الحجز
  if (provider === "twilio") {
    const res = await twilio("Verifications", { To: phone, Channel: input.channel ?? "sms", Locale: "ar" });
    if (!res.ok) {
      console.error("[otp] Twilio send failed", res.status, await safeText(res));
      return release({ ok: false, error: "تعذّر إرسال الرسالة. تأكد من الرقم وحاول مجدداً بعد قليل." });
    }
    return { ok: true };
  }
  const message = `رمز التحقق في ${brand.name}: ${code}\nصالح 10 دقائق. لا تشاركه مع أي أحد.`;
  if (provider === "ultramsg") {
    const wa = `*${brand.fullName}* (${brand.short})\n\nرمز التحقق: *${code}*\nصالح لمدة 10 دقائق.\n\nلا تشارك هذا الرمز مع أي شخص، فريق المنصة ما يطلبه منك أبداً.`;
    if (!(await ultramsgSend(phone, wa))) return release({ ok: false, error: "تعذّر إرسال رمز التحقق على واتساب. تأكد إن الرقم عليه واتساب وحاول بعد قليل." });
    return { ok: true };
  }
  if (provider === "sms_http" && !(await smsHttpSend(phone, message))) return release({ ok: false, error: "تعذّر إرسال الرسالة. تأكد من الرقم وحاول مجدداً بعد قليل." });
  if (provider === "console") {
    console.info(`[otp:console] ${phone} (${purpose}) → ${code}`);
    return { ok: true, devCode: code };
  }
  if (provider === "staging_log") {
    // نسخة التجربة فقط: الرمز في سجل الخادم (لمن يملك لوحة الاستضافة)، لا على الشاشة؛ الرقم مقنّع
    console.info(`[otp:staging] ${phone.slice(0, 4)}•••••${phone.slice(-4)} (${purpose}) → ${code}`);
    return { ok: true };
  }
  return { ok: true };
}

/** التحقق من الرمز: استخدام واحد، 5 محاولات، ومرتبط بالغرض */
export async function verifyOtp(input: { phone: string; purpose: OtpPurpose; code: string }): Promise<CheckResult> {
  const code = input.code.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/\D/g, "");
  if (code.length !== 6) return { ok: false, error: "أدخل الرمز المكوّن من 6 أرقام." };
  const db = await getDb();
  const O = schema.otpCodes;
  const [row] = await db
    .select()
    .from(O)
    .where(and(eq(O.phone, input.phone), eq(O.purpose, input.purpose), isNull(O.consumedAt), gt(O.expiresAt, new Date())))
    .orderBy(desc(O.createdAt))
    .limit(1);
  if (!row || row.attempts >= MAX_CHECKS) return { ok: false, error: "انتهت صلاحية الرمز أو استُنفدت محاولاته. اطلب رمزاً جديداً.", exhausted: true };

  // حجز محاولة ذرياً قبل المقارنة: الطلبات المتزامنة لا تتجاوز الحد
  const [slot] = await db
    .update(O)
    .set({ attempts: sql`${O.attempts} + 1` })
    .where(and(eq(O.id, row.id), isNull(O.consumedAt), lt(O.attempts, MAX_CHECKS)))
    .returning({ attempts: O.attempts });
  if (!slot) return { ok: false, error: "انتهت صلاحية الرمز أو استُنفدت محاولاته. اطلب رمزاً جديداً.", exhausted: true };

  let good: boolean;
  if (row.provider === "twilio") {
    const res = await twilio("VerificationCheck", { To: input.phone, Code: code });
    good = res.ok && ((await res.json()) as { status?: string }).status === "approved";
  } else {
    good = sameHash(row.codeHash, hashCode(input.phone, input.purpose, code));
  }
  if (!good) {
    const attempts = slot.attempts;
    if (attempts >= MAX_CHECKS) return { ok: false, error: "استُنفدت محاولات هذا الرمز. اطلب رمزاً جديداً.", exhausted: true };
    return { ok: false, error: `الرمز غير صحيح. المتبقي ${MAX_CHECKS - attempts} محاولات.` };
  }
  // استهلاك ذري: لا يُقبل الرمز مرتين حتى مع طلبين متزامنين
  const [used] = await db
    .update(O)
    .set({ consumedAt: new Date() })
    .where(and(eq(O.id, row.id), isNull(O.consumedAt)))
    .returning({ id: O.id });
  if (!used) return { ok: false, error: "استُخدم هذا الرمز مسبقاً. اطلب رمزاً جديداً.", exhausted: true };
  return { ok: true };
}

/* ───── توافق مع مسار الدخول القديم برمز OTP (LOGIN_OTP=on) ───── */
export async function sendOtp(phone: string, channel: OtpChannel): Promise<SendResult> {
  return requestOtp({ phone, purpose: "login", ip: null, channel });
}
export async function checkOtp(phone: string, code: string): Promise<CheckResult> {
  return verifyOtp({ phone, purpose: "login", code });
}

/* ───── بوابة SMS عبر HTTP ───── */

/**
 * إرسال عبر بوابة HTTP عامة. الإعدادات:
 *   SMS_HTTP_URL     عنوان الإرسال (POST)
 *   SMS_HTTP_TOKEN   مفتاح المزوّد (يُرسل في Authorization: Bearer)
 *   SMS_SENDER_ID    اسم المرسل المعتمد لدى المزوّد (اختياري)
 * الجسم: JSON { to: "+9647XXXXXXXXX", message, sender }. أي ردّ 2xx يُعد نجاحاً.
 * إن اختلف شكل طلب المزوّد العراقي المعتمد، يُعدَّل هذا التابع فقط.
 */
async function smsHttpSend(phone: string, message: string) {
  try {
    const res = await fetch(process.env.SMS_HTTP_URL!, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.SMS_HTTP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ to: phone, message, sender: process.env.SMS_SENDER_ID ?? undefined }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error("[otp] SMS gateway failed", res.status, await safeText(res));
    return res.ok;
  } catch (e) {
    console.error("[otp] SMS gateway error", (e as Error).message);
    return false;
  }
}

/* ───── واتساب عبر UltraMsg ───── */

/**
 * الإعدادات: ULTRAMSG_INSTANCE_ID (مثل instance123456 أو 123456) و ULTRAMSG_TOKEN.
 * POST https://api.ultramsg.com/{instance}/messages/chat  (token, to, body)
 * النجاح: ردّ 2xx وفيه sent = "true". أي شيء آخر فشل (يُسجَّل في سجل الخادم بلا الرمز).
 */
async function ultramsgSend(phone: string, body: string) {
  const raw = process.env.ULTRAMSG_INSTANCE_ID!.trim();
  const instance = raw.startsWith("instance") ? raw : `instance${raw}`;
  try {
    const res = await fetch(`https://api.ultramsg.com/${encodeURIComponent(instance)}/messages/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: process.env.ULTRAMSG_TOKEN!, to: phone, body, priority: "1" }),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const data = (await res.json().catch(() => null)) as { sent?: string | boolean; error?: unknown } | null;
    const ok = res.ok && (data?.sent === "true" || data?.sent === true);
    if (!ok) console.error("[otp] UltraMsg send failed", res.status, JSON.stringify(data?.error ?? data).slice(0, 300));
    return ok;
  } catch (e) {
    console.error("[otp] UltraMsg error", (e as Error).message);
    return false;
  }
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
