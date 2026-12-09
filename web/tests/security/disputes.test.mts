// حماية الأدلة والتقييمات على مستوى قاعدة البيانات (مشغّلات 0013): لا يستطيع أي طرف — ولا الإدارة ولا خلل في الكود — تعديل الأدلة أو حذفها
import { getDb } from "@/lib/db";
let ok = 0, n = 0;
const check = (name: string, c: boolean, x?: unknown) => { n++; if (c) ok++; console.log(c ? "✓" : "✗", name, c ? "" : x ?? ""); };
const db = await getDb();
const q = (s: string) => db.execute(s as never) as unknown as Promise<{ rows: Record<string, string>[] }>;
const err = async (s: string) => { try { await q(s); return null; } catch (e) { const x = e as { message: string; cause?: { message?: string } }; return `${x.message} ${x.cause?.message ?? ""}`; } };
const one = async (s: string) => (await q(s)).rows[0].id;

// طلب حقيقي بمساحة عمل (صفوف فعلية لاختبار المشغّلات)
const client = await one(`insert into users (phone, role) values ('+9647700088101','client') returning id`);
const eng = await one(`insert into users (phone, role) values ('+9647700088102','engineer') returning id`);
const admin = await one(`insert into users (phone, role) values ('+9647700088103','admin') returning id`);
const svc = (await q(`select id from services limit 1`)).rows[0].id;
const r = await one(`insert into market_requests (client_id, service_id, title) values ('${client}','${svc}','t') returning id`);
const pr = await one(`insert into proposals (request_id, provider_type, provider_id, submitted_by, price, duration_days, description, commission_bp) values ('${r}','engineer','${eng}','${eng}',1000,5,'d',1000) returning id`);
const msgBefore = await one(`insert into proposal_messages (proposal_id, request_id, sender_id, side, body) values ('${pr}','${r}','${client}','client','قبل مساحة العمل') returning id`);
check("قبل فتح مساحة العمل: تعديل الرسالة مرفوض", !!(await err(`update proposal_messages set body='x' where id='${msgBefore}'`))?.includes("immutable"));
const ag = await one(`insert into agreements (request_id, proposal_id, client_id, provider_type, provider_id) values ('${r}','${pr}','${client}','engineer','${eng}') returning id`);
const ws = await one(`insert into workspaces (request_id, agreement_id) values ('${r}','${ag}') returning id`);
const msg = await one(`insert into proposal_messages (proposal_id, request_id, sender_id, side, body) values ('${pr}','${r}','${client}','client','رسالة') returning id`);
check("رسائل الطرفين: لا تعديل", !!(await err(`update proposal_messages set body='مزوّرة' where id='${msg}'`))?.includes("immutable"));
check("رسائل الطرفين: لا حذف بعد فتح مساحة العمل", !!(await err(`delete from proposal_messages where id='${msg}'`))?.includes("cannot be deleted"));

const stage = await one(`insert into workspace_stages (workspace_id, request_id, position, title, percent, amount, source_version) values ('${ws}','${r}',0,'a',100,1000,1) returning id`);
const sub = await one(`insert into workspace_submissions (workspace_id, stage_id, kind, note, submitted_by) values ('${ws}','${stage}','final','تسليم','${eng}') returning id`);
const item = await one(`insert into workspace_requests (workspace_id, kind, body, created_by) values ('${ws}','change','تعديل','${client}') returning id`);
const fileCols = `workspace_id, request_id, side, uploaded_by, storage_key, file_name, mime, size`;
const f1 = await one(`insert into workspace_files (${fileCols}) values ('${ws}','${r}','client','${client}','k/1','a.pdf','application/pdf',10) returning id`);
const f2 = await one(`insert into workspace_files (${fileCols}) values ('${ws}','${r}','client','${client}','k/2','b.pdf','application/pdf',10) returning id`);
for (const [t, id] of [["workspace_stages", stage], ["workspace_submissions", sub], ["workspace_requests", item], ["workspace_files", f1]] as const)
  check(`لا حذف من ${t}`, !!(await err(`delete from ${t} where id='${id}'`))?.includes("DELETE is not allowed"));
