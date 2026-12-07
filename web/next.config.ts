import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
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
