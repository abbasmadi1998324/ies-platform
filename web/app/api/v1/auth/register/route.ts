import { toE164Iraq } from "@/lib/auth/phone";
import { ACCOUNT_TYPES, countAttempts, recordAttempt, registerUser, registrationProblems, type AccountType } from "@/lib/auth/accounts";
import { verifyOtp } from "@/lib/auth/otp-provider";
import { clientIp, issueApiToken } from "@/lib/auth/session";
import { governorates } from "@/lib/data/request-fields";
import { err, ok, publicUser, readJson } from "@/lib/api/v1";

/**
 * POST { phone, code, password, fullName, accountType, governorate, acceptTerms: true } → { token, expiresAt, user }
 * يتطلب رمز تحقق (code) أُرسل عبر POST /api/v1/auth/otp بالغرض register — لا حساب برقم غير موثّق.
 */
export async function POST(req: Request) {
  const b = await readJson(req);
  if (!b) return err("bad_request", "أرسل JSON.");
  const phone = toE164Iraq(String(b.phone ?? ""));
  const accountType = String(b.accountType ?? "");
  const governorate = String(b.governorate ?? "");
  const fields: Record<string, string> = {};
  if (!phone) fields.phone = "رقم موبايل عراقي غير صحيح.";
  if (!(accountType in ACCOUNT_TYPES)) fields.accountType = "customer | engineer | company";
  if (!governorates.some((g) => g.value === governorate)) fields.governorate = "محافظة غير معروفة.";
  if (Object.keys(fields).length || !phone) return err("invalid_input", "بيانات غير صالحة.", 422, { fields });
  const input = { phone, password: String(b.password ?? ""), fullName: String(b.fullName ?? ""), accountType: accountType as AccountType, governorate, acceptTerms: b.acceptTerms === true };
  const problems = await registrationProblems(input);
  if (Object.keys(problems).length) return err("invalid_input", "بيانات غير صالحة.", 422, { fields: problems });
  const ip = await clientIp();
  if ((await countAttempts("phone", phone, "verify_fail", 10)) >= 8) return err("rate_limited", "محاولات خاطئة كثيرة. حاول بعد 10 دقائق.", 429);
  const check = await verifyOtp({ phone, purpose: "register", code: String(b.code ?? "") });
  if (!check.ok) {
    await recordAttempt(phone, "verify_fail", ip);
    return err("invalid_code", check.error, 422);
  }
  const r = await registerUser(input, ip, null, { otpVerified: true });
  if (!r.ok) return err("invalid_input", "بيانات غير صالحة.", 422, { fields: r.errors });
  const { token, expiresAt } = await issueApiToken(r.user.id, req.headers.get("user-agent"));
  return ok({ token, expiresAt, user: publicUser(r.user) }, 201);
}
