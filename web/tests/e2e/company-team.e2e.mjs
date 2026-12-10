// فريق الشركة ودعواتها عبر HTTP (بلا متصفح): استدعاء الإجراءات مباشرة بكل الأدوار، والتحقق من النتيجة في صفحة الفريق.
// يتطلب خادم تطوير على قاعدة معزولة جهّزها support/seed-team-fixtures.mts (والخادم متوقف أثناء التجهيز):
//   node tests/e2e/company-team.e2e.mjs <ملف-الحسابات.json> [مجلد-النتائج]
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const fx = JSON.parse(readFileSync(resolve(process.argv[2]), "utf8"));
const OUT = process.argv[3] ? resolve(process.argv[3]) : null;
const WEB = process.env.E2E_WEB_DIR ?? join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BASE = "http://localhost:3000";
const A = fx.accounts;
const log = [];
const check = (name, ok, extra) => { log.push({ name, ok: !!ok }); console.log(ok ? "✓" : "✗", name, ok ? "" : JSON.stringify(extra ?? "").slice(0, 300)); };

const cookie = (who) => (who && A[who] ? { Cookie: `eng_session=${A[who].session}` } : {});
const get = (who, path) => fetch(BASE + path, { headers: cookie(who), redirect: "manual" });
const html = async (who, path) => (await get(who, path)).text();

// معرّفات الإجراءات من بيان خادم التطوير
await html("OWN_A", "/provider/team");
await html("MGR", "/invitations");
const man = JSON.parse(readFileSync(join(WEB, ".next", "dev", "server", "server-reference-manifest.json"), "utf8"));
const ACT = {};
for (const [id, v] of Object.entries(man.node)) if (v.filename === "lib/actions/provider.ts") ACT[v.exportedName] = id;
check("معرّفات إجراءات الفريق متاحة", ["addMember", "cancelInvitation", "respondInvitation", "changeMemberRole", "updateMember"].every((k) => ACT[k]), Object.keys(ACT));

// في وضع التطوير يسبق النتيجةَ سطرُ تصحيح (1:D...)؛ النتيجة في السطر 1:{...}
const parse = (t) => { const l = t.split("\n").find((x) => x.startsWith("1:{")); try { return l ? JSON.parse(l.slice(2)) : { raw: t.slice(-200) }; } catch { return { raw: l?.slice(0, 200) }; } };
const post = async (who, path, name, body, extra = {}) => {
  const r = await fetch(BASE + path, { method: "POST", headers: { ...cookie(who), "Next-Action": ACT[name], Accept: "text/x-component", Origin: BASE, ...extra }, body, redirect: "manual" });
  return { status: r.status, ...parse(await r.text()) };
};
/** إجراء بمعامل كائن (respondInvitation) */
const call = (who, name, args) => post(who, "/invitations", name, JSON.stringify([args]), { "Content-Type": "text/plain;charset=UTF-8" });
/** نموذج useActionState (addMember(prev, fd)) */
const form2 = (who, name, fields) => { const fd = new FormData(); for (const [k, v] of Object.entries(fields)) fd.append("_1_" + k, v); fd.append("0", JSON.stringify([{}, "$K1"])); return post(who, "/provider/team", name, fd); };
/** نموذج بمعامل FormData واحد (cancelInvitation/changeMemberRole/updateMember) */
const form1 = (who, name, fields) => { const fd = new FormData(); for (const [k, v] of Object.entries(fields)) fd.append("_1_" + k, v); fd.append("0", JSON.stringify(["$K1"])); return post(who, "/provider/team", name, fd); };
const invite = (who, key, role, extra = {}) => form2(who, "addMember", { phone: typeof key === "string" && A[key] ? A[key].phone : key, role, ...extra });

