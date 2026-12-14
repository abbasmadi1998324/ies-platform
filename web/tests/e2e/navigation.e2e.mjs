// توحيد رحلة المستخدم والمسارات عبر HTTP (بلا متصفح): التوجيه بعد الدخول، الطلبات السابقة لأصحابها فقط، إغلاق المسار السابق
// أمام الطلبات الجديدة (الصفحة والخادم) مع بقاء المسودات القائمة، صندوق طلب الخدمة، أزرار أداة الحصر، خطوات تفعيل مقدم الخدمة،
// رابط الدعوات، لوحة الإدارة وقسم المسار السابق، وبقاء الأدوات (الحصر الآلي ومنشئ العقود).
// يتطلب خادم تطوير على قاعدة معزولة جهّزها support/seed-nav-fixtures.mts (والخادم متوقف أثناء التجهيز):
//   node tests/e2e/navigation.e2e.mjs <ملف-الحسابات.json> [مجلد-النتائج]
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const fx = JSON.parse(readFileSync(resolve(process.argv[2]), "utf8"));
const OUT = process.argv[3] ? resolve(process.argv[3]) : null;
const WEB = process.env.E2E_WEB_DIR ?? join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BASE = process.env.E2E_BASE ?? "http://localhost:3000";
const A = fx.accounts;
const log = [];
const check = (name, ok, extra) => { log.push({ name, ok: !!ok }); console.log(ok ? "✓" : "✗", name, ok ? "" : JSON.stringify(extra ?? "").slice(0, 300)); };

