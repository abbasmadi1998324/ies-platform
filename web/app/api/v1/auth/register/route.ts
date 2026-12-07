import { toE164Iraq } from "@/lib/auth/phone";
import { ACCOUNT_TYPES, registerUser, type AccountType } from "@/lib/auth/accounts";
import { clientIp, issueApiToken } from "@/lib/auth/session";
import { governorates } from "@/lib/data/request-fields";
import { err, ok, publicUser, readJson } from "@/lib/api/v1";

/** POST { phone, password, fullName, accountType, governorate, acceptTerms: true } → { token, expiresAt, user } */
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
  const r = await registerUser(
    { phone, password: String(b.password ?? ""), fullName: String(b.fullName ?? ""), accountType: accountType as AccountType, governorate, acceptTerms: b.acceptTerms === true },
    await clientIp(),
  );
  if (!r.ok) return err("invalid_input", "بيانات غير صالحة.", 422, { fields: r.errors });
  const { token, expiresAt } = await issueApiToken(r.user.id, req.headers.get("user-agent"));
  return ok({ token, expiresAt, user: publicUser(r.user) }, 201);
}
