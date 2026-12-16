# صورة الإنتاج لمنصة IES (Next.js) — تُبنى من مجلد web.
#   docker build -t ies-web .                          ← صورة التشغيل (المرحلة الأخيرة run، وهي ما تبنيه DigitalOcean)
#   فحص PDF العربي (المرحلة pdfcheck) جزء من بناء صورة التشغيل: إن فشل فشل البناء، ونتيجته في سجل البناء وفي /app/.pdfcheck/report.json
# التشغيل بمستخدم node (غير root)، على المنفذ 8080. لا أسرار داخل الصورة: كلها متغيرات بيئة وقت التشغيل.

FROM node:24-bookworm-slim AS base
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

# كل الحزم (للبناء)
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

# البناء — لا يحتاج قاعدة بيانات ولا أسراراً
FROM deps AS build
COPY . .
ENV NODE_ENV=production
RUN npm run build

# حزم التشغيل فقط
FROM base AS prod-deps
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# طبقة النظام: Chromium لتوليد PDF، وخط عربي للنظام (تذييل الصفحات لا يرى الخطوط المضمّنة)، وخط أحادي لبصمة الملف
FROM base AS system
RUN apt-get update \
 && apt-get install -y --no-install-recommends chromium fonts-noto-core fonts-liberation ca-certificates \
 && rm -rf /var/lib/apt/lists/*
ENV CHROMIUM_PATH=/usr/bin/chromium

# فحص PDF العربي أثناء البناء — شرط لصورة التشغيل: إن نقص خط النظام العربي أو فشل نموذج الاتفاق يفشل البناء كله.
# المسار الحقيقي نفسه (Chromium وخطوط الصورة) وبمستخدم غير root. الناتج يُنسخ إلى صورة التشغيل في /app/.pdfcheck.
FROM system AS pdfcheck
COPY --from=build --chown=node:node /app /app
USER node
RUN node node_modules/tsx/dist/cli.mjs --tsconfig tsconfig.json -r ./tests/support/server-only-stub.cjs scripts/pdf-sample.mts /tmp/pdfcheck

# ملفات التطبيق بلا حزم البناء وذاكرة البناء المؤقتة
FROM build AS app-files
RUN rm -rf node_modules .next/cache

# التشغيل
FROM system AS run
ENV NODE_ENV=production PORT=8080 HOSTNAME=0.0.0.0
COPY --from=prod-deps --chown=node:node /app/node_modules /app/node_modules
COPY --from=app-files --chown=node:node /app /app
# هذا السطر يجعل فحص PDF شرطاً للبناء (المرحلة pdfcheck تُبنى وتنجح قبل صورة التشغيل)؛ المجلد خارج public فلا يُعرض للزوار
COPY --from=pdfcheck --chown=node:node /tmp/pdfcheck /app/.pdfcheck
USER node
EXPOSE 8080
CMD ["node", "node_modules/next/dist/bin/next", "start", "-p", "8080"]