const cookie = (who) => (who && A[who] ? { Cookie: `eng_session=${A[who].session}` } : {});
const get = (who, path) => fetch(BASE + path, { headers: cookie(who), redirect: "manual" });
const html = async (who, path) => (await get(who, path)).text();
// إعادة التوجيه داخل صفحة مبثوثة تأتي 200 مع NEXT_REDIRECT;<نوع>;<الوجهة>
const redirectOf = (h) => (h.match(/NEXT_REDIRECT;(?:replace|push);([^;"\\]+);/) || [])[1] ?? null;

const SVC = "/services/quantity-surveying/qs-full-project";
// تجميع الصفحات التي تحمل الإجراءات قبل قراءة بيان الإجراءات
await html(null, "/login");
await html("LEGACY", `/requests/new/quantities?id=${fx.legacyDraft}`);
const man = JSON.parse(readFileSync(join(WEB, ".next", "dev", "server", "server-reference-manifest.json"), "utf8"));
const ACT = {};
for (const [id, v] of Object.entries(man.node)) if (["lib/actions/account.ts", "lib/actions/wizard.ts"].some((f) => (v.filename || "").replaceAll("\\", "/").endsWith(f))) ACT[v.exportedName] = id;
check("معرّفات الإجراءات متاحة (الدخول والمسودة)", !!(ACT.passwordLogin && ACT.saveDraft), Object.keys(ACT));
const parse = (t) => { const l = t.split("\n").find((x) => x.startsWith("1:{")); try { return l ? JSON.parse(l.slice(2)) : { raw: t.slice(-200) }; } catch { return { raw: l?.slice(0, 200) }; } };

/** الدخول بكلمة المرور (الإجراء نفسه الذي يستخدمه نموذج الدخول) وقراءة وجهة التوجيه */
async function loginLanding(key) {
  const fd = new FormData();
  fd.append("_1_phone", A[key].phone);
  fd.append("_1_password", fx.password);
  fd.append("0", JSON.stringify([{ step: "login" }, "$K1"]));
  const r = await fetch(BASE + "/login", { method: "POST", headers: { "Next-Action": ACT.passwordLogin, Accept: "text/x-component", Origin: BASE }, body: fd, redirect: "manual" });
  await r.text();
  return decodeURIComponent((r.headers.get("x-action-redirect") ?? "").split(";")[0]);
}
const saveDraft = async (who, args) => {
  const r = await fetch(BASE + "/requests/new/quantities", { method: "POST", headers: { ...cookie(who), "Next-Action": ACT.saveDraft, Accept: "text/x-component", Origin: BASE, "Content-Type": "text/plain;charset=UTF-8" }, body: JSON.stringify([args]), redirect: "manual" });
  return { setCookie: r.headers.get("set-cookie") ?? "", ...parse(await r.text()) };
};

// 1) التوجيه بعد الدخول وإكمال البيانات
check("العميل بعد الدخول ← /my-requests", (await loginLanding("CUST")) === "/my-requests");
check("عميل له طلبات سابقة بعد الدخول ← /my-requests أيضاً", (await loginLanding("LEGACY")) === "/my-requests");
check("عميل بلا اسم ← «أكمل بياناتك» ثم /my-requests", (await loginLanding("NONAME")) === "/welcome?next=/my-requests");
check("مقدم الخدمة بعد الدخول ← /provider (بلا تغيير)", (await loginLanding("ENG")) === "/provider");
const welcome = await html("NONAME", "/welcome");
check("صفحة «أكمل بياناتك» دون next تتجه إلى /my-requests", welcome.includes('name="next" value="/my-requests"'), (welcome.match(/name="next"[^>]*/) || [])[0]);

// 2) /my-requests الصفحة الأساسية، والطلبات السابقة لأصحابها فقط
const myC = await html("CUST", "/my-requests");
check("طلباتي: لا رابط للطلبات السابقة لمن لا طلبات سابقة له", !myC.includes("legacy-requests-link") && !myC.includes('href="/dashboard"'));
const myL = await html("LEGACY", "/my-requests");
check("طلباتي: رابط «طلباتي السابقة» لصاحب الطلبات السابقة", myL.includes("legacy-requests-link") && myL.includes('href="/dashboard"'));
const dC = await html("CUST", "/dashboard");
check("/dashboard لمن لا طلبات سابقة له ← /my-requests", redirectOf(dC) === "/my-requests", redirectOf(dC));
const dL = await html("LEGACY", "/dashboard");
check("/dashboard لصاحب الطلبات السابقة: «طلباتي السابقة» مع طلبه", !redirectOf(dL) && dL.includes("طلباتي السابقة (عبر فريق المنصة)") && dL.includes("مسودة حصر سابقة"));
check("/dashboard لمقدم الخدمة بلا طلبات سابقة ← /provider", redirectOf(await html("ENG", "/dashboard")) === "/provider");

// 3) المسار السابق مغلق أمام الطلبات الجديدة — والمسودات القائمة تعمل
for (const svc of ["quantities", "design-review", "design-request", "tenders"]) {
  const h = await html("CUST", `/requests/new/${svc}`);
  check(`طلب جديد في المسار السابق (${svc}): إشعار الانتقال إلى السوق بلا نموذج`, h.includes("legacy-closed") && h.includes("انتقل طلب هذه الخدمة إلى سوق الخدمات"));
}
check("الزائر أيضاً يرى إشعار الانتقال", (await html(null, "/requests/new/quantities")).includes("legacy-closed"));
const qClosed = await html("CUST", "/requests/new/quantities");
check("الإشعار يوجّه إلى خدمة الحصر في السوق", qClosed.includes('href="/services/quantity-surveying"'));
const draftPage = await html("LEGACY", `/requests/new/quantities?id=${fx.legacyDraft}`);
check("صاحب المسودة السابقة يكملها (النموذج يعمل)", !draftPage.includes("legacy-closed") && !redirectOf(draftPage));
const sNew = await saveDraft("CUST", { service: "quantities", data: {}, step: 0 });
check("الخادم يرفض إنشاء طلب جديد في المسار السابق", sNew.ok === false && String(sNew.error).includes("لم يعد هذا المسار"), sNew);
const sAnon = await saveDraft(null, { service: "design-request", data: {}, step: 0 });
check("الزائر: رفض دون إنشاء حساب ضيف", sAnon.ok === false && !sAnon.setCookie.includes("eng_session"), sAnon);
check("لم يُنشأ طلب سابق للعميل (ما زال بلا طلبات سابقة)", redirectOf(await html("CUST", "/dashboard")) === "/my-requests");
const sOld = await saveDraft("LEGACY", { requestId: fx.legacyDraft, service: "quantities", data: {}, step: 0 });
check("حفظ المسودة السابقة القائمة ما زال يعمل", sOld.ok === true && sOld.id === fx.legacyDraft, sOld);
check("تفاصيل الطلب السابق تعمل لصاحبه", !redirectOf(await html("LEGACY", `/requests/${fx.legacyDraft}`)));
const legPage = await html(null, "/legacy/services/quantities");
check("صفحة الخدمة السابقة: تنبيه بالإغلاق ورابط السوق", legPage.includes("legacy-closed-banner") && legPage.includes('href="/services/quantity-surveying"'));
const legacyIdx = await html(null, "/legacy");
check("فهرس الأقسام السابقة: أربعة أقسام «لا تستقبل طلبات جديدة»", (legacyIdx.match(/لا يستقبل طلبات جديدة/g) || []).length >= 4 && !legacyIdx.includes("يستقبل طلبات جديدة مؤقتاً"));

// 4) صفحة الخدمة وصندوق الطلب
const svc = await html(null, SVC);
check("خدمة «حصر كميات المشروع بالكامل» موجودة في السوق", (await get(null, SVC)).status === 200 && svc.includes("حصر كميات المشروع بالكامل"));
check("صندوق الطلب: خطوات المسار داخل المنصة", svc.includes("request-steps") && svc.includes("تعتمد الاتفاق مع مقدم الخدمة داخل المنصة") && svc.includes("مساحة عمل"));
check("صندوق الطلب: لا «قيد الإطلاق» ولا مسار سابق", !svc.includes("قيد الإطلاق") && !svc.includes("/requests/new/") && !svc.includes("المسار السابق"));
check("صندوق الطلب: زر بدء الطلب في السوق", svc.includes(`href="${SVC}/request"`));
const reqForm = await get(null, `${SVC}/request`);
check("صفحة طلب الخدمة في السوق تعمل", reqForm.status === 200 && !redirectOf(await reqForm.text()));
const cat = await html(null, "/services/architectural-design");
check("صفحة القسم: لا «قيد الإطلاق» ولا مسار سابق", !cat.includes("قيد الإطلاق") && !cat.includes("/requests/new/"));

// 5) أداة الحصر الآلي ومنشئ العقود باقيتان، وزر «بمخططات كاملة» إلى خدمة السوق
const qPage = await html(null, "/quantities");
check("أداة الحصر: بطاقة «بمخططات كاملة» إلى خدمة السوق الصحيحة", qPage.includes(`href="${SVC}"`) && !qPage.includes("/requests/new/"));
check("أداة الحصر: بطاقة «بمخططات محدودة» إلى الأداة الآلية كما هي", qPage.includes('href="/quantities/estimate"'));
for (const p of ["/quantities", "/quantities/estimate", "/contracts", "/contracts/new", "/tools"]) check(`${p} تعمل`, (await get(null, p)).status === 200);
const tools = await html(null, "/tools");
check("الأدوات المجانية: الحصر الآلي ومنشئ العقود", tools.includes('href="/quantities"') && tools.includes('href="/contracts"'));

// 6) مقدم الخدمة: خطوات التفعيل
const prov = await html("ENG", "/provider");
check("لوحة مقدم الخدمة: خطوات التفعيل ظاهرة", prov.includes("activation-steps") && prov.includes("خطوات تفعيل الحساب"));
const stepsDone = [...prov.matchAll(/data-done="([01])"/g)].map((m) => m[1]).join("");
check("خطوة توثيق الرقم غير مكتملة لرقم غير موثّق، مع رابط التوثيق", stepsDone.length === 4 && stepsDone[1] === "0" && prov.includes('href="/account/verify-phone"'), stepsDone);
check("لا «قيد الإطلاق» ولا مدة مراجعة مخترعة", !prov.includes("قيد الإطلاق") && !/خلال \d+|\d+ (أيام|ساعة|ساعات)/.test(prov.replace(/<script[\s\S]*?<\/script>/g, "")));

// 7) التنقل: الدعوات ولوحة الشركة وروابط الحساب
const navInv = await html("INVITEE", "/");
check("المدعو: أيقونة الدعوات في الشريط العلوي", navInv.includes("nav-invitations") && navInv.includes('href="/invitations"'));
check("من لا دعوات له: لا أيقونة دعوات", !(await html("CUST", "/")).includes("nav-invitations"));
const navMem = await html("MEMBER", "/");
check("عضو الشركة: الزر الرئيسي إلى لوحة الشركة", /href="\/provider"[^>]*>(?:(?!<\/a>).)*لوحتي/s.test(navMem));
const accC = await html("CUST", "/account");
check("حسابي (عميل): طلباتي والدعوات والإشعارات، بلا طلبات سابقة", accC.includes("account-links") && accC.includes('href="/my-requests"') && accC.includes('href="/invitations"') && accC.includes('href="/notifications"') && !accC.includes('href="/dashboard"'));
check("حسابي (صاحب طلبات سابقة): رابط الطلبات السابقة", (await html("LEGACY", "/account")).includes('href="/dashboard"'));
const accM = await html("MEMBER", "/account");
check("حسابي (عضو شركة): لوحة الشركة", accM.includes('href="/provider"') && accM.includes("لوحة الشركة"));
check("حسابي (مدعو): عدد الدعوات بانتظار الرد", (await html("INVITEE", "/account")).includes("1 بانتظار ردك"));
check("صلاحيات بلا تغيير: عضو مدير مشروع لا يدخل فريق الشركة للتعديل", !(await html("MEMBER", "/provider/team")).includes("دعوة عضو"));

// 8) لوحة الإدارة
const adm = await html("ADMIN", "/admin");
check("لوحة الإدارة: بطاقات السوق (الطلبات، بانتظار التفعيل، المستخدمون، النزاعات، الإعدادات)", adm.includes("admin-cards") && ["طلبات السوق", "مقدمو الخدمة بانتظار التفعيل", "المستخدمون", "النزاعات والشكاوى المفتوحة", "إعدادات السوق"].every((t) => adm.includes(t)));
check("لوحة الإدارة: قسم المسار السابق مستقل", adm.includes("admin-legacy-link") && adm.includes('href="/admin/legacy-requests"'));
const leg = await html("ADMIN", "/admin/legacy-requests");
check("المسار السابق: القائمة وفلاترها كما كانت", ["بانتظار الإدارة", "بانتظار العميل", "قيد التنفيذ", "مغلقة", "الكل"].every((t) => leg.includes(t)) && leg.includes('action="/admin/legacy-requests"'));
check("المسار السابق: البحث والتصفية يعملان", (await get("ADMIN", "/admin/legacy-requests?g=all&q=test")).status === 200);
for (const p of ["/admin", "/admin/market-requests", "/admin/providers", "/admin/users", "/admin/disputes", "/admin/settings", "/admin/takeoff-rates", "/admin/legacy-requests"]) {
  const h = await html("ADMIN", p);
  check(`${p}: شريط أقسام الإدارة`, h.includes("admin-nav") && !redirectOf(h));
}
const custAdmin = await html("CUST", "/admin/legacy-requests");
check("غير الإدارة لا يصل إلى المسار السابق في الإدارة (يُعاد لصفحته)", redirectOf(custAdmin) === "/my-requests" && !custAdmin.includes("بانتظار الإدارة"));
check("مهندس فريق المنصة: «مهامي» تعمل", !redirectOf(await html("STAFF", "/engineer")));
check("مهندس فريق المنصة لا يدخل الإدارة (يُعاد إلى مهامه)", redirectOf(await html("STAFF", "/admin")) === "/engineer");

// 9) الصفحات الأساسية لكل دور
for (const [who, p] of [["CUST", "/my-requests"], ["CUST", "/notifications"], ["INVITEE", "/invitations"], ["ENG", "/provider/profile"], ["MEMBER", "/provider"], ["MEMBER", "/provider/requests"], [null, "/"], [null, "/services"], [null, "/engineers"], [null, "/companies"]]) {
  const r = await get(who, p);
  const h = await r.text();
  check(`${who ?? "زائر"} ← ${p}`, r.status === 200 && !redirectOf(h));
}

if (OUT) writeFileSync(join(OUT, "navigation-result.json"), JSON.stringify({ log }, null, 2));
const passed = log.filter((l) => l.ok).length;
console.log(`\n${passed}/${log.length} ناجح`);
process.exit(passed === log.length ? 0 : 1);