/** حالة الفريق من صفحة الفريق كما يراها المالك: userId → {role, active} */
const team = async () => {
  const h = await html("OWN_A", "/provider/team");
  const m = {};
  for (const x of h.matchAll(/data-member="([0-9a-f-]{36})" data-role="([a-z_]+)" data-active="([01])"/g)) m[x[1]] = { role: x[2], active: x[3] === "1" };
  return m;
};
const roleOf = async (key) => (await team())[A[key].id]?.role ?? null;
const activeOf = async (key) => (await team())[A[key].id]?.active ?? null;
const myInvitationIds = async (who) => [...(await html(who, "/invitations")).matchAll(/data-invitation-id="([0-9a-f-]{36})"/g)].map((x) => x[1]);
const pendingRows = async () => ((await html("OWN_A", "/provider/team")).match(/name="invitationId"/g) || []).length;
const errOf = (r, s) => JSON.stringify(r).includes(s);
// الصفحة المحمية تُعيد التوجيه داخل البث (200 مع NEXT_REDIRECT) لا برمز 3xx: نتحقق أنها لم تعرض الفريق
const noTeamAccess = async (who) => { const h = await html(who, "/provider/team"); return h.includes("NEXT_REDIRECT") && !h.includes("data-member="); };

const t0 = await team();
check("قبل البدء: الشركة أ فيها المالك فقط", Object.keys(t0).length === 1 && t0[A.OWN_A.id]?.role === "owner", t0);

// 1) الدعوة لا تضيف العضو قبل قبوله
const r1 = await invite("OWN_A", "MGR", "manager", { publicTitle: "مدير الشركة" });
check("المالك يدعو مديراً: أُرسلت الدعوة", r1.saved === true, r1);
check("قبل القبول: المدعو ليس في الفريق", (await roleOf("MGR")) === null);
check("قبل القبول: المدعو لا يدخل لوحة الشركة", await noTeamAccess("MGR"));
const dup = await invite("OWN_A", "MGR", "engineer");
check("دعوة ثانية للشخص نفسه أثناء التعليق مرفوضة", errOf(dup, "توجد دعوة قائمة"), dup);
const notif = await html("MGR", "/notifications");
check("المدعو أُشعر بالدعوة", notif.includes("دعوة للانضمام إلى فريق"));
const [mgrInv] = await myInvitationIds("MGR");
check("المدعو يرى دعوته", !!mgrInv);
const pendingBefore = await pendingRows();
check("الدعوة ظاهرة للمالك كمعلّقة (بلا اسم المدعو قبل قبوله)", (await html("OWN_A", "/provider/team")).includes(`value="${mgrInv}"`) && !(await html("OWN_A", "/provider/team")).includes(A.MGR.name));
check("غريب لا يرى دعوة غيره", (await myInvitationIds("OUTSIDER")).length === 0);
const steal = await call("OUTSIDER", "respondInvitation", { invitationId: mgrInv, accept: true });
check("غريب لا يقبل دعوة غيره", steal.ok === false && errOf(steal, "الدعوة غير موجودة"), steal);
check("…ولم يُضف إلى الفريق", (await roleOf("OUTSIDER")) === null);
for (const bad of ["not-a-uuid", "", "' or 1=1 --", "00000000-0000-0000-0000-000000000000", mgrInv.toUpperCase().replace(/-/g, "")]) {
  const r = await call("MGR", "respondInvitation", { invitationId: bad, accept: true });
  check(`معرّف دعوة غير صالح أو غير موجود مرفوض (${JSON.stringify(bad).slice(0, 20)})`, r.ok === false && errOf(r, "الدعوة غير موجودة"), r);
}
const anonAcc = await call(null, "respondInvitation", { invitationId: mgrInv, accept: true });
check("زائر بلا جلسة لا يقبل", anonAcc.ok !== true, anonAcc);

