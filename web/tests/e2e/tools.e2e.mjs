// قسم الأدوات — المرحلة 1 عبر HTTP (بلا متصفح) على الخادم المعزول 3100:
// ظهور صفحة الأسعار (مخفية / معاينة للإدارة / عامة)، صلاحيات صفحات الإدارة والإجراءات، مؤشر الأسعار، سعر الصرف،
// إصدارات الإعدادات والتغيير الكبير، الباقات ومنح «مدفوع» يدوياً، والتصدير PDF/Excel حسب الباقة.
// يتطلب قاعدة نظيفة (الإصدار 0 من الإعدادات، بلا تقارير ولا سعر صرف). الطريقة المعتمدة: npm run e2e:fresh
//   يدوياً: E2E_BASE=http://localhost:3100 node tests/e2e/tools.e2e.mjs <ملف-الحسابات.json>
import { readFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const fx = JSON.parse(readFileSync(resolve(process.argv[2]), "utf8"));
const WEB = process.env.E2E_WEB_DIR ?? join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BASE = process.env.E2E_BASE ?? "http://localhost:3100";
if (/:3000/.test(BASE)) throw new Error("مرفوض: هذا خادم التطوير الأصلي. شغّل الاختبار على خادم معزول (npm run e2e:fresh).");
const A = fx.accounts;
const log = [];
const check = (name, ok, extra) => { log.push({ name, ok: !!ok }); console.log(ok ? "✓" : "✗", name, ok ? "" : JSON.stringify(extra ?? "").slice(0, 300)); };
const cookie = (who) => (who && A[who] ? { Cookie: `eng_session=${A[who].session}` } : {});
const get = (who, path) => fetch(BASE + path, { headers: cookie(who), redirect: "manual" });
// React يفصل النصوص المتجاورة بتعليق فارغ؛ يُزال قبل المطابقة
const html = async (who, path) => (await (await get(who, path)).text()).replaceAll("<!-- -->", "");
const is404 = (h) => h.includes("NEXT_HTTP_ERROR_FALLBACK;404");
const redirectOf = (h) => (h.match(/NEXT_REDIRECT;(?:replace|push);([^;"\\]+);/) || [])[1] ?? null;
const today = new Date().toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

/* ── قبل أي إعداد: الصفحة مخفية ── */
const anonPrices = await html(null, "/tools/prices");
check("الزائر: صفحة الأسعار غير موجودة (404) قبل الإظهار", is404(anonPrices));
check("المهندس: صفحة الأسعار غير موجودة قبل الإظهار", is404(await html("ENG", "/tools/prices")));
check("الزائر: تصدير Excel غير موجود (404)", (await get(null, "/api/tools/prices/xlsx")).status === 404);
check("صفحة /tools لا تحتوي رابط مؤشر الأسعار (مخفي من القوائم)", !(await html(null, "/tools")).includes("/tools/prices"));
for (const p of ["/admin/tools-settings", "/admin/prices", "/admin/tools-access"]) {
  check(`المهندس: ${p} يُحوَّل (ليست له)`, redirectOf(await html("ENG", p)) !== null);
}

/* ── صفحات الإدارة ── */
const hSet = await html("ADMIN", "/admin/tools-settings");
check("الإدارة: إعدادات الأدوات تعمل والجداول موجودة", hSet.includes("المعاملات — الإصدار الحالي") && !hSet.includes("جداول الأدوات غير موجودة بعد"));
check("الإدارة: الإعدادات تبدأ من الإصدار 0 (الافتراضي)", hSet.includes("الافتراضي من ملف المواصفة"));
check("الإدارة: روابط الأقسام الثلاثة في قائمة الإدارة", ["/admin/tools-settings", "/admin/prices", "/admin/tools-access"].every((h) => hSet.includes(`href="${h}"`)));
const hPr = await html("ADMIN", "/admin/prices?gov=basra");
check("الإدارة: مؤشر الأسعار يعمل، وكل المواد «قيد التحديث» بلا تقارير", hPr.includes('data-testid="price-table"') && (hPr.match(/أسعار هذه المادة قيد التحديث/g) || []).length >= 17);
check("الإدارة: لا يوجد سعر صرف بعد", hPr.includes("لا يوجد — التقارير بالدولار لا تدخل الحساب"));
await html("ADMIN", "/admin/tools-access");
const prev = await html("ADMIN", "/tools/prices");
check("الإدارة: معاينة الصفحة العامة مع تنبيه «معاينة للإدارة»", !is404(prev) && prev.includes("معاينة للإدارة"));
check("الإدارة: شارة الدقة ظاهرة (تقدير سوقي)", prev.includes('data-testid="accuracy-badge"') && prev.includes("تقدير سوقي ±10%"));
check("الإدارة (مدفوع): زرا التصدير ظاهران", prev.includes("/api/tools/prices/pdf") && prev.includes("/api/tools/prices/xlsx"));

/* ── الإجراءات ── */
const man = JSON.parse(readFileSync(join(WEB, ".next", "dev", "server", "server-reference-manifest.json"), "utf8"));
const ACT = {};
for (const [id, v] of Object.entries(man.node)) if ((v.filename || "").replaceAll("\\", "/").endsWith("lib/actions/tools.ts")) ACT[v.exportedName] = id;
check("معرّفات إجراءات الأدوات متاحة", ["saveToolConfig", "addPriceReport", "rejectPriceReport", "addFxRate", "grantPaidAccess", "revokePaidAccess", "setPricesPublic", "setToolTiers"].every((k) => ACT[k]), Object.keys(ACT));
const parse = (t) => { const l = t.split("\n").find((x) => x.startsWith("1:{")); try { return l ? JSON.parse(l.slice(2)) : { raw: t.slice(-200) }; } catch { return { raw: l?.slice(0, 200) }; } };
const call = (who, name, args, path = "/admin/prices") =>
  fetch(BASE + path, { method: "POST", headers: { "Next-Action": ACT[name], Accept: "text/x-component", Origin: BASE, ...cookie(who), "Content-Type": "text/plain;charset=UTF-8" }, body: JSON.stringify([args]), redirect: "manual" })
    .then(async (r) => ({ status: r.status, ...(r.status >= 300 && r.status < 400 ? { redirected: true } : parse(await r.text())) }));
const denied = (r) => r.ok !== true;

const price = { material: "cement_ton", governorate: "basra", amount: 150000, currency: "IQD", reportedOn: today, source: "platform" };
check("المهندس: إضافة سعر مرفوضة", denied(await call("ENG", "addPriceReport", price)));
check("الزائر: إضافة سعر مرفوضة", denied(await call(null, "addPriceReport", price)));
check("المهندس: منح نفسه «مدفوع» مرفوض", denied(await call("ENG", "grantPaidAccess", { phone: A.ENG.phone, note: "محاولة ذاتية" })));
check("المهندس: إظهار صفحة الأسعار مرفوض", denied(await call("ENG", "setPricesPublic", { open: true })));

check("الإدارة: سعر مورد بلا اسم مرفوض", (await call("ADMIN", "addPriceReport", { ...price, source: "supplier" })).error?.includes("اسم المورد"));
check("الإدارة: سعر بتاريخ مستقبلي مرفوض", (await call("ADMIN", "addPriceReport", { ...price, reportedOn: "2099-01-01" })).error?.includes("المستقبل"));
check("الإدارة: سعر سالب مرفوض", denied(await call("ADMIN", "addPriceReport", { ...price, amount: -5 })));
check("الإدارة: مادة غير معروفة مرفوضة", denied(await call("ADMIN", "addPriceReport", { ...price, material: "gold" })));
const adds = [
  await call("ADMIN", "addPriceReport", { ...price, amount: 150000, source: "supplier", sourceName: "مورد البصرة للاختبار", reportedOn: daysAgo(3) }),
  await call("ADMIN", "addPriceReport", { ...price, amount: 152000, reportedOn: daysAgo(2) }),
  await call("ADMIN", "addPriceReport", { ...price, amount: 148000, reportedOn: daysAgo(1) }),
  await call("ADMIN", "addPriceReport", { ...price, amount: 900000, reportedOn: daysAgo(1) }),
  await call("ADMIN", "addPriceReport", { ...price, amount: 100, currency: "USD", reportedOn: today }),
];
check("الإدارة: 5 تقارير أُضيفت", adds.every((r) => r.ok === true), adds);
let hB = await html("ADMIN", "/admin/prices?gov=basra");
const cementRow = (h) => (h.match(/data-material="cement_ton"[\s\S]*?<\/tr>/) || [""])[0];
check("الملخص: السمنت في البصرة «موثّق» بالوسيط 150,000 بعد استبعاد الشاذ (الدولار بلا صرف مستبعد)", cementRow(hB).includes("150,000") && cementRow(hB).includes("موثّق"), cementRow(hB).replace(/<[^>]+>/g, " ").slice(0, 200));
check("الملخص: تنبيه تقرير الدولار بلا سعر صرف", cementRow(hB).includes("بالدولار بلا سعر صرف"));
check("بغداد بلا تقارير: السمنت «قيد التحديث» (لا رجوع لمحافظة أخرى)", cementRow(await html("ADMIN", "/admin/prices?gov=baghdad")).includes("أسعار هذه المادة قيد التحديث"));

check("الإدارة: سعر صرف بلا مصدر مرفوض", denied(await call("ADMIN", "addFxRate", { rate: 1500, effectiveOn: today, source: "" })));
check("الإدارة: إضافة سعر الصرف", (await call("ADMIN", "addFxRate", { rate: 1500, effectiveOn: today, source: "اختبار e2e" })).ok === true);
hB = await html("ADMIN", "/admin/prices?gov=basra");
check("بعد سعر الصرف: تقرير الدولار (150,000) يدخل الحساب", hB.includes("1,500 دينار") && !cementRow(hB).includes("بالدولار بلا سعر صرف") && cementRow(hB).includes("150,000"));

// أعلى تقرير سعر (900,000) هو الشاذ: نستبعده يدوياً ونتحقق أن الوسيط لم يتغير وأن الاستبعاد ظاهر بسببه
const rep = [...hB.matchAll(/data-report="([0-9a-f-]{36})" data-status="active"[\s\S]*?<\/li>/g)].map((m) => ({ id: m[1], text: m[0] }));
const outlier = rep.find((r) => r.text.includes("900,000"));
check("قائمة التقارير تعرض الخمسة", rep.length === 5, rep.length);
check("الإدارة: استبعاد بلا سبب مرفوض", (await call("ADMIN", "rejectPriceReport", { id: outlier?.id, reason: "" })).error?.includes("سبب"));
check("المهندس: استبعاد تقرير مرفوض", denied(await call("ENG", "rejectPriceReport", { id: outlier?.id, reason: "محاولة غير مسموحة" })));
check("الإدارة: استبعاد التقرير الشاذ بسبب", (await call("ADMIN", "rejectPriceReport", { id: outlier?.id, reason: "اختبار e2e: سعر خاطئ" })).ok === true);
check("استبعاد ثانٍ للتقرير نفسه مرفوض", denied(await call("ADMIN", "rejectPriceReport", { id: outlier?.id, reason: "اختبار e2e: ثانية" })));
hB = await html("ADMIN", "/admin/prices?gov=basra");
check("التقرير المستبعد باقٍ في القائمة مع سببه (لا حذف)", hB.includes(`data-report="${outlier?.id}" data-status="rejected"`) && hB.includes("مستبعد: اختبار e2e: سعر خاطئ"));
check("الوسيط بعد الاستبعاد ما زال 150,000", cementRow(hB).includes("150,000"));

/* ── الإعدادات: إصدار جديد، والتغيير الكبير، والتعارض ── */
check("الإعدادات: بلا سبب مرفوض", denied(await call("ADMIN", "saveToolConfig", { baseVersion: 0, changes: { "coefficients.waste_concrete": 0.04 }, note: "" }, "/admin/tools-settings")));
check("الإعدادات: سعر مادة غير قابل للتعديل", (await call("ADMIN", "saveToolConfig", { baseVersion: 0, changes: { "prices.cement_ton.value": 1 }, note: "اختبار e2e" }, "/admin/tools-settings")).error?.includes("غير قابلة للتعديل"));
const v1 = await call("ADMIN", "saveToolConfig", { baseVersion: 0, changes: { "coefficients.waste_concrete": 0.04 }, note: "اختبار e2e: هدر الخرسانة" }, "/admin/tools-settings");
check("الإعدادات: تعديل صغير يُنشئ الإصدار 1", v1.ok === true && v1.version === 1, v1);
const big = await call("ADMIN", "saveToolConfig", { baseVersion: 1, changes: { "coefficients.waste_concrete": 0.5 }, note: "اختبار e2e: تغيير كبير" }, "/admin/tools-settings");
check("الإعدادات: التغيير الكبير يُطلب تأكيده ولا يُحفظ", big.ok === true && big.version === 1 && big.large?.includes("coefficients.waste_concrete"), big);
check("الإعدادات: إصدار قديم (تعارض جلستين) مرفوض", (await call("ADMIN", "saveToolConfig", { baseVersion: 0, changes: { "coefficients.waste_concrete": 0.03 }, note: "اختبار e2e" }, "/admin/tools-settings")).error?.includes("جلسة أخرى"));
const fb = await call("ADMIN", "saveToolConfig", { baseVersion: 1, changes: { "price_index.allow_governorate_fallback": true }, note: "اختبار e2e: تفعيل الرجوع لبغداد" }, "/admin/tools-settings");
check("الإعدادات: تفعيل الرجوع لمحافظة أخرى = الإصدار 2", fb.ok === true && fb.version === 2, fb);
const hS2 = await html("ADMIN", "/admin/tools-settings");
check("سجل الإصدارات يعرض الإصدارين بسببيهما", hS2.includes("اختبار e2e: هدر الخرسانة") && hS2.includes("اختبار e2e: تفعيل الرجوع لبغداد"));

/* ── الإظهار للعموم والباقات والمنح ── */
check("الإدارة: إظهار صفحة الأسعار", (await call("ADMIN", "setPricesPublic", { open: true }, "/admin/tools-settings")).ok === true);
const anon2 = await html(null, "/tools/prices?gov=basra");
check("الزائر: الصفحة ظاهرة بعد الإظهار، بلا تنبيه معاينة", !is404(anon2) && !anon2.includes("معاينة للإدارة") && cementRow(anon2).includes("150,000"));
check("الزائر: لا أزرار تصدير (باقة مجانية)", !anon2.includes("/api/tools/prices/xlsx"));
const eng1 = await html("ENG", "/tools/prices");
check("المهندس (مسجّل): لا أزرار تصدير", !eng1.includes("/api/tools/prices/xlsx"));
check("المهندس: التصدير من الرابط مباشرة ممنوع (403)", (await get("ENG", "/api/tools/prices/xlsx")).status === 403);

check("منح «مدفوع» بلا سبب مرفوض", denied(await call("ADMIN", "grantPaidAccess", { phone: A.ENG.phone, note: "" }, "/admin/tools-access")));
check("منح «مدفوع» لرقم غير موجود مرفوض", (await call("ADMIN", "grantPaidAccess", { phone: "07999999990", note: "اختبار e2e" }, "/admin/tools-access")).error?.includes("لا يوجد حساب"));
check("منح «مدفوع» بتاريخ انتهاء ماضٍ مرفوض", denied(await call("ADMIN", "grantPaidAccess", { phone: A.ENG.phone, note: "اختبار e2e", expiresOn: "2020-01-01" }, "/admin/tools-access")));
const exp = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
check("منح المهندس «مدفوع» لأسبوع", (await call("ADMIN", "grantPaidAccess", { phone: A.ENG.phone, note: "اختبار e2e: تجربة الأدوات المدفوعة", expiresOn: exp }, "/admin/tools-access")).ok === true);
check("منحة ثانية والأولى سارية مرفوضة", (await call("ADMIN", "grantPaidAccess", { phone: A.ENG.phone, note: "اختبار e2e" }, "/admin/tools-access")).error?.includes("منحة سارية"));
const eng2 = await html("ENG", "/tools/prices");
check("المهندس بعد المنح: زرا التصدير ظاهران", eng2.includes("/api/tools/prices/xlsx") && eng2.includes("/api/tools/prices/pdf"));
const xr = await get("ENG", "/api/tools/prices/xlsx");
const xb = Buffer.from(await xr.arrayBuffer());
check("المهندس بعد المنح: تنزيل Excel (ملف xlsx صالح)", xr.status === 200 && xr.headers.get("content-type")?.includes("spreadsheetml") && xb.subarray(0, 2).toString() === "PK", xr.status);
const pr = await get("ENG", "/api/tools/prices/pdf?gov=basra");
const pb = Buffer.from(await pr.arrayBuffer());
check("المهندس بعد المنح: نشرة PDF (أو صفحة طباعة بلا متصفح)", pr.status === 200 && (pb.subarray(0, 4).toString() === "%PDF" || pb.toString().includes("نشرة أسعار مواد البناء")), pr.headers.get("content-type"));

const ga = await html("ADMIN", "/admin/tools-access");
const gid = (ga.match(/data-grant="([0-9a-f-]{36})"/) || [])[1];
check("المهندس: إلغاء المنحة مرفوض", denied(await call("ENG", "revokePaidAccess", { id: gid, note: "محاولة غير مسموحة" }, "/admin/tools-access")));
check("الإلغاء بلا سبب مرفوض", denied(await call("ADMIN", "revokePaidAccess", { id: gid, note: "" }, "/admin/tools-access")));
const revoked = (await call("ADMIN", "revokePaidAccess", { id: gid, note: "اختبار e2e: انتهت التجربة" }, "/admin/tools-access")).ok ? gid : null;
check("إلغاء المنحة بسبب", !!revoked);
check("بعد الإلغاء: التصدير ممنوع (403)", (await get("ENG", "/api/tools/prices/xlsx")).status === 403);
check("بعد الإلغاء: إلغاء ثانٍ مرفوض", denied(await call("ADMIN", "revokePaidAccess", { id: revoked, note: "اختبار e2e: ثانية" }, "/admin/tools-access")));

check("الباقات: جعل التصدير «للمسجّلين»", (await call("ADMIN", "setToolTiers", { tiers: { "prices.export": "registered" } }, "/admin/tools-settings")).ok === true);
check("المهندس (مسجّل) يرى التصدير بعد تغيير الباقة", (await html("ENG", "/tools/prices")).includes("/api/tools/prices/xlsx"));
check("إعادة الباقة «مدفوع»", (await call("ADMIN", "setToolTiers", { tiers: { "prices.export": "paid" } }, "/admin/tools-settings")).ok === true);
check("المهندس لا يرى التصدير بعد الإعادة", !(await html("ENG", "/tools/prices")).includes("/api/tools/prices/xlsx"));

/* ── الرجوع لمحافظة أخرى (مفعّل في الإصدار 2) ── */
// بغداد بلا تقارير والأساس بغداد، فيبقى «قيد التحديث»؛ نضيف تقارير لبغداد ونتحقق أن البصرة لم تتأثر (لها سعرها)
check("البصرة تحتفظ بسعرها الخاص مع تفعيل الرجوع", cementRow(await html("ADMIN", "/admin/prices?gov=basra")).includes("150,000"));

/* ── الإخفاء من جديد ── */
check("الإدارة: إخفاء صفحة الأسعار", (await call("ADMIN", "setPricesPublic", { open: false }, "/admin/tools-settings")).ok === true);
check("الزائر: الصفحة غير موجودة بعد الإخفاء", is404(await html(null, "/tools/prices")));

console.log(`\n${log.filter((l) => l.ok).length}/${log.length} ناجح`);
