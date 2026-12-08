// اختبار مباشر لوحدة رموز التحقق على قاعدة PGlite معزولة وبوابة SMS وهمية محلية
import http from "node:http";
import { and, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { otpProviderName, requestOtp, verifyOtp } from "@/lib/auth/otp-provider";

let ok = 0, n = 0;
const check = (name: string, cond: boolean, extra?: unknown) => { n++; if (cond) ok++; console.log(cond ? "✓" : "✗", name, extra ?? ""); };
const env = process.env as Record<string, string | undefined>;
const setEnv = (vals: Record<string, string | undefined>) => { for (const [k, v] of Object.entries(vals)) { if (v === undefined) delete env[k]; else env[k] = v; } };

// بوابة SMS وهمية
const inbox: { to: string; message: string; sender?: string; auth?: string }[] = [];
let gatewayStatus = 200;
const server = http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    if (gatewayStatus === 200) inbox.push({ ...JSON.parse(body), auth: req.headers.authorization });
    res.statusCode = gatewayStatus;
    res.end(gatewayStatus === 200 ? '{"ok":true}' : '{"error":"down"}');
  });
});
await new Promise<void>((r) => server.listen(3299, r));
const lastCode = () => inbox.at(-1)?.message.match(/(\d{6})/)?.[1] ?? "";

const db = await getDb();
const O = schema.otpCodes;
const rows = (phone: string) => db.select().from(O).where(eq(O.phone, phone));
// تجاوز فترة الانتظار (60 ث) بإرجاع وقت الإنشاء للخلف — لاختبار ما بعدها دون انتظار فعلي
const age = (phone: string, seconds: number) => db.execute(sql.raw(`update otp_codes set created_at = created_at - interval '${seconds} seconds' where phone = '${phone}'`));

/* 1) اختيار المزوّد */
setEnv({ NODE_ENV: "development", OTP_PROVIDER: undefined, SMS_HTTP_URL: undefined, SMS_HTTP_TOKEN: undefined, TWILIO_ACCOUNT_SID: undefined });
check("التطوير بلا إعدادات → console", otpProviderName() === "console");
setEnv({ NODE_ENV: "production" });
check("الإنتاج بلا إعدادات → none (لا رمز ظاهر)", otpProviderName() === "none");
setEnv({ OTP_PROVIDER: "console" });
check("الإنتاج مع OTP_PROVIDER=console → none", otpProviderName() === "none");
setEnv({ OTP_PROVIDER: "sms_http" });
check("sms_http بلا عنوان/مفتاح → none", otpProviderName() === "none");

/* 2) الإنتاج بلا مزوّد: رفض صريح بلا تخزين */
setEnv({ OTP_PROVIDER: undefined });
const P0 = "+9647700000010";
const r0 = await requestOtp({ phone: P0, purpose: "register", ip: "1.1.1.1" });
check("بلا مزوّد: الطلب مرفوض برسالة واضحة", !r0.ok && r0.error.includes("غير مفعّلة"));
check("بلا مزوّد: لا رمز مخزّن", (await rows(P0)).length === 0);

/* 3) بوابة SMS حقيقية (وهمية محلياً) في وضع الإنتاج */
setEnv({ OTP_PROVIDER: "sms_http", SMS_HTTP_URL: "http://127.0.0.1:3299/send", SMS_HTTP_TOKEN: "test-token-xyz", SMS_SENDER_ID: "EngPlatform", OTP_GLOBAL_HOURLY_MAX: "300" });
check("مع الإعدادات → sms_http", otpProviderName() === "sms_http");
const P1 = "+9647700000011";
const r1 = await requestOtp({ phone: P1, purpose: "register", ip: "1.1.1.1" });
check("الإرسال نجح", r1.ok);
check("الإنتاج: لا رمز في الاستجابة", r1.ok && !("devCode" in r1 && r1.devCode));
const sms = inbox.at(-1);
check("البوابة استلمت الرقم والنص واسم المرسل", sms?.to === P1 && /\d{6}/.test(sms.message) && sms.sender === "EngPlatform");
check("البوابة استلمت مفتاح Bearer", sms?.auth === "Bearer test-token-xyz");
const c1 = lastCode();
const [row1] = await rows(P1);
check("القاعدة تخزّن بصمة لا الرمز", !!row1 && row1.codeHash.length === 64 && !row1.codeHash.includes(c1) && row1.provider === "sms_http");