// 2) قبول صحيح
const acc = await call("MGR", "respondInvitation", { invitationId: mgrInv, accept: true });
check("قبول دعوة صحيحة: انضم بالدور المدعو إليه", acc.ok === true && acc.joined === true && (await roleOf("MGR")) === "manager", acc);
const again = await call("MGR", "respondInvitation", { invitationId: mgrInv, accept: true });
check("قبول الدعوة نفسها مرة ثانية مرفوض", again.ok === false && errOf(again, "سبق الرد"), again);
check("بعد القبول: خرجت الدعوة من قائمة المعلّقة", (await pendingRows()) === pendingBefore - 1 && !(await html("OWN_A", "/provider/team")).includes(`value="${mgrInv}"`));
check("المالك أُشعر بالقبول",(await html("OWN_A", "/notifications")).includes("قُبلت دعوة الانضمام"));
check("المدير المنضم يدخل صفحة الفريق", !(await noTeamAccess("MGR")) && (await html("MGR", "/provider/team")).includes("data-member="));

// تجهيز: مدير ثانٍ ومدير مشروع
await invite("OWN_A", "MGR2", "manager");
await call("MGR2", "respondInvitation", { invitationId: (await myInvitationIds("MGR2"))[0], accept: true });
const pmInv = await invite("MGR", "PM", "project_manager");
check("المدير يدعو مدير مشروع", pmInv.saved === true, pmInv);
await call("PM", "respondInvitation", { invitationId: (await myInvitationIds("PM"))[0], accept: true });
const tA = await team();
check("الفريق: مالك + مديران + مدير مشروع", tA[A.MGR2.id]?.role === "manager" && tA[A.PM.id]?.role === "project_manager" && Object.keys(tA).length === 4, tA);

// 3) المدير يحاول المساس بالمالك وبمدير آخر — بكل المسارات
const reOwner = await invite("MGR", "OWN_A", "engineer");
check("المدير يعيد «إضافة» المالك بدور أدنى: مرفوض", errOf(reOwner, "عضو في الفريق بالفعل") && (await roleOf("OWN_A")) === "owner", reOwner);
const reOwnerMgr = await invite("MGR", "OWN_A", "manager");
check("المدير يعيد إضافة المالك كمدير: مرفوض", reOwnerMgr.saved !== true && (await roleOf("OWN_A")) === "owner", reOwnerMgr);
await form1("MGR", "changeMemberRole", { userId: A.OWN_A.id, role: "engineer" });
check("المدير يغيّر دور المالك عبر «تغيير الدور»: لا أثر", (await roleOf("OWN_A")) === "owner");
await form1("MGR", "updateMember", { userId: A.OWN_A.id, op: "deactivate" });
check("المدير يعطّل المالك: لا أثر", (await activeOf("OWN_A")) === true);
const reMgr2 = await invite("MGR", "MGR2", "engineer");
check("المدير يعيد إضافة مدير آخر بدور أدنى: مرفوض", errOf(reMgr2, "عضو في الفريق بالفعل") && (await roleOf("MGR2")) === "manager", reMgr2);
await form1("MGR", "changeMemberRole", { userId: A.MGR2.id, role: "engineer" });
check("المدير يغيّر دور مدير آخر: لا أثر", (await roleOf("MGR2")) === "manager");
await form1("MGR", "updateMember", { userId: A.MGR2.id, op: "deactivate" });
check("المدير يعطّل مديراً آخر: لا أثر", (await activeOf("MGR2")) === true);
await form1("MGR", "changeMemberRole", { userId: A.PM.id, role: "manager" });
check("المدير لا يرقّي أحداً إلى مدير", (await roleOf("PM")) === "project_manager");
await form1("MGR", "changeMemberRole", { userId: A.MGR.id, role: "engineer" });
check("المدير لا يغيّر دوره بنفسه", (await roleOf("MGR")) === "manager");
const mgrInvMgr = await invite("MGR", "NEWBIE", "manager");
check("المدير لا يدعو مديراً", errOf(mgrInvMgr, "مالك الحساب فقط"), mgrInvMgr);
await form1("MGR", "changeMemberRole", { userId: A.PM.id, role: "requests_officer" });
check("المدير يغيّر دور مدير المشروع عبر الإجراء المخصص (مسموح)", (await roleOf("PM")) === "requests_officer");
await form1("MGR", "changeMemberRole", { userId: A.PM.id, role: "owner" });
check("لا ترقية إلى مالك عبر الإجراء", (await roleOf("PM")) === "requests_officer");

