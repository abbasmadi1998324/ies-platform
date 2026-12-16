/**
 * حماية الإنتاج من إعدادات التطوير والتجربة.
 * إذا NODE_ENV=production ولم تُضبط STAGING_BASIC_AUTH صالحة (أي ليست نسخة تجربة مقفلة)،
 * فوجود أي متغير من هذه القائمة يمنع الخادم من الإقلاع، ويُطبع اسمه (لا قيمته) في السجل.
 * القائمة نفسها في .env.example («ممنوع ضبطها في الإنتاج إطلاقاً»).
 */
type Env = Record<string, string | undefined>;

/** متغيرات ممنوعة بأي قيمة غير فارغة */
export const FORBIDDEN_IN_PRODUCTION = [
  "STAGING_OTP_LOG",
  "SITE_NOINDEX",
  "ALLOW_LOCAL_DB",
  "ALLOW_LOCAL_STORAGE",
  "PGLITE_DIR",
  "LOCAL_STORAGE_DIR",
  "DEV_DISABLE_RATE_LIMIT",
  "STAFF_PASSWORD",
  "ADMIN_PASSWORD",
] as const;

/** متغيرات ممنوعة بقيمة محددة */
const FORBIDDEN_VALUES: Record<string, string> = { OTP_PROVIDER: "console" };

/** نفس شرط القفل في proxy.ts: user:password بكلمة مرور 12 حرفاً على الأقل */
export function stagingLockValid(env: Env): boolean {
  const raw = env.STAGING_BASIC_AUTH ?? "";
  const i = raw.indexOf(":");
  return i > 0 && raw.slice(i + 1).length >= 12;
}

/** أسماء المتغيرات المخالفة (فارغة إن لم يكن إنتاجاً، أو كانت نسخة تجربة مقفلة) */
export function forbiddenProductionVars(env: Env): string[] {
  if (env.NODE_ENV !== "production" || stagingLockValid(env)) return [];
  const bad: string[] = FORBIDDEN_IN_PRODUCTION.filter((k) => (env[k] ?? "").trim() !== "");
  for (const [k, v] of Object.entries(FORBIDDEN_VALUES)) if ((env[k] ?? "").trim().toLowerCase() === v) bad.push(`${k}=${v}`);
  return bad;
}

/** يُستدعى عند إقلاع الخادم (instrumentation.ts): يرفض الإقلاع ويطبع الأسماء */
export function assertProductionEnv(env: Env = process.env, exit: (code: number) => never = process.exit): void {
  const bad = forbiddenProductionVars(env);
  if (!bad.length) return;
  console.error(`[startup] رفض الإقلاع: متغيرات ممنوعة في الإنتاج مضبوطة: ${bad.join(", ")}. احذفها من بيئة التشغيل (أو هذه نسخة تجربة بلا STAGING_BASIC_AUTH صالحة).`);
  exit(1);
}
