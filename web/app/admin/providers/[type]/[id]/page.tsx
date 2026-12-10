import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { eq, inArray } from "drizzle-orm";
import { Download } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import AdminNav from "@/components/admin/AdminNav";
import Loading from "@/components/ui/Loading";
import { DocActions, StatusPanel } from "@/components/admin/ProviderReview";
import { requireUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { companyChecklist, COMPANY_ROLE_LABELS, DOC_KINDS, engineerChecklist, loadCompany, loadEngineer, STATUS_LABELS, statusHistory } from "@/lib/market/provider-account";
import { COMPANY_KINDS } from "@/lib/market/providers";
import { formatLocal } from "@/lib/auth/phone";
import { fmtDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "مراجعة مقدم خدمة | لوحة الإدارة", robots: { index: false } };

export default function ReviewPage({ params }: PageProps<"/admin/providers/[type]/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Review params={params} />
    </Suspense>
  );
}

const DOC_STATUS = { pending: "بانتظار المراجعة", accepted: "مقبولة", rejected: "مرفوضة" } as const;

async function Review({ params }: { params: Promise<{ type: string; id: string }> }) {
  await requireUser(["admin"], "/admin/providers");
  const { type, id } = await params;
  if ((type !== "engineer" && type !== "company") || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await getDb();

  let title: string, status: keyof typeof STATUS_LABELS, publicHref: string, docs, checklist, facts: [string, string | null | undefined][], serviceIds: string[], members: { name: string | null; phone: string | null; role: string; active: boolean }[] = [];
  if (type === "engineer") {
    const e = await loadEngineer(id);
    if (!e) notFound();
    const [u] = await db.select().from(schema.users).where(eq(schema.users.id, id));
    const [sp] = e.profile.specialtyId ? await db.select().from(schema.specialties).where(eq(schema.specialties.id, e.profile.specialtyId)) : [];
    const p = e.profile;
    title = p.displayName;
    status = p.status;
    publicHref = `/engineers/${p.slug}`;
    docs = e.docs;
    checklist = engineerChecklist(e);
    serviceIds = e.services.map((s) => s.serviceId);
    facts = [
      ["الاسم في الحساب", u?.fullName],
      ["الهاتف (خاص)", formatLocal(u?.phone ?? null)],
      ["توثيق الرقم", u?.phoneVerifiedAt ? `موثّق برمز تحقق (${fmtDateTime(u.phoneVerifiedAt)})` : "غير موثّق — لا يمكن التفعيل قبل توثيقه"],
      ["المسمى", p.title],
      ["التخصص", sp?.name],
      ["المحافظة", [p.governorate, p.city].filter(Boolean).join("، ")],
      ["طريقة العمل", [p.remote && "عن بُعد", p.onsite && "ميداني"].filter(Boolean).join("، ")],
      ["الشهادة", [p.degree, p.university, p.graduationYear].filter(Boolean).join(" · ")],
      ["سنوات الخبرة", p.yearsExperience?.toString()],
      ["النبذة", p.bio],
    ];
  } else {
    const c = await loadCompany(id);
    if (!c) notFound();
    const co = c.company;
    const [owner] = await db.select().from(schema.users).where(eq(schema.users.id, co.ownerId));
    title = co.name;
    status = co.status;
    publicHref = `/companies/${co.slug}`;
    docs = c.docs;
    checklist = companyChecklist(c);
    serviceIds = c.services.map((s) => s.serviceId);
    members = c.members.map((m) => ({ name: m.name, phone: m.phone, role: COMPANY_ROLE_LABELS[m.role], active: m.active }));
    facts = [
      ["المالك", `${owner?.fullName ?? "—"} · ${formatLocal(owner?.phone ?? null)}`],
      ["توثيق رقم المالك", owner?.phoneVerifiedAt ? `موثّق برمز تحقق (${fmtDateTime(owner.phoneVerifiedAt)})` : "غير موثّق — لا يمكن التفعيل قبل توثيقه"],
      ["النوع", COMPANY_KINDS[co.kind]],
      ["المحافظة", [co.governorate, co.city].filter(Boolean).join("، ")],
      ["العنوان (خاص)", co.address],
      ["سنة التأسيس", co.foundedYear?.toString()],
      ["عدد الكادر", co.staffCount?.toString()],
      ["التعريف", co.description],
    ];
  }
  const services = serviceIds.length ? await db.select({ name: schema.services.name, rv: schema.services.requiresVerification }).from(schema.services).where(inArray(schema.services.id, serviceIds)) : [];
  const history = await statusHistory(type, id);
  const kinds: Record<string, string> = type === "engineer" ? DOC_KINDS.engineer : DOC_KINDS.company;

  return (
    <>
      <PageHeader
        title={title}
        description={`${type === "engineer" ? "مهندس مستقل" : "شركة"} · الحالة: ${STATUS_LABELS[status]}`}
        crumbs={[{ label: "لوحة الإدارة", href: "/admin" }, { label: "مقدمو الخدمة", href: "/admin/providers" }, { label: title }]}
      />
      <AdminNav current="/admin/providers" />
      <div className="mx-auto grid max-w-7xl gap-6 px-6 py-10 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section className="border border-charcoal/10 bg-white p-6">
            <h2 className="mb-4 font-bold text-charcoal">البيانات</h2>
            <dl className="space-y-3 text-sm">
              {facts.map(([k, v]) => (
                <div key={k} className="grid gap-1 sm:grid-cols-[160px_1fr]">
                  <dt className="text-muted">{k}</dt>
                  <dd className="whitespace-pre-line text-charcoal">{v || "—"}</dd>
                </div>
              ))}
            </dl>
            {(status === "active" || status === "verified") && (
              <Link href={publicHref} className="mt-4 inline-block text-sm underline">
                الصفحة العامة
              </Link>
            )}
          </section>
          <section className="border border-charcoal/10 bg-white p-6">
            <h2 className="mb-3 font-bold text-charcoal">الخدمات ({services.length})</h2>
            <ul className="flex flex-wrap gap-2 text-xs">
              {services.map((s) => (
                <li key={s.name} className="border border-charcoal/15 px-2 py-1">
                  {s.name}
                  {s.rv ? " · تتطلب توثيقاً" : ""}
                </li>
              ))}
            </ul>
          </section>
          <section className="border border-charcoal/10 bg-white p-6">
            <h2 className="mb-3 font-bold text-charcoal">وثائق التحقق</h2>
            {docs.length === 0 ? (
              <p className="text-sm text-muted">لا وثائق.</p>
            ) : (
              <ul className="divide-y divide-charcoal/10">
                {docs.map((d) => (
                  <li key={d.id} className="py-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        <span className="font-semibold text-charcoal">{kinds[d.kind] ?? d.kind}</span>
                        <span className="text-xs text-muted">
                          {" "}
                          · {d.fileName} · {fmtDateTime(d.createdAt)} · {DOC_STATUS[d.status]}
                          {d.note ? ` — ${d.note}` : ""}
                        </span>
                      </span>
                      <a href={`/api/provider/documents/${d.id}`} className="inline-flex items-center gap-1 text-xs underline">
                        <Download aria-hidden className="size-3.5" /> فتح
                      </a>
                    </div>
                    <DocActions id={d.id} status={d.status} />
                  </li>
                ))}
              </ul>
            )}
          </section>
          {members.length > 0 && (
            <section className="border border-charcoal/10 bg-white p-6">
              <h2 className="mb-3 font-bold text-charcoal">الأعضاء</h2>
              <ul className="space-y-1 text-sm">
                {members.map((m, i) => (
                  <li key={i}>
                    {m.name ?? "—"} · <span dir="ltr">{formatLocal(m.phone)}</span> · {m.role}
                    {m.active ? "" : " · معطّل"}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <section className="border border-charcoal/10 bg-white p-6">
            <h2 className="mb-4 font-bold text-charcoal">القرار</h2>
            <StatusPanel ownerType={type} ownerId={id} current={status} />
          </section>
          <section className="border border-charcoal/10 bg-white p-6 text-sm">
            <h2 className="mb-3 font-bold text-charcoal">الاكتمال</h2>
            <ul className="space-y-1">
              {checklist.map((c) => (
                <li key={c.key} className={c.done ? "text-charcoal" : "text-danger"}>
                  {c.done ? "✓" : "✗"} {c.label}
                </li>
              ))}
            </ul>
          </section>
          <section className="border border-charcoal/10 bg-white p-6 text-sm">
            <h2 className="mb-3 font-bold text-charcoal">سجل الحالة</h2>
            {history.length === 0 ? (
              <p className="text-muted">لا تغييرات.</p>
            ) : (
              <ol className="space-y-2">
                {history.map((h, i) => (
                  <li key={i} className="text-xs leading-6">
                    <span className="text-muted">{fmtDateTime(h.at)}</span> — {h.from ? STATUS_LABELS[h.from as keyof typeof STATUS_LABELS] : "—"} ← {STATUS_LABELS[h.to as keyof typeof STATUS_LABELS]} ({h.actor ?? "—"})
                    {h.note && <span className="block text-muted">{h.note}</span>}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
