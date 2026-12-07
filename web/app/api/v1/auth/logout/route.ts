import { revokeApiToken } from "@/lib/auth/session";
import { ok } from "@/lib/api/v1";

/** POST (Bearer) — إلغاء رمز الجلسة الحالي */
export async function POST(req: Request) {
  await revokeApiToken(req);
  return ok({ revoked: true });
}
