/* eslint-disable @typescript-eslint/no-require-imports */
// للاختبارات خارج Next.js فقط: حزمة server-only ترمي خطأ خارج بيئة خادم React، فنستبدلها بملف فارغ.
const Module = require("module");
const path = require("path");
const orig = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request === "server-only") return path.join(__dirname, "empty.cjs");
  return orig.call(this, request, ...rest);
};
