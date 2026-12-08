import { toE164Iraq } from "@/lib/auth/phone";
import { clientIp } from "@/lib/auth/session";
import { findUserByPhone } from "@/lib/auth/accounts";
import { requestOtp } from "@/lib/auth/otp-provider";
import { err, ok, readJson } from "@/lib/api/v1";

/**
 * POST { phone, purpose: "register" | "reset" } → إرسال رمز تحقق إلى الرقم.
 * register: يُرسل فقط لرقم غير مسجّل بكلمة مرور. reset: نفس الرد سواء وُجد الحساب أم لا.
 * الرمز لا يُعاد في الرد أبداً (باستثناء devCode في بيئة التطوير بلا مزوّد).
 */
export async function POST(req: Request) {
  const b = await readJson(req);
  if (!b) return err("bad_request", "أرسل JSON.");
  const phone = toE164Iraq(String(b.phone ?? ""));
  const purpose = String(b.purpose ?? "");
  if (!phone) return err("invalid_input", "رقم موبايل عراقي غير صحيح.", 422);
  if (purpose !== "register" && purpose !== "reset") return err("invalid_input", "purpose: register | reset", 422);
  const user = await findUserByPhone(phone);
  if (purpose === "register" && user && (user.passwordHash || user.role !== "client")) return err("phone_taken", "هذا الرقم مسجّل مسبقاً. سجّل الدخول.", 409);
  if (purpose === "reset" && (!user || !user.isActive)) return ok({ sent: true });
  const r = await requestOtp({ phone, purpose, ip: await clientIp() });
  if (!r.ok) return err(r.retryAfter ? "rate_limited" : "otp_unavailable", r.error, r.retryAfter ? 429 : 503, r.retryAfter ? { retryAfter: r.retryAfter } : undefined);
  return ok({ sent: true, ...(r.devCode ? { devCode: r.devCode } : {}) });
}
