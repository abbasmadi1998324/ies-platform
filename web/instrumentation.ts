/**
 * عند إقلاع الخادم (مرة واحدة، قبل استقبال الطلبات): حماية الإنتاج من متغيرات التطوير والتجربة.
 * انظر lib/env-guard.ts.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { assertProductionEnv } = await import("./lib/env-guard");
  assertProductionEnv();
}
