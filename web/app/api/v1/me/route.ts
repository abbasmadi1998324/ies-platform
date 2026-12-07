import { userFromBearer } from "@/lib/auth/session";
import { err, ok, publicUser } from "@/lib/api/v1";

/** GET (Bearer) → المستخدم الحالي */
export async function GET(req: Request) {
  const user = await userFromBearer(req);
  if (!user) return err("unauthorized", "رمز الدخول غير صالح أو منتهٍ.", 401);
  return ok({ user: publicUser({ ...user, accountType: user.accountType ?? null }) });
}