/* 4) فترة الانتظار */
const again = await requestOtp({ phone: P1, purpose: "register", ip: "1.1.1.1" });
check("طلب فوري ثانٍ مرفوض مع مدة انتظار", !again.ok && (again.retryAfter ?? 0) > 0 && (again.retryAfter ?? 0) <= 60);

/* 5) ربط الغرض والرقم */
check("رمز التسجيل لا يصلح لاستعادة كلمة المرور", !(await verifyOtp({ phone: P1, purpose: "reset", code: c1 })).ok);
check("رمز رقم لا يصلح لرقم آخر", !(await verifyOtp({ phone: "+9647700000012", purpose: "register", code: c1 })).ok);

/* 6) رمز خاطئ ثم صحيح ثم إعادة استخدام */
const bad = c1 === "000000" ? "111111" : "000000";
const w1 = await verifyOtp({ phone: P1, purpose: "register", code: bad });
check("رمز خاطئ مرفوض مع عدد المتبقي", !w1.ok && w1.error.includes("4"));
check("الرمز الصحيح مقبول", (await verifyOtp({ phone: P1, purpose: "register", code: c1 })).ok);
check("لا إعادة استخدام للرمز", !(await verifyOtp({ phone: P1, purpose: "register", code: c1 })).ok);

/* 7) انتهاء الصلاحية */
await age(P1, 61);
await requestOtp({ phone: P1, purpose: "reset", ip: "1.1.1.1" });
const c2 = lastCode();
await db.update(O).set({ expiresAt: new Date(Date.now() - 1000) }).where(and(eq(O.phone, P1), eq(O.purpose, "reset")));
check("الرمز منتهي الصلاحية مرفوض", !(await verifyOtp({ phone: P1, purpose: "reset", code: c2 })).ok);

/* 8) حد المحاولات (5) */
const P2 = "+9647700000013";
await requestOtp({ phone: P2, purpose: "register", ip: "1.1.1.2" });
const c3 = lastCode();
const wrong3 = c3 === "000000" ? "111111" : "000000";
let last;
for (let i = 0; i < 5; i++) last = await verifyOtp({ phone: P2, purpose: "register", code: wrong3 });
check("بعد 5 محاولات خاطئة: استنفاد", !!last && !last.ok && !!last.exhausted);
check("بعد الاستنفاد حتى الرمز الصحيح مرفوض", !(await verifyOtp({ phone: P2, purpose: "register", code: c3 })).ok);

/* 9) التزامن: تخمين متوازٍ لا يتجاوز الحد، والرمز الصحيح لا يُقبل مرتين */
const P3 = "+9647700000014";
await requestOtp({ phone: P3, purpose: "register", ip: "1.1.1.3" });
const c4 = lastCode();
const w4 = c4 === "000000" ? "111111" : "000000";
await Promise.all(Array.from({ length: 12 }, () => verifyOtp({ phone: P3, purpose: "register", code: w4 })));
const [row4] = await rows(P3);
check("12 تخميناً متوازياً: العدّاد لا يتجاوز 5", row4.attempts <= 5, row4.attempts);
const P4 = "+9647700000015";
await requestOtp({ phone: P4, purpose: "register", ip: "1.1.1.4" });
const c5 = lastCode();
const both = await Promise.all([1, 2, 3].map(() => verifyOtp({ phone: P4, purpose: "register", code: c5 })));
check("3 تحققات متزامنة بالرمز الصحيح: واحد فقط ينجح", both.filter((x) => x.ok).length === 1, both.map((x) => x.ok));