// 4) المالك لا يفقد ملكيته بالخطأ
await form1("OWN_A", "changeMemberRole", { userId: A.OWN_A.id, role: "manager" });
check("المالك يخفض دوره بنفسه: لا أثر", (await roleOf("OWN_A")) === "owner");
const self = await invite("OWN_A", "OWN_A", "manager");
check("المالك يدعو نفسه بدور آخر: مرفوض", errOf(self, "لا يمكنك دعوة نفسك") && (await roleOf("OWN_A")) === "owner", self);
await form1("OWN_A", "updateMember", { userId: A.OWN_A.id, op: "deactivate" });
check("المالك يعطّل نفسه: لا أثر", (await activeOf("OWN_A")) === true);
await form1("OWN_A", "changeMemberRole", { userId: A.MGR2.id, role: "project_manager" });
check("المالك يغيّر دور مدير (مسموح للمالك)", (await roleOf("MGR2")) === "project_manager");
await form1("OWN_A", "changeMemberRole", { userId: A.MGR2.id, role: "manager" });
check("المالك يعيده مديراً", (await roleOf("MGR2")) === "manager");

// 5) إعادة إضافة عضو موجود لا تغيّر دوره
const reAdd = await invite("OWN_A", "PM", "accountant");
check("إعادة إضافة عضو موجود: مرفوضة ودوره كما هو", errOf(reAdd, "عضو في الفريق بالفعل") && (await roleOf("PM")) === "requests_officer", reAdd);

// 6) أدوار بلا صلاحية إدارة
const pmAdd = await invite("PM", "NEWBIE", "engineer");
check("مسؤول الطلبات لا يدعو أحداً", errOf(pmAdd, "لمالك الحساب أو مدير الشركة فقط"), pmAdd);
await form1("PM", "changeMemberRole", { userId: A.MGR.id, role: "engineer" });
check("مسؤول الطلبات لا يغيّر الأدوار", (await roleOf("MGR")) === "manager");
const outAdd = await invite("OUTSIDER", "NEWBIE", "engineer");
check("غريب لا يدعو", errOf(outAdd, "لمالك الحساب أو مدير الشركة فقط"), outAdd);
const anonAdd = await invite(null, "NEWBIE", "engineer");
check("زائر لا يدعو", anonAdd.saved !== true, anonAdd);
const engAdd = await invite("OWN_A", "ENG", "engineer");
check("لا دعوة لمهندس مستقل بملف خاص (السياسة الحالية)", errOf(engAdd, "مهندس مستقل"), engAdd);
const bAdd = await invite("OWN_A", "BMEM", "engineer");
check("لا دعوة لعضو شركة أخرى (السياسة الحالية)", errOf(bAdd, "عضو في شركة أخرى"), bAdd);

// 7) الرفض
await invite("OWN_A", "NEWBIE", "engineer");
const [nInv] = await myInvitationIds("NEWBIE");
const dec = await call("NEWBIE", "respondInvitation", { invitationId: nInv, accept: false });
check("رفض الدعوة: لا عضوية", dec.ok === true && dec.joined === false && (await roleOf("NEWBIE")) === null, dec);
const accAfter = await call("NEWBIE", "respondInvitation", { invitationId: nInv, accept: true });
check("قبول بعد الرفض مرفوض", accAfter.ok === false && errOf(accAfter, "سبق الرد") && (await roleOf("NEWBIE")) === null, accAfter);
check("الرفض ظاهر للمدعو", (await html("NEWBIE", "/invitations")).includes("مرفوضة"));
check("المالك أُشعر بالرفض", (await html("OWN_A", "/notifications")).includes("رُفضت دعوة الانضمام"));

