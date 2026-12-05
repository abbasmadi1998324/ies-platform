import "server-only";

/** المفتاح السري للتوقيعات — إلزامي في الإنتاج (32 حرفاً على الأقل) */
export function appSecret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET مفقود أو أقصر من 32 حرفاً. أضفه إلى متغيرات البيئة.");
  }
  return "dev-only-secret-not-for-production-use";
}