/* 10) الرمز الجديد يُبطل السابق + الأرقام العربية */
const P5 = "+9647700000016";
await requestOtp({ phone: P5, purpose: "verify_phone", ip: "1.1.1.5" });
const old = lastCode();
await age(P5, 61);
await requestOtp({ phone: P5, purpose: "verify_phone", ip: "1.1.1.5" });
const fresh = lastCode();
check("الرمز السابق بطل بعد طلب جديد", old === fresh || !(await verifyOtp({ phone: P5, purpose: "verify_phone", code: old })).ok);
const arabic = fresh.replace(/\d/g, (d) => String.fromCharCode(0x0660 + Number(d)));
check("الرمز الجديد يعمل (مُدخل بأرقام عربية)", (await verifyOtp({ phone: P5, purpose: "verify_phone", code: arabic })).ok);

/* 11) حد الرقم في الساعة (5) */
const P6 = "+9647700000017";
let blocked = false;
for (let i = 0; i < 6; i++) {
  const r = await requestOtp({ phone: P6, purpose: "login", ip: `2.2.2.${i}` });
  if (!r.ok) { blocked = i === 5 && r.error.includes("ساعة"); break; }
  await age(P6, 61);
}
check("الرمز السادس للرقم خلال ساعة مرفوض", blocked);

/* 12) حد الجهاز (IP) في الساعة (20) */
let ipBlocked = -1;
for (let i = 0; i < 22; i++) {
  const r = await requestOtp({ phone: `+96477100${String(i).padStart(5, "0")}`, purpose: "register", ip: "9.9.9.9" });
  if (!r.ok) { ipBlocked = i; break; }
}
check("الطلب 21 من الجهاز نفسه مرفوض", ipBlocked === 20, ipBlocked);

/* 13) السقف العام للمنصة */
const total = (await db.select().from(O)).length;
setEnv({ OTP_GLOBAL_HOURLY_MAX: String(total) });
const g = await requestOtp({ phone: "+9647720000001", purpose: "register", ip: "3.3.3.3" });
check("السقف العام بالساعة يوقف الإرسال", !g.ok && g.error.includes("مشغولة"));
setEnv({ OTP_GLOBAL_HOURLY_MAX: "300" });

/* 13ب) التزامن في الإرسال: لا تجاوز لفترة الانتظار ولا للسقف */
const PC = "+9647700000030";
const sentBefore = inbox.length;
const burst = await Promise.all(Array.from({ length: 8 }, (_, i) => requestOtp({ phone: PC, purpose: "register", ip: `5.5.5.${i}` })));
const okCount = burst.filter((r) => r.ok).length;
check("8 طلبات متزامنة للرقم نفسه: رسالة واحدة بالضبط (الأسبق يفوز)", okCount === 1 && inbox.length - sentBefore === okCount, { okCount, sms: inbox.length - sentBefore });
check("الطلبات المرفوضة لا تترك رموزاً صالحة", (await rows(PC)).length === okCount);
const total2 = (await db.select().from(O)).length;
setEnv({ OTP_GLOBAL_HOURLY_MAX: String(total2 + 3) });
const g2 = await Promise.all(Array.from({ length: 10 }, (_, i) => requestOtp({ phone: `+96477300000${String(i).padStart(2, "0")}`, purpose: "register", ip: `6.6.6.${i}` })));
const gOk = g2.filter((r) => r.ok).length;
check("10 طلبات متزامنة والسقف العام يسمح بـ 3: ثلاثة بالضبط", gOk === 3, gOk);
setEnv({ OTP_GLOBAL_HOURLY_MAX: "300" });

/* 14) تعطل البوابة */
gatewayStatus = 500;
const before = inbox.length;
const P7 = "+9647700000019";
const f = await requestOtp({ phone: P7, purpose: "register", ip: "4.4.4.4" });
check("تعطل البوابة: رسالة خطأ ولا رمز مخزّن", !f.ok && (await rows(P7)).length === 0 && inbox.length === before);
gatewayStatus = 200;

/* 15) رمز بطول خاطئ */
check("رمز بطول خاطئ مرفوض", !(await verifyOtp({ phone: P5, purpose: "verify_phone", code: "123" })).ok);

server.close();
console.log(`\n${ok}/${n} passed`);
process.exit(ok === n ? 0 : 1);