// 8) الدعوة المنتهية
check("الدعوة المنتهية تظهر «منتهية» بلا أزرار", (await html("LATE", "/invitations")).includes("منتهية"));
const lateAcc = await call("LATE", "respondInvitation", { invitationId: fx.lateInvitation, accept: true });
check("قبول دعوة منتهية مرفوض", lateAcc.ok === false && errOf(lateAcc, "انتهت صلاحية") && (await roleOf("LATE")) === null, lateAcc);
const reInvLate = await invite("OWN_A", "LATE", "engineer");
check("بعد الانتهاء: يمكن إرسال دعوة جديدة", reInvLate.saved === true, reInvLate);

// 9) الإلغاء
const lateIds = await myInvitationIds("LATE");
const newLate = lateIds.find((x) => x !== fx.lateInvitation);
await form1("MGR", "cancelInvitation", { invitationId: newLate });
const cAcc = await call("LATE", "respondInvitation", { invitationId: newLate, accept: true });
check("قبول دعوة ألغتها الشركة مرفوض", cAcc.ok === false && errOf(cAcc, "ألغت الشركة") && (await roleOf("LATE")) === null, cAcc);
await form1("OUTSIDER", "cancelInvitation", { invitationId: fx.bmemInvitation });
await form1("MGR", "cancelInvitation", { invitationId: "' or 1=1 --" });
await invite("OWN_A", "NEWBIE", "manager");
const nMgrInv = (await myInvitationIds("NEWBIE")).find((x) => x !== nInv);
await form1("MGR", "cancelInvitation", { invitationId: nMgrInv });
const nAcc = await call("NEWBIE", "respondInvitation", { invitationId: nMgrInv, accept: true });
check("المدير لا يلغي دعوة مدير (للمالك فقط) — بقيت صالحة وقُبلت", nAcc.ok === true && (await roleOf("NEWBIE")) === "manager", nAcc);

// 10) شخص مرتبط بشركة أخرى
const bAcc = await call("BMEM", "respondInvitation", { invitationId: fx.bmemInvitation, accept: true });
check("قبول دعوة من مستخدم عضو في شركة أخرى مرفوض", bAcc.ok === false && errOf(bAcc, "عضو في شركة أخرى") && (await roleOf("BMEM")) === null, bAcc);
check("…والغريب لم يستطع إلغاء تلك الدعوة (بقيت معلّقة لصاحبها)", (await html("BMEM", "/invitations")).includes("قبول الدعوة"));

// 11) التعطيل والتفعيل (الوظيفة الحالية) ما زالا يعملان
await form1("OWN_A", "updateMember", { userId: A.PM.id, op: "deactivate" });
check("تعطيل عضو يعمل", (await activeOf("PM")) === false);
check("العضو المعطّل لا يدخل لوحة الشركة", await noTeamAccess("PM"));
await form1("OWN_A", "updateMember", { userId: A.PM.id, op: "activate" });
check("إعادة تفعيله تعمل بدوره نفسه", (await activeOf("PM")) === true && (await roleOf("PM")) === "requests_officer");
const fin = await team();
check("في النهاية: مالك واحد هو صاحب الشركة", Object.values(fin).filter((m) => m.role === "owner").length === 1 && fin[A.OWN_A.id]?.role === "owner" && fin[A.OWN_A.id]?.active, fin);

// 12) صفحات الشركة تعمل للأدوار
for (const [who, path] of [["OWN_A", "/provider"], ["MGR", "/provider/requests"], ["PM", "/provider/requests"], ["OWN_A", "/provider/profile"], ["MGR", "/provider/team"]]) {
  const r = await get(who, path);
  check(`${who} ← ${path}: الصفحة تعمل`, r.status === 200, r.status);
}

if (OUT) writeFileSync(join(OUT, "company-team-result.json"), JSON.stringify({ log }, null, 2));
const passed = log.filter((l) => l.ok).length;
console.log(`\n${passed}/${log.length} ناجح`);
process.exit(passed === log.length ? 0 : 1);
