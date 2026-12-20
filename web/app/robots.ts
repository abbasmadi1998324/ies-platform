import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

/**
 * robots.txt — يسمح لمحركات البحث بالصفحات العامة ويمنع الصفحات الخاصة (لوحات الحسابات والإدارة والواجهات).
 * في نسخة التجربة المقفلة (STAGING_BASIC_AUTH أو SITE_NOINDEX) يرد proxy.ts قبل هذا الملف بمنع كل الزواحف.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/admin",
          "/account",
          "/dashboard",
          "/provider",
          "/engineer$",
          "/my-requests",
          "/requests/",
          "/notifications",
          "/invitations",
          "/welcome",
          "/legacy",
          "/careers/mine",
          "/careers/new",
          "/quantities/estimates/",
          "/plan-3d/",
          "/contracts/",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
