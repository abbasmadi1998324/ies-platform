// حماية النزاعات على مستوى HTTP: لا بيانات خاصة في الاستجابة الخام ولا في البث (RSC) لغير المخوّلين، ولا تنزيل ولا إجراء.
// يُشغَّل بعد completion.e2e.mjs على مجلد نتائجه نفسه (يقرأ completion-state.json). بلا متصفح.
//   node tests/e2e/disputes-access.e2e.mjs <مجلد-النتائج>
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = resolve(process.argv[2]);
const st = JSON.parse(readFileSync(join(OUT, "completion-state.json"), "utf8"));
const WEB = process.env.E2E_WEB_DIR ?? join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BASE = "http://localhost:3000";
const S = { ...st.sessions, ANON: null };
const log = [];
const check = (name, ok, extra) => { log.push({ name, ok: !!ok }); console.log(ok ? "✓" : "✗", name, ok ? "" : JSON.stringify(extra ?? "").slice(0, 300)); };
const { reqId, wsId, disputeId, complaintId, evidenceFile } = st;

// علامات لا يجوز ظهورها لغير المخوّلين (من نصوص النزاع والشكوى وإفاداتهما وأسباب اطلاع الإدارة وأدلتهما)
const SECRET = ["تأخر تسليم المرحلة الثانية", "طلبات تعديل متتالية", "مراجعة نزاع التأخير", "ملاحظات مسيئة عن المكتب", "مراجعة شكوى سلوك", "نراجع جدول التسليم", "evidence.pdf", evidenceFile];
const leaks = (body) => SECRET.filter((m) => body.includes(m));
const headers = (who, extra = {}) => ({ ...(S[who] ? { Cookie: `eng_session=${S[who]}` } : {}), ...extra });

// قراءة البث (RSC) الحقيقي: Next يحوّل طلب RSC بلا _rsc إلى العنوان نفسه مع المعامل؛ نتبعه بالترويسات نفسها
const rscGet = async (path, hdrs) => {
  let url = BASE + path;
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { headers: { ...hdrs, RSC: "1" }, redirect: "manual" });
    const loc = r.headers.get("location");
    if (r.status >= 300 && r.status < 400 && loc && loc.includes("_rsc")) { url = new URL(loc, BASE).href; continue; }
    return { status: r.status, type: r.headers.get("content-type") ?? "", body: await r.text() };
  }
  throw new Error("RSC redirect loop: " + path);
};
const get = (who, path, extra) => fetch(BASE + path, { headers: headers(who, extra), redirect: "manual" });

// 1) الصفحات: HTML الخام والبث (RSC) — لكل من لا يحق له
const ADMIN_PAGES = ["/admin/disputes", "/admin/disputes?status=resolved", `/admin/disputes/${disputeId}`, `/admin/disputes/${complaintId}`];
const WS_PAGES = [`/my-requests/${reqId}/workspace`, `/provider/requests/${reqId}/workspace`];
const rscSeen = [];
const cases = [
  ...["ANON", "OUTSIDER", "CUST", "PM", "COB"].flatMap((who) => ADMIN_PAGES.map((p) => [who, p])),
  ...["ANON", "OUTSIDER", "ADMIN"].flatMap((who) => WS_PAGES.map((p) => [who, p])),
];
for (const [who, path] of cases) {
  const html = await (await get(who, path)).text();
  const rs = await rscGet(path, headers(who));
  const rsc = rs.body;
  rscSeen.push(rs);
  const found = [...new Set([...leaks(html), ...leaks(rsc)])];
  check(`${who} ← ${path}: لا بيانات خاصة في HTML ولا في البث`, found.length === 0 && !html.includes("data-dispute-id") && !rsc.includes("data-dispute-id"), found);
}
// البث مقروء فعلاً (ليس استجابة فارغة): كل طلبات RSC أعادت text/x-component بمحتوى
check("البث (RSC) مقروء فعلاً في كل الحالات", rscSeen.every((r) => r.type.includes("text/x-component") && r.body.length > 50), rscSeen.filter((r) => !(r.type.includes("text/x-component") && r.body.length > 50)).map((r) => [r.status, r.type, r.body.length]).slice(0, 5));
const partyRsc = await rscGet(WS_PAGES[0], headers("CUST"));
check("ضابط البث: العميل يتلقى وصف نزاعه في البث", partyRsc.body.includes("تأخر تسليم المرحلة الثانية"));
// للمقارنة: الطرفان يريان نزاعهما في مساحة العمل، والإدارة ترى الأدلة بعد تسجيل السبب (الاختبار يكشف التسريب فعلاً)
const partyHtml = await (await get("CUST", WS_PAGES[0])).text();
check("ضابط: العميل يرى وصف نزاعه في مساحة العمل", partyHtml.includes("تأخر تسليم المرحلة الثانية"));
const adminHtml = await (await get("ADMIN", `/admin/disputes/${disputeId}`)).text();
check("ضابط: الإدارة (بسبب مسجّل) ترى الوصف", adminHtml.includes("تأخر تسليم المرحلة الثانية"));

