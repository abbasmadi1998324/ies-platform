// حماية النموذج المالي وسجل مساحة العمل على مستوى قاعدة البيانات (مشغّلات 0012)
import { getDb } from "@/lib/db";
let ok = 0, n = 0;
const check = (name: string, c: boolean, x?: unknown) => { n++; if (c) ok++; console.log(c ? "✓" : "✗", name, x ?? ""); };
const db = await getDb();
const q = (s: string) => db.execute(s as never) as unknown as Promise<{ rows: Record<string, string>[] }>;
const err = async (s: string) => { try { await q(s); return null; } catch (e) { const x = e as { message: string; cause?: { message?: string } }; return `${x.message} ${x.cause?.message ?? ""}`; } };

const tx = (await q(`insert into payment_transactions (kind,gateway,gateway_ref,amount) values ('charge','sandbox','t-1',1000) returning id`)).rows[0].id;
check("العملية الجديدة في بيئة اختبار افتراضياً", (await q(`select sandbox from payment_transactions where id='${tx}'`)).rows[0].sandbox as unknown === true);
check("قيد على عملية غير مؤكدة مرفوض", !!(await err(`insert into ledger_entries (transaction_id, account, debit) values ('${tx}','client_funds_held',1000)`))?.includes("confirmed"));
check("تأكيد بلا رسالة المزوّد مرفوض", !!(await err(`update payment_transactions set status='confirmed' where id='${tx}'`))?.includes("payload"));
check("تغيير مبلغ العملية مرفوض", !!(await err(`update payment_transactions set amount=5 where id='${tx}'`))?.includes("immutable"));
check("إدراج عملية «مؤكدة» مباشرة بلا رسالة مرفوض", !!(await err(`insert into payment_transactions (kind,gateway,gateway_ref,amount,status) values ('charge','sandbox','t-2',1,'confirmed')`))?.includes("payload"));
check("مبلغ صفري مرفوض", !!(await err(`insert into payment_transactions (kind,gateway,gateway_ref,amount) values ('charge','sandbox','t-3',0)`)));
check("مرجع المزوّد لا يتكرر", !!(await err(`insert into payment_transactions (kind,gateway,gateway_ref,amount) values ('charge','sandbox','t-1',5)`)));
check("تأكيد كامل مقبول", (await err(`update payment_transactions set status='confirmed', confirmed_at=now(), payload_sha256='abc' where id='${tx}'`)) === null);
check("العملية المؤكدة نهائية", !!(await err(`update payment_transactions set status='failed' where id='${tx}'`))?.includes("final"));
check("حذف عملية مرفوض", !!(await err(`delete from payment_transactions where id='${tx}'`))?.includes("append-only"));
check("قيد على عملية مؤكدة مقبول", (await err(`insert into ledger_entries (transaction_id, account, debit) values ('${tx}','client_funds_held',1000)`)) === null);
check("قيد مدين ودائن معاً مرفوض", !!(await err(`insert into ledger_entries (transaction_id, account, debit, credit) values ('${tx}','client_funds_held',1,1)`)));
check("قيد صفري مرفوض", !!(await err(`insert into ledger_entries (transaction_id, account) values ('${tx}','client_funds_held')`)));
check("تعديل قيد مرفوض", !!(await err(`update ledger_entries set debit=1`))?.includes("append-only"));
check("حذف قيد مرفوض", !!(await err(`delete from ledger_entries`))?.includes("append-only"));
check("جدول دفعات لا تساوي قيمته العمولة + الصافي مرفوض", !!(await err(`insert into payment_schedule_items (agreement_id,request_id,version,position,title,percent,gross,commission_bp,commission,provider_net) values (gen_random_uuid(),gen_random_uuid(),1,0,'x',100,100,1000,10,80)`)));

// سجل مساحة العمل: إضافة فقط (صف حقيقي لاختبار المشغّل)
const u = (await q(`insert into users (phone, role) values ('+9647700088001','client') returning id`)).rows[0].id;
const svc = (await q(`select id from services limit 1`)).rows[0].id;
const r = (await q(`insert into market_requests (client_id, service_id, title) values ('${u}','${svc}','t') returning id`)).rows[0].id;
const pr = (await q(`insert into proposals (request_id, provider_type, provider_id, submitted_by, price, duration_days, description, commission_bp) values ('${r}','engineer','${u}','${u}',1000,5,'d',1000) returning id`)).rows[0].id;
const ag = (await q(`insert into agreements (request_id, proposal_id, client_id, provider_type, provider_id) values ('${r}','${pr}','${u}','engineer','${u}') returning id`)).rows[0].id;
const ws = (await q(`insert into workspaces (request_id, agreement_id) values ('${r}','${ag}') returning id`)).rows[0].id;
await q(`insert into workspace_events (workspace_id, request_id, action, side) values ('${ws}','${r}','created','system')`);
check("تعديل حدث في سجل مساحة العمل مرفوض", !!(await err(`update workspace_events set note='x'`))?.includes("append-only"));
check("حذف حدث من سجل مساحة العمل مرفوض", !!(await err(`delete from workspace_events`))?.includes("append-only"));
await q(`insert into workspace_stages (workspace_id, request_id, position, title, percent, amount, source_version) values ('${ws}','${r}',0,'a',100,1000,1)`);
check("مرحلتان فعّالتان بالترتيب نفسه مرفوضة", !!(await err(`insert into workspace_stages (workspace_id, request_id, position, title, percent, amount, source_version) values ('${ws}','${r}',0,'b',100,1000,1)`)));
check("مساحة عمل ثانية للطلب نفسه مرفوضة", !!(await err(`insert into workspaces (request_id, agreement_id) values ('${r}','${ag}')`)));

console.log(`\n${ok}/${n} passed`);
process.exit(ok === n ? 0 : 1);
