import Link from "next/link";
import type { ReactNode } from "react";
import { ShieldCheck } from "lucide-react";

export default function AuthCard({ title, subtitle, children, wide, footer = true }: { title: string; subtitle?: ReactNode; children: ReactNode; wide?: boolean; footer?: boolean }) {
  return (
    <section className="blueprint-grid flex min-h-[75vh] items-center justify-center px-6 py-16">
      <div className={`w-full ${wide ? "max-w-2xl" : "max-w-md"}`}>
        <div className="relative border border-charcoal/10 bg-white p-7 shadow-[0_30px_60px_-40px_rgb(34_34_34/0.35)] md:p-9">
          <span aria-hidden className="absolute inset-x-0 top-0 h-0.5 bg-gold" />
          <h1 className="text-2xl font-bold text-charcoal">{title}</h1>
          {subtitle && <p className="mt-2 text-sm leading-7 text-muted">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </div>
        {footer && (
          <p className="mt-5 flex items-start gap-2 text-xs leading-6 text-muted">
            <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-charcoal" />
            <span>
              كلمات المرور تُحفظ مشفّرة ولا يطّلع عليها أحد، بما في ذلك فريق المنصة. لا تشارك كلمة مرورك مع أي شخص.{" "}
              <Link href="/privacy" className="underline hover:text-charcoal">
                سياسة الخصوصية
              </Link>
            </span>
          </p>
        )}
      </div>
    </section>
  );
}
