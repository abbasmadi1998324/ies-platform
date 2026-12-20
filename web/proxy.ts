import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { SITE_URL } from "@/lib/seo";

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

/* ───────────── حماية نسخة التجربة (staging) ─────────────
 * STAGING_BASIC_AUTH="user:password" ← كل الموقع يطلب اسم مستخدم وكلمة مرور (Basic Auth) ما عدا /api/health و/robots.txt.
 *   واجهة API (/api/v1) تستعمل Authorization: Bearer، فتُقبل بيانات القفل أيضاً في ترويسة X-Staging-Auth: base64(user:password).
 *   كلمة المرور 12 حرفاً على الأقل؛ قيمة غير صالحة تُغلق الموقع كله (يفشل مغلقاً لا مفتوحاً).
 * SITE_NOINDEX=true (ويُفعَّل تلقائياً مع القفل) ← X-Robots-Tag: noindex على كل رد، وrobots.txt يمنع كل الزواحف.
 * في الإنتاج لا يُضبط أيٌّ منهما، فلا يتغير شيء.
 */
const NOINDEX = "noindex, nofollow, noarchive";

function stagingCredential(): { user: string; pass: string } | "invalid" | null {
  const raw = process.env.STAGING_BASIC_AUTH;
  if (!raw) return null;
  const i = raw.indexOf(":");
  const user = i > 0 ? raw.slice(0, i) : "";
  const pass = i > 0 ? raw.slice(i + 1) : "";
  return user && pass.length >= 12 ? { user, pass } : "invalid";
}

const digest = (s: string) => createHash("sha256").update(s).digest();
const sameSecret = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

function presented(req: NextRequest): string | null {
  const basic = /^Basic\s+([A-Za-z0-9+/=]+)$/i.exec(req.headers.get("authorization") ?? "")?.[1] ?? req.headers.get("x-staging-auth")?.trim();
  if (!basic) return null;
  try {
    return Buffer.from(basic, "base64").toString("utf8");
  } catch {
    return null;
  }
}

function denied(status: 401 | 503): NextResponse {
  const headers: Record<string, string> = { "X-Robots-Tag": NOINDEX, "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" };
  if (status === 401) headers["WWW-Authenticate"] = 'Basic realm="IES staging", charset="UTF-8"';
  return new NextResponse(status === 401 ? "مطلوب تسجيل الدخول لنسخة التجربة." : "نسخة التجربة غير مضبوطة.", { status, headers });
}

/* ───────────── نسخة واحدة للموقع ─────────────
 * طلبات www.<النطاق> تُحوَّل تحويلاً دائماً (308) إلى النطاق الأساسي في SITE_URL مع نفس المسار،
 * حتى لا ترى محركات البحث نسختين من كل صفحة. أي نطاق آخر (الرابط المؤقت، localhost) يمر كما هو.
 */
const CANONICAL_HOST = new URL(SITE_URL).host.toLowerCase();

function wwwRedirect(req: NextRequest): NextResponse | null {
  const raw = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "";
  const host = raw.split(",")[0].trim().toLowerCase().replace(/:\d+$/, "");
  if (!host.startsWith("www.") || host.slice(4) !== CANONICAL_HOST) return null;
  const { pathname, search } = req.nextUrl;
  return NextResponse.redirect(`${SITE_URL}${pathname}${search}`, 308);
}

export async function proxy(req: NextRequest) {
  const www = wwwRedirect(req);
  if (www) return www;
  const cred = stagingCredential();
  const noindex = cred !== null || process.env.SITE_NOINDEX === "true";
  const { pathname } = req.nextUrl;

  if (noindex && pathname === "/robots.txt") {
    return new NextResponse("User-agent: *\nDisallow: /\n", { headers: { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": NOINDEX } });
  }
  if (cred !== null && pathname !== "/api/health") {
    if (cred === "invalid") {
      console.error("[staging] STAGING_BASIC_AUTH غير صالحة (user:password بكلمة مرور 12 حرفاً على الأقل) — الموقع مغلق.");
      return denied(503);
    }
    const got = presented(req);
    if (!got || !sameSecret(got, `${cred.user}:${cred.pass}`)) return denied(401);
  }

  const res = await route(req);
  if (noindex) res.headers.set("X-Robots-Tag", NOINDEX);
  return res;
}

async function route(req: NextRequest): Promise<NextResponse> {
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
      // تمرير بيانات قفل نسخة التجربة (إن وُجدت) لأن الفحص يمر عبر الخادم نفسه
      const fwd: Record<string, string> = {};
      for (const h of ["authorization", "x-staging-auth"]) {
        const v = req.headers.get(h);
        if (v) fwd[h] = v;
      }
      const res = await fetch(url, { cache: "no-store", headers: fwd, signal: AbortSignal.timeout(3000) });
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

// كل المسارات (لقفل نسخة التجربة) عدا ملفات البناء الثابتة وتحسين الصور؛ فحص 404 يبقى لمسارات targetOf وحدها
export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
