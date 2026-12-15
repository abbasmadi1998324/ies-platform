import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import PageHeader from "@/components/ui/PageHeader";
import AdminNav from "@/components/admin/AdminNav";
import Loading from "@/components/ui/Loading";
import MigrationPending from "@/components/tools/MigrationPending";
import { ConfigEditor, PricesPublicToggle, TiersForm } from "@/components/tools/AdminTools";
import { requireUser } from "@/lib/auth/session";
import { listConfigVersions, loadTiers, loadToolConfig, pricesPublic } from "@/lib/tools/server";
import { editableLeaves } from "@/lib/tools/shared/config-edit";
import { fmtDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "إعدادات الأدوات | لوحة الإدارة", robots: { index: false } };

export default function ToolsSettingsPage() {
  return (
    <>
      <PageHeader
        title="إعدادات الأدوات"
        description="كل معامل تستعمله الأدوات الهندسية موجود هنا فقط (نسب الهدر، الخلطات، المدن، الأجهزة، قواعد مؤشر الأسعار). كل حفظ يُنشئ إصداراً كاملاً جديداً ويُسجَّل، وكل نتيجة محفوظة تحتفظ بالإصدار الذي حُسبت به."
        crumbs={[{ label: "لوحة الإدارة", href: "/admin" }, { label: "إعدادات الأدوات" }]}
      />
      <AdminNav current="/admin/tools-settings" />
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <Suspense fallback={<Loading />}>
          <Content />
        </Suspense>
      </div>
    </>
  );
}

async function Content() {
  await requireUser(["admin"], "/admin/tools-settings");
  const [cfg, versions, tiers, open] = await Promise.all([loadToolConfig(), listConfigVersions(), loadTiers(), pricesPublic()]);
  return (
    <div className="space-y-10">
      {!cfg.tablesReady && <MigrationPending />}
      <section aria-labelledby="cfg" className="space-y-4">
        <h2 id="cfg" className="text-lg font-semibold text-heading">
          المعاملات — الإصدار الحالي <span className="tabular-nums">{cfg.version}</span>
          {cfg.version === 0 && <span className="ms-2 text-sm font-normal text-muted">(الافتراضي من ملف المواصفة)</span>}
        </h2>
        <p className="text-sm leading-7 text-muted">
          أسعار المواد لا تُعدَّل هنا: تأتي من{" "}
          <Link href="/admin/prices" className="font-semibold text-ink underline underline-offset-4">
            مؤشر الأسعار
          </Link>{" "}
          فقط. استعمال سعر محافظة أخرى عند غياب السعر متوقف افتراضياً، ويُفعَّل من «قواعد مؤشر الأسعار» (allow_governorate_fallback).
        </p>
        {cfg.tablesReady ? <ConfigEditor version={cfg.version} leaves={editableLeaves(cfg.data as unknown as Record<string, unknown>)} /> : null}
      </section>

      <section aria-labelledby="tiers" className="space-y-4">
        <h2 id="tiers" className="text-lg font-semibold text-heading">
          الباقات
        </h2>
        <p className="text-sm leading-7 text-muted">
          الباقة المطلوبة لكل ميزة. من لا يملك الباقة لا يرى زر الميزة. «مدفوع» يُمنح يدوياً من{" "}
          <Link href="/admin/tools-access" className="font-semibold text-ink underline underline-offset-4">
            صلاحيات الأدوات
          </Link>{" "}
          حتى ربط الدفع.
        </p>
        <TiersForm tiers={tiers} />
      </section>

      <section aria-labelledby="pub" className="space-y-3">
        <h2 id="pub" className="text-lg font-semibold text-heading">
          صفحة مؤشر الأسعار العامة
        </h2>
        <p className="text-sm leading-7 text-muted">مخفية من القوائم حتى موافقة المالك. الإدارة تراها كمعاينة على /tools/prices.</p>
        <PricesPublicToggle open={open} />
      </section>

      <section aria-labelledby="ver" className="space-y-3">
        <h2 id="ver" className="text-lg font-semibold text-heading">
          سجل الإصدارات
        </h2>
        {versions.length ? (
          <ul className="divide-y divide-line ies-card text-sm">
            {versions.map((v) => (
              <li key={v.version} className="flex flex-wrap justify-between gap-2 px-4 py-2.5">
                <span>
                  الإصدار <span className="tabular-nums">{v.version}</span> — {v.note}
                  {v.by && <span className="text-muted"> · {v.by}</span>}
                </span>
                <span className="text-xs text-muted">{fmtDateTime(v.createdAt)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">لا توجد إصدارات محفوظة؛ المستعمل هو الإصدار 0 (الافتراضي).</p>
        )}
      </section>
    </div>
  );
}
