import type { NextRequest } from "next/server";
import { getService } from "@/lib/market/catalog";
import { governorates } from "@/lib/data/request-fields";

/**
 * بوابة صندوق «ابدأ طلبك» في الصفحة الرئيسية (يعمل دون JavaScript):
 * تحدد قسم الخدمة المختارة وتحوّل إلى نموذج الطلب الموجود /services/{القسم}/{الخدمة}/request
 * مع تمرير المحافظة والمساحة قيماً أولية فقط (بعد التحقق منها). لا تكتب شيئاً في قاعدة البيانات.
 * خدمة غير معروفة أو غير مفعّلة → صفحة الخدمات.
 */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const slug = (q.get("service") ?? "").trim();
  const row = slug ? await getService(slug) : null;
  if (!row) return Response.redirect(new URL("/services", request.nextUrl), 303);

  const target = new URL(`/services/${row.category.slug}/${row.service.slug}/request`, request.nextUrl);
  const gov = q.get("governorate") ?? "";
  if (governorates.some((g) => g.value === gov)) target.searchParams.set("governorate", gov);
  const area = Number(q.get("area"));
  if (Number.isFinite(area) && area >= 1 && area <= 1_000_000) target.searchParams.set("area", String(Math.round(area)));
  return Response.redirect(target, 303);
}
