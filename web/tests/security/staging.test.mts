// حماية نسخة التجربة: القفل (Basic Auth) وnoindex في proxy.ts، ورموز التحقق في السجل (staging_log) المشروطة بالقفل
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import { otpProviderName, requestOtp, verifyOtp } from "@/lib/auth/otp-provider";

let ok = 0, n = 0;
const check = (name: string, c: boolean, x?: unknown) => { n++; if (c) ok++; console.log(c ? "✓" : "✗", name, c ? "" : JSON.stringify(x ?? "")); };
const ENV_KEYS = ["STAGING_BASIC_AUTH", "SITE_NOINDEX", "STAGING_OTP_LOG", "OTP_PROVIDER", "NODE_ENV"] as const;
const setEnv = (e: Partial<Record<(typeof ENV_KEYS)[number], string>>) => {
  const env = process.env as Record<string, string | undefined>;
  for (const k of ENV_KEYS) if (k !== "NODE_ENV") delete env[k];
  Object.assign(env, e);
};
const req = (path: string, headers: Record<string, string> = {}, method = "GET") => new NextRequest(new URL(path, "https://staging.example.test"), { headers, method });
const b64 = (s: string) => Buffer.from(s).toString("base64");
const passes = (r: Response) => r.headers.get("x-middleware-next") === "1";
const AUTH = "tester:Correct-Horse-Battery-9";

// 1) بلا أي متغير (الإنتاج): لا قفل ولا noindex
setEnv({});
let r = await proxy(req("/"));
check("الإنتاج: الطلب يمر بلا قفل", passes(r) && r.status === 200, r.status);
check("الإنتاج: بلا X-Robots-Tag", !r.headers.get("x-robots-tag"));
r = await proxy(req("/robots.txt"));
check("الإنتاج: robots.txt لا يُعترض", passes(r));

// 2) SITE_NOINDEX وحده
setEnv({ SITE_NOINDEX: "true" });
r = await proxy(req("/services"));
check("noindex: الترويسة على كل رد", passes(r) && /noindex/.test(r.headers.get("x-robots-tag") ?? ""), r.headers.get("x-robots-tag"));
r = await proxy(req("/robots.txt"));
const robots = await r.text();
check("noindex: robots.txt يمنع كل الزواحف", r.status === 200 && /User-agent: \*\s*\nDisallow: \/\s*$/.test(robots), robots);

// 3) القفل
setEnv({ STAGING_BASIC_AUTH: AUTH });
r = await proxy(req("/"));
check("القفل: بلا بيانات ← 401 مع طلب Basic", r.status === 401 && /^Basic /.test(r.headers.get("www-authenticate") ?? ""), r.status);
check("القفل: رد 401 نفسه noindex", /noindex/.test(r.headers.get("x-robots-tag") ?? ""));
r = await proxy(req("/", { authorization: `Basic ${b64("tester:wrong-password-123")}` }));
check("القفل: كلمة مرور خاطئة ← 401", r.status === 401);
r = await proxy(req("/", { authorization: `Basic ${b64("other:Correct-Horse-Battery-9")}` }));
check("القفل: اسم مستخدم خاطئ ← 401", r.status === 401);
r = await proxy(req("/", { authorization: `Basic ${b64(AUTH)}` }));
check("القفل: البيانات الصحيحة تمر مع noindex", passes(r) && /noindex/.test(r.headers.get("x-robots-tag") ?? ""), r.status);
r = await proxy(req("/account", { authorization: `Basic ${b64(AUTH)}` }, "POST"));
check("القفل: طلبات POST (الإجراءات) تمر بالبيانات الصحيحة", passes(r));
r = await proxy(req("/account", {}, "POST"));
check("القفل: POST بلا بيانات ← 401", r.status === 401);
r = await proxy(req("/api/health"));
check("القفل: /api/health مفتوح لفحص المنصة", passes(r));
r = await proxy(req("/api/health/x"));
check("القفل: ما بعد /api/health ليس مستثنى", r.status === 401);
r = await proxy(req("/robots.txt"));
check("القفل: robots.txt متاح للزواحف ويمنعها", r.status === 200 && (await r.text()).includes("Disallow: /"));
r = await proxy(req("/api/v1/me", { authorization: "Bearer abcdefghijklmnopqrstuvwxyz", "x-staging-auth": b64(AUTH) }));
check("القفل: واجهة API ببيانات القفل في X-Staging-Auth مع Bearer", passes(r));
r = await proxy(req("/api/v1/me", { authorization: "Bearer abcdefghijklmnopqrstuvwxyz" }));
check("القفل: واجهة API بلا بيانات القفل ← 401", r.status === 401);
setEnv({ STAGING_BASIC_AUTH: "tester:short" });
r = await proxy(req("/", { authorization: `Basic ${b64("tester:short")}` }));
check("قيمة قفل ضعيفة: الموقع مغلق (503) لا مفتوح", r.status === 503, r.status);
setEnv({ STAGING_BASIC_AUTH: "no-colon-value-here" });
r = await proxy(req("/"));
check("قيمة قفل بلا اسم مستخدم: مغلق (503)", r.status === 503, r.status);

// 4) رموز التحقق في السجل
setEnv({ STAGING_OTP_LOG: "true" });
check("STAGING_OTP_LOG بلا قفل: لا مزوّد", otpProviderName() === "none", otpProviderName());
setEnv({ STAGING_OTP_LOG: "true", STAGING_BASIC_AUTH: "tester:short" });
check("STAGING_OTP_LOG مع قفل ضعيف: لا مزوّد", otpProviderName() === "none", otpProviderName());
setEnv({ STAGING_OTP_LOG: "true", STAGING_BASIC_AUTH: AUTH });
check("STAGING_OTP_LOG مع القفل: staging_log", otpProviderName() === "staging_log", otpProviderName());

const lines: string[] = [];
const orig = console.info;
console.info = (...a: unknown[]) => void lines.push(a.join(" "));
const phone = "+9647801234567";
const sent = await requestOtp({ phone, purpose: "register", ip: "203.0.113.5" });
console.info = orig;
const line = lines.find((l) => l.startsWith("[otp:staging]")) ?? "";
const code = /→ (\d{6})$/.exec(line)?.[1];
check("الإرسال ينجح بلا رمز على الشاشة (devCode)", sent.ok && !("devCode" in sent && sent.devCode), sent);
check("الرمز في السجل والرقم مقنّع", !!code && !line.includes(phone) && line.includes("4567"), line);
check("رمز خاطئ مرفوض", !(await verifyOtp({ phone, purpose: "register", code: code === "000000" ? "111111" : "000000" })).ok);
check("رمز السجل يُقبل مرة واحدة", !!code && (await verifyOtp({ phone, purpose: "register", code: code! })).ok);
check("ولا يُقبل مرة ثانية", !!code && !(await verifyOtp({ phone, purpose: "register", code: code! })).ok);
const again = await requestOtp({ phone, purpose: "register", ip: "203.0.113.5" });
check("حدود الإرسال سارية (انتظار 60 ثانية)", !again.ok, again);

// 5) الإنتاج: console ممنوع حتى لو ضُبط
setEnv({ OTP_PROVIDER: "console", NODE_ENV: "production" } as never);
check("الإنتاج: OTP_PROVIDER=console ← لا مزوّد", otpProviderName() === "none", otpProviderName());

console.log(`\n${ok}/${n} passed`);
process.exit(ok === n ? 0 : 1);