check("بيانات الملف الأساسية لا تتغير (استبدال المحتوى)", !!(await err(`update workspace_files set storage_key='k/evil' where id='${f1}'`))?.includes("immutable"));
check("اسم الملف وحجمه لا يتغيران", !!(await err(`update workspace_files set file_name='z.pdf', size=1 where id='${f1}'`))?.includes("immutable"));
check("قبل أي نزاع: صاحب الملف يستطيع إخفاءه", (await err(`update workspace_files set archived_at=now() where id='${f2}'`)) === null);

// النزاع
const d = await one(`insert into disputes (request_id, workspace_id, kind, category, opened_by, opened_side, description) values ('${r}','${ws}','dispute','quality','${client}','client','وصف') returning id`);
check("نزاع فعّال ثانٍ على الطلب نفسه مرفوض (قيد فريد)", !!(await err(`insert into disputes (request_id, workspace_id, kind, category, opened_by, opened_side, description) values ('${r}','${ws}','dispute','delay','${eng}','provider','آخر')`)));
check("الشكوى مسموحة مع النزاع", (await err(`insert into disputes (request_id, workspace_id, kind, category, opened_by, opened_side, description) values ('${r}','${ws}','complaint','conduct','${eng}','provider','شكوى')`)) === null);
check("لا حذف للنزاع", !!(await err(`delete from disputes where id='${d}'`))?.includes("DELETE is not allowed"));
check("ربط ملف بالنزاع كدليل", (await err(`update workspace_files set dispute_id='${d}' where id='${f1}'`)) === null);
check("لا فكّ لربط الدليل بالنزاع", !!(await err(`update workspace_files set dispute_id=null where id='${f1}'`))?.includes("immutable"));
check("لا نقل الدليل إلى نزاع آخر", !!(await err(`update workspace_files set dispute_id=gen_random_uuid() where id='${f1}'`)));
check("بعد فتح نزاع: لا إخفاء لأي ملف على الطلب", !!(await err(`update workspace_files set archived_at=now() where id='${f1}'`))?.includes("frozen"));

const m = await one(`insert into dispute_messages (dispute_id, author_id, side, body) values ('${d}','${eng}','provider','إفادة') returning id`);
check("إفادات النزاع: لا تعديل", !!(await err(`update dispute_messages set body='مزوّرة' where id='${m}'`))?.includes("append-only"));
check("إفادات النزاع: لا حذف", !!(await err(`delete from dispute_messages where id='${m}'`))?.includes("append-only"));
const g = await one(`insert into dispute_access_log (dispute_id, admin_id, action, reason) values ('${d}','${admin}','grant','سبب مسجل للاختبار') returning id`);
check("سجل اطلاع الإدارة: لا تعديل للسبب أو الوقت", !!(await err(`update dispute_access_log set reason='x', created_at=now() - interval '1 day' where id='${g}'`))?.includes("append-only"));
check("سجل اطلاع الإدارة: لا حذف", !!(await err(`delete from dispute_access_log where id='${g}'`))?.includes("append-only"));

// التقييمات
const rv = await one(`insert into market_reviews (request_id, rater_side, rater_id, ratee_type, ratee_id, rating) values ('${r}','client','${client}','engineer','${eng}',5) returning id`);
check("تقييم ثانٍ من الجهة نفسها على الطلب مرفوض", !!(await err(`insert into market_reviews (request_id, rater_side, rater_id, ratee_type, ratee_id, rating) values ('${r}','client','${client}','engineer','${eng}',1)`)));
check("تقييم خارج 1–5 مرفوض", !!(await err(`insert into market_reviews (request_id, rater_side, rater_id, ratee_type, ratee_id, rating) values ('${r}','provider','${eng}','client','${client}',6)`)));
check("التقييم لا يُعدَّل", !!(await err(`update market_reviews set rating=1 where id='${rv}'`))?.includes("append-only"));
check("التقييم لا يُحذف", !!(await err(`delete from market_reviews where id='${rv}'`))?.includes("append-only"));

console.log(`\n${ok}/${n} passed`);
process.exit(ok === n ? 0 : 1);
