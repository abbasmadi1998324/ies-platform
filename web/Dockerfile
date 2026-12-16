# صورة الإنتاج لمنصة IES (Next.js) — تُبنى من مجلد web.
#   docker build -t ies-web .                          ← صورة التشغيل (المرحلة الأخيرة run، وهي ما تبنيه DigitalOcean)
#   docker build --target pdfcheck -t ies-pdfcheck .   ← فحص PDF العربي على طبقة النظام نفسها (عند الطلب فقط)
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

# فحص PDF العربي (لا يُنشر): المسار الحقيقي نفسه مع Chromium وخطوط الصورة، بمستخدم غير root
FROM system AS pdfcheck
COPY --from=build --chown=node:node /app /app
USER node
CMD ["node", "node_modules/tsx/dist/cli.mjs", "--tsconfig", "tsconfig.json", "-r", "./tests/support/server-only-stub.cjs", "scripts/pdf-sample.mts", "/out/sample-agreement.pdf"]

# ملفات التطبيق بلا حزم البناء وذاكرة البناء المؤقتة
FROM build AS app-files
RUN rm -rf node_modules .next/cache

# التشغيل
FROM system AS run
ENV NODE_ENV=production PORT=8080 HOSTNAME=0.0.0.0
COPY --from=prod-deps --chown=node:node /app/node_modules /app/node_modules
COPY --from=app-files --chown=node:node /app /app
USER node
EXPOSE 8080
CMD ["node", "node_modules/next/dist/bin/next", "start", "-p", "8080"]
