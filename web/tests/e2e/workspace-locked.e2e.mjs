// مساحة العمل على طلب مغلق: كل إجراء مرفوض في الخادم، والاطلاع والتنزيل باقيان للطرفين.
// يُشغَّل بعد workspace.e2e.mjs على الطلب نفسه بعد وضعه في حالة مغلقة (completed / cancelled / disputed).
// الحالات المغلقة لا تُبلغ من الواجهة قبل الجزء الثالث، لذلك تُضبط الحالة يدوياً على قاعدة التطوير والخادم متوقف:
//   node tests/support/set-request-status.mjs <reqId> disputed
// ثم: node tests/e2e/workspace-locked.e2e.mjs <مجلد-نتائج-workspace.e2e>
// ويُعاد الطلب بعدها: node tests/support/set-request-status.mjs <reqId> in_progress
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = "http://localhost:3000";
const OUT = process.argv[2];
const st = JSON.parse(readFileSync(join(OUT, "ws-state.json"), "utf8"));
const WEB = process.env.E2E_WEB_DIR ?? join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const W = `/my-requests/${st.reqId}/workspace`;
const WSP = `/provider/requests/${st.reqId}/workspace`;
const log = [];
const check = (name, ok, extra) => { log.push({ name, ok: !!ok }); console.log(ok ? "✓" : "✗", name, extra ?? ""); };
const page = (who, path) => fetch(BASE + path, { headers: { Cookie: `eng_session=${st.sessions[who]}` } }).then((r) => r.text());

// تجميع الصفحتين قبل قراءة سجل الإجراءات
const htmlC = await page("CUST", W);
const htmlP = await page("PM", WSP);
const man = JSON.parse(readFileSync(join(WEB, ".next", "dev", "server", "server-reference-manifest.json"), "utf8"));
const ACT = {};
for (const [id, v] of Object.entries(man.node)) if (v.filename === "lib/actions/workspace.ts") ACT[v.exportedName] = id;
const parse = (t) => { const l = t.split("\n").find((x) => x.startsWith("1:{")); try { return l ? JSON.parse(l.slice(2)) : { raw: t.slice(-200) }; } catch { return { raw: l }; } };
const call = (who, path, name, args) =>
  fetch(BASE + path, { method: "POST", headers: { "Next-Action": ACT[name], Accept: "text/x-component", Origin: BASE, Cookie: `eng_session=${st.sessions[who]}`, "Content-Type": "text/plain;charset=UTF-8" }, body: JSON.stringify([args]) }).then((r) => r.text()).then(parse);
const closed = (r) => r?.ok === false && String(r.error).includes("الطلب مغلق");

check("الطرفان ما زالا يطّلعان على مساحة العمل", htmlC.includes("مساحة العمل:") && htmlP.includes("مساحة العمل:"));
check("ملاحظة «مغلق — للاطلاع فقط» ظاهرة", htmlC.includes("الطلب مغلق؛ مساحة العمل للاطلاع فقط"));
check("لا أزرار تصرف على الطلب المغلق", !htmlC.includes("إرسال الطلب") && !htmlP.includes("بدء هذه المرحلة") && !htmlP.includes("رفع ملفات"));
const [, s1, s2] = st.stageIds;
const attempts = {
  "بدء مرحلة": await call("PM", WSP, "startStage", { workspaceId: st.wsId, stageId: s2 }),
  "تسليم مرحلة": await call("PM", WSP, "submitStage", { workspaceId: st.wsId, stageId: s1, note: "تسليم على طلب مغلق", fileIds: [] }),
  "فتح طلب توضيح": await call("CUST", W, "openWorkItem", { workspaceId: st.wsId, kind: "clarification", body: "سؤال على طلب مغلق" }),
  "رفع ملف": await call("PM", WSP, "startWorkspaceUpload", { workspaceId: st.wsId, name: "a.pdf", size: 100 }),
  "إذن البدء": await call("CUST", W, "authorizeStart", { workspaceId: st.wsId, confirm: true }),
};
for (const [k, r] of Object.entries(attempts)) check(`${k} مرفوض على الطلب المغلق`, closed(r), r);
const fileHref = (htmlC.match(/\/api\/workspace\/files\/[0-9a-f-]{36}/) || [])[0];
const dl = fileHref ? await fetch(BASE + fileHref, { headers: { Cookie: `eng_session=${st.sessions.CUST}` }, redirect: "manual" }).then((r) => r.status) : null;
check("تنزيل الملفات (الأدلة) يبقى متاحاً للطرفين", dl === 302, dl);
console.log(`\n${log.filter((l) => l.ok).length}/${log.length} ناجح`);
