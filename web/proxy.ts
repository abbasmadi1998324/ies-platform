import { NextResponse, type NextRequest } from "next/server";

/**
 * رمز 404 الصحيح للصفحات العامة الديناميكية.
 * هذه الصفحات تُبث (Streaming)، فإذا لم يوجد المهندس/الشركة/الخدمة تظهر صفحة «غير موجود» لكن برمز 200.
 * هنا نفحص الوجود قبل العرض، ونعيد كتابة الطلب إلى صفحة غير موجودة لتُعرض صفحة 404 بهوية المنصة وبرمز 404.
 * عند تعذّر الفحص يمر الطلب كما هو (لا تتعطل الصفحة).
 */
type Target = { kind: "engineer" | "company" | "category" | "service"; a: string; b?: string };

const cache = new Map<string, { exists: boolean; until: number }>();
const TTL_FOUND = 5 * 60_000;
const TTL_MISSING = 30_000;

function targetOf(pathname: string): Target | null {
  const parts = pathname.split("/").filter(Boolean);
  let s: string[];
  try {
    s = parts.map((p) => decodeURIComponent(p));
  } catch {
    return null;
  }
  if (s[0] === "engineers" && s.length === 2) return { kind: "engineer", a: s[1] };
  if (s[0] === "companies" && s.length === 2) return { kind: "company", a: s[1] };
  if (s[0] === "services" && s.length === 2) return { kind: "category", a: s[1] };
  if (s[0] === "services" && (s.length === 3 || (s.length === 4 && s[3] === "request"))) return { kind: "service", a: s[1], b: s[2] };
  return null;
}

export async function proxy(req: NextRequest) {
  // التنقل داخل التطبيق (RSC) وطلبات الإجراءات لا تحتاج رمز الحالة؛ المهم تحميل الصفحة الكامل (المتصفح ومحركات البحث)
  if ((req.method !== "GET" && req.method !== "HEAD") || req.headers.get("rsc") === "1" || req.headers.has("next-action")) return NextResponse.next();
  const t = targetOf(req.nextUrl.pathname);
  if (!t) return NextResponse.next();

  const key = `${t.kind}:${t.a}:${t.b ?? ""}`;
  const now = Date.now();
  let hit = cache.get(key);
  if (!hit || hit.until < now) {
    try {
      const url = new URL("/api/internal/exists", req.nextUrl.origin);
      url.searchParams.set("kind", t.kind);
      url.searchParams.set("a", t.a);
      if (t.b) url.searchParams.set("b", t.b);
      const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(3000) });
      if (!res.ok) return NextResponse.next();
      const exists = ((await res.json()) as { exists?: boolean }).exists !== false;
      hit = { exists, until: now + (exists ? TTL_FOUND : TTL_MISSING) };
      if (cache.size > 5000) cache.clear();
      cache.set(key, hit);
    } catch {
      return NextResponse.next();
    }
  }
  if (hit.exists) return NextResponse.next();
  return NextResponse.rewrite(new URL("/__not-found", req.url), { status: 404 });
}

export const config = {
  matcher: ["/engineers/:slug", "/companies/:slug", "/services/:slug", "/services/:slug/:service", "/services/:slug/:service/request"],
};
