import { toE164Iraq } from "@/lib/auth/phone";
import { authenticate } from "@/lib/auth/accounts";
import { clientIp, issueApiToken } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { err, ok, publicUser, readJson } from "@/lib/api/v1";

/** POST { phone, password } → { token, expiresAt, user } */
export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return err("bad_request", "أرسل JSON يحتوي phone وpassword.");
  const phone = toE164Iraq(String(body.phone ?? ""));
  const password = String(body.password ?? "");
  if (!phone || !password) return err("invalid_input", "رقم الهاتف أو كلمة المرور غير صالحة.", 422);
  const r = await authenticate(phone, password, await clientIp());
  if (!r.ok) {
    if (r.setup) return err("password_setup_required", "حساب من النسخة السابقة بلا كلمة مرور. عيّنها من موقع المنصة أولاً.", 409);
    return err("invalid_credentials", r.error, 401);
  }
  const { token, expiresAt } = await issueApiToken(r.user.id, req.headers.get("user-agent"));
  await audit(r.user.id, "user.login", "user", r.user.id, { method: "api" });
  return ok({ token, expiresAt, user: publicUser(r.user) });
}
