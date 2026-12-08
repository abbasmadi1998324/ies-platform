import { NextResponse } from "next/server";
import { getCompany, getEngineer } from "@/lib/market/providers";
import { getCategory, getService } from "@/lib/market/catalog";
import { LEGACY_SERVICE_KEYS } from "@/lib/legacy/sections";

/**
 * فحص وجود صفحة عامة (يستدعيه proxy.ts قبل عرض الصفحة ليعيد رمز 404 الصحيح).
 * يستخدم دوال الصفحات نفسها، ولا يكشف إلا ما تكشفه الصفحة العامة أصلاً (موجود أو غير موجود).
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const kind = q.get("kind");
  const a = q.get("a") ?? "";
  const b = q.get("b") ?? "";
  let exists = true;
  if (a.length > 200 || b.length > 200) exists = false;
  else if (kind === "engineer") exists = !!(await getEngineer(a));
  else if (kind === "company") exists = !!(await getCompany(a));
  else if (kind === "category") exists = !!LEGACY_SERVICE_KEYS[a] || !!(await getCategory(a));
  else if (kind === "service") {
    const row = await getService(b);
    exists = !!row && row.category.slug === a;
  }
  return NextResponse.json({ exists }, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
