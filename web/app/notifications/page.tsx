import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { desc, eq } from "drizzle-orm";
import PageHeader from "@/components/ui/PageHeader";
import AccountTabs from "@/components/account/AccountTabs";
import Loading from "@/components/ui/Loading";
import MarkReadButton from "@/components/layout/MarkReadButton";
import { requireUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "الإشعارات", robots: { index: false } };

export default function NotificationsPage() {
  return (
    <>
      <PageHeader title="الإشعارات" description="تحديثات طلباتك ورسائل الفريق." />
      <AccountTabs current="notifications" />
      <div className="mx-auto max-w-3xl px-6 py-10">
        <Suspense fallback={<Loading />}>
          <List />
        </Suspense>
      </div>
    </>
  );
}

async function List() {
  const user = await requireUser(undefined, "/notifications");
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.notifications)
    .where(eq(schema.notifications.userId, user.id))
    .orderBy(desc(schema.notifications.createdAt))
    .limit(100);
  const unread = rows.filter((r) => !r.readAt).length;

  if (!rows.length) return <p className="border border-dashed border-charcoal/20 p-10 text-center text-sm text-muted">لا توجد إشعارات.</p>;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-muted">{unread ? `${unread} غير مقروء` : "كل الإشعارات مقروءة"}</p>
        {unread > 0 && <MarkReadButton />}
      </div>
      <ul className="divide-y divide-charcoal/10 border border-charcoal/10 bg-white">
        {rows.map((n) => {
          const body = (
            <>
              <div className="flex items-start gap-3">
                <span aria-hidden className={`mt-1.5 size-2 shrink-0 ${n.readAt ? "bg-transparent" : "bg-gold"}`} />
                <div className="min-w-0 flex-1">
                  <p className={`text-sm ${n.readAt ? "text-muted" : "font-semibold text-charcoal"}`}>{n.title}</p>
                  {n.body && <p className="mt-1 line-clamp-2 text-xs leading-6 text-muted">{n.body}</p>}
                  <p className="mt-1 text-xs text-gray">{fmtDateTime(n.createdAt)}</p>
                </div>
              </div>
            </>
          );
          return (
            <li key={n.id}>
              {n.link ? (
                <Link href={n.link} className="block px-5 py-4 hover:bg-sand/60">
                  {body}
                </Link>
              ) : (
                <div className="px-5 py-4">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
