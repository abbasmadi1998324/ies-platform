// حماية عضويات الشركات ودعواتها على مستوى قاعدة البيانات (مشغّلات 0014): حتى لو تجاوز خلل في الكود فحوص الإجراءات
import { getDb } from "@/lib/db";
let ok = 0, n = 0;
const check = (name: string, c: boolean, x?: unknown) => { n++; if (c) ok++; console.log(c ? "✓" : "✗", name, c ? "" : x ?? ""); };
const db = await getDb();
const q = (s: string) => db.execute(s as never) as unknown as Promise<{ rows: Record<string, string>[] }>;
const msg = (e: unknown) => { const x = e as { message: string; cause?: { message?: string; code?: string }; code?: string }; return `${x.message} ${x.cause?.message ?? ""} ${x.code ?? x.cause?.code ?? ""}`; };
const err = async (s: string) => { try { await q(s); return null; } catch (e) { return msg(e); } };
/** تنفيذ داخل معاملة مع إذن الإجراء المخصص (كما يفعل الكود) */
const authorized = async (...stmts: string[]) => {
  try {
    await db.transaction(async (tx) => {
      await tx.execute("select set_config('ies.company_member_change', 'test-actor', true)" as never);
      for (const s of stmts) await tx.execute(s as never);
    });
    return null;
  } catch (e) { return msg(e); }
};
const one = async (s: string) => (await q(s)).rows[0].id;
const role = async (c: string, u: string) => (await q(`select role, active from company_members where company_id='${c}' and user_id='${u}'`)).rows[0];

const user = (p: string) => one(`insert into users (phone, role, account_type) values ('+96477000${p}','client','customer') returning id`);
const owner = await one(`insert into users (phone, role, account_type) values ('+9647700099001','client','company') returning id`);
const owner2 = await one(`insert into users (phone, role, account_type) values ('+9647700099002','client','company') returning id`);
const mgr = await user("99003"), mgr2 = await user("99004"), pm = await user("99005"), other = await user("99006"), late = await user("99007");
const coA = await one(`insert into company_profiles (owner_id, slug, name, kind) values ('${owner}','co-a-test','شركة أ','company') returning id`);
const coB = await one(`insert into company_profiles (owner_id, slug, name, kind) values ('${owner2}','co-b-test','شركة ب','company') returning id`);

// إنشاء الشركة: صف المالك
check("إنشاء الشركة: صف المالك لصاحبها مسموح", (await err(`insert into company_members (company_id, user_id, role) values ('${coA}','${owner}','owner')`)) === null);
await q(`insert into company_members (company_id, user_id, role) values ('${coB}','${owner2}','owner')`);
check("صف مالك لغير صاحب الشركة مرفوض", !!(await err(`insert into company_members (company_id, user_id, role) values ('${coA}','${other}','owner')`))?.includes("owner row must belong"));

// الانضمام بلا دعوة مقبولة
check("عضوية مباشرة بلا دعوة مرفوضة (حتى بلا إذن)", !!(await err(`insert into company_members (company_id, user_id, role) values ('${coA}','${mgr}','manager')`))?.includes("accepting an invitation"));
check("عضوية بإذن الإجراء لكن بلا دعوة مقبولة مرفوضة", !!(await authorized(`insert into company_members (company_id, user_id, role) values ('${coA}','${mgr}','manager')`))?.includes("accepting an invitation"));

