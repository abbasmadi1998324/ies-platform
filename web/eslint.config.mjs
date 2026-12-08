import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // نسخ احتياطية وأرشيف (محفوظة عمداً، لا تُفحص)
    "_archive/**",
    "app/*-backup.*",
    // بيانات التطوير المحلية (قاعدة PGlite، الملفات المرفوعة، اختبارات محلية) — غير مرفوعة للمستودع
    ".data/**",
  ]),
]);

export default eslintConfig;