// 2) الملفات
for (const who of ["ANON", "OUTSIDER", "CUST", "PM", "COB"]) {
  const r = await get(who, `/api/admin/disputes/${disputeId}/files/${evidenceFile}`);
  check(`${who}: مسار تنزيل الإدارة مرفوض`, [401, 403, 404].includes(r.status) && !r.headers.get("location"), r.status);
}
for (const who of ["ANON", "OUTSIDER", "ADMIN"]) {
  const r = await get(who, `/api/workspace/files/${evidenceFile}`);
  check(`${who}: مسار تنزيل مساحة العمل مرفوض`, [401, 403, 404].includes(r.status) && !r.headers.get("location"), r.status);
}
const own = await get("CUST", `/api/workspace/files/${evidenceFile}`);
check("ضابط: العميل ينزّل دليله", own.status === 302);
for (const bad of [`/api/admin/disputes/not-a-uuid/files/${evidenceFile}`, `/api/admin/disputes/${disputeId}/files/not-a-uuid`, `/api/admin/disputes/00000000-0000-0000-0000-000000000000/files/${evidenceFile}`, `/api/admin/disputes/${disputeId}/files/00000000-0000-0000-0000-000000000000`]) {
  const r = await get("ADMIN", bad);
  check(`الإدارة: معرّف غير صالح أو غير موجود ← 404 (${bad.split("/").slice(-3).join("/")})`, r.status === 404 && !r.headers.get("location"), r.status);
}

// 3) الإجراءات
const man = JSON.parse(readFileSync(join(WEB, ".next", "dev", "server", "server-reference-manifest.json"), "utf8"));
const ACT = {};
for (const [id, v] of Object.entries(man.node)) if (["lib/actions/disputes-admin.ts", "lib/actions/workspace.ts"].includes(v.filename)) ACT[v.exportedName] = id;
const parse = (t) => { const l = t.split("\n").find((x) => x.startsWith("1:{")); try { return l ? JSON.parse(l.slice(2)) : { raw: t.slice(-200) }; } catch { return { raw: l }; } };
const call = async (who, name, args) => {
  const r = await fetch(BASE + "/admin/disputes", { method: "POST", headers: headers(who, { "Next-Action": ACT[name], Accept: "text/x-component", Origin: BASE, "Content-Type": "text/plain;charset=UTF-8" }), body: JSON.stringify([args]), redirect: "manual" });
  const text = await r.text();
  return { ...parse(text), text };
};
check("معرّفات إجراءات الإدارة متاحة", !!(ACT.grantDisputeAccess && ACT.adminDisputeStatement && ACT.resolveDispute));
const grantsBefore = (adminHtml.match(/data-action="grant"/g) || []).length;
for (const who of ["ANON", "OUTSIDER", "CUST", "PM", "COB"]) {
  const attempts = {
    "تسجيل سبب اطلاع": await call(who, "grantDisputeAccess", { disputeId, reason: "محاولة اطلاع من غير الإدارة على أدلة النزاع" }),
    "إفادة إدارة": await call(who, "adminDisputeStatement", { disputeId, body: "إفادة منتحلة باسم الإدارة" }),
    "قرار": await call(who, "resolveDispute", { disputeId: complaintId, resolution: "none", note: "قرار منتحل من غير الإدارة على الشكوى" }),
  };
  for (const [k, r] of Object.entries(attempts))
    // يُرفض قبل منطق العمل (لا رسالة عمل مثل «صدر قرار»)، ولا يعيد أي بيانات خاصة
    check(`${who}: ${k} مرفوض قبل الوصول إلى النزاع`, r.ok !== true && !String(r.error ?? "").includes("صدر قرار") && !String(r.error ?? "").includes("سجّل سبب") && leaks(r.text).length === 0, r.error ?? r.raw);
}
for (const who of ["ANON", "OUTSIDER", "ADMIN"]) {
  const r1 = await call(who, "addDisputeStatement", { disputeId, body: "إفادة من غير الأطراف" });
  const r2 = await call(who, "withdrawDispute", { disputeId: complaintId });
  const r3 = await call(who, "openDispute", { workspaceId: wsId, kind: "complaint", category: "other", description: "شكوى من غير أطراف الطلب يجب أن تُرفض بالكامل" });
  check(`${who}: إفادة وسحب وفتح شكوى مرفوضة`, [r1, r2, r3].every((r) => r.ok !== true && leaks(r.text).length === 0), [r1.error ?? r1.raw, r2.error ?? r2.raw, r3.error ?? r3.raw]);
}
const adminAfter = await (await get("ADMIN", `/admin/disputes/${disputeId}`)).text();
check("لم يُسجَّل أي اطلاع من المحاولات المرفوضة", (adminAfter.match(/data-action="grant"/g) || []).length === grantsBefore, { grantsBefore });
check("لا إفادة منتحلة ولا قرار منتحل", !adminAfter.includes("إفادة منتحلة") && !(await (await get("ADMIN", `/admin/disputes/${complaintId}`)).text()).includes("قرار منتحل"));

writeFileSync(join(OUT, "disputes-access-result.json"), JSON.stringify({ log }, null, 2));
console.log(`\n${log.filter((l) => l.ok).length}/${log.length} ناجح`);
process.exit(0);