// الدعوات
const inv = (c: string, u: string, r: string, by: string, exp = "now() + interval '7 days'") => one(`insert into company_invitations (company_id, invitee_id, role, invited_by, expires_at) values ('${c}','${u}','${r}','${by}',${exp}) returning id`);
check("دعوة بدور المالك مرفوضة (قيد)", !!(await err(`insert into company_invitations (company_id, invitee_id, role, invited_by, expires_at) values ('${coA}','${mgr}','owner','${owner}',now() + interval '7 days')`)));
check("دعوة تُنشأ «مقبولة» مباشرة مرفوضة", !!(await err(`insert into company_invitations (company_id, invitee_id, role, invited_by, expires_at, status) values ('${coA}','${mgr}','manager','${owner}',now() + interval '7 days','accepted')`))?.includes("must be pending"));
const iMgr = await inv(coA, mgr, "manager", owner);
check("دعوة معلّقة ثانية للشخص نفسه في الشركة نفسها مرفوضة (قيد فريد)", !!(await err(`insert into company_invitations (company_id, invitee_id, role, invited_by, expires_at) values ('${coA}','${mgr}','engineer','${owner}',now() + interval '7 days')`))?.includes("23505"));
check("تعديل دور الدعوة المعلّقة مرفوض", !!(await err(`update company_invitations set role='engineer' where id='${iMgr}'`))?.includes("immutable"));
check("تمديد صلاحية الدعوة مرفوض", !!(await err(`update company_invitations set expires_at=now() + interval '90 days' where id='${iMgr}'`))?.includes("immutable"));
check("قبول الدعوة خارج الإجراء المخصص مرفوض", !!(await err(`update company_invitations set status='accepted' where id='${iMgr}'`))?.includes("dedicated action"));
check("تعليم دعوة سارية بـ«منتهية» مرفوض", !!(await err(`update company_invitations set status='expired' where id='${iMgr}'`))?.includes("not expired"));
check("حذف الدعوة مرفوض", !!(await err(`delete from company_invitations where id='${iMgr}'`))?.includes("DELETE is not allowed"));
check("قبول صحيح من الإجراء: الدعوة ثم العضوية في معاملة واحدة",
  (await authorized(`update company_invitations set status='accepted', responded_at=now() where id='${iMgr}'`, `insert into company_members (company_id, user_id, role) values ('${coA}','${mgr}','manager')`)) === null && (await role(coA, mgr))?.role === "manager");
check("دعوة مُجاب عنها لا تتغير مرة أخرى", !!(await authorized(`update company_invitations set status='declined' where id='${iMgr}'`))?.includes("already answered"));
check("عضوية بدور يختلف عن الدعوة المقبولة مرفوضة", !!(await authorized(`insert into company_members (company_id, user_id, role) values ('${coA}','${pm}','manager')`))?.includes("accepting an invitation"));

// دعوة منتهية
const iLate = await inv(coA, late, "engineer", owner, "now() - interval '1 minute'");
check("قبول دعوة منتهية مرفوض (حتى من الإجراء)", !!(await authorized(`update company_invitations set status='accepted' where id='${iLate}'`))?.includes("invitation expired"));
check("الدعوة المنتهية تُعلَّم «منتهية»", (await err(`update company_invitations set status='expired' where id='${iLate}'`)) === null);
// رفض
const iDecl = await inv(coA, other, "engineer", owner);
check("رفض الدعوة لا يحتاج إذناً ولا ينشئ عضوية", (await err(`update company_invitations set status='declined', responded_at=now() where id='${iDecl}'`)) === null && !(await role(coA, other)));

// مدير ثانٍ ومدير مشروع
const iMgr2 = await inv(coA, mgr2, "manager", owner);
await authorized(`update company_invitations set status='accepted' where id='${iMgr2}'`, `insert into company_members (company_id, user_id, role) values ('${coA}','${mgr2}','manager')`);
const iPm = await inv(coA, pm, "project_manager", mgr);
await authorized(`update company_invitations set status='accepted' where id='${iPm}'`, `insert into company_members (company_id, user_id, role) values ('${coA}','${pm}','project_manager')`);

