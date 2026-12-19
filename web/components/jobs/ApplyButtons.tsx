"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Copy, Mail, MessageCircle, Share2 } from "lucide-react";
import { btn } from "@/components/ui/controls";
import { displayPhone, emailLink, whatsappLink } from "@/lib/jobs/core";

/** أزرار التقديم (واتساب/بريد) والمشاركة، مع عدّ المشاهدة والنقرات مرة لكل جلسة */
export default function ApplyButtons({ slug, title, org, whatsapp, email, open }: { slug: string; title: string; org: string; whatsapp: string | null; email: string | null; open: boolean }) {
  const [copied, setCopied] = useState(false);
  const track = (k: "view" | "whatsapp" | "email") => {
    const key = `ies.job.${slug}.${k}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      /* تجاهل */
    }
    const url = `/api/jobs/${slug}/track?k=${k}`;
    if (!navigator.sendBeacon?.(url)) void fetch(url, { method: "POST", keepalive: true }).catch(() => undefined);
  };
  useEffect(() => {
    if (open) track("view");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, open]);

  const url = typeof window === "undefined" ? "" : window.location.href.split("?")[0];
  const shareText = `وظيفة: ${title} — ${org}\nقدّم من هنا: ${url}`;

  return (
    <div className="space-y-3">
      {open ? (
        <>
          {whatsapp && (
            <a href={whatsappLink(whatsapp, title, org)} target="_blank" rel="noopener noreferrer" onClick={() => track("whatsapp")} className={`${btn.primary} w-full bg-[#1F8F4E] hover:bg-[#177540]`}>
              <MessageCircle aria-hidden className="size-5" /> قدّم عبر واتساب
            </a>
          )}
          {email && (
            <a href={emailLink(email, title, org)} onClick={() => track("email")} className={`${whatsapp ? btn.secondary : btn.primary} w-full`}>
              <Mail aria-hidden className="size-5" /> قدّم عبر البريد
            </a>
          )}
          <p className="text-center text-xs leading-5 text-muted">
            {whatsapp ? `واتساب: ${displayPhone(whatsapp)}` : ""}
            {whatsapp && email ? " · " : ""}
            {email ? <span dir="ltr">{email}</span> : ""}
            <br />
            رسالة جاهزة باسم الوظيفة — أرفق سيرتك الذاتية.
          </p>
        </>
      ) : (
        <p className="rounded-md bg-surface-2 p-3 text-center text-sm text-muted">التقديم مغلق على هذا الإعلان.</p>
      )}
      <div className="flex gap-2 border-t border-line pt-3">
        <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer" className={`${btn.ghost} flex-1`}>
          <Share2 aria-hidden className="size-4" /> شارك
        </a>
        <button
          type="button"
          className={`${btn.ghost} flex-1`}
          onClick={() =>
            navigator.clipboard?.writeText(url).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            })
          }
        >
          {copied ? <CheckCircle2 aria-hidden className="size-4 text-ok" /> : <Copy aria-hidden className="size-4" />}
          {copied ? "تم النسخ" : "نسخ الرابط"}
        </button>
      </div>
    </div>
  );
}
