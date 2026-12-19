import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";

/**
 * ترويسات الأمان لكل الصفحات والواجهات.
 * CSP: السكربتات من نطاق الموقع فقط (مع inline لأن Next.js يضمّن سكربتات تهيئة؛ nonce يتطلب عرضاً ديناميكياً لكل الصفحات).
 * connect-src يسمح بـ https: للرفع المباشر إلى التخزين (S3/R2) بروابط موقّعة.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' https:${dev ? " ws: http://localhost:*" : ""}`,
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "frame-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(dev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(dev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  // وقت التطوير فقط: السماح بفتح المنصة من الموبايل على نفس شبكة الواي فاي (http://IP-الحاسبة:3000)
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*"],
  // وقت التطوير فقط: إخفاء أيقونة Next.js العائمة حتى لا تغطي شريط التبويب السفلي على الجوال
  devIndicators: false,
  // لا نكشف تقنية الخادم
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // حزم الخادم التي تحمّل ملفات WASM/أصلية ولا يجب تجميعها
  serverExternalPackages: ["@electric-sql/pglite", "postgres", "exceljs", "puppeteer-core", "@mlightcad/libredwg-web", "pdfjs-dist"],
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