// المالك
check("تخفيض دور المالك مرفوض", !!(await err(`update company_members set role='engineer' where company_id='${coA}' and user_id='${owner}'`))?.includes("owner role cannot be changed"));
check("تخفيض دور المالك مرفوض حتى بإذن الإجراء", !!(await authorized(`update company_members set role='manager' where company_id='${coA}' and user_id='${owner}'`))?.includes("owner role cannot be changed"));
check("تعطيل المالك مرفوض", !!(await err(`update company_members set active=false where company_id='${coA}' and user_id='${owner}'`))?.includes("owner role cannot be changed"));
check("حذف صف المالك مرفوض", !!(await err(`delete from company_members where company_id='${coA}' and user_id='${owner}'`))?.includes("DELETE is not allowed"));
check("ترقية عضو إلى مالك (نقل الملكية) مرفوضة", !!(await authorized(`update company_members set role='owner' where company_id='${coA}' and user_id='${mgr}'`))?.includes("ownership cannot be transferred"));
check("تغيير مالك الشركة (owner_id) مرفوض", !!(await err(`update company_profiles set owner_id='${mgr}' where id='${coA}'`))?.includes("owner is immutable"));
check("تعديل بيانات الشركة الأخرى مسموح", (await err(`update company_profiles set description='وصف' where id='${coA}'`)) === null);
check("إظهار المالك في الصفحة العامة مسموح", (await err(`update company_members set is_public=true, public_title='المؤسس' where company_id='${coA}' and user_id='${owner}'`)) === null);

// إعادة الإضافة القديمة (onConflictDoUpdate) كما كان يفعل addMember
const replay = (u: string, r: string) => `insert into company_members (company_id, user_id, role) values ('${coA}','${u}','${r}') on conflict (company_id, user_id) do update set role='${r}', active=true`;
check("إعادة إضافة المالك بدور أدنى (الخلل السابق) مرفوضة", !!(await err(replay(owner, "engineer"))) && (await role(coA, owner))?.role === "owner");
check("إعادة إضافة مدير بدور أدنى مرفوضة", !!(await err(replay(mgr2, "engineer"))) && (await role(coA, mgr2))?.role === "manager");
check("تغيير دور عضو بلا إذن الإجراء مرفوض", !!(await err(`update company_members set role='engineer' where company_id='${coA}' and user_id='${pm}'`))?.includes("dedicated action"));
check("تغيير دور عضو بإذن الإجراء مسموح", (await authorized(`update company_members set role='engineer' where company_id='${coA}' and user_id='${pm}'`)) === null && (await role(coA, pm))?.role === "engineer");
check("الإذن محلي للمعاملة: بعدها يُرفض التغيير مجدداً", !!(await err(`update company_members set role='accountant' where company_id='${coA}' and user_id='${pm}'`))?.includes("dedicated action"));
check("نقل العضوية إلى شركة أخرى بالتعديل مرفوض", !!(await err(`update company_members set company_id='${coB}' where company_id='${coA}' and user_id='${pm}'`))?.includes("immutable"));
check("تعطيل عضو وتفعيله (الوظيفة الحالية) مسموح", (await err(`update company_members set active=false where company_id='${coA}' and user_id='${pm}'`)) === null && (await err(`update company_members set active=true where company_id='${coA}' and user_id='${pm}'`)) === null);
check("حذف عضو عادي مرفوض (التعطيل بدلاً منه)", !!(await err(`delete from company_members where company_id='${coA}' and user_id='${pm}'`))?.includes("DELETE is not allowed"));

// شركتان
const iB = await inv(coB, pm, "engineer", owner2);
check("الانضمام لشركة ثانية وهو فعّال في الأولى مرفوض (قيد فريد)", !!(await authorized(`update company_invitations set status='accepted' where id='${iB}'`, `insert into company_members (company_id, user_id, role) values ('${coB}','${pm}','engineer')`))?.includes("23505") && !(await role(coB, pm)));
check("فشل الانضمام لا يترك الدعوة مقبولة (تراجع المعاملة)", (await q(`select status from company_invitations where id='${iB}'`)).rows[0].status === "pending");
check("مالك شركة لا يصبح مالكاً لأخرى", !!(await err(`insert into company_members (company_id, user_id, role) values ('${coB}','${owner}','owner')`)));
check("مالك واحد لكل شركة", (await q(`select count(*)::int n from company_members where company_id='${coA}' and role='owner'`)).rows[0].n === 1 as unknown as string);

console.log(`\n${ok}/${n} passed`);
process.exit(ok === n ? 0 : 1);
